// The world: floating islands above, mirrored islands hanging below, the Sky Anchor at the centre,
// six embedded sky-gems, and the sand/water simulation that follows whichever way gravity points.

import {
  AIR, ANCHOR, BLOCKS, CLOUDLEAF, CLOUDPUFF, CLOUDSTONE, CLOUDWOOD, CRYSTAL, GEM_TOTAL, LANTERN,
  MID_Y, SKYGEM, SKYGRASS, SKYSAND, WATER, WORLD_H, WORLD_W,
} from './config.js';
import { chance, makeRng, pick, rngInt } from './random.js';

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.w = WORLD_W;
    this.h = WORLD_H;
    this.tiles = new Uint8Array(this.w * this.h);
    this.islands = [];
    this.gems = [];
    this.anchorCores = [];
    this.spawn = { x: this.w / 2, y: 30 };
    this.active = new Set();
    this.simClock = 0;
    this.gravity = 1;
    this.generate();
  }

  index(x, y) {
    return y * this.w + x;
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x, y) {
    if (!this.inside(x, y)) return AIR;
    return this.tiles[y * this.w + x];
  }

  set(x, y, id) {
    if (!this.inside(x, y)) return;
    this.tiles[y * this.w + x] = id;
    this.wake(x, y);
  }

  isSolid(x, y) {
    const block = BLOCKS[this.get(x, y)];
    return !!(block && block.solid);
  }

  isLiquid(x, y) {
    const block = BLOCKS[this.get(x, y)];
    return !!(block && block.liquid);
  }

  /** Mark a cell and its neighbours for the fluid simulation, so a dug hole keeps flowing. */
  wake(x, y) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (this.inside(x + dx, y + dy)) this.active.add(this.index(x + dx, y + dy));
      }
    }
  }

  // ---------------------------------------------------------------- generation

  generate() {
    const rng = makeRng((Math.imul(this.seed, 2654435761) ^ 0x5f356495) >>> 0);
    this.tiles.fill(AIR);
    const islands = [];

    // Small islands spaced across the upper sky, a broad central one for the anchor, and a few
    // loose cloudpuff patches between them.
    const slots = 7;
    for (let i = 0; i < slots; i += 1) {
      if (i === 3) continue;
      const cx = Math.round((i + 0.5) * (this.w / slots) + (rng() - 0.5) * 9);
      const rx = 5 + rng() * 3.4;
      const ry = 3 + rng() * 1.7;
      const cy = 32 + rng() * 28;
      islands.push({ cx, cy, rx, ry, seed: rng() * 1000, surface: new Map() });
    }
    const central = { cx: Math.round(this.w / 2), cy: 60, rx: 12, ry: 7, seed: rng() * 1000, central: true, surface: new Map() };
    islands.push(central);
    islands.sort((a, b) => a.cx - b.cx);
    this.islands = islands;

    for (const island of islands) this.paintIsland(island, rng);
    for (const island of islands) this.addKeel(island, rng);
    for (const island of islands) this.growTrees(island, rng);
    for (const island of islands) this.scatterOres(island, rng);
    for (const island of islands) if (!island.central && chance(rng, 0.3)) this.digLake(island, rng);
    this.scatterCloudPatches(rng);
    this.raiseAnchor(central);
    this.mirrorSky();
    this.placeGems(rng);
    this.findSpawn(central);
    this.wakeAllFluids();
  }

  paintIsland(island, rng) {
    const { cx, cy, rx, ry } = island;
    const x0 = Math.max(1, Math.floor(cx - rx - 2));
    const x1 = Math.min(this.w - 2, Math.ceil(cx + rx + 2));
    const y0 = Math.max(2, Math.floor(cy - ry - 2));
    const y1 = Math.min(MID_Y - 2, Math.ceil(cy + ry + 2));
    const sway = rng() * 10;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const wobble =
          0.15 * Math.sin(x * 0.61 + sway) +
          0.1 * Math.sin(y * 0.87 + sway * 1.7) +
          0.06 * Math.sin((x + y) * 0.37 + sway);
        if (nx * nx + ny * ny < 1 + wobble) this.tiles[this.index(x, y)] = CLOUDSTONE;
      }
    }

    // Record each column's skyward (top) and voidward (bottom) surface, then grass the skyward one.
    for (let x = x0; x <= x1; x += 1) {
      let top = -1;
      let bottom = -1;
      for (let y = y0; y <= y1; y += 1) {
        if (this.tiles[this.index(x, y)] === CLOUDSTONE) {
          if (top === -1) top = y;
          bottom = y;
        }
      }
      if (top === -1) continue;
      island.surface.set(x, { top, bottom });
      this.tiles[this.index(x, top)] = SKYGRASS;
      if (chance(rng, 0.2) && top + 2 <= bottom) {
        this.tiles[this.index(x, top + 1)] = SKYSAND;
        if (chance(rng, 0.4) && top + 3 <= bottom) this.tiles[this.index(x, top + 2)] = SKYSAND;
      }
      if (chance(rng, 0.05) && top + 3 <= bottom) this.tiles[this.index(x, top + 3)] = LANTERN;
    }
  }

  /**
   * Taper the island's underside into a keel, so upper isles hang like spires and their mirrored twins
   * rise to points: the silhouette that tells the climber, at a glance, which way is sky.
   */
  addKeel(island, rng) {
    const { cx, ry } = island;
    let base = 0;
    let widest = 0;
    for (const [x, span] of island.surface) {
      const w = 1 - Math.abs(x - cx) / island.rx;
      if (span.bottom > base || (span.bottom === base && w > widest)) {
        base = span.bottom;
        widest = w;
      }
    }
    if (base === 0) return;
    const height = Math.round(ry * (0.8 + rng() * 0.7));
    for (let k = 1; k <= height; k += 1) {
      const half = Math.max(0, Math.round(island.rx * 0.42 * (1 - k / (height + 1))));
      for (let dx = -half; dx <= half; dx += 1) {
        const x = cx + dx;
        const y = base + k;
        if (!this.inside(x, y) || y >= MID_Y - 1) continue;
        if (this.get(x, y) === AIR) this.tiles[this.index(x, y)] = CLOUDSTONE;
      }
    }
  }

  /** Loose cloudpuff patches between the isles: easy blocks to grab and to build from. */
  scatterCloudPatches(rng) {
    for (let i = 0; i < 7; i += 1) {
      const cx = 10 + Math.round(rng() * (this.w - 20));
      const cy = 18 + Math.round(rng() * 62);
      const size = 2 + Math.round(rng() * 2);
      for (let dy = 0; dy < size; dy += 1) {
        for (let dx = 0; dx < size; dx += 1) {
          if (rng() < 0.2) continue;
          const x = cx + dx;
          const y = cy + dy;
          if (this.inside(x, y) && this.get(x, y) === AIR) this.tiles[this.index(x, y)] = CLOUDPUFF;
        }
      }
    }
  }

  growTrees(island, rng) {
    const columns = [...island.surface.keys()].filter((x) => Math.abs(x - island.cx) < island.rx * 0.72);
    const trees = island.central ? 1 : rngInt(rng, 1, 3);
    for (let i = 0; i < trees && columns.length > 0; i += 1) {
      const x = pick(rng, columns);
      const surface = island.surface.get(x);
      if (!surface) continue;
      const base = surface.top - 1;
      if (this.get(x, base) !== AIR) continue;
      // Leave the anchor's plaza clear.
      if (island.central && Math.abs(x - island.cx) < 7) continue;
      const trunk = rngInt(rng, 3, 4);
      for (let k = 0; k < trunk; k += 1) this.tiles[this.index(x, base - k)] = CLOUDWOOD;
      const crownY = base - trunk;
      const crownR = 1.7 + rng() * 0.6;
      for (let dy = -3; dy <= 1; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const d = (dx * dx) / (crownR * crownR) + (dy * dy) / (crownR * crownR * 0.8);
          if (d > 1) continue;
          if (this.get(x + dx, crownY + dy) === AIR && Math.abs(dx) + Math.abs(dy) > 0) {
            this.tiles[this.index(x + dx, crownY + dy)] = CLOUDLEAF;
          }
        }
      }
    }
  }

  scatterOres(island, rng) {
    const blobs = rngInt(rng, 2, 4);
    const columns = [...island.surface.keys()];
    for (let i = 0; i < blobs && columns.length > 0; i += 1) {
      const x = pick(rng, columns);
      const surface = island.surface.get(x);
      if (!surface || surface.bottom - surface.top < 4) continue;
      const y = rngInt(rng, surface.top + 2, surface.bottom - 1);
      const radius = chance(rng, 0.35) ? 2 : 1;
      for (let dy = 0; dy < radius; dy += 1) {
        for (let dx = 0; dx < radius; dx += 1) {
          if (this.get(x + dx, y + dy) === CLOUDSTONE) this.tiles[this.index(x + dx, y + dy)] = CRYSTAL;
        }
      }
    }
  }

  digLake(island, rng) {
    const columns = [...island.surface.keys()];
    if (columns.length === 0) return;
    const cx = pick(rng, columns);
    const surface = island.surface.get(cx);
    if (!surface || surface.bottom - surface.top < 3) return;
    const half = rngInt(rng, 2, 3);
    for (let dx = -half; dx <= half; dx += 1) {
      const col = island.surface.get(cx + dx);
      if (!col) continue;
      const depth = half - Math.abs(dx) + 1;
      // Carve a shallow bowl and fill it, so the water sits in the island rather than falling free.
      for (let dy = 0; dy <= depth && col.top + dy <= col.bottom; dy += 1) {
        this.tiles[this.index(cx + dx, col.top + dy)] = WATER;
      }
    }
  }

  /** The Sky Anchor: a slim arch of dark anchor-stone on the central island, with a floating keystone. */
  raiseAnchor(island) {
    const x = island.cx;
    let top = -1;
    for (let y = 4; y < MID_Y; y += 1) {
      if (this.isSolid(x, y)) { top = y; break; }
    }
    if (top < 0) return;
    // Clear a little air for the arch to stand in.
    for (let dy = 0; dy < 7; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const t = this.get(x + dx, top - 1 - dy);
        if (t !== AIR && t !== ANCHOR) this.set(x + dx, top - 1 - dy, AIR);
      }
    }
    const legHeight = 5;
    for (let k = 0; k < legHeight; k += 1) {
      this.tiles[this.index(x - 3, top - 1 - k)] = ANCHOR;
      this.tiles[this.index(x + 3, top - 1 - k)] = ANCHOR;
    }
    for (let dx = -3; dx <= 3; dx += 1) this.tiles[this.index(x + dx, top - 1 - legHeight)] = ANCHOR;
    // The keystone floats in the arch, one tile wide: touch it to win.
    this.tiles[this.index(x, top - 3)] = ANCHOR;
    this.tiles[this.index(x - 1, top - 1 - legHeight)] = LANTERN;
    this.tiles[this.index(x + 1, top - 1 - legHeight)] = LANTERN;
    this.anchorCores.push({ x: x + 0.5, y: top - 2.5 });
    this.anchorTop = top;
  }

  /** Copy the whole upper half, flipped, onto the lower half: the island's hanging twin. */
  mirrorSky() {
    for (let y = 0; y < MID_Y; y += 1) {
      const my = 2 * MID_Y - 1 - y;
      for (let x = 0; x < this.w; x += 1) {
        let tile = this.tiles[this.index(x, y)];
        if (tile === AIR) continue;
        if (tile === SKYSAND) tile = CLOUDSTONE;
        if (tile === WATER) continue;
        this.tiles[this.index(x, my)] = tile;
      }
    }
    // The anchor's twin, upside-down, becomes a second way to finish.
    for (const core of this.anchorCores.slice()) {
      this.anchorCores.push({ x: core.x, y: 2 * MID_Y - 1 - core.y });
    }
  }

  placeGems(rng) {
    const upper = this.islands.filter((island) => !island.central);
    const candidates = upper.slice(0, 3);
    const placed = [];
    for (const island of candidates) {
      const gem = this.embedGem(island, rng, true);
      if (gem) placed.push(gem);
    }
    while (placed.length < 3) {
      const island = pick(rng, upper);
      const gem = this.embedGem(island, rng, true);
      if (gem) placed.push(gem);
      else break;
    }
    this.gems = placed;

    // Three more on the hanging undersides, a mined-out climb away from the upper ones.
    const lower = this.islands.filter((island) => !island.central);
    let lowerCount = 0;
    for (const island of lower) {
      if (lowerCount >= 3) break;
      const gem = this.embedGem(island, rng, false);
      if (gem) {
        this.gems.push(gem);
        lowerCount += 1;
      }
    }
    while (lowerCount < 3) {
      const island = pick(rng, lower);
      const gem = this.embedGem(island, rng, false);
      if (gem) {
        this.gems.push(gem);
        lowerCount += 1;
      } else {
        break;
      }
    }
  }

  /** Bury one sky-gem inside an island, a short mine from its skyward or voidward face. */
  embedGem(island, rng, fromTop) {
    const columns = [...island.surface.keys()];
    for (let attempt = 0; attempt < 30 && columns.length > 0; attempt += 1) {
      const x = pick(rng, columns);
      const surface = island.surface.get(x);
      if (!surface || surface.bottom - surface.top < 4) continue;
      const depth = rngInt(rng, 2, 3);
      const y = fromTop ? surface.top + depth : 2 * MID_Y - 1 - surface.top + depth;
      if (!this.inside(x, y)) continue;
      if (this.get(x, y) !== CLOUDSTONE) continue;
      this.tiles[this.index(x, y)] = SKYGEM;
      return { x, y, got: false };
    }
    return null;
  }

  /**
   * A flat, open ledge on the central island's skyward side: the widest run of columns at one height
   * with five clear rows above, clear of the anchor arch, so the climb starts with room to walk.
   */
  findSpawn(central) {
    const columns = [...central.surface.keys()].sort((a, b) => a - b);
    let best = null;
    let run = [];
    const flush = () => {
      if (run.length > 0) {
        const openness = (x) => {
          const span = central.surface.get(x);
          if (!span) return false;
          for (let y = span.top - 1; y >= span.top - 5; y -= 1) {
            if (this.get(x, y) !== AIR) return false;
          }
          return true;
        };
        const open = run.filter(openness);
        if (open.length >= 4 && (!best || open.length > best.length)) best = open;
      }
      run = [];
    };
    let previous = null;
    for (const x of columns) {
      if (Math.abs(x - central.cx) < 6) { flush(); previous = null; continue; }
      const span = central.surface.get(x);
      if (previous && span && Math.abs(span.top - previous) <= 1 && x === run[run.length - 1] + 1) run.push(x);
      else {
        flush();
        run = [x];
      }
      if (span) previous = span.top;
    }
    flush();
    if (best) {
      const x = best[Math.floor(best.length / 2)];
      const span = central.surface.get(x);
      this.spawn = { x: x + 0.5, y: span.top - 0.75 };
      this.spawnGround = span.top;
      return;
    }
    this.spawn = { x: central.cx - 8.5, y: central.cy - 6 };
    this.spawnGround = central.cy;
  }

  // ---------------------------------------------------------------- mining and fluids

  /** Break one tile; returns the block id that was there (AIR if nothing broke). */
  mine(x, y) {
    if (!this.inside(x, y)) return AIR;
    const id = this.tiles[this.index(x, y)];
    if (id === AIR) return AIR;
    this.tiles[this.index(x, y)] = AIR;
    this.wake(x, y);
    if (id === SKYGEM) {
      const gem = this.gems.find((g) => g.x === x && g.y === y);
      if (gem) gem.got = true;
    }
    return id;
  }

  /** Whether a block may be placed here: empty or water, and no liquid flows in at once. */
  canPlace(x, y) {
    const id = this.get(x, y);
    return id === AIR || id === WATER;
  }

  wakeAllFluids() {
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        const block = BLOCKS[this.tiles[this.index(x, y)]];
        if (block && (block.falls || block.flows)) this.active.add(this.index(x, y));
      }
    }
  }

  /** Sand falls and water flows the way gravity points; called from the game's fixed step. */
  update(dt) {
    this.simClock += dt;
    let guard = 0;
    while (this.simClock >= 0.055 && guard < 6) {
      this.simClock -= 0.055;
      this.simStep();
      guard += 1;
    }
  }

  simStep() {
    if (this.active.size === 0) return;
    const cells = [...this.active];
    this.active.clear();
    const g = this.gravity >= 0 ? 1 : -1;
    for (const index of cells) {
      const x = index % this.w;
      const y = (index / this.w) | 0;
      const tile = this.tiles[index];
      const block = BLOCKS[tile];
      if (!block) continue;
      if (block.falls) {
        this.settleFalling(x, y, tile, g);
      } else if (block.flows) {
        this.settleWater(x, y, tile, g);
      }
    }
  }

  settleFalling(x, y, tile, g) {
    const below = y + g;
    if (!this.inside(x, below)) return;
    const target = this.get(x, below);
    if (target !== AIR && !BLOCKS[target].liquid) return;
    // Sand sinks through water one cell at a time, leaving the water behind it.
    this.tiles[this.index(x, y)] = target === AIR ? AIR : WATER;
    this.tiles[this.index(x, below)] = tile;
    this.wake(x, y);
    this.wake(x, below);
  }

  settleWater(x, y, tile, g) {
    const below = y + g;
    if (this.inside(x, below) && this.get(x, below) === AIR) {
      this.tiles[this.index(x, y)] = AIR;
      this.tiles[this.index(x, below)] = WATER;
      this.wake(x, y);
      this.wake(x, below);
      return;
    }
    // Spread sideways only when resting on something, so a lake fills its basin.
    const support = this.get(x, below);
    if (support === AIR) return;
    const dirs = (x + y) % 2 === 0 ? [1, -1] : [-1, 1];
    for (const dx of dirs) {
      const nx = x + dx;
      if (!this.inside(nx, y)) continue;
      if (this.get(nx, y) !== AIR) continue;
      this.tiles[this.index(nx, y)] = WATER;
      this.wake(nx, y);
      this.wake(x, y);
      return;
    }
  }

  /** Called after a gravity flip: everything loose re-settles the other way. */
  flipLoose() {
    this.wakeAllFluids();
  }
}
