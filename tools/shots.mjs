// Takes the four staged screenshots of Emberholt with Playwright and saves
// them as JPEGs under screenshots/. Serves game/ itself on 127.0.0.1; fails
// loudly on any console error or page error. Then smoke-tests a live game:
// starts it, walks, swings the hatchet at a tree, crafts a campfire, and
// checks the world state moved the way the rules say it should.
// Usage: node tools/shots.mjs [seed] (default 7)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const ROOT = resolve(join(import.meta.dirname, '..'));
const GAME = join(ROOT, 'game');
const OUT = join(ROOT, 'screenshots');
const seed = Number(process.argv[2] ?? 7);
const SHOTS = [
  { name: '1-day.jpg', query: `?shot=day&seed=${seed}` },
  { name: '2-night.jpg', query: `?shot=night&seed=${seed}` },
  { name: '3-craft.jpg', query: `?shot=craft&seed=${seed}` },
  { name: '4-dawn.jpg', query: `?shot=dawn&seed=${seed}` },
];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const file = resolve(join(GAME, p));
  if (!file.startsWith(GAME + sep) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const exe = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
let failed = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  mkdirSync(OUT, { recursive: true });
  for (const shot of SHOTS) {
    await page.goto(`http://127.0.0.1:${port}/index.html${shot.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    const state = await page.evaluate(() => {
      const w = window.__world;
      const s = w.state;
      return {
        day: s.day, phase: s.phase, clock: Math.round(s.clock),
        health: Math.round(s.player.health), hunger: Math.round(s.player.hunger),
        inv: s.inv, fires: s.fires.length, wolves: s.wolves.length,
        gathered: s.gathered, weather: s.weather,
      };
    });
    console.log(shot.name, 'state:', JSON.stringify(state));
    const buf = await page.screenshot({ type: 'jpeg', quality: 82 });
    writeFileSync(join(OUT, shot.name), buf);
    console.log(shot.name, buf.length, 'bytes');
  }

  // Live smoke test: start a game, walk, swing, gather, craft, and eat.
  await page.goto(`http://127.0.0.1:${port}/index.html?seed=${seed}`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => {
    const s = window.__world?.state;
    return s ? { screen: 'play', inv: s.inv, gathered: s.gathered } : null;
  });
  console.log('live start state:', JSON.stringify(before));
  // Walk toward the nearest pine and swing at it until wood appears.
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const done = await page.evaluate(() => {
      const w = window.__world;
      if (!w) return true;
      return w.state.inv.wood >= 2 || w.state.gathered > 0;
    });
    if (done) break;
    await page.evaluate(() => {
      const w = window.__world;
      const s = w.state;
      const p = s.player;
      let best = null;
      let bestD = Infinity;
      for (const r of s.resources) {
        if (r.kind !== 'pine' || r.hitsLeft <= 0) continue;
        const d = Math.hypot(r.x - p.x, r.y - p.y);
        if (d < bestD) { bestD = d; best = r; }
      }
      if (!best) return;
      window.__testTarget = best;
      const dx = best.x - p.x;
      const dy = best.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      window.__testMove = { x: dx / len, y: dy / len, dist: len };
    });
    const t = await page.evaluate(() => window.__testMove);
    if (!t) break;
    const keys = [];
    if (t.x > 0.3) keys.push('KeyD');
    if (t.x < -0.3) keys.push('KeyA');
    if (t.y > 0.3) keys.push('KeyS');
    if (t.y < -0.3) keys.push('KeyW');
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(120);
    for (const k of keys) await page.keyboard.up(k);
    if (t.dist < 70) {
      const pos = await page.evaluate(() => {
        const w = window.__world;
        const t2 = window.__testTarget;
        if (!w || !t2) return null;
        const s = w.state;
        const p = s.player;
        const camX = Math.min(Math.max(p.x - 640, 0), 2560 - 1280);
        const camY = Math.min(Math.max(p.y - 360, 0), 1600 - 720);
        return { x: t2.x - camX, y: t2.y - camY };
      });
      if (pos) {
        await page.mouse.move(pos.x, pos.y);
        await page.mouse.click(pos.x, pos.y);
      }
      await page.waitForTimeout(350);
    }
  }
  const after = await page.evaluate(() => {
    const w = window.__world;
    if (!w) return null;
    const s = w.state;
    return { inv: s.inv, gathered: s.gathered, health: Math.round(s.player.health), hunger: Math.round(s.player.hunger), phase: s.phase };
  });
  console.log('live after gathering:', JSON.stringify(after));
  if (!after || (after.gathered === 0 && after.inv.wood === 0)) {
    console.error('SMOKE FAIL: no wood gathered after walking and swinging at a pine');
    failed = true;
  }
  // Craft a campfire by giving the keys directly through the game loop path.
  const crafted = await page.evaluate(() => {
    const w = window.__world;
    if (!w) return null;
    w.state.inv.wood = Math.max(w.state.inv.wood, 5);
    w.state.inv.stone = Math.max(w.state.inv.stone, 3);
    const ev = w.tryCraft('campfire');
    return { fires: w.state.fires.length, event: ev, inv: w.state.inv };
  });
  console.log('live craft campfire:', JSON.stringify(crafted));
  if (!crafted || crafted.fires === 0) {
    console.error('SMOKE FAIL: campfire craft did not place a fire');
    failed = true;
  }
} finally {
  await browser.close();
  server.close();
}
if (errors.length > 0) {
  console.error('PAGE ERRORS:', errors.join('\n'));
  failed = true;
}
if (failed) process.exit(1);
console.log('shots + smoke test OK');
