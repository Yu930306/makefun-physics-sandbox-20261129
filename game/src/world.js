// Game state: the parts the player builds, the tools that build them, the
// three challenges, the score, and the per-frame update that steps the
// physics and judges the challenges. Physics lives in physics.js; this file
// owns what the parts mean.

import {
  VIEW_W, GROUND_Y, PIT_LEFT, PIT_RIGHT, SNAP_RADIUS, AXLE_RADIUS,
  BEAM_MIN_LEN, BEAM_MAX_LEN, ROPE_SEGMENT, ROPE_MAX_LEN, WHEEL_RADIUS,
  BALL_RADIUS, MASS, BEAM_STIFFNESS, MAX_PARTICLES, CHALLENGE_SCORE,
  BRIDGE_BALL_INTERVAL, BRIDGE_BALL_SPEED, TOWER_LINE_Y, TOWER_HOLD_SECONDS,
  TOWER_MAX_SPEED, DEMOLITION_NEEDED, DEMOLITION_DISPLACE,
  DEMOLITION_BLASTS, DEMOLITION_PARTS,
} from './config.js';
import { makeParticle, makeConstraint, stepPhysics, applyBlast, severConstraintsNear, particleSpeed } from './physics.js';

export function createWorld(random) {
  const world = {
    random,
    particles: [],
    constraints: [],
    parts: [],
    wheels: [],
    balls: [],
    debris: [],
    smoke: [],
    rings: [],
    tool: 'wood',
    paused: false,
    muted: false,
    score: 0,
    best: 0,
    completed: { bridge: false, tower: false, demolition: false },
    challenge: 'free',
    preview: null,
    banner: null,
    time: 0,
    frame: 0,
    // Diagnostic: the largest incoming strain seen so far, per kind, with
    // the frame and constraint it came from. Read by the test harness; it
    // never changes the simulation.
    peakStrain: {},
    bridgeTimer: 0,
    towerHold: 0,
    demoBlasts: DEMOLITION_BLASTS,
    castleParts: [],
    partLimitHit: false,
    sound: null,
    nextPartId: 1,
    clouds: [],
    speckles: [],
    stones: [],
  };
  for (let i = 0; i < 3; i++) {
    world.clouds.push({ x: random() * 1200, y: 40 + random() * 110, s: 0.7 + random() * 0.7 });
  }
  for (let i = 0; i < 28; i++) {
    const left = random() < 0.6;
    world.speckles.push({
      x: left ? random() * 800 : 1020 + random() * 250,
      y: GROUND_Y + 8 + random() * 60,
      r: 2 + random() * 5,
    });
  }
  for (let i = 0; i < 6; i++) {
    world.stones.push({ x: PIT_LEFT + 20 + random() * 140, y: 700 + random() * 16, r: 4 + random() * 7 });
  }
  world.best = loadBest();
  return world;
}

