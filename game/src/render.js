// Sunset Strikers — canvas rendering.
// Everything the player sees is drawn here in code: striped pitch and
// markings, goals with nets, the crowd in the stands, players, the ball
// with its shadow, the HUD scoreboard, and the menu / banner / pause
// overlays. No image assets, no external requests.

import {
  BALL_R, CANVAS_H, CANVAS_W, GOAL_DEPTH, GOAL_HALF, PITCH, PITCH_CX,
  PITCH_CY, PITCH_RIGHT, PLAYER_R, TEAMS,
} from './config.js';

// Deterministic crowd dots: a tiny seeded generator so the stands look
// the same on every load. Dots live in the ring of stands around the pitch.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#f8fafc', '#fbbf24', '#f472b6', '#60a5fa', '#a78bfa', '#34d399', '#f87171'];
const crowdDots = (() => {
  const rnd = mulberry32(20261207);
  const dots = [];
  const add = (x0, y0, x1, y1, gap) => {
    for (let y = y0 + 4; y < y1 - 2; y += gap) {
      for (let x = x0 + 4; x < x1 - 2; x += gap) {
        if (rnd() < 0.18) continue; // gaps keep the stands from looking solid
        dots.push({
          x: x + rnd() * 4 - 2,
          y: y + rnd() * 4 - 2,
          c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          ph: rnd() * Math.PI * 2,
        });
      }
    }
  };
  add(0, 0, CANVAS_W, PITCH.y - 6, 11); // top stand
  add(0, PITCH.y + PITCH.h + 6, CANVAS_W, CANVAS_H, 11); // bottom stand
  add(0, PITCH.y, PITCH.x - 6, PITCH.y + PITCH.h, 11); // left stand
  add(PITCH_RIGHT + 6, PITCH.y, CANVAS_W, PITCH.y + PITCH.h, 11); // right stand
  return dots;
})();

// Format seconds left as M:SS.
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function render(ctx, state) {
  drawStands(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  drawBallShadow(ctx, state.ball);
  for (const p of state.players) drawPlayer(ctx, p, state);
  drawBall(ctx, state.ball);
  drawHud(ctx, state);
  drawBanner(ctx, state);
  if (state.paused && state.phase !== 'menu') drawPaused(ctx);
}

function drawStands(ctx, state) {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Excitement lifts the crowd: dots jump higher the fresher the goal.
  const jump = state.crowd * 7;
  for (const d of crowdDots) {
    const lift = jump > 0 ? Math.abs(Math.sin(state.time * 9 + d.ph)) * jump : 0;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - lift, 3, 3);
  }
}

function drawPitch(ctx) {
  // Mowing stripes across the pitch.
  const stripes = 10;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#22a06b' : '#1d8f5e';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';

  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 70, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, goal boxes, penalty spots, corner arcs — both ends.
  for (const side of [0, 1]) {
    const left = side === 0;
    const x0 = left ? PITCH.x : PITCH_RIGHT;
    const dir = left ? 1 : -1;
    // Penalty box: 120 deep, 280 tall.
    ctx.strokeRect(
      left ? x0 : x0 - 120, PITCH_CY - 140, 120, 280,
    );
    // Goal box: 52 deep, 170 tall.
    ctx.strokeRect(left ? x0 : x0 - 52, PITCH_CY - 85, 52, 170);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 84, PITCH_CY, 3, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 14, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const left = side === 0;
    const x0 = left ? PITCH.x : PITCH_RIGHT;
    const nx0 = left ? x0 - GOAL_DEPTH : x0;
    // Net: light mesh on a dark backing.
    ctx.fillStyle = 'rgba(226,232,240,0.25)';
    ctx.fillRect(nx0, PITCH_CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let gx = nx0 + 6; gx < nx0 + GOAL_DEPTH; gx += 7) {
      ctx.beginPath();
      ctx.moveTo(gx, PITCH_CY - GOAL_HALF);
      ctx.lineTo(gx, PITCH_CY + GOAL_HALF);
      ctx.stroke();
    }
    for (let gy = PITCH_CY - GOAL_HALF + 7; gy < PITCH_CY + GOAL_HALF; gy += 9) {
      ctx.beginPath();
      ctx.moveTo(nx0, gy);
      ctx.lineTo(nx0 + GOAL_DEPTH, gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x0 - 3, PITCH_CY - GOAL_HALF - 3, 6, 6);
    ctx.fillRect(x0 - 3, PITCH_CY + GOAL_HALF - 3, 6, 6);
  }
}

function drawPlayer(ctx, p, state) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.gkKit : team.kit;
  const controlled = state.controlled === p;

  // Controlled-player ring.
  if (controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Body: kit circle with a dark rim.
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Direction tick: where the player is facing.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x + p.faceX * (PLAYER_R - 3), p.y + p.faceY * (PLAYER_R - 3));
  ctx.lineTo(p.x + p.faceX * (PLAYER_R + 4), p.y + p.faceY * (PLAYER_R + 4));
  ctx.stroke();

  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);

  // Stamina bar under the controlled player.
  if (controlled) {
    const w = 34;
    const h = 5;
    const x = p.x - w / 2;
    const y = p.y + PLAYER_R + 8;
    ctx.fillStyle = 'rgba(15,23,42,0.75)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
    ctx.fillRect(x, y, (w * p.stamina) / 100, h);
  }

  // Shot-charge bar above the controlled player while charging.
  if (controlled && state.charge > 0) {
    const w = 34;
    const h = 5;
    const x = p.x - w / 2;
    const y = p.y - PLAYER_R - 13;
    ctx.fillStyle = 'rgba(15,23,42,0.75)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = state.charge > 0.66 ? '#f87171' : state.charge > 0.33 ? '#facc15' : '#4ade80';
    ctx.fillRect(x, y, w * state.charge, h);
  }
}

