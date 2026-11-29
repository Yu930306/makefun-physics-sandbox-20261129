// Verlet point-and-constraint physics: particles carry a position and a
// previous position, constraints hold them at rest length, and collisions
// push circles out of the ground polyline, each other, and beam capsules.
// Breakage is judged on tension, the largest single correction a constraint
// absorbs in one solver iteration: stiff beams barely stretch, so strain
// would never break them, but tension spikes under a blast or a heavy
// hanging load.

import {
  GRAVITY, DAMPING, SUBSTEPS, SOLVER_ITERATIONS, MAX_SPEED,
  GROUND_FRICTION, BALL_RESTITUTION, WHEEL_RESTITUTION,
  MOTOR_SPEED, BLAST_RADIUS, MAX_BLAST_DV, BREAK_STRAIN, CAR_MOTOR_SPEED,
  GROUND_Y, PIT_LEFT, PIT_RIGHT, PIT_BOTTOM,
} from './config.js';

export function makeParticle(x, y, radius, mass, partId, kind) {
  return {
    x, y, px: x, py: y, r: radius,
    invMass: mass > 0 ? 1 / mass : 0,
    pinned: mass === 0,
    part: partId, kind: kind || 'joint',
    groundContact: false, groundVx: 0,
  };
}

export function makeConstraint(a, b, kind, partId) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b, kind, part: partId,
    rest: Math.hypot(dx, dy),
    stiffness: 1.0,
    tension: 0,
    broken: false,
  };
}

export function particleSpeed(p, dt) {
  const vx = (p.x - p.px) / dt;
  const vy = (p.y - p.py) / dt;
  return Math.hypot(vx, vy);
}

function clampSpeed(p, dt) {
  const vx = (p.x - p.px) / dt;
  const vy = (p.y - p.py) / dt;
  const speed = Math.hypot(vx, vy);
  if (speed > MAX_SPEED) {
    const k = MAX_SPEED / speed;
    p.px = p.x - vx * k * dt;
    p.py = p.y - vy * k * dt;
  }
}

// One fixed substep: integrate, solve constraints, collide, drive motors.
export function stepPhysics(world, dt) {
  const broken = [];
  const g = GRAVITY * dt * dt;
  for (const p of world.particles) {
    p.groundContact = false;
    if (p.pinned || p.invMass === 0) continue;
    const nx = p.x + (p.x - p.px) * DAMPING;
    const ny = p.y + (p.y - p.py) * DAMPING + g;
    p.px = p.x;
    p.py = p.y;
    p.x = nx;
    p.y = ny;
  }
  for (const c of world.constraints) c.tension = 0;
  // Incoming strain, measured right after integration and before the solver
  // runs: the deformation the load imposed this substep. The solver's
  // residual strain is near zero even under a blast, so this is the number
  // breakage is judged on.
  for (const c of world.constraints) {
    const d = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
    c.strainIn = Math.abs(d - c.rest) / c.rest;
    const peak = world.peakStrain[c.kind];
    if (!peak || c.strainIn > peak.value) {
      world.peakStrain[c.kind] = {
        value: Math.round(c.strainIn * 1000) / 1000,
        frame: world.frame,
        a: [Math.round(c.a.x), Math.round(c.a.y)],
        b: [Math.round(c.b.x), Math.round(c.b.y)],
        rest: Math.round(c.rest),
      };
    }
  }
  for (let i = 0; i < SOLVER_ITERATIONS; i++) {
    for (const c of world.constraints) {
      if (c.broken) continue;
      const { a, b } = c;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - c.rest) / dist;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const k = c.stiffness * diff / wSum;
      const cx = dx * k;
      const cy = dy * k;
      if (a.invMass > 0) { a.x += cx * a.invMass; a.y += cy * a.invMass; }
      if (b.invMass > 0) { b.x -= cx * b.invMass; b.y -= cy * b.invMass; }
      // Tension is the largest single correction, not the sum: a coupled
      // structure re-corrects small errors for many iterations, and summing
      // those would call an ordinary tower a breaking load.
      const mag = Math.abs(cx) + Math.abs(cy);
      if (mag > c.tension) c.tension = mag;
    }
  }
  for (const c of world.constraints) {
    const dist = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
    c.strain = Math.abs(dist - c.rest) / c.rest;
    if (!c.broken && (c.strainIn || 0) > (BREAK_STRAIN[c.kind] ?? 1e9)) {
      c.broken = true;
      broken.push(c);
    }
  }
  if (broken.length > 0) {
    world.constraints = world.constraints.filter((c) => !c.broken);
  }
  collideGround(world);
  collideParticles(world);
  collideBeams(world);
  for (const p of world.particles) {
    if (p.x < p.r) { p.x = p.r; }
    if (p.x > 1280 - p.r) { p.x = 1280 - p.r; }
    clampSpeed(p, dt);
  }
  driveMotors(world, dt);
  return broken;
}

