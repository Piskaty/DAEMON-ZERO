# Apartment 4B

At 02:14 a train pulls into Metro East. The sign still says **SERVICE SUSPENDED**. Maya wants to know what you can see.

![From the entry, looking across the open floor toward the desk](screenshots/4b/doorway.jpg)

## Start a night

Run `bun run dev` and open the local address it prints. Choose **Start game** or **Continue** on the title screen. **Fullscreen** is available here and in **Settings** where the browser supports it. You can use the mouse, tap, or move between buttons with the arrow keys and press **Enter** to select. In settings, the left and right arrows change values.

A fresh game starts by the kitchenette. The apartment captures the mouse for free look. The desk and menus release it. After resuming with **Esc**, click or walk to recapture if prompted. If capture is blocked, drag to look or press **P** to retry. The brewer is on the wall behind your left shoulder. Start a pot, watch the train and come back when the orange switch goes dark. Pour with **E**, pick up the mug and take it to the glass.

**J** answers the phone. You can also go straight to work. A missed call leaves a record. In the first case, **F6** lets you read the log, connect two exhibits and test your interpretation. Repair the filter in the real editor and run it with **Ctrl+Enter**. When Maya says to look, use **F3** and give the sign a moment. **Enter** opens the debrief.

Add `?autostart=1` to open directly at the keyboard. An unfinished verified story scene can resume on reload. On Canvas2D, the room is illustrated. Use **O** for the objects menu and the labelled controls for calls and story decisions.

## Touch controls

On phones and tablets, use the left stick to walk and swipe with your other thumb to look around. Aim the dot at an object and tap its name to use it. **Desk** takes you to the computer. Tap **Stay seated** during the approach to stop in the chair, then **Lean in** to work or **Stand up** to leave. Open **Menu → Settings** to pause, adjust look sensitivity or graphics quality, and toggle instant seating. Tap **Resume game** to return.

At the desk, choose **Shell**, **Code**, **Files** or **Intel**. Tap a text area or **Type** to bring up the keyboard. **{ }** opens programming symbols, **ABC** brings back the editing keys, **Run** verifies the current file and **Hide** returns to the pane controls. Swipe across the map, case board or programs to reach the rest of the screen. **Room** takes you back to 4B.

Touch controls appear automatically on touchscreens. Add `?touch=1` to try them with a mouse, or `?touch=0` for the desktop layout on a hybrid device. The dial, key strip, menus and captions follow your terminal theme. Try `:theme phosphor-crt` for green phosphor.

## Keyboard controls

| In 4B | Action |
| --- | --- |
| WASD, Shift | Walk, move faster. Steps follow distance travelled. |
| Mouse, arrows, P | Look around, keyboard look, toggle or retry mouse capture |
| Alt+Enter | Toggle fullscreen |
| E or click | Use the object at the centre of view. At the window, wipe the glass. |
| F3 | Sit and focus, or stand up from work. The first approach takes about two seconds. |
| Space during the approach | Stay seated and look around. E or F3 resumes the approach. Space stands up. |
| J, U | Pick up the phone, open the handset |
| C | Sip coffee. E puts the mug back on the counter, sill or desk. |
| Q, L, R, B | Adjust blinds, change the desk light, tune the radio, lie down |
| Esc | Pause and open settings in the apartment or at the desk. A detail, direction, bed or dialog takes priority. |
| ?, F1, M | Room controls, settings, campaign |
| H, period, V | Hide the HUD, toggle the centre dot, mute sound |
| [ and ], − and + | Adjust look sensitivity and field of view |
| I, G, F9 | Instant seating, switch between full and economy graphics, show frame times and scene preparation time |
| F4, then W, then 1–5 | Locate a landmark without changing the network route. Follow the directions through the window. |
| F6, F7, F8 | Review evidence, open programs, commit a prepared live operation |

The terminal keeps its own key bindings. **F1** there reveals a hint. **:crt** includes Reduced Motion and backend selection. A live operation keeps running when you leave the keyboard. Opening settings pauses the operation and the apartment clock. Preparing, walking and making coffee before launch are safe. Sleep is blocked while a challenge is live.

On **F7**, start a bounded rule such as `watch trace >= 30 every 2s`. Use **Route** to select lamp, pager or second screen. **Test** previews the output. The lamp falls back to the pager without power. Only the original monitor samples consume the rule budget. A preview neither adds a sample nor changes the case.

## In-game gallery

These are frames from the game with the room HUD hidden. Compare the [previous opening](screenshots/4b/baseline.jpg) with the [new view](screenshots/4b/night.jpg) from the same spot. The CRT approach sheet and the speaker puzzle capture below come from the earlier playtest.

| Back in the apartment | Outside on the line |
| --- | --- |
| ![Lantern, Nightline poster and sleeping alcove](screenshots/4b/alcove.jpg) | ![Train at Metro East behind rain on the glass](screenshots/4b/station.jpg) |
| ![The working terminal from the chair](screenshots/4b/crt.jpg) | ![The lantern and board reflected after restoring homes first](screenshots/4b/reflection.jpg) |

