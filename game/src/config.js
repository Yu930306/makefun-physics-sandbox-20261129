// Tumbleworks tuning table: every number the physics, the tools and the
// challenges run on lives here, so a tweak never means hunting through code.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 640;
export const PIT_LEFT = 820;
export const PIT_RIGHT = 1000;
export const PIT_BOTTOM = 720;
export const TOOLBAR_H = 64;
export const TOOLBAR_Y = VIEW_H - TOOLBAR_H;

export const GRAVITY = 1600; // px per second squared
export const DAMPING = 0.999; // velocity kept per substep
export const SUBSTEPS = 2; // 1/120 s each, inside one 1/60 s frame
export const SOLVER_ITERATIONS = 8;
export const MAX_SPEED = 2600; // px/s, hard clamp so blasts cannot explode the solver
export const MAX_PARTICLES = 600;
export const MAX_BLAST_DV = 2000; // px/s, most speed one blast may add to one particle

export const GROUND_FRICTION = 0.85;
export const BALL_RESTITUTION = 0.72;
export const WHEEL_RESTITUTION = 0.3;
export const MOTOR_SPEED = 200; // px/s, drive speed of a motor wheel
export const CAR_MOTOR_SPEED = 420; // px/s, the flight-scene car motor

export const BLAST_RADIUS = 180;
export const SNAP_RADIUS = 26; // px, how close a drag end must be to join a joint
export const AXLE_RADIUS = 30; // px, how close a wheel must be to a joint to get an axle
export const BEAM_MIN_LEN = 30;
export const BEAM_MAX_LEN = 480;
export const ROPE_SEGMENT = 14; // px between rope particles
export const ROPE_MAX_LEN = 420;
export const WHEEL_RADIUS = 26;
export const BALL_RADIUS = 16;

// Masses (inverse mass 0 = pinned). Beam endpoints carry the beam's mass.
export const MASS = { wood: 1.0, steel: 2.0, ball: 1.2, wheel: 2.5, rope: 0.4 };

// Breakage is judged on strain: how far a constraint is stretched from its
// rest length after the solver has done its best. A blast flings endpoints
// apart and leaves real stretch; ordinary rolling and swaying barely
// stretches a beam at all, however hard the solver works to hold it.
export const BREAK_TENSION = { wood: 1e9, steel: 1e9, rope: 1e9, axle: 1e9 };
export const BREAK_STRAIN = { wood: 0.22, steel: 0.15, rope: 1.0, axle: 1e9 };
export const BEAM_STIFFNESS = { wood: 0.95, steel: 1.0, rope: 1.0, axle: 1.0 };

// The nine tools, in toolbar order. Keys 1-9 select them.
export const TOOLS = [
  { key: '1', id: 'wood', name: 'Wood Beam', verb: 'Drag to build a wood beam' },
  { key: '2', id: 'steel', name: 'Steel Beam', verb: 'Drag to build a steel beam' },
  { key: '3', id: 'wheel', name: 'Wheel', verb: 'Click to drop a wheel' },
  { key: '4', id: 'rope', name: 'Rope', verb: 'Drag to hang a rope' },
  { key: '5', id: 'ball', name: 'Ball', verb: 'Click to drop a bouncy ball' },
  { key: '6', id: 'motor', name: 'Motor', verb: 'Click a wheel to power it' },
  { key: '7', id: 'blast', name: 'Blast', verb: 'Click anywhere to blast it' },
  { key: '8', id: 'anchor', name: 'Anchor', verb: 'Click a joint to pin it' },
  { key: '9', id: 'eraser', name: 'Eraser', verb: 'Click a part to remove it' },
];

export const CHALLENGES = [
  { id: 'free', name: 'Free Play' },
  { id: 'bridge', name: 'Bridge' },
  { id: 'tower', name: 'Tower' },
  { id: 'demolition', name: 'Demolition' },
];

export const BRIDGE_BALL_INTERVAL = 4; // seconds between bridge balls
export const BRIDGE_BALL_SPEED = 140; // px/s rolling in from the left
export const TOWER_LINE_Y = 200;
export const TOWER_HOLD_SECONDS = 2;
export const TOWER_MAX_SPEED = 40; // px/s, a qualifying particle must be this still
export const DEMOLITION_PARTS = 12;
export const DEMOLITION_NEEDED = 9; // parts displaced to win
export const DEMOLITION_DISPLACE = 80; // px from home counts as displaced
export const DEMOLITION_BLASTS = 3;
export const CHALLENGE_SCORE = 500;

export const COLORS = {
  skyTop: '#8ec9ee',
  skyBottom: '#eef7ff',
  sun: '#ffd76a',
  sunHalo: 'rgba(255, 215, 106, 0.35)',
  mountainFar: '#a8bfc9',
  mountainNear: '#86a58c',
  grass: '#7fb069',
  grassDark: '#6b9a58',
  dirt: '#8a6b4f',
  dirtDark: '#75583f',
  pit: '#54432f',
  wood: '#b07a45',
  woodDark: '#8a5a2e',
  woodLight: '#c99a63',
  steel: '#4a5a6b',
  steelDark: '#33404e',
  steelLight: '#7d93a8',
  rope: '#8a6b3f',
  tire: '#262626',
  hub: '#d9d9d9',
  motorHub: '#ffc93c',
  ballRed: '#e74c3c',
  ballWhite: '#f7f3ea',
  toolbar: '#2e3a46',
  toolbarEdge: '#22303c',
  chip: 'rgba(255,255,255,0.92)',
  chipActive: '#ffc93c',
  ink: '#22303c',
};
