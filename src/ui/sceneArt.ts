import type { SceneUI } from './sceneUI';

// Faces are drawn on a 32-pixel grid. Only the eyelids and radio noise change.
export function portrait(u: SceneUI, x: number, y: number, name: string, width = 14, height = 7) {
  const hood = name === 'ARCHITECT',
    maya = name === 'Maya',
    nadia = name === 'Nadia',
    elena = name === 'Elena';
  const key = hood ? '#ff602b' : maya ? '#69e7fe' : nadia ? '#dca2ff' : elena ? '#ff6a84' : '#ffb374';
  u.paint(x, y, width, height, (c, w, h) => {
    c.scale(w / 32, h / 32);
    const rect = (a: number, b: number, d: number, e: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(a, b, d, e);
    };
    const shape = (color: string, ...points: number[]) => {
      c.fillStyle = color;
      for (let row = 0; row < 32; row++) {
        const cuts: number[] = [];
        for (let i = 0; i < points.length; i += 2) {
          const j = (i + 2) % points.length,
            y1 = points[i + 1]!,
            y2 = points[j + 1]!;
          if (y1 > row !== y2 > row)
            cuts.push(Math.round(points[i]! + ((points[j]! - points[i]!) * (row - y1)) / (y2 - y1)));
        }
        cuts.sort((a, b) => a - b);
        for (let i = 0; i < cuts.length; i += 2) c.fillRect(cuts[i]!, row, cuts[i + 1]! - cuts[i]!, 1);
      }
    };
    const ink = '#0b0c1a',
      shade = maya ? '#274464' : elena ? '#502338' : '#332b4b';
    rect(0, 0, 32, 32, ink);
    rect(0, 0, 32, 32, key + '33');
    for (let i = 1; i < 32; i += 4) rect(0, i, 32, 1, key + '28');
    shape(
      ink,
      0,
      32,
      3,
      28,
      10,
      25,
      11,
      18,
      8,
      14,
      9,
      7,
      14,
      3,
      21,
      3,
      26,
      8,
      27,
      19,
      24,
      24,
      30,
      28,
      32,
      32,
    );
    if (hood) {
      shape(shade, 3, 26, 6, 13, 13, 3, 20, 3, 26, 11, 29, 25, 23, 20, 14, 24);
      shape(ink, 7, 20, 10, 13, 16, 8, 23, 13, 26, 21, 17, 28);
      rect(10, 16, 4, 1, key);
      rect(19, 16, 4, 1, key);
      for (let i = 0; i < 5; i++) rect(12 + i * 2, 20 - (i % 2), 1, 3, key);
      const r = Math.floor(u.time / 85) % 36;
      rect(7, r, 20, 1, key + '77');
    } else {
      const skin = nadia ? '#b77868' : elena ? '#d79a87' : '#e5a682';
      shape('#905563', 11, 15, 21, 17, 21, 27, 16, 29, 12, 25);
      shape(skin, 10, 12, 14, 7, 21, 7, 24, 13, 23, 20, 19, 24, 15, 23, 11, 19);
      shape('#ac6562', 11, 12, 14, 14, 15, 19, 19, 24, 15, 23, 10, 18);
      rect(18, 18, 2, 1, '#a95951');
      rect(17, 21, 3, 1, '#742f44');
      rect(14, 14, 3, 1, ink);
      rect(20, 14, 3, 1, ink);
      const blink = u.time % 3650 > 3510;
      for (const a of [15, 21]) {
        rect(a, 16, 2, blink ? 1 : 2, ink);
        if (!blink) rect(a + 1, 16, 1, 1, '#fff6df');
      }
      if (maya) {
        shape(ink, 6, 24, 6, 11, 10, 5, 14, 3, 21, 4, 24, 8, 25, 13, 21, 10, 19, 12, 15, 11, 12, 15, 12, 24);
        shape(shade, 7, 20, 7, 11, 11, 6, 16, 4, 22, 6, 15, 7, 10, 13);
        rect(10, 7, 3, 1, key);
        rect(8, 10, 1, 6, key);
        rect(13, 15, 11, 1, '#274464');
        rect(14, 18, 4, 1, '#397082');
        rect(20, 18, 4, 1, '#397082');
        rect(11, 17, 2, 4, key);
        rect(10, 21, 2, 1, key);
      } else if (nadia || elena) {
        shape(
          elena ? '#572838' : '#513266',
          5,
          26,
          5,
          11,
          10,
          5,
          16,
          2,
          21,
          4,
          25,
          10,
          19,
          8,
          13,
          14,
          10,
          26,
        );
        rect(10, 7, 5, 1, key);
        rect(8, 9, 2, 3, key);
        rect(9, 17, 1, 5, key);
        if (nadia) {
          rect(4, 4, 7, 6, ink);
          rect(5, 4, 4, 1, key);
        }
      } else {
        shape(
          ink,
          7,
          10,
          10,
          3,
          12,
          4,
          17,
          1,
          16,
          3,
          23,
          3,
          27,
          7,
          25,
          7,
          26,
          13,
          21,
          9,
          19,
          12,
          18,
          10,
          12,
          14,
          10,
          19,
        );
        rect(9, 8, 2, 11, shade);
        rect(8, 14, 4, 7, key);
        rect(9, 15, 3, 5, ink);
        rect(13, 15, 11, 1, key);
        rect(15, 16, 3, 1, key);
      }
      shape(shade, 0, 32, 4, 28, 11, 25, 15, 29, 21, 30, 24, 26, 31, 32);
      rect(6, 27, 4, 1, key);
      rect(11, 26, 2, 1, key);
    }
    rect(0, 0, 5, 1, key);
    rect(0, 0, 1, 5, key);
    rect(27, 31, 5, 1, key);
    rect(31, 27, 1, 5, key);
  });
}

