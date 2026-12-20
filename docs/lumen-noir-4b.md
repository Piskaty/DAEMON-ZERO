# Lumen-Noir 4B

This report records the original 4B build. See [Lumen-Noir Overdrive](lumen-noir-overdrive.md) for the subsequent renderer changes and stricter production gate.

## Native resolution budget

The reference run uses the production build at 1964×1670, DPR 1 and FXAA. A loopback-only browser harness fixes pose, seed, simulation time and scale in memory, drives the normal compositor and reads F9 through getProfile(). Neither the title screen nor the terminal handoff is a room benchmark.

| Work | Target | Implementation in src/world |
| --- | ---: | --- |
| Visibility and shading | 8.5 ms | renderer.ts submits one contiguous exterior prepass and one exterior colour range plus sky. The room keeps sealed and two-sided ranges and identical invariant vertices with EQUAL. lighting.ts uses the existing material fetches and the CRT mip chain. |
| Horizon AO, included in POST | 0.8 ms | occlusion.ts uses two rotated slices, three symmetric steps, depth falloff and a bent hemisphere. shaders.ts writes visibility loss into highlight alpha and resolves against full depth. |
| Remaining POST | 6.7 ms | renderer.ts shares inverse depth between extraction and scatter. filmStock.ts handles grading outside the fragment hot path. |
| CPU and draw calls | 1 ms, 28 | frameUniforms.ts packs per-frame data once. Reflection, shadow and telemetry caches update independently. |
| Worker | 450 ms | build.ts packs and welds indexed geometry. The lighting asset supplies static bounces, contact maps and sky visibility. A missing or malformed asset triggers local generation. |

## Baseline

Apple M3, WebGL2 through ANGLE Metal in Edge. Each row covers 100 F9 samples after 36 warm-up frames. GPU and CPU values are medians, draw counts are maxima. The worker label measured 506 ms.

| View | 3D ms | POST ms | CPU ms | Draws | Frame p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desk | 9.97 | 11.21 | 0.4 | 25 | 16.7 |
| Window | 10.31 | 11.15 | 0.4 | 24 | 16.8 |
| Turning | 10.71 | 10.26 | 0.3 | 30 | 16.8 |
| Room | 11.03 | 11.64 | 0.3 | 25 | 16.8 |
| Kitchen | 9.77 | 11.07 | 0.3 | 14 | 16.7 |

The unmodified F9 timer queries sum to more than the observed frame interval on this backend. Keep the two counters, requestAnimationFrame cadence and synchronized throughput separate. A 60 Hz presentation rate alone cannot demonstrate that the individual passes meet their budgets.

## What changed in the frame

1. **Opaque shading.** `brdf.ts`, `lighting.ts` and `finishes.ts` reuse the surface sample for anisotropic GGX, roughness filtering, energy compensation, clearcoat and cloth. The lantern, kitchen tubes and live CRT use representative points on the emitters. The glass, carafe, foliage, lantern and cat use analytic transmission and rim terms. The bowed screen and its phosphors use different coordinates at an 8 mm optical separation.
2. **Indirect light.** `occlusion.ts` estimates horizons from inverse depth. The bent direction is projected onto the sky axis during integration. The bilateral resolve gathers additional depths only around interrupted surfaces. Lagarde visibility and Jimenez multibounce use the baked and local receiver terms in the room. The screen-space correction uses scene colour as a reflectance estimate in POST. This avoids a new full-resolution material target or AO sample in the room shader.
3. **Mirrors.** `reflections.ts` packs ray distance into the camera alpha channel. Two RGBA8 attachments share three filter draws when both planes need a refresh. The fourth level is the sharp quarter-resolution image. Roughness, distance and grazing angle select the footprint. A clear outside the scissor prevents old pixels bleeding into broad lobes.
4. **Weather.** `frameUniforms.ts` supplies both the renderer and `sound.ts` with the same seeded clock. `stormSky.ts` integrates three optical layers. `windowLight.ts` projects the live slats. `rain.ts` and `runoff.ts` combine animated runoff with baked beads and refract the copied scene. Shafts and steam share a quarter-resolution integration pass to save bandwidth. Reduced motion suppresses the restrikes.
5. **Props and camera.** `desk.ts` and `galley.ts` add fittings, cables, indicators, a perforated tray, glass and coffee inside the existing batches. `shaders.ts` adds optical effects, dual-filter bloom, halation, FXAA edge search, shadow-weighted grain and triangular dither. `filmStock.ts` evaluates the AgX inset, contrast and outset once per LUT entry.
6. **Submission and preparation.** `visibility.ts` culls bounded static sectors, leaving moving and crossing quads intact. `renderer.ts` retains the five scene permutations, shared invariant vertex shader, EQUAL and CW reflection culling. `build.worker.ts` overlaps material generation with mesh assembly. `irradiance.ts` stores separate channel deltas between XY slices. The new lighting file is 609,133 bytes, down from 1,123,748 bytes for the first full-volume bake. All 3,282,040 decoded bytes matched. The initial 172,751-byte file omitted that volume.

## Verification

Each phase ran type checking, Vitest, the production build and a native browser pass. The final suite passed 222 tests in 18 files. The strict-index baseline check also passed with 483 diagnostics against an allowance of 522. One earlier full-suite run hit the scene test timeout under load. Limiting test workers resolved that run. The final run used the default worker count.

The browser checks used headless Edge with hardware WebGL2 on one Apple M3. The starting reference came from the workspace before this pass, including its existing uncommitted changes. The five cameras use the same positions, field of view, train clock, seed and FXAA settings. The harness forces 100% scale after the game update and leaves the shipped adaptive scaler and timer queries unchanged.

