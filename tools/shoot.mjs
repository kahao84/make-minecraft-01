// Development tool (not part of the game): open the game in a headless Chromium through Playwright,
// wait for the staged scene, report console errors, and save a real JPEG render.
//   node tools/shoot.mjs <url> <out.jpg> [--wait ms] [--viewport 720x1280] [--touch]
// Playwright is installed outside the repository (see /tmp/pw); nothing here ships with the game.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const require = createRequire('/tmp/pw/');
const { chromium } = require('playwright');

const url = process.argv[2];
const out = process.argv[3];
const waitIndex = process.argv.indexOf('--wait');
const waitMs = waitIndex > -1 ? Number(process.argv[waitIndex + 1]) : 4000;
const viewportIndex = process.argv.indexOf('--viewport');
const [viewW, viewH] = viewportIndex > -1 ? process.argv[viewportIndex + 1].split('x').map(Number) : [1280, 720];
const touch = process.argv.includes('--touch');

const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'],
});
try {
  const page = await browser.newPage({
    viewport: { width: viewW, height: viewH },
    deviceScaleFactor: 1,
    hasTouch: touch,
    isMobile: touch,
  });
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`console.${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.stack ?? error.message}`));
  page.on('requestfailed', (request) => problems.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));

  await page.goto(url, { waitUntil: 'load', timeout: 20000 });
  let ready = 'timeout';
  try {
    await page.waitForFunction('window.__shotReady === true', null, { timeout: waitMs });
    ready = 'ready';
  } catch {
    ready = 'timeout';
  }
  await page.waitForTimeout(250);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
  const summary = await page.evaluate(() => (window.__skyfall ? {
    mode: window.__skyfall.game.mode,
    seed: window.__skyfall.game.world.seed,
    gems: window.__skyfall.game.run.gems,
    pos: [Math.round(window.__skyfall.game.player.cx), Math.round(window.__skyfall.game.player.cy)],
    solid: window.__skyfall.game.world.tiles.reduce((n, t) => n + (t ? 1 : 0), 0),
    ready: window.__shotReady === true,
  } : null));
  for (const line of problems) console.log(line);
  console.log(`ready=${ready}`, JSON.stringify(summary));
} finally {
  await browser.close();
}
