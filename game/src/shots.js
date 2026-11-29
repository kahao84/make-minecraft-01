// The four screenshot scenes: ?shot=start (title), play (a run with the flip warning up), under
// (building on an island's underside while gravity points up) and end (the win screen). Each stages
// a real world from the seed and the real HUD; nothing is painted over afterwards.

import {
  CLOUDPUFF, CLOUDSTONE, CLOUDWOOD, CRYSTAL, FLIP_PERIOD, LANTERN, MID_Y, SKYGEM, SKYGRASS,
} from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WIN } from './game.js';

function column(world, x) {
  let top = -1;
  let bottom = -1;
  for (let y = 2; y < MID_Y; y += 1) {
    if (world.isSolid(x, y)) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  return { top, bottom };
}

function clearRun(world, x, y, dir, length) {
  for (let i = 1; i <= length; i += 1) if (world.get(x, y + dir * i) !== 0) return false;
  return true;
}

/**
 * Pick a column on a mid-sized island, away from the anchor plaza, with room to stand and build.
 * The standing spot uses the island's real grass surface, not whatever tree happens to be on top.
 */
function pickSpot(world, flipped, nearX = world.w / 2) {
  const candidates = [];
  for (const island of world.islands) {
    if (island.central) continue;
    for (const [x, span] of island.surface) {
      if (Math.abs(x - world.w / 2) < 13) continue;
      const { top: canopy, bottom } = column(world, x);
      if (canopy < 0) continue;
      if (flipped) {
        if (!clearRun(world, x, bottom, 1, 5)) continue;
        if (bottom > MID_Y - 12) continue;
      } else {
        if (!clearRun(world, x, span.top, -1, 6)) continue;
        if (span.top < 12) continue;
      }
      candidates.push({ x, top: flipped ? canopy : span.top, bottom, island });
    }
  }
  if (candidates.length === 0) return { x: Math.round(world.w / 2) - 8, top: 40, bottom: 50, island: world.islands[0] };
  candidates.sort((a, b) => Math.abs(a.x - nearX) - Math.abs(b.x - nearX));
  return candidates[Math.floor(Math.min(candidates.length - 1, 3))];
}

function placeBuild(world, x, y, gravity) {
  // Build outward from the island's face: with gravity flipped, "outward" is the opposite way.
  const dir = -gravity;
  // A short hanging ledge, two pillars back to the island, and a lantern under it.
  const ledgeY = y + dir * 3;
  for (let dx = -3; dx <= 3; dx += 1) {
    if (world.get(x + dx, ledgeY) === 0) world.set(x + dx, ledgeY, CLOUDPUFF);
  }
  for (let dy = 1; dy <= 2; dy += 1) {
    if (world.get(x - 3, y + dir * dy) === 0) world.set(x - 3, y + dir * dy, CLOUDSTONE);
    if (world.get(x + 3, y + dir * dy) === 0) world.set(x + 3, y + dir * dy, CLOUDSTONE);
  }
  if (world.get(x + 1, ledgeY + dir) === 0) world.set(x + 1, ledgeY + dir, LANTERN);
  if (world.get(x - 1, ledgeY + dir) === 0) world.set(x - 1, ledgeY + dir, CLOUDWOOD);
}

function spawnParticles(game, x, y, count, colors) {
  game.particles.burst(x, y, count, { colors, speed: 4, life: 0.9, size: 2.4 });
}

/** Stage one screenshot scene. `name` is start, play, under or end. */
export function stageShot(name, game) {
  const seed = game.world.seed;
  game.reset(seed);
  const world = game.world;
  game.mode = MODE_PLAY;
  game.screens.show(null);

  if (name === 'start') {
    game.mode = MODE_TITLE;
    game.camera.x = world.w / 2;
    game.camera.y = 52;
    game.clampCamera();
    game.screens.show('title');
    game.screens.el.seed.value = String(seed);
    game.screens.el.titleHint.textContent = `Seed ${seed} · same seed, same isles`;
    return;
  }

  if (name === 'end') {
    game.run.gems = 6;
    game.run.time = 412;
    game.run.mined = 96;
    game.run.placed = 54;
    game.run.deaths = 1;
    game.run.lives = 2;
    game.run.pack[LANTERN] = 2;
    const core = world.anchorCores[0];
    game.player.x = core.x - 3;
    game.player.y = (world.anchorTop ?? 40) - game.player.h - 0.05;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.invuln = 0;
    game.snapCamera();
    game.dayClock = 22;
    game.mode = MODE_WIN;
    game.screens.showWin(game.run);
    game.screens.show('win');
    return;
  }

  const flipped = name === 'under';
  const spot = pickSpot(world, flipped, flipped ? world.w / 2 - 20 : world.w / 2 + 16);
  const player = game.player;

  if (flipped) {
    game.gravity = -1;
    world.gravity = -1;
    // A niche dug up into the island's underside, with a crystal seam above the climber.
    world.mine(spot.x, spot.bottom);
    world.mine(spot.x, spot.bottom - 1);
    world.set(spot.x - 1, spot.bottom - 1, CRYSTAL);
    world.set(spot.x - 2, spot.bottom - 1, CRYSTAL);
    world.set(spot.x + 1, spot.bottom - 2, SKYGEM);
    world.set(spot.x + 1, spot.bottom - 1, CLOUDSTONE);
    placeBuild(world, spot.x, spot.bottom, -1);
    player.x = spot.x + 0.5 - player.w / 2;
    player.y = spot.bottom + 1.02;
    player.gravityDir = -1;
    game.run.gems = 4;
    game.run.placed = 27;
    game.run.mined = 51;
    game.run.time = 233;
    game.run.deaths = 1;
    game.run.lives = 2;
    game.run.pack[CLOUDPUFF] = 6;
    game.run.pack[LANTERN] = 2;
    game.run.pack[CRYSTAL] = 3;
    game.run.slot = 5;
    game.flipTimer = FLIP_PERIOD - 14;
    game.dayClock = 96;
    game.mining = { x: spot.x, y: spot.bottom - 1, progress: 0.42, block: CLOUDSTONE };
    game.miningFrac = 0.42;
    spawnParticles(game, spot.x + 0.5, spot.bottom + 0.6, 18, ['#ffe2b0', '#ffb35c', '#ffffff']);
    game.say('Building under the island while gravity pulls up', 4);
    game.camera.x = spot.x + 1;
    game.camera.y = spot.bottom + 2.5;
    game.clampCamera();
    if (game.wisps[0]) {
      game.wisps[0].x = spot.x + 14;
      game.wisps[0].homeY = spot.bottom + 1.5;
      game.wisps[0].y = spot.bottom + 1.5;
      game.wisps[0].vx = 1.1;
    }
    return;
  }

  // ?shot=play: a run in progress at ground level, with the five-second gravity warning on the clock.
  // The climber has opened a hole beside them, exposing an ore seam, and placed a short ledge.
  world.mine(spot.x - 1, spot.top);
  world.set(spot.x - 1, spot.top + 1, CRYSTAL);
  world.set(spot.x + 3, spot.top - 1, CLOUDSTONE);
  world.set(spot.x + 4, spot.top - 1, CLOUDPUFF);
  if (world.get(spot.x + 5, spot.top - 1) === 0) world.set(spot.x + 5, spot.top - 1, LANTERN);
  player.x = spot.x + 0.5 - player.w / 2;
  player.y = spot.top - player.h - 0.05;
  player.gravityDir = 1;
  game.run.gems = 2;
  game.run.mined = 28;
  game.run.placed = 12;
  game.run.time = 146;
  game.run.deaths = 1;
  game.run.lives = 2;
  game.run.pack[CLOUDSTONE] = 9;
  game.run.pack[SKYGRASS] = 4;
  game.run.slot = 1;
  game.flipTimer = FLIP_PERIOD - 2.4;
  game.warnStep = 3;
  game.dayClock = 78;
  game.mining = { x: spot.x - 2, y: spot.top, progress: 0.58, block: SKYGRASS };
  game.miningFrac = 0.58;
  game.aim = { x: spot.x - 2, y: spot.top, reach: 2.2, inReach: true };
  spawnParticles(game, spot.x - 0.5, spot.top + 0.3, 20, ['#cfe0f5', '#7e93b8', '#ffffff']);
  game.say('Sky-gem 2 of 6 — gravity flips in 3', 4);
  game.camera.x = spot.x + 1.5;
  game.camera.y = spot.top + 1.5;
  game.clampCamera();
  if (game.wisps[0]) {
    game.wisps[0].x = spot.x - 15;
    game.wisps[0].homeY = spot.top - 5;
    game.wisps[0].y = spot.top - 5;
    game.wisps[0].vx = 1.4;
  }
}

