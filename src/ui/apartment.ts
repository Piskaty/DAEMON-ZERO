import type { NightShift } from '../game/night';
import { home } from '../world/story';

// Paint static layers once. Rain and passing light only touch the small scene canvas.
export function createApartment(night: NightShift) {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 106;
  const ctx = canvas.getContext('2d')!;
  const W = 360,
    H = 106;
  const surface = () => {
    const o = document.createElement('canvas');
    o.width = W;
    o.height = H;
    return o;
  };
  const room = surface(),
    town = surface();
  let g = town.getContext('2d')!,
    seed = 417;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const box = (x: number, y: number, w: number, h: number, c: string | CanvasGradient) => {
    g.fillStyle = c;
    g.fillRect(Math.floor(x), Math.floor(y), w, h);
  };
  function line(x: number, y: number, a: number, b: number, c: string) {
    const n = Math.max(Math.abs(x - a), Math.abs(y - b), 1);
    for (let i = 0; i <= n; i++)
      box(Math.round(x + ((a - x) * i) / n), Math.round(y + ((b - y) * i) / n), 1, 1, c);
  }
  function poly(p: [number, number][], c: string) {
    const ys = p.map((pt) => pt[1]);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const spans: number[] = [];
      for (let j = 0; j < p.length; j++) {
        const [ax, ay] = p[j]!,
          [bx, by] = p[(j + 1) % p.length]!;
        if (ay > y !== by > y) spans.push(Math.round(ax + ((bx - ax) * (y - ay)) / (by - ay)));
      }
      spans.sort((a, b) => a - b);
      for (let j = 0; j < spans.length; j += 2) box(spans[j]!, y, spans[j + 1]! - spans[j]!, 1, c);
    }
  }
  function glow(x: number, y: number, r: number, c: string) {
    let b = g.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, c);
    b.addColorStop(1, c.slice(0, 7) + '00');
    box(x - r, y - r, r * 2, r * 2, b);
  }
  function sign(x: number, y: number, text: string, color: string) {
    const letters: Record<string, string> = {
      L: '888888f',
      A: '699f999',
      U: '9999996',
      N: '9ddbb99',
      D: 'e99999e',
      R: 'e99ea99',
      Y: '9996222',
    };
    for (const ch of text) {
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 4; j++)
          if (parseInt(letters[ch]![i]!, 16) & (8 >> j)) box(x + j, y + i, 1, 1, color);
      x += 6;
    }
  }
  const dark = '#080913',
    shadow = '#111221';
  function skyline() {
    const sky = g.createLinearGradient(0, 0, 0, 90);
    sky.addColorStop(0, '#1c3556');
    sky.addColorStop(0.7, '#6a93ad');
    sky.addColorStop(1, '#be928e');
    box(0, 0, W, H, sky);
    glow(75, 48, 55, '#8dc6df80');
    for (let i = 0; i < 65; i++) box(rnd() * 230, rnd() * 52, 2 + Math.floor(rnd() * 40), 1, '#a1ceec0d');
    for (let layer = 0; layer < 3; layer++) {
      let x = -5;
      while (x < 255) {
        let w = 7 + Math.floor(rnd() * (10 + layer * 7)),
          y = Math.floor(7 + layer * 19 + rnd() * 40);
        const face = ['#365375', '#243956', '#172339'][layer]!,
          side = ['#395b7b', '#2d4961', '#21324a'][layer]!;
        box(x, y, w, 106 - y, face);
        box(x, y, Math.ceil(w / 4), 106 - y, side);
        if (rnd() < 0.6) box(x + 2, y - 3, Math.floor(w * 0.5), 3, face);
        if (rnd() < 0.5) {
          box(x + 4, y - 8, 1, 9, face);
          box(x + 4, y - 8, 1, 1, '#ff8368');
        }
        for (let i = x + 2; i < x + w - 2; i += 4)
          for (let j = y + 3; j < 88; j += 5) {
            const v = rnd();
            if (v < 0.6) box(i, j, 2, 2, v < 0.044 ? '#f8bc92' : v < 0.2 ? '#8acbdd' : '#89aacf3a');
          }
        x += w + Math.floor(rnd() * 4);
      }
    }
    box(149, 17, 22, 82, '#1d334e');
    box(151, 13, 16, 5, '#1d334e');
    box(155, 0, 1, 15, '#192942');
    box(150, 18, 1, 34, '#87d6e7');
    box(155, 1, 1, 2, '#ff7056');
    for (let i = 20; i < 70; i += 4) box(154, i, 16, 1, rnd() < 0.75 ? '#527b92' : '#78bbcc');
    box(34, 43, 78, 53, '#262131');
    box(30, 41, 84, 3, '#151826');
    box(32, 40, 82, 1, '#6789a7');
    box(37, 34, 11, 7, '#253144');
    for (let i = 0; i < 5; i++) box(35 + i * 16, 46, 12, 10, '#191826');
    box(34, 57, 79, 15, '#120e1c');
    box(33, 57, 81, 1, '#c24b4c');
    box(33, 71, 81, 1, '#ff6c48');
    glow(81, 64, 43, '#ff452966');
    sign(61, 61, 'LAUNDRY', '#ffab7b');
    box(34, 63, 22, 1, '#ff7041');
    box(105, 63, 8, 1, '#ff7041');
    box(34, 66, 21, 1, '#a93932');
    box(105, 66, 8, 1, '#a93932');
    for (let x = 39; x < 111; x += 13) {
      box(x, 74, 11, 13, '#c57260');
      box(x, 74, 11, 1, '#ffcc8f');
      box(x + 1, 79, 9, 9, '#ffac72');
      box(x + 3, 80, 5, 6, '#623640');
      box(x + 2, 81, 7, 4, '#623640');
    }
    for (let i = 0; i < 4; i++) {
      for (let x = 0; x < 255; x++)
        box(x, Math.floor(4 + i * 4 + Math.sin(x * 0.019 + i * 0.12) * (26 - i * 2)), 1, 1, '#0e1223');
    }
    box(118, 5, 3, 95, '#131827');
    box(109, 12, 23, 2, '#151929');
    for (let i = 0; i < 3; i++) box(112 + i * 7, 9, 2, 4, '#12162a');
    for (let i = 0; i < 170; i++) {
      let x = Math.floor(rnd() * 245),
        y = Math.floor(rnd() * 87);
      box(x, y, 1, 1 + Math.floor(rnd() * 3), '#89caff38');
    }
  }
  function interior(up: boolean, brightness: number, blinds: number, lamp: boolean) {
    seed = 2743;
    g = room.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    const light = up ? '#77dcf9' : '#ff8454',
      mid = up ? '#28658d' : '#983625';
    box(0, 0, 12, H, dark);
    box(228, 0, 132, H, '#151321');
    box(0, 87, 240, 20, dark);
    box(34, 0, 6, 89, dark);
    box(39, 0, 1, 88, '#34425a');
    box(134, 0, 6, 90, dark);
    box(139, 0, 1, 88, '#34425a');
    box(213, 0, 15, 89, dark);
    box(212, 0, 1, 88, '#40526c');
    box(12, 0, 210, 4, dark);
    box(0, 84, 228, 3, '#182035');
    box(12, 84, 192, 1, '#607589');
    for (let i = 0; i < 4 + Math.round(12 * blinds); i++) {
      box(7, 3 + i * 5, 210, blinds === 1 ? 5 : 3, '#0a0c19e6');
      box(9, 5 + i * 5, 207, 1, '#243047');
    }
    // The string lights and shelf share the 3D room's dimmer. Draw them
    // on the cached room layer so neither the city nor the CRT is tinted.
    g.globalAlpha = brightness;
    for (let i = 0; i < 7; i++) {
      const x = 20 + i * 31,
        y = 11 + (i % 3);
      glow(x, y, 14, '#ff782950');
      box(x, y, 2, 3, '#ffb465');
      box(x, y, 1, 2, '#fff2c7');
    }
    g.globalAlpha = 1;
    box(46, 8, 1, 39, '#080c18');
    box(45, 46, 3, 4, dark);
    box(8, 3, 11, 83, shadow);
    box(12, 0, 3, 83, dark);
    box(241, 6, 37, 34, dark);
    box(243, 8, 33, 30, '#30243a');
    poly(
      [
        [243, 32],
        [252, 22],
        [258, 27],
        [265, 17],
        [276, 30],
        [276, 38],
        [243, 38],
      ],
      '#161626',
    );
    box(250, 14, 4, 4, '#b56350');
    box(287, 16, 70, 4, dark);
    for (let x = 290; x < 350; x += 5) {
      let h = 6 + Math.floor(rnd() * 11);
      box(x, 16 - h, 4, h, ['#302132', '#211c31', '#412638', '#12121e'][Math.floor(rnd() * 4)]!);
      box(x, 14, 4, 1, '#664051');
    }
    box(228, 0, 132, 85, 'rgba(3,6,14,' + 0.73 * (1 - brightness) + ')');
    glow(
      312,
      18,
      46,
      '#ff7829' +
        Math.round(47 * brightness)
          .toString(16)
          .padStart(2, '0'),
    );
    for (let i = 0; i < 12; i++) {
      let x = 18 + Math.floor(rnd() * 37),
        y = 43 + Math.floor(rnd() * 25);
      line(32, 77, x, y, dark);
      let d = x > 32 ? 1 : -1;
      poly(
        [
          [x, y],
          [x + 5 * d, y - 3],
          [x + 10 * d, y - 2],
          [x + 4 * d, y + 1],
          [x, y + 4],
        ],
        '#0c1523',
      );
    }
    poly(
      [
        [19, 69],
        [44, 69],
        [41, 84],
        [23, 84],
      ],
      dark,
    );
    box(19, 69, 25, 2, '#302837');
    box(19, 69, 9, 1, '#fe9a6d');
    box(148, 85, 212, 21, '#060810');
    box(139, 83, 221, 4, '#302436');
    box(142, 84, 151, 1, mid);
    glow(220, 59, 68, up ? '#219deb55' : '#f64a2038');
    function monitor(x: number, y: number, w: number, h: number, on: boolean, warm: boolean) {
      box(x + (w >> 1) - 3, y + h, 6, 8, dark);
      box(x + (w >> 1) - 10, y + h + 6, 21, 2, dark);
      box(x, y, w, h, dark);
      box(x + 2, y + 2, w - 4, h - 4, on ? (warm ? '#391b24' : '#0e2d45') : '#181622');
      box(x + 2, y + 2, w - 4, 1, on ? (warm ? '#fc7040' : '#70cef2') : '#2a2333');
      if (!on) return;
      for (let j = 0; j < 10; j++) {
        let o = 4 + (j % 4) + Math.floor(rnd() * 4),
          n = 3 + Math.floor(rnd() * (w * 0.42));
        box(
          x + o,
          y + 5 + j * 2,
          n,
          1,
          warm ? (j % 3 ? '#fb7843' : '#fcbb7d') : j % 3 ? '#5abbdf' : '#8de6da',
        );
        if (j % 2) box(x + o + n + 1, y + 5 + j * 2, 4, 1, '#db9570');
      }
      box(x + w - 6, y + h - 2, 2, 1, warm ? '#ff7850' : '#82edfc');
    }
    monitor(168, 49, 44, 27, up, false);
    monitor(214, 44, 57, 32, true, !up);
    box(165, 84, 49, 1, up ? '#65daf1' : '#41303c');
    const mug = night.op >= 9 ? 12 : 0;
    g.save();
    g.translate(-mug, 0);
    box(146, 74, 10, 9, '#1a1424');
    box(146, 74, 10, 1, '#f1956f');
    box(156, 76, 3, 5, '#261e31');
    box(156, 77, 2, 3, '#655065');
    g.restore();
    for (let i = 0; i < 3; i++) {
      box(180 + i * 5, 80, 4, 3, dark);
      box(181 + i * 5, 81, 2, 1, up ? '#7cedfa' : '#591e26');
    }
    box(302, 77, 19, 6, dark);
    box(302, 77, 19, 1, '#996957');
    line(311, 76, 332, 42, dark);
    line(313, 76, 334, 42, dark);
    line(332, 42, 313, 28, dark);
    line(334, 42, 313, 26, dark);
    poly(
      [
        [309, 25],
        [317, 25],
        [321, 37],
        [300, 37],
      ],
      dark,
    );
    if (lamp) {
      box(301, 37, 19, 2, '#ff915d');
      glow(310, 44, 40, '#ff652254');
      box(305, 39, 11, 1, '#ffd68a');
    }
    box(332, 60, 21, 23, dark);
    box(333, 62, 18, 1, '#302439');
    box(335, 65, 4, 1, '#ee6732');
    for (let i = 0; i < 4; i++) box(335, 72 + i * 2, 13, 1, '#302539');
    poly(
      [
        [258, 59],
        [271, 59],
        [275, 69],
        [285, 74],
        [294, 86],
        [283, 101],
        [230, 94],
        [218, 82],
        [236, 77],
        [243, 70],
        [254, 67],
      ],
      '#141324',
    );
    poly(
      [
        [247, 68],
        [258, 66],
        [253, 70],
        [246, 74],
        [237, 81],
        [218, 82],
        [222, 80],
        [234, 78],
      ],
      mid,
    );
    poly(
      [
        [252, 42],
        [260, 35],
        [272, 34],
        [279, 40],
        [281, 49],
        [276, 63],
        [270, 67],
        [256, 64],
        [252, 56],
        [249, 55],
        [251, 51],
      ],
      '#100f1c',
    );
    poly(
      [
        [250, 49],
        [247, 52],
        [249, 46],
        [247, 47],
        [252, 39],
        [251, 36],
        [256, 38],
        [263, 32],
        [262, 35],
        [273, 33],
        [279, 38],
        [285, 38],
        [282, 41],
        [286, 46],
        [282, 45],
        [283, 54],
        [277, 60],
        [267, 53],
        [254, 46],
      ],
      '#090a14',
    );
    line(250, 45, 255, 39, mid);
    line(249, 52, 252, 48, light);
    line(251, 55, 254, 61, mid);
    box(251, 52, 8, 1, light);
    box(252, 53, 4, 2, mid);
    box(254, 61, 5, 1, mid);
    poly(
      [
        [261, 35],
        [268, 34],
        [276, 37],
        [280, 44],
        [277, 48],
        [274, 40],
        [266, 36],
      ],
      '#383044',
    );
    box(268, 47, 10, 11, '#211d31');
    box(269, 46, 7, 1, '#56404f');
    box(269, 50, 2, 6, mid);
    line(277, 37, 280, 42, '#e0774b');
    line(280, 42, 280, 49, '#7b3b32');
    poly(
      [
        [258, 69],
        [267, 64],
        [294, 64],
        [300, 68],
        [302, 79],
        [297, 103],
        [249, 106],
        [253, 83],
      ],
      '#080914',
    );
    line(258, 69, 267, 64, '#3a3346');
    box(267, 64, 27, 1, '#46303d');
    line(295, 65, 300, 70, '#984d37');
    box(260, 72, 33, 2, '#171523');
    box(260, 76, 24, 1, '#171523');
    for (let i = 0; i < 850; i++) box(rnd() * W, rnd() * H, 1, 1, '#c5dafa09');
  }
  skyline();
  if (night.op >= 16 && night.story) glow(74, 38, 122, '#ffb17c90');
  const drops = Array.from({ length: 148 }, () => ({
    x: rnd() * 236,
    y: rnd() * 91,
    v: 0.012 + rnd() * 0.025,
  }));
  let last = -100;
  const up = !night.offline && ![12, 17].includes(night.op);
  let previous = '';
  function draw(t: number) {
    const { roomLight, blinds, lamp } = home(night);
    const key = [roomLight, blinds, lamp].join();
    const changed = key !== previous;
    if (changed) {
      previous = key;
      interior(up, roomLight / 100, blinds, lamp);
    }
    if (changed || t - last >= 55 || t < last) {
      last = t;
      g = ctx;
      ctx.drawImage(town, 0, 0);
      for (const { x, y, v } of drops) {
        const h = Math.floor((y + t * v) % 94);
        box(x - h * 0.13, h, 1, Math.floor(v * 102), '#abe0fc55');
      }
      const car = Math.floor((t / 48) % 340) - 60;
      glow(car, 83, 22, '#ffdd9c70');
      box(car - 15, 80, 17, 5, dark);
      box(car - 11, 78, 10, 3, dark);
      box(car - 14, 81, 2, 2, '#e34540');
      box(car, 81, 3, 2, '#ffe9b3');
      if (night.game.defense.trace >= 40) {
        const x = 70 + Math.sin(t / 980) * 45;
        glow(x, 77, 75, '#357dffaa');
        glow(x + 45, 79, 67, '#ff254388');
      }
      if (t % 9000 > 8650) box(33, 58, 80, 13, '#170911aa');
      ctx.drawImage(room, 0, 0);
      // Warm coffee, a vibrating phone, the light under the drawer.
      if (night.op < 9)
        for (let i = 0; i < 13; i++) box(150 + Math.sin(i * 0.62 + t / 520), 73 - i, 1, 1, '#e4f6ff4a');
      const offset = night.incoming && t % 2000 < 550 ? Math.floor(Math.sin(t / 32) * 1.6) : 0;
      box(311 + offset, 80, 14, 4, dark);
      box(312 + offset, 80, 12, 2, night.incoming ? '#75e4ff' : '#473f54');
      if (night.incoming) glow(318, 80, 15, '#2fb7ff85');
      if (night.op >= 9 && night.story) {
        box(147, 92, 44, 1, '#372835');
        box(147, 99, 44, 1, '#372835');
        box(165, 95, 9, 1, night.data.choices.drawer ? '#442733' : '#ffb577');
        if (!night.data.choices.drawer) glow(170, 96, 10, '#ff4c2255');
      }
      if (!up || night.op === 9) {
        const length = Math.floor((t / 180) % 19);
        box(218, 66, length, 1, '#ff885d');
        box(219 + length, 65, 1, 2, '#efcca5');
      }
      if (night.knock) glow(357, 64, 28, '#ff954777');
    }
    return canvas;
  }
  return draw;
}
