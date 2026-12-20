import { deckOf, isJoker, seatAt, seats, shuffle, sortCards, type Card, type Seat } from './cards.js';
import type { Rules } from './rules.js';
import type { Exchange, Game, Placement } from './types.js';

export function createGame(
  rules: Rules,
  previous: Placement[],
  randomIndex: (exclusive: number) => number,
  keptBlind?: readonly Card[],
): Game {
  const deck = deckOf(rules.jokers);
  const blind = keptBlind ? [...keptBlind] : shuffle(deck.filter((card) => !isJoker(card)), randomIndex).slice(0, rules.jokers);
  const dealer = previous.find((item) => item.rank === 4)?.seat ?? 0;
  const hands: Card[][] = seats.map(() => []);
  shuffle(
    deck.filter((card) => !blind.includes(card)),
    randomIndex,
  ).forEach((card, index) => {
    hands[seatAt(dealer + 1 + index)]!.push(card);
  });
  for (const seat of seats) hands[seat] = sortCards(hands[seat] ?? []);
  const places = [...previous].sort((a, b) => a.rank - b.rank);
  const exchanges =
    rules.exchange && places.length === 4
      ? seats.map((seat) => {
          const position = places.findIndex((item) => item.seat === seat);
          return {
            count: position === 0 || position === 3 ? 2 : 1,
            lower: position >= 2,
            target: places[3 - position]!.seat,
          } satisfies Exchange;
        })
      : null;
  return {
    rules: { ...rules },
    hands,
    blind,
    table: [],
    archive: [],
    plays: [],
    pile: 1,
    top: null,
    lead: dealer,
    turn: dealer,
    passed: [],
    revolution: false,
    back: false,
    direction: 1,
    suitLock: null,
    numberLock: false,
    previous: [...previous],
    finished: [],
    fouls: [],
    fallen: null,
    results: null,
    exchanges,
    pending: null,
    notices: [],
  };
}

export function exchangeEligible(game: Game, seat: Seat, exchange: Exchange): Card[] {
  const hand = game.hands[seat] ?? [];
  if (!exchange.lower) return hand;
  const ranked = [...hand].sort((a, b) => cardRankSafe(b) - cardRankSafe(a));
  const cutoff = ranked[exchange.count - 1];
  if (!cutoff) return hand;
  return hand.filter((card) => cardRankSafe(card) >= cardRankSafe(cutoff));
}

function cardRankSafe(card: Card): number {
  return card === 'JK1' || card === 'JK2' ? 16 : Number(card.slice(1));
}
