import { defineConfig, type Plugin } from 'vite';

const ABOUT = 'Linx est un studio vidéo dans le navigateur, en français. On décrit un plan, on ajoute une photo ou une vidéo, on choisit un mouvement de caméra, un objectif, un étalonnage, des effets, une musique et un titre, puis on exporte un reel ou un film en MP4 jusqu’en 4K. Générateur de vidéo cinématique, reel maker, text to video, camera moves. Fond clair, ardoise de clap, repères jaunes.';
/** The hosted page cannot reach other servers: leave the depth model's 27 MB runtime out of it. */
const hosted: Plugin = {
  name: 'linx-hosted',
  transformIndexHtml: html => html.replace('</title>', `</title>\n    <meta name="claude:search" content="${ABOUT}" />`).replace(/\s*<link rel="manifest"[^>]*>/, ''),
  generateBundle(_, bundle) { for (const f of Object.keys(bundle)) if (/ort-wasm|depth\.worker|aac-encoder/.test(f)) delete bundle[f]; },
};

/** Default build: relative paths, so that the folder can be served from anywhere. */
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'artifact' ? [hosted] : [],
  server: { port: 5199 },
  worker: { format: 'es' as const },
  optimizeDeps: { exclude: ['onnxruntime-web', '@huggingface/transformers'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, outDir: mode === 'artifact' ? 'dist-artifact' : 'dist' },
}));