function loadBest() {
  try {
    const v = Number(window.localStorage.getItem('tumbleworks-best'));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

function saveBest(world) {
  try {
    window.localStorage.setItem('tumbleworks-best', String(world.best));
  } catch {
    // Storage may be unavailable in a sandbox; the game plays on regardless.
  }
}

function newPart(world, kind, player) {
  const part = { id: world.nextPartId++, kind, player, preset: !player, particles: [], constraints: [], home: null };
  world.parts.push(part);
  return part;
}

export function findJointNear(world, x, y, radius, exclude) {
  let best = null;
  let bestD = radius;
  for (const p of world.particles) {
    if (exclude && exclude.has(p)) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function jointParticle(world, x, y, mass, kind) {
  const p = makeParticle(x, y, 6, mass, 0, kind || 'joint');
  p.baseInvMass = p.invMass;
  world.particles.push(p);
  return p;
}

function partFull(world) {
  if (world.particles.length >= MAX_PARTICLES) {
    world.partLimitHit = true;
    return true;
  }
  return false;
}

// An axle is an unbreakable link between two joints, used for a car's
// chassis: the wheels stay a fixed distance apart however hard the car lands.
export function addAxle(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < BEAM_MIN_LEN || len > BEAM_MAX_LEN || partFull(world)) return null;
  const a = findJointNear(world, x1, y1, SNAP_RADIUS) || jointParticle(world, x1, y1, MASS.steel, 'joint');
  const b = findJointNear(world, x2, y2, SNAP_RADIUS) || jointParticle(world, x2, y2, MASS.steel, 'joint');
  if (a === b) return null;
  const part = newPart(world, 'axle', true);
  a.part = part.id;
  b.part = part.id;
  part.particles = [a, b];
  const c = makeConstraint(a, b, 'axle', part.id);
  c.stiffness = BEAM_STIFFNESS.axle;
  world.constraints.push(c);
  part.constraints = [c];
  return part;
}

// A beam is two endpoint particles and one stiff constraint. An endpoint
// within SNAP_RADIUS of an existing joint reuses that joint, so beams join.
export function addBeam(world, x1, y1, x2, y2, kind) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < BEAM_MIN_LEN || len > BEAM_MAX_LEN || partFull(world)) return null;
  const a = findJointNear(world, x1, y1, SNAP_RADIUS) || jointParticle(world, x1, y1, MASS[kind], 'joint');
  const b = findJointNear(world, x2, y2, SNAP_RADIUS) || jointParticle(world, x2, y2, MASS[kind], 'joint');
  if (a === b) return null;
  const part = newPart(world, kind, true);
  a.part = part.id;
  b.part = part.id;
  part.particles = [a, b];
  const c = makeConstraint(a, b, kind, part.id);
  c.stiffness = BEAM_STIFFNESS[kind];
  world.constraints.push(c);
  part.constraints = [c];
  world.sound?.click();
  return part;
}

// A rope is a chain of particles ROPE_SEGMENT apart. An end dragged onto a
// joint snaps to it; an unsnapped start becomes a pinned ring in mid-air so
// a rope can hang from the sky, and an unsnapped end dangles free.
export function addRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < ROPE_SEGMENT * 2 || len > ROPE_MAX_LEN || partFull(world)) return null;
  const n = Math.max(2, Math.round(len / ROPE_SEGMENT));
  const part = newPart(world, 'rope', true);
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    let p;
    if (i === 0) {
      p = findJointNear(world, x, y, SNAP_RADIUS);
      if (!p) { p = jointParticle(world, x, y, 0, 'rope-anchor'); }
    } else if (i === n) {
      // The end must snap to something already in the world (a ball, a
      // joint), never to this rope's own previous particle: the previous
      // particle is always the closest point to the end, so without the
      // exclusion the rope would end one segment short and never attach.
      p = findJointNear(world, x, y, SNAP_RADIUS, new Set(part.particles));
      if (!p) { p = jointParticle(world, x, y, MASS.rope, 'joint'); }
    } else {
      p = jointParticle(world, x, y, MASS.rope, 'joint');
    }
    p.part = part.id;
    part.particles.push(p);
    if (prev && prev !== p) {
      const c = makeConstraint(prev, p, 'rope', part.id);
      c.stiffness = BEAM_STIFFNESS.rope;
      world.constraints.push(c);
      part.constraints.push(c);
    }
    prev = p;
  }
  world.sound?.click();
  return part;
}

// A wheel is one rolling particle. Dropped near a joint it gains an axle
// constraint to that joint, so wheels can carry a chassis.
export function addWheel(world, x, y, opts) {
  if (partFull(world)) return null;
  const part = newPart(world, 'wheel', true);
  const p = makeParticle(x, y, WHEEL_RADIUS, MASS.wheel, part.id, 'wheel');
  p.baseInvMass = p.invMass;
  world.particles.push(p);
  part.particles = [p];
  const wheel = { particle: p, motor: 0, angle: 0, car: !!(opts && opts.car), part };
  world.wheels.push(wheel);
  part.wheel = wheel;
  const joint = findJointNear(world, x, y, AXLE_RADIUS);
  if (joint && joint !== p) {
    const c = makeConstraint(joint, p, 'axle', part.id);
    c.stiffness = BEAM_STIFFNESS.axle;
    world.constraints.push(c);
    part.constraints = [c];
  }
  world.sound?.click();
  return part;
}

export function addBall(world, x, y, opts) {
  if (partFull(world)) return null;
  const o = opts || {};
  const part = newPart(world, o.kind || 'ball', o.player !== false);
  const p = makeParticle(x, y, BALL_RADIUS, MASS.ball, part.id, 'ball');
  p.baseInvMass = p.invMass;
  // The physics runs 1/120 s substeps, so a starting velocity is one
  // substep of travel behind the position.
  if (o.vx) p.px = x - o.vx / 120;
  world.particles.push(p);
  part.particles = [p];
  world.balls.push(part);
  return part;
}

