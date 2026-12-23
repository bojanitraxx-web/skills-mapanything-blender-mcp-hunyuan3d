import type { Shot } from '../core/types.ts';
import { strikes } from '../core/timeline.ts';
import { boom, burst, filter, gain, hiss, lfo, note, type Bus } from './synth.ts';

function wind(b: Bus, to: AudioNode, t0: number, t1: number, f: number, v: number) {
  const s = hiss(b, 'pink', t0, t1), p = filter(b, 'bandpass', f, 0.9), g = gain(b, v, to); lfo(b, p.frequency, 0.13, f * 0.45, t0, t1); lfo(b, g.gain, 0.21, v * 0.45, t0, t1); s.connect(p).connect(g);
  const w = filter(b, 'bandpass', f * 2.6, 9), h = gain(b, v * 0.35, to); lfo(b, w.frequency, 0.09, f * 0.8, t0, t1); lfo(b, h.gain, 0.17, v * 0.3, t0, t1); s.connect(w).connect(h);
}
const world: Record<string, (b: Bus, to: AudioNode, t0: number, t1: number, shot: Shot) => void> = {
  ocean(b, to, t0, t1) {
    const low = gain(b, 0.5, to), top = gain(b, 0.13, to); lfo(b, low.gain, 0.11, 0.24, t0, t1); lfo(b, top.gain, 0.11, 0.1, t0 + 0.5, t1); lfo(b, top.gain, 0.17, 0.05, t0, t1);
    hiss(b, 'brown', t0, t1).connect(filter(b, 'lowpass', 620)).connect(low); hiss(b, 'white', t0, t1).connect(filter(b, 'bandpass', 2600, 0.5)).connect(top);
  },
  montagnes: (b, to, t0, t1) => wind(b, to, t0, t1, 420, 0.75),
  desert: (b, to, t0, t1) => wind(b, to, t0, t1, 620, 0.55),
  nuages: (b, to, t0, t1) => wind(b, to, t0, t1, 300, 0.7),
  ville(b, to, t0, t1) {
    hiss(b, 'brown', t0, t1).connect(filter(b, 'lowpass', 170)).connect(gain(b, 0.75, to)); hiss(b, 'pink', t0, t1).connect(filter(b, 'bandpass', 700, 0.6)).connect(gain(b, 0.12, to));
    for (let t = t0 + 0.4 + b.rnd() * 1.5; t < t1 - 1.5; t += 2.6 + b.rnd() * 3.5) { // a car goes by
      const d = 2.4, f = filter(b, 'bandpass', 500, 0.8), g = b.ctx.createGain(), p = b.ctx.createStereoPanner(), way = b.rnd() > 0.5 ? 1 : -1; f.frequency.setValueAtTime(620, t); f.frequency.linearRampToValueAtTime(330, t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + d * 0.45); g.gain.linearRampToValueAtTime(0, t + d); p.pan.setValueAtTime(-0.8 * way, t); p.pan.linearRampToValueAtTime(0.8 * way, t + d); hiss(b, 'pink', t, t + d).connect(f).connect(g).connect(p).connect(to);
    }
  },
  foret(b, to, t0, t1, shot) {
    wind(b, to, t0, t1, 520, 0.36);
    if (shot.time === 'nuit' || shot.time === 'crepuscule') { for (let t = t0 + b.rnd() * 2; t < t1 - 1; t += 3.5 + b.rnd() * 3) for (const [k, f] of [[0, 392], [0.42, 330]]) note(b, { f, t: t + k, d: 0.28, v: 0.05, a: 0.08, r: 0.15, wet: 0.5, pan: 0.5, to }); }
    else for (let t = t0 + b.rnd(); t < t1 - 0.6; t += 1.1 + b.rnd() * 2.2) { const f = 2600 + b.rnd() * 1800, p = b.rnd() * 1.4 - 0.7, n = 2 + Math.floor(b.rnd() * 3); for (let i = 0; i < n; i++) note(b, { f: f * (1 + 0.12 * (i % 2)), t: t + i * 0.11, d: 0.05, v: 0.028, a: 0.012, r: 0.04, wet: 0.6, pan: p, to }); }
  },
  espace(b, to, t0, t1) {
    for (const [f, v] of [[55, 0.1], [55.5, 0.1], [82.6, 0.06], [110.4, 0.05]]) { const o = b.ctx.createOscillator(), g = gain(b, v, to); o.frequency.value = f; lfo(b, g.gain, 0.07 + v * 0.1, v * 0.4, t0, t1); o.connect(g); o.start(t0); o.stop(t1); }
    hiss(b, 'brown', t0, t1).connect(filter(b, 'lowpass', 130)).connect(gain(b, 0.16, to));
  },
};
const effects: Record<string, (b: Bus, to: AudioNode, t0: number, t1: number, v: number, shot: Shot) => void> = {
  pluie(b, to, t0, t1, v) { const s = hiss(b, 'white', t0, t1), l = filter(b, 'lowpass', 7200); s.connect(filter(b, 'highpass', 900)).connect(l); l.connect(gain(b, 0.2 * v, to)); for (let t = t0; t < t1 - 0.1; t += 0.05 + b.rnd() * 0.14) burst(b, { t, d: 0.03 + b.rnd() * 0.03, v: 0.05 * v * b.rnd(), type: 'bandpass', f: 1800 + b.rnd() * 3600, q: 4, pan: b.rnd() * 1.6 - 0.8, dest: to }); },
  neige: (b, to, t0, t1, v) => wind(b, to, t0, t1, 360, 0.22 * v),
  brume: (b, to, t0, t1, v) => wind(b, to, t0, t1, 210, 0.2 * v),
  braises(b, to, t0, t1, v) { hiss(b, 'brown', t0, t1).connect(filter(b, 'lowpass', 260)).connect(gain(b, 0.3 * v, to)); for (let t = t0; t < t1 - 0.1; t += 0.04 + b.rnd() ** 2 * 0.5) burst(b, { t, d: 0.012 + b.rnd() * 0.03, v: 0.28 * v * b.rnd(), type: 'bandpass', f: 900 + b.rnd() * 3200, q: 1.5, pan: b.rnd() - 0.5, dest: to }); },
  eclairs(b, to, t0, _t1, v, shot) { for (const s of strikes(shot)) { const t = t0 + s; burst(b, { t: t + 0.02, d: 0.25, v: 0.4 * v, type: 'highpass', f: 1400, wet: 0.5, dest: to }); burst(b, { t: t + 0.16, d: 2.6, v: 0.95 * v, type: 'lowpass', f: 420, to: 70, kind: 'brown', a: 0.05, wet: 0.5, dest: to }); } },
  vhs(b, to, t0, t1, v) { note(b, { f: 50, t: t0, d: t1 - t0 - 0.1, v: 0.05 * v, type: 'sawtooth', lp: 300, to }); hiss(b, 'white', t0, t1).connect(filter(b, 'highpass', 3000)).connect(gain(b, 0.03 * v, to)); },
  secousse(b, to, t0, t1, v) { for (let t = t0; t < t1 - 0.4; t += 0.65 + b.rnd() * 0.5) boom(b, t, 0.4 * v, { from: 90, to: 30, d: 0.6, dest: to }); },
  glitch(b, to, t0, t1, v) { for (let t = t0 + b.rnd(); t < t1 - 0.2; t += 0.5 + b.rnd() * 1.3) for (let i = 0; i < 3; i++) note(b, { f: 200 + b.rnd() * 2400, t: t + i * 0.035, d: 0.02, v: 0.05 * v, type: 'square', r: 0.005, pan: b.rnd() * 1.4 - 0.7, to }); },
  dissolution(b, to, t0, t1, v) { const s = t0 + (t1 - t0) * 0.5; burst(b, { t: s, d: t1 - s, v: 0.3 * v, type: 'bandpass', f: 600, to: 5200, q: 0.6, a: (t1 - s) * 0.7, wet: 0.4, dest: to }); },
};

