import { cardRank, seats, type Seat } from '../domain/cards.js';
import { applyGameAction, choiceFor } from '../domain/engine.js';
import { createGame } from '../domain/deal.js';
import type { Game, GameAction, Placement } from '../domain/types.js';
import type { Rules } from '../domain/rules.js';

export const setLength = 4;

export type Match = {
  game: Game | null;
  gameNumber: number;
  setNumber: number;
  previous: Placement[];
  stats: MatchStats;
};

export type MatchStats = {
  games: number;
  wins: Record<Seat, number>;
  finishes: Record<Seat, number[]>;
};

export function emptyStats(): MatchStats {
  return { games: 0, wins: { 0: 0, 1: 0, 2: 0, 3: 0 }, finishes: { 0: [], 1: [], 2: [], 3: [] } };
}

export function startMatch(rules: Rules, randomIndex: (exclusive: number) => number): Game {
  return createGame(rules, [], randomIndex);
}

export function nextGame(rules: Rules, previous: Game, randomIndex: (exclusive: number) => number): Game {
  return createGame(rules, previous.results ?? [], randomIndex, previous.blind);
}

export function applyMatchAction(game: Game, seat: Seat, action: GameAction): Game | null {
  return applyGameAction(game, seat, action);
}

export function actingSeat(game: Game): Seat | null {
  if (game.results) return null;
  if (game.exchanges) {
    const seat = seats.find((candidate) => choiceFor(game, candidate));
    return seat ?? null;
  }
  return game.pending?.actor ?? game.turn;
}

export function recordResults(stats: MatchStats, results: Placement[]): MatchStats {
  const next: MatchStats = {
    games: stats.games + 1,
    wins: { ...stats.wins },
    finishes: {
      0: [...stats.finishes[0]],
      1: [...stats.finishes[1]],
      2: [...stats.finishes[2]],
      3: [...stats.finishes[3]],
    },
  };
  for (const item of results) {
    next.finishes[item.seat].push(item.rank);
    if (item.rank === 1) next.wins[item.seat] += 1;
  }
  return next;
}

export function winRate(stats: MatchStats, seat: Seat): number {
  if (!stats.games) return 0;
  return stats.wins[seat] / stats.games;
}

export function turnLimitMs(game: Game, seat: Seat, turnMs: number) {
  const choice = choiceFor(game, seat);
  if (choice?.type === 'turn' && choice.canPass && choice.moves.length === 0) return 3000;
  return turnMs;
}

export function timeoutAction(game: Game, seat: Seat): GameAction | null {
  const choice = choiceFor(game, seat);
  if (!choice) return null;
  if (choice.type === 'turn') {
    if (choice.canPass) return { type: 'pass' };
    const move = choice.moves[0];
    return move ? { type: 'play', move: move.id } : null;
  }
  if (choice.type === 'bomb') {
    const rank = choice.ranks[0];
    return rank ? { type: 'bomb', rank } : null;
  }
  if (choice.type === 'four' && !choice.cards.length) return { type: 'skipFour' };
  const cards =
    choice.type === 'exchange' && choice.lower
      ? [...choice.cards].sort((a, b) => cardRank(b) - cardRank(a)).slice(0, choice.count)
      : choice.cards.slice(0, choice.count);
  return { type: 'cards', cards };
}
