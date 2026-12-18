import { defineConfig } from 'vite';

// base './' so the build works under any path (GitHub Pages serves it at /Neon-Breach/).
// remote-three / remote-core come from the wii-phone submodule: use one copy of three and qrcode.
export default defineConfig({
  base: './',
  resolve: { dedupe: ['three', 'qrcode'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
