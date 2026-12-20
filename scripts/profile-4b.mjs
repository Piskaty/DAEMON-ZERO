// Run after npm run build. A disposable browser context never touches a player's save.
// PLAYWRIGHT_CORE may point at an existing installation. No runtime dependency.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { preview } from 'vite';

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const root = resolve(process.env.APARTMENT_DIST || 'dist');
const output = resolve('coverage', 'lumen-4b', new Date().toISOString().replaceAll(':', '-'));
const views = {
  desk: [[0.777, 1.58, -0.859], 0.70, -0.26],
  window: [[-0.25, 1.5, -2.16], 0.14, -0.08],
  turn: [[-0.695, 1.52, 0.607], 0.41, -0.09],
  room: [[-0.695, 1.52, 0.607], 0.487, -0.055],
  kitchen: [[-2.65, 1.49, 0.38], -1.6, -0.42],
};
const frames = Number(process.env.FRAMES || 240);
if (!Number.isInteger(frames) || frames < 60) throw Error('Use at least 60 frames');
const viewport = { width: 1964, height: 1670 };
const issues = [];
const warnings = [];
const limits = { worldMs: 8.5, postMs: 7.5, cpuMs: 1 };
const result = { frames, viewport, limits, views: {}, issues, warnings };

function percentiles(values) {
  const valid = values.filter(Number.isFinite).sort((a, b) => a - b);
  const at = (p) => valid.length ? +valid[Math.ceil(valid.length * p) - 1].toFixed(3) : null;
  return { median: at(0.5), p95: at(0.95), max: at(1) };
}

function summarize(rows) {
  const stats = { fps: +(1000 * frames / rows.reduce((t, v) => t + v.ms, 0)).toFixed(1) };
  for (const key of ['ms', 'worldMs', 'postMs', 'tuiMs', 'cpuMs', 'drawCalls'])
    stats[key] = percentiles(rows.map((v) => v[key]));
  return stats;
}

await mkdir(output, { recursive: true });
const server = await preview({
  configFile: false, build: { outDir: root }, preview: { host: '127.0.0.1', open: false },
});
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'msedge' }),
    args: ['--enable-webgl', '--enable-gpu', '--disable-background-networking'],
  });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (err) => issues.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || /INVALID_|GL_INVALID/.test(msg.text())) issues.push(msg.text());
    else if (msg.type() === 'warning') warnings.push(msg.text());
  });
  // Expose the camera only in this page's response. Fail closed if bundling
  // changes the debug handle. No extra entry point in a shipped build.
  await page.route('**/assets/index-*.js', async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    const key = 'window.__DAEMON_ZERO__={';
    if (!code.includes(key)) issues.push('Missing production debug handle');
    await route.fulfill({ response, body: code.replace(key, 'window.qa4b=this,' + key) });
  });
  await page.goto(server.resolvedUrls.local[0] + '?touch=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.qa4b?.world.gpu?.terminal.w);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.body.dataset.scene === 'room');
  await page.keyboard.press('F9');
  await page.waitForFunction(() => window.__DAEMON_ZERO__.getProfile().frame > 15);
  result.info = await page.evaluate(() => {
    const world = window.qa4b.world, gl = world.gpu.g;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const update = world.update.bind(world);
    world.update = (...args) => {
      const shot = window.shot4b;
      if (!shot) return update(...args);
      const time = shot.frame++ / 60;
      const pose = shot.pose;
      if (shot.name === 'turn') pose.yaw = 0.4 + 1.32 * Math.sin(time * 1.72);
      world.pose = pose;
      Object.assign(world.s, { seed: 1830, time: 2.2 + time, rail: 7 + time, antialias: 'fxaa', blinds: 0 });
      const value = update(...args);
      world.f.pose = pose;
      world.f.scale = 1;
      return value;
    };
    return {
      renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      backend: window.__DAEMON_ZERO__.getBackend(),
      prepared: world.gpu.prepared,
    };
  });
  const worker = /^worker (\d+) ms$/.exec(result.info.prepared);
  if (!worker || Number(worker[1]) > 450) issues.push(result.info.prepared);
  if (/swiftshader|llvmpipe/i.test(result.info.renderer)) issues.push('Software rendering');
  console.log(result.info);
  for (const [name, [eye, yaw, pitch]] of Object.entries(views)) {
    const { rows, hud, error } = await page.evaluate(async (shot) => {
      window.shot4b = shot;
      const rows = [];
      let last = 0, id = 0;
      for (let i = 0; i < shot.count + 36; i++) {
        const now = await new Promise(requestAnimationFrame);
        const sample = window.__DAEMON_ZERO__.getProfile();
        if (i >= 36) rows.push({ ms: now - last, ...(sample.frame > id ? sample : {}) });
        id = sample.frame;
        last = now;
      }
      const world = window.qa4b.world;
      return { rows, hud: world.perf, error: world.gpu.g.getError() };
    }, { name, pose: { eye, yaw, pitch }, count: frames, frame: 0 });
    const stats = summarize(rows);
    const samples = rows.filter((row) => row.frame);
    if (error) issues.push(name + ' WebGL error ' + error);
    if (samples.length < 0.95 * frames) issues.push(name + ' only ' + samples.length + '/' + frames + ' fresh samples');
    if (samples.some((row) => !row.supported || row.worldMs == null || row.postMs == null))
      issues.push(name + ' missing GPU measurements');
    if (samples.some((row) => row.scale !== 1 || row.width !== viewport.width ||
      row.height !== viewport.height || row.aa !== 'fxaa')) issues.push(name + ' resolution or AA mismatch');
    if (stats.fps < 60 || stats.ms.p95 > 16.9 || stats.ms.max >= 25) issues.push(name + ' cadence');
    if (stats.drawCalls.max == null || stats.drawCalls.max > 28) issues.push(name + ' draws');
    for (const [key, limit] of Object.entries(limits)) {
      if (stats[key].median == null || stats[key].median > limit) issues.push(name + ' ' + key + ' median');
      else if (stats[key].p95 > limit) issues.push(name + ' ' + key + ' p95');
    }
    result.views[name] = { stats, samples: samples.length, glError: error, hud, rows };
    console.log(name, stats);
    await page.screenshot({ path: join(output, name + '.jpg'), quality: 94 });
  }
  if (issues.length) {
    console.error('Unmet checks', issues);
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  await server.close();
  await writeFile(join(output, 'profile.json'), JSON.stringify(result, null, 2));
  console.log(output);
}
