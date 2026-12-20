import { cardRank, rankLabel, ranks, seatAt, seats, sortCards, type Card, type Rank, type Seat } from './cards.js';
import { availableMoves, effectiveReverse, moveLabel, nextRank, suitPattern, type Move } from './moves.js';
import { exchangeEligible } from './deal.js';
import type { Choice, Game, GameAction, Placement } from './types.js';

export function isActive(game: Game, seat: Seat): boolean {
  return game.fallen !== seat && !game.finished.includes(seat) && !game.fouls.includes(seat);
}

function orderedAfter(game: Game, seat: Seat): Seat[] {
  return [1, 2, 3].map((offset) => seatAt(seat + game.direction * offset));
}

function canRespond(game: Game, seat: Seat): boolean {
  return isActive(game, seat) && (game.rules.throughPass || !game.passed.includes(seat));
}

function note(game: Game, message: string) {
  game.notices = [...game.notices.slice(-2), message];
}

function clearField(game: Game, lead: Seat) {
  game.archive.push(...game.table);
  game.table = [];
  game.pile++;
  game.top = null;
  game.passed = [];
  game.suitLock = null;
  game.numberLock = false;
  game.back = false;
  game.lead = lead;
  game.turn = isActive(game, lead) ? lead : (orderedAfter(game, lead).find((seat) => isActive(game, seat)) ?? lead);
}

function finish(game: Game, seat: Seat, foul = false) {
  if (!isActive(game, seat)) return;
  if (foul) {
    game.fouls.push(seat);
    note(game, '反則上がり');
    return;
  }
  game.finished.push(seat);
  const previousWinner = game.previous.find((item) => item.rank === 1)?.seat;
  if (
    game.rules.downfall &&
    game.finished.length === 1 &&
    previousWinner !== undefined &&
    previousWinner !== seat &&
    isActive(game, previousWinner)
  ) {
    game.fallen = previousWinner;
    game.archive.push(...(game.hands[previousWinner] ?? []));
    game.hands[previousWinner] = [];
    note(game, '都落ち');
  }
}

export function settle(game: Game): boolean {
  const remaining = seats.filter((seat) => isActive(game, seat));
  if (remaining.length > 1 || game.pending) return false;
  const order: Omit<Placement, 'rank'>[] = [
    ...game.finished.map((seat) => ({ seat, reason: 'valid' as const })),
    ...remaining.map((seat) => ({ seat, reason: 'last' as const })),
    ...(game.fallen === null ? [] : [{ seat: game.fallen, reason: 'downfall' as const }]),
    ...[...game.fouls].reverse().map((seat) => ({ seat, reason: 'foul' as const })),
  ];
  game.results = order.map((item, index) => ({ ...item, rank: index + 1 }));
  return true;
}

function advance(game: Game, from: Seat, skip = 0) {
  if (settle(game)) return;
  const responders = orderedAfter(game, from).filter(
    (seat) => seat !== game.lead && canRespond(game, seat) && !game.passed.includes(seat),
  );
  if (responders.length <= skip) {
    note(game, '場流し');
    clearField(game, game.lead);
    return;
  }
  const next = responders[skip];
  if (next !== undefined) game.turn = next;
}

function takeCards(game: Game, seat: Seat, cards: Card[]) {
  game.hands[seat] = (game.hands[seat] ?? []).filter((card) => !cards.includes(card));
}

function playToTable(game: Game, seat: Seat, cards: Card[], label: string) {
  takeCards(game, seat, cards);
  game.table.push(...cards);
  game.plays.push({ pile: game.pile, seat, cards: [...cards], label });
}

function updateLocks(game: Game, move: Move, reversed: boolean) {
  const previous = game.top;
  if (!previous) return;
  const previousSuits = suitPattern(previous);
  const suits = suitPattern(move);
  const sameSuits =
    game.rules.suitLock &&
    suits.length === move.cards.length &&
    previousSuits.length === previous.cards.length &&
    suits.join('') === previousSuits.join('');
  const consecutive = game.rules.numberLock && move.kind === 'group' && move.ranks[0] === nextRank(previous, reversed);
  if (sameSuits && (!game.rules.strictLock || consecutive) && !game.suitLock) {
    game.suitLock = suits;
    note(game, game.rules.strictLock ? '激縛' : 'スート縛り');
  }
  if (consecutive && (!game.rules.strictLock || sameSuits) && !game.numberLock) {
    game.numberLock = true;
    if (!game.rules.strictLock) note(game, '数字縛り');
  }
}

function naturalCount(move: Move, rank: Rank): number {
  if (move.kind === 'stair') return 0;
  return move.cards.filter((card) => cardRank(card) === rank).length;
}

function cutsWithEight(game: Game, move: Move): boolean {
  return game.rules.eightCut && move.kind === 'group' && move.ranks[0] === 8;
}

