import { cardRank, type Card } from './cards.js';
import { availableMoves, interpretSelection, moveStrength, nextRank, suitPattern, type Constraints } from './moves.js';
import type { Rules } from './rules.js';

export type UnplayableReason =
  | 'empty'
  | 'not-in-hand'
  | 'not-a-combination'
  | 'wrong-count'
  | 'not-stronger'
  | 'suit-lock'
  | 'number-lock'
  | 'must-lead';

export const unplayableText: Record<UnplayableReason, string> = {
  empty: 'カードを選んでください。',
  'not-in-hand': '手札にないカードが含まれています。',
  'not-a-combination': '同じ数字か、同じマークの階段にしてください。',
  'wrong-count': '場と同じ枚数で出してください。',
  'not-stronger': '場より強い組み合わせを出してください。',
  'suit-lock': 'スート縛り中は同じマーク構成で出してください。',
  'number-lock': '数字縛り中は次の数字だけ出せます。',
  'must-lead': '場が空のときはパスできません。',
};

export function explainSelection(
  hand: Card[],
  selected: Card[],
  rules: Rules,
  state: Constraints,
): { ok: true } | { ok: false; reason: UnplayableReason } {
  if (!selected.length) return { ok: false, reason: 'empty' };
  if (selected.some((card) => !hand.includes(card))) return { ok: false, reason: 'not-in-hand' };
  if (interpretSelection(hand, selected, rules, state)) return { ok: true };
  const loose = availableMoves(hand, rules, { ...state, top: null, suitLock: null, numberLock: false });
  const wanted = [...selected].sort().join(',');
  const formed = loose.find((move) => [...move.cards].sort().join(',') === wanted);
  if (!formed) return { ok: false, reason: 'not-a-combination' };
  if (state.top && formed.cards.length !== state.top.cards.length && formed.kind !== state.top.kind) {
    return { ok: false, reason: 'wrong-count' };
  }
  if (state.top && formed.cards.length !== state.top.cards.length) return { ok: false, reason: 'wrong-count' };
  if (state.top && moveStrength(formed, state.reversed) <= moveStrength(state.top, state.reversed) && !formed.exception) {
    return { ok: false, reason: 'not-stronger' };
  }
  if (state.numberLock && state.top && formed.ranks[0] !== nextRank(state.top, state.reversed)) {
    return { ok: false, reason: 'number-lock' };
  }
  if (state.suitLock) {
    const remaining = [...state.suitLock];
    for (const suit of suitPattern(formed)) {
      const index = remaining.indexOf(suit);
      if (index === -1) return { ok: false, reason: 'suit-lock' };
      remaining.splice(index, 1);
    }
  }
  if (state.top && formed.kind === 'group' && formed.cards.some((card) => cardRank(card) === 3) && rules.sandstorm) {
    return { ok: false, reason: 'not-a-combination' };
  }
  return { ok: false, reason: 'not-a-combination' };
}
