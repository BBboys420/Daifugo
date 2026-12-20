import { useEffect, useRef, useState } from 'react';
import type { Seat } from '../../domain/cards.js';

const voices: { type: OscillatorType; frequency: number }[] = [
  { type: 'triangle', frequency: 392 },
  { type: 'sine', frequency: 523 },
  { type: 'square', frequency: 330 },
  { type: 'sawtooth', frequency: 587 },
];

export function useSound() {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('daifugo-sound') !== 'off');
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
    localStorage.setItem('daifugo-sound', enabled ? 'on' : 'off');
  }, [enabled]);

  function tone(frequency: number, duration: number, type: OscillatorType, volume: number) {
    if (!enabledRef.current) return;
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.value = volume;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
    oscillator.onended = () => void context.close();
  }

  return {
    enabled,
    toggle: () => setEnabled((value) => !value),
    playSeat: (seat: Seat) => {
      const voice = voices[seat]!;
      tone(voice.frequency, 0.14, voice.type, seat === 2 ? 0.025 : 0.045);
    },
    playEffect: (notice: string) => {
      if (notice.includes('ボンバー') || notice.includes('7渡し')) tone(740, 0.22, 'square', 0.03);
      else if (notice.includes('革命')) tone(262, 0.28, 'triangle', 0.05);
      else tone(480, 0.12, 'sine', 0.03);
    },
  };
}
