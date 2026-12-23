import { MOVE } from '../core/moves.ts';
import { layout } from '../core/timeline.ts';
import type { Project } from '../core/types.ts';
import { getAsset } from '../store/db.ts';
import { music } from './music.ts';
import { ambience, cue } from './scenes.ts';
import { impulse, noises, random, type Bus } from './synth.ts';

export const RATE = 48000;
const decoded = new Map<string, Promise<AudioBuffer | null>>();
/** Sound of an audio or video file. `null`: the file has none, or the browser cannot read it. */
export function sound(id: string): Promise<AudioBuffer | null> {
  let p = decoded.get(id);
  if (!p) { p = getAsset(id).then(async a => a ? new OfflineAudioContext(2, 1, RATE).decodeAudioData(await a.blob.arrayBuffer()).catch(() => null) : null); decoded.set(id, p); }
  return p;
}

/** Everything that makes the sound change, so that the preview knows when to mix again. */
export function mixKey(p: Project): string {
  return JSON.stringify([p.music, p.shots.map(s => [s.source, s.duration, s.moves, s.fx, s.sound, s.transition, s.seed, s.time, s.dialogue ? 1 : 0])]);
}

/** The whole soundtrack, rendered faster than real time. */
export async function mixdown(p: Project): Promise<AudioBuffer> {
  const { slots, total } = layout(p.shots), ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * RATE)), RATE), rnd = random((p.shots[0]?.seed ?? 1) + 7);
  const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -5; limiter.knee.value = 4; limiter.ratio.value = 16; limiter.attack.value = 0.002; limiter.release.value = 0.14; const master = ctx.createGain(); master.gain.value = 0.72; master.connect(limiter).connect(ctx.destination);
  const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, rnd); const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv).connect(master);
  const noise = noises(ctx, rnd), bus: Bus = { ctx, out: master, wet, noise, rnd };

  const quiet: [number, number][] = [];
  for (const { shot, start, end, join, mode, index } of slots) {
    const after = slots[index + 1]?.join ?? 0; ambience(bus, shot, start, end, Math.max(join, after, 0.15));
    const v = shot.sound.sfx;
    for (const m of shot.moves) { const c = MOVE.get(m.id)?.cue; if (!c) continue; const t = start + c.at * shot.duration; cue(bus, c.kind, t, c.kind === 'riser' ? shot.duration * 0.97 : Math.min(1.1, shot.duration * 0.28), v * Math.min(1, m.amount)); }
    if (index && mode && v) { const t = start; if (mode === 3) cue(bus, 'impact', t + join * 0.35, 1, v * 0.6); if (mode === 4 || mode === 5) cue(bus, 'whoosh', Math.max(0, t - 0.12), join + 0.35, v); if (mode === 6) cue(bus, 'whoosh', t, join, v * 0.6); if (mode === 7) { cue(bus, 'whoosh', t, join, v * 0.5); cue(bus, 'impact', t + join * 0.5, 1, v * 0.5); } }
    const play = (buf: AudioBuffer, from: number, gain: number, until: number) => {
      const d = Math.min(buf.duration - from, until - start); if (d <= 0 || gain <= 0) return 0; const s = ctx.createBufferSource(), g = ctx.createGain(), f = Math.min(0.03, d / 4); s.buffer = buf;
      g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(gain, start + f); g.gain.setValueAtTime(gain, start + d - f); g.gain.linearRampToValueAtTime(0, start + d); s.connect(g).connect(master); s.start(start, from, d); return d;
    };
    if (shot.source.kind === 'video' && shot.sound.original > 0) { const b = await sound(shot.source.asset); if (b) { const d = play(b, shot.source.offset, shot.sound.original, end); if (shot.dialogue && d) quiet.push([start, start + d]); } }
    // A voice may run over the next shots.
    if (shot.sound.voice) { const b = await sound(shot.sound.voice); if (b) { const d = play(b, 0, shot.sound.voiceGain, total); if (d) quiet.push([start, start + d]); } }
  }

  if (p.music.id !== 'aucune' && p.music.gain > 0) {
    const g = ctx.createGain(), duck = ctx.createGain(), v = p.music.gain; g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(v, 0.04); const out = Math.min(1.4, total * 0.25); g.gain.setValueAtTime(v, total - out); g.gain.linearRampToValueAtTime(0, total); g.connect(duck).connect(master);
    for (const [a, b] of quiet) { duck.gain.setTargetAtTime(0.3, Math.max(0, a - 0.15), 0.08); duck.gain.setTargetAtTime(1, b, 0.25); }
    if (p.music.id === 'perso') { const b = p.music.asset ? await sound(p.music.asset) : null; if (b) { const s = ctx.createBufferSource(); s.buffer = b; s.loop = b.duration < total; s.connect(g); s.start(0); s.stop(total); } }
    else { const send = ctx.createGain(); send.gain.value = v; send.connect(wet); music({ ...bus, out: g, wet: send }, p.music.id, total, p.music.bpm, 40 + ((p.shots[0]?.seed ?? 0) % 8)); }
  }
  return level(await ctx.startRendering());
}

/** Brings the mix close to what social networks play back, without ever clipping. Quiet scenes stay quiet. */
function level(b: AudioBuffer): AudioBuffer {
  let peak = 0, sum = 0, n = 0; const ch = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
  for (const d of ch) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; if (v > 0.003) { sum += v * v; n++; } }
  if (!peak) return b; const k = Math.min(0.93 / peak, 0.158 / Math.sqrt(sum / Math.max(1, n)), 2.4);
  for (const d of ch) for (let i = 0; i < d.length; i++) d[i] *= k; return b;
}