| Phase | Frames per view | Lowest fps | Worst frame p95 ms | Peak draws |
| --- | ---: | ---: | ---: | ---: |
| Initial AO and batching | 75 | 60 | 16.8 | 25 |
| Materials and lights | 75 | 57.7 | 16.8 | 25 |
| Planar filtering | 80 | 60 | 16.8 | 28 |
| Storm and rain | 70 | 60 | 16.8 | 28 |
| Props | 72 | 60 | 16.8 | 28 |
| Optics | 70 | 60 | 16.8 | 28 |
| Culling and shader reuse | 100 | 60 | 16.8 | 26 |
| Final lighting asset | 100 | 60 | 16.8 | 26 |
| Extended sweep | 240 | 59 | 16.8 | 27 |

These are individual runs. The local review folder retains additional runs, including slow ones. Discarding the mirror depth attachments was removed after two runs reported a 17 ms median during turns. The final 100-frame run measured 9.91 ms there. Workload variability prevents attributing the full change to the discard.

The separate AO test alternated enabled and disabled integration in an ABBA pattern for 50 samples per setting and view. A one-pixel readback forced completion at the world and POST boundaries. Median POST increased by 0.0–0.5 ms. This includes synchronization and the same depth and highlight setup in both cases. It estimates incremental cost and cannot certify a standalone GPU time.

Live checks covered the two Q positions, Eco switching and recovery, a 1553×911 resize, turning and F3 transitions into and out of the terminal. The hero captures include the same fork, flash through lowered blinds, seated CRT, gateway, cat, floor, brewing and pouring. No WebGL, shader, page or console errors surfaced. There were two browser audio autoplay warnings before the first gesture. For seed 308 the running Web Audio context scheduled the first thunder layer 2.83475 s after the strike, matching distance divided by 343. This verifies scheduling only. Fallback runs exercised raw depth, blocked workers and an invalid bake. Visual inspection is limited to the captured views and cannot establish zero motion artifacts or performance on another GPU.

## Final budget decision

**The performance gate remains open.** Each cell with an arrow compares the starting build to the new build over a second, longer sequence of 240 frames per view. This covers a complete turn and return. GPU counters are F9 medians. CPU and frame p95 use the updated build. Times are milliseconds.

| View | GPU 3D | POST | CPU p95 | Peak draws | fps | Frame p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desk | 9.57 → 18.35 | 10.85 → 12.93 | 0.7 | 25 → 22 | 60 → 60 | 16.8 |
| Window | 10.00 → 8.84 | 11.15 → 9.73 | 0.5 | 25 → 22 | 60 → 60 | 16.8 |
| Turning | 22.36 → 23.31 | 13.35 → 13.34 | 0.7 | 30 → 27 | 59.3 → 59.0 | 16.8 |
| Room | 20.92 → 21.14 | 12.93 → 13.61 | 0.8 | 25 → 22 | 60 → 60 | 16.7 |
| Kitchen | 13.81 → 10.52 | 17.14 → 13.37 | 0.6 | 14 → 17 | 60 → 60 | 16.8 |

During the turn, four of 240 frame intervals reached 33.3 ms. The timer ring returned 182 fresh measurements for the updated build and 188 for the baseline during that sweep. Both fall below the benchmark's 90% coverage threshold. Other views returned all 240 measurements. The frame intervals include every requestAnimationFrame callback, including those without a fresh GPU result. Worker preparation measured 419 → 423 ms.

The shorter final run returned all 500 measurements. F9 median 3D ranged from 8.32 to 19.53 ms and POST from 9.68 to 14.39 ms. CPU medians were 0.2–0.4 ms, with a kitchen p95 of 1.2 ms. Worker time was 341 ms. Earlier runs before the lossless packaging change varied widely under load, including 49.6 fps at the desk and preparation over one second. A forced corrupt-file run on the final build successfully regenerated the scene and took 1,039 ms.

Separate 60-sample runs forced readback at each boundary. Median elapsed time from draw entry to completed POST changed from 13.6 to 13.2 ms at the desk, 16.0 to 11.3 at the window, 11.1 to 12.2 while turning, 16.6 to 17.1 in the room and 14.1 to 15.2 in the kitchen. The room remains the most expensive synchronized view. These measurements include CPU and readback stalls. They cannot replace the F9 numbers for sign-off.

## Reproduction

Run the following from the project root with Edge and a local installation of Playwright Core. Set `PLAYWRIGHT_CORE` to an absolute path to its `index.mjs` if it is installed outside the project. Set `BROWSER_PATH` for another Chromium executable or `APARTMENT_DIST` to compare a saved production build.

```sh
npm run typecheck
npm test
npm run build
FRAMES=240 node scripts/profile-4b.mjs
```

The script starts a loopback-only Vite preview and a disposable context. It enables F9, warms up for 36 frames per view and writes screenshots, counters, raw rows, warnings and unmet checks under `coverage/lumen-4b/<timestamp>/`. The default count is now 240 frames. It exits with status 1 on missed thresholds, missing timing support, insufficient coverage or browser errors. Both GPU phases and CPU are checked at the median and p95. Draws use the peak. Normal gameplay and the public debug API are unchanged by this harness.

The local `coverage/lumen-4b/review/` directory contains the final `production-100.json` and `production-240.json`, the matched `baseline-240.json`, earlier phase captures and slower runs. The `verified-*` hero frames predate only the lossless asset encoding step. `production-*` frames show the final extended sweep. These generated files are ignored by Git.