// The ground is a heightfield, not a thin line: solid below the surface,
// empty above it. A particle that sinks below the surface is always pushed
// back UP to it — pushing it away from the line, as a segment test would,
// shoves a particle that slipped under the line ever deeper.
function collideGround(world) {
  for (const p of world.particles) {
    if (p.invMass === 0) continue;
    const inPit = p.x > PIT_LEFT && p.x < PIT_RIGHT;
    const floorY = inPit ? PIT_BOTTOM : GROUND_Y;
    if (p.y > floorY - p.r) {
      const push = p.y - (floorY - p.r);
      p.y -= push;
      p.py -= push;
      const vy = p.y - p.py;
      if (vy > 0) {
        const rest = p.kind === 'ball' ? BALL_RESTITUTION : p.kind === 'wheel' ? WHEEL_RESTITUTION : 0;
        p.py += (1 + rest) * vy;
      }
      p.groundContact = true;
      // Rolling resistance: light for balls and wheels, so they keep
      // rolling; joints grip hard, so a structure's feet do not slide away
      // under it and a ramp or tower stands instead of slowly collapsing.
      const drag = p.kind === 'joint' ? 0.5 : (1 - GROUND_FRICTION) * 0.01;
      p.px += (p.x - p.px) * drag;
      // Static grip: a joint resting on the ground and barely moving sticks
      // where it is. Velocity damping alone cannot hold a structure still
      // under a steady sideways load — the feet keep re-accelerating and the
      // whole frame walks. A joint flung by a blast moves far faster than
      // this and still slides.
      if (p.kind === 'joint' && Math.abs(p.x - p.px) < 0.5) p.px = p.x;
    }
    // Pit walls: only while the particle's centre is in the pit's height band.
    if (p.y > GROUND_Y && p.y < PIT_BOTTOM) {
      if (p.x > PIT_LEFT - p.r && p.x < PIT_LEFT + p.r) {
        if (p.x >= PIT_LEFT) { const push = (PIT_LEFT + p.r) - p.x; p.x += push; p.px += push; }
        else { const push = p.x - (PIT_LEFT - p.r); p.x -= push; p.px -= push; }
      }
      if (p.x > PIT_RIGHT - p.r && p.x < PIT_RIGHT + p.r) {
        if (p.x <= PIT_RIGHT) { const push = p.x - (PIT_RIGHT - p.r); p.x -= push; p.px -= push; }
        else { const push = (PIT_RIGHT + p.r) - p.x; p.x += push; p.px += push; }
      }
    }
  }
}

// Push a particle out of a beam's capsule: the closest point on the beam's
// segment, pushed away by the particle radius plus the beam's half-thickness.
function pushOutOfSegment(p, x1, y1, x2, y2, extraRadius, restOverride) {
  const radius = p.r + (extraRadius || 0);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 0.0001;
  let t = ((p.x - x1) * dx + (p.y - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  const ox = p.x - cx;
  const oy = p.y - cy;
  const dist = Math.hypot(ox, oy);
  if (dist >= radius || dist === 0) return false;
  // A positional push must move the previous position by the same amount,
  // or it silently eats the particle's velocity: a ball rolling over a
  // beam's end cap would grind to a halt instead of rolling over it.
  const restitution = restOverride !== undefined ? restOverride
    : p.kind === 'ball' ? BALL_RESTITUTION : p.kind === 'wheel' ? WHEEL_RESTITUTION : 0;
  const vx = (p.x - p.px);
  const vy = (p.y - p.py);
  // Near a beam's end, push along the beam's normal instead of radially
  // from the end cap: a ball rolling onto a beam climbs the small step
  // instead of being bounced back off the round cap.
  let nx;
  let ny;
  if (t < 0.08 || t > 0.92) {
    const slen = Math.hypot(dx, dy) || 1;
    nx = -dy / slen;
    ny = dx / slen;
    if (nx * ox + ny * oy < 0) { nx = -nx; ny = -ny; }
  } else {
    nx = ox / dist;
    ny = oy / dist;
  }
  const vn = vx * nx + vy * ny;
  const pushAmt = radius - dist;
  p.x += nx * pushAmt;
  p.y += ny * pushAmt;
  p.px += nx * pushAmt;
  p.py += ny * pushAmt;
  if (vn < 0) {
    const bounce = -vn * (1 + restitution);
    p.px -= nx * bounce;
    p.py -= ny * bounce;
  }
  if (ny < -0.5) p.groundContact = true;
  return true;
}

function collideParticles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      // A ball or wheel rolling over a beam joint must not snag on it: the
      // beam's capsule collision already covers the joint, so a mover and a
      // joint never push each other directly.
      const aMover = a.kind === 'ball' || a.kind === 'wheel';
      const bMover = b.kind === 'ball' || b.kind === 'wheel';
      if (aMover !== bMover && (a.kind === 'joint' || b.kind === 'joint')) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const distSq = dx * dx + dy * dy;
      if (distSq >= min * min || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const push = (min - dist) / dist / wSum;
      const px = dx * push;
      const py = dy * push;
      // Separate positions and previous positions alike, so the push does
      // not eat velocity; then reflect part of the approach speed so two
      // balls bounce instead of grinding through each other.
      const nx = dx / dist;
      const ny = dy / dist;
      const rvx = (b.x - b.px) - (a.x - a.px);
      const rvy = (b.y - b.py) - (a.y - a.py);
      const rvn = rvx * nx + rvy * ny;
      const rest = (a.kind === 'ball' || b.kind === 'ball') ? 0.5 : 0;
      if (a.invMass > 0) {
        a.x -= px * a.invMass; a.y -= py * a.invMass;
        a.px -= px * a.invMass; a.py -= py * a.invMass;
      }
      if (b.invMass > 0) {
        b.x += px * b.invMass; b.y += py * b.invMass;
        b.px += px * b.invMass; b.py += py * b.invMass;
      }
      if (rvn < 0) {
        // Reflect the approach speed along the normal, split by inverse mass.
        const j = (-(1 + rest) * rvn) / wSum;
        if (a.invMass > 0) { a.px += j * a.invMass * nx; a.py += j * a.invMass * ny; }
        if (b.invMass > 0) { b.px -= j * b.invMass * nx; b.py -= j * b.invMass * ny; }
      }
    }
  }
}

