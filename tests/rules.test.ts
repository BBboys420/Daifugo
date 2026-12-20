import { describe, expect, it } from 'vitest';
import { disabledRules, normalizeRules, presetRules } from '../src/domain/rules.js';
import { availableMoves, effectiveReverse } from '../src/domain/moves.js';
import { explainSelection } from '../src/domain/explain.js';
import { createGame } from '../src/domain/deal.js';
import { applyGameAction, choiceFor, isFoul } from '../src/domain/engine.js';
import { apply, basic, conservation, federation, findMove, fixture, play, seeded } from './helpers.js';

describe('rule settings', () => {
  it('turns off joker-dependent rules when there are no jokers', () => {
    const rules = normalizeRules({ ...presetRules('federation'), jokers: 0 });
    expect(rules.wild).toBe(false);
    expect(rules.spadeThree).toBe(false);
    expect(disabledRules({ ...presetRules('basic'), jokers: 0 }).wild).toMatch(/ジョーカー/);
  });
});

describe('deal', () => {
  it.each([0, 1, 2] as const)('deals 13 cards with %i jokers', (jokers) => {
    const game = createGame({ ...basic, jokers }, [], seeded(11));
    expect(game.hands.map((hand) => hand.length)).toEqual([13, 13, 13, 13]);
    expect(game.blind).toHaveLength(jokers);
    expect(conservation(game)).toBe(true);
  });
});

describe('basic plays', () => {
  it('rejects a pass on an empty field and a weaker card', () => {
    const game = fixture([
      ['S3', 'S4', 'S6'],
      ['H3', 'D3', 'H4', 'H5'],
      ['D4', 'C4'],
      ['C3', 'C5'],
    ]);
    expect(applyGameAction(game, 0, { type: 'pass' })).toBeNull();
    const next = play(game, 0, ['S4']);
    expect(findMove(next, 1, ['H3'])).toBeUndefined();
    expect(findMove(next, 1, ['H5'])).toBeTruthy();
  });

  it('lets a joker beat a 2 and treats a joker as strongest', () => {
    let game = fixture(
      [
        ['S15', 'S3'],
        ['JK1', 'H4'],
        ['D5'],
        ['C6'],
      ],
      { jokers: 1 },
    );
    game = play(game, 0, ['S15']);
    game = play(game, 1, ['JK1']);
    expect(game.top?.cards).toEqual(['JK1']);
  });

  it('explains why a weaker selection cannot be played', () => {
    let game = fixture(
      [
        ['S8', 'S3'],
        ['H4', 'H9'],
        ['D5'],
        ['C6'],
      ],
      { eightCut: false },
    );
    game = play(game, 0, ['S8']);
    const explained = explainSelection(game.hands[1]!, ['H4'], game.rules, {
      top: game.top,
      suitLock: game.suitLock,
      numberLock: game.numberLock,
      reversed: effectiveReverse(game.revolution, game.back),
    });
    expect(explained.ok).toBe(false);
  });
});

