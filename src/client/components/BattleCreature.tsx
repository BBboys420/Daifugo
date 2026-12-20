import type { Seat } from '../../domain/cards.js';

const creatures = [
  { front: '/creatures/fox-front.png', back: '/creatures/fox-back.png', name: 'キツネ' },
  { front: '/creatures/leaf-front.png', back: '/creatures/leaf-back.png', name: 'リーフ' },
  { front: '/creatures/bird-front.png', back: '/creatures/bird-back.png', name: 'トリ' },
  { front: '/creatures/glow-front.png', back: '/creatures/glow-back.png', name: 'ボルト' },
] as const;

export function BattleCreature({ seat, facing }: { seat: Seat; facing: 'front' | 'back' }) {
  const creature = creatures[seat]!;
  return <img className="fighter-art" src={facing === 'back' ? creature.back : creature.front} alt="" />;
}
