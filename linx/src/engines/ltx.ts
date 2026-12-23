import type { Format } from '../core/types.ts';
import { Stopped, type Engine, type Request } from './engine.ts';

/** Multiples of 64, as close as the model allows to each format. */
export const LTX_SIZE: Record<Format, [number, number]> = { '9:16': [832, 1472], '16:9': [1472, 832], '1:1': [1024, 1024], '4:5': [1024, 1280], '21:9': [1536, 640] };
interface Space { id: string; name: string; endpoint: string; max: number; payload(r: Request, file: (b: Blob) => unknown): unknown[] }
const V23: Space = { id: 'Lightricks/LTX-2-3', name: 'LTX-2.3', endpoint: '/generate_video', max: 10, payload: (r, f) => { const [w, h] = LTX_SIZE[r.format]; return [r.start ? f(r.start) : null, r.prompt, Math.round(r.duration), true, r.seed, false, h, w]; } };
const V25: Space = { id: 'Lightricks/LTX-2.5', name: 'LTX-2.5', endpoint: '/run', max: 5, payload: (r, f) => { const [w, h] = LTX_SIZE[r.format]; return [r.prompt, r.start ? f(r.start) : null, h, w, Math.min(5, Math.round(r.duration)), r.seed, 'conv', false, false, true]; } };
const ENDS: Space = { id: 'linoyts/LTX-2-3-First-Last-Frame', name: 'LTX-2.3 début et fin', endpoint: '/generate_video', max: 10, payload: (r, f) => { const [w, h] = LTX_SIZE[r.format]; return [f(r.start!), f(r.end!), null, r.prompt, Math.round(r.duration), true, r.seed, false, h, w]; } };
export const plan = (r: Request): Space[] => r.start && r.end ? [ENDS] : r.duration > 5 ? [V23, V25] : [V23, V25];

/** Turns the servers' messages into something one can act on. */
export function explain(raw: string, token: boolean): { text: string; quota: boolean } {
  if (/quota/i.test(raw)) { const m = /(?:try again|retry) in ([\d:]+)/i.exec(raw)?.[1]; return { quota: true, text: `Le quota gratuit de Hugging Face est épuisé pour aujourd’hui${m ? ` (encore ${m})` : ''}. ${token ? 'Réessayez plus tard, ou utilisez Linx Studio, qui est illimité.' : 'Ajoutez un jeton Hugging Face gratuit dans les réglages pour en avoir plus, ou utilisez Linx Studio, qui est illimité.'}` }; }
  if (/no gpu|queue is full|too busy|overloaded/i.test(raw)) return { quota: false, text: 'Les serveurs gratuits sont saturés. Réessayez dans quelques minutes.' };
  if (/could not resolve|space metadata|not found|paused|sleeping|runtime_error|fetch|network|connection/i.test(raw)) return { quota: false, text: 'Le serveur gratuit ne répond pas. Vérifiez votre connexion ou réessayez plus tard.' };
  return { quota: false, text: `Le serveur a refusé la demande : ${raw.slice(0, 220)}` };
}

export const ltx: Engine = {
  id: 'ltx', name: 'IA gratuite', tag: 'LTX-2.3 et 2.5', about: 'Vidéo créée par une IA, avec le son, sur les serveurs gratuits de Hugging Face. Comptez un clip par jour sans compte, quelques-uns avec un jeton gratuit.', min: 1, max: 10, end: true, sound: true, negativeField: false,
  needs: () => null,
  async run(r, env) {
    const { Client, handle_file } = await import('@gradio/client'); let last = '';
    for (const s of plan(r)) {
      if (env.signal.aborted) throw new Stopped(); env.status(`Connexion à ${s.name}`);
      try {
        const token = env.settings.hfToken.trim(), app = await Client.connect(s.id, { events: ['status', 'data'], ...(token ? { token: token as `hf_${string}` } : {}) }), job = app.submit(s.endpoint, s.payload(r, b => handle_file(b))), stop = () => void job.cancel(); env.signal.addEventListener('abort', stop, { once: true });
        try {
          for await (const m of job as AsyncIterable<{ type: string; data?: unknown[]; stage?: string; position?: number; eta?: number; message?: string; progress_data?: { progress?: number | null; index?: number | null; length?: number | null; desc?: string | null }[] }>) {
            if (env.signal.aborted) throw new Stopped();
            if (m.type === 'status') {
              if (m.stage === 'error') throw new Error(m.message || 'erreur inconnue');
              if (m.stage === 'pending') env.status(m.position ? `En attente, ${m.position} avant vous` : 'En attente d’une carte graphique'); else if (m.stage === 'generating' || m.progress_data?.length) { const p = m.progress_data?.at(-1); env.status(`${s.name} crée la vidéo`, p?.progress ?? (p?.index != null && p.length ? p.index / p.length : undefined)); }
            } else if (m.type === 'data') {
              const v = m.data?.[0] as { url?: string; video?: { url?: string } } | string | undefined, url = typeof v === 'string' ? v : v?.video?.url ?? v?.url; if (!url) throw new Error('réponse sans vidéo');
              env.status('Téléchargement du clip'); const res = await (env.fetch ?? fetch)(url, { signal: env.signal, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) }); if (!res.ok) throw new Error(`téléchargement refusé (${res.status})`); return { blob: new Blob([await res.arrayBuffer()], { type: 'video/mp4' }), note: s.name };
            }
          }
          throw new Error('le serveur s’est arrêté avant la fin');
        } finally { env.signal.removeEventListener('abort', stop); app.close(); }
      } catch (e) { if (env.signal.aborted || e instanceof Stopped) throw new Stopped(); last = e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e); if (explain(last, false).quota) break; }
    }
    throw new Error(explain(last, !!env.settings.hfToken.trim()).text);
  },
};