describe('special rules', () => {
  it('reverses strength on a four of a kind revolution', () => {
    let game = fixture(
      [
        ['S5', 'H5', 'D5', 'C5', 'S9'],
        ['S10', 'H3'],
        ['D8'],
        ['C7'],
      ],
      { revolution: true },
    );
    game = play(game, 0, ['S5', 'H5', 'D5', 'C5']);
    expect(game.revolution).toBe(true);
  });

  it('clears the field on an eight cut', () => {
    let game = fixture(
      [
        ['S8', 'S3'],
        ['H9'],
        ['D10'],
        ['C11'],
      ],
      { eightCut: true },
    );
    game = play(game, 0, ['S8']);
    expect(game.top).toBeNull();
    expect(game.turn).toBe(0);
  });

  it('lets a spade 3 beat a single joker', () => {
    let game = fixture(
      [
        ['JK1', 'S4'],
        ['S3', 'H5'],
        ['D6'],
        ['C7'],
      ],
      { jokers: 1, spadeThree: true },
    );
    game = play(game, 0, ['JK1']);
    const move = findMove(game, 1, ['S3']);
    expect(move?.exception).toBe('spadeThree');
    game = play(game, 1, ['S3']);
    expect(game.top).toBeNull();
  });

  it('locks suits after two matching plays', () => {
    let game = fixture(
      [
        ['S4', 'S9'],
        ['S6', 'H6'],
        ['S8', 'D8'],
        ['C10'],
      ],
      { suitLock: true },
    );
    game = play(game, 0, ['S4']);
    game = play(game, 1, ['S6']);
    expect(game.suitLock).toEqual(['S']);
    expect(findMove(game, 2, ['D8'])).toBeUndefined();
    expect(findMove(game, 2, ['S8'])).toBeTruthy();
  });

  it('marks a finish with a 2 as a foul when the foul rule is on', () => {
    const game = fixture(
      [
        ['S15'],
        ['H3'],
        ['D4'],
        ['C5'],
      ],
      { foul: true },
    );
    const move = findMove(game, 0, ['S15']);
    expect(move && isFoul(game, move)).toBe(true);
    const next = play(game, 0, ['S15']);
    expect(next.fouls).toContain(0);
  });

  it('starts a seven-pass pending choice', () => {
    let game = fixture(
      [
        ['S7', 'S3', 'S4'],
        ['H5'],
        ['D6'],
        ['C8'],
      ],
      { sevenPass: true },
    );
    game = play(game, 0, ['S7']);
    expect(game.pending?.type).toBe('seven');
    game = apply(game, 0, { type: 'cards', cards: ['S3'] });
    expect(game.hands[1]).toContain('S3');
    expect(conservation(game)).toBe(true);
  });

  it('discards cards for a ten play', () => {
    let game = fixture(
      [
        ['S10', 'S3', 'S4'],
        ['H5'],
        ['D6'],
        ['C8'],
      ],
      { tenDiscard: true },
    );
    game = play(game, 0, ['S10']);
    expect(game.pending?.type).toBe('ten');
    game = apply(game, 0, { type: 'cards', cards: ['S3'] });
    expect(game.hands[0]).not.toContain('S3');
  });

  it('reverses direction on a nine', () => {
    let game = fixture(
      [
        ['S9', 'S3'],
        ['H4'],
        ['D5'],
        ['C6'],
      ],
      { nineReverse: true },
    );
    game = play(game, 0, ['S9']);
    expect(game.direction).toBe(-1);
  });

  it('temporarily reverses strength on a jack', () => {
    let game = fixture(
      [
        ['S11', 'S3'],
        ['H4'],
        ['D5'],
        ['C6'],
      ],
      { jackBack: true },
    );
    game = play(game, 0, ['S11']);
    expect(game.back).toBe(true);
  });

  it('asks for a bomb rank after a queen', () => {
    let game = fixture(
      [
        ['S12', 'S3'],
        ['H4', 'H12'],
        ['D5'],
        ['C6'],
      ],
      { queenBomb: true },
    );
    game = play(game, 0, ['S12']);
    expect(game.pending?.type).toBe('bomb');
    game = apply(game, 0, { type: 'bomb', rank: 4 });
    expect(game.hands[1]).not.toContain('H4');
  });

  it('offers a four-stop response after an eight cut when both rules are on', () => {
    let game = fixture(
      [
        ['S8', 'S3'],
        ['H4', 'H9'],
        ['D5'],
        ['C6'],
      ],
      { eightCut: true, fourStop: true },
    );
    game = play(game, 0, ['S8']);
    expect(game.pending?.type).toBe('four');
    game = apply(game, 1, { type: 'cards', cards: ['H4'] });
    expect(game.top).toBeNull();
    expect(game.lead).toBe(1);
  });

  it('cancels jack-back reverse while a revolution is active', () => {
    let game = fixture(
      [
        ['S5', 'H5', 'D5', 'C5', 'S11'],
        ['H6'],
        ['D7'],
        ['C8'],
      ],
      { revolution: true, jackBack: true },
    );
    game = play(game, 0, ['S5', 'H5', 'D5', 'C5']);
    expect(game.revolution).toBe(true);
    game.turn = 0;
    game.top = null;
    game.table = [];
    game = play(game, 0, ['S11']);
    expect(game.back).toBe(true);
    expect(game.revolution !== game.back).toBe(false);
  });

  it('enumerates stairs when the stair rule is on', () => {
    const moves = availableMoves(['S3', 'S4', 'S5', 'H9'], { ...federation, stairs: true }, {
      top: null,
      suitLock: null,
      numberLock: false,
      reversed: false,
    });
    expect(moves.some((move) => move.kind === 'stair' && move.cards.length === 3)).toBe(true);
  });
});

describe('exchange', () => {
  it('requires the lower ranks to give their strongest cards', () => {
    const previous = [
      { seat: 0 as const, rank: 1, reason: 'valid' as const },
      { seat: 1 as const, rank: 2, reason: 'valid' as const },
      { seat: 2 as const, rank: 3, reason: 'valid' as const },
      { seat: 3 as const, rank: 4, reason: 'valid' as const },
    ];
    const game = createGame({ ...federation, exchange: true }, previous, seeded(3));
    const choice = choiceFor(game, 3);
    expect(choice?.type).toBe('exchange');
    if (choice?.type === 'exchange') {
      expect(choice.lower).toBe(true);
      expect(choice.count).toBe(2);
    }
  });
});
