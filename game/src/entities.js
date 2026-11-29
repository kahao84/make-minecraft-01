// Loose things in the sky: mining particles and the storm wisps that cost a heart.

import { TILE } from './config.js';

export class Particles {
  constructor() {
    this.items = [];
  }

  clear() {
    this.items.length = 0;
  }

  burst(x, y, count, options = {}) {
    const { colors = ['#ffffff'], speed = 4, life = 0.6, size = 2.4, spread = Math.PI * 2, angle = 0 } = options;
    for (let i = 0; i < count; i += 1) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.35 + Math.random() * 0.85);
      const span = life * (0.6 + Math.random() * 0.7);
      this.items.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: span,
        max: span,
        size: size * (0.6 + Math.random() * 0.8),
        color: colors[Math.floor(Math.random() * colors.length)],
        spin: Math.random() * 6,
      });
    }
    if (this.items.length > 500) this.items.splice(0, this.items.length - 500);
  }

  update(dt, gravityDir) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += gravityDir * 9 * dt;
      p.vx *= 1 - Math.min(1, 1.4 * dt);
      p.vy *= 1 - Math.min(1, 0.6 * dt);
      p.spin += dt * 6;
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      const alpha = Math.max(0, p.life / p.max);
      ctx.globalAlpha = Math.min(1, alpha * 1.8);
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + alpha * 0.5);
      ctx.fillRect(p.x * TILE - s / 2, p.y * TILE - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }
}

export class Wisp {
  constructor(x, y, vx, seed) {
    this.x = x;
    this.y = y;
    this.homeY = y;
    this.vx = vx;
    this.phase = seed % 6.28;
    this.bob = 1.1 + (seed % 1.4);
    this.radius = 0.72;
    this.trail = [];
  }

  update(dt, world) {
    this.x += this.vx * dt;
    this.phase += dt * 1.9;
    this.y = this.homeY + Math.sin(this.phase) * this.bob;
    const margin = 3;
    if (this.x < margin) { this.x = margin; this.vx = Math.abs(this.vx); }
    if (this.x > world.w - margin) { this.x = world.w - margin; this.vx = -Math.abs(this.vx); }
    this.trail.unshift({ x: this.x, y: this.y });
    if (this.trail.length > 10) this.trail.pop();
  }

  hits(px, py, padding = 0.55) {
    const dx = px - this.x;
    const dy = py - this.y;
    const r = this.radius + padding;
    return dx * dx + dy * dy < r * r;
  }
}

/** Scratch wisps for a fresh run: a few, spread across the middle sky. */
export function spawnWisps(world, rng) {
  const list = [];
  const count = 5;
  for (let i = 0; i < count; i += 1) {
    const x = 20 + rng() * (world.w - 40);
    const y = 76 + rng() * 56;
    const vx = (rng() < 0.5 ? -1 : 1) * (1.1 + rng() * 1.3);
    list.push(new Wisp(x, y, vx, rng() * 6.283));
  }
  return list;
}
