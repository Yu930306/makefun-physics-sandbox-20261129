// Mouse and keyboard input: converts canvas pixels to logical game
// coordinates, runs the nine tools, and hit-tests the toolbar, the
// challenge chips and the corner buttons, all in logical coordinates.

import { VIEW_W, VIEW_H, TOOLBAR_Y, TOOLBAR_H, TOOLS, CHALLENGES, BEAM_MIN_LEN, BEAM_MAX_LEN, ROPE_MAX_LEN, SNAP_RADIUS } from './config.js';
import { addBeam, addRope, addWheel, addBall, fireBlast, toggleMotorAt, toggleAnchorAt, eraseAt, findJointNear, loadChallenge, resetChallenge, clearAll } from './world.js';

export function createInput(canvas, world) {
  const input = {
    drag: null, // {tool, x1, y1, x, y, snap}
    mouse: { x: 0, y: 0 },
  };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function toolbarSlot(x, y) {
    if (y < TOOLBAR_Y || y > TOOLBAR_Y + TOOLBAR_H) return -1;
    const slotW = VIEW_W / TOOLS.length;
    const i = Math.floor(x / slotW);
    return i >= 0 && i < TOOLS.length ? i : -1;
  }

  function chipAt(x, y) {
    if (y < 12 || y > 44) return null;
    const w = 128;
    const gap = 10;
    const total = CHALLENGES.length * w + (CHALLENGES.length - 1) * gap;
    let cx = (VIEW_W - total) / 2;
    for (const c of CHALLENGES) {
      if (x >= cx && x <= cx + w) return c.id;
      cx += w + gap;
    }
    return null;
  }

  function cornerButtonAt(x, y) {
    // Three small round buttons, top right: pause, reset, sound.
    if (y < 10 || y > 42) return null;
    const names = ['pause', 'reset', 'sound'];
    for (let i = 0; i < 3; i++) {
      const cx = VIEW_W - 24 - i * 40;
      if (Math.hypot(x - cx, y - 26) <= 16) return names[i];
    }
    return null;
  }

  function snappedDragPoint(from, to, shiftKey) {
    let x = to.x;
    let y = to.y;
    if (shiftKey) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const angle = Math.atan2(dy, dx);
      const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(dx, dy);
      x = from.x + Math.cos(snapped) * len;
      y = from.y + Math.sin(snapped) * len;
    }
    const joint = findJointNear(world, x, y, SNAP_RADIUS);
    return { x, y, snap: joint ? { x: joint.x, y: joint.y } : null };
  }

  function useToolAt(tool, x, y) {
    if (tool === 'wheel') addWheel(world, x, y);
    else if (tool === 'ball') addBall(world, x, y);
    else if (tool === 'motor') toggleMotorAt(world, x, y);
    else if (tool === 'blast') fireBlast(world, x, y);
    else if (tool === 'anchor') toggleAnchorAt(world, x, y);
    else if (tool === 'eraser') eraseAt(world, x, y);
  }

  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    input.mouse = p;
    const slot = toolbarSlot(p.x, p.y);
    if (slot >= 0) { world.tool = TOOLS[slot].id; return; }
    const chip = chipAt(p.x, p.y);
    if (chip) { loadChallenge(world, chip); return; }
    const btn = cornerButtonAt(p.x, p.y);
    if (btn === 'pause') { world.paused = !world.paused; return; }
    if (btn === 'reset') { resetWorld(world); return; }
    if (btn === 'sound') { world.muted = !world.muted; if (world.sound) world.sound.setMuted(world.muted); return; }
    const tool = world.tool;
    if (tool === 'wood' || tool === 'steel' || tool === 'rope') {
      input.drag = { tool, x1: p.x, y1: p.y, x: p.x, y: p.y, snap: null };
      world.preview = { tool, from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y }, snap: null };
    } else {
      useToolAt(tool, p.x, p.y);
    }
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    input.mouse = p;
    if (!input.drag) return;
    const d = snappedDragPoint({ x: input.drag.x1, y: input.drag.y1 }, p, event.shiftKey);
    input.drag.x = d.x;
    input.drag.y = d.y;
    input.drag.snap = d.snap;
    world.preview = {
      tool: input.drag.tool,
      from: { x: input.drag.x1, y: input.drag.y1 },
      to: { x: d.x, y: d.y },
      snap: d.snap,
      length: Math.hypot(d.x - input.drag.x1, d.y - input.drag.y1),
    };
  });

  canvas.addEventListener('mouseup', (event) => {
    if (!input.drag) return;
    const d = input.drag;
    const len = Math.hypot(d.x - d.x1, d.y - d.y1);
    if (d.tool === 'rope') {
      if (len >= 28 && len <= ROPE_MAX_LEN) addRope(world, d.x1, d.y1, d.x, d.y);
    } else if (len >= BEAM_MIN_LEN && len <= BEAM_MAX_LEN) {
      addBeam(world, d.x1, d.y1, d.x, d.y, d.tool);
    }
    input.drag = null;
    world.preview = null;
  });

  canvas.addEventListener('mouseleave', () => {
    input.drag = null;
    world.preview = null;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const k = event.key;
    if (k >= '1' && k <= '9') { world.tool = TOOLS[Number(k) - 1].id; return; }
    if (k === ' ') { event.preventDefault(); world.paused = !world.paused; return; }
    if (k === 'r' || k === 'R') { resetWorld(world); return; }
    if (k === 'c' || k === 'C') { clearWorld(world); return; }
    if (k === 'm' || k === 'M') {
      world.muted = !world.muted;
      if (world.sound) world.sound.setMuted(world.muted);
    }
  });

  return input;
}

// R keeps the current challenge's layout and clears the player's parts;
// C clears everything, including the challenge layout.
function resetWorld(world) {
  resetChallenge(world);
}

function clearWorld(world) {
  clearAll(world);
}
