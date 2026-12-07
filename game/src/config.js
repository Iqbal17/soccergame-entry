// Sunset Strikers — shared constants for the whole game.
// One place for every number the other modules agree on: pitch size, teams,
// match rules, speeds and stamina. Nothing here touches the DOM or audio.

export const CANVAS_W = 960;
export const CANVAS_H = 640;

// The pitch sits inside a ring of stands (crowd dots) around the canvas.
export const PITCH = { x: 40, y: 48, w: 880, h: 560 };
export const PITCH_CX = PITCH.x + PITCH.w / 2; // 480
export const PITCH_CY = PITCH.y + PITCH.h / 2; // 328
export const PITCH_RIGHT = PITCH.x + PITCH.w;
export const PITCH_BOTTOM = PITCH.y + PITCH.h;

// Goals: a mouth this tall, centred on the pitch's middle line, with a
// shallow net behind each goal line.
export const GOAL_HALF = 55;
export const GOAL_DEPTH = 22;
export const POST_R = 4;

export const BALL_R = 7;
export const PLAYER_R = 13;

// Match rules.
export const MATCH_SECONDS = 120; // two-minute matches
export const WIN_SCORE = 3; // first to 3 ends the match early
export const KICKOFF_SECONDS = 1.2; // "KICKOFF" banner before play resumes
export const GOAL_BANNER_SECONDS = 2.0; // "GOAL!" banner before the restart

// Teams. Home attacks right (attackDir +1), away attacks left (-1).
export const TEAMS = {
  home: {
    key: 'home',
    name: 'Harbor Gulls',
    short: 'GUL',
    kit: '#14b8a6',
    trim: '#0f766e',
    gkKit: '#facc15',
    attackDir: 1,
  },
  away: {
    key: 'away',
    name: 'Ember Foxes',
    short: 'FOX',
    kit: '#f97316',
    trim: '#c2410c',
    gkKit: '#a855f7',
    attackDir: -1,
  },
};

// Roles in a 5v5 side: one keeper, two defenders, one midfielder, one forward.
export const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];
export const SHIRT_NUMBERS = { home: [1, 4, 5, 8, 9], away: [1, 2, 3, 7, 10] };

// Movement speeds in pitch units per second.
export const SPEEDS = {
  walk: 205,
  sprint: 288,
  ai: 196,
  gk: 218,
  dive: 430,
};

// Stamina: drains while sprinting, regens otherwise, needs a minimum to start.
export const STAMINA = { max: 100, drain: 30, regen: 15, minToSprint: 10 };

// Ball tuning.
export const BALL = {
  groundFriction: 1.35, // exponential damping per second while rolling
  airDrag: 0.25, // damping per second while airborne
  gravity: 950, // pulls the ball's height back to the ground
  bounce: 0.45, // how much height velocity survives a bounce
  passSpeed: 470,
  shotMinSpeed: 480,
  shotMaxSpeed: 920,
  trapSpeed: 260, // a receiver traps a pass arriving slower than this
  trapRadius: 20,
};

// How long a player is safe from an immediate re-tackle after losing the ball.
export const STEAL_COOLDOWN = 0.8;
export const STEAL_GRACE = 0.5;
