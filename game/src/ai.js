// Sunset Strikers — team AI.
// The away team (Ember Foxes) is fully AI-controlled; the home team's
// four outfielders who are not player-controlled also run on AI. The
// keeper has its own positioning + dive logic, and the controlled player
// auto-switches to the home player nearest the ball.

import {
  BALL, GOAL_HALF, PITCH, PITCH_CX, PITCH_CY, PITCH_RIGHT, PLAYER_R,
  SPEEDS, STAMINA,
} from './config.js';

// Where each role stands at kickoff, from its own team's point of view.
// `dir` is the team's attack direction (+1 home attacks right, -1 away left).
export function formationSpot(teamKey, role, index) {
  const dir = teamKey === 'home' ? 1 : -1;
  const base = teamKey === 'home' ? PITCH.x : PITCH_RIGHT;
  const cx = PITCH_CX;
  const cy = PITCH_CY;
  switch (role) {
    case 'GK':
      return { x: base + dir * 42, y: cy };
    case 'DF':
      return { x: base + dir * 215, y: cy + (index === 0 ? -135 : 135) };
    case 'MF':
      return { x: base + dir * 400, y: cy + (teamKey === 'home' ? 55 : -55) };
    case 'FW':
      return { x: cx - dir * 55, y: cy };
    default:
      return { x: cx, y: cy };
  }
}

// Steer a player toward a target point at a given speed: accelerate toward
// the desired velocity, integrate, and keep the player on the pitch.
export function steerPlayer(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  let dvx = 0;
  let dvy = 0;
  if (dist > 6) {
    dvx = (dx / dist) * speed;
    dvy = (dy / dist) * speed;
  }
  const k = 1 - Math.exp(-10 * dt);
  p.vx += (dvx - p.vx) * k;
  p.vy += (dvy - p.vy) * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(PITCH.x + PLAYER_R, Math.min(PITCH_RIGHT - PLAYER_R, p.x));
  p.y = Math.max(PITCH.y + PLAYER_R, Math.min(PITCH.y + PITCH.h - PLAYER_R, p.y));
  if (Math.hypot(p.vx, p.vy) > 20) {
    const m = Math.hypot(p.vx, p.vy);
    p.faceX = p.vx / m;
    p.faceY = p.vy / m;
  }
}

// The keeper's goal line (its own goal) and the mouth it defends.
function ownGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x : PITCH_RIGHT;
}

// Keeper positioning: stand a step off the goal line, tracking the ball's
// height on the pitch, biased toward the middle. When a fast shot is
// heading for the goal, burst toward the ball's line (a dive).
export function updateGoalkeeper(p, ball, dt) {
  const gx = ownGoalX(p.team);
  const inX = p.team === 'home' ? gx + 26 : gx - 26;
  const targetY = PITCH_CY + (ball.y - PITCH_CY) * 0.55;
  const clampedY = Math.max(PITCH_CY - GOAL_HALF * 0.9, Math.min(PITCH_CY + GOAL_HALF * 0.9, targetY));

  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const towardGoal = p.team === 'home' ? ball.vx < -120 : ball.vx > 120;
  const close = p.team === 'home'
    ? ball.x < PITCH_CX + 40 && ball.x > PITCH.x - 40
    : ball.x > PITCH_CX - 40 && ball.x < PITCH_RIGHT + 40;
  if (!ball.owner && ballSpeed > 380 && towardGoal && close) {
    // Dive: burst at the ball's height, slightly ahead of it.
    const t = Math.max(0, Math.min(0.35, Math.abs(ball.x - gx) / Math.max(ballSpeed, 1)));
    const interceptY = ball.y + ball.vy * t;
    steerPlayer(p, inX + (p.team === 'home' ? -14 : 14), interceptY, SPEEDS.dive, dt);
    return;
  }
  steerPlayer(p, inX, clampedY, SPEEDS.gk, dt);
}

// The best pass target: the teammate most in the facing direction,
// favouring closer teammates. `from` is the passer.
export function bestPassTarget(players, from, dirX, dirY) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of players) {
    if (p.team !== from.team || p === from) continue;
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const alignment = (dx * dirX + dy * dirY) / dist;
    if (alignment < -0.25) continue; // never pass backwards
    const score = alignment * 2 - dist / 600;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// The teammate nearest a given direction from the passer (for click passes).
export function passTargetToward(players, from, tx, ty) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;
  return bestPassTarget(players, from, dx / dist, dy / dist);
}

