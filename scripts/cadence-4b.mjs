// After bun run build, run node scripts/cadence-4b.mjs on a 60 Hz target.
// Default uses the live inputs and adaptive scaler. Add --views to drive the
// camera at full scene scale. Use profile-4b.mjs for separate F9 timings.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const scripted = process.argv.includes('--views');
const viewport = { width: Number(process.env.WIDTH || 1964), height: Number(process.env.HEIGHT || 1670) };
const deviceScaleFactor = Number(process.env.DPR || 1);
const pixels = {width: viewport.width * deviceScaleFactor, height: viewport.height * deviceScaleFactor};
const frames = Number(process.env.FRAMES || 240);
if (![pixels.width, pixels.height, frames].every(n => Number.isInteger(n) && n > 0) || frames < 60)
  throw Error('Use integer pixel dimensions and at least 60 frames');
const output = resolve('coverage', 'cadence-4b', new Date().toISOString().replaceAll(':', '-'));
const result = { viewport, deviceScaleFactor, pixels, issues: [] };
const views = {
  desk: [[0.777, 1.58, -0.859], 0.70, -0.26],
  window: [[-0.25, 1.5, -2.16], 0.14, -0.08],
  turn: [[-0.695, 1.52, 0.607], 0.41, -0.09],
  room: [[-0.695, 1.52, 0.607], 0.487, -0.055],
  kitchen: [[-2.65, 1.49, 0.38], -1.6, -0.42],
  seat: [[1.438, 1.235, -1.139], 0.51, -0.135],
  counter: [[-2.98, 1.22, 0.84], -1.6, -0.3],
  train: [[-0.18, 1.51, -2.36], 0.37, -0.26],
  flash: [[-1.54, 1.39, 1.52], 0.5, -0.05],
  cat: [[-0.16, 0.91, -2.28], 0.048, -0.37],
  catTrain: [[-0.155, 0.81, -2.215], 0.09, -0.22],
  catTurn: [[0.21, 0.78, -2.442], -0.88, -0.19],
  blinds: [[-0.72, 1.59, 0.48], 0.23, 0.1],
  floor: [[-0.53, 0.61, 0.29], 0.81, -0.45],
  back: [[0.16, 1.39, -1.57], -2.91, -0.25],
  sweep: [[-0.6, 1.45, 0.31], 0.53, -0.21],
  walk: [[-1.6, 1.6, 1.25], -0.56, -0.14],
  hall: [[0, 1.527, 0], 0.06, -0.087],
};
const selection = process.env.VIEWS ? process.env.VIEWS.split(',') : Object.keys(views);
if (scripted && selection.some(name => !Object.hasOwn(views, name))) throw Error('Unknown view in VIEWS');

function summarize(intervals, name) {
  const sorted = [...intervals].sort((a, b) => a - b);
  const frames = sorted.length;
  const fps = 1000 * frames / sorted.reduce((sum, t) => sum + t, 0);
  const p95 = sorted[Math.ceil(frames * .95) - 1];
  const max = sorted.at(-1);
  if (!frames || fps < 59.95 || p95 > 16.9 || max >= 25) result.issues.push(name + ' cadence');
  const stats = { frames, fps, p95, max, missed: sorted.filter(t => t >= 25).length };
  console.log(name, stats);
  return stats;
}

async function measureViews(page) {
  result.frames = frames;
  result.views = {};
  result.info = await page.evaluate(({ width, height }) => {
    const world = window.qa4b.world, gpu = world.gpu, gl = gpu.g;
    const update = world.update.bind(world), draw = gpu.draw.bind(gpu);
    gpu.draw = (...args) => {
      const value = draw(...args);
      const shot = window.shot4b;
      if (shot) {
        shot.draws++;
        const hall = shot.name === 'hall', square = Math.min(width, height);
        if (gpu.sceneScale !== 1 || gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height ||
          gpu.scene.w !== (hall ? square : width) || gpu.scene.h !== (hall ? square : height) ||
          world.s.antialias !== 'fxaa' || window.__DAEMON_ZERO__.getProfile().enabled) shot.invalid = true;
      }
      return value;
    };
    world.update = (...args) => {
      const shot = window.shot4b;
      if (!shot) return update(...args);
      const { name, pose } = shot, time = shot.frame++ / 60;
      if (name === 'turn') pose.yaw = .4 + 1.32 * Math.sin(time * 1.72);
      if (name === 'sweep') {
        pose.yaw = time * 1.35;
        pose.pitch = .32 * Math.sin(time * 2.7) - .14;
      }
      if (name === 'walk') {
        pose.eye[0] = -1.1 + 1.35 * Math.sin(time * 1.48);
        pose.eye[2] = .75 + .46 * Math.sin(time * 1.28);
        pose.yaw = .21 + .92 * Math.sin(time * 1.48 + .92);
        pose.pitch = -.22 + .21 * Math.cos(time * 2.7);
      }
      world.pose = pose;
      Object.assign(world.s, {
        seed: name === 'flash' ? 308 : 1830, time: (name === 'flash' ? 12.61 : 2.2) + time,
        rail: (name === 'train' ? 1.5 : name === 'catTrain' ? 2.3 : name === 'catTurn' ? 13.9 : 7) + time,
        antialias: 'fxaa', blinds: name === 'blinds' ? 1 : 0,
      });
      const value = update(...args);
      Object.assign(world.f, { pose, scale: 1, slats: world.s.blinds, peek: name === 'hall' ? 1 : 0 });
      return value;
    };
    return { backend: window.__DAEMON_ZERO__.getBackend(), prepared: gpu.prepared };
  }, pixels);
  for (const [name, [eye, yaw, pitch]] of Object.entries(views)) {
    if (!selection.includes(name)) continue;
    const data = await page.evaluate(async shot => {
      window.shot4b = shot;
      const intervals = [];
      let last = 0, start = 0;
      for (let i = 0; i < shot.count + 36; i++) {
        const now = await new Promise(requestAnimationFrame);
        if (i === 35) start = shot.draws;
        if (i >= 36) intervals.push(now - last);
        last = now;
      }
      return { intervals, draws: shot.draws - start, glError: window.qa4b.world.gpu.g.getError(), invalid: shot.invalid };
    }, { name, pose: { eye, yaw, pitch }, count: result.frames, draws: 0, frame: 0, invalid: false });
    if (data.draws !== result.frames || data.glError || data.invalid) result.issues.push(name + ' invalid render');
    result.views[name] = { ...data, stats: summarize(data.intervals, name) };
  }
}

