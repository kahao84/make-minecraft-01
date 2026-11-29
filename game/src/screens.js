// The DOM screens around the canvas: title with its seed field, pause, win and game over.

import { formatClock } from './hud.js';
import { seedFromText } from './random.js';
import { MODE_TITLE } from './game.js';

export class Screens {
  constructor(sound) {
    this.sound = sound;
    this.current = null;
    this.el = {
      title: document.getElementById('title-screen'),
      pause: document.getElementById('pause-screen'),
      win: document.getElementById('win-screen'),
      over: document.getElementById('over-screen'),
      seed: document.getElementById('seed-input'),
      how: document.getElementById('how-panel'),
      howBtn: document.getElementById('how-btn'),
      winStats: document.getElementById('win-stats'),
      overStats: document.getElementById('over-stats'),
      overReason: document.getElementById('over-reason'),
      pauseNote: document.getElementById('pause-note'),
      titleHint: document.getElementById('title-hint'),
    };
  }

  bind(game) {
    this.game = game;
    const el = this.el;
    document.getElementById('play-btn').addEventListener('click', () => {
      this.sound.ensure();
      this.play(seedFromText(el.seed.value));
    });
    document.getElementById('how-btn').addEventListener('click', () => {
      const open = el.how.hidden;
      el.how.hidden = !open;
      el.howBtn.setAttribute('aria-expanded', String(open));
      el.howBtn.textContent = open ? 'Hide help' : 'How to play';
    });
    el.seed.addEventListener('keydown', (event) => {
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        event.preventDefault();
        this.sound.ensure();
        this.play(seedFromText(el.seed.value));
      }
    });
    el.seed.addEventListener('input', () => {
      el.seed.value = el.seed.value.replace(/[^0-9a-zA-Z_-]/g, '').slice(0, 9);
    });
    document.getElementById('resume-btn').addEventListener('click', () => game.togglePause());
    document.getElementById('restart-btn').addEventListener('click', () => this.restartCurrent());
    document.getElementById('win-again-btn').addEventListener('click', () => this.toTitle());
    document.getElementById('over-again-btn').addEventListener('click', () => this.restartCurrent());
  }

  play(seed) {
    const game = this.game;
    game.start(seed);
    this.el.seed.value = String(game.world.seed);
    this.el.titleHint.textContent = `Seed ${game.world.seed} · same seed, same isles`;
  }

  restartCurrent() {
    this.sound.ensure();
    this.game.restart();
  }

  toTitle() {
    this.game.mode = MODE_TITLE;
    this.show('title');
  }

  /** Show one screen by name, or none. */
  show(name) {
    this.current = name;
    for (const key of ['title', 'pause', 'win', 'over']) {
      const node = this.el[key];
      if (node) node.hidden = key !== name;
    }
  }

  showWin(run) {
    this.el.winStats.innerHTML = statRows([
      ['Time', formatClock(run.time)],
      ['Blocks mined', String(run.mined)],
      ['Blocks placed', String(run.placed)],
      ['Hearts left', String(run.lives)],
      ['Lost to the void', String(run.deaths)],
    ]);
  }

  showOver(run, reason) {
    this.el.overReason.textContent = reason === 'wisp'
      ? 'The storm wisps took your last heart.'
      : 'You fell into the void one time too many.';
    this.el.overStats.innerHTML = statRows([
      ['Survived', formatClock(run.time)],
      ['Sky-gems', `${run.gems}/6`],
      ['Blocks mined', String(run.mined)],
      ['Blocks placed', String(run.placed)],
    ]);
    this.el.pauseNote.textContent = `Sky-gems ${run.gems}/6 · ${formatClock(run.time)} on the clock`;
  }
}

function statRows(pairs) {
  return pairs.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('');
}
