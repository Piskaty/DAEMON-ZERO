import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import path from 'path';
import { tsImport } from 'tsx/esm/api';
import { defineConfig, type UserConfig } from 'vite';

// Only the asynchronously imported TypeScript distribution exceeds Vite's normal 500 kB limit.
const compilerWarningKB = 3600;

async function lighting(labels: string[]) {
  const builder: typeof import('./src/world/build') = await tsImport('./src/world/build.ts', import.meta.url);
  return gzipSync(builder.bakeApartment(labels), { level: 9 });
}

export default defineConfig(async ({ command }): Promise<UserConfig> => {
  const labels: string[] = [];
  const bake = command === 'build' ? await lighting(labels) : undefined;
  const fileName = bake ? `assets/apartment-light-${createHash('sha256').update(bake).digest('hex').slice(0, 12)}.bin` : '';
  return {
    define: { __APARTMENT_BAKE__: JSON.stringify(fileName), __APARTMENT_LABELS__: JSON.stringify(labels) },
    plugins: [
      {
        name: 'apartment-lighting',
        apply: 'build',
        buildStart() {
          if (bake) this.emitFile({ type: 'asset', fileName, source: bake });
        },
        transformIndexHtml(html, context) {
          // Start geometry in parallel with the main graph. Reuse Vite's
          // fully resolved URL so a non-root base also gets just one copy.
          const scene = Object.values(context.bundle ?? {}).find(
            chunk => chunk.type === 'chunk' && chunk.name === 'prepare-scene');
          if (!scene) return html;
          const link = html.match(/<link[^>]*rel="modulepreload"[^>]*>/g)?.find(tag => tag.includes(scene.fileName));
          const source = link?.match(/href="([^"]+)"/)?.[1];
          if (!source) return html;
          return { html, tags: [{
            tag: 'script', attrs: { type: 'module', async: true, crossorigin: true, src: source },
            injectTo: 'head-prepend',
          }] };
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
              { name: 'prepare-scene', test: /src\/world\/(?:prepare|sceneTransfer)\.ts$/, priority: 4 },
              { name: 'world-core', test: /src\/world\/(?:space|mesh|print|printShop|deskInk|photoWall|evidenceWall|cameraArt|visibility)\.ts$/, priority: 3 },
              // Share the cat's pose and anatomy across its coat, depth and reflection passes.
              { name: 'tabby', test: /src\/world\/cat[A-Za-z]+\.ts$/, priority: 3 },
              // Keep the different WebGL passes together, separate from the
              // control loop and the worker's CPU-side geometry builders.
              {
                name: 'optics',
                test: /src\/world\/(?:brdf|filmStock|finishes|indirect|lighting|linenShader|occlusion|paneOptics|panelLight|practicalShadows|printRig|railShader|reflectedLighting|shaders|sinkShader|skinFinish|softShadows|stormSky|streets|windowLight)\.ts$/,
                priority: 2,
              },
              // The browser only needs the second copy of the builder if workers fail.
              {
                name: 'scene-fallback',
                test: /src\/world\/build\.ts$/,
                includeDependenciesRecursively: true,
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