async function measureKeys(page) {
  const waitFrames = count => page.evaluate(async n => {
    for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
  }, count);
  await waitFrames(60);
  await page.evaluate(() => {
    const gl = document.querySelector('[data-testid="tui-canvas"]').getContext('webgl2');
    const rows = window.cadenceRows = [];
    window.action = 'idle';
    let last;
    function sample(now) {
      if (last !== undefined) {
        const { scale, aa, enabled } = window.__DAEMON_ZERO__.getProfile();
        rows.push({
          action: window.action, ms: now - last, scene: document.body.dataset.scene,
          width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, scale, aa, enabled,
        });
      }
      last = now;
      window.cadenceFrame = requestAnimationFrame(sample);
    }
    window.cadenceFrame = requestAnimationFrame(sample);
  });
  // Keep sampling through every input, including the first frame after a switch.
  await waitFrames(45);
  for (const [action, key, frames] of [
    ['walk', 'w', 30], ['turn', 'ArrowRight', 230], ['close blinds', 'q', 90],
    ['open blinds', 'q', 90], ['lamp off', 'l', 64], ['lamp on', 'l', 60],
    ['sit', 'F3', 168], ['stand', 'F3', 172], ['turn back', 'ArrowLeft', 228],
  ]) {
    await page.evaluate(label => { window.action = label; }, action);
    await page.keyboard.down(key);
    if (key === 'w') {
      for (let i = 0; i < frames / 2; i++) {
        await waitFrames(2);
        await page.keyboard.down(key);
      }
    } else await waitFrames(frames);
    await page.keyboard.up(key);
  }
  const rows = result.rows = await page.evaluate(() => {
    cancelAnimationFrame(window.cadenceFrame);
    return window.cadenceRows;
  });
  result.stats = summarize(rows.map(r => r.ms), 'keyboard');
  if (!rows.some(r => r.scene === 'desk') || rows.at(-1)?.scene !== 'room') result.issues.push('Incomplete desk transition');
  if (rows.some(r => r.enabled || r.scale !== 1 || r.aa !== 'fxaa' ||
    r.width !== pixels.width || r.height !== pixels.height)) result.issues.push('Render settings changed');
}

await mkdir(output, { recursive: true });
const server = await preview({
  configFile: false, build: { outDir: resolve(process.env.APARTMENT_DIST || 'dist') },
  preview: { host: '127.0.0.1', open: false },
});
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'msedge' }),
    args: ['--enable-webgl', '--enable-gpu', '--disable-background-networking'],
  });
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  page.on('pageerror', err => result.issues.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error' || /INVALID_|GL_INVALID/.test(msg.text())) result.issues.push(msg.text());
  });
  if (scripted) {
    // Limit camera control to this disposable page. The production API stays read-only.
    await page.route('**/assets/index-*.js', async route => {
      const response = await route.fetch();
      const code = await response.text(), key = 'window.__DAEMON_ZERO__={';
      if (!code.includes(key)) result.issues.push('Missing production debug handle');
      await route.fulfill({ response, body: code.replace(key, 'window.qa4b=this,' + key) });
    });
  }
  await page.goto(server.resolvedUrls.local[0] + '?touch=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DAEMON_ZERO__?.getProfile().scale > 0);
  if (scripted) await page.waitForFunction(() => window.qa4b?.world.gpu?.terminal.w);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.body.dataset.scene === 'room');
  result.renderer = await page.evaluate(() => {
    const gl = document.querySelector('[data-testid="tui-canvas"]').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  });
  console.log(result.renderer);
  if (!result.renderer || /swiftshader|llvmpipe/i.test(result.renderer)) result.issues.push('Hardware rendering unconfirmed');
  if (scripted) await measureViews(page);
  else await measureKeys(page);
  if (result.issues.length) console.log(result.issues);
  if (result.issues.length) process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
  await writeFile(join(output, scripted ? 'views.json' : 'cadence.json'), JSON.stringify(result, null, 2));
  console.log(output);
}