function drawBallShadow(ctx, ball) {
  if (ball.owner) return; // a dribbled ball sits on the ground: no shadow gap
  const spread = 1 + ball.z * 0.004;
  const alpha = Math.max(0.12, 0.35 - ball.z * 0.002);
  ctx.fillStyle = `rgba(15,23,42,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y, BALL_R * spread, (BALL_R * 0.55) * spread, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, ball) {
  // A rising ball is drawn bigger and higher than its shadow: that is the
  // only height cue a top-down view gets, and it reads at a glance.
  const lift = ball.z;
  const r = BALL_R + lift * 0.12;
  const y = ball.y - lift;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(ball.x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(ball.x, y, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, state) {
  // Scoreboard pill, top centre, always visible.
  const score = `${TEAMS.home.short} ${state.score.home} – ${state.score.away} ${TEAMS.away.short}`;
  ctx.font = 'bold 20px sans-serif';
  const scoreW = ctx.measureText(score).width;
  const clock = formatClock(state.clock);
  ctx.font = 'bold 15px sans-serif';
  const clockW = ctx.measureText(clock).width;
  const w = Math.max(scoreW, clockW) + 36;
  const x = PITCH_CX - w / 2;
  const y = 4;
  const h = 40;
  ctx.fillStyle = 'rgba(15,23,42,0.85)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(score, PITCH_CX, y + 13);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(clock, PITCH_CX, y + 31);

  if (state.muted) {
    ctx.fillStyle = 'rgba(248,250,252,0.8)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MUTED (M)', 12, 22);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBanner(ctx, state) {
  if (state.phase === 'menu') {
    drawMenu(ctx, state);
    return;
  }
  if (state.phase === 'kickoff') {
    centerBanner(ctx, 'KICKOFF', TEAMS.home.name + ' vs ' + TEAMS.away.name, '#f8fafc');
    return;
  }
  if (state.phase === 'goal') {
    const scorer = state.goalScorer === 'home' ? TEAMS.home : TEAMS.away;
    centerBanner(ctx, 'GOAL!', scorer.name + ' score!', '#facc15');
    return;
  }
  if (state.phase === 'fulltime') {
    const home = state.score.home;
    const away = state.score.away;
    const winner = home > away
      ? TEAMS.home.name + ' win!'
      : away > home
        ? TEAMS.away.name + ' win!'
        : 'Draw!';
    const lines = [
      `FULL TIME — ${TEAMS.home.short} ${home} – ${away} ${TEAMS.away.short}`,
      winner,
      'Press R to play again',
    ];
    centerBanner(ctx, lines[0], lines[1] + '  ·  ' + lines[2], '#f8fafc', 30);
  }
}

function centerBanner(ctx, big, small, color, bigSize = 52) {
  ctx.fillStyle = 'rgba(15,23,42,0.55)';
  ctx.fillRect(0, PITCH_CY - 70, CANVAS_W, 140);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = `bold ${bigSize}px sans-serif`;
  ctx.fillText(big, PITCH_CX, PITCH_CY - 18);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(small, PITCH_CX, PITCH_CY + 32);
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('SUNSET STRIKERS', PITCH_CX, 150);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Harbor Gulls  vs  Ember Foxes', PITCH_CX, 200);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px sans-serif';
  ctx.fillText('5v5 arcade soccer  ·  2-minute match  ·  first to 3 wins', PITCH_CX, 228);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '17px sans-serif';
  const controls = [
    'Move — WASD / Arrow keys',
    'Sprint — Shift (uses stamina)',
    'Pass — X or J  ·  Click to pass toward the mouse',
    'Shoot — hold Space or K to charge, release to shoot',
    'Pause — P  ·  Mute — M  ·  Restart — R',
  ];
  controls.forEach((line, i) => {
    ctx.fillText(line, PITCH_CX, 292 + i * 28);
  });

  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 24px sans-serif';
  const blink = Math.sin(state.time * 4) > -0.4;
  if (blink) ctx.fillText('Press Enter to kick off', PITCH_CX, 478);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(15,23,42,0.6)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', PITCH_CX, PITCH_CY - 10);
  ctx.font = '18px sans-serif';
  ctx.fillText('Press P to resume', PITCH_CX, PITCH_CY + 34);
}
