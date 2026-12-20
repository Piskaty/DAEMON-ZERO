# Lumen-Noir Overdrive

**The production gate exits 1.** The M3 sustained 60.0 FPS while turning but exceeded the F9 GPU limits. The figures below retain every measured frame, including slow samples.

## Native comparison

Microsoft Edge, WebGL2 on Apple M3 through ANGLE Metal. Both bundles used 1964×1670, DPR 1, 100% scale, FXAA, 36 warm-up frames and 240 recorded frames per view. The harness drove the game compositor, set the same camera, clock and rail phase in the disposable page and read the asynchronous F9 data. All times are milliseconds. GPU figures in this table are medians.

| View | GPU 3D | GPU POST | CPU p95 | Frame p95 | Peak draws | FPS | Fresh timers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Desk | 9.946 → 11.288 | 11.288 → 12.467 | 1.9 → 0.7 | 16.7 → 16.7 | 22 → 22 | 60.0 → 60.0 | 240 → 240 |
| Window | 8.488 → 10.936 | 9.424 → 12.14 | 1.6 → 0.8 | 16.7 → 16.7 | 22 → 22 | 60.0 → 60.0 | 240 → 240 |
| Turning | 11.373 → 11.906 | 12.312 → 12.885 | 1.6 → 0.5 | 16.8 → 16.7 | 26 → 26 | 60.0 → 60.0 | 240 → 240 |
| Room | 10.838 → 11.137 | 12.19 → 12.16 | 0.5 → 0.8 | 16.7 → 16.7 | 22 → 21 | 60.0 → 60.0 | 240 → 240 |
| Kitchen | 9.992 → 10.962 | 12.04 → 12.687 | 0.4 → 1 | 16.7 → 16.7 | 17 → 18 | 60.0 → 60.0 | 240 → 240 |

Worker build took 398 → 380 ms. The longest interval in the final run was 16.8 ms. No WebGL, shader, page or console errors occurred. The browser logged two audio autoplay warnings before the first user gesture. Earlier runs varied in both CPU p95 and worker time, so one passing number does not demonstrate a sustained bound.

The starting point is the saved local 4B bundle measured in this session. Its turning result already reached 60.0 FPS with 240 samples, unlike the [earlier 4B run](lumen-noir-4b.md) that dropped four frames. That prevents attributing the cadence change from the earlier report to this patch.

| Final view | 3D p95 | POST p95 | Checks that failed |
| --- | ---: | ---: | --- |
| Desk | 12.028 | 13.344 | worldMs median, postMs median |
| Window | 12.261 | 13.265 | worldMs median, postMs median |
| Turning | 13.643 | 15.073 | worldMs median, postMs median |
| Room | 13.835 | 15.541 | worldMs median, postMs median |
| Kitchen | 28.739 | 32.264 | worldMs median, postMs median |

## Measurements during implementation

An earlier run of the build with the planar margin recorded one 33.3 ms interval at the window, giving 59.8 FPS for that view. It also measured a 493 ms worker build. The CPU samples from that view include one 33.5 ms interval. The timer ring reports results with a delay, so these rows alone cannot establish the cause. The performance contract calls for consistency across runs.

The builds below are successive changes to the same checkout. The ranges cover the five per-view medians. Time stamps refer to local evidence folders in `coverage/lumen-4b/` with UTC times. The performance work came first. Its GPU budget was still open when visual integration began, and every feature group was measured separately.

