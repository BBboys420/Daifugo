import { useEffect, useRef, useState } from 'react';
import type { Seat } from '../../domain/cards.js';

const voices = [
  { type: 'triangle' as OscillatorType, notes: [392, 523, 659] },
  { type: 'sine' as OscillatorType, notes: [330, 440, 554] },
  { type: 'square' as OscillatorType, notes: [262, 349, 392] },
  { type: 'sawtooth' as OscillatorType, notes: [294, 370, 494] },
];

export function useSound() {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('daifugo-sound') !== 'off');
  const enabledRef = useRef(enabled);
  const contextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
    localStorage.setItem('daifugo-sound', enabled ? 'on' : 'off');
  }, [enabled]);

  function context() {
    contextRef.current ??= new AudioContext();
    if (contextRef.current.state === 'suspended') void contextRef.current.resume();
    return contextRef.current;
  }

  function tone(frequency: number, duration: number, type: OscillatorType, volume: number, delay = 0) {
    if (!enabledRef.current) return;
    const audio = context();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.value = volume;
    oscillator.connect(gain);
    gain.connect(audio.destination);
    const start = audio.currentTime + delay;
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  return {
    enabled,
    unlock: () => {
      context();
    },
    toggle: () => {
      context();
      setEnabled((value) => !value);
    },
    playSeat: (seat: Seat) => {
      const voice = voices[seat]!;
      voice.notes.forEach((note, index) => tone(note, 0.12, voice.type, 0.08, index * 0.09));
    },
    playEffect: (notice: string) => {
      if (notice.includes('ボンバー')) {
        tone(880, 0.08, 'square', 0.09);
        tone(220, 0.28, 'sawtooth', 0.07, 0.08);
      } else if (notice.includes('7渡し')) {
        tone(520, 0.1, 'triangle', 0.08);
        tone(780, 0.16, 'triangle', 0.08, 0.1);
      } else if (notice.includes('革命') || notice.includes('8切り') || notice.includes('場流し')) {
        tone(196, 0.18, 'square', 0.08);
        tone(392, 0.22, 'triangle', 0.08, 0.12);
      } else tone(640, 0.14, 'sine', 0.07);
    },
  };
}
