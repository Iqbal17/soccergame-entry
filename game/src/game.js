// Sunset Strikers — game orchestration.
// The state machine (menu → kickoff → play → goal → fulltime), the match
// clock, scoring, kickoff resets, and the human player's actions (move,
// sprint, pass, charged shot). Physics live in physics.js, AI in ai.js,
// drawing in render.js; this file wires them together and owns the state.

import {
  BALL, GOAL_BANNER_SECONDS, GOAL_HALF, KICKOFF_SECONDS, MATCH_SECONDS,
  PITCH, PITCH_CX, PITCH_CY, PITCH_RIGHT, ROLES, SHIRT_NUMBERS,
  SPEEDS, STAMINA, TEAMS, WIN_SCORE,
} from './config.js';
import {
  bestPassTarget, formationSpot, maybeSwitchControl, passTargetToward,
  steerPlayer, updateGoalkeeper, updateOutfielder, updateStamina,
} from './ai.js';
import {
  createBall, launchBall, separatePlayers, tryTackle, tryTrap, updateBall,
} from './physics.js';
import { render } from './render.js';

function makePlayer(teamKey, role, slot, num) {
  const spot = formationSpot(teamKey, role, slot);
  return {
    team: teamKey,
    role,
    slot, // index within the role (the two DFs are slots 0 and 1)
    num,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    faceX: teamKey === 'home' ? 1 : -1,
    faceY: 0,
    stamina: STAMINA.max,
    tackleCooldown: 0,
  };
}

function makePlayers() {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    const perRole = {};
    ROLES.forEach((role, i) => {
      const slot = perRole[role] ?? 0;
      perRole[role] = slot + 1;
      players.push(makePlayer(teamKey, role, slot, SHIRT_NUMBERS[teamKey][i]));
    });
  }
  return players;
}

function parseScore(text, fallback) {
  const m = /^(\d+)-(\d+)$/.exec((text || '').trim());
  if (!m) return fallback;
  return { home: Number(m[1]), away: Number(m[2]) };
}

function parseClock(text, fallbackSeconds) {
  const raw = (text || '').trim();
  if (raw === '') return fallbackSeconds;
  const m = /^(\d+):(\d{1,2})$/.exec(raw);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallbackSeconds;
}

