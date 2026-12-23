import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, getFirstEncodableVideoCodec, type VideoCodec } from 'mediabunny';
import { mixdown } from '../audio/mix.ts';
import { bitrateFor, sizeOf } from '../core/formats.ts';
import { layout } from '../core/timeline.ts';
import type { Project } from '../core/types.ts';
import type { Director } from '../gl/director.ts';
import { inArtifact } from '../gl/media.ts';
import { breathe, type Options } from '../gl/renderer.ts';

export interface Progress { done: number; total: number; /** Seconds left, once there is enough to tell. */ left?: number }
export interface Film { blob: Blob; width: number; height: number; duration: number; codec: string; sound: 'aac' | 'opus' | 'aucun' }
export class Cancelled extends Error { constructor() { super('Rendu annulé'); } }

const NAMES: Partial<Record<VideoCodec, string>> = { avc: 'H.264', hevc: 'HEVC', av1: 'AV1', vp9: 'VP9' };
export const canExport = () => typeof VideoEncoder !== 'undefined';

/** The best codec this computer can encode at this size, the most widely readable first. */
export async function pickCodec(width: number, height: number): Promise<VideoCodec | null> { return canExport() ? getFirstEncodableVideoCodec(['avc', 'hevc', 'av1', 'vp9'], { width, height }) : null; }

/** `fine`: more motion blur samples, finer relief. About four times slower. */
export async function exportFilm(p: Project, d: Director, fine: boolean, onProgress: (p: Progress) => void, signal: AbortSignal): Promise<Film> {
  if (!canExport()) throw new Error('Ce navigateur ne sait pas encoder de vidéo. Ouvrez Linx dans Chrome, Edge, Safari 16.4 ou Firefox 130, ou plus récent.');
  const { width, height } = sizeOf(p.format, p.quality), { total } = layout(p.shots), n = Math.max(1, Math.round(total * p.fps));
  if (Math.max(width, height) > d.renderer.maxSize) throw new Error(`La carte graphique s’arrête à ${d.renderer.maxSize} pixels de côté. Choisissez 1080p.`);
  const codec = await pickCodec(width, height); if (!codec) throw new Error(`Cet ordinateur ne sait pas encoder en ${width} × ${height}. Choisissez une qualité plus basse.`);

  const target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const video = new CanvasSource(d.canvas, { codec, bitrate: bitrateFor(width, height, p.fps), keyFrameInterval: 2 }); out.addVideoTrack(video, { frameRate: p.fps });
  let sound: Film['sound'] = 'aucun', audio: AudioBufferSource | undefined;
  if (typeof AudioEncoder !== 'undefined') {
    if (!inArtifact && !await canEncodeAudio('aac')) await import('@mediabunny/aac-encoder').then(m => m.registerAacEncoder()).catch(() => {});
    if (await canEncodeAudio('aac')) sound = 'aac'; else if (await canEncodeAudio('opus')) sound = 'opus';
    if (sound !== 'aucun') { audio = new AudioBufferSource({ codec: sound, bitrate: 192e3 }); out.addAudioTrack(audio); }
  }
  const lock = await (navigator as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').catch(() => null);
  const big = width * height > 3e6, opt: Options = { samples: fine ? 6 : 2, taps: fine ? 64 : 28, quality: fine ? 2 : 1, tiles: big ? 4 : 2 };
  try {
    onProgress({ done: 0, total: n }); const mix = audio ? await mixdown(p) : null; if (signal.aborted) throw new Cancelled();
    await out.start(); const sounding = audio && mix ? audio.add(mix).then(() => audio!.close()) : Promise.resolve(); sounding.catch(() => {});
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      if (signal.aborted) throw new Cancelled();
      await d.frame(p, i / p.fps, width, height, opt, i, { exact: true }); await d.renderer.finish(); await video.add(i / p.fps, 1 / p.fps); await breathe();
      const spent = (performance.now() - t0) / 1000; onProgress({ done: i + 1, total: n, left: i >= 4 || spent > 8 ? (spent / (i + 1)) * (n - i - 1) : undefined });
    }
    video.close(); await sounding; await out.finalize();
    return { blob: new Blob([target.buffer!], { type: 'video/mp4' }), width, height, duration: n / p.fps, codec: NAMES[codec] ?? codec, sound };
  } catch (e) { if (out.state === 'started') await out.cancel().catch(() => {}); throw e; }
  finally { d.renderer.trim(); await lock?.release().catch(() => {}); }
}
