import type { Format, Quality } from './types.ts';

export const FORMATS: { id: Format; name: string; use: string }[] = [
  { id: '9:16', name: '9:16', use: 'Reels, TikTok, Shorts' },
  { id: '16:9', name: '16:9', use: 'YouTube, télé' },
  { id: '4:5', name: '4:5', use: 'Fil Instagram' },
  { id: '1:1', name: '1:1', use: 'Carré' },
  { id: '21:9', name: '21:9', use: 'Cinéma' },
];
export const RATIO: Record<Format, number> = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '21:9': 64 / 27 };

/** Short side for vertical and square formats, height for 16:9, width for 21:9. */
const BASE: Record<Quality, number> = { '720p': 720, '1080p': 1080, '4K': 2160 };
const even = (n: number) => Math.round(n / 2) * 2;

export function sizeOf(format: Format, quality: Quality): { width: number; height: number } {
  const s = BASE[quality], r = RATIO[format];
  if (format === '21:9') { const width = even((s * 16) / 9); return { width, height: even(width / r) }; }
  return r >= 1 ? { width: even(s * r), height: s } : { width: s, height: even(s / r) };
}

/** Bits per second: enough to keep film grain, below the 4K upload limits of social networks. */
export function bitrateFor(width: number, height: number, fps: number): number {
  return Math.round(Math.min(85e6, Math.max(6e6, width * height * fps * 0.21)));
}
