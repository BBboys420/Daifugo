import { describe, expect, it } from 'vitest';
import { handleHosted } from '../src/server/hosted.js';

function post(path: string, body: unknown, cookie?: string) {
  return handleHosted(
    new Request(`http://127.0.0.1${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        origin: 'http://127.0.0.1',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function get(path: string, cookie?: string) {
  return handleHosted(
    new Request(`http://127.0.0.1${path}`, {
      method: 'GET',
      headers: {
        'sec-fetch-site': 'same-origin',
        ...(cookie ? { cookie } : {}),
      },
    }),
  );
}

function cookieOf(response: Response) {
  const header = response.headers.get('set-cookie') ?? '';
  return header.split(';')[0] ?? '';
}

describe('hosted rooms', () => {
  it('creates a room and returns the host view', async () => {
    const created = await post('/api/rooms', { name: 'ホスト' });
    expect(created.status).toBe(200);
    const body = (await created.json()) as { code: string };
    expect(body.code).toMatch(/^[a-f0-9]{16}$/);
    const view = await get(`/api/rooms/${body.code}/view`, cookieOf(created));
    expect(view.status).toBe(200);
    const room = (await view.json()) as { phase: string; seats: { name: string }[] };
    expect(room.phase).toBe('lobby');
    expect(room.seats[0]?.name).toBe('ホスト');
  });

  it('advances a cpu match while the host polls', async () => {
    const created = await post('/api/rooms', { name: 'ホスト' });
    const body = (await created.json()) as { code: string };
    const cookie = cookieOf(created);
    let view = (await (await get(`/api/rooms/${body.code}/view`, cookie)).json()) as {
      revision: number;
      phase: string;
      plays: unknown[];
      seats: { cpu: boolean; exchangeReady: boolean }[];
      choice: { moves?: { id: string }[]; cards?: string[]; count?: number } | null;
    };
    const started = await post(
      `/api/rooms/${body.code}/command`,
      { id: 'b'.repeat(16), revision: view.revision, action: { type: 'start', difficulty: 'easy' } },
      cookie,
    );
    const ack = (await started.json()) as {
      ok: boolean;
      view: typeof view;
    };
    expect(ack.ok).toBe(true);
    view = ack.view;
    if (view.phase === 'exchange' && view.choice?.cards && view.choice.count) {
      const picked = await post(
        `/api/rooms/${body.code}/command`,
        { id: 'd'.repeat(16), revision: view.revision, action: { type: 'cards', cards: view.choice.cards.slice(0, view.choice.count) } },
        cookie,
      );
      expect(((await picked.json()) as { ok: boolean }).ok).toBe(true);
    } else if (view.choice?.moves?.[0]) {
      const played = await post(
        `/api/rooms/${body.code}/command`,
        { id: 'e'.repeat(16), revision: view.revision, action: { type: 'play', move: view.choice.moves[0].id } },
        cookie,
      );
      expect(((await played.json()) as { ok: boolean }).ok).toBe(true);
    }
    const began = Date.now();
    let advanced = false;
    let step = 0;
    while (Date.now() - began < 12000) {
      view = (await (await get(`/api/rooms/${body.code}/view`, cookie)).json()) as typeof view;
      if (view.plays.length > 1 || view.seats.filter((seat) => seat.cpu && seat.exchangeReady).length > 0) {
        advanced = true;
        break;
      }
      if (view.choice?.moves?.[0]) {
        step += 1;
        await post(
          `/api/rooms/${body.code}/command`,
          { id: `f${String(step).padStart(15, '0')}`, revision: view.revision, action: { type: 'play', move: view.choice.moves[0].id } },
          cookie,
        );
      } else if (view.choice?.cards && view.choice.count) {
        step += 1;
        await post(
          `/api/rooms/${body.code}/command`,
          {
            id: `c${String(step).padStart(15, '0')}`,
            revision: view.revision,
            action: { type: 'cards', cards: view.choice.cards.slice(0, view.choice.count) },
          },
          cookie,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    expect(advanced).toBe(true);
  }, 15_000);

  it('rejects a view without the seat cookie', async () => {
    const created = await post('/api/rooms', { name: 'ホスト' });
    const body = (await created.json()) as { code: string };
    const view = await get(`/api/rooms/${body.code}/view`);
    expect(view.status).toBe(401);
  });
});
