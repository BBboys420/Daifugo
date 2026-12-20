import type { Card, Suit } from '../domain/cards.js';
import type { Choice, GameAction, Placement, PublicPlay, Seat } from '../domain/types.js';
import type { Move } from '../domain/moves.js';
import type { Settings } from '../domain/rules.js';
import type { Difficulty } from '../cpu/strategy.js';
import type { MatchStats } from '../orchestration/match.js';

export const PROTOCOL_VERSION = 2;
export const roomPattern = /^[a-f0-9]{16}$/;
export const setLength = 4;

export type RoomAction =
  | GameAction
  | { type: 'settings'; settings: Settings }
  | { type: 'start'; difficulty?: Difficulty }
  | { type: 'next' }
  | { type: 'newSet' }
  | { type: 'react'; stamp: Stamp; target?: Seat };

export const stamps = ['nice', 'wow', 'think', 'gg', 'hurry', 'poke', 'attack'] as const;
export type Stamp = (typeof stamps)[number];

export type Command = { id: string; revision: number; action: RoomAction };
export type Ack = { ok: true } | { ok: false; error: string; code?: string };

export type SeatView = {
  seat: Seat;
  name: string;
  cpu: boolean;
  connected: boolean;
  deadline: number | null;
  count: number;
  previousRank: number | null;
  status: 'active' | 'passed' | 'valid' | 'foul' | 'downfall';
  exchangeReady: boolean;
  lastAction: string | null;
  difficulty: Difficulty | null;
};

export type RoomView = {
  protocol: typeof PROTOCOL_VERSION;
  code: string;
  revision: number;
  version: number;
  phase: 'lobby' | 'exchange' | 'playing' | 'results';
  you: Seat;
  host: Seat;
  settings: Settings;
  setNumber: number;
  gameNumber: number;
  seats: SeatView[];
  hand: Card[];
  choice: Choice | null;
  field: { cards: Card[]; label: string; seat: Seat } | null;
  topMove: Move | null;
  plays: PublicPlay[];
  turn: Seat | null;
  pending: 'seven' | 'ten' | 'bomb' | 'four' | null;
  revolution: boolean;
  back: boolean;
  direction: 1 | -1;
  suitLock: Suit[] | null;
  numberLock: boolean;
  notices: string[];
  results: Placement[] | null;
  stats: MatchStats;
  turnDeadline: number | null;
  reactions: { seat: Seat; stamp: Stamp; at: number; target?: Seat }[];
  connection: 'connected' | 'replaced';
};

export interface ClientEvents {
  command: (command: Command, ack: (result: Ack) => void) => void;
}

export interface ServerEvents {
  view: (view: RoomView) => void;
  replaced: () => void;
}
