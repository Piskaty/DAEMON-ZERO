import type { NightCanvas } from './nightCanvas';
import { shortcuts } from '../game/night';
import { CAMPAIGN_MISSIONS } from '../game/campaign';
import { CONTRACT_MISSIONS, SANDBOX_MISSION } from '../game/contracts';
import type { ActivePane, GameEngine } from '../game/store';
import type { RenderMode } from '../render/types';
import { terminalSounds } from '../audio/terminalSounds';
import { LOFI_STYLES } from '../audio/lofiComposer';
import { lofiMusic } from '../audio/lofiEngine';
import { closeModalClean, getPaletteItems } from './modals';

const PANE_ORDER: readonly ActivePane[] = ['explorer', 'editor', 'shell', 'context'];

// Keep a character before the caret. Several software keyboards suppress
// Backspace completely when the focused native control is empty.
const IME_ANCHOR = '\u200b';

export function editingKey(type: string) {
  switch (type) {
    case 'deleteContentBackward': return 'Backspace';
    case 'deleteContentForward': return 'Delete';
    case 'insertParagraph':
    case 'insertLineBreak': return 'Enter';
    default: return undefined;
  }
}

export class InputRouter {
  private readonly game: GameEngine;
  private readonly imeInput: HTMLTextAreaElement;
  private isComposing = false;
  touchMode = false;
  suspended = false;

  constructor(
    game: GameEngine,
    imeInput: HTMLTextAreaElement,
    private readonly scenes: NightCanvas,
    private readonly beforeKey: (event: KeyboardEvent) => boolean,
  ) {
    this.game = game;
    this.imeInput = imeInput;
  }