| At the desk | At the counter |
| --- | --- |
| ![Keys, mouse and monitor in the pool of lamplight](screenshots/4b/keyboard.jpg) | ![Pouring from the brewer](screenshots/4b/pour.jpg) |

[Look down past the laundry sign to the wet crossing](screenshots/4b/street.jpg).

![Coffee in hand by the window](screenshots/4b/coffee.jpg)

[Inspect the last ten frames of the CRT approach](screenshots/4b/approach.jpg). Read left to right, then top to bottom. The last frame is the native workstation. These frames were downsampled during capture, so the sheet is useful for alignment and continuity. Use the live game to judge text sharpness.

### Light studies

The final two rows contain story spoilers.

| 02:14 with the lamp on | Lamp off |
| --- | --- |
| ![Rain and warm light on the keyboard](screenshots/4b/night.jpg) | ![City light and the monitors](screenshots/4b/lamp-off.jpg) |
| **Heavy smog** | **Battery power** |
| ![Haze obscuring the upper floors](screenshots/4b/smog.jpg) | ![Metro East dark, Mercy and the workstation on reserve](screenshots/4b/blackout.jpg) |
| **West House from the glass** | **Winter daylight** |
| ![Two lights in West House](screenshots/4b/west-house.jpg) | ![The first daylight across the floor](screenshots/4b/dawn.jpg) |

## What survives a shift

| Trigger | What changes and how to review it |
| --- | --- |
| 01–03 | Verified evidence and code change the station feed. The speaker, lobby photo and bedside recording give context to the next two cases. Rest after 03 or continue through the debrief. |
| 04–06 | The archive, city advertising and radio introduce the lease. The door choice affects resources or evidence. The end of 06 records the actual state of the room at 01:17. |
| 07–09 | Work continues through the gap. A saved program, station, blinds or mug can corroborate an event. The clock and recorder recover the account. A/S/D play notes, C pulls the simulated lead. Telling Maya changes the later drawer and cover. [See the traces](screenshots/4b/speaker.jpg). |
| 10–12 | The office loop, incoming call and drawer offer leads. The altered file opens separately. Sleep after 12 for the tape or stay up for the courier. |
| 13–15 | The route, rival and live monitors stay connected to the room. The roof switches to emergency amber. Verified containment unlocks the one-time lease decision. |
| Borrowed Light | Compare homes first, rail first or keeping the lease. Esc cancels an armed release. Enter commits. Step away to watch the wave. In the dark, K saves the witness and 1 or 2 revises the order. Enter starts recovery. The station or the homes must wait. The radio can recover the observation. |
| 16–17 | The choice persists into consensus and the second keyboard. Different accounts reach the player depending on recovery order. Verified civilian protection restores service. |
| 18 | Each existing ending has a last walk. Try O to switch off the CRT in PHASE_ZERO, look left at the advertising in GLASS_HOUSE, or use Q and watch the office above Helion in SUDO_SU_0X00. Enter opens the original ending and replay options. |

The save retains facts in `daemon_zero_save_v1`. Changing views cannot grant verification. Reloading a pending result reconstructs its presentation from completion records. Replays use fresh operation checks while keeping apartment history. Contracts and sandbox do not earn campaign consequences. Moving between the room and desk keeps the live editor in memory. A page reload restores saved files and a safe pose. It does not preserve every transient selection, animation or undo step.

## Rendering and sound

See the [audit and staged plan](apartment-4b-plan.md). The compositor ticks one game engine. While walking, the real workstation draws with inert hit targets into a native-size colour texture in the same WebGL2 context. The curved glass samples its mip chain at distance. A camera move and final projection correction align the screen with the native grid. A second canvas texture carries live monitoring data and a separate one carries the journal pins.

The page mounts one visible game canvas and an invisible text input for the native keyboard. The room and workstation composite the controls in their final rendering passes, keeping them off the physical monitor. The workstation uploads only the bottom key strip during normal typing. Canvas2D keeps the grid in an offscreen buffer so closing a menu restores the cells beneath it.

A module worker builds the room, the city and the indexed meshes while WebGL2 compiles the shaders. When available, `KHR_parallel_shader_compile` lets the game check for completion without blocking a frame. The worker also generates five material maps and a 164 × 72 × 124 volume of sky visibility and ambient occlusion. Moving props stay out of this volume. Four buffers transfer to the renderer, about 13.2 MiB for this scene. The worker then exits. If workers are blocked, fail, or take more than eight seconds, a lazy import runs the same builder locally.

A filtered depth map follows the desk lamp. A second map projects the slats and furniture against light from the street. The screen, passing train, signs and practical lights contribute to the colour of the room. Wood, plaster, cloth, leather and metal use different surface relief and roughness. The main pane and varnished floor each get a mirrored camera. Each reflection uses 45,690 interior triangles from the full set of 92,702. Raindrops bend the scene through a GPU copy of the visible window region. Turning away skips the city and the glass reflection. A half-resolution pass computes contact shading and highlights before the final bloom and edge smoothing.

The renderer adjusts the scene scale after sustained slow frames and recovers more gradually. **G** sets a 70% economy cap or returns to full quality. The lower tier also simplifies the rain, reflections, shadows and skyline. The terminal stays at native resolution. Web Audio pans and filters room, street, appliance and train layers relative to the listener.

