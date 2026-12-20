import { describe, expect, it } from 'vitest';
import { chooseCpuAction } from '../src/cpu/strategy.js';
import { cpuView } from '../src/cpu/view.js';
import { createGame } from '../src/domain/deal.js';
import { applyGameAction, choiceFor } from '../src/domain/engine.js';
import { seats } from '../src/domain/cards.js';
import { presetRules } from '../src/domain/rules.js';
import { conservation, seeded } from './helpers.js';

function playOut(seed: number, preset: 'basic' | 'federation', difficulty: 'easy' | 'normal' | 'hard') {
  let game = createGame(presetRules(preset), [], seeded(seed));
  for (let step = 0; step < 400 && !game.results; step++) {
    const seat = game.exchanges ? seats.find((candidate) => choiceFor(game, candidate)) : (game.pending?.actor ?? game.turn);
    if (seat === undefined) throw new Error('no actor');
    const view = cpuView(game, seat);
    expect(view.hand).toEqual(game.hands[seat]);
    expect(Object.keys(view)).not.toContain('hands');
    const action = chooseCpuAction(game, seat, difficulty, () => 0.2);
    expect(action).not.toBeNull();
    const next = applyGameAction(game, seat, action!);
    expect(next).not.toBeNull();
    game = next!;
    expect(conservation(game)).toBe(true);
  }
  expect(game.results?.map((item) => item.rank)).toEqual([1, 2, 3, 4]);
  return game;
}

describe('cpu self play', () => {
  it('finishes basic and federation games without breaking card counts', () => {
    for (const seed of [1, 2, 3, 7, 11]) {
      playOut(seed, 'basic', 'normal');
      playOut(seed + 20, 'federation', 'hard');
    }
  });

  it('lets easy cpu finish a game with only legal actions', () => {
    playOut(99, 'basic', 'easy');
  });

  it('finishes a local-rule game that includes bombs, passes, and exchange', () => {
    const rules = {
      ...presetRules('federation'),
      queenBomb: true,
      sevenPass: true,
      tenDiscard: true,
      fourStop: true,
      fiveSkip: true,
      nineReverse: true,
      jackBack: true,
    };
    let game = createGame(rules, [], seeded(42));
    for (let step = 0; step < 500 && !game.results; step++) {
      const seat = game.exchanges ? seats.find((candidate) => choiceFor(game, candidate)) : (game.pending?.actor ?? game.turn);
      if (seat === undefined) throw new Error('no actor');
      const action = chooseCpuAction(game, seat, 'normal', () => 0.2);
      expect(action).not.toBeNull();
      const next = applyGameAction(game, seat, action!);
      expect(next).not.toBeNull();
      game = next!;
      expect(conservation(game)).toBe(true);
    }
    expect(game.results?.map((item) => item.rank)).toEqual([1, 2, 3, 4]);

    game = createGame(rules, game.results ?? [], seeded(43));
    for (let step = 0; step < 500 && !game.results; step++) {
      const seat = game.exchanges ? seats.find((candidate) => choiceFor(game, candidate)) : (game.pending?.actor ?? game.turn);
      if (seat === undefined) throw new Error('no actor');
      const action = chooseCpuAction(game, seat, 'easy', () => 0.4);
      expect(action).not.toBeNull();
      const next = applyGameAction(game, seat, action!);
      expect(next).not.toBeNull();
      game = next!;
    }
    expect(game.results?.map((item) => item.rank)).toEqual([1, 2, 3, 4]);
  });
});
