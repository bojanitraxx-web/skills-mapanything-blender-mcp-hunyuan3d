import { defineConfig } from 'vite';

/** Default build: relative paths, so that the folder can be served from anywhere. */
export default defineConfig(({ mode }) => ({
  base: './',
  server: { port: 5199 },
  worker: { format: 'es' as const },
  optimizeDeps: { exclude: ['onnxruntime-web', '@huggingface/transformers'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, outDir: mode === 'artifact' ? 'dist-artifact' : 'dist' },
}));
