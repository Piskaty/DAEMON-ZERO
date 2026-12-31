import type { GameEngine } from '../game/store';
import type { Walk } from '../world/walk';
import { hasCoda } from '../world/story';

export type Action = [label: string, key: string, accent?: boolean];
export type Button = { x: number; y: number; w: number; h: number; action: Action };
export type Stick = { x: number; y: number; radius: number };
export type Deck = {
  buttons: Button[];
  stick?: Stick;
  message?: string;
  title?: string;
  sheet?: string;
  dock?: number;
  look?: boolean;
  messageBottom?: number;
};

export function dockHeight(height: number, modal: GameEngine['modal'] = 'none') {
  return height < 274 || (modal !== 'none' && modal !== 'palette') ? 48 : 96;
}
const arrows: Action[] = [
  ['←', 'ArrowLeft'],
  ['↑', 'ArrowUp'],
  ['↓', 'ArrowDown'],
  ['→', 'ArrowRight'],
];
const settings: Action = ['Settings', '@settings'];
const menu: Action = ['Menu', '@menu'];
const back: Action = ['Back', 'Escape'];
const type: Action = ['Type', '@type', true];
const run: Action = ['Run', '^Enter', true];
const cases: Action = ['Case', 'F6'];
const map: Action = ['Map', 'F4'];
const kit: Action = ['Kit', 'F7'];
const launch: Action = ['Launch', 'F8'];
const room: Action = ['Room', 'F3'];
const desk: Action = ['Desk', 'F3', true];
const hide: Action = ['Hide', '@hide'];
const symbols: Action = ['{ }', '@symbols'];
const enter: Action = ['Enter', 'Enter', true];

function row(deck: Deck, x: number, y: number, width: number, actions: Action[], h = 48) {
  const w = width / actions.length;
  actions.forEach((action, i) => deck.buttons.push({ x: x + w * i, y, w, h, action }));
}

export function codaActions(game: GameEngine): Action[] {
  const n = game.night,
    s = game.save.apartment!;
  if (n.op === 15) {
    switch (s.phase) {
      case 'compare':
        return [
          ['Homes first', '1'],
          ['Rail first', '2'],
          ['Keep lease', '3'],
        ];
      case 'armed':
        return [
          ['Cancel', 'Escape'],
          ['Commit', 'Enter', true],
        ];
      case 'wave':
      case 'recover':
        return [];
      case 'dark':
        return [
          ['Homes', '1'],
          ['Rail', '2'],
          ['Save still', 'k'],
          ['Restore', 'Enter', true],
        ];
    }
  }
  const actions: Action[] = [];
  if ((n.op === 3 && !s.sleep) || (n.op === 12 && !s.delivery)) actions.push(['Sleep', 'b']);
  if (n.op === 18) actions.push(s.morning === 'phase-zero' ? ['Switch CRT', 'o'] : ['Blinds', 'q']);
  actions.push([n.op === 18 ? 'Read ending' : 'Debrief', 'Enter', true]);
  return actions;
}

