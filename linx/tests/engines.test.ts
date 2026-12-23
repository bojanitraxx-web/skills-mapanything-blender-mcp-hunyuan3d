import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comfy, workflow } from '../src/engines/comfy.ts';
import { base64, unbase64, type Env, type Request } from '../src/engines/engine.ts';
import { explain, ltx, LTX_SIZE, plan } from '../src/engines/ltx.ts';
import { body, omni } from '../src/engines/omni.ts';

const gradio = vi.hoisted(() => ({ spaces: [] as string[], options: [] as Record<string, unknown>[], calls: [] as [string, unknown[]][], events: [] as (() => object[])[] }));
vi.mock('@gradio/client', () => ({ handle_file: (b: Blob) => ({ file: b }), Client: { connect: async (id: string, o: Record<string, unknown>) => { gradio.spaces.push(id); gradio.options.push(o); return { close() {}, submit: (e: string, p: unknown[]) => { gradio.calls.push([e, p]); const list = gradio.events.shift()?.() ?? []; return { cancel: async () => {}, async *[Symbol.asyncIterator]() { yield* list; } }; } }; } } }));
beforeEach(() => { gradio.spaces.length = gradio.options.length = gradio.calls.length = gradio.events.length = 0; });

const req = (p: Partial<Request> = {}): Request => ({ prompt: 'a cat', negative: '', format: '9:16', quality: '4K', duration: 5, seed: 7, ...p }), png = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
const env = (f?: typeof fetch, s: Partial<Env['settings']> = {}): Env & { log: string[] } => { const log: string[] = []; return { log, settings: { hfToken: '', comfyUrl: 'http://127.0.0.1:8188/', geminiKey: 'k', ...s }, status: t => { log.push(t); }, signal: new AbortController().signal, fetch: f }; };
const video = [{ type: 'status', stage: 'pending', position: 2 }, { type: 'status', stage: 'generating' }, { type: 'data', data: [{ video: { url: 'https://x/v.mp4' } }, 7] }], ok = (async () => new Response(new Uint8Array([9, 9]))) as unknown as typeof fetch;

describe('free AI', () => {
  it('sends the inputs in the order the Space expects', async () => {
    gradio.events.push(() => video); const e = env(ok, { hfToken: ' hf_abc ' }), c = await ltx.run(req({ start: png }), e); expect(c.blob.size).toBe(2); expect(gradio.spaces).toEqual(['Lightricks/LTX-2-3']); expect(gradio.options[0].token).toBe('hf_abc');
    expect(gradio.calls[0][0]).toBe('/generate_video'); expect(gradio.calls[0][1]).toEqual([{ file: png }, 'a cat', 5, true, 7, false, 1472, 832]); expect(e.log).toContain('En attente, 2 avant vous');
  });
  it('uses the first and last image Space when there are two', async () => { gradio.events.push(() => video); await ltx.run(req({ start: png, end: png }), env(ok)); expect(gradio.spaces).toEqual(['linoyts/LTX-2-3-First-Last-Frame']); expect(gradio.calls[0][1]).toHaveLength(10); });
  it('tries the second Space when the first one fails', async () => { gradio.events.push(() => [{ type: 'status', stage: 'error', message: 'boom' }], () => video); const c = await ltx.run(req(), env(ok)); expect(c.note).toBe('LTX-2.5'); expect(gradio.calls[1]).toEqual(['/run', ['a cat', null, 1472, 832, 5, 7, 'conv', false, false, true]]); });
  it('stops at once when the free quota is spent, and says what to do', async () => { gradio.events.push(() => [{ type: 'status', stage: 'error', message: 'You have exceeded your GPU quota (75s requested vs. 12s left). Try again in 3:12:08' }]); await expect(ltx.run(req(), env(ok))).rejects.toThrow(/quota gratuit.*3:12:08.*jeton/s); expect(gradio.spaces).toHaveLength(1); expect(explain('GPU quota', true).text).not.toMatch(/jeton/); });
  it('asks for sizes the model accepts', () => { for (const [w, h] of Object.values(LTX_SIZE)) { expect(w % 64 + h % 64).toBe(0); expect(Math.max(w, h)).toBeLessThanOrEqual(1536); } expect(plan(req()).length).toBe(2); });
});

