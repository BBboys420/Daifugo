import type { Seat } from '../../domain/cards.js';

const creatures = [
  { front: '/creatures/fox-front.webp', back: '/creatures/fox-back.webp', name: 'キツネ' },
  { front: '/creatures/leaf-front.webp', back: '/creatures/leaf-back.webp', name: 'リーフ' },
  { front: '/creatures/bird-front.webp', back: '/creatures/bird-back.webp', name: 'トリ' },
  { front: '/creatures/glow-front.webp', back: '/creatures/glow-back.webp', name: 'ボルト' },
] as const;

export function BattleCreature({ seat, facing }: { seat: Seat; facing: 'front' | 'back' }) {
  const creature = creatures[seat]!;
  return <img className="fighter-art" src={facing === 'back' ? creature.back : creature.front} alt="" />;
}
