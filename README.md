# `DAEMON://ZERO`

> **A neo-noir programming thriller set in a rain-soaked apartment above a laundromat.**

![Apartment 4B above Metro East, just after two in the morning](docs/screenshots/4b/after-hours.jpg)

[Apartment 4B controls, in-game gallery and playtest results](docs/apartment-4b.md)

---

## Overview

You sit behind the glass of **Kieran Vale** (`nullvec`) — an insomniac Senior Security Automation Engineer at Vanguard Sentinel by day, and a vigilante hacker dismantling **Helion Global's Project MERIDIAN** by night. Guided by an enigmatic mentor known only as **`ARCHITECT`** (`root@0x00`) on `#null_collective`, you chain authentic Bash pipelines across simulated Linux networks, audit and exploit real TypeScript microservices using an in-browser TypeScript compiler, and author live packet-evasion rules in **`SIEVE`** while Helion's Incident Response lead **Elena Park** hunts your session.

The WebGL2 apartment and the workstation share a canvas and one game session. The monitor in the room shows the running terminal. Walk up, sit down and lean in to edit at native resolution. On Canvas2D the illustrated room offers the same campaign and a menu of apartment interactions. All calls, files, hosts and story anomalies live inside the game.

## Your first night

Choose **Start game** or **Continue** to enter 4B. Choose **Fullscreen** on either menu or press **Alt+Enter**. **Right-click** or press **F10** to go back or open settings. Both work in fullscreen, even when the browser reserves Escape.

Walk with **WASD** and move the mouse to look around. The apartment captures the mouse on desktop and releases it at the terminal. If your browser blocks capture, drag to look or use the arrow keys. Press **E** to use an object, **J** to answer Maya or **F3** to go straight to the computer. Watch the train and the platform sign. **?** shows room controls. **F9** displays frame times and **G** cycles through **Eco**, **High** and **Auto** graphics while keeping terminal text sharp.

Press **F** in the WebGL2 apartment to raise the instant camera, **+** or **−** to change lenses and **E** to take a photograph. Give the print a few seconds to develop. Press **F** to put it away. The six latest shots hang on the board above the radio. **T** opens the prints, the arrow keys turn through them and **Y** saves the selected print as a JPEG.

Use **1** or **2** to answer a call. Press **R** to tune the radio. In the terminal, select a **▶** message in COMMS to listen again, or select **Internal monologue** in INTEL to hear Kieran's thoughts. **V** in the apartment and **Sound** in settings mute speech and effects together. All dialogue remains readable with sound off.

The browser plays pre-rendered English clips. See [voice production](voice-production/README.md) for the cast, auditions, source WAVs and regeneration workflow.

Try **Z** to dim the room and **X** to brighten it. **L** switches the desk lamp independently. **Q** cycles the window blinds through open, half and closed. You can also drag the dimmer and adjust the blinds in **Settings**. For smoother edges, try **Anti-aliasing → High**. The default is **FXAA**.

Open the case board with **F6** and inspect the alert log. Select two exhibits, test a theory and repair the filter in the editor. Both the evidence and the code matter. Step away with **F3** without losing a draft. After verification, watch the street before opening the debrief.

The map remembers visited sites. Pick a route before a timed operation. A relay trades RAM for a slower clock. A shared line trades RAM for trace cover when Maya is available. Elena reacts to recent runs, including repeated routes and high trace. Press **F8** when ready to start live traffic. In Operation 15 the first pulse also waits for a loaded filter and a verified sync. Leaving the workstation for the apartment or map keeps the live clock running.

Completed scripts appear on the **F7** shelf. Open a copy or insert one into a writable buffer. For live telemetry, write a monitor such as `watch trace >= 30 every 2s`. Only bounded `.watch` rules resume automatically. The editor runs other programs on request. Older saves retain campaign progress and recover known sites and debriefs. Source discarded by older versions cannot be recovered.


---

## Screenshots

