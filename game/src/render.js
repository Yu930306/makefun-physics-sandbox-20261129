// All drawing: the morning building-site scene, the parts with their
// materials, the drag preview, and the HUD (title, score, challenge chips,
// toolbar, corner buttons, banners). Everything is drawn in code; the game
// loads no image, font or sound file.

import {
  VIEW_W, VIEW_H, GROUND_Y, PIT_LEFT, PIT_RIGHT, PIT_BOTTOM,
  TOOLBAR_Y, TOOLBAR_H, TOOLS, CHALLENGES, COLORS, TOWER_LINE_Y,
} from './config.js';

export function drawScene(ctx, world) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawBackground(ctx, world);
  drawTowerLine(ctx, world);
  drawParts(ctx, world);
  drawEffects(ctx, world);
  drawPreview(ctx, world);
  drawHud(ctx, world);
}

function drawBackground(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun with halo.
  const halo = ctx.createRadialGradient(1120, 90, 10, 1120, 90, 120);
  halo.addColorStop(0, COLORS.sunHalo);
  halo.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(1000, -30, 240, 240);
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds; drift is a function of the frame count, so a staged
  // screenshot always shows the same sky.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const c of world.clouds) {
    const x = ((c.x + world.frame * 0.15) % 1400) - 60;
    const y = c.y;
    ctx.beginPath();
    ctx.ellipse(x, y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 30 * c.s, y + 5 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 32 * c.s, y + 6 * c.s, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two layers of far hills.
  ctx.fillStyle = COLORS.mountainFar;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(120, 470); ctx.lineTo(300, 560); ctx.lineTo(470, 460);
  ctx.lineTo(640, 570); ctx.lineTo(820, 490); ctx.lineTo(1000, 580);
  ctx.lineTo(1180, 500); ctx.lineTo(1280, 560); ctx.lineTo(1280, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.mountainNear;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(180, 540); ctx.lineTo(360, 600); ctx.lineTo(560, 520);
  ctx.lineTo(760, 600); ctx.lineTo(960, 540); ctx.lineTo(1140, 610);
  ctx.lineTo(1280, 560); ctx.lineTo(1280, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  // Ground: grass strip, dirt below, dark pit with stones.
  ctx.fillStyle = COLORS.dirt;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = COLORS.pit;
  ctx.fillRect(PIT_LEFT, GROUND_Y, PIT_RIGHT - PIT_LEFT, PIT_BOTTOM - GROUND_Y);
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, GROUND_Y, PIT_LEFT, 16);
  ctx.fillRect(PIT_RIGHT, GROUND_Y, VIEW_W - PIT_RIGHT, 16);
  ctx.fillStyle = COLORS.grassDark;
  for (let x = 0; x < VIEW_W; x += 18) {
    if (x > PIT_LEFT - 10 && x < PIT_RIGHT + 10) continue;
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x + 5, GROUND_Y - 7);
    ctx.lineTo(x + 10, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLORS.dirtDark;
  for (const s of world.speckles) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#6b563e';
  for (const s of world.stones) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bridge challenge: mark where the balls roll in from.
  if (world.challenge === 'bridge') {
    ctx.save();
    ctx.strokeStyle = 'rgba(34,48,60,0.4)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(60, 624, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawTowerLine(ctx, world) {
  if (world.challenge !== 'tower') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(231,76,60,0.75)';
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, TOWER_LINE_Y);
  ctx.lineTo(VIEW_W, TOWER_LINE_Y);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#e74c3c';
  ctx.fillRect(58, TOWER_LINE_Y - 34, 3, 34);
  ctx.beginPath();
  ctx.moveTo(61, TOWER_LINE_Y - 34);
  ctx.lineTo(82, TOWER_LINE_Y - 27);
  ctx.lineTo(61, TOWER_LINE_Y - 20);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 14px Arial, Helvetica, sans-serif';
  ctx.fillStyle = '#e74c3c';
  ctx.textAlign = 'left';
  ctx.fillText('TOWER LINE', 90, TOWER_LINE_Y - 18);
}

function drawParts(ctx, world) {
  for (const c of world.constraints) {
    if (c.kind === 'wood') drawBeam(ctx, c.a, c.b, 'wood');
    else if (c.kind === 'steel') drawBeam(ctx, c.a, c.b, 'steel');
    else if (c.kind === 'rope') drawRope(ctx, c.a, c.b);
    else if (c.kind === 'axle') drawAxle(ctx, c.a, c.b);
  }
  for (const w of world.wheels) drawWheel(ctx, w);
  for (const b of world.balls) drawBall(ctx, b.particles[0]);
  for (const p of world.particles) {
    if (p.pinned) drawPin(ctx, p);
    else if (p.kind === 'rope-anchor') drawRing(ctx, p);
  }
}

function drawBeam(ctx, a, b, kind) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const wood = kind === 'wood';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = wood ? COLORS.wood : COLORS.steel;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Grain lines on wood, highlight + weld seam on steel.
  ctx.lineWidth = 1.5;
  if (wood) {
    ctx.strokeStyle = COLORS.woodDark;
    for (const off of [-2.5, 0, 2.5]) {
      ctx.beginPath();
      ctx.moveTo(a.x + nx * off, a.y + ny * off);
      ctx.lineTo(b.x + nx * off, b.y + ny * off);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.woodLight;
    for (const p of [a, b]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = COLORS.steelLight;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * -3, a.y + ny * -3);
    ctx.lineTo(b.x + nx * -3, b.y + ny * -3);
    ctx.stroke();
    ctx.fillStyle = COLORS.steelDark;
    for (const t of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.arc(a.x + dx * t, a.y + dy * t, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRope(ctx, a, b) {
  ctx.save();
  ctx.strokeStyle = COLORS.rope;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawAxle(ctx, a, b) {
  ctx.save();
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawWheel(ctx, w) {
  const p = w.particle;
  ctx.save();
  ctx.fillStyle = COLORS.tire;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r - 3, 0, Math.PI * 2);
  ctx.stroke();
  // Spokes rotate with the roll.
  ctx.strokeStyle = COLORS.hub;
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = w.angle + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * (p.r - 5), p.y + Math.sin(a) * (p.r - 5));
    ctx.stroke();
  }
  ctx.fillStyle = w.motor ? COLORS.motorHub : COLORS.hub;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
  ctx.fill();
  if (w.motor) drawBolt(ctx, p.x, p.y, 7, w.motor < 0);
  ctx.restore();
}

function drawBolt(ctx, x, y, s, flipped) {
  ctx.save();
  ctx.translate(x, y);
  if (flipped) ctx.scale(-1, 1);
  ctx.fillStyle = '#22303c';
  ctx.beginPath();
  ctx.moveTo(2, -s);
  ctx.lineTo(-3, 1);
  ctx.lineTo(0, 1);
  ctx.lineTo(-2, s);
  ctx.lineTo(3, -1);
  ctx.lineTo(0, -1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBall(ctx, p) {
  ctx.save();
  ctx.fillStyle = COLORS.ballRed;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = COLORS.ballWhite;
  ctx.fillRect(p.x - p.r, p.y - 5, p.r * 2, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(p.x - 5, p.y - 6, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPin(ctx, p) {
  ctx.save();
  ctx.fillStyle = '#5a6b7a';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eef2';
  ctx.beginPath();
  ctx.arc(p.x - 1.5, p.y - 1.5, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRing(ctx, p) {
  ctx.save();
  ctx.strokeStyle = '#8a6b3f';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawEffects(ctx, world) {
  for (const r of world.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, r.life);
    ctx.strokeStyle = '#ff8c1a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const s of world.smoke) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, s.life * 0.45);
    ctx.fillStyle = '#8a8a8a';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const d of world.debris) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, d.life);
    ctx.fillStyle = d.kind === 'steel' ? COLORS.steel : COLORS.wood;
    ctx.fillRect(d.x - 3, d.y - 2, 6, 4);
    ctx.restore();
  }
}

function drawPreview(ctx, world) {
  const pv = world.preview;
  if (!pv) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = pv.tool === 'steel' ? COLORS.steel : pv.tool === 'rope' ? COLORS.rope : COLORS.wood;
  ctx.lineWidth = pv.tool === 'rope' ? 3 : 10;
  ctx.lineCap = 'round';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(pv.from.x, pv.from.y);
  ctx.lineTo(pv.to.x, pv.to.y);
  ctx.stroke();
  ctx.restore();
  if (pv.snap) {
    ctx.save();
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pv.snap.x, pv.snap.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (pv.length) {
    ctx.save();
    ctx.font = 'bold 14px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#22303c';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(pv.length)} px`, (pv.from.x + pv.to.x) / 2, (pv.from.y + pv.to.y) / 2 - 14);
    ctx.restore();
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

function drawHud(ctx, world) {
  const done = Object.values(world.completed).filter(Boolean).length;
  // Title + score, top left, on two lines so the chips never cover them.
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, Helvetica, sans-serif';
  ctx.fillText('TUMBLEWORKS', 16, 28);
  ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
  ctx.fillText(`SCORE ${world.score} · ${done}/3 CHALLENGES`, 16, 50);
  ctx.restore();
  // Challenge chips, top centre.
  const w = 128;
  const gap = 10;
  const total = CHALLENGES.length * w + (CHALLENGES.length - 1) * gap;
  let cx = (VIEW_W - total) / 2;
  ctx.save();
  ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  for (const c of CHALLENGES) {
    const active = world.challenge === c.id;
    ctx.fillStyle = active ? COLORS.chipActive : COLORS.chip;
    roundRect(ctx, cx, 12, w, 32, 16);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(c.name, cx + w / 2, 33);
    cx += w + gap;
  }
  ctx.restore();
  // Corner buttons: pause, reset, sound.
  const names = ['pause', 'reset', 'sound'];
  ctx.save();
  ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const bx = VIEW_W - 24 - i * 40;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(bx, 26, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    if (names[i] === 'pause') ctx.fillText(world.paused ? '▶' : '❚❚', bx, 31);
    else if (names[i] === 'reset') ctx.fillText('↺', bx, 31);
    else ctx.fillText(world.muted ? '✕' : '♪', bx, 31);
  }
  ctx.restore();
  // Demolition blast count.
  if (world.challenge === 'demolition') {
    ctx.save();
    ctx.font = 'bold 16px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 4;
    ctx.fillText(`BLASTS LEFT: ${world.demoBlasts}`, 16, 74);
    ctx.restore();
  }
  if (world.partLimitHit) {
    ctx.save();
    ctx.font = 'bold 16px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e74c3c';
    ctx.fillText('PART LIMIT — erase something to build more', VIEW_W / 2, 74);
    ctx.restore();
  }
  if (world.paused) {
    ctx.save();
    ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 6;
    ctx.fillText('PAUSED — build freely, Space to resume', VIEW_W / 2, 90);
    ctx.restore();
  }
  // Hint line above the toolbar.
  ctx.save();
  ctx.font = '13px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 3;
  const tool = TOOLS.find((t) => t.id === world.tool);
  ctx.fillText(`${tool ? tool.verb : ''} · 1-9 tools · Space pause · R reset · C clear · M sound`, VIEW_W / 2, TOOLBAR_Y - 8);
  ctx.restore();
  drawToolbar(ctx, world);
  // Win banner.
  if (world.banner) {
    const age = world.time - world.banner.t;
    const alpha = Math.max(0, Math.min(1, (world.banner.dur - age) / 0.6));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 64px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffc93c';
    ctx.fillText(world.banner.text, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.restore();
  }
}

function drawToolbar(ctx, world) {
  ctx.save();
  ctx.fillStyle = COLORS.toolbar;
  ctx.fillRect(0, TOOLBAR_Y, VIEW_W, TOOLBAR_H);
  ctx.fillStyle = COLORS.toolbarEdge;
  ctx.fillRect(0, TOOLBAR_Y, VIEW_W, 2);
  const slotW = VIEW_W / TOOLS.length;
  TOOLS.forEach((tool, i) => {
    const x0 = i * slotW;
    const cx = x0 + slotW / 2;
    const cy = TOOLBAR_Y + TOOLBAR_H / 2 + 4;
    if (world.tool === tool.id) {
      ctx.fillStyle = 'rgba(255,201,60,0.25)';
      ctx.fillRect(x0 + 3, TOOLBAR_Y + 3, slotW - 6, TOOLBAR_H - 6);
      ctx.strokeStyle = '#ffc93c';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 3, TOOLBAR_Y + 3, slotW - 6, TOOLBAR_H - 6);
    }
    drawToolIcon(ctx, tool.id, cx, cy);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 14px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tool.key, x0 + 8, TOOLBAR_Y + 18);
  });
  ctx.restore();
}

function drawToolIcon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (id === 'wood' || id === 'steel') {
    ctx.rotate(-0.5);
    ctx.fillStyle = id === 'wood' ? COLORS.wood : COLORS.steel;
    ctx.fillRect(-26, -5, 52, 10);
    ctx.fillStyle = id === 'wood' ? COLORS.woodDark : COLORS.steelLight;
    ctx.fillRect(-26, -1, 52, 2);
  } else if (id === 'wheel') {
    ctx.fillStyle = COLORS.tire;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.hub;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 0); ctx.lineTo(10, 0);
    ctx.moveTo(0, -10); ctx.lineTo(0, 10);
    ctx.stroke();
    ctx.fillStyle = COLORS.hub;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'rope') {
    ctx.strokeStyle = COLORS.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-24, -10);
    ctx.quadraticCurveTo(-12, 12, 0, -4);
    ctx.quadraticCurveTo(12, -16, 24, 8);
    ctx.stroke();
  } else if (id === 'ball') {
    ctx.fillStyle = COLORS.ballRed;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.ballWhite;
    ctx.fillRect(-14, -4, 28, 8);
  } else if (id === 'motor') {
    drawBolt(ctx, 0, 0, 14, false);
  } else if (id === 'blast') {
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 16 : 7;
      ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (id === 'anchor') {
    ctx.fillStyle = '#8a99a8';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eef2';
    ctx.beginPath();
    ctx.arc(-2, -2, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'eraser') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#f2a0b5';
    ctx.fillRect(-16, -8, 32, 16);
    ctx.fillStyle = '#7d93a8';
    ctx.fillRect(-16, 2, 32, 6);
  }
  ctx.restore();
}