export function apartmentDeck(w: number, h: number, game: GameEngine, state: Walk['touchState']): Deck {
  const n = game.night,
    s = game.save.apartment!;
  const deck: Deck = { buttons: [] };
  const pad = w < 360 ? 12 : 18;
  const left = w - pad - Math.min(180, w * 0.42);
  const primary = (a: Action, rise = 0) => row(deck, left, h - pad - 54 - rise, w - left - pad, [a], 54);
  const bottom = (actions: Action[]) => row(deck, pad, h - pad - 52, w - 2 * pad, actions, 52);
  if (state.paused) {
    row(deck, w / 2 - 76, h / 2 + 6, 152, [['Resume', 'Escape', true]]);
    return deck;
  }
  if (state.direction) {
    if (state.direction > 0 && !state.stopping) primary(['Stay seated', ' ']);
    return deck;
  }
  deck.title = state.title.replace(/\s*·\s*(?:Esc|F10)\s+Clear/, '');
  deck.message = state.header.replace(/\s*·\s*(?:Esc|F10)\s+Clear/, '').replace(/\s*\[ O  Switch CRT \]/, '');
  if (deck.message === deck.title) deck.title = '';
  if (state.panel) {
    deck.look = state.panel === 'door' || state.panel === 'peek';
    deck.title = '4B   /   ' + game.mission.codeName;
    const actions: Action[] = [[deck.look ? 'Step back' : 'Close', 'Escape']];
    switch (state.panel) {
      case 'reply':
        actions.unshift([n.call?.[2] ?? 'Reply 1', '1', true], [n.call?.[3] ?? 'Reply 2', '2']);
        break;
      case 'door':
        actions.unshift(['Open door', '1'], ['Stay quiet', '2']);
        break;
      case 'inbox':
        actions.unshift(['Next message', 'n'], ['Pin', 'k']);
        break;
      case 'drawer':
        actions.unshift(['Inspect file', 'x', true]);
        break;
    }
    const stacked = state.panel === 'reply' && w < 600;
    deck.messageBottom = h - pad - 52 * (stacked ? actions.length : 1) - 10;
    if (stacked)
      actions.forEach((a, i) => row(deck, pad, h - pad - 52 * (actions.length - i), w - 2 * pad, [a], 52));
    else bottom(actions);
    return deck;
  }
  if (state.framing) {
    deck.look = true;
    deck.message ||= 'Swipe to move the image';
    bottom([['Reset', 'r'], ['−', '-'], ['+', '+'], ['Done', 'y', true]]);
    deck.messageBottom = h - pad - 62;
    return deck;
  }
  if (state.camera !== 'away') {
    const aim = state.camera === 'aim', reviewing = state.camera === 'album';
    const actions: Action[] = [['Put away', 'f']];
    deck.look = true;
    if (aim) {
      actions.push(['Lens', '+']);
      if (state.prints) actions.push(['Prints', 't']);
      actions.push(['Shutter', 'e', true]);
    } else if (!state.winding) {
      if (reviewing && state.prints > 1) actions.push(['←', 'ArrowLeft'], ['→', 'ArrowRight']);
      actions.push(['Project', 'o'], ['JPG', 'y'], [reviewing ? 'Back' : 'Next shot', 'e', true]);
    }
    bottom(actions);
    deck.messageBottom = h - pad - 62;
    return deck;
  }
  if (state.loopback) {
    if (state.pulling) return deck;
    const actions: Action[] = [['Room', 'Escape']];
    if (n.signalSolved) actions.push(['Timeline', 'Enter', true]);
    else if (n.offline && n.notes.length) actions.push(['Tell Maya', '1'], ['Keep quiet', '2']);
    else {
      actions.push(['A', 'a'], ['S', 's'], ['D', 'd']);
      if (n.notes.length) actions.push(['Unplug', 'c', true]);
    }
    bottom(actions);
    deck.messageBottom = h - pad - 62;
    return deck;
  }
  const ending = hasCoda(n);
  const rise = ending ? 58 : 0;
  if (ending) bottom(codaActions(game));
  else row(deck, w - pad - 76, 10, 76, [menu]);
  if (state.atMonitor) {
    primary(['Stand', 'F3'], rise);
  } else {
    deck.look = true;
    if (state.watchingCat || (!state.seated && !state.resting)) {
      const radius = Math.min(56, Math.round(w * 0.145), Math.round(h * 0.145));
      deck.stick = { x: pad + radius + 7, y: h - pad - radius - 7 - rise, radius };
    }
    if (state.watchingCat || (state.resting && ['Pet cat', 'Offer a finger', 'Another stroke'].includes(state.hit))) {
      // The left thumb can move around the sill throughout a stroke.
      // Keep Get up fixed while the cat decides whether to reply.
      if (state.hit) primary([state.hit, 'e', true], rise);
      primary(['Get up', 'Escape'], rise + 56);
    } else if (state.resting || state.seated) {
      // The stick is absent while at rest. Put the hand action there so
      // a moving target never displaces Stand, Lean in or a petting cue.
      if (state.hit && !state.petting)
        row(deck, pad, h - pad - 54 - rise, w - left - pad, [[state.hit, 'e', true]], 54);
      if (state.resting) {
        // Keep Get up away from the last stroke during the cat's reply.
        primary(['Get up', 'Escape', true], rise + (state.petting ? 56 : 0));
      } else {
        primary(['Lean in', 'F3', !state.hit], rise);
        primary(['Stand up', ' '], rise + 56);
      }
    } else {
      const use: Action = [state.hit, 'e', true];
      const raised = state.shadowPlay === 'raised' || state.shadowPlay === 'ears';
      if (!ending && raised) primary(['Frame shadow', 'f', true]);
      else if (state.hit) primary(use, rise);
      else if (!ending) primary(desk);
      if (!ending && !raised && state.hit && state.hit !== 'Use terminal') primary(['Desk', 'F3'], state.shadowPlay ? 112 : 56);
      if (!ending && state.shadowPlay) {
        const label = state.shadowPlay === 'ears' ? '↓ Open hand' :
          state.shadowPlay === 'raised' ? '↑ Cat ears' : 'Hold for shadows';
        primary([label, '@shadow'], 56);
      }
    }
    if (!ending) {
      const quick: Action[] = [];
      if (n.incoming) quick.push(['Answer', 'j', true]);
      if (s.cup === 'hand' && s.sips && !state.cupBusy) quick.push(['Sip', 'c']);
      if (state.projecting) {
        quick.push(['IRIS', 'o']);
        if (!state.seated && !state.resting) quick.push(['Aim', 'y']);
      }
      if (n.bearing >= 0) quick.push(['Clear', 'Escape']);
      if (quick.length) row(deck, pad, 10, Math.min(w - 2 * pad - 80, quick.length * 84), quick);
      if (!deck.message && !deck.title && state.learning && !state.seated && !state.resting)
        deck.message = 'Move with the stick  ·  Swipe to look';
    }
  }
  deck.messageBottom = h - pad - (state.shadowPlay && state.hit ? 189 : 133) - rise;
  return deck;
}

