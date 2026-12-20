import { seats, type Seat } from '../domain/cards.js';
import { choiceFor } from '../domain/engine.js';
import { moveLabel } from '../domain/moves.js';
import type { Game } from '../domain/types.js';
import type { Room } from '../room/room.js';
import type { MatchStats } from '../orchestration/match.js';
import { PROTOCOL_VERSION, type RoomView, type Stamp } from './protocol.js';

export function phaseOf(game: Game | null): RoomView['phase'] {
  if (!game) return 'lobby';
  if (game.results) return 'results';
  if (game.exchanges) return 'exchange';
  return 'playing';
}

export function viewFor(input: {
  room: Room;
  you: Seat;
  game: Game | null;
  stats: MatchStats;
  turnDeadline: number | null;
  lastActions: (string | null)[];
  reactions: { seat: Seat; stamp: Stamp; at: number; target?: Seat }[];
  replaced?: boolean;
}): RoomView {
  const { room, you, game, stats } = input;
  const phase = phaseOf(game);
  return {
    protocol: PROTOCOL_VERSION,
    code: room.code,
    revision: room.revision,
    version: room.version,
    phase,
    you,
    host: room.host,
    settings: room.settings,
    setNumber: room.setNumber,
    gameNumber: room.gameNumber,
    seats: seats.flatMap((seat) => {
      const player = room.players[seat];
      if (!player) return [];
      const status = game?.finished.includes(seat)
        ? 'valid'
        : game?.fouls.includes(seat)
          ? 'foul'
          : game?.fallen === seat
            ? 'downfall'
            : game?.passed.includes(seat)
              ? 'passed'
              : 'active';
      return [
        {
          seat,
          name: player.name,
          cpu: player.cpu,
          connected: player.connected || player.cpu,
          deadline: player.deadline,
          count: game?.hands[seat]?.length ?? 0,
          status,
          exchangeReady: !!game?.exchanges?.[seat]?.selected,
          previousRank: game?.previous.find((item) => item.seat === seat)?.rank ?? null,
          lastAction: input.lastActions[seat] ?? null,
          difficulty: player.cpu ? player.difficulty : null,
        },
      ];
    }),
    hand: game?.hands[you] ?? [],
    choice: game ? choiceFor(game, you) : null,
    field: game?.top ? { cards: game.top.cards, label: moveLabel(game.top), seat: game.lead } : null,
    topMove: game?.top ?? null,
    plays: game?.plays ?? [],
    turn: phase === 'playing' && game ? (game.pending?.actor ?? game.turn) : phase === 'exchange' ? you : null,
    pending: game?.pending?.type ?? null,
    revolution: game?.revolution ?? false,
    back: game?.back ?? false,
    direction: game?.direction ?? 1,
    suitLock: game?.suitLock ?? null,
    numberLock: game?.numberLock ?? false,
    notices: game?.notices ?? [],
    results: game?.results ?? null,
    stats,
    turnDeadline: input.turnDeadline,
    reactions: input.reactions,
    connection: input.replaced ? 'replaced' : 'connected',
  };
}
