import { randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { isIP } from 'node:net';
import express, { type Request, type Response } from 'express';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { chooseCpuAction, cpuDelayMs, type Difficulty } from '../cpu/strategy.js';
import { deckOf, ranks, seats, type Seat } from '../domain/cards.js';
import { applyGameAction } from '../domain/engine.js';
import { ruleKeys, type RuleKey } from '../domain/rules.js';
import type { Game, GameAction } from '../domain/types.js';
import { actingSeat, emptyStats, nextGame, recordResults, startMatch, timeoutAction, turnLimitMs, type MatchStats } from '../orchestration/match.js';
import { errorText } from '../protocol/errors.js';
import {
  PROTOCOL_VERSION,
  roomPattern,
  setLength,
  stamps,
  type Ack,
  type ClientEvents,
  type Command,
  type RoomAction,
  type ServerEvents,
  type Stamp,
} from '../protocol/protocol.js';
import { viewFor } from '../protocol/view.js';
import {
  canStart,
  clearCpu,
  emptyRoom,
  fillCpu,
  joinRoom,
  parseNickname,
  setSettings,
  transferHost,
  type Participant,
  type Room,
} from '../room/room.js';
import { log } from './log.js';
import { RateLimit } from './rate-limit.js';

type TableSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, { room: LiveRoom; seat: Seat }>;

type LiveRoom = Room & {
  game: Game | null;
  stats: MatchStats;
  sockets: (TableSocket | null)[];
  receipts: Map<string, { payload: string; result: Ack }>[];
  cpuTimer: ReturnType<typeof setTimeout> | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
  turnDeadline: number | null;
  lastActions: (string | null)[];
  reactions: { seat: Seat; stamp: Stamp; at: number; target?: Seat }[];
  difficulty: Difficulty;
};

export type AppOptions = {
  origin?: string;
  secure?: boolean;
  trustLoopbackProxy?: boolean;
  graceMs?: number;
  cpuMs?: number;
  turnMs?: number;
  idleMs?: number;
  sweepMs?: number;
};

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

const nameSchema = z.strictObject({
  name: z
    .string()
    .max(80)
    .transform((name) => name.trim().normalize('NFC'))
    .refine((name) => parseNickname(name) !== null),
});

const ruleSchema = z.strictObject({
  ...(Object.fromEntries(ruleKeys.map((key) => [key, z.boolean()])) as Record<RuleKey, z.ZodBoolean>),
  jokers: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});

const settingsSchema = z.strictObject({
  preset: z.enum(['basic', 'federation', 'custom']),
  base: z.enum(['basic', 'federation']),
  rules: ruleSchema,
});

const rankSchema = z.custom<(typeof ranks)[number]>((value) => ranks.some((rank) => rank === value));

const commandSchema = z.strictObject({
  id: z.string().regex(/^[\w-]{16,64}$/),
  revision: z.number().int().nonnegative(),
  action: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('settings'), settings: settingsSchema }),
    z.strictObject({ type: z.literal('start'), difficulty: z.enum(['easy', 'normal', 'hard']).optional() }),
    z.strictObject({ type: z.literal('next') }),
    z.strictObject({ type: z.literal('newSet') }),
    z.strictObject({ type: z.literal('play'), move: z.string().max(130) }),
    z.strictObject({ type: z.literal('pass') }),
    z.strictObject({ type: z.literal('cards'), cards: z.enum(deckOf(2) as [string, ...string[]]).array().max(13) }),
    z.strictObject({ type: z.literal('bomb'), rank: rankSchema }),
    z.strictObject({ type: z.literal('skipFour') }),
    z.strictObject({
      type: z.literal('react'),
      stamp: z.enum(stamps),
      target: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
    }),
  ]),
});

function cookieName(code: string) {
  return `dfg_${code}`;
}

