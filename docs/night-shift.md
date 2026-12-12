# Night shift

## Build plan

1. Keep the TypeScript, Bash, SIEVE and mission verification paths. Extend the existing save with a validated campaign journal, program shelf and rival memory. Keep the sandbox and bounties independent.
2. Use real observations for investigation objectives. In Act I, connect two pieces of evidence and confirm a theory. A passing program supplies one piece of the investigation. Wrong theories should lead to another experiment.
3. Give the player a room to return to, a persistent map to explore, route decisions, an evidence board, and programs they can bring back to the editor. Run only bounded monitor rules in the background. Never auto-run code from saves.
4. Stage Maya’s call, a physical interruption, the missing-hours experiment and the later echoes. Use past play to shape Elena’s reactions. Keep time for reading before the player starts a live operation.
5. Exercise the original solver, new progression gates, save migration, failure paths and UI. Check type safety, the production build and actual keyboard and pointer play.

## Boundaries

The apartment, signals, history, photographs, host graph and calls belong to the fiction. Nothing inspects the player’s computer or uses a real network. Returning to the workstation should preserve unsaved edits. The program shelf is separate from fresh mission templates. Audio and motion respect player settings.

## Rendering and controls

[Apartment 4B](apartment-4b.md) now renders the WebGL2 room, speaker experiment and playable aftermath. The existing grid renderer also supplies the live monitor texture.

`NightCanvas` draws the illustrated fallback, calls, debriefs, map, board and shelf into the workstation framebuffer. `SceneUI` uses terminal cells for layout, keyboard focus, mouse targets, selection and scrolling. A detached raster holds the pixel art at four by eight pixels per cell. The WebGL2 shader samples that raster for cells marked `SCENE_BG`. The Canvas2D fallback draws the same raster under the glyphs. The only text field in the page is an invisible input bridge for keyboards, input methods and paste.

At 96 columns by 36 rows or larger, scenes draw directly into the game grid. Smaller viewports pan across that layout using the footer arrows, Page Up and Page Down, or Shift and the scroll wheel. Keyboard focus follows the selected control. The desktop keyboard remains the primary way to play.

## Hand playtest

- Start without `?autostart=1`. Answer Maya and inspect the alert log from Evidence. Make a bad inference, then correct it. Confirm the filter still needs repair. Reverse the order on a replay. Both paths should return to the apartment for the outcome.
- Move between the editor and room with unsaved edits. Bring a prior solution into the next operation as a separate copy. Start a meter on the program shelf and compare its readings before and after a reload.
- Try direct and shared routes after two similar runs. Compare trace, cover and RAM. In Operation 15, enter preparation, load the filter and verify the sync. Confirm the clock waits for F8. Watch the fifth pulse and the changed signature.
- Try both sides of the door choice in separate saves. In Operation 09, play the signal puzzle with sound muted and follow the waveforms. Look for the changed line capacity, the drawer and the second keyboard in later acts.

The solver covers all campaign missions, three endings and six contracts. The night shift tests cover progress gates, the two call outcomes, older saves and resource limits. Replaying a mission resets its live evidence checks and connection state. The journal keeps the player's notes, choices, archived programs and discovered sites.
