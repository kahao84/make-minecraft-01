// The round: world, climber, gravity flip, storm wisps, mining and placing, the win and the two ways
// to lose. Everything the game does per fixed step lives here, so the screenshot scenes can replay it.

import {
  BLOCKS, FLIP_PERIOD, FLIP_WARNING, GEM_TOTAL, INVULN_TIME, LIVES, SKYGEM, STARTING_PACK, TILE,
  VIEW_H, VIEW_W, ZOOM, DAY_CYCLE,
} from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Particles, spawnWisps } from './entities.js';
import { makeRng } from './random.js';
import { aimTile } from './hud.js';

export const MODE_TITLE = 0;
export const MODE_PLAY = 1;
export const MODE_PAUSE = 2;
export const MODE_WIN = 3;
export const MODE_OVER = 4;

export class Game {
  constructor({ renderer, sound, screens }) {
    this.renderer = renderer;
    this.sound = sound;
    this.screens = screens;
    this.viewZoom = ZOOM;
    this.reach = 4.6;
    this.mode = MODE_TITLE;
    this.frozen = false;
    this.touch = false;
    this.reset(1);
    this.mode = MODE_TITLE;
  }

  // ---------------------------------------------------------------- lifecycle

  reset(seed) {
    this.world = new World(seed);
    this.player = new Player(this.world);
    this.particles = new Particles();
    this.rng = makeRng((seed ^ 0x51ed270b) >>> 0);
    this.wisps = spawnWisps(this.world, this.rng);
    this.gravity = 1;
    this.world.gravity = 1;
    this.run = {
      time: 0,
      lives: LIVES,
      gems: 0,
      mined: 0,
      placed: 0,
      deaths: 0,
      pack: { ...STARTING_PACK },
      slot: 0,
    };
    this.flipTimer = 0;
    this.flipWarning = FLIP_WARNING;
    this.warnStep = 0;
    this.dayClock = DAY_CYCLE * 0.18;
    this.clock = 0;
    this.camera = { x: this.player.cx, y: this.player.cy };
    this.mining = null;
    this.miningFrac = 0;
    this.aim = { x: 0, y: 0, inReach: false };
    this.placeMode = false;
    this.placeCooldown = 0;
    this.shake = 0;
    this.damageFlash = 0;
    this.message = '';
    this.messageTime = 0;
    this.stats = { falls: 0, wisps: 0 };
    this.gemTotal = GEM_TOTAL;
    this.camera.x = this.player.cx;
    this.camera.y = this.player.cy;
    this.clampCamera();
    this.sound.setMuted(this.sound.muted);
  }

  start(seed) {
    this.reset(seed);
    this.mode = MODE_PLAY;
    this.say(`Skyfall Isles · seed ${this.world.seed} · find ${GEM_TOTAL} sky-gems`);
    this.screens.show(null);
  }

  togglePause() {
    if (this.mode === MODE_PLAY) {
      this.mode = MODE_PAUSE;
      this.screens.show('pause');
      this.sound.ui();
    } else if (this.mode === MODE_PAUSE) {
      this.mode = MODE_PLAY;
      this.screens.show(null);
      this.sound.ui();
    }
  }

  restart() {
    this.start(this.world.seed);
  }

  say(text, seconds = 3.4) {
    this.message = text;
    this.messageTime = seconds;
  }

  // ---------------------------------------------------------------- step

  /** One fixed simulation step. `ctl` is the input layer's controls object. */
  step(dt, ctl) {
    this.clock += dt;
    this.messageTime = Math.max(0, this.messageTime - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    if (this.mode !== MODE_PLAY) return;

    this.run.time += dt;
    this.dayClock += dt;
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);

    if (ctl.slot >= 0 && ctl.slot < 8) this.run.slot = ctl.slot;
    if (ctl.wheel) this.run.slot = (this.run.slot + ctl.wheel + 8) % 8;
    if (ctl.swap) {
      this.placeMode = !this.placeMode;
      this.sound.ui();
    }

    this.tickFlip(dt);
    this.player.step(dt, ctl, this.gravity);
    this.interact(dt, ctl);
    this.updateWisps(dt);
    this.particles.update(dt, this.gravity);
    this.world.update(dt);
    this.followCamera(dt);
    this.checkVoid();
    this.checkAnchor();
    if (this.player.hurtFlash > 0) this.damageFlash = Math.max(this.damageFlash, this.player.hurtFlash);
  }

  tickFlip(dt) {
    this.flipTimer += dt;
    const remaining = FLIP_PERIOD - this.flipTimer;
    if (remaining <= FLIP_WARNING) {
      const step = Math.ceil(remaining);
      if (step !== this.warnStep && step > 0) {
        this.warnStep = step;
        this.sound.warn(step);
      }
    }
    if (this.flipTimer >= FLIP_PERIOD) this.flipGravity();
  }