export function menuDeck(w: number, h: number, game: GameEngine, walking: boolean, scene: boolean): Deck {
  const deck: Deck = { buttons: [], sheet: walking ? '4B   /   Apartment' : 'DAEMON   /   Workstation' };
  const actions: Action[] = walking
    ? [
        ['Phone', 'j'],
        ['Handset', 'u'],
        ['Bed', 'b'],
        ['Lamp', 'l'],
        ['Blinds', 'q'],
        ['Radio', 'r'],
        ['Camera', 'f'],
        ['Prints', 't'],
        ['Projector', 'o'],
        map,
        cases,
        kit,
        ['Campaign', 'm'],
        ['Pin', 'k'],
        launch,
        ['Look −', '['],
        ['Look +', ']'],
        ['Seating', 'i'],
        ['Wider', '-'],
        ['Closer', '+'],
        ['Aim dot', '.'],
        ['Quality', 'g'],
        ['Stats', 'F9'],
        [game.save.soundMuted ? 'Unmute' : 'Mute', 'v'],
        settings,
      ]
    : scene
      ? [room, map, cases, kit, ['Desk', '@desk'], launch, ['Campaign', 'm'], settings]
      : [
          ['Palette', '^k'],
          ['Campaign', ':missions'],
          ['Contracts', ':contracts'],
          ['Hint', 'F1'],
          launch,
          ['Music', ':music'],
          ['Monitor', ':crt'],
          ['Sound', '@sound'],
          ['Help', ':help'],
          ['Command', '@ex'],
          settings,
        ];
  if (!walking && !scene && game.activePane === 'editor' && game.activeBuffer) {
    actions.push(['Wrap', ':wrap']);
    if (!game.activeBuffer.readOnly)
      actions.push(
        ['Save', '^s'],
        ['Undo', '^z'],
        ['Select all', '^a'],
        ['Complete', '^ '],
        ['Comment', '^/'],
      );
  }
  actions.push(['Close', '@menu', true]);
  const cols = w >= 640 ? 6 : w >= 540 ? 5 : w >= 480 ? 4 : 3;
  const rows = Math.ceil(actions.length / cols);
  const width = Math.min(w - 24, cols * 130);
  const height = Math.min(55, (h - 68) / rows);
  const top = (h - rows * height + 44) / 2;
  for (let i = 0; i < rows; i++)
    row(deck, (w - width) / 2, top + i * height, width, actions.slice(i * cols, (i + 1) * cols), height);
  return deck;
}

