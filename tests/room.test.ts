import { describe, expect, it } from 'vitest';
import { emptyRoom, joinRoom, parseNickname, setSettings, transferHost } from '../src/room/room.js';
import { defaultSettings } from '../src/domain/rules.js';

describe('room', () => {
  it('rejects empty, long, and control nicknames', () => {
    expect(parseNickname('')).toBeNull();
    expect(parseNickname('a'.repeat(17))).toBeNull();
    expect(parseNickname('a\nb')).toBeNull();
    expect(parseNickname('  みずたま  ')).toBe('みずたま');
  });

  it('fills four seats and rejects a fifth player', () => {
    const host = { name: 'host', cpu: false, token: 'a', connected: true, deadline: null, difficulty: 'normal' as const };
    const room = emptyRoom('aaaaaaaaaaaaaaaa', host, 0);
    for (const name of ['b', 'c', 'd']) {
      expect(joinRoom(room, { ...host, name, token: name }, false, 1)).toBeNull();
    }
    expect(joinRoom(room, { ...host, name: 'e', token: 'e' }, false, 1)).toBe('full');
    expect(joinRoom(room, { ...host, name: 'late', token: 'z' }, true, 1)).toBe('started');
  });

  it('lets only the host change settings and transfers host after the host leaves', () => {
    const host = { name: 'host', cpu: false, token: 'a', connected: true, deadline: null, difficulty: 'normal' as const };
    const guest = { name: 'guest', cpu: false, token: 'b', connected: true, deadline: null, difficulty: 'normal' as const };
    const room = emptyRoom('bbbbbbbbbbbbbbbb', host, 0);
    joinRoom(room, guest, false, 1);
    expect(setSettings(room, 1, defaultSettings(), false)).toBe('not-host');
    expect(setSettings(room, 0, defaultSettings(), false)).toBeNull();
    room.players[0] = null;
    transferHost(room);
    expect(room.host).toBe(1);
  });
});
