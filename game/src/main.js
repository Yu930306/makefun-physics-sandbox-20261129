// Tumbleworks entry point: starts the live game, or stages one fixed
// screenshot scene (?shot=name&seed=n&frames=n) and stops on it. In shot
// mode the scene is stepped synchronously and drawn twice, with no
// animation loop and no audio, so the same URL always renders the same
// pixels.

import { VIEW_W, VIEW_H } from './config.js';
import { createRandom } from './random.js';
import { createWorld, updateWorld, addBeam, addRope, addWheel, addBall, addAxle, fireBlast, toggleAnchorAt, loadChallenge, eraseAt } from './world.js';
import { drawScene } from './render.js';
import { createInput } from './input.js';
import { createSound, createSilentSound } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const shotName = params.get('shot');
const shotFrames = params.get('frames') === null ? undefined : Number(params.get('frames'));

const world = createWorld(createRandom(seed));
world.sound = shotName ? createSilentSound() : createSound();

const game = {
  screen: 'play',
  world,
  state: {
    score: 0, parts: 0, particles: 0, tool: 'wood', paused: false,
    challenge: 'free', completed: {}, demoBlasts: 3, banner: null,
  },
};
window.__game = game;
// Test hooks: step one fixed frame on demand, and the build tools, so the
// headless tests can stage scenarios and read the physics back.
window.__stepOne = () => {
  updateWorld(world, 1 / 60);
  drawScene(ctx, world);
  refreshState();
};
window.__game.tools = { addBeam, addRope, addWheel, addBall, addAxle, fireBlast, toggleAnchorAt, loadChallenge, eraseAt };

function refreshState() {
  game.state.score = world.score;
  game.state.parts = world.parts.length;
  game.state.particles = world.particles.length;
  game.state.tool = world.tool;
  game.state.paused = world.paused;
  game.state.challenge = world.challenge;
  game.state.completed = { ...world.completed };
  game.state.demoBlasts = world.demoBlasts;
  game.state.banner = world.banner ? world.banner.text : null;
}

if (shotName) {
  stageShot(shotName, world, shotFrames);
  drawScene(ctx, world);
  drawScene(ctx, world);
  refreshState();
  window.__shotReady = true;
} else {
  createInput(canvas, world);
  let last = performance.now();
  let accumulator = 0;
  function loop(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= 1 / 60) {
      updateWorld(world, 1 / 60);
      accumulator -= 1 / 60;
    }
    drawScene(ctx, world);
    refreshState();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