// Remove a part and only its own pieces. Shared joints survive while any
// other constraint still holds them (reference counting by constraint).
export function removePart(world, part) {
  const doomed = new Set(part.constraints);
  world.constraints = world.constraints.filter((c) => !doomed.has(c));
  world.wheels = world.wheels.filter((w) => w.part !== part);
  world.balls = world.balls.filter((b) => b !== part);
  world.castleParts = world.castleParts.filter((b) => b !== part);
  world.parts = world.parts.filter((q) => q !== part);
  for (const p of part.particles) {
    const held = world.constraints.some((c) => c.a === p || c.b === p);
    const isLiveCentre = world.wheels.some((w) => w.particle === p) || world.balls.some((b) => b.particles[0] === p);
    if (!held && !isLiveCentre) {
      world.particles = world.particles.filter((q) => q !== p);
    } else if (!isLiveCentre && p.kind === 'wheel') {
      p.kind = 'joint';
      p.r = 6;
    }
  }
}

function partAt(world, x, y) {
  let best = null;
  let bestD = 26;
  for (const part of world.particles.length ? world.parts : []) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = part; bestD = d; }
    }
    for (const c of part.constraints) {
      const d = distanceToSegment(x, y, c.a.x, c.a.y, c.b.x, c.b.y);
      if (d < 14 && bestD > 14) { best = part; bestD = 14; }
    }
  }
  return best;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 0.0001;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export function eraseAt(world, x, y) {
  const part = partAt(world, x, y);
  if (!part) return false;
  removePart(world, part);
  world.sound?.click();
  return true;
}

export function toggleMotorAt(world, x, y) {
  let best = null;
  let bestD = 34;
  for (const w of world.wheels) {
    const d = Math.hypot(w.particle.x - x, w.particle.y - y);
    if (d < bestD) { best = w; bestD = d; }
  }
  if (!best) return false;
  best.motor = best.motor === 0 ? 1 : best.motor === 1 ? -1 : 0;
  world.sound?.click();
  return true;
}

export function toggleAnchorAt(world, x, y) {
  const p = findJointNear(world, x, y, SNAP_RADIUS);
  if (!p) return false;
  p.pinned = !p.pinned;
  p.invMass = p.pinned ? 0 : p.baseInvMass;
  if (p.pinned) { p.px = p.x; p.py = p.y; }
  world.sound?.click();
  return true;
}

export function fireBlast(world, x, y) {
  if (world.challenge === 'demolition' && world.demoBlasts <= 0) return false;
  applyBlast(world, x, y, 1 / 120);
  for (const c of severConstraintsNear(world, x, y, 70)) {
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    for (let i = 0; i < 6; i++) {
      const a = world.random() * Math.PI * 2;
      const sp = 40 + world.random() * 160;
      world.debris.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 1, kind: c.kind });
    }
    world.sound?.crack();
  }
  world.rings.push({ x, y, r: 12, life: 1 });
  for (let i = 0; i < 8; i++) {
    const a = world.random() * Math.PI * 2;
    const s = 30 + world.random() * 90;
    world.smoke.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, r: 10 + world.random() * 14, life: 1 });
  }
  if (world.challenge === 'demolition') world.demoBlasts -= 1;
  world.sound?.blast();
  return true;
}

export function partCentroid(part) {
  let x = 0;
  let y = 0;
  for (const p of part.particles) { x += p.x; y += p.y; }
  const n = Math.max(1, part.particles.length);
  return { x: x / n, y: y / n };
}

function setBanner(world, text) {
  world.banner = { text, t: world.time, dur: 2.2 };
}

function winChallenge(world, id, text) {
  if (world.completed[id]) return;
  world.completed[id] = true;
  world.score += CHALLENGE_SCORE;
  if (world.score > world.best) { world.best = world.score; saveBest(world); }
  const done = Object.values(world.completed).filter(Boolean).length;
  setBanner(world, done === 3 ? 'MASTER BUILDER!' : text);
  world.sound?.win();
}

// The demolition castle: 12 parts on the right field, each remembering its
// home centroid so displacement can be judged.
function loadCastle(world) {
  const defs = [
    ['wood', 1100, 640, 1100, 560], ['wood', 1180, 640, 1180, 560],
    ['wood', 1100, 560, 1100, 480], ['wood', 1180, 560, 1180, 480],
    ['wood', 1100, 560, 1180, 560], ['wood', 1100, 480, 1180, 480],
    ['steel', 1100, 560, 1180, 480], ['steel', 1180, 560, 1100, 480],
    ['wood', 1080, 640, 1140, 640], ['wood', 1180, 640, 1240, 640],
  ];
  for (const [kind, x1, y1, x2, y2] of defs) {
    const part = addBeam(world, x1, y1, x2, y2, kind);
    if (part) { part.player = false; part.preset = true; part.home = partCentroid(part); world.castleParts.push(part); }
  }
  const b1 = addBall(world, 1120, 452, { player: false });
  const b2 = addBall(world, 1160, 452, { player: false });
  for (const b of [b1, b2]) {
    if (b) { b.preset = true; b.home = partCentroid(b); world.castleParts.push(b); }
  }
}