  flipGravity() {
    this.gravity = -this.gravity;
    this.world.gravity = this.gravity;
    this.flipTimer = 0;
    this.warnStep = 0;
    this.shake = 1;
    this.sound.flip();
    this.say('GRAVITY FLIP', 2);
    this.world.flipLoose();
    this.particles.burst(this.player.cx, this.player.cy, 26, {
      colors: ['#8ff0ff', '#b79bff', '#ffffff'],
      speed: 9,
      life: 0.9,
      size: 2.6,
    });
    // A little push, so the flip lands in the body rather than only in the world.
    this.player.vy += this.gravity * 1.6;
  }

  // ---------------------------------------------------------------- mining and placing

  interact(dt, ctl) {
    const aim = aimTile(this, ctl.mouse);
    this.aim = aim;
    const wantMine = this.placeMode ? ctl.mouse.right : ctl.mouse.left;
    const wantPlace = this.placeMode ? ctl.mouse.left : ctl.mouse.right;
    const tile = this.world.get(aim.x, aim.y);
    const block = BLOCKS[tile];

    if (wantMine && aim.inReach && block && block.solid && !block.unbreakable) {
      if (!this.mining || this.mining.x !== aim.x || this.mining.y !== aim.y) {
        this.mining = { x: aim.x, y: aim.y, progress: 0, block: tile };
      }
      this.mining.progress += dt / Math.max(0.05, block.hardness);
      this.miningFrac = Math.min(1, this.mining.progress);
      this.sound.mineTick(tile);
      if (Math.random() < 0.35) {
        const palette = block.palette;
        this.particles.burst(aim.x + 0.5, aim.y + 0.5, 1, {
          colors: [palette.light, palette.base, palette.dark],
          speed: 1.3,
          life: 0.35,
          size: 1.7,
          spread: 1.2,
          angle: -Math.PI / 2,
        });
      }
      if (this.mining.progress >= 1) this.breakTile(aim.x, aim.y);
    } else {
      this.mining = null;
      this.miningFrac = 0;
    }

    if (wantPlace && this.placeCooldown <= 0) this.placeBlock(aim, tile);
  }

  breakTile(x, y) {
    const id = this.world.get(x, y);
    if (id === 0) return;
    const def = BLOCKS[id];
    this.world.mine(x, y);
    this.mining = null;
    this.miningFrac = 0;
    this.run.mined += 1;
    if (def.placeable) this.run.pack[id] = (this.run.pack[id] ?? 0) + 1;
    const palette = def.palette ?? { light: '#ffffff', base: '#cccccc', dark: '#999999' };
    this.particles.burst(x + 0.5, y + 0.5, 12, {
      colors: [palette.light, palette.base, palette.dark, palette.accent ?? '#ffffff'],
      speed: 5,
      life: 0.55,
      size: 2.6,
      gravity: this.gravity,
    });
    this.sound.breakBlock(id);
    this.shake = Math.max(this.shake, 0.2);

    if (id === SKYGEM) {
      const gem = this.world.gems.find((g) => g.x === x && g.y === y);
      if (gem && !gem.got) gem.got = true;
      this.run.gems += 1;
      this.sound.gem();
      this.particles.burst(x + 0.5, y + 0.5, 26, {
        colors: ['#ffd2f5', '#ff8fe3', '#b95cff', '#ffffff'],
        speed: 8,
        life: 1,
        size: 3,
      });
      if (this.run.gems >= GEM_TOTAL) {
        this.say(`All ${GEM_TOTAL} sky-gems! Reach the Sky Anchor at the centre`, 6);
      } else {
        this.say(`Sky-gem ${this.run.gems} of ${GEM_TOTAL}`, 2.6);
      }
    }
  }

  placeBlock(aim, tile) {
    if (!aim.inReach) return;
    const id = BLOCKS[this.run.slot]?.id ?? 0;
    if (!id || !BLOCKS[id].placeable) return;
    if ((this.run.pack[id] ?? 0) <= 0) {
      this.say(`No ${BLOCKS[id].name} left in the pack`, 1.6);
      return;
    }
    if (!this.world.canPlace(aim.x, aim.y)) return;
    if (tile === SKYGEM) return;
    if (!this.hasNeighbour(aim.x, aim.y)) {
      this.say('Blocks need something to hold them', 1.4);
      return;
    }
    if (this.overlapsPlayer(aim.x, aim.y)) return;
    this.world.set(aim.x, aim.y, id);
    this.run.pack[id] -= 1;
    this.run.placed += 1;
    this.placeCooldown = 0.1;
    this.sound.place();
    const palette = BLOCKS[id].palette;
    this.particles.burst(aim.x + 0.5, aim.y + 0.5, 4, {
      colors: [palette.light, palette.base],
      speed: 2,
      life: 0.3,
      size: 1.6,
    });
  }

