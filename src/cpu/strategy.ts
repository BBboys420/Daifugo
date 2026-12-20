import { cardRank, type Rank } from '../domain/cards.js';
import { isFoul } from '../domain/engine.js';
import { moveStrength } from '../domain/moves.js';
import type { Game, GameAction } from '../domain/types.js';
import { cpuView, type CpuView } from './view.js';

export type Difficulty = 'easy' | 'normal' | 'hard';

function pickEasy(view: CpuView, random: () => number): GameAction | null {
  const choice = view.choice;
  if (!choice) return null;
  if (choice.type === 'turn') {
    if (choice.moves.length && (!choice.canPass || random() > 0.35)) {
      const move = choice.moves[Math.floor(random() * choice.moves.length)];
      if (move) return { type: 'play', move: move.id };
    }
    if (choice.canPass) return { type: 'pass' };
    const fallback = choice.moves[0];
    return fallback ? { type: 'play', move: fallback.id } : null;
  }
  if (choice.type === 'bomb') {
    const rank = choice.ranks[0];
    return rank ? { type: 'bomb', rank } : null;
  }
  return pickCards(choice, false);
}

function pickNormal(game: Game, view: CpuView): GameAction | null {
  const choice = view.choice;
  if (!choice) return null;
  if (choice.type === 'turn') {
    const ordered = [...choice.moves].sort(
      (a, b) => b.cards.length - a.cards.length || moveStrength(a, view.reversed) - moveStrength(b, view.reversed),
    );
    const move = ordered.find((candidate) => candidate.cards.length !== view.hand.length || !isFoul(game, candidate));
    if (move) return { type: 'play', move: move.id };
    if (choice.canPass) return { type: 'pass' };
    const fallback = ordered[0];
    return fallback ? { type: 'play', move: fallback.id } : null;
  }
  if (choice.type === 'bomb') {
    const rank = choice.ranks[0];
    return rank ? { type: 'bomb', rank } : null;
  }
  return pickCards(choice, true);
}

function pickHard(game: Game, view: CpuView): GameAction | null {
  const choice = view.choice;
  if (!choice) return null;
  if (choice.type === 'turn') {
    const finishing = choice.moves.filter((move) => move.cards.length === view.hand.length && !isFoul(game, move));
    if (finishing[0]) return { type: 'play', move: finishing[0].id };
    const safe = choice.moves.filter((move) => !isFoul(game, move) || move.cards.length !== view.hand.length);
    const ordered = [...(safe.length ? safe : choice.moves)].sort((a, b) => {
      const aJoker = a.cards.some((card) => cardRank(card) === 16) ? 1 : 0;
      const bJoker = b.cards.some((card) => cardRank(card) === 16) ? 1 : 0;
      return aJoker - bJoker || b.cards.length - a.cards.length || moveStrength(a, view.reversed) - moveStrength(b, view.reversed);
    });
    const opponentLow = view.counts.some((count, seat) => seat !== view.seat && count > 0 && count <= 2);
    if (choice.canPass && opponentLow && ordered[0] && moveStrength(ordered[0], view.reversed) >= 13) {
      return { type: 'pass' };
    }
    if (ordered[0]) return { type: 'play', move: ordered[0].id };
    if (choice.canPass) return { type: 'pass' };
    return null;
  }
  if (choice.type === 'bomb') {
    const rank = [...choice.ranks].sort((a, b) => b - a)[0];
    return rank ? { type: 'bomb', rank } : null;
  }
  return pickCards(choice, true);
}

function pickCards(choice: NonNullable<CpuView['choice']>, strongFirst: boolean): GameAction | null {
  if (choice.type === 'turn' || choice.type === 'bomb') return null;
  if (choice.type === 'four' && !choice.cards.length) return { type: 'skipFour' };
  const lowerExchange = choice.type === 'exchange' && choice.lower;
  const cards = [...choice.cards]
    .sort((a, b) => (strongFirst || lowerExchange ? cardRank(b) - cardRank(a) : cardRank(a) - cardRank(b)))
    .slice(0, choice.count);
  return { type: 'cards', cards };
}

export function chooseCpuAction(
  game: Game,
  seat: CpuView['seat'],
  difficulty: Difficulty,
  random: () => number = Math.random,
): GameAction | null {
  const view = cpuView(game, seat);
  if (difficulty === 'easy') return pickEasy(view, random);
  if (difficulty === 'hard') return pickHard(game, view);
  return pickNormal(game, view);
}

export function cpuDelayMs(base: number, random: () => number = Math.random): number {
  const min = Math.max(400, Math.round(base * 0.7));
  const max = Math.round(base * 1.4);
  return min + Math.floor(random() * (max - min + 1));
}

export type { Rank };
