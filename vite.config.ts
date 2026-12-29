import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import path from 'path';
import { tsImport } from 'tsx/esm/api';
import { defineConfig, type UserConfig } from 'vite';

// Only the asynchronously imported TypeScript distribution exceeds Vite's normal 500 kB limit.
const compilerWarningKB = 3600;

async function lighting() {
  const builder: typeof import('./src/world/build') = await tsImport('./src/world/build.ts', import.meta.url);
  return gzipSync(builder.bakeApartment(), { level: 9 });
}

export default defineConfig(async ({ command }): Promise<UserConfig> => {
  const bake = command === 'build' ? await lighting() : undefined;
  const fileName = bake ? `assets/apartment-light-${createHash('sha256').update(bake).digest('hex').slice(0, 12)}.bin` : '';
  return {
    define: { __APARTMENT_BAKE__: JSON.stringify(fileName) },
    plugins: [
      {
        name: 'apartment-lighting',
        apply: 'build',
        buildStart() {
          if (bake) this.emitFile({ type: 'asset', fileName, source: bake });
        },
      },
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
              { name: 'world-core', test: /src\/world\/(?:space|mesh|print|printShop|deskInk)\.ts$/, priority: 2 },
              // The browser only needs the second copy of the builder if workers fail.
              {
                name: 'scene-fallback',
                test: /src\/world\/(?:bedding|bounce|build|cameraHands|cat|catFace|catSculpt|chair|city|contacts|desk|deskEffects|detailMaps|details|district|galley|hands|windowHand|keyboard|hangingPlant|instantCamera|interior|irradiance|keepsakes|landing|materials|mudroom|photoWall|practicals|room|transit|windowSeat)\.ts$/,
                priority: 1,
              },
              { name: 'render', test: /src\/render\// },
              { name: 'runtime', test: /src\/(?:sim|langs|audio)\// },
              // Keep gripMotion, windowPose and pane interaction state in
              // the apartment chunk alongside the walk and render loops.
              { name: 'apartment', test: /src\/world\// },
              { name: 'campaign', test: /src\/game\/(?:campaign\/|contracts\.ts$)/ },
              { name: 'ts-compiler', test: /node_modules\/typescript\// },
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