![DAEMON://ZERO Workspace](docs/screenshots/workspace.png)

| Boot Sequence | Operation Debrief & Live TS Verification |
| :---: | :---: |
| ![Boot Sequence](docs/screenshots/boot.png) | ![Operation Complete](docs/screenshots/mission-complete.png) |

| Live Packet Bus & `SIEVE` Telemetry (`PKT`) | Operator Manual & Keybindings (`?`) |
| :---: | :---: |
| ![Packets & SIEVE Telemetry](docs/screenshots/packets.png) | ![Operator Manual & Keybindings](docs/screenshots/help.png) |

---

## Core Features

### Canvas workstation
- **Structure-of-Arrays Framebuffer (`src/tui/framebuffer.ts`)**: Typed-array character, foreground (16 semantic slots), background (10 semantic slots), attribute, and content-mask buffers with Braille (`U+2800–U+28FF`) sparklines, fractional block progress bars, and custom hex swatches.
- **Procedural + Font Glyph Atlas (`src/tui/atlas.ts`)**: Pre-baked Regular & Bold `JetBrains Mono` masks combined with mathematically exact pixel-snapped vector box drawing (`┌─┐│└┘`, `╭─╮│╰─╯`, `╔═╗║╚═╝`), accent bars, and block primitives.
- **Multi-Backend Renderer (`src/render/`)**:
  - **WebGL2 Instanced Grid** (primary): Renders the full terminal grid in a single `drawArraysInstanced` call using packed `u32` cells and coalesced dirty-span uploads via a 32-bit word-skipping `FrameDamageTracker`.
  - **Canvas2D Dirty-Span Renderer**: Automatic fallback (and live-switchable via `:backend canvas2d | webgl2`).
- **Screen-Space WebGL2 CRT Post-Pass (`src/render/crt.ts`)**: Toggleable and tunable scanlines, pitch, film grain, vignette, phosphor tint, and dynamic glitch surges during high-trace alerts and story beats (`:crt`).
- **10 Curated Terminal Themes (`src/tui/palette.ts`)**: `obsidian-noir` (default), `phosphor-crt`, `amber-vt220`, `tokyo-night`, `gruvbox-dark`, `catppuccin-mocha`, `nord`, `dracula`, `kanagawa`, and `solarized-dark`.

### Real TypeScript, Real Bash & Custom `SIEVE` DSL
- **In-Browser TypeScript Compiler (`src/langs/tsEngine.ts`, `tsSandbox.ts`)**:
  - Lazy-loaded official `typescript` `LanguageService` against a compact ES2022 lib + full `@daemon/api` ambient typings (`net`, `crypto`, `fs`, `packets`, `sieve`).
  - Live syntactic & semantic diagnostics in the editor gutter, `Ctrl+Space` autocomplete, and transpiled execution with an **AST-based loop-guard transformer** (`For`, `ForIn`, `ForOf`, `While`, `Do`) and shadowed globals.
- **Virtual Linux, Networking & Bash Shell (`src/sim/`)**:
  - Multi-host virtual filesystem, SSH jump stack, `scp`, simulated HTTP/REST services, per-host `git` histories (`status`, `log -p`, `diff`, `show`), and **60+ built-in commands** (`ls`, `grep`, `awk`, `sed`, `jq`, `cut`, `sort`, `uniq`, `base64`, `xxd`, `strings`, `sha256sum`, `curl`, `scan`/`nmap`, `ps`, `kill`, `crontab`, `shred`, `ts-check`, `ts-run`, `sieve`, etc.).
  - Supports real pipelines (`|`), redirection (`>`, `>>`), boolean chaining (`&&`, `||`, `;`), globs, environment variables, and `.sh` scripts with `for`/`if` blocks.
- **`SIEVE` Packet-Evasion Language (`src/langs/sieve*.ts`)**:
  - Declarative stream-filtering DSL with a dedicated lexer, recursive-descent parser, syntax highlighter, and live packet bus runtime:
  ```sieve
  define JITTER_MS = 90ms

  rule cloak_manifest on TCP:8443 {
    when payload.contains("MERIDIAN_MANIFEST") and entropy > 0.5
    do rewrite(header.ttl, 64)
    do jitter(JITTER_MS)
    do mirror("manifest_frames")
    do forward()
  }

  rule deflect_siren on UDP:9090 {
    when flags.has("SYN_AUDIT")
    do spoof_ack(0x4F2A)
    do drop()
  }
  ```

### Full Campaign, Post-Game & Procedural Audio
- **6 Acts · 18 Campaign Operations · 3 Playable Branching Endings** (`PHASE_ZERO`, `GLASS_HOUSE`, `SUDO_SU_0X00`), including active Blue Team trace sweeps, dynamic mid-mission countermeasure shifts, and 3-tier progressive hints (`F1` / `:hint`).
- **Contract Board (`#bounties`) & Sandbox Lab**: 6 replayable speedrun bounties plus an open Sandbox Lab for freeform TypeScript, Bash, and `SIEVE` experimentation.
- **Zero-Asset Procedural Web Audio (`src/audio/`)**: Synthesized mechanical keystrokes, compile chimes, error rattles, CRT flyback, and a built-in **3-style procedural Lo-Fi Audio Deck** (`:music`) with a live Braille spectrum visualizer.

---

## Quick Start

Requires [Bun](https://bun.sh/) (or Node.js 22+ with `npm`).

```bash
# Install dependencies
bun install

# Start local dev server (http://localhost:3000)
bun run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start Vite dev server on port `3000` |
| `bun run build` | Build optimized production bundle to `dist/` |
| `bun run preview` | Preview the production build locally |
| `bun run test` | Run all Vitest suites (TUI core, Bash, `SIEVE`, TS sandbox, anti-spoiler guard, full 18-mission + 3-endings + 6-contracts solver) |
| `bun run typecheck` | Run strict TypeScript typecheck (`tsc --noEmit`) |
| `bun run typecheck:index` | Ratchet check for `noUncheckedIndexedAccess` (fails only if the error count grows) |

---

## Controls & Ex Commands

| Shortcut | Action |
| --- | --- |
| `WASD` / mouse or arrows / `E` | Walk / look / use the object in the centre of view |
| `F3` / `Space` during approach | Switch between desk and room / stop at the seated position |
| `F4` / `W` on the map | Network map / find landmarks through the window |
| `P` / `Alt+Enter` | Toggle or retry mouse capture in 4B / toggle fullscreen |
| `F1` / `?` in 4B | Pause and open settings / room controls |
| `F6` / `F7` | Evidence board / program shelf |
| `F8` | Commit the selected route and go live |
| `Tab` / arrow keys, then `Enter` | Select and use a scene control |
| `M` | Open the campaign from a scene |
| `1` / `2` / `3` | Choose a reply, route or finding |
| `A` / `S` / `D` and `C` | Play notes and pull the cable during the sound check |
| Right-click / `F10` / `Ctrl+[` | Go back or open settings. `Esc` also works when the browser passes it through. |
| `Q` / `L` in 4B | Cycle the blinds / switch the desk lamp |
| `F` / `E` / `T` in 4B | Raise or lower the camera / take a photo / review prints |
| `O` in 3D 4B | Project the live platform onto the back wall. With a print open, project that picture. Press again to eject the print, then again to shut down. |
| `Z` / `X` in 4B | Dim / brighten the room in 10% steps |
| `Tab` / `Shift+Tab` | Cycle active pane (`Explorer` / `Editor` / `Shell` / `Context`) |
| `Ctrl+Enter` | Compile, run, and verify current TypeScript / `SIEVE` buffer |
| `Ctrl+Space` | TypeScript autocomplete popup |
| `Ctrl+K` | Open Command Palette & Theme Picker |
| `Ctrl+S` / `Ctrl+/` | Save file / toggle line comment |
| `Alt+Z` | Toggle editor soft-wrap |
| `F1` / `F2` / `F5` | Reveal progressive hint / cycle layout preset / reset template |
| `:` | Open inline Vim-style Ex command bar |
| `?` | Open Operator Manual & Keybindings |

**Useful `:` Ex Commands:**
`:room` · `:network` · `:case` · `:kit` · `:live` · `:theme <id>` · `:crt` · `:music [1|2|3]` · `:missions` · `:contracts` · `:sandbox` · `:hint` · `:layout` · `:wrap` · `:fmt` · `:vim on|off` · `:sound on|off` · `:backend webgl2|canvas2d` · `:export` · `:reset-mission`

---

## Architecture

```text
src/
├── tui/       # AsciiFramebuffer, GlyphAtlas, FrameDamageTracker, Palette, Ambient, Transitions, VisualFX, Portraits
├── render/    # WebGL2Renderer (instanced), Canvas2DRenderer, CellUploads, RendererManager, CRT post-pass
├── world/     # 4B camera, original meshes, lighting, glass, city, weather, positional audio and story
├── audio/     # Procedural Web Audio SFX + 3-style Lo-Fi Audio Deck synthesizer
├── sim/       # Virtual Filesystem, Network, Git simulator, Bash parser & 60+ cmd runtime, Defense & PacketBus
├── langs/     # Lazy-loaded TypeScript LanguageService, AST-guarded Sandbox, SIEVE lexer/parser/runtime
├── editor/    # Multi-buffer TUI CodeBuffer (undo/redo, selection, soft-wrap, Standard + Vim modes)
├── game/      # GameEngine state, localStorage persistence, 6 Acts (18 missions), 3 endings, 6 Contracts, Docs
└── ui/        # Apartment, case board, network map, program shelf, Canvas compositor and input
```
