import { useEffect, useRef, useState } from 'react';

export function useSound(active: boolean) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('daifugo-sound') !== 'off');
  const ready = useRef(false);

  useEffect(() => {
    localStorage.setItem('daifugo-sound', enabled ? 'on' : 'off');
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !active) return;
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 660;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.12);
    ready.current = true;
    return () => {
      void context.close();
    };
  }, [active, enabled]);

  return {
    enabled,
    toggle: () => setEnabled((value) => !value),
  };
}
