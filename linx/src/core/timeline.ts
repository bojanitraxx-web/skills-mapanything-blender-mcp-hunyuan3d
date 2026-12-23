import { TRANSITIONS } from './catalog.ts';
import type { Shot } from './types.ts';

export interface Slot { shot: Shot; index: number; start: number; end: number; /** Overlap with the previous shot, seconds. */ join: number; mode: number }
export interface Place { slot: Slot; s: number; /** Set during a transition: the shot coming in. */ next?: Slot; sNext: number; k: number }

/** Shots overlap during transitions: a reel lasts a little less than the sum of its shots. */
export function layout(shots: Shot[]): { slots: Slot[]; total: number } {
  const slots: Slot[] = []; let end = 0;
  shots.forEach((shot, index) => {
    const mode = index ? Math.max(0, TRANSITIONS.findIndex(t => t.id === shot.transition)) : 0;
    const join = index ? Math.min(TRANSITIONS[mode].len, shots[index - 1].duration * 0.45, shot.duration * 0.45) : 0;
    const start = end - join; end = start + shot.duration; slots.push({ shot, index, start, end, join, mode });
  });
  return { slots, total: end };
}

export function locate(slots: Slot[], t: number): Place {
  let i = slots.length - 1; while (i > 0 && t < slots[i].start) i--;
  const cur = slots[i], prev = slots[i - 1];
  if (prev && t < prev.end && cur.join > 0) return { slot: prev, s: t - prev.start, next: cur, sNext: t - cur.start, k: (t - cur.start) / cur.join };
  return { slot: cur, s: Math.min(Math.max(0, t - cur.start), cur.shot.duration), sNext: 0, k: 0 };
}

/** Stretches or trims each shot so that every cut falls on a beat. */
export function snapToBeat(shots: Shot[], bpm: number): Shot[] {
  if (bpm <= 0) return shots;
  const beat = 60 / bpm, out: Shot[] = []; let start = 0, last = 0;
  shots.forEach((shot, i) => {
    const next = shots[i + 1], len = next ? TRANSITIONS.find(t => t.id === next.transition)?.len ?? 0 : 0;
    // The cut is felt in the middle of the transition.
    const want = start + shot.duration - len / 2, cut = Math.max(last + 2 * beat, Math.round(want / beat) * beat), duration = Math.round((cut + len / 2 - start) * 1000) / 1000;
    out.push({ ...shot, duration }); start += duration - len; last = cut;
  });
  return out;
}

/** The same pseudo-random function as in the shaders, to keep sounds in step with the image. */
export const h11 = (p: number) => { const f = (v: number) => v - Math.floor(v); p = f(p * 0.1031); p *= p + 33.33; return f(p * (p + p)); };

/** When lightning strikes, seconds from the start of the shot. */
export function strikes(shot: Shot): number[] {
  const seed = ((shot.seed % 997) + 997) % 997 / 997, rate = 0.62, p0 = seed * 20 * rate + seed * 30, o: number[] = [];
  for (let k = Math.floor(p0); k <= p0 + shot.duration * rate; k++) { const s = (k + h11(k + seed * 10) * 0.55 - p0) / rate; if (s >= 0 && s < shot.duration) o.push(s); }
  return o;
}

export function clock(s: number): string { const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
/** 5, 5,5 or 5,33 seconds, the French way. */
export const seconds = (s: number) => s.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' s';
