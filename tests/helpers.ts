import { deckOf, type Card } from '../src/domain/cards.js';
import { createGame } from '../src/domain/deal.js';
import { applyGameAction, choiceFor } from '../src/domain/engine.js';
import { presetRules, type Rules } from '../src/domain/rules.js';
import type { Game, GameAction, Placement, Seat } from '../src/domain/types.js';
import type { Move } from '../src/domain/moves.js';
import { seats } from '../src/domain/cards.js';

export const basic = presetRules('basic');
export const federation = presetRules('federation');

export function fixture(hands: Card[][], rules: Partial<Rules> = {}, placements: Placement[] = []): Game {
  const game = createGame({ ...basic, exchange: false, ...rules }, placements, () => 0);
  game.hands = hands.map((hand) => [...hand]);
  game.blind = [];
  game.archive = deckOf(game.rules.jokers).filter((card) => !hands.some((hand) => hand.includes(card)));
  game.turn = 0;
  game.lead = 0;
  return game;
}

export function apply(game: Game, seat: Seat, action: GameAction): Game {
  const result = applyGameAction(game, seat, action);
  if (!result) throw new Error(`Seat ${seat} could not perform ${JSON.stringify(action)}`);
  return result;
}

export function findMove(game: Game, seat: Seat, cards: Card[], kind: Move['kind'] = 'group') {
  const choice = choiceFor(game, seat);
  return choice?.type === 'turn'
    ? choice.moves.find(
        (move) => move.kind === kind && move.cards.length === cards.length && move.cards.every((card) => cards.includes(card)),
      )
    : undefined;
}

export function play(game: Game, seat: Seat, cards: Card[], kind: Move['kind'] = 'group') {
  const move = findMove(game, seat, cards, kind);
  if (!move) throw new Error(`Seat ${seat} could not play ${cards}`);
  return apply(game, seat, { type: 'play', move: move.id });
}

export function conservation(game: Game) {
  const all = [...game.hands.flat(), ...game.archive, ...game.blind, ...game.table];
  return all.sort().join() === deckOf(game.rules.jokers).sort().join();
}

export function seeded(seed: number) {
  return (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % max;
  };
}

export { seats };