export function isFoul(game: Game, move: Move): boolean {
  return (
    game.rules.foul &&
    (move.cards.some((card) => card === 'JK1' || card === 'JK2' || cardRank(card) === (game.revolution ? 3 : 15)) ||
      cutsWithEight(game, move) ||
      (move.cards.length === 1 && move.cards[0] === 'S3'))
  );
}

function play(game: Game, seat: Seat, move: Move) {
  const reversed = effectiveReverse(game.revolution, game.back);
  const foul = isFoul(game, move);
  const natural = (rank: Rank) => naturalCount(move, rank);
  updateLocks(game, move, reversed);
  playToTable(game, seat, move.cards, moveLabel(move));
  game.top = move;
  game.lead = seat;
  if (game.rules.throughPass) game.passed = [];
  if (game.rules.revolution && move.cards.length >= 4 && (move.kind === 'group' || game.rules.stairRevolution)) {
    game.revolution = !game.revolution;
    note(game, game.revolution ? (move.kind === 'stair' ? '階段革命' : '革命') : '革命返し');
  }
  if (game.rules.nineReverse && natural(9)) {
    game.direction = game.direction === 1 ? -1 : 1;
    note(game, '9リバース');
  }
  if (game.rules.jackBack && natural(11)) {
    game.back = true;
    note(game, '11バック');
  }
  if (!(game.hands[seat] ?? []).length) finish(game, seat, foul);

  const cut =
    move.exception ||
    (game.rules.strongestStair && move.extended && '最強階段') ||
    (game.rules.jokerPair && move.kind === 'group' && move.cards.length === 2 && move.ranks[0] === 16 && 'ジョーカーペア') ||
    (game.rules.sixCards && move.kind === 'group' && move.cards.length === 6 && 'シックスカード');

  const choices: NonNullable<Game['playEffects']>['choices'] = [];
  if (game.rules.sevenPass && natural(7)) choices.push({ type: 'seven', count: natural(7) });
  if (game.rules.tenDiscard && natural(10)) choices.push({ type: 'ten', count: natural(10) });
  if (game.rules.queenBomb && natural(12)) choices.push({ type: 'bomb', count: natural(12) });
  game.playEffects = {
    actor: seat,
    choices,
    eight: cutsWithEight(game, move),
    cut,
    skip: game.rules.fiveSkip ? natural(5) : 0,
  };
  continuePlay(game);
}

function continuePlay(game: Game) {
  const effects = game.playEffects;
  if (!effects) return;
  const { actor, choices, eight, cut, skip } = effects;
  while (choices.length) {
    const effect = choices.shift();
    if (!effect) break;
    const target = orderedAfter(game, actor).find((other) => isActive(game, other));
    const handCount = (game.hands[actor] ?? []).length;
    if (effect.type === 'seven' && handCount && target !== undefined) {
      note(game, '7渡し');
      game.pending = { type: 'seven', actor, count: Math.min(handCount, effect.count), target };
      return;
    }
    if (effect.type === 'ten' && handCount) {
      note(game, '10捨て');
      game.pending = { type: 'ten', actor, count: Math.min(handCount, effect.count) };
      return;
    }
    if (effect.type === 'bomb' && target !== undefined) {
      note(game, '12ボンバー');
      game.pending = { type: 'bomb', actor, count: effect.count, chosen: [] };
      return;
    }
  }
  delete game.playEffects;
  if (eight) {
    note(game, '8切り');
    const queue = game.rules.fourStop ? orderedAfter(game, actor).filter((other) => canRespond(game, other)) : [];
    const [responder, ...rest] = queue;
    if (responder !== undefined) {
      game.pending = { type: 'four', actor: responder, cutter: actor, queue: rest };
      return;
    }
    clearField(game, actor);
  } else if (cut) {
    note(game, cut === 'spadeThree' ? 'スペ3返し' : cut === 'sandstorm' ? '砂嵐' : cut);
    clearField(game, actor);
  } else {
    if (skip) note(game, `5スキップ × ${skip}`);
    advance(game, actor, skip);
    return;
  }
  settle(game);
}

export function choiceFor(game: Game, seat: Seat): Choice | null {
  if (game.results) return null;
  if (game.exchanges) {
    const exchange = game.exchanges[seat];
    if (!exchange || exchange.selected) return null;
    return {
      type: 'exchange',
      count: exchange.count,
      cards: exchangeEligible(game, seat, exchange),
      target: exchange.target,
      lower: exchange.lower,
    };
  }
  const pending = game.pending;
  if (pending) {
    if (pending.actor !== seat) return null;
    if (pending.type === 'bomb') {
      return { type: 'bomb', count: pending.count, ranks: ranks.filter((rank) => !pending.chosen.includes(rank)) };
    }
    return {
      type: pending.type,
      count: pending.type === 'four' ? 1 : pending.count,
      cards:
        pending.type === 'four'
          ? (game.hands[seat] ?? []).filter((card) => cardRank(card) === 4)
          : (game.hands[seat] ?? []),
      ...(pending.type === 'seven' ? { target: pending.target } : {}),
    };
  }
  if (game.turn !== seat) return null;
  return {
    type: 'turn',
    canPass: !!game.top,
    moves: availableMoves(game.hands[seat] ?? [], game.rules, {
      top: game.top,
      suitLock: game.suitLock,
      numberLock: game.numberLock,
      reversed: effectiveReverse(game.revolution, game.back),
    }),
  };
}

