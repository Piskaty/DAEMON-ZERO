# Apartment 4B implementation plan

## Boundaries found in the checkout

- The compositor owns a single GameEngine, dirty tracker, glyph grid and hit registry. NightCanvas currently returns before the workstation is drawn. SceneUI art uses a 4 by 8 raster per cell. Use that path for the illustrated fallback and existing case interfaces. Draw the workspace separately into a full-resolution colour attachment, with inert hits, in WebGL2Renderer's context. Keep the CRT overlay on the focused view only.
- RendererManager replaces the canvas on backend changes and context loss. Tie GPU lifetime to the context. Reset framebuffer, viewport, depth, blending, texture units and VAO on every pass. Invalidate grid damage when switching targets. Never read pixels back to determine game state.
- Capture movement and local actions before InputRouter. Release held keys and lock on blur, close-up or focus. Keep the textarea, IME, clipboard, layouts and editor objects alive. Test a half-typed command, a selection and the first key after a return.
- GameEngine.tick is the single simulation owner. NightShift gates live operations, collects exhibits and samples bounded rules. Drive visual time separately during debrief. Track facts at verification and restore from the normalized v1 save. A view change cannot earn an objective or restart the clock.
- No new dependencies. Retain @fontsource/jetbrains-mono and lazy TypeScript, Vite, Vitest, esbuild, tsx and @types/node. Keep world modules free of package imports and preserve the compiler split and client size check.

## Stages and tests

1. Establish metre-space camera, collision, batched meshes, authored city, rainy glass, reflected room, lamp shadows, monitor texture and HUD pass. Walk from the kitchenette, approach the chair, interrupt the seated pose, inspect text and reverse. Check the last projection against the native grid at different aspect ratios.
2. Dress the other sightlines. Use physical targets for phone, evidence, lights, brewing, bed and transit. Exercise the wrong and right theory and platform change. Keep the first shift accessible without a ritual.
3. Persist an actual memory at 01:17. Reuse the sound-check and drawer choices. Stage the lease as a post-verification choice with separate arm, cancel, commit, blackout and recovery states. Test both recovery orders and reloading during loss.
4. Tie remaining acts and endings to the same facts, clock, monitor samples, light groups and spatial mix. Test replay and contracts without re-awarding anything. Check that the fallback still offers the choices.
5. Review motion and stills on the running preview. Record measured frame costs separately from estimates. Run both type checks, campaign and new unit tests, production build and diff checks. Document limitations and controls.
