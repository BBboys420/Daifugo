import type { Card, Rank, Seat, Suit } from './cards.js';
export type { Seat };
import type { Move } from './moves.js';
import type { Rules } from './rules.js';

export const titles = ['大富豪', '富豪', '貧民', '大貧民'] as const;
export type Placement = { seat: Seat; rank: number; reason: 'valid' | 'last' | 'foul' | 'downfall' };
export type PublicPlay = { pile: number; seat: Seat; cards: Card[]; label: string };
export type Exchange = { count: number; lower: boolean; target: Seat; selected?: Card[] };
export type Pending =
  | { type: 'seven'; actor: Seat; count: number; target: Seat }
  | { type: 'ten'; actor: Seat; count: number }
  | { type: 'bomb'; actor: Seat; count: number; chosen: Rank[] }
  | { type: 'four'; actor: Seat; cutter: Seat; queue: Seat[] };

export type PlayEffects = {
  actor: Seat;
  choices: { type: 'seven' | 'ten' | 'bomb'; count: number }[];
  eight: boolean;
  cut: string | false | undefined;
  skip: number;
};

export type Game = {
  rules: Rules;
  hands: Card[][];
  blind: Card[];
  table: Card[];
  archive: Card[];
  plays: PublicPlay[];
  pile: number;
  top: Move | null;
  lead: Seat;
  turn: Seat;
  passed: Seat[];
  revolution: boolean;
  back: boolean;
  direction: 1 | -1;
  suitLock: Suit[] | null;
  numberLock: boolean;
  previous: Placement[];
  finished: Seat[];
  fouls: Seat[];
  fallen: Seat | null;
  results: Placement[] | null;
  exchanges: Exchange[] | null;
  pending: Pending | null;
  playEffects?: PlayEffects;
  notices: string[];
};

export type GameAction =
  | { type: 'play'; move: string }
  | { type: 'pass' }
  | { type: 'cards'; cards: Card[] }
  | { type: 'bomb'; rank: Rank }
  | { type: 'skipFour' };

export type Choice =
  | { type: 'turn'; moves: Move[]; canPass: boolean }
  | { type: 'exchange' | 'seven' | 'ten' | 'four'; count: number; cards: Card[]; target?: Seat; lower?: boolean }
  | { type: 'bomb'; ranks: Rank[]; count: number };
