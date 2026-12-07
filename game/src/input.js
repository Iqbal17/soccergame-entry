// Sunset Strikers — keyboard + mouse input.
// Keeps the raw event state and offers the game a small, tidy API:
// isDown, justPressed, a click queue (in canvas logical coordinates) and
// the shoot-charge value while Space/K is held. No game logic lives here.

import { CANVAS_W, CANVAS_H } from './config.js';

// Keys the game cares about; these get their browser default suppressed
// (arrows and Space would otherwise scroll the page).
const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyX', 'KeyJ', 'KeyK',
  'KeyP', 'KeyM', 'KeyR', 'Enter', 'ShiftLeft', 'ShiftRight',
]);

const MOVE_KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
};

const SHOOT_KEYS = ['Space', 'KeyK'];
const SPRINT_KEYS = ['ShiftLeft', 'ShiftRight'];

// Seconds of holding to reach a full-power shot.
export const SHOOT_CHARGE_TIME = 0.6;

export class Input {
  constructor(canvas, onFirstGesture) {
    this.canvas = canvas;
    this.onFirstGesture = onFirstGesture || null;
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.clicks = [];
    this.shootHeld = 0;
    this.shootReleasedCharge = null;
    this.gestureSeen = false;

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    // Keep keys from sticking when the window loses focus mid-match.
    window.addEventListener('blur', () => this.down.clear());
  }

  noteGesture() {
    if (this.gestureSeen) return;
    this.gestureSeen = true;
    if (this.onFirstGesture) this.onFirstGesture();
  }

  onKeyDown(e) {
    this.noteGesture();
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.down.add(e.code);
    this.pressed.add(e.code);
  }

  onKeyUp(e) {
    this.down.delete(e.code);
    this.released.add(e.code);
    if (SHOOT_KEYS.includes(e.code) && this.shootHeld > 0) {
      this.shootReleasedCharge = Math.min(this.shootHeld / SHOOT_CHARGE_TIME, 1);
    }
    if (SHOOT_KEYS.includes(e.code)) this.shootHeld = 0;
  }

  onPointerDown(e) {
    this.noteGesture();
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    this.clicks.push({ x, y });
  }

  // Called once per frame with the frame's dt, before the game reads state.
  update(dt) {
    if (SHOOT_KEYS.some((c) => this.down.has(c))) {
      this.shootHeld += dt;
    }
  }

  // Called once per frame, after the game has read state.
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.shootReleasedCharge = null;
  }

  isDown(code) {
    return this.down.has(code);
  }

  justPressed(code) {
    return this.pressed.has(code);
  }

  justReleased(code) {
    return this.released.has(code);
  }

  isSprinting() {
    return SPRINT_KEYS.some((c) => this.down.has(c));
  }

  // Normalised movement vector from WASD / arrow keys. {x, y} in [-1, 1].
  moveAxis() {
    let x = 0;
    let y = 0;
    if (MOVE_KEYS.left.some((c) => this.down.has(c))) x -= 1;
    if (MOVE_KEYS.right.some((c) => this.down.has(c))) x += 1;
    if (MOVE_KEYS.up.some((c) => this.down.has(c))) y -= 1;
    if (MOVE_KEYS.down.some((c) => this.down.has(c))) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  // 0..1 while a shoot key is held, 0 when not held.
  shootCharge() {
    if (!SHOOT_KEYS.some((c) => this.down.has(c))) return 0;
    return Math.min(this.shootHeld / SHOOT_CHARGE_TIME, 1);
  }

  // The charge of a shot released this frame, or null when none was released.
  takeShootRelease() {
    const charge = this.shootReleasedCharge;
    this.shootReleasedCharge = null;
    return charge;
  }

  // Click positions queued since the last take, oldest first.
  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }
}
