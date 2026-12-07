// Sunset Strikers — bootstrap.
// Fixed logical canvas (960x640), the game loop with a clamped frame step,
// and the ?scene= / &score= / &clock= query params used for screenshots.
// The canvas backing store never resizes; CSS scales it to the page.

import { CANVAS_H, CANVAS_W } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { createGame } from './game.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const audio = new SoundBank();
// Audio starts only after a real gesture (a key press or a click).
const input = new Input(canvas, () => audio.ensure());

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene') || 'menu';
const game = createGame({
  input,
  audio,
  scene,
  score: params.get('score'),
  clock: params.get('clock'),
});

let last = performance.now();

function frame(now) {
  // Clamp the step so a hiccup (or a background tab) never teleports
  // the ball or the clock.
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  input.update(dt);
  game.update(dt);
  game.render(ctx);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
