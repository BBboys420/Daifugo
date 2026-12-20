import type { Card, Seat } from '../domain/cards.js';
import type { Choice, Game } from '../domain/types.js';
import { choiceFor } from '../domain/engine.js';
import { effectiveReverse } from '../domain/moves.js';

export type CpuView = {
  seat: Seat;
  hand: Card[];
  counts: number[];
  choice: Choice | null;
  topLabel: string | null;
  reversed: boolean;
  revolution: boolean;
  pending: Game['pending'];
};

export function cpuView(game: Game, seat: Seat): CpuView {
  return {
    seat,
    hand: [...(game.hands[seat] ?? [])],
    counts: game.hands.map((hand) => hand.length),
    choice: choiceFor(game, seat),
    topLabel: game.top ? game.top.id : null,
    reversed: effectiveReverse(game.revolution, game.back),
    revolution: game.revolution,
    pending: game.pending,
  };
}
