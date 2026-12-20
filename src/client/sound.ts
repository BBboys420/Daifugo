export const palettes = [
  { id: 'mallet', label: '木琴' },
  { id: 'bell', label: '鈴' },
  { id: 'chip', label: 'チップ' },
  { id: 'forest', label: '野鳥' },
] as const;

export type PaletteId = (typeof palettes)[number]['id'];

export function readPalette(): PaletteId {
  const saved = localStorage.getItem('daifugo-sound-palette');
  return palettes.some((palette) => palette.id === saved) ? (saved as PaletteId) : 'mallet';
}

export function savePalette(palette: PaletteId) {
  localStorage.setItem('daifugo-sound-palette', palette);
}
