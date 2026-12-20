import { randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { chooseCpuAction, cpuDelayMs, type Difficulty } from '../cpu/strategy.js';
import { deckOf, ranks, seats, type Seat } from '../domain/cards.js';
import { applyGameAction } from '../domain/engine.js';
import { ruleKeys, type RuleKey } from '../domain/rules.js';
import type { Game, GameAction } from '../domain/types.js';
import { actingSeat, emptyStats, nextGame, recordResults, startMatch, timeoutAction, turnLimitMs, type MatchStats } from '../orchestration/match.js';
import { errorText } from '../protocol/errors.js';
import { roomPattern, setLength, stamps, type Ack, type Command, type RoomAction, type Stamp } from '../protocol/protocol.js';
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

export type Receipt = { id: string; payload: string; result: Ack };

export type Table = Room & {
  game: Game | null;
  stats: MatchStats;
  receipts: Receipt[][];
  turnDeadline: number | null;
  cpuDueAt: number | null;
  lastActions: (string | null)[];
  reactions: { seat: Seat; stamp: Stamp; at: number; target?: Seat }[];
  difficulty: Difficulty;
};

export const nameSchema = z.strictObject({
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

export const commandSchema = z.strictObject({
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

export function makePlayer(name: string, deadline: number | null, cpu = false, difficulty: Difficulty = 'normal'): Participant {
  return {
    name,
    cpu,
    token: cpu ? null : randomBytes(32).toString('hex'),
    connected: cpu,
    deadline,
    difficulty,
  };
}

export function newTable(code: string, host: Participant, now: number): Table {
  return {
    ...emptyRoom(code, host, now),
    game: null,
    stats: emptyStats(),
    receipts: [[], [], [], []],
    turnDeadline: null,
    cpuDueAt: null,
    lastActions: [null, null, null, null],
    reactions: [],
    difficulty: 'normal',
  };
}

export function newRoomCode(taken: (code: string) => boolean): string {
  let code = randomBytes(8).toString('hex');
  while (taken(code)) code = randomBytes(8).toString('hex');
  return code;
}

export function seatOf(table: Table, token: string | null): Seat | undefined {
  if (!token) return undefined;
  return seats.find((seat) => table.players[seat]?.token === token);
}

export function viewOf(table: Table, seat: Seat) {
  return viewFor({
    room: table,
    you: seat,
    game: table.game,
    stats: table.stats,
    turnDeadline: table.turnDeadline,
    lastActions: table.lastActions,
    reactions: table.reactions,
  });
}

function fail(error: string, code?: string): Ack {
  return { ok: false, error, code };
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

export function applyTable(table: Table, seat: Seat, command: RoomAction): Ack {
  if (command.type === 'react') {
    const target = command.target;
    if (target !== undefined && (target === seat || !table.players[target])) return fail(errorText.illegal, 'illegal');
    table.reactions = [...table.reactions.slice(-7), { seat, stamp: command.stamp, at: Date.now(), target }];
    return { ok: true };
  }
  if (command.type === 'settings' || command.type === 'start' || command.type === 'next' || command.type === 'newSet') {
    if (command.type === 'settings') {
      const error = setSettings(table, seat, command.settings, !!table.game);
      if (error === 'not-host') return fail(errorText.not_host, 'not_host');
      if (error) return fail(errorText.bad_phase, 'bad_phase');
      return { ok: true };
    }
    if (command.type === 'start') {
      const error = canStart(table, seat, !!table.game);
      if (error === 'not-host') return fail(errorText.not_host, 'not_host');
      if (error === 'waiting-reconnect') return fail(errorText.waiting, 'waiting');
      if (error) return fail(errorText.bad_phase, 'bad_phase');
      table.difficulty = command.difficulty ?? table.difficulty;
      fillCpu(table, table.difficulty);
      table.gameNumber = 1;
      table.game = startMatch(table.settings.rules, randomInt);
      table.stats = emptyStats();
      table.lastActions = [null, null, null, null];
      table.revision++;
      return { ok: true };
    }
    if (seat !== table.host) return fail(errorText.not_host, 'not_host');
    if (command.type === 'next' && table.game?.results && table.gameNumber < setLength) {
      table.game = nextGame(table.settings.rules, table.game, randomInt);
      table.gameNumber++;
      table.revision++;
      return { ok: true };
    }
    if (command.type === 'newSet' && table.game?.results) {
      table.game = null;
      table.gameNumber = 0;
      table.setNumber++;
      clearCpu(table);
      table.revision++;
      return { ok: true };
    }
    return fail(errorText.bad_phase, 'bad_phase');
  }
  if (!table.game) return fail(errorText.bad_phase, 'bad_phase');
  const next = isGameAction(command) ? applyGameAction(table.game, seat, command) : null;
  if (!next) return fail(errorText.illegal, 'illegal');
  const reachedResults = !table.game.results && !!next.results;
  table.game = next;
  table.lastActions[seat] = labelAction(command);
  if (!next.exchanges) table.revision++;
  if (reachedResults && next.results) table.stats = recordResults(table.stats, next.results);
  return { ok: true };
}

export function acceptCommand(table: Table, seat: Seat, command: Command): Ack {
  const payload = JSON.stringify(command);
  const receipts = table.receipts[seat]!;
  const receipt = receipts.find((item) => item.id === command.id);
  if (receipt) return receipt.payload === payload ? receipt.result : fail(errorText.duplicate, 'duplicate');
  if (command.revision !== table.revision) return fail(errorText.stale, 'stale');
  const result = applyTable(table, seat, command.action);
  receipts.push({ id: command.id, payload, result });
  if (receipts.length > 64) receipts.shift();
  if (result.ok) {
    table.version++;
    table.lastActivity = Date.now();
  }
  return result;
}

function cpuActor(table: Table): Seat | null {
  const game = table.game;
  if (!game || game.results) return null;
  const eligible = (seat: Seat) => !!table.players[seat]?.cpu && (!game.exchanges || !game.exchanges[seat]?.selected);
  const actor = game.exchanges ? seats.find(eligible) : (game.pending?.actor ?? game.turn);
  if (actor === undefined || actor === null || !eligible(actor)) return null;
  return actor;
}

function scheduleClocks(table: Table, now: number, cpuMs: number, turnMs: number, resetTurn: boolean) {
  const actor = cpuActor(table);
  if (actor === null) table.cpuDueAt = null;
  else if (table.cpuDueAt === null) table.cpuDueAt = now + cpuDelayMs(cpuMs);
  if (!resetTurn) return;
  const game = table.game;
  if (!game || game.results) {
    table.turnDeadline = null;
    return;
  }
  const human = actingSeat(game);
  const player = human === null ? null : table.players[human];
  table.turnDeadline = !player || player.cpu || human === null ? null : now + turnLimitMs(game, human, turnMs);
}

export function tickTable(table: Table, now: number, cpuMs: number, turnMs: number): boolean {
  let changed = false;
  if (table.turnDeadline && now >= table.turnDeadline && table.game) {
    const actor = actingSeat(table.game);
    const action = actor === null ? null : timeoutAction(table.game, actor);
    if (actor !== null && action && applyTable(table, actor, action).ok) {
      table.version++;
      changed = true;
    }
    table.turnDeadline = null;
  }
  const actor = cpuActor(table);
  if (actor !== null && table.game) {
    if (table.cpuDueAt === null) table.cpuDueAt = now + cpuDelayMs(cpuMs);
    else if (now >= table.cpuDueAt) {
      table.cpuDueAt = null;
      const difficulty = table.players[actor]?.difficulty ?? table.difficulty;
      const action = chooseCpuAction(table.game, actor, difficulty) ?? timeoutAction(table.game, actor);
      if (action && applyTable(table, actor, action).ok) {
        table.version++;
        changed = true;
      }
    }
  }
  scheduleClocks(table, now, cpuMs, turnMs, changed);
  return changed;
}

export function touchSeat(table: Table, seat: Seat, now: number, graceMs: number) {
  const player = table.players[seat];
  if (!player || player.cpu) return;
  player.connected = true;
  player.deadline = now + graceMs;
  table.lastActivity = now;
}

export function expireTable(table: Table, now: number): 'removed' | 'changed' | null {
  let changed = false;
  for (const seat of seats) {
    const player = table.players[seat];
    if (player?.deadline && player.deadline <= now) {
      changed = true;
      if (table.game) {
        player.cpu = true;
        player.token = null;
        player.deadline = null;
        player.connected = true;
        table.receipts[seat] = [];
      } else table.players[seat] = null;
    }
  }
  if (!changed) return null;
  transferHost(table);
  const human = seats.find((seat) => table.players[seat] && !table.players[seat]!.cpu);
  if (!table.game) table.revision++;
  table.version++;
  return human === undefined ? 'removed' : 'changed';
}

export function joinTable(table: Table, name: string, token: string | null, now: number, graceMs: number) {
  const existing = token ? table.players.find((player) => player?.token === token) : undefined;
  if (existing?.token) return { token: existing.token, created: false as const };
  const player = makePlayer(name, now + graceMs);
  const error = joinRoom(table, player, !!table.game, now);
  if (error) return { error };
  table.version++;
  return { token: player.token!, created: true as const };
}

export { roomPattern };
