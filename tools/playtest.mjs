// Development tool (not part of the game): play the game in headless Chromium through the real
// keyboard and mouse, then check the rules — movement, mining, placing, the flip, a void death and
// the win. Prints one line per check.
//   node tools/playtest.mjs
import { createRequire } from 'node:module';

const require = createRequire('/tmp/pw/');
const { chromium } = require('playwright');

const url = process.argv[2] ?? 'http://127.0.0.1:8080/?seed=42';
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction('window.__skyfall');

  await page.click('#play-btn');
  await page.waitForTimeout(400);
  let state = await page.evaluate(() => ({ mode: window.__skyfall.game.mode, x: window.__skyfall.game.player.x, y: window.__skyfall.game.player.y }));
  check('Play starts the run', state.mode === 1, JSON.stringify(state));

  const startX = state.x;
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyD');
  await page.waitForTimeout(100);
  const walked = await page.evaluate(() => ({ x: window.__skyfall.game.player.x, grounded: window.__skyfall.game.player.grounded }));
  check('Walking moves the climber', walked.x > startX + 0.8, `x ${startX.toFixed(2)} -> ${walked.x.toFixed(2)}`);
  check('The climber is standing on the isle', walked.grounded === true);

  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  const jumped = await page.evaluate(() => window.__skyfall.game.player.vy);
  check('Jumping leaves the ground', jumped !== 0, `vy ${jumped.toFixed(2)}`);
  await page.waitForTimeout(900);

  // Mining through the real mouse: aim at the block under the climber's feet, left mouse held.
  const mineInfo = await page.evaluate(() => {
    const { game } = window.__skyfall;
    const p = game.player;
    const tx = Math.floor(p.cx);
    const ty = Math.floor(p.y + p.h + 1);
    game.run.slot = 1;
    return { tx, ty, tile: game.world.get(tx, ty), mined: game.run.mined };
  });
  const point = await page.evaluate(({ tx, ty }) => {
    const { game } = window.__skyfall;
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const wx = (tx + 0.5) * 16;
    const wy = (ty + 0.5) * 16;
    const sx = (wx - game.camera.x * 16) * game.viewZoom + 640;
    const sy = (wy - game.camera.y * 16) * game.viewZoom + 360;
    return { x: rect.left + sx * (rect.width / 1280), y: rect.top + sy * (rect.height / 720) };
  }, mineInfo);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down({ button: 'left' });
  await page.waitForTimeout(1600);
  await page.mouse.up({ button: 'left' });
  const afterMine = await page.evaluate(() => ({
    mined: window.__skyfall.game.run.mined,
    pack: window.__skyfall.game.run.pack[2],
    tile: window.__skyfall.game.world.get(window.__skyfall.game.aim.x, window.__skyfall.game.aim.y),
  }));
  check('Holding the mouse mines a block', afterMine.mined > mineInfo.mined, JSON.stringify(afterMine));

  // Placing: right mouse on a block face next to solid ground.
  const placePoint = await page.evaluate(() => {
    const { game } = window.__skyfall;
    const p = game.player;
    game.run.slot = 1;
    game.placeMode = false;
    let target = null;
    for (let dy = -3; dy <= 3 && !target; dy += 1) {
      for (let dx = -3; dx <= 3 && !target; dx += 1) {
        const tx = Math.floor(p.cx) + dx;
        const ty = Math.floor(p.cy) + dy;
        const tile = game.world.get(tx, ty);
        if (tile !== 0) continue;
        const solidNeighbour = game.world.get(tx - 1, ty) !== 0 || game.world.get(tx + 1, ty) !== 0
          || game.world.get(tx, ty - 1) !== 0 || game.world.get(tx, ty + 1) !== 0;
        if (!solidNeighbour) continue;
        if (tx + 1 > p.x && tx < p.x + p.w && ty + 1 > p.y && ty < p.y + p.h) continue;
        target = { tx, ty };
      }
    }
    if (!target) return null;
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const sx = ((target.tx + 0.5) * 16 - game.camera.x * 16) * game.viewZoom + 640;
    const sy = ((target.ty + 0.5) * 16 - game.camera.y * 16) * game.viewZoom + 360;
    return { x: rect.left + sx * (rect.width / 1280), y: rect.top + sy * (rect.height / 720), placed: game.run.placed, ...target };
  });
  check('A block can be placed beside the climber', placePoint !== null, JSON.stringify(placePoint));
  if (placePoint) {
    await page.mouse.move(placePoint.x, placePoint.y);
    await page.mouse.down({ button: 'right' });
    await page.waitForTimeout(600);
    await page.mouse.up({ button: 'right' });
  }
  const afterPlace = await page.evaluate(() => ({ placed: window.__skyfall.game.run.placed }));
  check('Right mouse places a block', afterPlace.placed > placePoint.placed, `${placePoint.placed} -> ${afterPlace.placed}`);

  // Gems: break one directly to check the counter and the chime path.
  const gemCheck = await page.evaluate(() => {
    const { game } = window.__skyfall;
    const gem = game.world.gems.find((g) => !g.got);
    game.breakTile(gem.x, gem.y);
    return { gems: game.run.gems, tile: game.world.get(gem.x, gem.y) };
  });
  check('Mining a sky-gem counts it', gemCheck.gems === 1 && gemCheck.tile === 0, JSON.stringify(gemCheck));

  // Gravity flip: jump the clock to the flip and watch the world invert.
  const flipCheck = await page.evaluate(() => {
    const { game } = window.__skyfall;
    game.flipTimer = 39.99;
    game.step(1 / 30, { left: false, right: false, jump: false, jumpPressed: false, slot: -1, wheel: 0, swap: false, mouse: { x: 0, y: 0, left: false, right: false } });
    return { gravity: game.gravity, world: game.world.gravity };
  });
  check('Gravity flips on the clock', flipCheck.gravity === -1 && flipCheck.world === -1, JSON.stringify(flipCheck));

  // Void death while gravity points up: hop out of the top of the world.
  const voidCheck = await page.evaluate(() => {
    const { game } = window.__skyfall;
    const before = game.run.lives;
    game.player.y = -4;
    game.player.vy = -2;
    for (let i = 0; i < 6; i += 1) game.step(1 / 60, { left: false, right: false, jump: false, jumpPressed: false, slot: -1, wheel: 0, swap: false, mouse: {} });
    return { before, after: game.run.lives, mode: game.mode };
  });
  check('The void costs a heart', voidCheck.after === voidCheck.before - 1, JSON.stringify(voidCheck));

  // Win: six gems, then reach an anchor core.
  const winCheck = await page.evaluate(() => {
    const { game } = window.__skyfall;
    game.run.gems = 6;
    game.gravity = 1;
    game.world.gravity = 1;
    const core = game.world.anchorCores[0];
    game.player.x = core.x - game.player.w / 2;
    game.player.y = core.y - game.player.h / 2;
    game.step(1 / 60, { left: false, right: false, jump: false, jumpPressed: false, slot: -1, wheel: 0, swap: false, mouse: {} });
    return { mode: game.mode, gravity: game.gravity };
  });
  check('Reaching the anchor with six gems wins', winCheck.mode === 3, JSON.stringify(winCheck));

  // Restart from the win screen.
  await page.click('#win-again-btn');
  await page.waitForTimeout(200);
  const title = await page.evaluate(() => ({ mode: window.__skyfall.game.mode, visible: !document.getElementById('title-screen').hidden }));
  check('Win screen leads back to the title', title.mode === 0 && title.visible, JSON.stringify(title));

  // Pause and restart through the keyboard.
  await page.click('#play-btn');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const paused = await page.evaluate(() => ({ mode: window.__skyfall.game.mode, pause: !document.getElementById('pause-screen').hidden }));
  check('Esc pauses', paused.mode === 2 && paused.pause, JSON.stringify(paused));
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(300);
  const restarted = await page.evaluate(() => ({ mode: window.__skyfall.game.mode, time: window.__skyfall.game.run.time }));
  check('R restarts from the pause screen', restarted.mode === 1 && restarted.time < 2, JSON.stringify(restarted));

  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
