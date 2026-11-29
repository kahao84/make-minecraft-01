// Drawing: a deep sky that mirrors when gravity does, pixel-art block textures painted in code,
// glowing lanterns and gems, the anchor beacon, the climber and the storm wisps.

import {
  ANCHOR, BLOCKS, CLOUDLEAF, CLOUDSTONE, CLOUDPUFF, CLOUDWOOD, CRYSTAL, DAY_CYCLE, LANTERN,
  SKYGEM, SKYGRASS, SKYSAND, TILE, VIEW_H, VIEW_W, WATER, ZOOM,
} from './config.js';
import { makeRng, tileNoise } from './random.js';

const SKY_KEYS = [
  { t: 0.0, top: '#0a1330', mid: '#1b2a4f', low: '#3b4a7c', sun: '#dfe9ff' },
  { t: 0.12, top: '#221f4a', mid: '#6b4d76', low: '#d68f80', sun: '#ffd9b8' },
  { t: 0.26, top: '#1b517e', mid: '#4d95b6', low: '#b8dfe4', sun: '#ffeec9' },
  { t: 0.5, top: '#166296', mid: '#4fa8c7', low: '#c9ecf0', sun: '#fffbe8' },
  { t: 0.72, top: '#2a5b8f', mid: '#7492c2', low: '#f0d2b4', sun: '#ffe0b0' },
  { t: 0.87, top: '#2b2356', mid: '#7c4d84', low: '#f39a83', sun: '#ffc7a2' },
  { t: 1.0, top: '#0a1330', mid: '#1b2a4f', low: '#3b4a7c', sun: '#dfe9ff' },
];

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixColor(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function skyPalette(dayPhase) {
  const t = ((dayPhase % 1) + 1) % 1;
  let a = SKY_KEYS[0];
  let b = SKY_KEYS[1];
  for (let i = 0; i < SKY_KEYS.length - 1; i += 1) {
    if (t >= SKY_KEYS[i].t && t <= SKY_KEYS[i + 1].t) {
      a = SKY_KEYS[i];
      b = SKY_KEYS[i + 1];
      break;
    }
  }
  const span = b.t - a.t || 1;
  const k = (t - a.t) / span;
  return {
    top: mixColor(a.top, b.top, k),
    mid: mixColor(a.mid, b.mid, k),
    low: mixColor(a.low, b.low, k),
    sun: mixColor(a.sun, b.sun, k),
  };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.textures = this.buildTextures();
    this.stars = [];
    const rng = makeRng(90210);
    for (let i = 0; i < 150; i += 1) {
      this.stars.push({ x: rng() * 1600, y: rng() * VIEW_H, r: 0.5 + rng() * 1.5, p: rng() * 6.28, s: 0.5 + rng() });
    }
    this.farIslands = [];
    for (let i = 0; i < 7; i += 1) {
      this.farIslands.push({
        x: 60 + i * 230 + rng() * 90,
        y: 130 + rng() * 380,
        w: 70 + rng() * 120,
        h: 26 + rng() * 46,
        depth: 0.2 + rng() * 0.3,
      });
    }
  }

  // ---------------------------------------------------------------- textures

  /**
   * Three painted variants of every block, so a wall of tiles has grain instead of visible repeats.
   * The renderer picks one per tile from its coordinates; the HUD uses the first.
   */
  buildTextures() {
    const textures = [];
    const paint = (id, fn) => {
      textures[id] = [];
      for (let variant = 0; variant < 3; variant += 1) {
        const canvas = document.createElement('canvas');
        canvas.width = TILE;
        canvas.height = TILE;
        const ctx = canvas.getContext('2d');
        fn(ctx, makeRng(id * 7919 + variant * 613 + 37), variant);
        textures[id].push(canvas);
      }
    };

    paint(SKYGRASS, (ctx, rng) => {
      const p = BLOCKS[SKYGRASS].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 26; i += 1) {
        ctx.fillStyle = rng() < 0.5 ? p.dark : p.speck;
        ctx.fillRect(Math.floor(rng() * 15), 3 + Math.floor(rng() * 12), 1 + Math.floor(rng() * 2), 1);
      }
      ctx.fillStyle = p.light;
      ctx.fillRect(0, 0, TILE, 4);
      ctx.fillStyle = p.accent;
      ctx.fillRect(0, 0, TILE, 1);
      for (let x = 0; x < TILE; x += 2) {
        if (rng() < 0.7) ctx.fillRect(x, 3, 1, 1 + Math.floor(rng() * 3));
      }
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, TILE - 1, TILE, 1);
    });

    paint(CLOUDSTONE, (ctx, rng) => {
      const p = BLOCKS[CLOUDSTONE].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 14; i += 1) {
        const x = Math.floor(rng() * 15);
        const y = Math.floor(rng() * 15);
        const s = 1 + Math.floor(rng() * 3);
        ctx.fillStyle = rng() < 0.45 ? p.light : p.dark;
        ctx.fillRect(x, y, s, Math.max(1, s - 1));
      }
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(5.5, 10.5, 3.2, 0.2, 2.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11, 5, 2.4, 3.4, 5.6);
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.fillRect(0, 0, TILE, 1);
      ctx.fillStyle = 'rgba(20,28,48,0.28)';
      ctx.fillRect(0, TILE - 1, TILE, 1);
    });

    paint(CLOUDWOOD, (ctx, rng) => {
      const p = BLOCKS[CLOUDWOOD].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let x = 1; x < TILE; x += 3) {
        ctx.fillStyle = rng() < 0.5 ? p.dark : p.light;
        ctx.fillRect(x, 0, 1, TILE);
      }
      ctx.fillStyle = p.dark;
      ctx.fillRect(6, 4, 4, 3);
      ctx.fillStyle = p.speck;
      ctx.fillRect(7, 5, 2, 1);
      ctx.fillStyle = p.light;
      ctx.fillRect(0, 0, 1, TILE);
    });

    paint(CLOUDLEAF, (ctx, rng) => {
      const p = BLOCKS[CLOUDLEAF].palette;
      ctx.fillStyle = p.dark;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 22; i += 1) {
        const x = Math.floor(rng() * 14);
        const y = Math.floor(rng() * 14);
        ctx.fillStyle = rng() < 0.5 ? p.base : p.light;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.fillStyle = p.accent;
      for (let i = 0; i < 5; i += 1) ctx.fillRect(Math.floor(rng() * 14), Math.floor(rng() * 14), 1, 1);
    });

    paint(CRYSTAL, (ctx, rng) => {
      const p = BLOCKS[CRYSTAL].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 12; i += 1) {
        ctx.fillStyle = rng() < 0.5 ? p.dark : p.speck;
        ctx.fillRect(Math.floor(rng() * 15), Math.floor(rng() * 15), 2, 1);
      }
      const shard = (x, y, h) => {
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 2, y + h * 0.4);
        ctx.lineTo(x + 1, y + h);
        ctx.lineTo(x - 1, y + h * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(x, y + h * 0.35, 1, Math.max(1, h * 0.5));
      };
      shard(5, 3, 8);
      shard(10, 6, 6);
      shard(8, 9, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(0, 0, TILE, 1);
    });

    paint(SKYGEM, (ctx, rng) => {
      const p = BLOCKS[SKYGEM].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 10; i += 1) {
        ctx.fillStyle = rng() < 0.5 ? p.dark : p.speck;
        ctx.fillRect(Math.floor(rng() * 15), Math.floor(rng() * 15), 2, 2);
      }
      const cx = 8;
      const cy = 8;
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 6);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd9f6';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 3, cy - 1);
      ctx.lineTo(cx, cy + 1);
      ctx.lineTo(cx - 3, cy - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(40,20,60,0.35)';
      ctx.fillRect(0, TILE - 1, TILE, 1);
    });

    paint(SKYSAND, (ctx, rng) => {
      const p = BLOCKS[SKYSAND].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 46; i += 1) {
        ctx.fillStyle = rng() < 0.5 ? p.light : p.dark;
        ctx.fillRect(Math.floor(rng() * 15), Math.floor(rng() * 15), 1, 1);
      }
      ctx.fillStyle = p.accent;
      ctx.fillRect(0, 0, TILE, 1);
    });

    paint(WATER, (ctx, rng) => {
      const p = BLOCKS[WATER].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      for (let y = 2; y < TILE; y += 4) {
        ctx.fillStyle = rng() < 0.5 ? p.light : p.dark;
        ctx.fillRect(0, y, TILE, 1);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(2, 4, 5, 1);
      ctx.fillRect(9, 11, 4, 1);
    });

    paint(LANTERN, (ctx) => {
      const p = BLOCKS[LANTERN].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      ctx.fillStyle = p.dark;
      ctx.fillRect(1, 1, 14, 14);
      ctx.fillStyle = p.accent;
      ctx.fillRect(3, 3, 10, 10);
      ctx.fillStyle = '#fff4c9';
      ctx.fillRect(5, 5, 6, 6);
      ctx.fillStyle = p.light;
      ctx.fillRect(1, 1, 14, 2);
      ctx.fillRect(1, 13, 14, 2);
      ctx.fillStyle = '#ffb35c';
      ctx.fillRect(3, 6, 1, 4);
      ctx.fillRect(12, 6, 1, 4);
    });

    paint(CLOUDPUFF, (ctx, rng) => {
      const p = BLOCKS[CLOUDPUFF].palette;
      ctx.clearRect(0, 0, TILE, TILE);
      ctx.fillStyle = p.base;
      ctx.beginPath();
      ctx.arc(5, 7, 4.2, 0, 6.3);
      ctx.arc(10.5, 6.5, 4, 0, 6.3);
      ctx.arc(8, 10.5, 3.8, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = p.light;
      ctx.beginPath();
      ctx.arc(6, 5.4, 2.8, 0, 6.3);
      ctx.arc(10.6, 5.4, 2.2, 0, 6.3);
      ctx.fill();
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = p.dark;
        ctx.fillRect(3 + Math.floor(rng() * 9), 11 + Math.floor(rng() * 2), 2, 1);
      }
    });

    paint(ANCHOR, (ctx, rng) => {
      const p = BLOCKS[ANCHOR].palette;
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, TILE, TILE);
      ctx.fillStyle = p.dark;
      ctx.fillRect(0, TILE - 3, TILE, 3);
      ctx.fillRect(TILE - 3, 0, 3, TILE);
      ctx.fillStyle = p.light;
      ctx.fillRect(0, 0, TILE, 1);
      ctx.fillRect(0, 0, 1, TILE - 3);
      // A cyan inlay, brighter where two blocks meet.
      ctx.fillStyle = 'rgba(143,240,255,0.28)';
      ctx.fillRect(4, 4, 8, 1);
      ctx.fillRect(4, 11, 8, 1);
      ctx.fillRect(4, 4, 1, 8);
      ctx.fillRect(11, 4, 1, 8);
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(8, 5.5);
      ctx.lineTo(10.5, 8);
      ctx.lineTo(8, 10.5);
      ctx.lineTo(5.5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(7, 7, 2, 2);
      if (rng() < 0.5) {
        ctx.fillStyle = p.speck;
        ctx.fillRect(2, 2, 1, 1);
      }
    });

    return textures;
  }

  // ---------------------------------------------------------------- scene

  draw(game) {
    const ctx = this.ctx;
    const world = game.world;
    const palette = skyPalette(game.dayClock / DAY_CYCLE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    this.drawSky(ctx, game, palette);

    const flipped = game.gravity < 0;
    const shake = game.shake;
    const sx = Math.sin(game.clock * 41) * shake * 6;
    const sy = Math.cos(game.clock * 37) * shake * 6;
    const zoom = ZOOM;
    const camX = (game.camera.x * TILE) * zoom;
    const camY = (game.camera.y * TILE) * zoom;
    const offsetX = VIEW_W / 2 - camX + sx;
    const offsetY = VIEW_H / 2 - camY + sy;

    ctx.setTransform(zoom, 0, 0, zoom, offsetX, offsetY);
    this.drawFarIslands(ctx, game);
    this.drawTiles(ctx, game);
    this.drawLights(ctx, game);
    this.drawAim(ctx, game);
    this.drawCracks(ctx, game);
    this.drawParticles(ctx, game);
    this.drawWisps(ctx, game);
    this.drawPlayer(ctx, game);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    this.drawAtmosphere(ctx, game, flipped, palette);
  }

  drawSky(ctx, game, palette) {
    const flipped = game.gravity < 0;
    ctx.save();
    if (flipped) {
      ctx.translate(0, VIEW_H);
      ctx.scale(1, -1);
    }
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, palette.top);
    grad.addColorStop(0.44, palette.mid);
    grad.addColorStop(0.82, palette.low);
    grad.addColorStop(1, mixColor(palette.low, '#ffffff', game.gravity < 0 ? 0.1 : 0.22));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const shiftX = -game.camera.x * TILE * 0.12;
    const shiftY = -game.camera.y * TILE * 0.06;
    this.drawStars(ctx, game, shiftX, shiftY);
    this.drawSun(ctx, game, palette, shiftX, shiftY);
    this.drawCloudSea(ctx, game, palette, shiftX);
    ctx.restore();
  }

  drawStars(ctx, game, shiftX, shiftY) {
    const night = Math.sin((game.dayClock / DAY_CYCLE) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
    const flipGlow = game.gravity < 0 ? 0.55 : 0.08;
    const alpha = Math.max(0.05, Math.min(1, (1 - night) * 0.85 + flipGlow));
    for (const star of this.stars) {
      const x = ((star.x + shiftX * (0.3 + star.s * 0.4)) % 1600 + 1600) % 1600 - 160;
      const y = (star.y + shiftY * 0.4 + 720) % 720;
      const twinkle = 0.55 + 0.45 * Math.sin(game.clock * 1.7 * star.s + star.p);
      ctx.globalAlpha = alpha * twinkle;
      ctx.fillStyle = '#e9f4ff';
      const size = star.r * 1.7;
      ctx.fillRect(x, y, size, size);
      if (star.r > 1.3) {
        ctx.globalAlpha = alpha * twinkle * 0.5;
        ctx.fillRect(x - 1.5, y + size / 2 - 0.4, size + 3, 0.8);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawSun(ctx, game, palette, shiftX, shiftY) {
    const phase = ((game.dayClock / DAY_CYCLE) % 1 + 1) % 1;
    const angle = (phase - 0.25) * Math.PI * 2;
    const x = VIEW_W * 0.55 + Math.cos(angle) * VIEW_W * 0.4 + shiftX * 0.2;
    const y = VIEW_H * 0.45 + Math.sin(angle) * VIEW_H * 0.4 + shiftY * 0.2;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 170);
    glow.addColorStop(0, palette.sun);
    glow.addColorStop(0.14, `${palette.sun}`);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 170, 0, 6.3);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.sun;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x - 5, y - 6, 15, 0, 6.3);
    ctx.fill();
    // A wide halo ring for a storybook sky.
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 58, 0, 6.3);
    ctx.stroke();
  }

  drawCloudSea(ctx, game, palette, shiftX) {
    const scroll = game.clock * 6 + shiftX * 0.6;
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let layer = 0; layer < 3; layer += 1) {
      const baseY = VIEW_H - 70 + layer * 26;
      const alpha = 0.16 + layer * 0.1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = layer === 2 ? mixColor(palette.low, '#ffffff', 0.55) : mixColor(palette.low, '#ffffff', 0.3);
      for (let i = 0; i < 14; i += 1) {
        const bx = ((i * 143 + scroll * (0.4 + layer * 0.3)) % 1600 + 1600) % 1600 - 160;
        const by = baseY + Math.sin(i * 1.7 + layer) * 12;
        const bw = 120 + ((i * 37) % 90);
        const bh = 22 + ((i * 19) % 18);
        ctx.beginPath();
        ctx.ellipse(bx, by, bw / 2, bh / 2, 0, 0, 6.3);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(bx + bw * 0.22, by - bh * 0.4, bw * 0.3, bh * 0.5, 0, 0, 6.3);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawFarIslands(ctx, game) {
    const camX = game.camera.x * TILE;
    const camY = game.camera.y * TILE;
    const flipped = game.gravity < 0;
    ctx.save();
    ctx.globalAlpha = 0.22;
    for (const isle of this.farIslands) {
      const px = ((isle.x - camX * isle.depth) % 1900 + 1900) % 1900 - 200;
      const py = ((isle.y - camY * isle.depth * 0.5) % 1100 + 1100) % 1100 - 150;
      ctx.save();
      ctx.translate(px, py);
      if (flipped) ctx.scale(1, -1);
      ctx.fillStyle = '#dfe9f7';
      ctx.beginPath();
      ctx.ellipse(0, 0, isle.w / 2, isle.h / 2, 0, 0, 6.3);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-isle.w * 0.18, -isle.h * 0.28, isle.w * 0.26, isle.h * 0.3, 0, 0, 6.3);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawTiles(ctx, game) {
    const world = game.world;
    const left = game.camera.x - VIEW_W / ZOOM / TILE / 2 - 2;
    const right = game.camera.x + VIEW_W / ZOOM / TILE / 2 + 2;
    const top = game.camera.y - VIEW_H / ZOOM / TILE / 2 - 2;
    const bottom = game.camera.y + VIEW_H / ZOOM / TILE / 2 + 2;
    const x0 = Math.max(0, Math.floor(left));
    const x1 = Math.min(world.w - 1, Math.ceil(right));
    const y0 = Math.max(0, Math.floor(top));
    const y1 = Math.min(world.h - 1, Math.ceil(bottom));

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id === 0) continue;
        const variants = this.textures[id];
        if (!variants) continue;
        const tex = variants[Math.floor(tileNoise(x, y, 5) * variants.length) % variants.length];
        const px = x * TILE;
        const py = y * TILE;
        if (id === WATER) {
          ctx.globalAlpha = 0.86;
          ctx.drawImage(tex, px, py);
          ctx.globalAlpha = 1;
          if (world.get(x, y - 1) !== WATER) {
            const wave = Math.sin(game.clock * 2.4 + x * 0.6) * 1.2;
            ctx.fillStyle = 'rgba(220,250,255,0.55)';
            ctx.fillRect(px, py - 1 + wave, TILE, 1.4);
          }
          continue;
        }
        ctx.drawImage(tex, px, py);

        if (id === CLOUDWOOD && world.get(x, y - 1) !== CLOUDWOOD) {
          ctx.fillStyle = 'rgba(255,255,255,0.1)';
          ctx.fillRect(px + 2, py, TILE - 4, 2);
        }
        if (id === SKYGRASS && world.get(x, y - 1) === 0) {
          const h = Math.abs(Math.sin(x * 12.9898) * 3);
          ctx.fillStyle = 'rgba(140,220,160,0.55)';
          ctx.fillRect(px + 3, py - h, 1, h);
          ctx.fillRect(px + 10, py - Math.abs(Math.cos(x * 4.2) * 2), 1, 2);
        }
      }
    }

    // A soft rim on the voidward face of every island, so the undersides read as edges.
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        const id = world.get(x, y);
        if (id === 0 || id === WATER) continue;
        if (world.get(x, y + 1) === 0) {
          ctx.fillStyle = 'rgba(10,16,32,0.35)';
          ctx.fillRect(x * TILE, (y + 1) * TILE - 1.5, TILE, 1.5);
        }
      }
    }
  }

  drawLights(ctx, game) {
    const world = game.world;
    const left = Math.max(0, Math.floor(game.camera.x - VIEW_W / ZOOM / TILE / 2 - 3));
    const right = Math.min(world.w - 1, Math.ceil(game.camera.x + VIEW_W / ZOOM / TILE / 2 + 3));
    const top = Math.max(0, Math.floor(game.camera.y - VIEW_H / ZOOM / TILE / 2 - 3));
    const bottom = Math.min(world.h - 1, Math.ceil(game.camera.y + VIEW_H / ZOOM / TILE / 2 + 3));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const id = world.get(x, y);
        if (id === LANTERN) {
          this.glow(ctx, x * TILE + TILE / 2, y * TILE + TILE / 2, 42, 'rgba(255,196,110,0.28)');
        } else if (id === SKYGEM) {
          const phase = tileNoise(x, y, 7) * 6.28;
          const pulse = 0.55 + 0.45 * Math.sin(game.clock * 2.6 + phase);
          this.glow(ctx, x * TILE + TILE / 2, y * TILE + TILE / 2, 30 + pulse * 12, `rgba(255,150,235,${0.24 + pulse * 0.2})`);
          this.sparkle(ctx, x, y, game.clock, '#ffd8f7', phase);
        } else if (id === CRYSTAL) {
          this.sparkle(ctx, x, y, game.clock, '#b9f4ff', tileNoise(x, y, 3) * 6.28);
        } else if (id === ANCHOR) {
          const active = game.gems >= game.gemTotal;
          this.glow(
            ctx, x * TILE + TILE / 2, y * TILE + TILE / 2,
            active ? 42 : 22,
            active ? 'rgba(150,245,255,0.4)' : 'rgba(120,190,220,0.16)',
          );
        }
      }
    }
    ctx.restore();

    this.drawAnchorBeacon(ctx, game);
  }

  drawAnchorBeacon(ctx, game) {
    const active = game.gems >= game.gemTotal;
    const pulse = 0.5 + 0.5 * Math.sin(game.clock * (active ? 3.2 : 1.2));
    for (const core of game.world.anchorCores) {
      const cx = core.x * TILE;
      const cy = core.y * TILE;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const radius = active ? 120 + pulse * 40 : 48;
      const color = active ? `rgba(150,250,255,${0.18 + pulse * 0.16})` : 'rgba(120,190,220,0.1)';
      this.glow(ctx, cx, cy, radius, color);
      ctx.restore();
      if (active) {
        const gradient = ctx.createLinearGradient(0, cy - 400, 0, cy + 400);
        gradient.addColorStop(0, 'rgba(150,250,255,0)');
        gradient.addColorStop(0.5, `rgba(150,250,255,${0.1 + pulse * 0.1})`);
        gradient.addColorStop(1, 'rgba(150,250,255,0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(cx - 10, cy - 400, 20, 800);
      }
    }
  }

  glow(ctx, x, y, radius, color) {
    const grad = ctx.createRadialGradient(x, y, 2, x, y, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 6.3);
    ctx.fill();
  }

  sparkle(ctx, x, y, clock, color, phase) {
    const t = (clock * 0.8 + phase) % 3;
    if (t > 0.5) return;
    const k = Math.sin((t / 0.5) * Math.PI);
    const cx = x * TILE + 4 + tileNoise(x, y, 11) * 8;
    const cy = y * TILE + 4 + tileNoise(x, y, 13) * 8;
    ctx.fillStyle = color;
    ctx.globalAlpha = k;
    const size = 2 + k * 2;
    ctx.fillRect(cx - size / 2, cy - 0.6, size, 1.2);
    ctx.fillRect(cx - 0.6, cy - size / 2, 1.2, size);
    ctx.globalAlpha = 1;
  }

  drawAim(ctx, game) {
    if (game.mode !== 1 || !game.aim) return;
    const { x, y, inReach } = game.aim;
    if (x < 0 || y < 0 || x >= game.world.w || y >= game.world.h) return;
    ctx.save();
    ctx.strokeStyle = inReach ? 'rgba(220,250,255,0.75)' : 'rgba(220,250,255,0.22)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = inReach ? 'rgba(160,240,255,0.1)' : 'rgba(160,240,255,0.03)';
    ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    ctx.restore();
  }

  drawCracks(ctx, game) {
    const target = game.mining;
    if (!target) return;
    const progress = target.progress;
    const px = target.x * TILE;
    const py = target.y * TILE;
    ctx.save();
    ctx.strokeStyle = `rgba(20,16,28,${0.25 + progress * 0.55})`;
    ctx.lineWidth = 1.2;
    const cracks = Math.max(1, Math.round(progress * 8));
    for (let i = 0; i < cracks; i += 1) {
      const a = tileNoise(target.x, target.y, i) * 6.28;
      const len = TILE * (0.18 + tileNoise(target.x, target.y, i + 40) * 0.32);
      const sx = px + TILE / 2 + Math.cos(a) * 2;
      const sy = py + TILE / 2 + Math.sin(a) * 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();

    if (game.miningFrac > 0) {
      ctx.fillStyle = 'rgba(10,16,28,0.55)';
      ctx.fillRect(px + 2, py + TILE + 2, TILE - 4, 2.5);
      ctx.fillStyle = '#8ff0ff';
      ctx.fillRect(px + 2, py + TILE + 2, (TILE - 4) * game.miningFrac, 2.5);
    }
  }

  drawParticles(ctx, game) {
    game.particles.draw(ctx);
  }

  drawWisps(ctx, game) {
    for (const wisp of game.wisps) {
      const cx = wisp.x * TILE;
      const cy = wisp.y * TILE;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = wisp.trail.length - 1; i >= 0; i -= 1) {
        const t = wisp.trail[i];
        const alpha = (1 - i / wisp.trail.length) * 0.18;
        ctx.fillStyle = `rgba(170,150,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(t.x * TILE, t.y * TILE, wisp.radius * TILE * (1 - i / 18), 0, 6.3);
        ctx.fill();
      }
      const pulse = 0.6 + 0.4 * Math.sin(game.clock * 4 + wisp.phase);
      this.glow(ctx, cx, cy, 62 * pulse, 'rgba(150,120,255,0.5)');
      this.glow(ctx, cx, cy, 22, 'rgba(235,225,255,0.9)');
      ctx.fillStyle = '#f2ecff';
      ctx.beginPath();
      ctx.arc(cx, cy, 7.5, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = `rgba(190,170,255,${0.5 + pulse * 0.4})`;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i += 1) {
        const a = game.clock * 2.6 + wisp.phase + (i * 6.28) / 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + i * 2.5, a, a + 0.9);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawPlayer(ctx, game) {
    const p = game.player;
    const cx = p.cx * TILE;
    const cy = p.cy * TILE;
    const flip = game.gravity < 0;
    const blink = p.invuln > 0 && Math.floor(game.clock * 18) % 2 === 0;
    ctx.save();
    ctx.translate(cx, cy);
    if (flip) ctx.scale(1, -1);
    const squash = 1 + p.squash * 0.12;
    ctx.scale(p.facing < 0 ? -0.92 : 0.92, 0.92);
    ctx.scale(1 / squash, squash);
    if (blink) ctx.globalAlpha = 0.45;

    const swing = p.grounded ? Math.sin(p.walkPhase * 6) * 4 : 3;
    const bob = p.grounded ? Math.abs(Math.cos(p.walkPhase * 6)) * 1.2 : 0;

    // Backpack
    ctx.fillStyle = '#b06f45';
    ctx.beginPath();
    ctx.roundRect(-11, 0, 8, 15, 2);
    ctx.fill();

    // Body
    ctx.fillStyle = '#3f6e9d';
    ctx.beginPath();
    ctx.roundRect(-6, -4, 12, 14, 3.5);
    ctx.fill();
    ctx.fillStyle = '#5d94c6';
    ctx.beginPath();
    ctx.roundRect(-6, -4, 12, 5, 3);
    ctx.fill();

    // Scarf
    ctx.fillStyle = '#ff8f6b';
    ctx.beginPath();
    ctx.roundRect(-7, -4.5, 13, 4, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(-16 - Math.abs(Math.sin(game.clock * 8)) * 3, -1 + Math.sin(game.clock * 6) * 2);
    ctx.lineTo(-6, 1.5);
    ctx.closePath();
    ctx.fill();

    // Legs
    ctx.fillStyle = '#2c3d55';
    ctx.beginPath();
    ctx.roundRect(-5, 8 + bob, 4.5, 7, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(1, 8 - bob, 4.5, 7, 2);
    ctx.fill();
    ctx.fillStyle = '#e8d7b8';
    ctx.fillRect(-5.5, 14 + bob, 5.5, 2);
    ctx.fillRect(0.5, 14 - bob, 5.5, 2);

    // Arm and pick
    ctx.fillStyle = '#7fb3de';
    ctx.beginPath();
    ctx.roundRect(1 + swing * 0.3, -1, 8, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#c2905c';
    ctx.fillRect(6, 1, 2, 9);
    ctx.fillStyle = '#cfdbe8';
    ctx.beginPath();
    ctx.moveTo(5, 10);
    ctx.lineTo(12, 8);
    ctx.lineTo(11, 11);
    ctx.lineTo(5, 12);
    ctx.closePath();
    ctx.fill();

    // Head and goggles
    ctx.fillStyle = '#f0c9a1';
    ctx.beginPath();
    ctx.roundRect(-6, -14, 12, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#2f4b6b';
    ctx.beginPath();
    ctx.roundRect(-7, -16, 14, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#8ff0ff';
    ctx.fillRect(-5, -11, 10, 3.5);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-4, -10.5, 3, 1);
    ctx.fillStyle = '#ff8f6b';
    ctx.fillRect(-7, -15.5, 14, 1.6);
    ctx.restore();
  }

  drawAtmosphere(ctx, game, flipped, palette) {
    const g = game.gravity < 0 ? -1 : 1;
    // Haze toward the void edge the climber falls to.
    const haze = ctx.createLinearGradient(0, g > 0 ? VIEW_H : 0, 0, g > 0 ? VIEW_H - 130 : 130);
    haze.addColorStop(0, 'rgba(8,12,24,0.55)');
    haze.addColorStop(1, 'rgba(8,12,24,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.34, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2,4,10,0.5)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    void palette;
    void flipped;
  }
}

