// Everything a designer or tuner of Skyfall Isles would reach for: canvas and world sizes, the
// gravity-flip and day-cycle clocks, the block catalogue (with its own palette) and the tuning
// numbers for the climber.

export const TILE = 16;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const ZOOM = 1.7;

export const WORLD_W = 200;
export const WORLD_H = 200;
export const MID_Y = WORLD_H / 2;

export const FLIP_PERIOD = 40;
export const FLIP_WARNING = 5;
export const DAY_CYCLE = 180;

export const LIVES = 3;
export const GEM_TOTAL = 6;

// Tile ids.
export const AIR = 0;
export const SKYGRASS = 1;
export const CLOUDSTONE = 2;
export const CLOUDWOOD = 3;
export const CLOUDLEAF = 4;
export const CRYSTAL = 5;
export const SKYGEM = 6;
export const SKYSAND = 7;
export const WATER = 8;
export const LANTERN = 9;
export const CLOUDPUFF = 10;
export const ANCHOR = 11;

/**
 * The block catalogue. `hardness` is seconds of holding the mouse for a full break;
 * `falls` / `flows` follow the current gravity direction, `glow` is a light radius in tiles,
 * `bounce` throws the climber back up a little, `soft` breaks with a puffier sound.
 */
export const BLOCKS = [];
BLOCKS[AIR] = { id: AIR, name: 'air', solid: false, hardness: 0, placeable: false };

BLOCKS[SKYGRASS] = {
  id: SKYGRASS, name: 'Skygrass', solid: true, hardness: 0.5, placeable: true,
  palette: { base: '#4f8f6a', light: '#79c993', dark: '#356b4f', speck: '#2b5a42', accent: '#a9f2b6' },
};
BLOCKS[CLOUDSTONE] = {
  id: CLOUDSTONE, name: 'Cloudstone', solid: true, hardness: 0.95, placeable: true,
  palette: { base: '#7e93b8', light: '#a9bbd9', dark: '#5a6d90', speck: '#4a5b7c', accent: '#cfe0f5' },
};
BLOCKS[CLOUDWOOD] = {
  id: CLOUDWOOD, name: 'Cloudwood', solid: true, hardness: 0.7, placeable: true,
  palette: { base: '#8a6a52', light: '#ab8a6b', dark: '#654b3a', speck: '#553f31', accent: '#c2a184' },
};
BLOCKS[CLOUDLEAF] = {
  id: CLOUDLEAF, name: 'Cloudleaf', solid: true, hardness: 0.3, placeable: true, soft: true,
  palette: { base: '#5fae9a', light: '#8edec2', dark: '#3f8375', speck: '#356e63', accent: '#b9f5dd' },
};
BLOCKS[CRYSTAL] = {
  id: CRYSTAL, name: 'Crystal', solid: true, hardness: 1.7, placeable: true, sparkle: true,
  palette: { base: '#6e7fa6', light: '#98a9ce', dark: '#4d5c80', speck: '#3f4c6c', accent: '#9ef2ff' },
};
BLOCKS[SKYGEM] = {
  id: SKYGEM, name: 'Sky-gem', solid: true, hardness: 2.1, sparkle: true,
  palette: { base: '#7d6fa6', light: '#a596cb', dark: '#5b4f80', speck: '#4a4069', accent: '#ff9ee6' },
};
BLOCKS[SKYSAND] = {
  id: SKYSAND, name: 'Skysand', solid: true, hardness: 0.35, placeable: true, falls: true,
  palette: { base: '#d9c295', light: '#f0dcb2', dark: '#b7a173', speck: '#a08860', accent: '#fff0cd' },
};
BLOCKS[WATER] = {
  id: WATER, name: 'Water', solid: false, hardness: 0, flows: true, liquid: true,
  palette: { base: '#3f7fbf', light: '#67b6e3', dark: '#2c5e96', speck: '#5ba4d6', accent: '#a9e9ff' },
};
BLOCKS[LANTERN] = {
  id: LANTERN, name: 'Lantern', solid: true, hardness: 0.4, placeable: true, glow: 4.5,
  palette: { base: '#3d4a63', light: '#6a7d9b', dark: '#283247', speck: '#1d2534', accent: '#ffd98a' },
};
BLOCKS[CLOUDPUFF] = {
  id: CLOUDPUFF, name: 'Cloudpuff', solid: true, hardness: 0.2, placeable: true, soft: true, bounce: 6.5,
  palette: { base: '#d5e5f4', light: '#ffffff', dark: '#adc6de', speck: '#9ab5d0', accent: '#f7fcff' },
};
BLOCKS[ANCHOR] = {
  id: ANCHOR, name: 'Sky Anchor', solid: true, hardness: 0, unbreakable: true, glow: 3,
  palette: { base: '#2f3f55', light: '#56708f', dark: '#1f2b3b', speck: '#16202c', accent: '#8ff0ff' },
};

/** The eight blocks the climber can place, in hotbar order. */
export const HOTBAR = [SKYGRASS, CLOUDSTONE, CLOUDWOOD, CLOUDLEAF, SKYSAND, CLOUDPUFF, LANTERN, CRYSTAL];

/** Hotbar cell geometry, shared by the HUD drawing and touch hit-testing. */
export const HOTBAR_SIZE = 52;
export const HOTBAR_GAP = 8;
export const HOTBAR_Y = VIEW_H - 78;

/** What the pack holds before the first block is mined. */
export const STARTING_PACK = {
  [SKYGRASS]: 6,
  [CLOUDSTONE]: 30,
  [CLOUDWOOD]: 8,
  [CLOUDLEAF]: 0,
  [SKYSAND]: 10,
  [CLOUDPUFF]: 16,
  [LANTERN]: 4,
  [CRYSTAL]: 0,
};

/** The climber's movement tuning, in tiles and seconds. */
export const PLAYER = {
  width: 0.68,
  height: 1.42,
  accel: 78,
  maxSpeed: 7.4,
  friction: 62,
  airAccel: 42,
  jump: 11.4,
  gravity: 34,
  maxFall: 27,
  coyote: 0.1,
  jumpBuffer: 0.13,
  reach: 4.6,
  waterDrag: 3.4,
  waterLift: 20,
};

/** Seconds the climber can't be hurt again after a hit. */
export const INVULN_TIME = 1.4;