  attach(): () => void {
    const onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    const onBeforeInput = (e: InputEvent) => {
      if (!this.touchMode || this.isComposing || e.isComposing || !e.cancelable) return;
      const key = editingKey(e.inputType);
      if (!key) return;
      e.preventDefault();
      this.press(key);
    };
    const onInput = (e: Event) => this.handleImeInput((e as InputEvent).inputType);
    const onCompStart = () => {
      this.isComposing = true;
    };
    const onCompEnd = () => {
      this.isComposing = false;
      this.handleImeInput();
    };
    const onPaste = (e: ClipboardEvent) => this.handlePaste(e);
    const onBlur = () => {
      this.isComposing = false;
      this.imeInput.value = '';
    };

    window.addEventListener('keydown', onKeyDown, true);
    this.imeInput.addEventListener('beforeinput', onBeforeInput);
    this.imeInput.addEventListener('input', onInput);
    this.imeInput.addEventListener('blur', onBlur);
    this.imeInput.addEventListener('compositionstart', onCompStart);
    this.imeInput.addEventListener('compositionend', onCompEnd);
    window.addEventListener('paste', onPaste);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      this.imeInput.removeEventListener('beforeinput', onBeforeInput);
      this.imeInput.removeEventListener('input', onInput);
      this.imeInput.removeEventListener('blur', onBlur);
      this.imeInput.removeEventListener('compositionstart', onCompStart);
      this.imeInput.removeEventListener('compositionend', onCompEnd);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('blur', onBlur);
    };
  }

  // Route exactly once. An Enter consumed by a story decision must never
  // also confirm the debrief underneath it.
  press(key: string, ctrlKey = false, shiftKey = false): void {
    const init = { key, code: key, ctrlKey, shiftKey, bubbles: true, cancelable: true };
    this.handleKeyDown(new KeyboardEvent('keydown', init));
    window.dispatchEvent(new KeyboardEvent('keyup', init));
  }

  get focused() {
    return document.activeElement === this.imeInput;
  }

  hideIme(): void {
    this.imeInput.blur();
  }

  focusIme(): void {
    if (this.touchMode && !this.isComposing) this.imeInput.value = IME_ANCHOR;
    try {
      this.imeInput.focus({ preventScroll: true });
    } catch {
      this.imeInput.focus();
    }
  }

  private handleImeInput(inputType = ''): void {
    if (this.isComposing) return;
    const value = this.imeInput.value;
    const text = this.touchMode ? value.replace(IME_ANCHOR, '') : value;
    this.imeInput.value = this.touchMode ? IME_ANCHOR : '';
    // Android may report a non-cancelable beforeinput followed by input.
    const key = this.touchMode && editingKey(inputType);
    if (key) return this.press(key);
    if (!text) return;
    this.insertTypedText(text);
  }

  private handlePaste(e: ClipboardEvent): void {
    const text = e.clipboardData?.getData('text/plain');
    if (!text) return;
    e.preventDefault();
    this.insertTypedText(text);
  }

  insertTypedText(text: string): void {
    if (this.suspended) return;
    const g = this.game;
    if (g.night.show) {
      if (this.scenes.spatial && (g.night.view === 'room' || g.night.view === 'signal')) return;
      this.scenes.ui.insert(text);
      return;
    }
    if (g.modal === 'boot') {
      g.bootProgress = 1;
      g.modal = 'none';
      g.onTransition?.('raster');
      g.markDirty();
      return;
    }
    if (g.modal === 'palette') {
      g.paletteQuery += text.replace(/\r?\n/g, '');
      g.paletteIndex = 0;
      g.markDirty();
      return;
    }
    if (g.modal !== 'none') return;

    if (g.exMode) {
      g.exInput += text.replace(/\r?\n/g, '');
      g.markDirty();
      return;
    }

    if (g.activePane === 'shell') {
      const clean = text.replace(/\r?\n/g, ' ');
      g.shellInput =
        g.shellInput.slice(0, g.shellCursor) + clean + g.shellInput.slice(g.shellCursor);
      g.shellCursor += clean.length;
      terminalSounds.play('key');
      g.markDirty();
      return;
    }

    if (g.activePane === 'editor') {
      const buf = g.activeBuffer;
      if (!buf || buf.readOnly) return;
      if (g.vimMode && buf.vimMode === 'normal') return;
      buf.insertText(text);
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      terminalSounds.play('key');
      g.markDirty();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.beforeKey(e) || this.isComposing || e.isComposing) return;
    lofiMusic.unlockFromGesture();
    this.scenes.gesture();
    const g = this.game;
    const mod = e.ctrlKey || e.metaKey;

    // 1. Boot screen: any key skips immediately
    if (g.modal === 'boot') {
      e.preventDefault();
      g.bootProgress = 1;
      g.modal = 'none';
      g.onTransition?.('raster');
      terminalSounds.play('flyback');
      g.markDirty();
      return;
    }

    if (g.modal === 'none' && !mod && !e.altKey) {
      const view = shortcuts[e.key];
      if (view || e.key === 'F8') {
        e.preventDefault();
        if (e.repeat) return;
        if (view) g.night.open(g.night.view === view ? 'desk' : view);
        else g.night.launch();
        return;
      }
    }
    if (g.night.show) {
      if (this.scenes.ui.key(e)) {
        e.preventDefault();
        g.markDirty();
      }
      return;
    }
    // 2. Global shortcuts (work anywhere except while typing into modals)
    if (mod && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (g.modal === 'palette') {
        closeModalClean(g);
      } else {
        g.modal = 'palette';
        g.paletteQuery = '';
        g.paletteIndex = 0;
        terminalSounds.play('navigate');
        g.markDirty();
      }
      return;
    }

    if (e.key === 'F1') {
      e.preventDefault();
      if (g.modal === 'none') {
        terminalSounds.play('adjust');
        g.revealHint();
      }
      return;
    }

    if (e.key === 'F2') {
      e.preventDefault();
      if (g.modal === 'none') {
        g.exFeedback = `Layout: ${g.cycleLayout()}`;
        terminalSounds.play('navigate');
        g.markDirty();
      }
      return;
    }

    if (e.key === 'F5') {
      e.preventDefault();
      if (g.modal === 'none') {
        g.resetActiveFileTemplate();
        terminalSounds.play('adjust');
      }
      return;
    }

    if (mod && (e.key === 'b' || e.key === 'B') && g.modal === 'none') {
      e.preventDefault();
      g.explorerVisible = !g.explorerVisible;
      terminalSounds.play('navigate');
      g.markDirty();
      return;
    }

    // 3. Modal-specific keyboard handling
    if (g.modal !== 'none') {
      this.handleModalKey(e);
      return;
    }

    // 4. Inline Ex `:` command bar
    if (g.exMode) {
      e.preventDefault();
      if (e.key === 'Escape') {
        g.exMode = false;
        g.exInput = '';
        g.markDirty();
        return;
      }
      if (e.key === 'Enter') {
        const res = g.executeExCommand(g.exInput);
        g.exFeedback = res;
        g.exMode = false;
        g.exInput = '';
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      if (e.key === 'Backspace') {
        g.exInput = g.exInput.slice(0, -1);
        g.markDirty();
        return;
      }
      if (e.key.length === 1 && !mod && !e.altKey) {
        g.exInput += e.key;
        terminalSounds.play('key');
        g.markDirty();
      }
      return;
    }

    // Clear transient ex feedback on any new action
    if (g.exFeedback) {
      g.exFeedback = '';
    }

    // Global Ctrl+Enter runs & verifies active buffer from ANY pane
    if (mod && e.key === 'Enter') {
      e.preventDefault();
      void g.runActiveBuffer();
      return;
    }

    // Global Tab pane cycling (unless Shell tab-complete or Editor indent)
    if (e.key === 'Tab' && !mod && !e.altKey) {
      if (g.activePane === 'shell' && !e.shiftKey && g.shellInput.trim().length > 0) {
        e.preventDefault();
        g.shellTabComplete();
        return;
      }
      if (g.activePane === 'editor' && !e.shiftKey && g.activeBuffer && !g.activeBuffer.readOnly) {
        if (g.activeBuffer.showCompletions) {
          e.preventDefault();
          g.activeBuffer.acceptCompletion();
          g.saveBufferToVfs(g.activeBuffer);
          g.validateBuffer(g.activeBuffer, true);
          g.markDirty();
          return;
        }
        // In insert mode in editor, Tab indents; Shift+Tab cycles panes
        if (!g.vimMode || g.activeBuffer.vimMode === 'insert') {
          e.preventDefault();
          g.activeBuffer.insertText('  ');
          g.saveBufferToVfs(g.activeBuffer);
          g.validateBuffer(g.activeBuffer, true);
          terminalSounds.play('key');
          g.markDirty();
          return;
        }
      }
      e.preventDefault();
      this.cyclePane(e.shiftKey ? -1 : 1);
      return;
    }

    // Open `:` Ex bar or `?` Help when not actively typing in shell/editor insert mode
    const typingActive =
      (g.activePane === 'shell' && g.shellInput.length > 0) ||
      (g.activePane === 'editor' &&
        !g.activeBuffer?.readOnly &&
        (!g.vimMode || g.activeBuffer?.vimMode === 'insert'));

    if (!typingActive && !mod && !e.altKey) {
      if (e.key === ':') {
        e.preventDefault();
        g.exMode = true;
        g.exInput = '';
        g.markDirty();
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        g.helpScroll = 0;
        g.modal = 'help';
        g.markDirty();
        return;
      }
    }

    // Escape from shell/editor switches focus to Ex bar or exits Vim insert
    if (e.key === 'Escape') {
      e.preventDefault();
      if (g.activePane === 'editor' && g.activeBuffer) {
        if (g.activeBuffer.showCompletions) {
          g.activeBuffer.showCompletions = false;
        } else if (g.vimMode && g.activeBuffer.vimMode === 'insert') {
          g.activeBuffer.vimMode = 'normal';
        } else {
          g.activePane = 'shell';
        }
        g.markDirty();
        return;
      }
      if (g.activePane === 'shell') {
        g.exMode = true;
        g.exInput = '';
        g.markDirty();
        return;
      }
    }

    // Route to active pane
    if (g.activePane === 'shell') {
      this.handleShellKey(e);
    } else if (g.activePane === 'editor') {
      this.handleEditorKey(e);
    } else if (g.activePane === 'context') {
      this.handleContextKey(e);
    } else if (g.activePane === 'explorer') {
      this.handleExplorerKey(e);
    }
  }

  private cyclePane(delta: number): void {
    const g = this.game;
    const idx = PANE_ORDER.indexOf(g.activePane);
    const next = PANE_ORDER[(idx + delta + PANE_ORDER.length) % PANE_ORDER.length];
    g.activePane = next;
    terminalSounds.play('navigate');
    g.markDirty();
  }

  private handleModalKey(e: KeyboardEvent): void {
    const g = this.game;
    const mod = e.ctrlKey || e.metaKey;

    if (g.modal === 'palette') {
      const items = getPaletteItems(g);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModalClean(g);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        g.paletteIndex = Math.min(Math.max(0, items.length - 1), g.paletteIndex + 1);
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        g.paletteIndex = Math.max(0, g.paletteIndex - 1);
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = items[g.paletteIndex];
        if (chosen) {
          chosen.run();
          g.markDirty();
        }
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        g.paletteQuery = g.paletteQuery.slice(0, -1);
        g.paletteIndex = 0;
        g.markDirty();
        return;
      }
      if (e.key.length === 1 && !mod && !e.altKey) {
        e.preventDefault();
        g.paletteQuery += e.key;
        g.paletteIndex = 0;
        terminalSounds.play('key');
        g.markDirty();
      }
      return;
    }

    if (g.modal === 'crt') {
      e.preventDefault();
      if (e.key === 'Escape') {
        closeModalClean(g);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        g.crtRowIndex = (g.crtRowIndex + 1) % 10;
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'k') {
        g.crtRowIndex = (g.crtRowIndex + 9) % 10;
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      const crt = g.crtSettings;
      const step = e.key === 'ArrowRight' || e.key === 'l' ? 5 : e.key === 'ArrowLeft' || e.key === 'h' ? -5 : 0;
      if (step !== 0) {
        if (g.crtRowIndex === 1) crt.scanlines = clamp(crt.scanlines + step, 0, 100);
        else if (g.crtRowIndex === 2) crt.pitch = clamp(crt.pitch + (step > 0 ? 1 : -1), 2, 8);
        else if (g.crtRowIndex === 3) crt.grain = clamp(crt.grain + step, 0, 100);
        else if (g.crtRowIndex === 4) crt.vignette = clamp(crt.vignette + step, 0, 100);
        else if (g.crtRowIndex === 5) crt.glitches = clamp(crt.glitches + step, 0, 100);
        else if (g.crtRowIndex === 6) crt.tint = clamp(crt.tint + step, 0, 100);
        g.persistSave();
        terminalSounds.play('adjust');
        g.markDirty();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (g.crtRowIndex === 0) crt.enabled = !crt.enabled;
        else if (g.crtRowIndex === 7) {
          const order: Array<'primary' | 'alternate' | 'mono'> = ['primary', 'alternate', 'mono'];
          crt.tintMode = order[(order.indexOf(crt.tintMode) + 1) % order.length];
        } else if (g.crtRowIndex === 8) crt.reducedMotion = !crt.reducedMotion;
        else if (g.crtRowIndex === 9) {
          const order: RenderMode[] = ['auto', 'webgl2', 'canvas2d'];
          const next = order[(order.indexOf(g.renderMode) + 1) % order.length];
          g.renderMode = next;
          g.onBackendRequested?.(next);
        }
        g.persistSave();
        terminalSounds.play('adjust');
        g.markDirty();
      }
      return;
    }

    if (g.modal === 'music') {
      e.preventDefault();
      const maxRow = 6;
      if (e.key === 'Escape') {
        closeModalClean(g);
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        const style = LOFI_STYLES[idx];
        if (style) {
          g.musicRowIndex = idx;
          g.setMusicStyle(style.id);
          terminalSounds.play('adjust');
        }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        g.musicRowIndex = (g.musicRowIndex + 1) % (maxRow + 1);
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'k') {
        g.musicRowIndex = (g.musicRowIndex - 1 + (maxRow + 1)) % (maxRow + 1);
        terminalSounds.play('navigate');
        g.markDirty();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'h' || e.key === 'l') {
        const delta = e.key === 'ArrowRight' || e.key === 'l' ? 5 : -5;
        if (g.musicRowIndex === 4) {
          g.setMusicVolume(g.save.music.volume + delta);
          terminalSounds.play('adjust');
        } else if (g.musicRowIndex === 5) {
          g.setMusicCrackle(g.save.music.crackle + delta);
          terminalSounds.play('adjust');
        }
        return;
      }
      if (e.key === ' ' && g.musicRowIndex !== 6) {
        g.toggleMusic();
        terminalSounds.play('adjust');
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (g.musicRowIndex <= 2) {
          const style = LOFI_STYLES[g.musicRowIndex];
          if (style) g.setMusicStyle(style.id);
        } else if (g.musicRowIndex === 3) {
          g.toggleMusic();
        } else if (g.musicRowIndex === 6) {
          g.toggleSound();
        }
        terminalSounds.play('adjust');
        return;
      }
      return;
    }

    if (g.modal === 'missions') {
      e.preventDefault();
      if (e.key === 'Escape') {
        closeModalClean(g);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        g.modalSelection = Math.min(CAMPAIGN_MISSIONS.length - 1, g.modalSelection + 1);
        terminalSounds.play('navigate');
        g.markDirty();
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        g.modalSelection = Math.max(0, g.modalSelection - 1);
        terminalSounds.play('navigate');
        g.markDirty();
      } else if (e.key === 'Enter') {
        const m = CAMPAIGN_MISSIONS[g.modalSelection];
        if (m) {
          g.loadMission(m.id, false);
          g.modal = 'none';
          g.onTransition?.('raster');
        }
      }
      return;
    }

    if (g.modal === 'contracts') {
      e.preventDefault();
      const items = [...CONTRACT_MISSIONS, SANDBOX_MISSION];
      if (e.key === 'Escape') {
        closeModalClean(g);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        g.modalSelection = Math.min(items.length - 1, g.modalSelection + 1);
        terminalSounds.play('navigate');
        g.markDirty();
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        g.modalSelection = Math.max(0, g.modalSelection - 1);
        terminalSounds.play('navigate');
        g.markDirty();
      } else if (e.key === 'Enter') {
        const m = items[g.modalSelection];
        if (m) {
          g.loadMission(m.id, false);
          g.modal = 'none';
          g.onTransition?.('raster');
        }
      }
      return;
    }

    if (g.modal === 'help') {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        g.helpScroll += e.key === 'ArrowUp' ? -1 : 1;
        g.markDirty();
      }
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === '?') {
        e.preventDefault();
        closeModalClean(g);
      }
      return;
    }

    if (g.modal === 'debrief') {
      e.preventDefault();
      if (e.key === 'Enter') {
        const nextId = g.debrief?.nextMissionId;
        if (nextId) {
          g.loadMission(nextId, false);
          g.modal = 'none';
          g.onTransition?.('raster');
        } else {
          g.modal = 'contracts';
          g.modalSelection = 0;
          g.markDirty();
        }
      } else if (e.key === 'Escape') {
        closeModalClean(g);
      }
      return;
    }

    if (g.modal === 'burned') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        g.retryAfterBurned();
      }
      return;
    }

    if (g.modal === 'ending') {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        g.modal = 'contracts';
        gameSetSelection(g, 0);
      }
    }
  }

  private handleShellKey(e: KeyboardEvent): void {
    const g = this.game;
    const mod = e.ctrlKey || e.metaKey;

    if (mod && (e.key === 'l' || e.key === 'L')) {
      e.preventDefault();
      g.shellLines = [];
      g.shellScrollOffset = 0;
      g.markDirty();
      return;
    }
    if (mod && (e.key === 'c' || e.key === 'C')) {
      e.preventDefault();
      g.appendShellLine({ text: `${g.bash.getPrompt()} ${g.shellInput}^C`, tone: 'muted' });
      g.shellInput = '';
      g.shellCursor = 0;
      g.markDirty();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = g.shellInput;
      g.shellInput = '';
      g.shellCursor = 0;
      terminalSounds.play('navigate');
      void g.submitShellCommand(cmd);
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (g.shellCursor > 0) {
        g.shellInput = g.shellInput.slice(0, g.shellCursor - 1) + g.shellInput.slice(g.shellCursor);
        g.shellCursor--;
        g.markDirty();
      }
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      if (g.shellCursor < g.shellInput.length) {
        g.shellInput = g.shellInput.slice(0, g.shellCursor) + g.shellInput.slice(g.shellCursor + 1);
        g.markDirty();
      }
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      g.shellCursor = Math.max(0, g.shellCursor - 1);
      g.markDirty();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      g.shellCursor = Math.min(g.shellInput.length, g.shellCursor + 1);
      g.markDirty();
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      g.shellCursor = 0;
      g.markDirty();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      g.shellCursor = g.shellInput.length;
      g.markDirty();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const hist = g.bash.history;
      if (hist.length === 0) return;
      if (g.shellHistoryIndex === -1) {
        g.shellDraft = g.shellInput;
        g.shellHistoryIndex = hist.length - 1;
      } else {
        g.shellHistoryIndex = Math.max(0, g.shellHistoryIndex - 1);
      }
      g.shellInput = hist[g.shellHistoryIndex] ?? '';
      if (g.night.op === 17 && g.shellInput === 'echo "I can finish this without you."')
        terminalSounds.dialogue.play('room', 'architect_finish');
      if (g.night.op === 9 && g.shellInput === 'echo "03:11:04   you left the room. i stayed."')
        terminalSounds.dialogue.play('room', 'architect_left');
      g.shellCursor = g.shellInput.length;
      g.markDirty();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const hist = g.bash.history;
      if (g.shellHistoryIndex === -1) return;
      if (g.shellHistoryIndex < hist.length - 1) {
        g.shellHistoryIndex++;
        g.shellInput = hist[g.shellHistoryIndex] ?? '';
      } else {
        g.shellHistoryIndex = -1;
        g.shellInput = g.shellDraft;
      }
      g.shellCursor = g.shellInput.length;
      g.markDirty();
      return;
    }
    if (e.key === 'PageUp') {
      e.preventDefault();
      g.shellScrollOffset += 8;
      g.markDirty();
      return;
    }
    if (e.key === 'PageDown') {
      e.preventDefault();
      g.shellScrollOffset = Math.max(0, g.shellScrollOffset - 8);
      g.markDirty();
      return;
    }

    if (e.key.length === 1 && !mod && !e.altKey) {
      e.preventDefault();
      g.shellInput =
        g.shellInput.slice(0, g.shellCursor) + e.key + g.shellInput.slice(g.shellCursor);
      g.shellCursor++;
      terminalSounds.play('key');
      g.markDirty();
    }
  }

  private handleEditorKey(e: KeyboardEvent): void {
    const g = this.game;
    const buf = g.activeBuffer;
    if (!buf) return;
    const mod = e.ctrlKey || e.metaKey;

    // Autocomplete popup active
    if (buf.showCompletions && buf.completions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        buf.completionIndex = (buf.completionIndex + 1) % buf.completions.length;
        g.markDirty();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        buf.completionIndex = (buf.completionIndex - 1 + buf.completions.length) % buf.completions.length;
        g.markDirty();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        buf.acceptCompletion();
        g.saveBufferToVfs(buf);
        g.validateBuffer(buf, true);
        g.markDirty();
        return;
      }
    }

    // Editor shortcuts
    if (mod && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      g.exFeedback = `Saved ${buf.path}`;
      terminalSounds.play('adjust');
      g.markDirty();
      return;
    }
    if (e.altKey && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      const wrapped = buf.toggleWordWrap();
      g.exFeedback = `Editor word-wrap: ${wrapped ? 'ON' : 'OFF'}`;
      terminalSounds.play('adjust');
      g.markDirty();
      return;
    }
    if (mod && e.key === ' ') {
      e.preventDefault();
      g.triggerEditorAutocomplete();
      return;
    }
    if (mod && e.key === '/') {
      e.preventDefault();
      buf.toggleComment();
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      g.markDirty();
      return;
    }
    if (mod && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      if (e.shiftKey) buf.redo();
      else buf.undo();
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      g.markDirty();
      return;
    }
    if (mod && (e.key === 'a' || e.key === 'A')) {
      e.preventDefault();
      buf.selectAll();
      g.markDirty();
      return;
    }
    if (mod && (e.key === 'c' || e.key === 'C')) {
      const sel = buf.getSelectedText();
      if (sel && navigator.clipboard) {
        e.preventDefault();
        void navigator.clipboard.writeText(sel).catch(() => undefined);
      }
      return;
    }
    if (mod && (e.key === 'x' || e.key === 'X')) {
      const sel = buf.getSelectedText();
      if (sel && !buf.readOnly) {
        e.preventDefault();
        if (navigator.clipboard) void navigator.clipboard.writeText(sel).catch(() => undefined);
        buf.backspace();
        g.saveBufferToVfs(buf);
        g.validateBuffer(buf, true);
        g.markDirty();
      }
      return;
    }

    // Optional Vim Normal mode
    if (g.vimMode && buf.vimMode === 'normal' && !mod && !e.altKey) {
      e.preventDefault();
      if (e.key === 'i') {
        buf.vimMode = 'insert';
      } else if (e.key === 'a') {
        buf.moveCursor(0, 1, false);
        buf.vimMode = 'insert';
      } else if (e.key === 'o' && !buf.readOnly) {
        buf.selectionAnchor = null;
        buf.cursor.col = buf.lines[buf.cursor.line].length;
        buf.insertNewlineWithIndent();
        buf.vimMode = 'insert';
        g.saveBufferToVfs(buf);
      } else if (e.key === 'h') buf.moveCursor(0, -1, false);
      else if (e.key === 'l') buf.moveCursor(0, 1, false);
      else if (e.key === 'j') buf.moveCursor(1, 0, false);
      else if (e.key === 'k') buf.moveCursor(-1, 0, false);
      else if (e.key === '0') {
        buf.selectionAnchor = null;
        buf.cursor.col = 0;
        buf.cursorNeedsReveal = true;
      } else if (e.key === '$') {
        buf.selectionAnchor = null;
        buf.cursor.col = buf.lines[buf.cursor.line].length;
        buf.cursorNeedsReveal = true;
      } else if (e.key === 'x' && !buf.readOnly) {
        buf.deleteForward();
        g.saveBufferToVfs(buf);
        g.validateBuffer(buf, true);
      } else if (e.key === 'u' && !buf.readOnly) {
        buf.undo();
        g.saveBufferToVfs(buf);
        g.validateBuffer(buf, true);
      } else if (e.key === ':') {
        g.exMode = true;
        g.exInput = '';
      }
      g.markDirty();
      return;
    }

    // Cursor navigation
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      buf.moveCursor(0, -1, e.shiftKey);
      buf.showCompletions = false;
      g.markDirty();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      buf.moveCursor(0, 1, e.shiftKey);
      buf.showCompletions = false;
      g.markDirty();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      buf.moveCursor(-1, 0, e.shiftKey);
      g.markDirty();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      buf.moveCursor(1, 0, e.shiftKey);
      g.markDirty();
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      if (e.shiftKey) {
        if (!buf.selectionAnchor) buf.selectionAnchor = { ...buf.cursor };
      } else {
        buf.selectionAnchor = null;
      }
      buf.cursor.col = 0;
      buf.cursorNeedsReveal = true;
      g.markDirty();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      if (e.shiftKey) {
        if (!buf.selectionAnchor) buf.selectionAnchor = { ...buf.cursor };
      } else {
        buf.selectionAnchor = null;
      }
      buf.cursor.col = buf.lines[buf.cursor.line].length;
      buf.cursorNeedsReveal = true;
      g.markDirty();
      return;
    }

    if (buf.readOnly) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      buf.insertNewlineWithIndent();
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      terminalSounds.play('key');
      g.markDirty();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      buf.backspace();
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      g.markDirty();
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      buf.deleteForward();
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      g.markDirty();
      return;
    }
    if (e.key.length === 1 && !mod && !e.altKey) {
      e.preventDefault();
      buf.insertText(e.key);
      g.saveBufferToVfs(buf);
      g.validateBuffer(buf, true);
      terminalSounds.play('key');
      g.markDirty();
    }
  }

  private handleContextKey(e: KeyboardEvent): void {
    const g = this.game;
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      g.contextScroll += 2;
      g.markDirty();
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      g.contextScroll = Math.max(0, g.contextScroll - 2);
      g.markDirty();
    } else if (e.key === '1') {
      g.contextTab = 'INTEL';
      g.contextScroll = 0;
      g.markDirty();
    } else if (e.key === '2') {
      g.contextTab = 'COMMS';
      g.unreadComms = 0;
      g.contextScroll = 0;
      g.markDirty();
    } else if (e.key === '3') {
      g.contextTab = 'PACKETS';
      g.contextScroll = 0;
      g.markDirty();
    } else if (e.key === '4') {
      g.contextTab = 'DOCS';
      g.contextScroll = 0;
      g.markDirty();
    }
  }

  private handleExplorerKey(e: KeyboardEvent): void {
    const g = this.game;
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      g.explorerScroll += 2;
      g.markDirty();
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      g.explorerScroll = Math.max(0, g.explorerScroll - 2);
      g.markDirty();
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function gameSetSelection(g: GameEngine, idx: number): void {
  g.modalSelection = idx;
  g.markDirty();
}
