import { seats, type Seat } from '../domain/cards.js';
import { applyPreset, defaultSettings, type Settings } from '../domain/rules.js';
import type { Difficulty } from '../cpu/strategy.js';

export type Participant = {
  name: string;
  cpu: boolean;
  token: string | null;
  connected: boolean;
  deadline: number | null;
  difficulty: Difficulty;
};

export type Room = {
  code: string;
  revision: number;
  version: number;
  host: Seat;
  players: (Participant | null)[];
  settings: Settings;
  setNumber: number;
  gameNumber: number;
  lastActivity: number;
};

export type RoomError =
  | 'full'
  | 'started'
  | 'missing'
  | 'not-host'
  | 'waiting-reconnect'
  | 'bad-phase'
  | 'invalid-name';

export function emptyRoom(code: string, host: Participant, now: number): Room {
  return {
    code,
    revision: 0,
    version: 0,
    host: 0,
    players: [host, null, null, null],
    settings: defaultSettings(),
    setNumber: 1,
    gameNumber: 0,
    lastActivity: now,
  };
}

export function parseNickname(raw: string): string | null {
  const name = raw.trim().normalize('NFC');
  if ([...name].length < 1 || [...name].length > 16) return null;
  if (/[\p{Cc}\p{Cf}]/u.test(name)) return null;
  return name;
}

export function joinRoom(room: Room, player: Participant, started: boolean, now: number): RoomError | null {
  if (started) return 'started';
  const vacant = room.players.indexOf(null);
  if (vacant === -1) return 'full';
  room.players[vacant] = player;
  room.revision++;
  room.lastActivity = now;
  return null;
}

export function leaveLobbySeat(room: Room, seat: Seat, now: number): void {
  room.players[seat] = null;
  transferHost(room);
  room.revision++;
  room.lastActivity = now;
}

export function transferHost(room: Room): void {
  const current = room.players[room.host];
  if (current && !current.cpu) return;
  const replacement =
    seats.find((seat) => room.players[seat] && !room.players[seat]!.cpu && room.players[seat]!.connected) ??
    seats.find((seat) => room.players[seat] && !room.players[seat]!.cpu);
  if (replacement !== undefined) room.host = replacement;
}

export function fillCpu(room: Room, difficulty: Difficulty): void {
  room.players = room.players.map((player, index) =>
    player ?? {
      name: `CPU ${index + 1}`,
      cpu: true,
      token: null,
      connected: true,
      deadline: null,
      difficulty,
    },
  );
}

export function clearCpu(room: Room): void {
  room.players = room.players.map((player) => (player?.cpu ? null : player));
}

export function setSettings(room: Room, seat: Seat, settings: Settings, started: boolean): RoomError | null {
  if (seat !== room.host) return 'not-host';
  if (started) return 'bad-phase';
  room.settings = applyPreset(settings);
  room.revision++;
  return null;
}

export function canStart(room: Room, seat: Seat, started: boolean): RoomError | null {
  if (seat !== room.host) return 'not-host';
  if (started) return 'bad-phase';
  if (room.players.some((player) => player && !player.cpu && !player.connected)) return 'waiting-reconnect';
  return null;
}

export function occupiedCount(room: Room): number {
  return room.players.filter(Boolean).length;
}
