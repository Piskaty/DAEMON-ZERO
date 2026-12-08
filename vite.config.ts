import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Only the asynchronously imported TypeScript distribution exceeds Vite's normal 500 kB limit.
const compilerWarningKB = 3600;

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      {
        name: 'check-client-chunk-sizes',
        apply: 'build',
        generateBundle(_options, bundle) {
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== 'chunk') continue;
            if (
              chunk.name === 'ts-compiler' &&
              chunk.isDynamicEntry &&
              !Object.values(bundle).some(
                (other) => other.type === 'chunk' && other.imports.includes(chunk.fileName),
              )
            ) {
              continue;
            }
            if (Buffer.byteLength(chunk.code) >= 500_000) {
              this.error(`${chunk.fileName} exceeds the 500 kB client chunk budget`);
            }
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: compilerWarningKB,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'campaign', test: /src\/game\/(?:campaign\/|contracts\.ts$)/ },
              { name: 'ts-compiler', test: /node_modules\/typescript\// },
              { name: 'react-vendor', test: /node_modules\/(?:react|react-dom|scheduler)\// },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
  };
});
