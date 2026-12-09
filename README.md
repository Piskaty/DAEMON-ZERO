# `DAEMON://ZERO`

> **A neo-noir TypeScript, Bash, and `SIEVE` intrusion thriller rendered 100% inside a 60 FPS HTML5 Canvas Terminal User Interface.**

![DAEMON://ZERO Workspace](docs/screenshots/workspace.png)

---

## Overview

You sit behind the glass of **Kieran Vale** (`nullvec`) — an insomniac Senior Security Automation Engineer at Vanguard Sentinel by day, and a vigilante hacker dismantling **Helion Global's Project MERIDIAN** by night. Guided by an enigmatic mentor known only as **`ARCHITECT`** (`root@0x00`) on `#null_collective`, you chain authentic Bash pipelines across simulated Linux networks, audit and exploit real TypeScript microservices using an in-browser TypeScript compiler, and author live packet-evasion rules in **`SIEVE`** while Helion's Incident Response lead **Elena Park** hunts your session.

Everything in `DAEMON://ZERO` — every border, tab, code editor line, syntax highlight, Braille packet sparkline, modal, and transition — is painted directly onto a custom cell-grid Canvas framebuffer with WebGL2 GPU instancing, Canvas2D fallback, screen-space CRT post-processing, and zero-asset procedural Web Audio.

---

## Screenshots

| Boot Sequence | Operation Debrief & Live TS Verification |
| :---: | :---: |
| ![Boot Sequence](docs/screenshots/boot.png) | ![Operation Complete](docs/screenshots/mission-complete.png) |

| Live Packet Bus & `SIEVE` Telemetry (`PKT`) | Operator Manual & Keybindings (`?`) |
| :---: | :---: |
| ![Packets & SIEVE Telemetry](docs/screenshots/packets.png) | ![Operator Manual & Keybindings](docs/screenshots/help.png) |

---

## Core Features

### 100% Canvas-Rendered TUI Engine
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
`:theme <id>` · `:crt` · `:music [1|2|3]` · `:missions` · `:contracts` · `:sandbox` · `:hint` · `:layout` · `:wrap` · `:fmt` · `:vim on|off` · `:sound on|off` · `:backend webgl2|canvas2d` · `:export` · `:reset-mission`

---

## Architecture

```text
src/
├── tui/       # AsciiFramebuffer, GlyphAtlas, FrameDamageTracker, Palette, Ambient, Transitions, VisualFX, Portraits
├── render/    # WebGL2Renderer (instanced), Canvas2DRenderer, CellUploads, RendererManager, CRT post-pass
├── audio/     # Procedural Web Audio SFX + 3-style Lo-Fi Audio Deck synthesizer
├── sim/       # Virtual Filesystem, Network, Git simulator, Bash parser & 60+ cmd runtime, Defense & PacketBus
├── langs/     # Lazy-loaded TypeScript LanguageService, AST-guarded Sandbox, SIEVE lexer/parser/runtime
├── editor/    # Multi-buffer TUI CodeBuffer (undo/redo, selection, soft-wrap, Standard + Vim modes)
├── game/      # GameEngine state, localStorage persistence, 6 Acts (18 missions), 3 endings, 6 Contracts, Docs
└── ui/        # Canvas TUI Compositor, Layout solver, Explorer, Editor, Shell, Context Panes, Modals, InputRouter
```