| Build | UTC | 3D median range | POST median range | CPU p95 peak | Worker | Draw peak | Fresh timers |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Saved 4B | 19:53:45 | 8.488–11.373 | 9.424–12.312 | 1.9 | 398 | 26 | 1200/1200 |
| Five performance changes | 19:56:45 | 8.282–11.831 | 9.309–12.816 | 2 | 432 | 25 | 1200/1200 |
| Rain worker and weather atlas | 20:05:10 | 6.865–11.399 | 7.855–12.749 | 1.8 | 465 | 26 | 1200/1200 |
| Camera uniforms | 20:07:49 | 7.022–12.481 | 8.328–14.17 | 1.1 | 489 | 25 | 1200/1200 |
| Room probe | 20:10:04 | 7.087–11.233 | 8.064–12.225 | 1.5 | 475 | 26 | 1200/1200 |
| Contact shadows | 20:11:24 | 6.907–11.178 | 7.902–12.323 | 2 | 395 | 25 | 1200/1200 |
| Glass and train | 20:12:55 | 7.472–11.318 | 8.543–12.435 | 1.6 | 546 | 26 | 1200/1200 |
| Materials and CRT | 20:14:18 | 7.287–11.452 | 8.302–12.598 | 1.9 | 421 | 26 | 1200/1200 |
| Film stock and halation | 20:15:40 | 7.105–11.497 | 8.117–12.57 | 1.9 | 442 | 25 | 1200/1200 |
| Contact ray tuning | 20:18:27 | 7.012–11.621 | 8.104–12.555 | 1.8 | 423 | 25 | 1200/1200 |
| Shelf fill and GGX | 20:26:16 | 7.306–11.855 | 8.242–13.449 | 1.5 | 388 | 25 | 1200/1200 |
| Rain cut handling | 20:28:13 | 8.897–13.549 | 10.055–13.94 | 1.3 | 405 | 25 | 1200/1200 |
| Carriage projection | 20:31:37 | 7.307–11.421 | 8.706–13.539 | 1.1 | 411 | 25 | 1200/1200 |
| Planar camera margin | 20:37:36 | 10.214–11.51 | 11.921–12.864 | 0.6 | 493 | 25 | 1200/1200 |
| Repeat | 20:39:59 | 10.936–11.906 | 12.14–12.885 | 1 | 380 | 26 | 1200/1200 |

## Repeat of the saved 4B build

A second control at 20:40:40 UTC ran the untouched 4B bundle immediately after Overdrive. The control changed materially from the initial reference, especially at the window. Its worker took 341 ms. All five views reached 60.0 FPS with 240 samples each. The native GPU budgets failed on both builds. Overdrive used less time at the window, in the room and in the kitchen than this later control. It used more at the desk and during rotation. The first table keeps the original comparison intact.

| View | Control 3D | Overdrive 3D | Control POST | Overdrive POST | Control CPU p95 | Overdrive CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desk | 10.596 | 11.288 | 11.906 | 12.467 | 1.9 | 0.7 |
| Window | 11.561 | 10.936 | 12.527 | 12.14 | 1.6 | 0.8 |
| Turning | 11.719 | 11.906 | 12.388 | 12.885 | 1.4 | 0.5 |
| Room | 11.191 | 11.137 | 12.497 | 12.16 | 1.4 | 0.8 |
| Kitchen | 11.202 | 10.962 | 12.845 | 12.687 | 1.4 | 1 |

## Interpreting GPU timings

The two F9 elapsed queries often sum to more than a frame interval. Cadence, query durations and synchronized totals are separate observations. The benchmark uses the original elapsed times with no correction or subtraction. This browser reported 64 counter bits for elapsed queries and zero for GPU timestamps.

Before adding the reflection margin, a separate diagnostic forced a one-pixel readback at the world and POST boundaries. It alternated full extraction with a temporary shader variant omitting only the short contact ray, in ABBA order, with 55 measurements per variant per view. These are elapsed wall times including synchronization. They cannot certify the GPU or a 0.25 ms incremental bound. The diagnostic variant is absent from the game.

| View | World with contact rays | POST with rays | POST without rays | POST difference |
| --- | ---: | ---: | ---: | ---: |
| Desk | 11.50 | 4.40 | 4.20 | 0.2 |
| Window | 7.20 | 2.70 | 2.70 | 0.0 |
| Turning | 11.40 | 3.30 | 3.20 | 0.1 |
| Room | 10.80 | 2.80 | 2.70 | 0.1 |
| Kitchen | 11.20 | 3.00 | 3.00 | 0.0 |