export function createGame({ input, audio, scene = 'menu', score = null, clock = null }) {
  const state = {
    phase: 'menu',
    paused: false,
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phaseTimer: 0,
    goalScorer: null,
    time: 0,
    crowd: 0,
    charge: 0,
    muted: false,
    sprinting: false,
    switchTimer: 0,
    players: makePlayers(),
    ball: createBall(),
    controlled: null,
  };

  // -- setup ---------------------------------------------------------------

  function placeFormation() {
    for (const p of state.players) {
      const spot = formationSpot(p.team, p.role, p.slot);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = p.team === 'home' ? 1 : -1;
      p.faceY = 0;
      p.tackleCooldown = 0;
    }
  }

  function nearestHomeToBall() {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // Reset for a kickoff: formation spots, the kicking team's forward on
  // the ball at the centre spot, the other forward back in position.
  function resetKickoff(kickoffTeam) {
    placeFormation();
    const dir = TEAMS[kickoffTeam].attackDir;
    const kicker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    kicker.x = PITCH_CX - dir * 26;
    kicker.y = PITCH_CY;
    kicker.faceX = dir;
    const ball = state.ball;
    ball.x = PITCH_CX;
    ball.y = PITCH_CY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = kicker;
    ball.receiver = null;
    ball.stealTimer = 0;
    state.controlled = kickoffTeam === 'home' ? kicker : nearestHomeToBall();
    state.switchTimer = 0.4;
    state.phase = 'kickoff';
    state.phaseTimer = KICKOFF_SECONDS;
    state.charge = 0;
  }

  function startMatch() {
    state.score = { home: 0, away: 0 };
    state.clock = MATCH_SECONDS;
    state.goalScorer = null;
    for (const p of state.players) p.stamina = STAMINA.max;
    audio.ensure();
    audio.click();
    resetKickoff('home');
  }

  function endMatch() {
    state.phase = 'fulltime';
    state.phaseTimer = 0;
    state.clock = 0;
    audio.whistle(3);
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.goalScorer = scoringTeam;
    state.phase = 'goal';
    state.phaseTimer = GOAL_BANNER_SECONDS;
    state.crowd = 1;
    state.charge = 0;
    audio.crowd();
    audio.whistle(2);
  }

  // -- scene initial states (real game states, for screenshots) -----------

  function applyScene() {
    if (scene === 'kickoff') {
      startMatch();
      state.score = parseScore(score, { home: 0, away: 0 });
      state.clock = parseClock(clock, MATCH_SECONDS);
      return;
    }
    if (scene === 'play') {
      // Live-gameplay state: no banner, open-play spread (not the
      // kickoff bunch), ball at the home midfielder's feet.
      state.score = parseScore(score, { home: 0, away: 0 });
      state.clock = parseClock(clock, 97);
      placeFormation();
      for (const p of state.players) {
        const dir = p.team === 'home' ? 1 : -1;
        if (p.role === 'FW') {
          p.x = PITCH_CX + dir * 220; // pushed up toward the opposing goal
          p.y = PITCH_CY - dir * 110;
        } else if (p.role === 'MF') {
          p.x = PITCH_CX + dir * 60; // spread midfield
          p.y = PITCH_CY + (p.team === 'home' ? 55 : -55);
        } else if (p.role === 'DF') {
          p.x = PITCH_CX - dir * 260; // dropped back toward their own goal
          p.y = PITCH_CY + (p.slot === 0 ? -150 : 150);
        }
        // GKs stay on their formation spots.
      }
      const carrier = state.players.find((p) => p.team === 'home' && p.role === 'MF');
      const ball = state.ball;
      ball.x = carrier.x;
      ball.y = carrier.y;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.owner = carrier;
      ball.receiver = null;
      ball.stealTimer = 0;
      state.controlled = carrier;
      state.switchTimer = 0.4;
      state.phase = 'play';
      state.phaseTimer = 0;
      state.charge = 0;
      return;
    }
    if (scene === 'goal') {
      state.score = parseScore(score, { home: 1, away: 0 });
      state.clock = parseClock(clock, 75);
      placeFormation();
      // Celebration cluster: the scoring team's forwards/midfielders
      // crowd the right goal mouth instead of standing in formation.
      const scorerFW = state.players.find((p) => p.team === 'home' && p.role === 'FW');
      scorerFW.x = PITCH_RIGHT - 85;
      scorerFW.y = PITCH_CY - 30;
      const scorerMF = state.players.find((p) => p.team === 'home' && p.role === 'MF');
      scorerMF.x = PITCH_RIGHT - 130;
      scorerMF.y = PITCH_CY + 42;
      state.goalScorer = 'home';
      state.phase = 'goal';
      state.phaseTimer = GOAL_BANNER_SECONDS / 2; // mid-celebration
      state.crowd = 1;
      const ball = state.ball;
      ball.x = PITCH_RIGHT + 12; // in the net, home having scored
      ball.y = PITCH_CY + 8;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.owner = null;
      ball.receiver = null;
      state.controlled = state.players.find((p) => p.team === 'home' && p.role === 'FW');
      return;
    }
    if (scene === 'fulltime') {
      state.score = parseScore(score, { home: 3, away: 1 });
      state.clock = 0;
      placeFormation();
      state.phase = 'fulltime';
      state.controlled = state.players.find((p) => p.team === 'home' && p.role === 'FW');
      return;
    }
    // Default: menu.
    placeFormation();
    state.controlled = state.players.find((p) => p.team === 'home' && p.role === 'FW');
  }

  // -- human actions -------------------------------------------------------

  function doPass(target) {
    const from = state.controlled;
    const ball = state.ball;
    if (!from || ball.owner !== from || !target) return;
    const lead = 0.25;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    launchBall(ball, from, tx, ty, BALL.passSpeed, 0);
    ball.receiver = target;
    audio.kick(0.25);
    state.controlled = target;
    state.switchTimer = 0.3;
    state.charge = 0;
  }

  function doShoot(power) {
    const from = state.controlled;
    const ball = state.ball;
    if (!from || ball.owner !== from) return;
    const dir = TEAMS.home.attackDir;
    const goalX = dir === 1 ? PITCH_RIGHT : PITCH.x;
    // Aim inside the mouth, biased by where the shooter stands.
    const aimY = Math.max(
      PITCH_CY - GOAL_HALF + 12,
      Math.min(PITCH_CY + GOAL_HALF - 12, PITCH_CY + (from.y - PITCH_CY) * 0.25),
    );
    const speed = BALL.shotMinSpeed + (BALL.shotMaxSpeed - BALL.shotMinSpeed) * power;
    launchBall(ball, from, goalX, aimY, speed, power * 260);
    audio.kick(power);
    state.charge = 0;
  }

  function updateControlled(dt) {
    const p = state.controlled;
    if (!p) return;
    const axis = input.moveAxis();
    const wantSprint = input.isSprinting();
    const canSprint = p.stamina >= STAMINA.minToSprint || (state.sprinting && p.stamina > 0);
    state.sprinting = wantSprint && canSprint;
    const speed = state.sprinting ? SPEEDS.sprint : SPEEDS.walk;
    steerPlayer(p, p.x + axis.x * 60, p.y + axis.y * 60, speed, dt);
    updateStamina(p, state.sprinting, dt);

    // Charged shot: hold Space/K to build power, release to shoot.
    const hasBall = state.ball.owner === p;
    state.charge = hasBall ? input.shootCharge() : 0;
    const released = input.takeShootRelease();
    if (released !== null && hasBall) doShoot(Math.max(released, 0.15));

    if (input.justPressed('KeyX') || input.justPressed('KeyJ')) {
      doPass(bestPassTarget(state.players, p, p.faceX, p.faceY));
    }
    for (const click of input.takeClicks()) {
      doPass(passTargetToward(state.players, p, click.x, click.y));
    }
  }

  // -- per-frame update ----------------------------------------------------

  function update(dt) {
    state.time += dt;
    state.crowd = Math.max(0, state.crowd - dt / 2.5);
    for (const p of state.players) {
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    }

    // Global keys, available in every phase.
    if (input.justPressed('KeyM')) {
      audio.ensure();
      state.muted = audio.toggleMute();
    }

    if (state.phase === 'menu') {
      if (input.justPressed('Enter') || input.takeClicks().length > 0) {
        startMatch();
      }
      return;
    }

    if (state.phase === 'fulltime') {
      if (input.justPressed('KeyR') || input.justPressed('Enter') || input.takeClicks().length > 0) {
        startMatch();
      }
      return;
    }

    // Pause toggles during kickoff / play / goal.
    if (input.justPressed('KeyP')) {
      state.paused = !state.paused;
      audio.click();
    }
    if (state.paused) {
      input.takeClicks(); // clicks while paused must not queue a pass
      return;
    }
    if (input.justPressed('KeyR')) startMatch();

    if (state.phase === 'kickoff') {
      input.takeClicks();
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'play';
        audio.whistle(1);
      }
      return;
    }

    if (state.phase === 'goal') {
      input.takeClicks();
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        const over = state.score.home >= WIN_SCORE
          || state.score.away >= WIN_SCORE
          || state.clock <= 0;
        if (over) endMatch();
        else resetKickoff(state.goalScorer === 'home' ? 'away' : 'home');
      }
      return;
    }

    // Phase 'play': the match clock runs, and only here.
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      endMatch();
      return;
    }

    updateControlled(dt);

    // AI: keepers and every outfielder the human is not controlling.
    for (const p of state.players) {
      if (p === state.controlled) continue;
      if (p.role === 'GK') updateGoalkeeper(p, state.ball, dt);
      else updateOutfielder(p, state, dt);
    }
    // The keeper under human control never happens (auto-switch excludes
    // the GK), but keep the controlled player's own keeper AI-free anyway.

    const scorer = updateBall(state.ball, dt);
    if (scorer) {
      onGoal(scorer);
      return;
    }

    if (!state.ball.owner) {
      for (const p of state.players) {
        if (tryTrap(state.ball, p)) break;
      }
    }
    tryTackle(state.ball, state.players, dt);
    separatePlayers(state.players);

    // Control follows possession: the owner when a home player has the
    // ball, otherwise the home player nearest the ball.
    if (state.ball.owner && state.ball.owner.team === 'home') {
      if (state.controlled !== state.ball.owner) {
        state.controlled = state.ball.owner;
        state.switchTimer = 0.3;
      }
    } else {
      maybeSwitchControl(state, dt);
    }
  }

  applyScene();

  return {
    state,
    update,
    render(ctx) {
      render(ctx, state);
    },
  };
}
