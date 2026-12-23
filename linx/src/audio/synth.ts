/** Small instruments made of oscillators and noise. No sample, no licence, works offline. */
export type Ctx = BaseAudioContext;
export interface Bus { ctx: Ctx; out: AudioNode; wet: AudioNode; noise: Record<'white' | 'pink' | 'brown', AudioBuffer>; rnd: () => number }

export function random(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

export function noises(ctx: Ctx, rnd: () => number): Bus['noise'] {
  const make = (kind: 'white' | 'pink' | 'brown') => {
    const n = ctx.sampleRate * 5, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let a0 = 0, a1 = 0, a2 = 0, br = 0;
      for (let i = 0; i < n; i++) {
        const w = rnd() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') { a0 = 0.99765 * a0 + w * 0.099046; a1 = 0.963 * a1 + w * 0.2965164; a2 = 0.57 * a2 + w * 1.0526913; d[i] = (a0 + a1 + a2 + w * 0.1848) * 0.16; }
        else { br = (br + 0.02 * w) / 1.02; d[i] = br * 3.2; }
      }
      // Cross-fade the ends so that the loop does not click.
      const f = 4000; for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
    }
    return b;
  };
  return { white: make('white'), pink: make('pink'), brown: make('brown') };
}
export function impulse(ctx: Ctx, rnd: () => number, len = 2.8): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.55 - 0.45 * t; lp += k * ((rnd() * 2 - 1) - lp); d[i] = lp * (1 - t) ** 3.2 * Math.min(1, i / 300); } }
  return b;
}
export function filter(b: Bus, type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode { const n = b.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
export function gain(b: Bus, v: number, to: AudioNode = b.out): GainNode { const g = b.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
export function hiss(b: Bus, kind: keyof Bus['noise'], t0: number, t1: number): AudioBufferSourceNode { const s = b.ctx.createBufferSource(); s.buffer = b.noise[kind]; s.loop = true; s.start(t0, b.rnd() * 4); s.stop(t1); return s; }
/** A slow oscillator that moves a parameter up and down. */
export function lfo(b: Bus, p: AudioParam, hz: number, depth: number, t0: number, t1: number) { const o = b.ctx.createOscillator(), g = b.ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(p); o.start(t0); o.stop(t1); }

export interface Note { f: number; t: number; d: number; v: number; type?: OscillatorType; a?: number; r?: number; lp?: number; lpTo?: number; detune?: number; voices?: number; wet?: number; pan?: number; to?: AudioNode }
export function note(b: Bus, n: Note) {
  const { ctx } = b, a = n.a ?? 0.005, r = n.r ?? 0.1, end = n.t + n.d + r, g = ctx.createGain(); g.gain.setValueAtTime(0, n.t); g.gain.linearRampToValueAtTime(n.v, n.t + Math.min(a, n.d)); g.gain.setValueAtTime(n.v, n.t + Math.max(Math.min(a, n.d), n.d)); g.gain.linearRampToValueAtTime(0, end);
  let head: AudioNode = g; if (n.lp) { const f = filter(b, 'lowpass', n.lp, 1); f.frequency.setValueAtTime(n.lp, n.t); if (n.lpTo) f.frequency.exponentialRampToValueAtTime(n.lpTo, end); f.connect(g); head = f; }
  const voices = n.voices ?? 1; for (let i = 0; i < voices; i++) { const o = ctx.createOscillator(); o.type = n.type ?? 'sine'; o.frequency.value = n.f; o.detune.value = voices > 1 ? (i / (voices - 1) - 0.5) * 2 * (n.detune ?? 12) : n.detune ?? 0; o.connect(head); o.start(n.t); o.stop(end); }
  let tail: AudioNode = g; if (n.pan) { const p = ctx.createStereoPanner(); p.pan.value = n.pan; g.connect(p); tail = p; }
  tail.connect(n.to ?? b.out); if (n.wet) { const w = ctx.createGain(); w.gain.value = n.wet; tail.connect(w).connect(b.wet); }
}
export function burst(b: Bus, o: { t: number; d: number; v: number; type: BiquadFilterType; f: number; to?: number; q?: number; a?: number; wet?: number; pan?: number; kind?: keyof Bus['noise']; dest?: AudioNode }) {
  const { ctx } = b, s = hiss(b, o.kind ?? 'white', o.t, o.t + o.d + 0.05), f = filter(b, o.type, o.f, o.q), g = ctx.createGain(), a = o.a ?? 0.002;
  f.frequency.setValueAtTime(o.f, o.t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, o.t + o.d);
  g.gain.setValueAtTime(0, o.t); g.gain.linearRampToValueAtTime(o.v, o.t + a); g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.d); g.gain.linearRampToValueAtTime(0, o.t + o.d + 0.04);
  s.connect(f).connect(g); let tail: AudioNode = g; if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); tail = p; }
  tail.connect(o.dest ?? b.out); if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; tail.connect(w).connect(b.wet); }
}
export function boom(b: Bus, t: number, v: number, o: { from?: number; to?: number; d?: number; wet?: number; dest?: AudioNode } = {}) {
  const { ctx } = b, d = o.d ?? 1.1, s = ctx.createOscillator(), g = ctx.createGain(); s.frequency.setValueAtTime(o.from ?? 130, t); s.frequency.exponentialRampToValueAtTime(o.to ?? 36, t + d * 0.3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(g).connect(o.dest ?? b.out); s.start(t); s.stop(t + d + 0.02);
  if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w).connect(b.wet); }
}