## Reflection motion test

At 1964×1670, the camera turned by 0.035 radians per frame at two locations. For every staggered frame, the comparison redrew both planes at the same camera pose and time, with the moving FXAA sample grid. A pixel differed if any RGB channel changed by more than three 8-bit levels. Direct pixel readback kept JPEG artifacts out of this comparison.

| Held camera | Samples | Worst count before margin | Worst count with margin | Final share of screen |
| --- | ---: | ---: | ---: | ---: |
| Floor | 32 | 30,274 | 600 | 0.0183% |
| Desk | 30 | 2,604 | 653 | 0.0199% |

The reflection targets now extend 1/16 of a frame past each edge at the same texel density. At native size this takes each target from 491×417 to 553×470. This removed the broad edge discrepancy during rotation. A small number of sharper differences remain, with peak single-channel differences of 18 levels on the floor and 32 on the desk. The test only covers these camera paths.

## Rendering changes

- `renderer.ts` and `reflections.ts` blit only the projected glass rectangle into a half-size background. Each planar camera renders into mip zero. Three five-tap draws build the rest of the two pyramids. Fast pure rotations alternate the planes and reproject the held plane for one frame. Translation and cuts bypass reuse.
- `brdf.ts`, `lighting.ts` and `frameUniforms.ts` share angular widths, the brushed tangent and Smith view term. A four-byte GPU transfer from the last terminal mip updates the CRT lighting uniform when the terminal changes. The room still uses its depth prepass and invariant vertices.
- `occlusion.ts` marches four steps from 11 to 62 mm toward the key, rejects planar self-hits and unrelated depth layers, and stores joint visibility in highlight alpha. A depth derivative selects the bilateral gather. `shaders.ts` restricts expensive lens work to close views and uses a nine-tap bloom combine.
- `probe.ts` captures six 128² faces into a second cubemap and publishes all faces together after three low-pass mip reductions. Lights, blinds, dawn and lightning invalidate the capture. The probe adds zero capture draws once settled. Glossy pixels still pay for a cube lookup. Direct CRT spill and flashes update even between captures. The prefilter uses hardware box filtering, an approximation to a rough specular lobe.
- `rainQueue.ts` sends one fixed-step simulation at a time to a worker and falls back locally. `rain.ts` splits wavelengths at steep droplet edges. `windowLight.ts` projects caustics and uses a virtual source behind the glass for the moving bands on the bed, posters and ceiling. `finishes.ts`, `lighting.ts`, `catShader.ts` and `filmStock.ts` handle grout depth, grain-aligned reflection, the eye and ear response, and highlight colour.

## Reproduction and visual checks

```sh
npm run typecheck
npm test
npm run build
FRAMES=240 node scripts/profile-4b.mjs
```

The last run passed typecheck, 234 tests, the production build and `git diff --check`. The F9 script requires local Edge or a Chromium executable supplied through `BROWSER_PATH`. It also accepts `APARTMENT_DIST` for a saved build. It checks GPU and CPU p95 in addition to medians, a minimum 95% sample rate and no frame interval of 25 ms or longer.

Local evidence in `coverage/overdrive/` includes the split-view gallery, both raw profiles, screenshots from both reference sweeps and matched close-ups. The gallery holds camera and scene settings fixed. Animated drops, grain, terminal content and the F9 overlay can vary. The storm pair uses seed 308 at 14.084 seconds and the train pair uses the approach at 3.65 seconds. The kitchen review led to restoring local fill under the shelf where the central probe cannot see. The train review led to spreading the beam vertically onto the bed.

A separate run of the unmodified production page exercised the blinds, Eco transition, 1553×911 resize, keyboard turning, desk handoff and return to the native viewport. No GL errors were recorded. No obvious detached reflections, z-fighting or broad AO halos were visible in the reviewed frames. Finite captures cannot rule out every temporal glint or seam.
