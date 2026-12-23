import { mixdown, mixKey } from '../audio/mix.ts';
import { sizeOf } from '../core/formats.ts';
import { layout } from '../core/timeline.ts';
import type { Project, Shot } from '../core/types.ts';
import { exportFilm, type Film, type Progress } from '../export/encode.ts';
import { Director } from '../gl/director.ts';
import type { Status } from '../gl/media.ts';
import { PREVIEW } from '../gl/renderer.ts';

const STEPS = [0.2, 0.28, 0.38, 0.5, 0.67, 0.85, 1];
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export interface Hooks { time(t: number): void; playing(on: boolean): void; error(m: string): void; status: Status; relief(): void }

/** Plays a project on a canvas, in step with its soundtrack. The picture gets coarser or finer to keep up. */
export class Player {
  readonly director: Director;
  t = 0; playing = false; exporting = false;
  private p?: Project; private total = 0; private step = 3; private cost = 0; private good = 0; private n = 0;
  private lock: Promise<unknown> = Promise.resolve(); private queued = false; private refine?: ReturnType<typeof setTimeout>; private stills: (() => Promise<void>)[] = []; private serving = false;
  private ctx?: AudioContext; private out?: GainNode; private node?: AudioBufferSourceNode; private mix?: { key: string; buf: AudioBuffer }; private wanted = ''; private remix?: ReturnType<typeof setTimeout>;
  private from = 0; private since = 0; private gone = false;

  constructor(canvas: HTMLCanvasElement, private on: Hooks) { this.director = new Director(canvas, on.status, () => { on.relief(); this.redraw(); }); }
  destroy() { this.gone = true; this.pause(); void this.ctx?.close().catch(() => {}); clearTimeout(this.refine); clearTimeout(this.remix); }

  /** One GPU job at a time: thumbnails and the main picture share textures. */
  private exclusive<T>(f: () => Promise<T>): Promise<T> { const r = this.lock.then(f, f); this.lock = r.catch(() => {}); return r; }

  set(p: Project) {
    if (p === this.p) return; this.p = p; this.total = layout(p.shots).total; if (this.t > this.total) this.t = 0;
    if (this.playing) { if (mixKey(p) !== this.wanted) { clearTimeout(this.remix); this.remix = setTimeout(() => void this.sound(), 350); } } else this.redraw();
  }
  seek(t: number) { this.t = Math.min(Math.max(0, t), Math.max(0, this.total - 1e-3)); this.on.time(this.t); if (this.playing) this.start(); else this.redraw(); }

  redraw() {
    if (this.playing || this.exporting || this.gone || this.queued) return; this.queued = true; clearTimeout(this.refine);
    void this.exclusive(async () => { this.queued = false; await this.paint(false); }).then(() => {
      // A finer picture once nothing moves any more, unless this computer needs too long for it.
      if (this.playing || this.queued || this.cost * (0.67 / STEPS[this.step]) ** 2 > 1500) return; this.refine = setTimeout(() => { if (!this.playing && !this.queued) void this.exclusive(() => this.paint(true)); }, 260);
    });
  }
  private async paint(fine: boolean) {
    const p = this.p; if (!p || this.exporting || this.gone) return; const full = sizeOf(p.format, '1080p'), k = fine ? Math.max(0.67, STEPS[this.step]) : STEPS[this.step], t0 = performance.now();
    try {
      await this.director.frame(p, this.t, even(full.width * k), even(full.height * k), fine ? { ...PREVIEW, samples: 2, taps: 34 } : PREVIEW, this.n++, { playing: this.playing, exact: !this.playing });
      await this.director.renderer.finish(); if (!fine) this.cost = this.cost ? this.cost * 0.7 + (performance.now() - t0) * 0.3 : performance.now() - t0;
    } catch (e) { this.pause(); this.on.error(e instanceof Error ? e.message : String(e)); }
  }
  private adapt(fps: number) {
    const room = 1000 / fps;
    if (this.cost > room * 0.92 && this.step > 0) { this.step -= this.cost > room * 2.2 && this.step > 1 ? 2 : 1; this.cost = 0; this.good = 0; }
    else if (this.cost && this.cost < room * 0.4 && this.step < STEPS.length - 1) { if (++this.good > fps * 1.5) { this.step++; this.cost = 0; this.good = 0; } } else this.good = 0;
  }

