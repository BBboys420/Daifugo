import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../src/protocol/view.js';
import { emptyRoom } from '../src/room/room.js';
import { createGame } from '../src/domain/deal.js';
import { presetRules } from '../src/domain/rules.js';
import { emptyStats } from '../src/orchestration/match.js';
import { seeded } from './helpers.js';

describe('boundaries', () => {
  it('keeps domain modules free of UI and socket imports', () => {
    for (const file of ['src/domain/engine.ts', 'src/domain/moves.ts', 'src/cpu/strategy.ts', 'src/room/room.ts']) {
      const text = readFileSync(file, 'utf8');
      expect(text).not.toMatch(/from ['"]react/);
      expect(text).not.toMatch(/socket\.io/);
      expect(text).not.toMatch(/express/);
    }
  });

  it('does not send another seat hand or the blind cards', () => {
    const host = { name: 'host', cpu: false, token: 'a', connected: true, deadline: null, difficulty: 'normal' as const };
    const room = emptyRoom('cccccccccccccccc', host, 0);
    const game = createGame(presetRules('basic'), [], seeded(5));
    const view = viewFor({
      room,
      you: 0,
      game,
      stats: emptyStats(),
      turnDeadline: null,
      lastActions: [null, null, null, null],
      reactions: [],
    });
    expect(view.hand).toEqual(game.hands[0]);
    expect(view).not.toHaveProperty('hands');
    expect(view).not.toHaveProperty('blind');
    expect(view.seats[0]?.count).toBe(game.hands[0]?.length);
    expect(view.hand).not.toEqual(game.hands[1]);
  });
});