// One AI tick for a single outfield player. `controlled` is the human's
// player (skipped here); `hasBall` says whether this player's team owns it.
export function updateOutfielder(p, state, dt) {
  const { ball, players } = state;
  const carrier = ball.owner;
  const myTeamHasBall = carrier && carrier.team === p.team;
  const spot = formationSpot(p.team, p.role, p.slot);
  const attackDir = p.team === 'home' ? 1 : -1;

  // Loose ball: the nearest player of each team chases it.
  if (!carrier) {
    const nearest = nearestTo(players, ball.x, ball.y, p.team);
    if (nearest === p) {
      steerPlayer(p, ball.x, ball.y, SPEEDS.ai, dt);
      return;
    }
    steerPlayer(p, spot.x, spot.y, SPEEDS.ai * 0.8, dt);
    return;
  }

  if (myTeamHasBall) {
    if (carrier === p) {
      // Dribble toward the opposing goal, weaving slightly off-centre
      // so the carrier does not run straight into the keeper.
      const goalX = attackDir === 1 ? PITCH_RIGHT : PITCH.x;
      const weave = Math.sin(state.time * 1.7 + p.slot * 2.1) * 60;
      const ty = Math.max(PITCH_CY - 150, Math.min(PITCH_CY + 150, PITCH_CY + weave * 0.4));
      steerPlayer(p, goalX - attackDir * 30, ty, SPEEDS.ai, dt);
      return;
    }
    // Support: the nearest teammate makes a forward run, the rest spread
    // to shifted formation spots, pulled toward the ball's side.
    const supporters = players.filter((q) => q.team === p.team && q !== carrier && q.role !== 'GK');
    const runner = nearestTo(supporters, carrier.x + attackDir * 120, carrier.y, p.team);
    if (runner === p) {
      steerPlayer(p, carrier.x + attackDir * 170, carrier.y + (p.slot % 2 === 0 ? -90 : 90), SPEEDS.ai, dt);
      return;
    }
    const shiftX = (ball.x - PITCH_CX) * 0.22;
    const shiftY = (ball.y - PITCH_CY) * 0.3;
    steerPlayer(p, spot.x + shiftX, spot.y + shiftY, SPEEDS.ai * 0.85, dt);
    return;
  }

  // Defending: the nearest one or two press the carrier, the rest mark
  // the nearest attacker or hold their shape.
  const pressers = players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => distTo(a, carrier) - distTo(b, carrier))
    .slice(0, 2);
  if (pressers.includes(p)) {
    const lead = 0.12;
    steerPlayer(p, carrier.x + carrier.vx * lead, carrier.y + carrier.vy * lead, SPEEDS.ai * 1.05, dt);
    return;
  }
  const mark = nearestOpponent(players, p);
  if (mark) {
    const mx = (spot.x + mark.x) / 2;
    const my = (spot.y + mark.y) / 2;
    steerPlayer(p, mx, my, SPEEDS.ai * 0.85, dt);
    return;
  }
  steerPlayer(p, spot.x, spot.y, SPEEDS.ai * 0.8, dt);
}

function distTo(p, q) {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

function nearestTo(list, x, y, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of list) {
    if (team && p.team !== team) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function nearestOpponent(players, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of players) {
    if (q.team === p.team || q.role === 'GK') continue;
    const d = distTo(p, q);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

// Auto-switch: the controlled player becomes the home outfielder nearest
// the ball, with hysteresis so control does not flicker between two
// players. The keeper only takes control when the ball is on top of it.
export function maybeSwitchControl(state, dt) {
  const { ball, players } = state;
  const controlled = state.controlled;
  state.switchTimer -= dt;
  if (state.switchTimer > 0) return;
  const candidates = players.filter((p) => p.team === 'home' && p.role !== 'GK');
  let best = null;
  let bestD = Infinity;
  for (const p of candidates) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best || best === controlled) return;
  const controlledDist = controlled
    ? Math.hypot(controlled.x - ball.x, controlled.y - ball.y)
    : Infinity;
  if (bestD < controlledDist - 25) {
    state.controlled = best;
    state.switchTimer = 0.35;
  }
}

// Stamina: sprinting drains it, anything else regens it.
export function updateStamina(p, sprinting, dt) {
  if (sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
  else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
}
