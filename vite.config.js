import { defineConfig } from 'vite';

export default defineConfig({
  base: '/new_build/',
  build: {
    rollupOptions: {
      output: {
        // Let repeat visitors cache the engine separately from island changes.
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.endsWith('/three/build/three.module.js')) return 'three-renderer';
        },
      },
    },
  },
});
