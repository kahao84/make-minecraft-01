// Boot: size the canvas, wire input, screens and sound, run the fixed-step loop, and stage the
// screenshot scenes when the URL asks for one (?seed=N&shot=start|play|under|end).

import { Renderer } from './render.js';
import { Game, MODE_PAUSE, MODE_PLAY, MODE_TITLE } from './game.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Screens } from './screens.js';
import { drawHud } from './hud.js';
import { seedFromText } from './random.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sound = new Sound();
const screens = new Screens(sound);
const game = new Game({ renderer, sound, screens });
screens.bind(game);
const input = new Input(canvas);
game.touch = input.isTouch;
const buildButton = document.querySelector('[data-touch="build"]');
const touchLayer = document.getElementById('touch-layer');
let lastPlaceMode = null;

const requestedSeed = params.get('seed');
const seed = requestedSeed ? seedFromText(requestedSeed) : seedFromText(screens.el.seed.value);
game.reset(seed);
screens.el.seed.value = String(seed);
if (!requestedSeed) {
  screens.el.titleHint.textContent = 'Enter a seed or press Play for a new world';
}

const shot = params.get('shot');
if (shot) {
  game.frozen = true;
  stageShot(shot, game);
  const drawOnce = () => {
    renderer.draw(game);
    if (game.mode !== MODE_TITLE) drawHud(renderer.ctx, game);
  };
  drawOnce();
  requestAnimationFrame(() => {
    drawOnce();
    requestAnimationFrame(() => {
      drawOnce();
      window.__shotReady = true;
    });
  });
}

function resize() {
  const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
  canvas.style.width = `${Math.round(canvas.width * scale)}px`;
  canvas.style.height = `${Math.round(canvas.height * scale)}px`;
  // Keep the on-screen pads over the picture, not out in the letterbox bars.
  if (touchLayer) {
    const rect = canvas.getBoundingClientRect();
    touchLayer.style.right = 'auto';
    touchLayer.style.bottom = 'auto';
    touchLayer.style.left = `${rect.left}px`;
    touchLayer.style.top = `${rect.top}px`;
    touchLayer.style.width = `${rect.width}px`;
    touchLayer.style.height = `${rect.height}px`;
  }
}
window.addEventListener('resize', resize);
resize();

function handleMeta(ctl) {
  if (ctl.mute) sound.setMuted(!sound.muted);
  if (game.mode === MODE_PLAY && ctl.pause) {
    game.togglePause();
  } else if (game.mode === MODE_PAUSE && ctl.pause) {
    game.togglePause();
  } else if (game.mode === MODE_PAUSE && ctl.restart) {
    game.restart();
  } else if (game.mode === MODE_TITLE && ctl.confirm && !shot) {
    sound.ensure();
    screens.play(seedFromText(screens.el.seed.value));
  }
}

let last = performance.now();
let accumulator = 0;
const FIXED = 1 / 60;

function frame(now) {
  const dt = Math.min(0.06, (now - last) / 1000);
  last = now;
  const ctl = input.controls();
  handleMeta(ctl);

  if (!game.frozen) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED && steps < 5) {
      game.step(FIXED, ctl);
      accumulator -= FIXED;
      steps += 1;
    }
    if (steps === 5) accumulator = 0;
  }

  if (buildButton && game.placeMode !== lastPlaceMode) {
    lastPlaceMode = game.placeMode;
    buildButton.classList.toggle('on', lastPlaceMode);
    buildButton.setAttribute('aria-pressed', String(lastPlaceMode));
  }

  renderer.draw(game);
  if (game.mode !== MODE_TITLE) drawHud(renderer.ctx, game);
  input.endFrame();
  requestAnimationFrame(frame);
}

window.addEventListener('pointerdown', () => sound.ensure(), { passive: true });
window.addEventListener('keydown', () => sound.ensure(), { passive: true });
requestAnimationFrame(frame);

// A small handle for poking at a run from the console.
window.__skyfall = { game, renderer, sound, screens };