function seatToken(request: IncomingMessage, code: string) {
  const prefix = `${cookieName(code)}=`;
  const cookie = request.headers.cookie
    ?.split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(prefix));
  const token = cookie?.slice(prefix.length);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function makePlayer(name: string, deadline: number | null, cpu = false, difficulty: Difficulty = 'normal'): Participant {
  return {
    name,
    cpu,
    token: cpu ? null : randomBytes(32).toString('hex'),
    connected: cpu,
    deadline,
    difficulty,
  };
}

export function createApp(http: HttpServer, options: AppOptions = {}) {
  const router = express.Router();
  const rooms = new Map<string, LiveRoom>();
  const graceMs = options.graceMs ?? envNumber('DAIFUGO_GRACE_MS', 90_000);
  const cpuMs = options.cpuMs ?? envNumber('DAIFUGO_CPU_MS', 1350);
  const turnMs = options.turnMs ?? envNumber('DAIFUGO_TURN_MS', 45_000);
  const idleMs = options.idleMs ?? 6 * 60 * 60 * 1000;
  const admission = new RateLimit(60_000, 30);
  const connectionCounts = new Map<string, number>();
  const metrics = { rooms: 0, connections: 0, commands: 0, errors: 0 };

  function originAllowed(request: IncomingMessage) {
    const site = request.headers['sec-fetch-site'];
    if (typeof site === 'string' && site !== 'same-origin' && site !== 'none') return false;
    const origin = request.headers.origin;
    if (!origin) return site === 'same-origin' || site === 'none';
    if (options.origin) return origin === options.origin;
    try {
      const url = new URL(origin);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function cookieSecure(request: IncomingMessage) {
    if (options.secure) return true;
    const proto = request.headers['x-forwarded-proto'];
    return proto === 'https';
  }

  function clientAddress(request: IncomingMessage) {
    const address = request.socket.remoteAddress ?? 'unknown';
    if (!options.trustLoopbackProxy || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) return address;
    const header = request.headers['x-forwarded-for'];
    const forwarded = typeof header === 'string' ? header.split(',').at(-1)?.trim() : undefined;
    return forwarded && isIP(forwarded) ? forwarded : address;
  }

  const io = new Server<ClientEvents, ServerEvents, Record<string, never>, { room: LiveRoom; seat: Seat }>(http, {
    serveClient: false,
    maxHttpBufferSize: 4096,
    allowRequest: (request, done) => done(null, originAllowed(request) && io.engine.clientsCount < 2200),
    connectTimeout: 5000,
    pingInterval: 12_000,
    pingTimeout: 8_000,
  });
  io.engine.on('headers', (headers) => {
    headers['cache-control'] = 'no-store';
  });

  function bindCookie(request: IncomingMessage, response: Response, room: LiveRoom, token: string) {
    response.cookie(cookieName(room.code), token, {
      httpOnly: true,
      secure: cookieSecure(request),
      sameSite: 'strict',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    });
    response.json({ code: room.code, protocol: PROTOCOL_VERSION });
  }

  function publish(room: LiveRoom, changed = true, resetTurn = true) {
    if (changed) room.version++;
    scheduleCpu(room);
    if (resetTurn) scheduleTurn(room);
    for (const seat of seats) {
      const socket = room.sockets[seat];
      if (socket?.connected) {
        socket.emit(
          'view',
          viewFor({
            room,
            you: seat,
            game: room.game,
            stats: room.stats,
            turnDeadline: room.turnDeadline,
            lastActions: room.lastActions,
            reactions: room.reactions,
          }),
        );
      }
    }
  }

  function clearTimers(room: LiveRoom) {
    if (room.cpuTimer) clearTimeout(room.cpuTimer);
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.cpuTimer = null;
    room.turnTimer = null;
    room.turnDeadline = null;
  }

  function apply(room: LiveRoom, seat: Seat, command: RoomAction): Ack {
    const fail = (error: string, code?: string): Ack => ({ ok: false, error, code });
    if (command.type === 'react') {
      const target = command.target;
      if (target !== undefined && (target === seat || !room.players[target])) return { ok: false, error: errorText.illegal, code: 'illegal' };
      room.reactions = [...room.reactions.slice(-7), { seat, stamp: command.stamp, at: Date.now(), target }];
      return { ok: true };
    }
    if (command.type === 'settings' || command.type === 'start' || command.type === 'next' || command.type === 'newSet') {
      if (command.type === 'settings') {
        const error = setSettings(room, seat, command.settings, !!room.game);
        if (error === 'not-host') return fail(errorText.not_host, 'not_host');
        if (error) return fail(errorText.bad_phase, 'bad_phase');
        return { ok: true };
      }
      if (command.type === 'start') {
        const error = canStart(room, seat, !!room.game);
        if (error === 'not-host') return fail(errorText.not_host, 'not_host');
        if (error === 'waiting-reconnect') return fail(errorText.waiting, 'waiting');
        if (error) return fail(errorText.bad_phase, 'bad_phase');
        room.difficulty = command.difficulty ?? room.difficulty;
        fillCpu(room, room.difficulty);
        room.gameNumber = 1;
        room.game = startMatch(room.settings.rules, randomInt);
        room.stats = emptyStats();
        room.lastActions = [null, null, null, null];
        room.revision++;
        log('info', 'match.start', { room: room.code, difficulty: room.difficulty });
        return { ok: true };
      }
      if (seat !== room.host) return fail(errorText.not_host, 'not_host');
      if (command.type === 'next' && room.game?.results && room.gameNumber < setLength) {
        room.game = nextGame(room.settings.rules, room.game, randomInt);
        room.gameNumber++;
        room.revision++;
        return { ok: true };
      }
      if (command.type === 'newSet' && room.game?.results) {
        room.game = null;
        room.gameNumber = 0;
        room.setNumber++;
        clearCpu(room);
        room.revision++;
        return { ok: true };
      }
      return fail(errorText.bad_phase, 'bad_phase');
    }
    if (!room.game) return fail(errorText.bad_phase, 'bad_phase');
    const next = isGameAction(command) ? applyGameAction(room.game, seat, command) : null;
    if (!next) return fail(errorText.illegal, 'illegal');
    const reachedResults = !room.game.results && !!next.results;
    room.game = next;
    room.lastActions[seat] = labelAction(command);
    if (!next.exchanges) room.revision++;
    if (reachedResults && next.results) room.stats = recordResults(room.stats, next.results);
    return { ok: true };
  }

  function isGameAction(command: RoomAction): command is GameAction {
    return (
      command.type === 'play' ||
      command.type === 'pass' ||
      command.type === 'cards' ||
      command.type === 'bomb' ||
      command.type === 'skipFour'
    );
  }

  function labelAction(action: RoomAction): string {
    if (action.type === 'play') return '出した';
    if (action.type === 'pass') return 'パス';
    if (action.type === 'cards') return '選択';
    if (action.type === 'bomb') return '指定';
    if (action.type === 'skipFour') return '見送り';
    return action.type;
  }

  function scheduleCpu(room: LiveRoom) {
    if (room.cpuTimer) return;
    const game = room.game;
    if (!game || game.results) return;
    const eligible = (seat: Seat) => !!room.players[seat]?.cpu && (!game.exchanges || !game.exchanges[seat]?.selected);
    const actor = game.exchanges ? seats.find(eligible) : (game.pending?.actor ?? game.turn);
    if (actor === undefined || actor === null || !eligible(actor)) return;
    const delay = cpuDelayMs(cpuMs);
    room.cpuTimer = setTimeout(() => {
      room.cpuTimer = null;
      if (room.game !== game) {
        scheduleCpu(room);
        return;
      }
      const difficulty = room.players[actor]?.difficulty ?? room.difficulty;
      const action = chooseCpuAction(game, actor, difficulty);
      if (action && apply(room, actor, action).ok) publish(room);
      else {
        const fallback = timeoutAction(game, actor);
        if (fallback && apply(room, actor, fallback).ok) publish(room);
        else scheduleCpu(room);
      }
    }, delay);
    room.cpuTimer.unref();
  }

  function scheduleTurn(room: LiveRoom) {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    const game = room.game;
    if (!game || game.results) {
      room.turnDeadline = null;
      return;
    }
    const actor = actingSeat(game);
    if (actor === null) {
      room.turnDeadline = null;
      return;
    }
    const player = room.players[actor];
    if (!player || player.cpu) {
      room.turnDeadline = null;
      return;
    }
    const limit = turnLimitMs(game, actor, turnMs);
    room.turnDeadline = Date.now() + limit;
    room.turnTimer = setTimeout(() => {
      room.turnTimer = null;
      if (room.game !== game) return;
      const action = timeoutAction(game, actor);
      if (action && apply(room, actor, action).ok) {
        log('info', 'turn.timeout', { room: room.code, seat: actor });
        publish(room);
      }
    }, limit);
    room.turnTimer.unref();
  }

  function expire(room: LiveRoom, now: number) {
    let changed = false;
    for (const seat of seats) {
      const player = room.players[seat];
      if (player?.deadline && player.deadline <= now) {
        changed = true;
        if (room.game) {
          player.cpu = true;
          player.token = null;
          player.deadline = null;
          player.connected = true;
          room.receipts[seat] = new Map();
        } else room.players[seat] = null;
      }
    }
    if (!changed) return;
    transferHost(room);
    const human = seats.find((seat) => room.players[seat] && !room.players[seat]!.cpu);
    if (!room.game) room.revision++;
    if (human === undefined) remove(room);
    else publish(room);
  }

  function remove(room: LiveRoom) {
    rooms.delete(room.code);
    clearTimers(room);
    for (const socket of room.sockets) socket?.disconnect();
    metrics.rooms = rooms.size;
    log('info', 'room.remove', { room: room.code });
  }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (now - room.lastActivity > idleMs) remove(room);
      else expire(room, now);
    }
    admission.sweep(now);
  }, options.sweepMs ?? 1000);
  sweep.unref();

  router.get('/health', (_request, response) => {
    response.json({ ok: true, protocol: PROTOCOL_VERSION });
  });
  router.get('/metrics', (_request, response) => {
    metrics.rooms = rooms.size;
    metrics.connections = io.engine.clientsCount;
    response.json(metrics);
  });
  router.use(
    '/api',
    (request, response, next) => {
      response.setHeader('Cache-Control', 'no-store');
      if (!originAllowed(request)) {
        response.status(403).json({ error: errorText.origin, code: 'origin' });
        return;
      }
      if (!admission.allow(clientAddress(request))) {
        response.status(429).json({ error: errorText.rate, code: 'rate' });
        return;
      }
      next();
    },
    express.json({ limit: '1kb' }),
  );

  function readName(request: Request, response: Response) {
    const parsed = nameSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: errorText.invalid_name, code: 'invalid_name' });
      return null;
    }
    return parsed.data.name;
  }

  router.post('/api/rooms', (request, response) => {
    const name = readName(request, response);
    if (!name) return;
    if (rooms.size >= 500) {
      response.status(503).json({ error: errorText.crowded, code: 'crowded' });
      return;
    }
    let code = randomBytes(8).toString('hex');
    while (rooms.has(code)) code = randomBytes(8).toString('hex');
    const host = makePlayer(name, Date.now() + graceMs);
    const room: LiveRoom = {
      ...emptyRoom(code, host, Date.now()),
      game: null,
      stats: emptyStats(),
      sockets: [null, null, null, null],
      receipts: [new Map(), new Map(), new Map(), new Map()],
      cpuTimer: null,
      turnTimer: null,
      turnDeadline: null,
      lastActions: [null, null, null, null],
      reactions: [],
      difficulty: 'normal',
    };
    rooms.set(code, room);
    metrics.rooms = rooms.size;
    log('info', 'room.create', { room: code });
    bindCookie(request, response, room, host.token!);
  });

  router.post('/api/rooms/:code/join', (request, response) => {
    const { code } = request.params;
    const name = readName(request, response);
    if (!name) return;
    if (!roomPattern.test(code)) {
      response.status(400).json({ error: errorText.invalid_code, code: 'invalid_code' });
      return;
    }
    const room = rooms.get(code);
    if (room) expire(room, Date.now());
    if (!room || !rooms.has(code)) {
      response.status(404).json({ error: errorText.missing, code: 'missing' });
      return;
    }
    const token = seatToken(request, code);
    const existing = token && room.players.find((player) => player?.token === token);
    if (existing) {
      bindCookie(request, response, room, token);
      return;
    }
    const player = makePlayer(name, Date.now() + graceMs);
    const error = joinRoom(room, player, !!room.game, Date.now());
    if (error === 'started') {
      response.status(409).json({ error: errorText.started, code: 'started' });
      return;
    }
    if (error === 'full') {
      response.status(409).json({ error: errorText.full, code: 'full' });
      return;
    }
    log('info', 'room.join', { room: code });
    bindCookie(request, response, room, player.token!);
    publish(room);
  });

  function seated(request: Request, response: Response) {
    const code = String(request.params.code ?? '');
    if (!roomPattern.test(code)) {
      response.status(400).json({ error: errorText.invalid_code, code: 'invalid_code' });
      return null;
    }
    const room = rooms.get(code);
    if (room) expire(room, Date.now());
    if (!room || !rooms.has(code)) {
      response.status(404).json({ error: errorText.missing, code: 'missing' });
      return null;
    }
    const token = seatToken(request, code);
    const seat = token ? seats.find((candidate) => room.players[candidate]?.token === token) : undefined;
    if (seat === undefined) {
      response.status(401).json({ error: errorText.seat, code: 'seat' });
      return null;
    }
    const player = room.players[seat]!;
    player.connected = true;
    player.deadline = Date.now() + graceMs;
    room.lastActivity = Date.now();
    return { room, seat };
  }

  router.get('/api/rooms/:code/view', (request, response) => {
    const found = seated(request, response);
    if (!found) return;
    response.json(
      viewFor({
        room: found.room,
        you: found.seat,
        game: found.room.game,
        stats: found.room.stats,
        turnDeadline: found.room.turnDeadline,
        lastActions: found.room.lastActions,
        reactions: found.room.reactions,
      }),
    );
  });

  router.post('/api/rooms/:code/command', (request, response) => {
    const found = seated(request, response);
    if (!found) return;
    const parsed = commandSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ ok: false, error: errorText.payload, code: 'payload' });
      return;
    }
    const command: Command = parsed.data as Command;
    const payload = JSON.stringify(command);
    const receipts = found.room.receipts[found.seat]!;
    const receipt = receipts.get(command.id);
    if (receipt) {
      response.json(receipt.payload === payload ? receipt.result : { ok: false, error: errorText.duplicate, code: 'duplicate' });
      return;
    }
    if (command.revision !== found.room.revision) {
      response.json({ ok: false, error: errorText.stale, code: 'stale' });
      return;
    }
    const result = apply(found.room, found.seat, command.action);
    receipts.set(command.id, { payload, result });
    if (receipts.size > 64) receipts.delete(receipts.keys().next().value!);
    if (result.ok) {
      found.room.lastActivity = Date.now();
      publish(found.room, true, command.action.type !== 'react');
    }
    response.json({
      ...result,
      view: viewFor({
        room: found.room,
        you: found.seat,
        game: found.room.game,
        stats: found.room.stats,
        turnDeadline: found.room.turnDeadline,
        lastActions: found.room.lastActions,
        reactions: found.room.reactions,
      }),
    });
  });

  router.use('/api', (error: unknown, _request: Request, response: Response, _next: express.NextFunction) => {
    const status = error && typeof error === 'object' && 'status' in error && error.status === 413 ? 413 : 400;
    metrics.errors++;
    response.status(status).json({ error: errorText.payload, code: 'payload' });
  });

  io.use((socket, next) => {
    const code: unknown = socket.handshake.auth?.code;
    if (typeof code !== 'string' || !roomPattern.test(code)) return next(new Error('INVALID'));
    const room = rooms.get(code);
    if (room) expire(room, Date.now());
    if (!room || !rooms.has(code)) return next(new Error('MISSING'));
    const token = seatToken(socket.request, code);
    const seat = token ? seats.find((candidate) => room.players[candidate]?.token === token) : undefined;
    if (seat === undefined) return next(new Error('SEAT'));
    const address = clientAddress(socket.request);
    if ((connectionCounts.get(address) ?? 0) >= 32) return next(new Error('LIMIT'));
    socket.data = { room, seat };
    next();
  });

  io.on('connection', (socket) => {
    const { room, seat } = socket.data;
    const player = room.players[seat]!;
    const address = clientAddress(socket.request);
    connectionCounts.set(address, (connectionCounts.get(address) ?? 0) + 1);
    const previous = room.sockets[seat];
    room.sockets[seat] = socket;
    player.connected = true;
    player.deadline = null;
    room.lastActivity = Date.now();
    if (previous && previous !== socket) {
      previous.emit('replaced');
      previous.disconnect();
    }
    publish(room, false);

    let windowEnd = Date.now() + 1000;
    let packets = 0;
    socket.on('command', (input, reply) => {
      if (typeof reply !== 'function') return;
      metrics.commands++;
      if (room.sockets[seat] !== socket || !rooms.has(room.code)) return reply({ ok: false, error: errorText.seat, code: 'seat' });
      if (Date.now() > windowEnd) {
        windowEnd = Date.now() + 1000;
        packets = 0;
      }
      if (++packets > 16) return reply({ ok: false, error: errorText.pace, code: 'pace' });
      const parsed = commandSchema.safeParse(input);
      if (!parsed.success) return reply({ ok: false, error: errorText.payload, code: 'payload' });
      const command: Command = parsed.data as Command;
      const payload = JSON.stringify(command);
      const receipts = room.receipts[seat]!;
      const receipt = receipts.get(command.id);
      if (receipt) return reply(receipt.payload === payload ? receipt.result : { ok: false, error: errorText.duplicate, code: 'duplicate' });
      if (command.revision !== room.revision) {
        socket.emit(
          'view',
          viewFor({
            room,
            you: seat,
            game: room.game,
            stats: room.stats,
            turnDeadline: room.turnDeadline,
            lastActions: room.lastActions,
            reactions: room.reactions,
          }),
        );
        return reply({ ok: false, error: errorText.stale, code: 'stale' });
      }
      const result = apply(room, seat, command.action);
      receipts.set(command.id, { payload, result });
      if (receipts.size > 64) receipts.delete(receipts.keys().next().value!);
      if (result.ok) {
        room.lastActivity = Date.now();
        publish(room, true, command.action.type !== 'react');
      }
      reply(result);
    });

    socket.on('disconnect', () => {
      const count = (connectionCounts.get(address) ?? 1) - 1;
      if (count) connectionCounts.set(address, count);
      else connectionCounts.delete(address);
      if (room.sockets[seat] !== socket || !rooms.has(room.code)) return;
      room.sockets[seat] = null;
      player.connected = false;
      player.deadline = Date.now() + graceMs;
      publish(room);
    });
  });

  http.on('close', () => {
    clearInterval(sweep);
    for (const room of rooms.values()) remove(room);
  });

  return { router, io, rooms };
}