function selectExchange(game: Game, seat: Seat, cards: Card[]) {
  const exchanges = game.exchanges;
  if (!exchanges) return;
  const current = exchanges[seat];
  if (!current) return;
  current.selected = cards;
  if (!exchanges.every((exchange) => exchange.selected)) return;
  for (const other of seats) takeCards(game, other, exchanges[other]?.selected ?? []);
  for (const exchange of exchanges) {
    game.hands[exchange.target] = sortCards((game.hands[exchange.target] ?? []).concat(exchange.selected ?? []));
  }
  game.exchanges = null;
  note(game, 'カード交換が完了');
}

function resolvePending(game: Game, seat: Seat, action: GameAction) {
  const pending = game.pending;
  if (!pending) return;
  game.pending = null;
  if (pending.type === 'four') {
    if (action.type === 'cards') {
      playToTable(game, seat, action.cards, '4止め');
      if (!(game.hands[seat] ?? []).length) finish(game, seat);
      note(game, '4止め');
      clearField(game, seat);
    } else {
      const [actor, ...rest] = pending.queue;
      if (actor !== undefined) game.pending = { ...pending, actor, queue: rest };
      else clearField(game, pending.cutter);
    }
  } else if (pending.type === 'bomb' && action.type === 'bomb') {
    const losers: Seat[] = [];
    for (const other of orderedAfter(game, seat).filter((candidate) => isActive(game, candidate))) {
      const discarded = (game.hands[other] ?? []).filter((card) => cardRank(card) === action.rank);
      takeCards(game, other, discarded);
      game.archive.push(...discarded);
      if (!(game.hands[other] ?? []).length) losers.push(other);
    }
    for (const other of losers) finish(game, other);
    note(game, `12ボンバー：${rankLabel(action.rank)}`);
    if (pending.count > 1 && orderedAfter(game, seat).some((other) => isActive(game, other))) {
      game.pending = { ...pending, count: pending.count - 1, chosen: [...pending.chosen, action.rank] };
    } else {
      continuePlay(game);
      return;
    }
  } else if (action.type === 'cards') {
    takeCards(game, seat, action.cards);
    if (pending.type === 'seven') {
      game.hands[pending.target] = sortCards((game.hands[pending.target] ?? []).concat(action.cards));
    } else game.archive.push(...action.cards);
    if (!(game.hands[seat] ?? []).length) finish(game, seat);
    continuePlay(game);
    return;
  }
  settle(game);
}

export function applyGameAction(game: Game, seat: Seat, action: GameAction): Game | null {
  const choice = choiceFor(game, seat);
  if (!choice) return null;
  if (choice.type === 'turn') {
    const move = action.type === 'play' ? choice.moves.find((candidate) => candidate.id === action.move) : null;
    if (!move && (action.type !== 'pass' || !choice.canPass)) return null;
    const next = structuredClone(game);
    if (move) {
      next.notices = [];
      play(next, seat, move);
    } else {
      next.passed.push(seat);
      advance(next, seat);
    }
    return next;
  }
  if (choice.type === 'bomb') {
    if (action.type !== 'bomb' || !choice.ranks.includes(action.rank)) return null;
  } else if (!(choice.type === 'four' && action.type === 'skipFour')) {
    if (
      action.type !== 'cards' ||
      action.cards.length !== choice.count ||
      new Set(action.cards).size !== choice.count ||
      action.cards.some((card) => !choice.cards.includes(card))
    ) {
      return null;
    }
    if (choice.type === 'exchange' && choice.lower) {
      const strongest = [...choice.cards].sort((a, b) => cardRank(b) - cardRank(a)).slice(0, choice.count);
      const selected = [...action.cards].sort((a, b) => cardRank(b) - cardRank(a));
      if (selected.some((card, index) => cardRank(card) !== cardRank(strongest[index]!))) return null;
    }
  }
  const next = structuredClone(game);
  if (choice.type === 'exchange' && action.type === 'cards') selectExchange(next, seat, [...action.cards]);
  else resolvePending(next, seat, action);
  return next;
}

export function conserveCards(game: Game): boolean {
  const all = [...game.hands.flat(), ...game.archive, ...game.blind, ...game.table];
  const deck = [...new Set(all)];
  return all.length === deck.length;
}
