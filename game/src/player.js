// The climber: an axis-aligned body with platformer feel (coyote time, jump buffering, short hops),
// walking and jumping in whichever direction gravity currently points, plus the pack of blocks.

import { BLOCKS, INVULN_TIME, PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.w = PLAYER.width;
    this.h = PLAYER.height;
    this.respawn();
  }

  respawn() {
    const { x, y } = this.world.spawn;
    this.x = x - this.w / 2;
    this.y = y - this.h / 2;
    this.vx = 0;
    this.vy = 0;
    this.gravityDir = this.world.gravity;
    this.facing = 1;
    this.grounded = false;
    this.walkPhase = 0;
    this.jumpHeld = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.invuln = INVULN_TIME;
    this.hurtFlash = 0;
    this.inWater = false;
    this.alterX = 0;
    this.alterY = 0;
    this.squash = 0;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  centerTile() {
    return { x: Math.floor(this.cx), y: Math.floor(this.cy) };
  }

  /** Advance one fixed step. `ctl` holds left/right/jump/jumpPressed from the input layer. */
  step(dt, ctl, gravityDir) {
    this.gravityDir = gravityDir;
    const g = gravityDir >= 0 ? 1 : -1;
    const w = this.world;
    const center = this.centerTile();
    this.inWater = w.isLiquid(center.x, center.y);

    const dir = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir;
      const accel = this.grounded ? PLAYER.accel : PLAYER.airAccel;
      this.vx += dir * accel * dt;
    } else if (this.grounded) {
      const drop = PLAYER.friction * dt;
      this.vx = Math.abs(this.vx) <= drop ? 0 : this.vx - Math.sign(this.vx) * drop;
    } else {
      this.vx *= 1 - Math.min(1, 1.6 * dt);
    }
    const cap = this.inWater ? PLAYER.maxSpeed * 0.62 : PLAYER.maxSpeed;
    this.vx = Math.max(-cap, Math.min(cap, this.vx));

    if (ctl.jumpPressed) this.jumpBuffer = PLAYER.jumpBuffer;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.grounded ? PLAYER.coyote : Math.max(0, this.coyote - dt);

    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vy = -g * (this.inWater ? PLAYER.jump * 0.72 : PLAYER.jump);
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.jumpHeld = true;
      this.squash = -0.5;
    }
    if (!ctl.jump && this.jumpHeld && this.vy * g < 0) {
      this.vy *= 0.52;
      this.jumpHeld = false;
    }

    if (this.inWater) {
      this.vy += g * (PLAYER.gravity * 0.22 - PLAYER.waterLift) * dt;
      this.vy *= 1 - Math.min(0.9, PLAYER.waterDrag * dt);
    } else {
      this.vy += g * PLAYER.gravity * dt;
    }
    const fallCap = this.inWater ? 5.5 : PLAYER.maxFall;
    this.vy = Math.max(-fallCap, Math.min(fallCap, this.vy));

    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt, g);

    this.grounded = this.groundProbe(g);
    if (this.grounded && this.vy * g > 0) this.vy = 0;
    if (this.grounded && Math.abs(this.vx) > 0.3) this.walkPhase += dt * Math.abs(this.vx) * 1.35;

    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.squash += (0 - this.squash) * Math.min(1, dt * 9);
  }

  groundProbe(g) {
    const row = g > 0 ? this.y + this.h + 0.07 : this.y - 0.07;
    const y = Math.floor(row);
    const left = Math.floor(this.x + 0.02);
    const right = Math.floor(this.x + this.w - 0.02);
    for (let x = left; x <= right; x += 1) if (this.world.isSolid(x, y)) return true;
    return false;
  }

  moveX(dx) {
    if (dx === 0) return;
    this.x += dx;
    const top = Math.floor(this.y + 0.02);
    const bottom = Math.floor(this.y + this.h - 0.02);
    if (dx > 0) {
      const col = Math.floor(this.x + this.w - 0.001);
      for (let ty = top; ty <= bottom; ty += 1) {
        if (this.world.isSolid(col, ty)) {
          this.x = col - this.w - 0.001;
          this.alterX = dx;
          this.vx = 0;
          return;
        }
      }
    } else {
      const col = Math.floor(this.x + 0.001);
      for (let ty = top; ty <= bottom; ty += 1) {
        if (this.world.isSolid(col, ty)) {
          this.x = col + 1 + 0.001;
          this.alterX = dx;
          this.vx = 0;
          return;
        }
      }
    }
  }

  moveY(dy, g) {
    if (dy === 0) return;
    this.y += dy;
    const left = Math.floor(this.x + 0.02);
    const right = Math.floor(this.x + this.w - 0.02);
    if (dy > 0) {
      const row = Math.floor(this.y + this.h - 0.001);
      for (let tx = left; tx <= right; tx += 1) {
        const tile = this.world.get(tx, row);
        if (this.world.isSolid(tx, row)) {
          this.y = row - this.h - 0.001;
          this.landOn(tile, g);
          return;
        }
      }
    } else {
      const row = Math.floor(this.y + 0.001);
      for (let tx = left; tx <= right; tx += 1) {
        if (this.world.isSolid(tx, row)) {
          this.y = row + 1 + 0.001;
          this.vy = 0;
          this.jumpHeld = false;
          return;
        }
      }
    }
  }

  landOn(tile, g) {
    const def = BLOCKS[tile];
    this.squash = 1;
    if (def && def.bounce && Math.abs(this.vy) > 4) {
      this.vy = -(g > 0 ? 1 : -1) * def.bounce;
      this.grounded = false;
      return;
    }
    this.vy = 0;
    this.grounded = true;
  }

  /** Push the climber away from a hit, against gravity a little, then let it fall. */
  knockback(fromX, fromY, strength = 1) {
    const g = this.gravityDir >= 0 ? 1 : -1;
    const dx = Math.sign(this.cx - fromX) || 1;
    this.vx = dx * 9 * strength;
    this.vy = -g * 6.5 * strength;
    this.grounded = false;
    this.invuln = INVULN_TIME;
    this.hurtFlash = 0.6;
  }
}
