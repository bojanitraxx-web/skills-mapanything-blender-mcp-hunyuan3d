import { RATIO } from '../core/formats.ts';
import type { Asset, Format } from '../core/types.ts';
import { inArtifact } from '../gl/media.ts';

/** Checks that this browser can read a file. Returns its length in seconds, 1 for a picture, 0 if unreadable. */
export async function probe(b: Blob, kind: Asset['kind']): Promise<number> {
  if (kind === 'image') return createImageBitmap(b).then(i => { i.close(); return 1; }, () => 0);
  const el = document.createElement(kind === 'video' ? 'video' : 'audio'), url = URL.createObjectURL(b); el.preload = 'metadata'; el.muted = true;
  try {
    return await new Promise<number>(ok => {
      const done = (v: number) => ok(v); setTimeout(done, 15000, 0); el.onerror = () => done(0);
      // Recordings made in a browser do not know their length until they are read to the end.
      el.onloadedmetadata = () => { if (Number.isFinite(el.duration)) done(el.duration); else { el.ontimeupdate = () => { if (Number.isFinite(el.duration)) done(el.duration); }; el.currentTime = 1e7; } }; el.src = url;
    });
  } finally { el.removeAttribute('src'); URL.revokeObjectURL(url); }
}

/** First picture of a clip. */
export async function still(b: Blob, at = 0.4): Promise<{ thumb: Blob; w: number; h: number }> {
  const v = document.createElement('video'), url = URL.createObjectURL(b); v.muted = true; v.playsInline = true; v.src = url;
  await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error('Clip illisible')); }); await new Promise<void>(ok => { v.onseeked = () => ok(); setTimeout(ok, 1500); v.currentTime = Math.min(at, v.duration / 2); });
  const k = 480 / Math.max(v.videoWidth, v.videoHeight), c = new OffscreenCanvas(Math.round(v.videoWidth * k), Math.round(v.videoHeight * k)); c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height); const out = { thumb: await c.convertToBlob({ type: 'image/jpeg', quality: 0.82 }), w: v.videoWidth, h: v.videoHeight };
  v.removeAttribute('src'); URL.revokeObjectURL(url); return out;
}

/** Crops a picture to the format of the film before it goes to an AI engine. */
export async function fit(b: Blob, format: Format): Promise<Blob> {
  const i = await createImageBitmap(b), r = RATIO[format], w = r >= 1 ? 1536 : Math.round(1536 * r), h = r >= 1 ? Math.round(1536 / r) : 1536, k = Math.max(w / i.width, h / i.height), c = new OffscreenCanvas(w, h), x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high'; x.drawImage(i, (w - i.width * k) / 2, (h - i.height * k) / 2, i.width * k, i.height * k); return c.convertToBlob({ type: 'image/png' });
}

export async function thumbOf(d: ImageData): Promise<Blob> { const c = new OffscreenCanvas(d.width, d.height); c.getContext('2d')!.putImageData(d, 0, 0); return c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }); }

export const size = (n: number) => n > 1e9 ? `${(n / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : n > 1e6 ? `${(n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: n > 1e8 ? 0 : 1 })} Mo` : `${Math.max(1, Math.round(n / 1e3))} Ko`;
export const fileName = (name: string) => `${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'linx'}.mp4`;

interface Downloads { save(o: { filename: string; data: Blob }): Promise<unknown> }
export async function download(b: Blob, name: string): Promise<void> {
  if (inArtifact) { const claude = (window as unknown as { claude?: { use(n: string): Promise<Downloads | null> } }).claude, d = await claude?.use('downloads'); if (!d) throw new Error('Le téléchargement n’est pas disponible ici. Lancez Linx sur votre ordinateur pour enregistrer le film.'); await d.save({ filename: name, data: b }); return; }
  const a = document.createElement('a'), url = URL.createObjectURL(b); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const canShare = (b: Blob, name: string) => { try { return !!navigator.canShare?.({ files: [new File([b], name, { type: b.type })] }); } catch { return false; } };
export const share = (b: Blob, name: string) => navigator.share({ files: [new File([b], name, { type: b.type })] }).catch(() => {});