// Every free particle rests on beams as if each beam were a capsule, so
// stacked structures hold: joints as well as balls and wheels. A particle
// that is a beam's own endpoint sits exactly on the segment, where the
// push-out test returns false, so joined beams are never pushed apart.
function collideBeams(world) {
  const movers = world.particles.filter((p) => p.invMass > 0);
  const beams = world.constraints.filter((c) => c.kind === 'wood' || c.kind === 'steel');
  for (const p of movers) {
    for (const c of beams) {
      // Beams are dead surfaces with no bounce: a ball rolls up and over a
      // beam's end cap instead of being reflected back off it.
      pushOutOfSegment(p, c.a.x, c.a.y, c.b.x, c.b.y, 5, 0);
    }
  }
}

function driveMotors(world, dt) {
  for (const w of world.wheels) {
    if (!w.motor) continue;
    const p = w.particle;
    if (!p.groundContact) continue;
    const speed = w.motor * (w.car ? CAR_MOTOR_SPEED : MOTOR_SPEED);
    const vx = (p.x - p.px) / dt;
    const target = speed;
    const nvx = vx + (target - vx) * 0.25;
    p.px = p.x - nvx * dt;
    w.angle = (w.angle || 0) + (nvx * dt) / p.r;
  }
  // Rolling wheels spin from ground travel even without a motor.
  for (const w of world.wheels) {
    const p = w.particle;
    if (p.groundContact) {
      const vx = (p.x - p.px) / dt;
      w.angle = (w.angle || 0) + (vx * dt) / p.r;
    }
  }
}

// A blast snaps any beam or rope whose segment passes close to its centre:
// the core of the explosion cuts straight through structure, so a blast at
// a tower's base always takes its legs out.
export function severConstraintsNear(world, x, y, radius) {
  const cut = [];
  const left = [];
  for (const c of world.constraints) {
    if (c.kind === 'axle') { left.push(c); continue; }
    const d = distanceToSegment(x, y, c.a.x, c.a.y, c.b.x, c.b.y);
    if (d < radius) cut.push(c);
    else left.push(c);
  }
  world.constraints = left;
  for (const c of cut) {
    const part = world.parts.find((q) => q.id === c.part);
    if (part) part.constraints = part.constraints.filter((q) => q !== c);
  }
  return cut;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 0.0001;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

// Radial blast: every particle inside the radius is shoved away from the
// centre, harder the closer it is, with a slight upward bias.
export function applyBlast(world, x, y, dt) {
  const hits = [];
  for (const p of world.particles) {
    if (p.invMass === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d > BLAST_RADIUS || d === 0) continue;
    const fall = 1 - d / BLAST_RADIUS;
    let dv = fall * MAX_BLAST_DV;
    if (dv > MAX_BLAST_DV) dv = MAX_BLAST_DV;
    const nx = dx / d;
    const ny = dy / d - 0.25; // a little lift
    const nl = Math.hypot(nx, ny) || 1;
    p.px -= (nx / nl) * dv * dt;
    p.py -= (ny / nl) * dv * dt;
    hits.push(p);
  }
  return hits;
}

export { SUBSTEPS };
