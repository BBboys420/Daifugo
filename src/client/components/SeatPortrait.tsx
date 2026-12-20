import type { Seat } from '../../domain/cards.js';

const creatures = ['/creatures/fox.gif', '/creatures/leaf.gif', '/creatures/bird.gif', '/creatures/glow.gif'];

export function SeatPortrait({ seat }: { seat: Seat; name?: string }) {
  return <img className="portrait" src={creatures[seat]} alt="" />;
}
