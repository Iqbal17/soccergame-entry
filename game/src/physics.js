// Sunset Strikers — ball and player physics.
// Pure movement rules, no rendering and no game flow: ball flight with
// height (z), friction, wall and post bounces, goal detection, dribbling,
// trapping and tackling. The game module owns the state objects; these
// functions just move them.

import {
  BALL, BALL_R, GOAL_DEPTH, GOAL_HALF, PITCH, PITCH_BOTTOM, PITCH_CX,
  PITCH_CY, PITCH_RIGHT, PLAYER_R, POST_R, STEAL_COOLDOWN, STEAL_GRACE,
} from './config.js';

export function createBall() {
  return {
    x: PITCH_CX,
    y: PITCH_CY,
    z: 0, // height above the pitch; shots rise, then gravity pulls back
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the player dribbling the ball, or null when loose
    receiver: null, // the intended target of a pass in flight
    stealTimer: 0, // grace period after a steal: no instant re-steal
  };
}

function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// One step of ball flight: integrate, apply gravity to the height,
// damp the velocity, bounce off the pitch edges, posts and net, and
// report a goal ('home' / 'away') when the ball fully crosses a goal line
// inside the posts. Returns null when no goal was scored.
export function updateBall(ball, dt) {
  if (ball.owner) {
    stickBallToOwner(ball);
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Height: gravity pulls the ball down; it bounces once, softly.
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 60) ball.vz = -ball.vz * BALL.bounce;
      else ball.vz = 0;
    }
  }

  // Rolling friction on the ground, light drag in the air.
  const damp = Math.exp(-(ball.z > 0 ? BALL.airDrag : BALL.groundFriction) * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ballSpeed(ball) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  bounceOffWalls(ball);
  bounceOffPost(ball, PITCH.x, PITCH_CY - GOAL_HALF);
  bounceOffPost(ball, PITCH.x, PITCH_CY + GOAL_HALF);
  bounceOffPost(ball, PITCH_RIGHT, PITCH_CY - GOAL_HALF);
  bounceOffPost(ball, PITCH_RIGHT, PITCH_CY + GOAL_HALF);

  return checkGoal(ball);
}

// The ball stays inside the pitch, except through a goal mouth, where it
// may enter the net and bounces off the net's back and sides.
function bounceOffWalls(ball) {
  const inMouth = Math.abs(ball.y - PITCH_CY) < GOAL_HALF - BALL_R;

  if (ball.y - BALL_R < PITCH.y) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.6;
  } else if (ball.y + BALL_R > PITCH_BOTTOM) {
    ball.y = PITCH_BOTTOM - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  if (!inMouth) {
    if (ball.x - BALL_R < PITCH.x) {
      ball.x = PITCH.x + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.6;
    } else if (ball.x + BALL_R > PITCH_RIGHT) {
      ball.x = PITCH_RIGHT - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
    return;
  }

  // Inside the mouth: the net catches the ball on both ends.
  const leftBack = PITCH.x - GOAL_DEPTH + BALL_R;
  const rightBack = PITCH_RIGHT + GOAL_DEPTH - BALL_R;
  if (ball.x < leftBack) {
    ball.x = leftBack;
    ball.vx = Math.abs(ball.vx) * 0.4;
  } else if (ball.x > rightBack) {
    ball.x = rightBack;
    ball.vx = -Math.abs(ball.vx) * 0.4;
  }
}

// A post is a small hard circle; the ball bounces off it.
function bounceOffPost(ball, px, py) {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const dist = Math.hypot(dx, dy);
  const min = BALL_R + POST_R;
  if (dist === 0 || dist >= min) return;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = px + nx * min;
  ball.y = py + ny * min;
  const into = ball.vx * nx + ball.vy * ny;
  if (into < 0) {
    ball.vx -= 2 * into * nx;
    ball.vy -= 2 * into * ny;
    ball.vx *= 0.7;
    ball.vy *= 0.7;
  }
}

// True when the ball has FULLY crossed a goal line inside the posts.
function checkGoal(ball) {
  if (Math.abs(ball.y - PITCH_CY) >= GOAL_HALF) return null;
  if (ball.x + BALL_R < PITCH.x) return 'away'; // home's goal: away scores
  if (ball.x - BALL_R > PITCH_RIGHT) return 'home'; // away's goal: home scores
  return null;
}

// While owned, the ball rides just ahead of its carrier, on the ground.
export function stickBallToOwner(ball) {
  const p = ball.owner;
  if (!p) return;
  ball.x = p.x + p.faceX * (PLAYER_R + BALL_R + 1);
  ball.y = p.y + p.faceY * (PLAYER_R + BALL_R + 1);
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

// A loose ball arriving slowly near a player is trapped: that player owns it.
export function tryTrap(ball, player) {
  if (ball.owner || ball.z > 26) return false;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > BALL.trapRadius) return false;
  if (ball.receiver && ball.receiver !== player && ballSpeed(ball) > BALL.trapSpeed) {
    return false; // a firm pass flies past everyone but its receiver
  }
  if (ballSpeed(ball) > BALL.trapSpeed && ball.receiver !== player) return false;
  ball.owner = player;
  ball.receiver = null;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  return true;
}

// Tackling: an opponent touching the carrier steals the ball, then both
// sides get a short grace period so possession cannot ping-pong instantly.
export function tryTackle(ball, players, dt) {
  if (ball.stealTimer > 0) ball.stealTimer -= dt;
  const carrier = ball.owner;
  if (!carrier || ball.stealTimer > 0) return null;
  for (const p of players) {
    if (p.team === carrier.team) continue;
    if (p.tackleCooldown > 0) continue;
    const dist = Math.hypot(p.x - carrier.x, p.y - carrier.y);
    if (dist < PLAYER_R * 2 - 2) {
      ball.owner = p;
      ball.receiver = null;
      ball.stealTimer = STEAL_GRACE;
      p.tackleCooldown = STEAL_COOLDOWN;
      carrier.tackleCooldown = STEAL_COOLDOWN;
      return p;
    }
  }
  return null;
}

// Launch the ball from a player toward a point, with optional height.
export function launchBall(ball, from, tx, ty, speed, rise = 0) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.receiver = null;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = rise;
  ball.z = 0;
}

// Keep players from stacking on top of each other: push overlapping pairs apart.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (min - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

// Clamp a player inside the pitch (keepers stay a little further in).
export function clampToPitch(p, margin = 4) {
  p.x = Math.max(PITCH.x + PLAYER_R - margin, Math.min(PITCH_RIGHT - PLAYER_R + margin, p.x));
  p.y = Math.max(PITCH.y + PLAYER_R - margin, Math.min(PITCH_BOTTOM - PLAYER_R + margin, p.y));
}