export function loadChallenge(world, id) {
  clearPlayerParts(world);
  world.challenge = id;
  world.bridgeTimer = 0;
  world.towerHold = 0;
  world.demoBlasts = DEMOLITION_BLASTS;
  if (id === 'demolition') loadCastle(world);
  if (id !== 'free') setBanner(world, id === 'bridge' ? 'BRIDGE THE GAP!' : id === 'tower' ? 'REACH THE FLAG LINE!' : 'TOPPLE THE CASTLE!');
  world.sound?.click();
}

export function clearPlayerParts(world) {
  for (const part of [...world.parts]) {
    if (part.player) removePart(world, part);
  }
  world.castleParts = [];
}

export function resetChallenge(world) {
  clearPlayerParts(world);
  world.bridgeTimer = 0;
  world.towerHold = 0;
  world.demoBlasts = DEMOLITION_BLASTS;
  if (world.challenge === 'demolition') loadCastle(world);
}

export function clearAll(world) {
  for (const part of [...world.parts]) removePart(world, part);
  world.challenge = 'free';
  world.bridgeTimer = 0;
  world.towerHold = 0;
  world.demoBlasts = DEMOLITION_BLASTS;
}

function spawnBridgeBall(world) {
  for (const p of world.particles) {
    if (Math.hypot(p.x - 60, p.y - 624) < 40) return; // spawn blocked, wait
  }
  addBall(world, 60, 624, { kind: 'bridge-ball', vx: BRIDGE_BALL_SPEED, player: false });
}

export function updateWorld(world, dt) {
  if (world.paused) return;
  world.time += dt;
  world.frame += 1;
  const sub = dt / 2;
  for (let s = 0; s < 2; s++) {
    const broken = stepPhysics(world, sub);
    for (const c of broken) {
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      for (let i = 0; i < 6; i++) {
        const a = world.random() * Math.PI * 2;
        const sp = 40 + world.random() * 160;
        world.debris.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 1, kind: c.kind });
      }
      world.sound?.crack();
    }
  }
  // Bridge challenge: a steel ball rolls in every 4 s; crossing wins.
  if (world.challenge === 'bridge' && !world.completed.bridge) {
    world.bridgeTimer += dt;
    if (world.bridgeTimer >= BRIDGE_BALL_INTERVAL) {
      world.bridgeTimer = 0;
      spawnBridgeBall(world);
    }
    for (const ball of [...world.balls]) {
      if (ball.kind !== 'bridge-ball') continue;
      const p = ball.particles[0];
      if (p.x > 1000) { removePart(world, ball); winChallenge(world, 'bridge', 'BRIDGE BUILT!'); }
      else if (p.y > 700 || p.x > 1280) removePart(world, ball);
    }
  }
  // Tower challenge: a player's particle still above the flag line for 2 s.
  if (world.challenge === 'tower' && !world.completed.tower) {
    let held = false;
    for (const part of world.parts) {
      if (!part.player) continue;
      for (const p of part.particles) {
        if (p.y < TOWER_LINE_Y && particleSpeed(p, dt) < TOWER_MAX_SPEED) { held = true; break; }
      }
      if (held) break;
    }
    world.towerHold = held ? world.towerHold + dt : 0;
    if (world.towerHold >= TOWER_HOLD_SECONDS) winChallenge(world, 'tower', 'TOWER REACHED THE FLAG!');
  }
  // Demolition challenge: 9 of 12 castle parts displaced from home.
  if (world.challenge === 'demolition' && !world.completed.demolition) {
    let displaced = 0;
    for (const part of world.castleParts) {
      const c = partCentroid(part);
      if (Math.hypot(c.x - part.home.x, c.y - part.home.y) > DEMOLITION_DISPLACE || c.y > 600) displaced += 1;
    }
    if (displaced >= DEMOLITION_NEEDED) winChallenge(world, 'demolition', 'CASTLE TOPPLED!');
  }
  for (const d of world.debris) {
    d.life -= dt * 1.4;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vy += 900 * dt;
  }
  world.debris = world.debris.filter((d) => d.life > 0);
  for (const s of world.smoke) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.r += 26 * dt;
  }
  world.smoke = world.smoke.filter((s) => s.life > 0);
  for (const r of world.rings) {
    r.life -= dt * 1.6;
    r.r += 420 * dt;
  }
  world.rings = world.rings.filter((r) => r.life > 0);
  if (world.banner && world.time - world.banner.t > world.banner.dur) world.banner = null;
}