describe('your own graphics card', () => {
  it('builds a workflow whose links all exist', () => { for (const image of [undefined, 'a.png']) { const g = workflow(req({ duration: 9 }), image) as Record<string, { inputs: Record<string, unknown> }>; for (const n of Object.values(g)) for (const v of Object.values(n.inputs)) if (Array.isArray(v)) expect(g[v[0] as string]).toBeDefined(); expect(g['7'].inputs.length).toBe(121); expect(!!g['7'].inputs.start_image).toBe(!!image); } });
  it('uploads, queues, waits and downloads', async () => {
    const seen: string[] = []; let polls = 0; const f = (async (u: string, i?: RequestInit) => { seen.push(`${i?.method ?? 'GET'} ${new URL(u).pathname}`); if (u.includes('/upload')) return Response.json({ name: 'linx-7.png' }); if (u.endsWith('/prompt')) return Response.json({ prompt_id: 'p1' }); if (u.includes('/history')) return Response.json(polls++ ? { p1: { status: { status_str: 'success' }, outputs: { 11: { images: [{ filename: 'Linx_1.mp4', subfolder: 'video', type: 'output' }], animated: [true] } } } } : {}); expect(u).toContain('filename=Linx_1.mp4&subfolder=video'); return new Response(new Uint8Array([1])); }) as unknown as typeof fetch;
    const c = await comfy.run(req({ start: png }), env(f)); expect(c.blob.type).toBe('video/mp4'); expect(seen).toEqual(['POST /upload/image', 'POST /prompt', 'GET /history/p1', 'GET /history/p1', 'GET /view']);
  });
  it('explains what is missing', async () => {
    await expect(comfy.run(req(), env((async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch))).rejects.toThrow(/--enable-cors-header/);
    await expect(comfy.run(req(), env((async () => Response.json({ error: { message: 'bad' }, node_errors: { 1: { errors: [{ details: "unet_name: 'wan2.2' not in []" }] } } }, { status: 400 })) as unknown as typeof fetch))).rejects.toThrow(/modèle Wan 2.2 5B manquent/); expect(comfy.needs({ hfToken: '', geminiKey: '', comfyUrl: '' })).toBeTruthy();
  });
});

describe('Google', () => {
  it('describes the request the way the API documents it', async () => { const b = await body(req({ quality: '4K', start: png })); expect(b).toMatchObject({ model: 'gemini-omni-1.2-flash', background: true, response_format: { aspect_ratio: '9:16', resolution: '4k', duration: '5s' }, generation_config: { seed: 7, video_config: { task: 'image_to_video' } } }); expect((b.input as { data?: string }[])[1].data).toBe('AQID'); });
  it('polls until the video is there and keeps the key in the header', async () => { let n = 0; const f = (async (u: string, i: RequestInit) => { expect(u).not.toContain('key='); expect((i.headers as Record<string, string>)['x-goog-api-key']).toBe('k'); return Response.json(n++ < 2 ? { id: 'i1', status: 'in_progress' } : { id: 'i1', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', data: 'AQID', mime_type: 'video/mp4' }] }] }); }) as unknown as typeof fetch; const c = await omni.run(req(), env(f)); expect(c.blob.size).toBe(3); expect(n).toBe(3); });
  it('explains a bad key, a spent quota and a refused prompt', async () => { const f = (s: number, m: string) => (async () => Response.json({ error: { message: m } }, { status: s })) as unknown as typeof fetch; await expect(omni.run(req(), env(f(400, 'API key not valid')))).rejects.toThrow(/clé/); await expect(omni.run(req(), env(f(429, '')))).rejects.toThrow(/quota/); await expect(omni.run(req(), env(f(400, 'Blocked by safety filters')))).rejects.toThrow(/Reformulez/); });
});
it('encodes and decodes base64', async () => { const b = unbase64(await base64(new Blob([new Uint8Array(70000).map((_, i) => i)])), 'x/y'); expect(b.size).toBe(70000); });
