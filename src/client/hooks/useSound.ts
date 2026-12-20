import { useEffect, useRef, useState } from 'react';
import type { Seat } from '../../domain/cards.js';
import type { Stamp } from '../../protocol/protocol.js';
import { readPalette, savePalette, type PaletteId } from '../sound.js';

type Voice = {
  type: OscillatorType;
  cutoff: number;
  attack: number;
  decay: number;
  volume: number;
  harmonic?: number;
};

const voices: Record<PaletteId, Voice> = {
  mallet: { type: 'triangle', cutoff: 2400, attack: 0.008, decay: 0.16, volume: 0.11 },
  bell: { type: 'sine', cutoff: 4200, attack: 0.004, decay: 0.42, volume: 0.09, harmonic: 2.01 },
  chip: { type: 'square', cutoff: 1400, attack: 0.004, decay: 0.11, volume: 0.055 },
  forest: { type: 'sine', cutoff: 2800, attack: 0.02, decay: 0.2, volume: 0.1 },
};

const seatMotifs: Record<PaletteId, number[][]> = {
  mallet: [
    [392, 494, 587],
    [330, 392, 494],
    [440, 554, 659],
    [294, 370, 440, 554],
  ],
  bell: [
    [659, 784, 988],
    [523, 659, 784],
    [698, 880, 1046],
    [587, 740, 880],
  ],
  chip: [
    [523, 659, 784, 659],
    [392, 523, 659],
    [440, 440, 554, 659],
    [349, 440, 523, 698],
  ],
  forest: [
    [740, 880, 988],
    [494, 587, 523],
    [880, 988, 1174, 988],
    [330, 392, 370],
  ],
};

export function useSound() {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('daifugo-sound') !== 'off');
  const [palette, setPaletteState] = useState<PaletteId>(() => readPalette());
  const enabledRef = useRef(enabled);
  const paletteRef = useRef(palette);
  const contextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
    localStorage.setItem('daifugo-sound', enabled ? 'on' : 'off');
  }, [enabled]);

  useEffect(() => {
    paletteRef.current = palette;
    savePalette(palette);
  }, [palette]);

  function context() {
    contextRef.current ??= new AudioContext();
    if (contextRef.current.state === 'suspended') void contextRef.current.resume();
    return contextRef.current;
  }

  function tone(
    frequency: number,
    duration: number,
    delay = 0,
    slide?: number,
    voice: Voice = voices[paletteRef.current],
  ) {
    if (!enabledRef.current) return;
    const audio = context();
    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    oscillator.type = voice.type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, slide), start + duration);
    filter.type = 'lowpass';
    filter.frequency.value = voice.cutoff;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(voice.volume, start + voice.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(duration, voice.attack + voice.decay));
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
    if (voice.harmonic) {
      const overtone = audio.createOscillator();
      const overGain = audio.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(frequency * voice.harmonic, start);
      overGain.gain.setValueAtTime(0.0001, start);
      overGain.gain.exponentialRampToValueAtTime(voice.volume * 0.35, start + voice.attack);
      overGain.gain.exponentialRampToValueAtTime(0.0001, start + duration + voice.decay);
      overtone.connect(overGain);
      overGain.connect(audio.destination);
      overtone.start(start);
      overtone.stop(start + duration + 0.08);
    }
  }

  function noise(duration: number, delay: number, volume: number, frequency: number) {
    if (!enabledRef.current) return;
    const audio = context();
    const start = audio.currentTime + delay;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  function motif(notes: number[], gap: number) {
    notes.forEach((note, index) => tone(note, gap * 1.4, index * gap));
  }

  function playPaletteSample() {
    const notes = seatMotifs[paletteRef.current][0]!;
    motif(notes, paletteRef.current === 'bell' ? 0.12 : 0.08);
  }

  return {
    enabled,
    palette,
    unlock: () => {
      context();
    },
    toggle: () => {
      context();
      setEnabled((value) => !value);
    },
    setPalette: (next: PaletteId) => {
      context();
      paletteRef.current = next;
      setPaletteState(next);
      playPaletteSample();
    },
    playSeat: (seat: Seat) => {
      const notes = seatMotifs[paletteRef.current][seat]!;
      const gap = paletteRef.current === 'chip' ? 0.07 : paletteRef.current === 'bell' ? 0.11 : 0.085;
      motif(notes, gap);
      if (paletteRef.current === 'mallet') noise(0.04, 0, 0.04, 1800);
      if (paletteRef.current === 'forest') tone(notes[0]! * 1.5, 0.12, 0.02, notes[0]! * 1.8);
    },
    playPass: (seat: Seat) => {
      const base = [262, 220, 247, 196][seat]!;
      tone(base, 0.16, 0, base * 0.75);
      tone(base * 0.75, 0.18, 0.1, base * 0.6);
    },
    playTurn: () => {
      tone(523, 0.1);
      tone(659, 0.12, 0.09);
      tone(784, 0.16, 0.18);
    },
    playEffect: (notice: string) => {
      if (notice.includes('ボンバー')) {
        noise(0.18, 0, 0.12, 2400);
        tone(980, 0.08, 0, 220);
        tone(180, 0.28, 0.08, 90);
      } else if (notice.includes('7渡し')) {
        tone(420, 0.18, 0, 860);
        tone(640, 0.16, 0.12, 980);
        noise(0.12, 0.04, 0.05, 1200);
      } else if (notice.includes('革命') || notice.includes('リバース') || notice.includes('バック')) {
        tone(196, 0.14);
        tone(247, 0.14, 0.1);
        tone(330, 0.16, 0.2);
        tone(247, 0.22, 0.32);
      } else if (notice.includes('8切り') || notice.includes('場流し') || notice.includes('10捨て') || notice.includes('スペ3')) {
        noise(0.1, 0, 0.1, 3200);
        tone(880, 0.08, 0.02, 1320);
        tone(440, 0.16, 0.1, 220);
      } else if (notice.includes('縛') || notice.includes('止め')) {
        tone(180, 0.08);
        tone(180, 0.1, 0.12);
        noise(0.06, 0.04, 0.05, 600);
      } else {
        tone(640, 0.12);
        tone(860, 0.14, 0.1);
      }
    },
    playStamp: (stamp: Stamp) => {
      if (stamp === 'attack') {
        noise(0.16, 0, 0.1, 900);
        tone(160, 0.18, 0.04, 80);
      } else if (stamp === 'poke') {
        noise(0.05, 0, 0.08, 700);
        tone(220, 0.06, 0, 140);
      } else if (stamp === 'hurry') {
        tone(196, 0.07);
        tone(196, 0.07, 0.12);
      } else if (stamp === 'nice') {
        tone(659, 0.1);
        tone(784, 0.14, 0.08);
      } else if (stamp === 'wow') {
        tone(523, 0.08, 0, 784);
        tone(880, 0.16, 0.08);
      } else if (stamp === 'think') {
        tone(392, 0.14, 0, 330);
      } else {
        tone(440, 0.1);
        tone(554, 0.1, 0.08);
        tone(659, 0.16, 0.16);
      }
    },
  };
}
