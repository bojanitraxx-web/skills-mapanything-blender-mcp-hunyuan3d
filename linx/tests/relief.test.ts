import { expect, it } from 'vitest';
import { blur, crisp, extremum, guess, layers, normalize, resize } from '../src/gl/relief.ts';

const w = 64, h = 48, inside = (x: number, y: number) => x > 20 && x < 40 && y > 12 && y < 40;
const depth = Float32Array.from({ length: w * h }, (_, i) => inside(i % w, Math.floor(i / w)) ? 0.9 : 0.2);
const rgba = Uint8ClampedArray.from({ length: w * h * 4 }, (_, k) => { const i = k >> 2, f = inside(i % w, Math.floor(i / w)); return [f ? 230 : 20, f ? 30 : 90, f ? 30 : 200, 255][k & 3]; });

it('normalises whatever the model returns', () => { const n = normalize(Float32Array.from({ length: 1000 }, (_, i) => i * 3 - 50)); expect(Math.min(...n)).toBe(0); expect(Math.max(...n)).toBe(1); });
it('takes running extrema like the slow way does', () => {
  const d = Float32Array.from({ length: w * h }, (_, i) => Math.sin(i * 12.9) * 0.5 + 0.5), m = extremum(d, w, h, 3, 1);
  for (const [x, y] of [[0, 0], [31, 20], [63, 47], [5, 44]]) { let e = 0; for (let Y = Math.max(0, y - 3); Y <= Math.min(h - 1, y + 3); Y++) for (let X = Math.max(0, x - 3); X <= Math.min(w - 1, x + 3); X++) e = Math.max(e, d[Y * w + X]); expect(m[y * w + x]).toBeCloseTo(e, 5); }
});
it('gives soft outlines back to the side whose colour they share', () => { const soft = blur(depth, w, h, 2), c = crisp(rgba, soft, w, h); let wrong = 0; for (let i = 0; i < c.length; i++) if ((c[i] > 0.55) !== (depth[i] > 0.55)) wrong++; expect(wrong).toBeLessThan(30); });
it('fills in what the foreground hides with the background colour', () => { const { dep, bg } = layers(rgba, depth, w, h), i = (26 * w + 21) * 4; expect(dep[i + 1]).toBe(255); expect(bg[i + 2]).toBeGreaterThan(150); expect(bg[i]).toBeLessThan(bg[i + 2] / 2); expect(bg[i + 3]).toBeLessThan(80); });
it('resizes and guesses without surprises', () => { expect(resize(depth, w, h, 128, 96)).toHaveLength(128 * 96); const g = guess(rgba, w, h); expect(g.every(v => v >= 0 && v <= 1)).toBe(true); });
