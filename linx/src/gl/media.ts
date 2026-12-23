import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { getAsset } from '../store/db.ts';
import type { ReliefId, Shot } from '../core/types.ts';
import { crisp, extremum, guess, layers, normalize, resize } from './relief.ts';
import type { Media, Picture, Renderer } from './renderer.ts';

export const inArtifact = import.meta.env.MODE === 'artifact';
let worker: Worker | undefined, seq = 0;
const waiting = new Map<number, { ok(r: { w: number; h: number; depth: Float32Array }): void; no(e: Error): void; progress?(p: number): void }>();

function aiDepth(img: ImageData, progress?: (p: number) => void) {
  if (inArtifact) return Promise.reject(new Error('indisponible dans cette version'));
  if (!worker) {
    worker = new Worker(new URL('./depth.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = e => { const j = waiting.get(e.data.id); if (!j) return; if (e.data.progress !== undefined) return j.progress?.(e.data.progress); waiting.delete(e.data.id); e.data.error ? j.no(new Error(e.data.error)) : j.ok(e.data); };
    worker.onerror = e => { for (const j of waiting.values()) j.no(new Error(e.message || 'worker')); waiting.clear(); worker = undefined; };
  }
  const id = ++seq;
  return new Promise<{ w: number; h: number; depth: Float32Array }>((ok, no) => { waiting.set(id, { ok, no, progress }); worker!.postMessage({ id, w: img.width, h: img.height, data: img.data }); });
}

function pixels(bmp: ImageBitmap, long: number): ImageData {
  const k = Math.min(1, long / Math.max(bmp.width, bmp.height)), w = Math.max(8, Math.round(bmp.width * k)), h = Math.max(8, Math.round(bmp.height * k));
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, h); return x.getImageData(0, 0, w, h);
}

export type Status = (m: { text: string; progress?: number } | null) => void;

interface Feed { el: HTMLVideoElement; url: string; tex: WebGLTexture; w: number; h: number; dur: number; sink?: CanvasSink; input?: Input }

/** Loads what the shots refer to and keeps it on the GPU. */
export class MediaPool {
  private pics = new Map<string, Promise<Picture>>();
  private feeds = new Map<string, Promise<Feed>>();
  private titles = new Map<string, { key: string; tex: WebGLTexture }>();
  /** Which kind of relief each photo ended up with. */ relief = new Map<string, ReliefId>();
  constructor(private r: Renderer, private status: Status, private onRelief: () => void) {}

  private picture(id: string): Promise<Picture> {
    let p = this.pics.get(id);
    if (!p) { p = this.load(id); p.catch(() => this.pics.delete(id)); this.pics.set(id, p); }
    return p;
  }
  private async load(id: string): Promise<Picture> {
    const a = await getAsset(id); if (!a) throw new Error('Cette image n’est plus dans la bibliothèque. Ajoutez-la à nouveau.');
    const full = await createImageBitmap(a.blob).catch(() => { throw new Error(`Impossible de lire « ${a.name} ». Utilisez une image JPEG, PNG ou WebP.`); });
    const k = Math.min(1, Math.min(4096, this.r.maxSize) / Math.max(full.width, full.height));
    const bmp = k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: 'high' }) : full;
    const img = this.r.texture(), dep = this.r.texture(), bg = this.r.texture(); this.r.upload(img, bmp, true);
    const px = pixels(bmp, 896); const put = (d: Float32Array) => {
      const l = layers(px.data, extremum(d, px.width, px.height, 1, 1), px.width, px.height);
      this.r.uploadBytes(dep, px.width, px.height, l.dep, 4); this.r.uploadBytes(bg, px.width, px.height, l.bg, 4);
    };
    put(guess(px.data, px.width, px.height)); this.relief.set(id, 'simple');
    // The rough relief shows at once; the AI one replaces it when it is ready.
    void aiDepth(pixels(bmp, 768), p => this.status(p < 0.999 ? { text: 'Téléchargement du modèle de relief (une seule fois)', progress: p } : { text: 'Calcul du relief de la photo' })).then(o => { put(crisp(px.data, resize(normalize(o.depth), o.w, o.h, px.width, px.height), px.width, px.height)); this.relief.set(id, 'ia'); this.onRelief(); }).catch(e => console.info('Relief simple conservé :', e.message)).finally(() => this.status(null));
    return { img, dep, bg, w: bmp.width, h: bmp.height };
  }

  private feed(id: string): Promise<Feed> {
    let f = this.feeds.get(id);
    if (!f) {
      f = (async () => {
        const a = await getAsset(id); if (!a) throw new Error('Cette vidéo n’est plus dans la bibliothèque. Ajoutez-la à nouveau.');
        const el = document.createElement('video'), url = URL.createObjectURL(a.blob); el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = url;
        await new Promise<void>((ok, no) => { el.onloadeddata = () => ok(); el.onerror = () => no(new Error(`Impossible de lire « ${a.name} ». Utilisez un MP4 (H.264) ou un WebM.`)); });
        const tex = this.r.texture(); this.r.upload(tex, el);
        const out: Feed = { el, url, tex, w: el.videoWidth, h: el.videoHeight, dur: el.duration };
        try { const input = new Input({ source: new BlobSource(a.blob), formats: ALL_FORMATS }); const t = await input.getPrimaryVideoTrack(); if (t && await t.canDecode()) { out.input = input; out.sink = new CanvasSink(t, { poolSize: 2 }); } } catch { /* the <video> element is enough for the preview */ }
        return out;
      })();
      f.catch(() => this.feeds.delete(id)); this.feeds.set(id, f);
    }
    return f;
  }
  async videoInfo(id: string) { const f = await this.feed(id); return { w: f.w, h: f.h, dur: f.dur }; }

  /** `exact`: decode the very frame, for exports. Otherwise follow the clock. */
  async media(shot: Shot, time: number, exact: boolean, playing = false): Promise<Media> {
    const src = shot.source, m: Media = {};
    if (src.kind === 'photo') { m.a = await this.picture(src.asset); if (src.end) m.b = await this.picture(src.end); }
    if (src.kind === 'video') {
      const f = await this.feed(src.asset), t = Math.min(Math.max(0, src.offset + time), Math.max(0, f.dur - 0.05)); m.vw = f.w; m.vh = f.h; m.video = f.tex;
      if (exact && f.sink) { const c = await f.sink.getCanvas(t) ?? await f.sink.getCanvas((await (await f.input!.getPrimaryVideoTrack())!.getFirstTimestamp()) + 1e-3); if (c) this.r.upload(f.tex, c.canvas); }
      else {
        const far = Math.abs(f.el.currentTime - t); if (playing && far < 0.3) { if (f.el.paused) void f.el.play().catch(() => {}); } else if (far > 0.02) { if (!playing) f.el.pause(); f.el.currentTime = t; await new Promise<void>(ok => { const d = () => { f.el.removeEventListener('seeked', d); ok(); }; f.el.addEventListener('seeked', d); setTimeout(d, 900); }); }
        if (f.el.readyState >= 2) this.r.upload(f.tex, f.el);
      }
    }
    return m;
  }
  pause() { for (const f of this.feeds.values()) void f.then(x => x.el.pause()).catch(() => {}); }

  title(shot: Shot, s: number, w: number, h: number): Media['title'] {
    const { text, style, captions } = shot.title; if (!text.trim()) return undefined;
    const d = shot.duration; let line = text.trim(), a: number, z = 1;
    if (captions) { const parts = phrases(line), i = Math.min(parts.length - 1, Math.floor((s / d) * parts.length)), l = d / parts.length, q = s - i * l; line = parts[i]; a = Math.min(1, q / 0.09); z = style === 'accroche' ? 1.06 - 0.06 * Math.min(1, q / 0.12) : 1; }
    else { a = Math.min(1, Math.max(0, (s - 0.35) / 0.7), Math.max(0, (d - s) / 0.5)); a = a * a * (3 - 2 * a); z = style === 'cinema' ? 0.97 + (0.05 * s) / d : style === 'accroche' ? 1.05 - 0.05 * Math.min(1, s / 0.6) : 1; }
    const key = [line, style, w, h, captions].join('|'); let t = this.titles.get(shot.id);
    if (t?.key !== key) { const tex = t?.tex ?? this.r.texture(); this.r.upload(tex, drawTitle(line, style, w, h), false, true); t = { key, tex }; this.titles.set(shot.id, t); }
    return { tex: t!.tex, alpha: a, scale: z };
  }
}

