// Keyboard, mouse, touch and hotbar input, collected into one controls object each frame.
//
// Touch works through an on-screen layer (see index.html): pads and a jump button hold their state,
// BUILD toggles placing, pause taps the same pause path as Esc, and a finger on the world aims and
// holds to mine or place. Tapping a hotbar slot selects that block.

import { HOTBAR, HOTBAR_GAP, HOTBAR_SIZE, HOTBAR_Y, VIEW_W } from './config.js';

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.buttons = new Set();
    this.wheelSlot = 0;
    this.mouse = { x: 0, y: 0, left: false, right: false, inside: false };
    this.touch = { left: false, right: false, jump: false };
    this.touchSlot = -1;
    this.touchSwap = false;
    this.touchPause = false;
    this.touchJumpPressed = false;
    this.touchAim = null;
    this.isTouch = (navigator.maxTouchPoints ?? 0) > 0
      || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    this.attach();
    this.attachTouch();
  }

  attach() {
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.tagName === 'INPUT') return;
      if (ARROWS.has(event.code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
      this.touch.left = false;
      this.touch.right = false;
      this.touch.jump = false;
    });
    window.addEventListener('mousemove', (event) => this.position(event));
    window.addEventListener('mousedown', (event) => {
      if (event.target instanceof HTMLElement && event.target.closest('.screen:not([hidden])')) return;
      this.position(event);
      if (event.button === 0) { this.mouse.left = true; this.buttons.add('left'); }
      if (event.button === 2) { this.mouse.right = true; this.buttons.add('right'); }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mouse.left = false;
      if (event.button === 2) this.mouse.right = false;
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('wheel', (event) => {
      if (Math.abs(event.deltaY) < 1) return;
      this.wheelSlot += event.deltaY > 0 ? 1 : -1;
    }, { passive: true });
  }

  /** Wire the on-screen pads and the finger-on-the-world aiming. */
  attachTouch() {
    const layer = document.getElementById('touch-layer');
    if (!layer) return;
    this.touchLayer = layer;
    if (this.isTouch) document.body.classList.add('touch-mode');

    for (const button of layer.querySelectorAll('[data-touch]')) {
      const name = button.dataset.touch;
      const press = (event) => {
        event.preventDefault();
        button.setPointerCapture?.(event.pointerId);
        button.classList.add('down');
        if (name === 'jump') {
          this.touch.jump = true;
          this.touchJumpPressed = true;
        } else if (name === 'left' || name === 'right') {
          this.touch[name] = true;
        } else if (name === 'build') {
          this.touchSwap = true;
        } else if (name === 'pause') {
          this.touchPause = true;
        }
      };
      const release = () => {
        button.classList.remove('down');
        if (name === 'jump') this.touch.jump = false;
        else if (name === 'left' || name === 'right') this.touch[name] = false;
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
      button.addEventListener('contextmenu', (event) => event.preventDefault());
    }

    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch') return;
      event.preventDefault();
      this.position(event);
      this.mouse.inside = true;
      if (this.hotbarSlotAt(this.mouse.x, this.mouse.y) >= 0) {
        this.touchSlot = this.hotbarSlotAt(this.mouse.x, this.mouse.y);
        return;
      }
      this.touchAim = event.pointerId;
      canvas.setPointerCapture?.(event.pointerId);
      this.mouse.left = true;
    });
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'touch' || event.pointerId !== this.touchAim) return;
      event.preventDefault();
      this.position(event);
    });
    const lift = (event) => {
      if (event.pointerId !== this.touchAim) return;
      this.touchAim = null;
      this.mouse.left = false;
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
  }

  /** Canvas coordinates for a pointer or mouse event. */
  position(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / Math.max(1, rect.width);
    const scaleY = this.canvas.height / Math.max(1, rect.height);
    this.mouse.x = (event.clientX - rect.left) * scaleX;
    this.mouse.y = (event.clientY - rect.top) * scaleY;
    this.mouse.inside = event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom;
  }

  /** Which hotbar slot a canvas-space touch landed on, or -1. Mirrors the HUD's hotbar geometry. */
  hotbarSlotAt(x, y) {
    if (y < HOTBAR_Y - 8 || y > HOTBAR_Y + HOTBAR_SIZE + 8) return -1;
    const total = HOTBAR.length * HOTBAR_SIZE + (HOTBAR.length - 1) * HOTBAR_GAP;
    const x0 = VIEW_W / 2 - total / 2;
    const i = Math.floor((x - x0) / (HOTBAR_SIZE + HOTBAR_GAP));
    return i >= 0 && i < HOTBAR.length ? i : -1;
  }

  /** The frame's controls, in the shape Game.step expects. */
  controls() {
    const digit = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => this.keys.has(`Digit${n}`));
    return {
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left,
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right,
      jump: this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keys.has('Space') || this.touch.jump,
      jumpPressed: this.pressed.has('KeyW') || this.pressed.has('ArrowUp')
        || this.pressed.has('Space') || this.touchJumpPressed,
      slot: digit ? digit - 1 : this.touchSlot,
      wheel: this.getWheel(),
      swap: this.pressed.has('KeyQ') || this.touchSwap,
      mouse: this.mouse,
      mute: this.pressed.has('KeyM'),
      pause: this.pressed.has('Escape') || this.pressed.has('KeyP') || this.touchPause,
      restart: this.pressed.has('KeyR'),
      confirm: this.pressed.has('Enter') || this.pressed.has('NumpadEnter'),
    };
  }

  getWheel() {
    const steps = this.wheelSlot;
    this.wheelSlot = 0;
    return steps;
  }

  endFrame() {
    this.pressed.clear();
    this.touchSlot = -1;
    this.touchSwap = false;
    this.touchPause = false;
    this.touchJumpPressed = false;
  }
}
