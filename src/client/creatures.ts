export const creatureSources = [
  '/creatures/fox-front.webp',
  '/creatures/fox-back.webp',
  '/creatures/leaf-front.webp',
  '/creatures/leaf-back.webp',
  '/creatures/bird-front.webp',
  '/creatures/bird-back.webp',
  '/creatures/glow-front.webp',
  '/creatures/glow-back.webp',
] as const;

export function preloadCreatures() {
  for (const src of creatureSources) {
    const image = new Image();
    image.src = src;
  }
}
