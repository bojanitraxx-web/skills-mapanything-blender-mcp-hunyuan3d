import type { Format } from '../core/types.ts';
import { Stopped, wait, type Engine, type Request } from './engine.ts';

export const WAN_SIZE: Record<Format, [number, number]> = { '9:16': [704, 1280], '16:9': [1280, 704], '1:1': [960, 960], '4:5': [832, 1024], '21:9': [1472, 640] };
/** ComfyUI's official Wan 2.2 5B workflow, in API form. */
export function workflow(r: Request, image?: string) {
  const [width, height] = WAN_SIZE[r.format], length = Math.min(121, Math.max(5, Math.round((r.duration * 24) / 4) * 4 + 1)), n = (class_type: string, inputs: Record<string, unknown>) => ({ class_type, inputs });
  return {
    '1': n('UNETLoader', { unet_name: 'wan2.2_ti2v_5B_fp16.safetensors', weight_dtype: 'default' }), '2': n('CLIPLoader', { clip_name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors', type: 'wan', device: 'default' }), '3': n('VAELoader', { vae_name: 'wan2.2_vae.safetensors' }),
    '4': n('ModelSamplingSD3', { model: ['1', 0], shift: 8 }), '5': n('CLIPTextEncode', { clip: ['2', 0], text: r.prompt }), '6': n('CLIPTextEncode', { clip: ['2', 0], text: r.negative || 'blurry, low quality, distorted, watermark, text, static image' }),
    ...(image ? { '12': n('LoadImage', { image }) } : {}), '7': n('Wan22ImageToVideoLatent', { vae: ['3', 0], width, height, length, batch_size: 1, ...(image ? { start_image: ['12', 0] } : {}) }),
    '8': n('KSampler', { model: ['4', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['7', 0], seed: r.seed, steps: 20, cfg: 5, sampler_name: 'uni_pc', scheduler: 'simple', denoise: 1 }),
    '9': n('VAEDecode', { samples: ['8', 0], vae: ['3', 0] }), '10': n('CreateVideo', { images: ['9', 0], fps: 24 }), '11': n('SaveVideo', { video: ['10', 0], filename_prefix: 'video/Linx', format: 'auto', codec: 'auto' }),
  };
}
interface File { filename: string; subfolder?: string; type?: string }

export const comfy: Engine = {
  id: 'comfy', name: 'Votre carte graphique', tag: 'Wan 2.2 avec ComfyUI', about: 'Vidéo créée par une IA sur votre propre ordinateur, sans limite. Demande ComfyUI et une carte graphique d’au moins 8 Go.', min: 1, max: 5, end: false, sound: false, negativeField: true,
  needs: s => /^https?:\/\/.+/.test(s.comfyUrl.trim()) ? null : 'Indiquez l’adresse de ComfyUI dans les réglages.',
  async run(r, env) {
    const root = env.settings.comfyUrl.trim().replace(/\/+$/, ''), get = env.fetch ?? fetch;
    const call = async (path: string, init?: RequestInit) => { try { return await get(root + path, { ...init, signal: env.signal }); } catch (e) { if (env.signal.aborted) throw new Stopped(); throw new Error(`ComfyUI ne répond pas à l’adresse ${root}. Lancez-le avec : python main.py --enable-cors-header`, { cause: e }); } };
    env.status('Connexion à ComfyUI'); let image: string | undefined;
    if (r.start) { const f = new FormData(); f.append('image', r.start, `linx-${r.seed}.png`); f.append('overwrite', 'true'); const u = await call('/upload/image', { method: 'POST', body: f }); if (!u.ok) throw new Error('ComfyUI a refusé l’image.'); const j = await u.json() as { name: string; subfolder?: string }; image = j.subfolder ? `${j.subfolder}/${j.name}` : j.name; }
    const res = await call('/prompt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: workflow(r, image) }) }), j = await res.json().catch(() => ({})) as { prompt_id?: string; error?: { message?: string }; node_errors?: Record<string, { errors?: { details?: string; message?: string }[] }> };
    if (!res.ok || !j.prompt_id) { const d = Object.values(j.node_errors ?? {}).flatMap(n => n.errors ?? []).map(e => e.details || e.message).join(' ; '); throw new Error(/not in/.test(d) ? 'Les fichiers du modèle Wan 2.2 5B manquent dans ComfyUI. Ouvrez le modèle « Wan 2.2 5B » dans ComfyUI : il propose de les télécharger.' : `ComfyUI a refusé la demande : ${d || j.error?.message || res.status}`); }
    const id = j.prompt_id, t0 = Date.now(); const stop = () => { void get(root + '/interrupt', { method: 'POST' }).catch(() => {}); }; env.signal.addEventListener('abort', stop, { once: true });
    try {
      for (;;) {
        env.status(`Votre carte graphique calcule (${Math.round((Date.now() - t0) / 1000)} s)`); await wait(env.fetch ? 5 : 2000, env.signal);
        const h = (await (await call(`/history/${id}`)).json() as Record<string, { status?: { status_str?: string; messages?: [string, { exception_message?: string }][] }; outputs?: Record<string, Record<string, unknown>> }>)[id]; if (!h) continue;
        if (h.status?.status_str === 'error') throw new Error(`ComfyUI s’est arrêté : ${h.status.messages?.find(m => m[0] === 'execution_error')?.[1].exception_message ?? 'erreur inconnue'}`);
        const file = Object.values(h.outputs ?? {}).flatMap(o => Object.values(o)).flat().find((f): f is File => typeof (f as File)?.filename === 'string' && /\.(mp4|webm|mov)$/i.test((f as File).filename)); if (!file) throw new Error('ComfyUI a terminé sans produire de vidéo.');
        const v = await call(`/view?${new URLSearchParams({ filename: file.filename, subfolder: file.subfolder ?? '', type: file.type ?? 'output' })}`); return { blob: new Blob([await v.arrayBuffer()], { type: /webm$/i.test(file.filename) ? 'video/webm' : 'video/mp4' }), note: 'Wan 2.2' };
      }
    } finally { env.signal.removeEventListener('abort', stop); }
  },
};
