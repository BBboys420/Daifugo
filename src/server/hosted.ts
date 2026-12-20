import { errorText } from '../protocol/errors.js';
import { PROTOCOL_VERSION, type Command } from '../protocol/protocol.js';
import { sql, withTransaction } from './db.js';
import {
  acceptCommand,
  commandSchema,
  expireTable,
  joinTable,
  makePlayer,
  nameSchema,
  newRoomCode,
  newTable,
  roomPattern,
  seatOf,
  tickTable,
  touchSeat,
  viewOf,
  type Table,
} from './table.js';

const graceMs = 90_000;
const cpuMs = 1350;
const turnMs = 45_000;
const idleMs = 6 * 60 * 60 * 1000;

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function originAllowed(request: Request) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = request.headers.get('origin');
  if (!origin) return site === 'same-origin' || site === 'none' || request.method === 'GET';
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function cookieToken(request: Request, code: string) {
  const prefix = `dfg_${code}=`;
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(prefix))
    ?.slice(prefix.length);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function cookieHeader(request: Request, code: string, token: string) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return `dfg_${code}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${8 * 60 * 60}${secure ? '; Secure' : ''}`;
}

async function readBody(request: Request) {
  const text = await request.text();
  if (text.length > 1024) return null;
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function load(query: typeof sql, code: string): Promise<Table | null> {
  const rows = await query<{ state: Table }>('select state from rooms where code = $1', [code]);
  return rows[0]?.state ?? null;
}

async function save(query: typeof sql, table: Table) {
  await query(
    `insert into rooms (code, state, updated_at) values ($1, $2::jsonb, now())
     on conflict (code) do update set state = excluded.state, updated_at = now()`,
    [table.code, JSON.stringify(table)],
  );
}

async function drop(query: typeof sql, code: string) {
  await query('delete from rooms where code = $1', [code]);
}

async function locked<T>(code: string, run: (query: typeof sql, table: Table | null) => Promise<T>): Promise<T> {
  return withTransaction(async (query) => {
    await query('select pg_advisory_xact_lock(hashtext($1))', [code]);
    const table = await load(query, code);
    if (table) {
      const expired = expireTable(table, Date.now());
      if (expired === 'removed') {
        await drop(query, code);
        return run(query, null);
      }
    }
    return run(query, table);
  });
}

export async function handleHosted(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  if (path === '/health' && request.method === 'GET') return json({ ok: true, protocol: PROTOCOL_VERSION });
  if (!path.startsWith('/api/')) return json({ error: errorText.missing, code: 'missing' }, 404);
  if (!originAllowed(request)) return json({ error: errorText.origin, code: 'origin' }, 403);

  if (path === '/api/rooms' && request.method === 'POST') {
    const body = await readBody(request);
    const parsed = nameSchema.safeParse(body);
    if (!parsed.success) return json({ error: errorText.invalid_name, code: 'invalid_name' }, 400);
    await sql('delete from rooms where updated_at < now() - make_interval(secs => $1)', [idleMs / 1000]);
    const count = await sql<{ n: string }>('select count(*)::text as n from rooms');
    if (Number(count[0]?.n ?? 0) >= 500) return json({ error: errorText.crowded, code: 'crowded' }, 503);
    const host = makePlayer(parsed.data.name, Date.now() + graceMs);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newRoomCode(() => false);
      const table = newTable(code, host, Date.now());
      try {
        await sql('insert into rooms (code, state, updated_at) values ($1, $2::jsonb, now())', [code, JSON.stringify(table)]);
        return json({ code, protocol: PROTOCOL_VERSION }, 200, { 'Set-Cookie': cookieHeader(request, code, host.token!) });
      } catch (error) {
        const codeName = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
        if (codeName !== '23505' || attempt === 4) throw error;
      }
    }
    return json({ error: errorText.crowded, code: 'crowded' }, 503);
  }

  const match = path.match(/^\/api\/rooms\/([^/]+)(?:\/(join|view|command))?$/);
  if (!match) return json({ error: errorText.missing, code: 'missing' }, 404);
  const code = match[1]!;
  const action = match[2];
  if (!roomPattern.test(code)) return json({ error: errorText.invalid_code, code: 'invalid_code' }, 400);

  if (action === 'join' && request.method === 'POST') {
    const body = await readBody(request);
    const parsed = nameSchema.safeParse(body);
    if (!parsed.success) return json({ error: errorText.invalid_name, code: 'invalid_name' }, 400);
    return locked(code, async (query, table) => {
      if (!table) return json({ error: errorText.missing, code: 'missing' }, 404);
      const joined = joinTable(table, parsed.data.name, cookieToken(request, code), Date.now(), graceMs);
      if ('error' in joined) {
        const status = joined.error === 'missing' ? 404 : 409;
        const key = joined.error === 'started' ? 'started' : joined.error === 'full' ? 'full' : 'missing';
        return json({ error: errorText[key], code: key }, status);
      }
      await save(query, table);
      return json({ code, protocol: PROTOCOL_VERSION }, 200, { 'Set-Cookie': cookieHeader(request, code, joined.token) });
    });
  }

  if (action === 'view' && request.method === 'GET') {
    return locked(code, async (query, table) => {
      if (!table) return json({ error: errorText.missing, code: 'missing' }, 404);
      const seat = seatOf(table, cookieToken(request, code));
      if (seat === undefined) return json({ error: errorText.seat, code: 'seat' }, 401);
      const now = Date.now();
      touchSeat(table, seat, now, graceMs);
      tickTable(table, now, cpuMs, turnMs);
      await save(query, table);
      return json(viewOf(table, seat));
    });
  }

  if (action === 'command' && request.method === 'POST') {
    const body = await readBody(request);
    const parsed = commandSchema.safeParse(body);
    if (!parsed.success) return json({ ok: false, error: errorText.payload, code: 'payload' }, 400);
    return locked(code, async (query, table) => {
      if (!table) return json({ error: errorText.missing, code: 'missing' }, 404);
      const seat = seatOf(table, cookieToken(request, code));
      if (seat === undefined) return json({ ok: false, error: errorText.seat, code: 'seat' }, 401);
      const now = Date.now();
      touchSeat(table, seat, now, graceMs);
      tickTable(table, now, cpuMs, turnMs);
      const result = acceptCommand(table, seat, parsed.data as Command);
      if (result.ok && parsed.data.action.type !== 'react') {
        table.cpuDueAt = null;
        table.turnDeadline = null;
        tickTable(table, Date.now(), cpuMs, turnMs);
      }
      await save(query, table);
      return json({ ...result, view: viewOf(table, seat) });
    });
  }

  return json({ error: errorText.payload, code: 'payload' }, 405);
}