// The inspection view and card thumbnails use the same low-resolution negatives.
export function evidencePhoto(u: SceneUI, x: number, y: number, w: number, h: number, lobby: boolean) {
  u.paint(x, y, w, h, (c, W, H) => {
    c.fillStyle = '#101321';
    c.fillRect(0, 0, W, H);
    const scale = Math.min(W / 128, H / 54);
    c.translate(Math.round((W - 128 * scale) / 2), Math.round((H - 54 * scale) / 2));
    c.scale(scale, scale);
    const block = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const ink = '#0f1726',
      cream = '#eee0cd',
      white = '#e1faf0';
    if (lobby) {
      // Camera 04. Cold light from the vending machine falls across the lobby.
      block(0, 0, 128, 54, '#425665');
      for (let i = 0; i < 128; i += 19) {
        block(i, 0, 1, 39, '#354554');
        block(i + 1, 0, 1, 39, '#687578');
      }
      block(0, 35, 128, 5, '#273445');
      block(0, 40, 128, 14, '#536675');
      for (let i = 0; i < 128; i += 16) block(i, 40, 1, 14, '#344856');
      for (const row of [42, 46, 52]) block(0, row, 128, 1, '#344856');
      block(90, 2, 34, 38, ink);
      block(92, 4, 30, 36, '#748591');
      block(95, 5, 24, 35, '#364c58');
      block(106, 5, 1, 35, ink);
      block(108, 5, 2, 35, '#486172');
      block(94, 8, 26, 1, '#536572');
      block(85, 17, 3, 7, ink);
      block(86, 18, 1, 1, '#ffb490');
      block(101, 0, 12, 2, '#a6efcd');
      block(12, 2, 37, 42, ink);
      block(45, 4, 4, 38, '#1b2430');
      block(14, 4, 30, 37, '#244052');
      block(15, 5, 28, 4, white);
      block(16, 6, 16, 2, '#56aeba');
      block(15, 10, 22, 22, ink);
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 5; i++) {
          const sx = 16 + i * 4,
            sy = 11 + j * 7;
          block(sx, sy, 3, 5, ['#f2a483', '#62b9ce', '#afd2bf', '#fadb96'][(j * 3 + i) % 4]!);
          block(sx, sy, 3, 1, white);
          block(sx, sy + 3, 2, 1, '#24344466');
        }
        block(16, 16 + j * 7, 20, 1, '#9ccfcd');
      }
      block(39, 14, 4, 8, ink);
      block(40, 15, 2, 2, '#7dffbe');
      block(40, 19, 2, 1, cream);
      block(18, 34, 18, 5, ink);
      block(18, 34, 18, 1, '#b3d0c9');
      block(20, 44, 21, 6, '#a6e2fc26');
      block(21, 46, 16, 1, '#a6e2fc2f');
      const light = c.createRadialGradient(36, 16, 0, 36, 16, 48);
      light.addColorStop(0, '#abfbff55');
      light.addColorStop(1, '#abfbff00');
      c.fillStyle = light;
      c.fillRect(0, 0, 88, 54);

      // Maya faces the camera, with a lit phone and two takeaway cups.
      block(56, 47, 26, 2, '#1a283c88');
      block(61, 49, 26, 1, '#1a283c66');
      block(61, 29, 5, 17, ink);
      block(69, 29, 5, 18, ink);
      block(59, 46, 7, 2, ink);
      block(69, 46, 7, 2, ink);
      block(60, 33, 1, 12, '#638095');
      block(68, 34, 1, 10, '#41596a');
      block(60, 10, 14, 16, ink);
      block(62, 8, 10, 3, ink);
      block(73, 12, 4, 10, ink);
      block(76, 15, 2, 7, '#162336');
      block(62, 12, 9, 7, '#d7a584');
      block(64, 18, 6, 3, '#9c7069');
      block(62, 11, 5, 2, ink);
      block(61, 12, 3, 3, ink);
      block(62, 14, 9, 1, ink);
      block(63, 15, 2, 1, white);
      block(68, 15, 2, 1, white);
      block(60, 11, 1, 9, '#83deef');
      block(62, 9, 4, 1, '#77c3d6');
      block(58, 21, 17, 8, ink);
      block(59, 27, 16, 9, ink);
      block(60, 22, 12, 12, '#2d4056');
      block(63, 22, 6, 9, '#8ca4b0');
      block(66, 23, 1, 9, ink);
      block(59, 21, 4, 1, '#acdce4');
      block(56, 25, 5, 4, '#486074');
      block(54, 24, 3, 3, '#f5c99d');
      block(52, 19, 4, 7, ink);
      block(53, 20, 2, 5, '#82edff');
      block(74, 25, 7, 4, ink);
      block(78, 24, 3, 4, '#c38c77');
      for (const sx of [76, 81]) {
        block(sx, 21, 4, 5, cream);
        block(sx, 23, 4, 2, '#ac7556');
        block(sx - 1, 20, 6, 1, white);
      }
      block(0, 0, 128, 3, '#12182ac0');
      block(0, 51, 128, 3, '#12182ac0');
      block(119, 5, 3, 3, '#ff593d');
      for (let row = 0; row < 54; row += 2) block(0, row, 128, 1, '#0e203441');
    } else if (u.n.data.choices.signal === 'quiet') {
      block(0, 0, 128, 54, '#372835');
      for (let i = 0; i < 8; i++) block(0, i * 8, 128, 1, '#281e27');
      block(26, 6, 82, 47, '#18131d');
      block(23, 3, 82, 47, '#edc99d');
      block(29, 3, 1, 47, '#c27b68');
      block(23, 7, 82, 1, '#84646755');
      for (let i = 0; i < 6; i++) block(23, 13 + i * 6, 82, 1, '#84646755');
      for (let i = 0; i < 54; i++) block(35 + i, 21 + ((i * 31) % 5), 1, i % 4 === 0 ? 1 : 3, '#462838');
      block(44, 30, 40, 1, '#ae4f42');
      block(35, 4, 14, 3, '#bd986acc');
    } else {
      // Faded instant print from before Clara disappeared.
      block(0, 0, 128, 54, cream);
      for (let i = 0; i < 11; i++)
        block(
          3,
          3 + i * 4,
          122,
          4,
          [
            '#574566',
            '#7f506b',
            '#aa5e6f',
            '#d27173',
            '#ec8671',
            '#ffb073',
            '#fec68b',
            '#ffd89c',
            '#fca977',
            '#ea815f',
            '#844859',
          ][i]!,
        );
      block(86, 12, 14, 18, '#ffde99');
      block(84, 15, 18, 12, '#ffde99');
      for (let i = 0; i < 16; i++) {
        const height = 6 + ((i * 17) % 12);
        block(3 + i * 7, 47 - height, 8, height, '#59344e');
        block(5 + i * 7, 49 - height, 2, 2, '#ee9867');
      }
      block(3, 37, 122, 2, '#321d36');
      for (let i = 0; i < 13; i++) block(3 + i * 10, 39, 2, 8, '#321d36');
      block(44, 18, 14, 20, '#2e1e35');
      block(47, 15, 10, 5, '#39243e');
      block(56, 19, 4, 9, '#ffbf8f');
      block(59, 23, 2, 2, '#ffbf8f');
      block(45, 23, 10, 9, '#382039');
      block(37, 27, 11, 4, '#382039');
      block(32, 26, 9, 2, '#382039');
      block(42, 32, 18, 15, '#2f223d');
      block(39, 39, 24, 8, '#2f223d');
      block(44, 29, 17, 4, '#be3d40');
      block(57, 32, 3, 10, '#f45338');
      block(55, 16, 3, 1, '#ffbc74');
      block(59, 29, 2, 3, '#ff9b59');
      block(3, 3, 122, 44, '#ffa46514');
    }
  });
}
