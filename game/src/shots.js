// Staged screenshot scenes: each one builds a fixed scene from the same
// tools the player uses, runs the physics a fixed number of steps, and
// stops on the most telling frame. Everything here is deterministic: the
// world is seeded, the steps are counted, and no animation loop runs.

import { addBeam, addRope, addWheel, addBall, addAxle, fireBlast, clearAll, updateWorld } from './world.js';

export function stageShot(name, world, frames) {
  clearAll(world);
  world.score = 0;
  world.completed = { bridge: false, tower: false, demolition: false };
  world.challenge = 'free';
  let steps = frames;
  if (name === 'collapse') {
    if (steps === undefined) steps = 110;
    buildCollapseTower(world);
    // The blast goes off in the middle of the wood upper storey, not at the
    // base: the severing cuts the wood there, so the tower splits apart
    // instead of toppling as one rigid unit.
    fireBlast(world, 540, 460);
  } else if (name === 'bridge') {
    if (steps === undefined) steps = 95;
    world.challenge = 'bridge';
    buildBridge(world);
    addBall(world, 700, 624, { vx: 140, player: false, kind: 'bridge-ball' });
  } else if (name === 'flight') {
    if (steps === undefined) steps = 110;
    buildRampCar(world);
  } else if (name === 'build') {
    if (steps === undefined) steps = 0;
    buildHalfTower(world);
    // A beam mid-drag, aimed at the wheel: the preview and its green snap
    // ring are drawn through the same path a real mouse drag uses.
    world.preview = {
      tool: 'wood',
      from: { x: 500, y: 450 },
      to: { x: 684, y: 600 },
      snap: { x: 700, y: 614 },
      length: Math.hypot(684 - 500, 600 - 450),
    };
  }
  for (let i = 0; i < steps; i++) updateWorld(world, 1 / 60);
  return { name, frames: steps };
}

// A tower of steel below and wood above, with a ball on top.
function buildCollapseTower(world) {
  addBeam(world, 500, 640, 500, 520, 'steel');
  addBeam(world, 580, 640, 580, 520, 'steel');
  addBeam(world, 500, 520, 580, 520, 'steel');
  addBeam(world, 500, 520, 500, 400, 'wood');
  addBeam(world, 580, 520, 580, 400, 'wood');
  addBeam(world, 500, 400, 580, 400, 'wood');
  addBeam(world, 500, 520, 580, 400, 'wood');
  addBeam(world, 580, 520, 500, 400, 'wood');
  addBall(world, 540, 384);
}

// A flat steel deck across the pit on a centre post. The deck sits at the
// height its joints rest at, so it carries no settle-in strain, and a
// rolling ball meets no step at either join.
function buildBridge(world) {
  addBeam(world, 780, 634, 895, 634, 'steel');
  addBeam(world, 895, 634, 1010, 634, 'steel');
  addBeam(world, 895, 714, 895, 634, 'steel');
}

// A hill ramp on the left field and a two-wheel car with a motor on its
// rear wheel, waiting at the bottom of the rise. The ramp ends in an upward
// lip so the car launches over the pit instead of dropping into it.
function buildRampCar(world) {
  addBeam(world, 580, 640, 700, 540, 'steel');
  addBeam(world, 700, 540, 810, 500, 'steel');
  addBeam(world, 700, 640, 700, 540, 'steel');
  addBeam(world, 810, 640, 810, 500, 'steel');
  const rear = addWheel(world, 600, 583, { car: true });
  addWheel(world, 660, 533, { car: true });
  if (rear) {
    addAxle(world, 600, 583, 660, 533);
    rear.wheel.motor = 1;
  }
}

// Half a tower, a wheel and a ball waiting nearby.
function buildHalfTower(world) {
  addBeam(world, 500, 640, 500, 540, 'steel');
  addBeam(world, 580, 640, 580, 540, 'steel');
  addBeam(world, 500, 540, 580, 540, 'steel');
  addBeam(world, 500, 540, 500, 450, 'wood');
  addWheel(world, 700, 614);
  addBall(world, 770, 624);
}