export function terminalDeck(
  w: number,
  h: number,
  game: GameEngine,
  scene: boolean,
  typing: boolean,
  field: boolean,
  showSymbols = false,
): Deck {
  const dock = dockHeight(h, game.modal);
  const deck: Deck = { buttons: [], dock };
  const n = game.night,
    pane = game.activePane;
  let upper: Action[] = [],
    lower: Action[] = [];
  if (game.modal === 'boot') {
    lower = [['Start', 'Enter', true]];
  } else if (hasCoda(n)) {
    lower = codaActions(game);
  } else if (game.modal !== 'none' && !n.resolution) {
    const modal = game.modal;
    upper = modal === 'palette' ? [typing ? hide : type, ['Delete', 'Backspace']] : [];
    lower =
      modal === 'burned'
        ? [['Retry', 'Enter', true]]
        : modal === 'ending'
          ? [['Contracts', 'Enter', true]]
          : modal === 'debrief'
            ? [back, ['Continue', 'Enter', true]]
            : [back, ...arrows, enter];
    if (dock === 48 && upper.length) lower = [upper[0]!, ...lower];
  } else if (typing && showSymbols) {
    const abc: Action = ['ABC', '@symbols', true];
    const symbol = (label: string): Action => [label, '@insert' + label];
    upper = ['{', '}', '[', ']', '(', ')', '=>'].map(symbol);
    lower = [abc, ...["'", '"', ';', '|', '&'].map(symbol), hide];
    if (dock === 48) lower = [abc, ...upper.slice(0, w >= 520 ? 7 : 4), hide];
  } else if (typing || game.exMode) {
    const code = pane === 'editor' || field;
    upper = game.exMode
      ? [back]
      : [
          ['Esc', 'Escape'],
          code ? ['Undo', '^z'] : ['Clear', '^l'],
          code ? ['All', '^a'] : ['Cancel', '^c'],
          ['Home', 'Home'],
          ['End', 'End'],
          symbols,
          scene ? ['Next', 'Tab'] : run,
        ];
    lower = [['Tab', 'Tab'], ...arrows, enter, typing ? hide : type];
    if (dock === 48 && w >= 520 && !game.exMode)
      lower = [upper[0]!, ...lower.slice(0, -1), symbols, upper[upper.length - 1]!, hide];
    if (game.exMode) {
      upper = [];
      lower = [back, ['Delete', 'Backspace'], enter, typing ? hide : type];
    }
  } else if (scene) {
    upper = n.resolution ? [] : [room, map, cases, kit, ['Desk', '@desk'], menu];
    lower = [back, ['Prev', '@prev'], ['Next', 'Tab'], field ? type : launch, ['Use', 'Enter', true]];
    if (n.resolution) lower = [back, ['Prev', '@prev'], ['Next', 'Tab'], ['Continue', 'Enter', true]];
  } else {
    upper = [
      room,
      ['Shell', '@shell', pane === 'shell'],
      ['Code', '@editor', pane === 'editor'],
      ['Files', '@explorer', pane === 'explorer'],
      ['Intel', '@context', pane === 'context'],
      menu,
    ];
    lower = [type, cases, map, kit, n.story && !n.live ? launch : ['Hint', 'F1'], run];
    if (pane === 'context')
      lower = [
        ['Goal', '1'],
        ['Comms', '2'],
        ['Packets', '3'],
        ['Docs', '4'],
        ['↑', 'ArrowUp'],
        ['↓', 'ArrowDown'],
      ];
    if (pane === 'explorer' || (pane === 'editor' && game.activeBuffer?.readOnly))
      lower = [cases, map, kit, ['Hint', 'F1'], run];
  }
  if (dock === 96 && upper.length) row(deck, 2, h - dock, w - 4, upper);
  else if (dock === 48 && !typing && !game.exMode && upper.length && game.modal === 'none')
    lower = [...upper, scene ? back : type];
  row(deck, 2, h - 48, w - 4, lower);
  return deck;
}
