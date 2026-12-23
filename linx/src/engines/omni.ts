import { Stopped, base64, unbase64, wait, type Engine, type Request } from './engine.ts';

const ROOT = 'https://generativelanguage.googleapis.com/v1beta/interactions', MODEL = 'gemini-omni-1.2-flash';
interface Part { type?: string; data?: string; uri?: string; mime_type?: string }
interface Interaction { id?: string; status?: string; steps?: { type?: string; content?: Part[] }[]; output_video?: Part; errors?: { code?: string; message?: string }[]; error?: { message?: string; status?: string } }

export async function body(r: Request) {
  const image = async (b: Blob) => ({ type: 'image', data: await base64(b), mime_type: b.type || 'image/png' });
  const input = r.start ? [{ type: 'text', text: r.end ? `${r.prompt} The first image is the opening frame, the second image is the final frame.` : r.prompt }, await image(r.start), ...(r.end ? [await image(r.end)] : [])] : r.prompt;
  return { model: MODEL, input, background: true, response_format: { type: 'video', aspect_ratio: r.format === '9:16' || r.format === '4:5' ? '9:16' : '16:9', resolution: r.quality === '4K' ? '4k' : r.quality, duration: `${Math.round(r.duration)}s`, delivery: 'inline' }, generation_config: { seed: r.seed, video_config: { task: r.start ? (r.end ? 'reference_to_video' : 'image_to_video') : 'text_to_video' } } };
}
export function explain(status: number, raw: string): string {
  if (status === 400 && /api key/i.test(raw) || status === 401 || status === 403) return 'Google refuse cette clé. Vérifiez-la dans les réglages, et que la facturation est active sur le projet Google.';
  if (status === 429) return 'Google limite vos demandes pour le moment : quota ou crédit épuisé. Consultez votre compte Google AI Studio.';
  if (/safety|blocked|policy|prohibited/i.test(raw)) return 'Google a bloqué cette description à cause de ses règles de contenu. Reformulez-la.'; return `Google a refusé la demande : ${raw.slice(0, 240) || status}`;
}

export const omni: Engine = {
  id: 'omni', name: 'Google Gemini Omni', tag: 'le successeur de Veo', about: 'La qualité des vidéos Google, avec voix et sons, jusqu’en 4K. Payant : Google facture chaque clip sur votre clé.', min: 3, max: 10, end: true, sound: true, negativeField: false,
  needs: s => s.geminiKey.trim() ? null : 'Ajoutez votre clé Gemini dans les réglages. Google facture chaque clip.',
  async run(r, env) {
    const get = env.fetch ?? fetch, headers = { 'x-goog-api-key': env.settings.geminiKey.trim(), 'content-type': 'application/json' };
    const call = async (url: string, init: RequestInit = {}) => { let res: Response; try { res = await get(url, { ...init, headers, signal: env.signal }); } catch { if (env.signal.aborted) throw new Stopped(); throw new Error('Google ne répond pas. Vérifiez votre connexion.'); } const j = await res.json().catch(() => ({})) as Interaction; if (!res.ok) throw new Error(explain(res.status, j.error?.message ?? '')); return j; };
    env.status('Envoi à Google'); let it = await call(ROOT, { method: 'POST', body: JSON.stringify(await body(r)) }); const id = it.id, t0 = Date.now();
    while (it.status && ['in_progress', 'queued', 'requires_action'].includes(it.status)) { env.status(`Google crée la vidéo (${Math.round((Date.now() - t0) / 1000)} s)`); await wait(env.fetch ? 5 : 4000, env.signal); it = await call(`${ROOT}/${id}`); }
    const v = it.output_video ?? it.steps?.filter(s => s.type === 'model_output').flatMap(s => s.content ?? []).find(c => c.type === 'video');
    if (!v || (!v.data && !v.uri)) throw new Error(explain(200, it.errors?.map(e => e.message).join(' ; ') || `aucune vidéo reçue (${it.status ?? 'sans statut'})`));
    if (v.data) return { blob: unbase64(v.data, v.mime_type ?? 'video/mp4'), note: 'Gemini Omni' };
    env.status('Téléchargement du clip'); const f = await get(v.uri!, { headers: { 'x-goog-api-key': headers['x-goog-api-key'] }, signal: env.signal }); if (!f.ok) throw new Error('Google n’a pas laissé télécharger le clip.'); return { blob: new Blob([await f.arrayBuffer()], { type: 'video/mp4' }), note: 'Gemini Omni' };
  },
};
