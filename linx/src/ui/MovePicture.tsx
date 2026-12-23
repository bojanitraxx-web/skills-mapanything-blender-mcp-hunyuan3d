import { useEffect, useRef } from 'react';
import { MOVE, poseOf, rigAt, sub, type V3 } from '../core/moves.ts';

const W = 96, H = 60, TARGET: V3 = [0, 0.9, 0], DIST = 6.2;
/** The real camera path, filmed in front of a small stage: a floor, a figure and two walls. */
const LINES: [V3, V3][] = []; for (let i = -4; i <= 4; i++) { LINES.push([[i * 1.5, 0, -6], [i * 1.5, 0, 6]], [[-6, 0, i * 1.5], [6, 0, i * 1.5]]); }
const box = (x: number, z: number, r: number, h: number): [V3, V3][] => { const c: V3[] = [[x - r, 0, z - r], [x + r, 0, z - r], [x + r, 0, z + r], [x - r, 0, z + r]], o: [V3, V3][] = []; c.forEach((a, i) => { const b = c[(i + 1) % 4], up = (p: V3): V3 => [p[0], h, p[2]]; o.push([a, b], [up(a), up(b)], [a, up(a)]); }); return o; };
const FIGURE = box(0, 0, 0.42, 1.8), PROPS = [...box(-3.6, -3.4, 0.7, 3.2), ...box(3.4, -4.2, 0.8, 2.2)];

function draw(x: CanvasRenderingContext2D, id: string, u: number) {
  const s = u * 5, p = poseOf(rigAt([{ id, amount: 1 }], MOVE.get(id)?.raw ? 'constant' : 'doux', u, s), TARGET, DIST, 0.2), f = 1.25 * p.zoom * H;
  const at = (v: V3) => { const d = sub(v, p.pos), z = d[0] * p.fwd[0] + d[1] * p.fwd[1] + d[2] * p.fwd[2]; return [d[0] * p.right[0] + d[1] * p.right[1] + d[2] * p.right[2], d[0] * p.up[0] + d[1] * p.up[1] + d[2] * p.up[2], z]; };
  const stroke = (list: [V3, V3][], color: string, width: number) => { x.strokeStyle = color; x.lineWidth = width; x.beginPath(); for (const [a, b] of list) { let A = at(a), B = at(b); if (A[2] < 0.1 && B[2] < 0.1) continue; if (A[2] < 0.1 || B[2] < 0.1) { if (A[2] < 0.1) [A, B] = [B, A]; const k = (0.1 - A[2]) / (B[2] - A[2]); B = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, 0.1]; } x.moveTo(W / 2 + (A[0] / A[2]) * f, H / 2 - (A[1] / A[2]) * f); x.lineTo(W / 2 + (B[0] / B[2]) * f, H / 2 - (B[1] / B[2]) * f); } x.stroke(); };
  x.clearRect(0, 0, W, H); const css = getComputedStyle(x.canvas); stroke(LINES, css.getPropertyValue('--floor'), 0.7); stroke(PROPS, css.getPropertyValue('--soft'), 1); stroke(FIGURE, css.getPropertyValue('--ink'), 1.6);
}

export function MovePicture({ id, live }: { id: string; live: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, x = c.getContext('2d')!, k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = H * k; x.scale(k, k); if (!live || matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(x, id, 0.3); return; }
    let raf = 0; const t0 = performance.now(), run = (t: number) => { draw(x, id, Math.min(1, (((t - t0) / 2600) % 1.18))); raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); return () => cancelAnimationFrame(raf);
  }, [id, live]);
  return <canvas ref={ref} className="move-picture" aria-hidden="true" />;
}
