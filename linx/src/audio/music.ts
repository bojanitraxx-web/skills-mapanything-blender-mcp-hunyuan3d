import { boom, burst, note, type Bus } from './synth.ts';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Chords as semitones above the root of the piece. */
const MINOR = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];

export function music(b: Bus, id: string, total: number, bpm: number, root = 45) {
  const beat = 60 / bpm, bars = Math.ceil(total / (beat * 4)) + 1, end = total - 0.05, on = (t: number) => t < end;
  const kick = (t: number, v: number) => { if (on(t)) { boom(b, t, v, { from: 150, to: 44, d: 0.34 }); burst(b, { t, d: 0.012, v: v * 0.3, type: 'highpass', f: 1800 }); } };
  const snare = (t: number, v: number) => { if (on(t)) { burst(b, { t, d: 0.17, v, type: 'bandpass', f: 1900, q: 0.5, wet: 0.22 }); note(b, { f: 190, t, d: 0.03, v: v * 0.5, type: 'triangle', r: 0.08 }); } };
  const hat = (t: number, v: number, d = 0.045) => { if (on(t)) burst(b, { t, d, v, type: 'highpass', f: 7500, pan: 0.18 }); };
  const intro = total > 14 ? 2 : total > 8 ? 1 : 0;
  for (let bar = 0; bar < bars; bar++) {
    const t = bar * beat * 4; if (!on(t)) break; const full = bar >= intro, last = t + beat * 4 >= total;
    if (id === 'epique') {
      const ch = MINOR[bar % 4], d = Math.min(beat * 4, end - t), grow = Math.min(1, 0.5 + (0.5 * t) / Math.max(8, total * 0.7));
      for (const n of ch) { note(b, { f: hz(root + 12 + n), t, d, v: 0.055 * grow, type: 'sawtooth', voices: 3, a: 0.35, r: 0.5, lp: 700, lpTo: 700 + 1500 * grow, wet: 0.4 }); note(b, { f: hz(root + 24 + n), t, d, v: 0.022 * grow, type: 'sawtooth', voices: 2, a: 0.5, r: 0.5, lp: 1500, wet: 0.5 }); }
      note(b, { f: hz(root - 12 + ch[0]), t, d, v: 0.2, type: 'triangle', a: 0.05, r: 0.3, lp: 400 });
      if (full) { for (const [k, v] of [[0, 0.8], [1.5, 0.42], [2, 0.62], [3, 0.42], [3.5, 0.5]]) if (on(t + k * beat)) { boom(b, t + k * beat, v * grow, { from: 105, to: 48, d: 0.85, wet: 0.3 }); burst(b, { t: t + k * beat, d: 0.1, v: v * 0.16, type: 'lowpass', f: 1100, wet: 0.4 }); }
        for (let i = 0; i < 8; i++) if (on(t + (i * beat) / 2)) note(b, { f: hz(root + 24 + ch[[0, 2, 1, 2, 0, 2, 1, 2][i]]), t: t + (i * beat) / 2, d: beat * 0.22, v: 0.075 * grow * (i % 2 ? 0.7 : 1), type: 'sawtooth', voices: 2, detune: 7, lp: 2300, lpTo: 700, r: 0.12, wet: 0.25, pan: i % 2 ? 0.25 : -0.25 }); }
    } else if (id === 'ambiante') {
      const ch = [[0, 7, 11, 16], [-3, 4, 9, 14], [-7, 5, 9, 12], [-5, 2, 9, 14]][bar % 4], d = Math.min(beat * 4, end - t);
      ch.forEach((n, i) => note(b, { f: hz(root + 12 + n), t, d, v: 0.062, type: i % 2 ? 'triangle' : 'sine', voices: 2, detune: 5, a: beat * 1.4, r: beat * 1.2, wet: 0.7, pan: (i - 1.5) * 0.3 })); note(b, { f: hz(root + ch[0]), t, d, v: 0.13, a: 1, r: 1 });
      if (full) for (let i = 0; i < 3; i++) { const q = t + Math.floor(b.rnd() * 8) * beat * 0.5; if (on(q)) note(b, { f: hz(root + 36 + [0, 2, 4, 7, 9][Math.floor(b.rnd() * 5)]), t: q, d: 0.02, v: 0.055, a: 0.004, r: 1.5, wet: 1, pan: b.rnd() - 0.5 }); }
    } else if (id === 'pulsation') {
      const ch = [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]][bar % 4], sweep = 420 + 1500 * (0.5 - 0.5 * Math.cos((t / total) * Math.PI * 1.7));
      for (let i = 0; i < 16; i++) { const q = t + (i * beat) / 4; if (on(q)) note(b, { f: hz(root + [0, 0, 12, 0, 7, 0, 12, 3][i % 8] + ch[0]), t: q, d: beat * 0.14, v: 0.12 * (i % 4 ? 1 : 0.45), type: 'sawtooth', voices: 2, detune: 9, lp: sweep * (i % 3 ? 1 : 1.7), lpTo: 240, r: 0.06, wet: 0.1 }); }
      for (const n of ch) note(b, { f: hz(root + 24 + n), t, d: Math.min(beat * 4, end - t), v: 0.026, type: 'sawtooth', voices: 3, a: 0.6, r: 0.4, lp: 1100, wet: 0.5 });
      if (full) for (let i = 0; i < 4; i++) { kick(t + i * beat, 0.62); hat(t + (i + 0.5) * beat, 0.1); if (i % 2) burst(b, { t: t + i * beat, d: 0.14, v: 0.17, type: 'bandpass', f: 1500, q: 0.8, wet: 0.35 }); }
    } else if (id === 'reel') {
      const ch = [[0, 3, 7, 10], [5, 8, 12, 15], [-4, 0, 3, 7], [-2, 2, 5, 8]][bar % 4];
      if (full || !intro) { for (const k of [0, 1.75, 2.5]) kick(t + k * beat, 0.72); for (const k of [1, 3]) snare(t + k * beat, 0.34); for (let i = 0; i < 8; i++) hat(t + (i / 2 + (i % 2 ? 0.05 : 0)) * beat, i % 2 ? 0.07 : 0.11, i === 7 ? 0.16 : 0.04); if (bar % 4 === 3) for (const k of [3.5, 3.66, 3.83]) hat(t + k * beat, 0.09); }
      for (const [k, d, n] of [[0, 1.3, 0], [1.75, 0.5, 0], [2.5, 1.1, 7]]) if (on(t + k * beat)) note(b, { f: hz(root - 12 + ch[0] + n * 0), t: t + k * beat, d: d * beat, v: 0.3, a: 0.006, r: 0.08, type: 'triangle', lp: 500 });
      for (const k of [0.5, 1.5, 2.75]) if (on(t + k * beat)) for (const n of ch) note(b, { f: hz(root + 24 + n), t: t + k * beat, d: beat * 0.16, v: 0.045, type: 'square', lp: 2100, lpTo: 600, r: 0.18, wet: 0.35, pan: k > 1 ? 0.2 : -0.2 });
    }
    if (last && id === 'epique' && total > 4) boom(b, Math.max(0, total - 1.6), 0.7, { wet: 0.6, d: 1.5 });
  }
}