  /** Must be called from a click or a key press the first time: browsers block sound otherwise. */
  play() {
    if (!this.p || this.playing || this.exporting) return; clearTimeout(this.refine);
    if (!this.ctx) try { this.ctx = new AudioContext(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); } catch { /* no sound device: the picture still plays */ }
    void this.ctx?.resume().catch(() => {});
    if (this.t >= this.total - 0.05) this.t = 0; this.playing = true; this.on.playing(true); this.start(); void this.sound(); this.loop();
  }
  pause() { if (!this.playing) return; this.playing = false; this.hush(); this.director.pool.pause(); this.on.playing(false); this.redraw(); }
  set muted(m: boolean) { if (this.out) this.out.gain.value = m ? 0 : 1; this.silent = m; } get muted() { return this.silent; } private silent = false;

  private now() { return this.ctx?.state === 'running' ? this.ctx.currentTime : performance.now() / 1000; }
  private running = false;
  private start() {
    this.hush(); this.from = this.t; this.running = this.ctx?.state === 'running'; this.since = this.now(); const { ctx, mix, out } = this; if (!ctx || !mix || !out || mix.key !== this.wanted) return;
    out.gain.value = this.silent ? 0 : 1; this.node = ctx.createBufferSource(); this.node.buffer = mix.buf; this.node.connect(out); this.node.start(0, Math.min(this.t, mix.buf.duration));
  }
  private hush() { try { this.node?.stop(); } catch { /* not started */ } this.node?.disconnect(); this.node = undefined; }
  private async sound() {
    const p = this.p; if (!p || !this.ctx) return; const key = mixKey(p); this.wanted = key; if (this.mix?.key === key) { if (!this.node && this.playing) this.start(); return; }
    try { const buf = await mixdown(p); if (this.wanted !== key) return; this.mix = { key, buf }; if (this.playing) { this.advance(); this.start(); } } catch (e) { console.warn('Bande-son indisponible', e); }
  }
  private advance() {
    // The sound card may wake up after the first frames: start counting from there.
    if ((this.ctx?.state === 'running') !== this.running) { this.from = this.t; this.running = !this.running; this.since = this.now(); }
    this.t = this.from + this.now() - this.since; if (this.t >= this.total) { this.t = 0; this.start(); }
  }
  private loop() {
    let last = -1; const tick = async () => {
      if (!this.playing || this.gone) return; this.advance(); const fps = this.p!.fps, f = Math.floor(this.t * fps); this.on.time(this.t);
      if (f !== last) { last = f; await this.exclusive(() => this.playing ? this.paint(false) : Promise.resolve()); this.adapt(fps); }
      requestAnimationFrame(() => void tick());
    }; void tick();
  }

  /** A small picture of a shot. Waits for its turn, and for the playback to stop. */
  still(shot: Shot, s: number, w: number, h: number, stale: () => boolean): Promise<ImageData | null> {
    return new Promise(ok => { this.stills.push(async () => { if (stale() || this.gone) return ok(null); try { ok(await this.exclusive(() => this.director.still(shot, s, w, h))); } catch { ok(null); } }); void this.serve(); });
  }
  private async serve() {
    if (this.serving) return; this.serving = true;
    while (this.stills.length && !this.gone) { if (this.playing || this.exporting || this.queued) { await new Promise(r => setTimeout(r, 120)); continue; } await this.stills.shift()!(); await new Promise(r => setTimeout(r, 4)); }
    this.serving = false;
  }

  async render(p: Project, fine: boolean, progress: (p: Progress) => void, signal: AbortSignal): Promise<Film> {
    this.pause(); clearTimeout(this.refine); this.exporting = true;
    try { return await this.exclusive(() => exportFilm(p, this.director, fine, progress, signal)); } finally { this.exporting = false; this.redraw(); }
  }
}