No new packages or downloaded assets were used. The existing font is `@fontsource/jetbrains-mono`. The existing compiler is `typescript`, loaded on demand. Existing tooling includes `vite`, `vitest`, `esbuild`, `tsx` and `@types/node`. The world imports project modules only. All fictional actions and anomalies stay local.

## Verification

### Automated

- `bun run typecheck` passed. `bun run typecheck:index` passed the ratchet with 496 diagnostics against a baseline of 522. The repository still has unchecked-index debt.
- `bun run test` passed 106 tests across ten suites, including the original campaign solver, 18 operations, three endings, six contracts, unchanged-starter rejection and anti-spoiler checks. Eight graphics tests cover continuity of curved surfaces, mesh packing and transfer, the live tube, light occlusion, material repeatability, worker failure, window clipping and adaptive resolution.
- `bun run build` passed the chunk size guard. The apartment and shared world chunks were 120.59 kB and 10.62 kB. The worker was 54.52 kB. The 46.28 kB fallback and existing 3,489.78 kB compiler load on demand. The gallery and review saves stay outside the build. `git diff --check` passed.

### Graphics playtest

Walked from the door to the glass, looked down to the street, poured and carried coffee, changed the desk light, and checked smog, the blackout, residential recovery and winter daylight. Tested both graphics settings and the illustrated fallback. Started a command, stood up, switched quality and returned to finish it. In the production preview, walked to the glass, sat down, checked the live editor through the tube and ran `pwd` at the keyboard. It returned `/home/kvale`.

### Earlier campaign playtest

Played 01–03 through the desk, shell, editor and evidence board. Tried an incorrect theory and compiler error before correcting them. Checked the station change, call, photo, bed, brewing, carrying, setting down, sipping, blinds, radio, F7 preview, pause and map directions. Tested both normal and direct startup, a partial command across a round trip, selected text, instant seating, Reduced Motion, mute, a narrow window and the illustrated fallback. Inspected approach frames, seated look, reverse movement and the speaker lead.

Later scenes used exports from verified solver runs. Tested the sound experiment, cancellation, both release orders, an interrupted wave restored from a save, the witness, recovery and all three mornings. This is separate from manually solving every later mission. To reproduce, run `DZ_REVIEW_4B=1 bun run test src/__tests__/campaign.e2e.test.ts` before starting Vite. In development only, append `?review4b=` and one of `opening`, `illustrated`, `smog`, `missing`, `delivery`, `lease`, `transfer`, `restored`, `phase-zero`, `glass-house` or `architect`. Review sessions disable normal save storage. These files contain spoilers.

### Performance observations

Apple M3, local in-app browser, WebGL2. **F9** shows mean frame interval, 95th percentile and maximum over each group of 60 frames. These are short foreground samples. The table uses drawing buffer dimensions. The 1440p runs used a 1280 × 720 CSS viewport at double pixel density.

| Output and scene scale | Scene | Mean | 95th percentile | Peak |
| --- | --- | --- | --- | --- |
| 1920 × 1080 at 100% | Production, moving along the window | 16.7 ms | 18.0 ms | 19 ms |
| 1920 × 1080 at 100% | Production, seated at the CRT | 16.7 ms | 18.0 ms | 18 ms |
| 2560 × 1440 at 100% | Production, opening | 16.7 ms | 18.0 ms | 19 ms |
| 2560 × 1440 at 100% | Production, walking towards the window | 16.6 ms | 18.5 ms | 19 ms |
| 2560 × 1440 at 100% | Production, turning back into the room | 16.6 ms | 18.6 ms | 19 ms |
| 2560 × 1440 at 89% | Development, automatic adjustment | 16.7 ms | 18.1 ms | 19 ms |
| 2560 × 1440 at 100% | Development, blackout | 16.9 ms | 18.5 ms | 32 ms |
| 2560 × 1440 at 100% | Development, heavy smog | 17.8 ms | 18.6 ms | 51 ms |
| 2560 × 1440 at 100% | Development, daylight | 17.5 ms | 18.3 ms | 34 ms |
| 2560 × 1440 at 70% | Development, seated in economy mode | 16.7 ms | 17.5 ms | 19 ms |

Worker startup, scene generation and transfer took 201 ms in the final production preview. This excludes GPU uploads and time to the first playable frame. The original opening also reached 60 fps on this machine. There were occasional dropped frames, including a 67 ms interval near startup in the production preview before the final curve changes. These samples cover one machine and do not establish a sustained frame rate.

### Limits

The room has a stylised finish. The main pane gets the detailed reflection. Other glass, distant occupants, sign bounce and indirect shadows use approximations. The skyline repeats some façade families. Several smaller actions use a caption, illustrated detail or sound in place of a fully animated hand. The radio and conversations use text with procedural sound. The guide provides directions, so a nearby plant or mullion can still require a step sideways.

No separate low-end GPU, extended audio listening session, forced hardware context loss, full browser-by-browser compatibility pass or independent ten-minute player study was performed. The illustrated path preserves the campaign and decisions without free 3D movement.