/** Splits a text into short captions of one to five words. */
export function phrases(text: string): string[] {
  const o: string[] = []; let cur: string[] = [];
  for (const w of text.split(/\s+/).filter(Boolean)) { cur.push(w); if (cur.length >= 5 || /[.!?…,;:]$/.test(w) && cur.length > 1) { o.push(cur.join(' ')); cur = []; } }
  if (cur.length) o.push(cur.join(' ')); return o.length ? o : [''];
}

function drawTitle(text: string, style: Shot['title']['style'], w: number, h: number): OffscreenCanvas {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d')!, m = Math.min(w, h), as = w / h; x.textAlign = 'center'; x.textBaseline = 'middle';
  // Interfaces of Reels, TikTok and Shorts cover the bottom fifth and the right edge.
  const maxW = w * (as < 1 ? 0.78 : 0.72); const cfg = style === 'cinema' ? { size: m * 0.082, font: '600', stretch: 'expanded', track: 0.16, lh: 1.25, y: 0.5 } : style === 'accroche' ? { size: m * 0.098, font: '800', stretch: 'semi-condensed', track: -0.01, lh: 1.2, y: as < 1 ? 0.3 : 0.5 } : { size: m * 0.045, font: '600', stretch: 'normal', track: 0, lh: 1.32, y: as < 1 ? 0.74 : 0.86 };
  let size = cfg.size, lines: string[] = [];
  for (let k = 0; k < 14; k++) {
    x.font = `${cfg.font} ${size}px "Archivo Variable", Archivo, sans-serif`; (x as unknown as { fontStretch: string }).fontStretch = cfg.stretch; x.letterSpacing = `${size * cfg.track}px`; lines = [];
    for (const para of text.split('\n')) { let cur = ''; for (const word of para.split(/\s+/)) { const t = cur ? cur + ' ' + word : word; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = word; } else cur = t; } lines.push(cur); }
    if (lines.every(l => x.measureText(l).width <= maxW * 1.01) && lines.length * size * cfg.lh < h * 0.5) break; size *= 0.9;
  }
  const y0 = h * cfg.y - ((lines.length - 1) * size * cfg.lh) / 2;
  lines.forEach((l, i) => {
    const y = y0 + i * size * cfg.lh, t = l, half = (size * cfg.track) / 2;
    if (style === 'accroche') { const tw = x.measureText(t).width; x.save(); x.translate(w / 2, y); x.rotate(((i % 2 ? 0.9 : -1.1) * Math.PI) / 180); x.fillStyle = '#ffcf1a'; x.fillRect(-tw / 2 - size * 0.24, -size * 0.6, tw + size * 0.48, size * 1.18); x.fillStyle = '#15171a'; x.fillText(t, half, size * 0.05); x.restore(); return; }
    x.shadowColor = 'rgba(0,0,0,.65)'; x.shadowBlur = size * 0.5; x.fillStyle = '#fff'; x.fillText(t, w / 2 + half, y); x.shadowBlur = size * 0.12; x.fillText(t, w / 2 + half, y);
  });
  return c;
}