/** Natural sound of a shot, faded at both ends. */
export function ambience(b: Bus, shot: Shot, t0: number, t1: number, fade: number) {
  if (shot.sound.ambience <= 0 || t1 - t0 < 0.1) return;
  const g = b.ctx.createGain(), f = Math.min(Math.max(0.06, fade), (t1 - t0) / 2), v = shot.sound.ambience * 0.62; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + f); g.gain.setValueAtTime(v, t1 - f); g.gain.linearRampToValueAtTime(0, t1); g.connect(b.out);
  if (shot.source.kind === 'world') world[shot.source.world]?.(b, g, t0, t1, shot); for (const e of shot.fx) effects[e.id]?.(b, g, t0, t1, e.amount, shot);
}

export function cue(b: Bus, kind: 'whoosh' | 'riser' | 'impact', t: number, d: number, v: number) {
  if (v <= 0) return;
  if (kind === 'whoosh') { const L = b.ctx.createStereoPanner(); L.pan.setValueAtTime(-0.7, t); L.pan.linearRampToValueAtTime(0.7, t + d); L.connect(b.out); const s = hiss(b, 'pink', t, t + d), f = filter(b, 'bandpass', 260, 0.8), g = b.ctx.createGain(); f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(3600, t + d * 0.45); f.frequency.exponentialRampToValueAtTime(380, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.25 * v, t + d * 0.42); g.gain.linearRampToValueAtTime(0, t + d); s.connect(f).connect(g).connect(L); }
  if (kind === 'riser') { burst(b, { t, d, v: 0.001, type: 'highpass', f: 400, dest: b.out }); const s = hiss(b, 'white', t, t + d), f = filter(b, 'bandpass', 300, 1.2), g = b.ctx.createGain(); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5200, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2 * v, t + d * 0.94); g.gain.linearRampToValueAtTime(0, t + d); s.connect(f).connect(g).connect(b.out); const o = b.ctx.createOscillator(), h = b.ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(440, t + d); h.gain.setValueAtTime(0, t); h.gain.linearRampToValueAtTime(0.05 * v, t + d * 0.94); h.gain.linearRampToValueAtTime(0, t + d); o.connect(filter(b, 'lowpass', 1200)).connect(h).connect(b.out); o.start(t); o.stop(t + d); }
  if (kind === 'impact') { boom(b, t, 0.85 * v, { wet: 0.35, d: 1.5 }); burst(b, { t, d: 0.5, v: 0.4 * v, type: 'lowpass', f: 2400, to: 180, wet: 0.6 }); }
}