  hasNeighbour(x, y) {
    return this.world.get(x - 1, y) !== 0 || this.world.get(x + 1, y) !== 0
      || this.world.get(x, y - 1) !== 0 || this.world.get(x, y + 1) !== 0;
  }

  overlapsPlayer(x, y) {
    const p = this.player;
    const pad = 0.02;
    return x + 1 > p.x + pad && x < p.x + p.w - pad && y + 1 > p.y + pad && y < p.y + p.h - pad;
  }

  // ---------------------------------------------------------------- hazards

  updateWisps(dt) {
    for (const wisp of this.wisps) {
      wisp.update(dt, this.world);
      if (this.player.invuln > 0 || this.mode !== MODE_PLAY) continue;
      if (wisp.hits(this.player.cx, this.player.cy)) {
        this.player.knockback(wisp.x, wisp.y, 1);
        this.hurt('wisp');
      }
    }
  }

  hurt(reason) {
    this.run.lives -= 1;
    this.run.deaths += 1;
    this.shake = 1;
    this.damageFlash = 1;
    this.stats[reason === 'wisp' ? 'wisps' : 'falls'] += 1;
    this.player.invuln = INVULN_TIME;
    this.sound.zap();
    if (reason === 'wisp') this.say('A storm wisp caught you — one heart lost', 2.6);
    if (this.run.lives <= 0) this.gameOver(reason);
  }

  checkVoid() {
    const p = this.player;
    const out = this.gravity > 0 ? p.cy > this.world.h + 1.2 : p.cy < -1.2;
    if (!out) return;
    this.run.lives -= 1;
    this.run.deaths += 1;
    this.stats.falls += 1;
    this.damageFlash = 1;
    this.sound.fall();
    if (this.run.lives <= 0) {
      this.gameOver('void');
      return;
    }
    this.player.respawn();
    this.camera.x = p.cx;
    this.camera.y = p.cy;
    this.clampCamera();
    this.say(`Lost to the void — ${this.run.lives} ${this.run.lives === 1 ? 'heart' : 'hearts'} left`, 3);
  }

  checkAnchor() {
    if (this.run.gems < GEM_TOTAL) return;
    for (const core of this.world.anchorCores) {
      const dx = this.player.cx - core.x;
      const dy = this.player.cy - core.y;
      if (dx * dx + dy * dy < 3.1 * 3.1) {
        this.win();
        return;
      }
    }
  }

  // ---------------------------------------------------------------- endings

  win() {
    if (this.mode !== MODE_PLAY) return;
    this.mode = MODE_WIN;
    this.sound.win();
    this.particles.burst(this.player.cx, this.player.cy, 60, {
      colors: ['#8ff0ff', '#b79bff', '#ffd2f5', '#ffffff'],
      speed: 12,
      life: 1.4,
      size: 3.2,
    });
    this.screens.showWin(this.run);
    this.screens.show('win');
  }

  gameOver(reason) {
    this.mode = MODE_OVER;
    this.sound.lose();
    this.screens.showOver(this.run, reason);
    this.screens.show('over');
  }

  // ---------------------------------------------------------------- camera

  followCamera(dt) {
    const p = this.player;
    const lead = this.gravity * 0.8;
    const targetX = p.cx + p.vx * 0.22;
    const targetY = p.cy + p.vy * 0.14 + lead;
    const k = Math.min(1, dt * 6.5);
    this.camera.x += (targetX - this.camera.x) * k;
    this.camera.y += (targetY - this.camera.y) * k;
    this.clampCamera();
  }

  clampCamera() {
    const halfW = VIEW_W / this.viewZoom / TILE / 2;
    const halfH = VIEW_H / this.viewZoom / TILE / 2;
    const minX = halfW - 4;
    const maxX = this.world.w - halfW + 4;
    const minY = halfH - 6;
    const maxY = this.world.h - halfH + 6;
    this.camera.x = Math.max(minX, Math.min(maxX, this.camera.x));
    this.camera.y = Math.max(minY, Math.min(maxY, this.camera.y));
  }

  /** Put the camera straight on the climber (used by the screenshot scenes). */
  snapCamera() {
    this.camera.x = this.player.cx;
    this.camera.y = this.player.cy;
    this.clampCamera();
  }
}
