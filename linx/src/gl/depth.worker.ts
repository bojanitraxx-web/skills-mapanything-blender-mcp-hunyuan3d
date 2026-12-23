/** Depth Anything V2 Small (Apache-2.0), run in the browser. Downloaded once, then cached. */
import { env, pipeline, RawImage } from '@huggingface/transformers';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

env.allowLocalModels = false;
// Served with the app rather than from a CDN.
env.backends.onnx.wasm!.wasmPaths = { mjs, wasm };
type Pipe = (img: RawImage) => Promise<{ predicted_depth: { dims: number[]; data: Float32Array } }>;
let pipe: Promise<Pipe> | undefined;

async function load(report: (p: number) => void): Promise<Pipe> {
  const seen = new Map<string, [number, number]>();
  const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (e.status !== 'progress' || !e.file || !e.total) return;
    seen.set(e.file, [e.loaded ?? 0, e.total]); let a = 0, b = 0; for (const [l, t] of seen.values()) { a += l; b += t; } report(a / b);
  };
  const id = 'onnx-community/depth-anything-v2-small-ONNX';
  const gpu = 'gpu' in navigator && await (navigator as unknown as { gpu: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu.requestAdapter().catch(() => null);
  if (gpu && gpu.features.has('shader-f16')) try { return await pipeline('depth-estimation', id, { device: 'webgpu', dtype: 'fp16', progress_callback }) as unknown as Pipe; } catch { seen.clear(); }
  return await pipeline('depth-estimation', id, { device: 'wasm', dtype: 'q8', progress_callback }) as unknown as Pipe;
}

self.onmessage = async (e: MessageEvent<{ id: number; w: number; h: number; data: Uint8ClampedArray }>) => {
  const { id, w, h, data } = e.data;
  try {
    pipe ??= load(p => self.postMessage({ id, progress: p }));
    const out = await (await pipe)(new RawImage(data, w, h, 4).rgb());
    const [dh, dw] = out.predicted_depth.dims.slice(-2); const d = new Float32Array(out.predicted_depth.data);
    self.postMessage({ id, w: dw, h: dh, depth: d }, { transfer: [d.buffer] });
  } catch (err) { pipe = undefined; self.postMessage({ id, error: String(err) }); }
};
