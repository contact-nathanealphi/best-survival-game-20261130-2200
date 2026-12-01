// Everything the player sees: the valley, its sky, Wren, the Duskmaws, the
// campfires, and the HUD — all drawn in code, no images. The view is a
// 1280x720 window into the world through a camera that follows Wren; the
// canvas scales it to the browser window.
import { DAY, FIELD, FIRE, FONT, PALETTE, PLAYER, RECIPES, TORCH_LIGHT, WOLF } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const VIEW_W = 1280;
const VIEW_H = 720;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lightCtx = lightCanvas.getContext('2d');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
  }

  function darkness(phase, clock) {
    if (phase === 'day') return 0;
    if (phase === 'night') return 0.8;
    if (phase === 'dusk') return 0.3 + 0.42 * ((clock - DAY.dayEnd) / (DAY.duskEnd - DAY.dayEnd));
    return 0.8 - 0.8 * ((clock - DAY.nightEnd) / (DAY.length - DAY.nightEnd));
  }

  // A fixed hash scatter: the same index always lands on the same spot, so
  // ground detail never swims and two runs paint the same valley.
  function hashSpot(i, saltA, saltB) {
    return { x: (i * saltA) % FIELD.width, y: (i * saltB) % FIELD.height };
  }

  function onScreen(sx, sy, pad) {
    return sx > -pad && sx < VIEW_W + pad && sy > -pad && sy < VIEW_H + pad;
  }

  function drawGround(state, camX, camY) {
    const ground = state.phase === 'night' || state.phase === 'dusk'
      ? PALETTE.groundNight
      : state.phase === 'dawn' ? PALETTE.groundDawn : PALETTE.groundDay;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Moss patches, denser than before so no frame reads as empty lawn.
    for (let i = 0; i < 560; i += 1) {
      const spot = hashSpot(i, 401.7, 733.1);
      const sx = spot.x - camX;
      const sy = spot.y - camY;
      if (!onScreen(sx, sy, 40)) continue;
      ctx.fillStyle = i % 3 === 0 ? PALETTE.mossLight : PALETTE.mossDark;
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.ellipse(sx, sy, 16 + (i % 5) * 5, 9 + (i % 3) * 4, (i % 7) * 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Grass tufts: three short blades each, a valley floor with grain.
    ctx.strokeStyle = 'rgba(46, 84, 38, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 300; i += 1) {
      const spot = hashSpot(i + 900, 521.3, 389.7);
      const sx = spot.x - camX;
      const sy = spot.y - camY;
      if (!onScreen(sx, sy, 20)) continue;
      ctx.moveTo(sx - 5, sy); ctx.lineTo(sx - 7, sy - 11);
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 1, sy - 14);
      ctx.moveTo(sx + 5, sy); ctx.lineTo(sx + 8, sy - 10);
    }
    ctx.stroke();
    // Pale meadow flowers and fallen-leaf flecks for colour at a glance.
    for (let i = 0; i < 120; i += 1) {
      const spot = hashSpot(i + 1700, 613.9, 457.1);
      const sx = spot.x - camX;
      const sy = spot.y - camY;
      if (!onScreen(sx, sy, 12)) continue;
      ctx.fillStyle = i % 4 === 0 ? '#e8b4c8' : i % 4 === 1 ? '#f2d38a' : i % 4 === 2 ? '#c9a86a' : '#e6e2d0';
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    // The clearing around the start, worn dirt where Wren woke up, ringed
    // with trampled speckles so it reads as a lived-in camp ground.
    const cx = FIELD.width / 2 - camX;
    const cy = FIELD.height / 2 - camY;
    ctx.fillStyle = PALETTE.dirt;
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(cx, cy, 150, 110, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * (120 + (i % 3) * 22), cy + Math.sin(a) * (86 + (i % 4) * 14), 12, 7, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // World edge: a ring of dark pines hems the valley in.
    ctx.strokeStyle = 'rgba(20, 40, 22, 0.9)';
    ctx.lineWidth = 26;
    ctx.strokeRect(8, 8, FIELD.width - 16, FIELD.height - 16);
  }

  function drawShadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(16, 30, 14, 0.35)';
    ctx.beginPath(); ctx.ellipse(x + 5, y + 5, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawPine(x, y, size, height, sway, time) {
    const lean = Math.sin(time * 0.9 + sway) * 2;
    drawShadow(x, y, 26 * size, 8 * size);
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(x - 4 * size, y - 14 * size, 8 * size, 16 * size);
    for (let tier = 0; tier < 3; tier += 1) {
      const w = (52 - tier * 12) * size;
      const ty = y - (14 + tier * 27) * size;
      ctx.fillStyle = tier === 0 ? PALETTE.pineDark : PALETTE.pine;
      ctx.beginPath();
      ctx.moveTo(x + lean - w / 2, ty);
      ctx.lineTo(x + lean, ty - 38 * size);
      ctx.lineTo(x + lean + w / 2, ty);
      ctx.closePath();
      ctx.fill();
      // Sunlit edge on the right flank of each tier.
      ctx.strokeStyle = 'rgba(190, 230, 150, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + lean, ty - 38 * size);
      ctx.lineTo(x + lean + w / 2, ty);
      ctx.stroke();
    }
  }

  // What a felled pine leaves behind: a ringed stump and the log beside it,
  // so a screenshot can show gathering already done, not just promised.
  function drawStump(x, y) {
    drawShadow(x, y, 18, 6);
    ctx.fillStyle = '#a9804f';
    ctx.beginPath(); ctx.ellipse(x + 20, y + 8, 16, 6, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath(); ctx.arc(x + 33, y + 5, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.trunk;
    ctx.beginPath(); ctx.ellipse(x, y, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9b380';
    ctx.beginPath(); ctx.ellipse(x, y - 2, 11, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a9804f';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, y - 2, 6.5, 3.6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - 2, 2.8, 1.6, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // A mined-out rock: grey shards where the boulder stood.
  function drawRubble(x, y) {
    drawShadow(x, y, 20, 6);
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 5; i += 1) {
      const rx = x - 14 + i * 7;
      const ry = y + ((i * 7) % 5) - 2;
      ctx.beginPath();
      ctx.moveTo(rx - 4, ry + 3);
      ctx.lineTo(rx, ry - 5 - (i % 3) * 2);
      ctx.lineTo(rx + 4, ry + 3);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(x - 4, y - 4, 2, 0, Math.PI * 2); ctx.fill();
  }

  function drawRock(x, y, size) {
    drawShadow(x, y, 26 * size, 8 * size);
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath(); ctx.ellipse(x, y + 4, 28 * size, 17 * size, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath(); ctx.ellipse(x - 2, y, 24 * size, 16 * size, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.ellipse(x - 8, y - 6, 9 * size, 4.5 * size, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(60, 64, 70, 0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - 4, y - 10); ctx.lineTo(x + 3, y - 2); ctx.lineTo(x + 1, y + 6); ctx.stroke();
  }

  function drawBush(x, y, size, kind, time, picked) {
    drawShadow(x, y, 22 * size, 7 * size);
    ctx.fillStyle = kind === 'berryBush' ? '#3d7a33' : '#7a8a3d';
    ctx.beginPath(); ctx.arc(x, y - 9, 22 * size, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 13, y - 2, 14 * size, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 13, y - 2, 14 * size, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190, 230, 150, 0.25)';
    ctx.beginPath(); ctx.arc(x - 6, y - 16, 9 * size, 0, Math.PI * 2); ctx.fill();
    if (picked) return; // Bare twigs: picked clean, regrowing.
    if (kind === 'berryBush') {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 8; i += 1) {
        const bx = x + Math.cos(i * 1.05) * 14 * size;
        const by = y - 9 + Math.sin(i * 1.05) * 10 * size;
        ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(bx - 1.4, by - 1.4, 1.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.berry;
      }
    } else {
      ctx.strokeStyle = PALETTE.fiber;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 6; i += 1) {
        const bx = x - 14 + i * 6;
        ctx.beginPath(); ctx.moveTo(bx, y - 16); ctx.quadraticCurveTo(bx + 4, y - 32, bx + 9, y - 38); ctx.stroke();
      }
    }
  }

  function drawFire(f, time) {
    drawShadow(f.x, f.y, 30, 10);
    // Scorched earth under the stones.
    ctx.fillStyle = 'rgba(40, 30, 20, 0.5)';
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 3, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 24, f.y + Math.sin(a) * 12, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = PALETTE.trunk;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(f.x - 17, f.y + 5); ctx.lineTo(f.x + 17, f.y - 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f.x + 17, f.y + 5); ctx.lineTo(f.x - 17, f.y - 3); ctx.stroke();
    if (!f.lit) {
      ctx.fillStyle = 'rgba(120, 120, 130, 0.7)';
      ctx.beginPath(); ctx.ellipse(f.x, f.y - 6, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const flick = Math.sin(time * 9 + f.x) * 4 + Math.sin(time * 23) * 2.5;
    const flameH = 48 + flick;
    const g = ctx.createRadialGradient(f.x, f.y - 12, 2, f.x, f.y - 12, 64);
    g.addColorStop(0, 'rgba(255, 209, 102, 0.6)');
    g.addColorStop(0.5, 'rgba(244, 132, 44, 0.3)');
    g.addColorStop(1, 'rgba(244, 132, 44, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(f.x, f.y - 12, 64, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(f.x - 17, f.y + 3);
    ctx.quadraticCurveTo(f.x - 20, f.y - flameH * 0.6, f.x + flick * 0.4, f.y - flameH);
    ctx.quadraticCurveTo(f.x + 20, f.y - flameH * 0.6, f.x + 17, f.y + 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(f.x - 11, f.y + 3);
    ctx.quadraticCurveTo(f.x - 12, f.y - flameH * 0.45, f.x, f.y - flameH * 0.72);
    ctx.quadraticCurveTo(f.x + 12, f.y - flameH * 0.45, f.x + 11, f.y + 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath(); ctx.ellipse(f.x, f.y - 10, 6.5, 14 + flick * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    // Rising embers and a lazy smoke wisp, placed by the clock alone.
    ctx.fillStyle = 'rgba(255, 180, 80, 0.9)';
    for (let i = 0; i < 5; i += 1) {
      const rise = ((time * 22 + i * 17) % 52);
      const ex = f.x + Math.sin(time * 3 + i * 2.1) * 9;
      ctx.globalAlpha = 1 - rise / 56;
      ctx.beginPath(); ctx.arc(ex, f.y - 16 - rise, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#d8dce8';
    ctx.beginPath(); ctx.ellipse(f.x + 6 + Math.sin(time * 0.8) * 5, f.y - flameH - 18, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(f.x + 12 + Math.sin(time * 0.6 + 1) * 7, f.y - flameH - 34, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawWall(w) {
    drawShadow(w.x, w.y + 26, 34, 9);
    for (let i = -1; i <= 1; i += 1) {
      const lx = w.x + i * 19;
      ctx.fillStyle = i === 0 ? '#86663c' : '#7a5a34';
      ctx.beginPath();
      ctx.moveTo(lx - 9.5, w.y + 34);
      ctx.lineTo(lx - 9.5, w.y - 26);
      ctx.lineTo(lx, w.y - 44);
      ctx.lineTo(lx + 9.5, w.y - 26);
      ctx.lineTo(lx + 9.5, w.y + 34);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60, 42, 20, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(lx - 3, w.y - 20); ctx.lineTo(lx - 3, w.y + 26); ctx.stroke();
      ctx.fillStyle = 'rgba(230, 200, 150, 0.5)';
      ctx.beginPath(); ctx.moveTo(lx, w.y - 44); ctx.lineTo(lx + 9.5, w.y - 26); ctx.lineTo(lx + 3, w.y - 26); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5d4426';
    ctx.fillRect(w.x - 31, w.y - 12, 62, 7);
    ctx.fillRect(w.x - 31, w.y + 14, 62, 7);
    ctx.fillStyle = '#3f2f1a';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath(); ctx.arc(w.x + i * 19, w.y - 8.5, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w.x + i * 19, w.y + 17.5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    if (w.health < 3) {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(w.x - 12, w.y - 26); ctx.lineTo(w.x + 7, w.y + 12); ctx.stroke();
    }
  }

  function drawWolf(w, time) {
    const bob = Math.sin(w.phase) * 2.5;
    const y = w.y + bob;
    drawShadow(w.x, w.y + 14, 34, 8);
    const body = w.flash > 0 ? '#7a68a0' : PALETTE.wolf;
    // A pale rim along the back and head: moonlight on fur, so the beast
    // reads as a shape in the dark and not only as two floating eyes.
    ctx.strokeStyle = PALETTE.wolfRim;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(w.x, y - 2, 33, 17, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = body;
    // Body, head, ears, tail, legs — a bigger beast than before.
    ctx.beginPath(); ctx.ellipse(w.x, y, 33, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(141, 127, 184, 0.35)';
    ctx.beginPath(); ctx.ellipse(w.x - 4, y + 7, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(w.x + 30, y - 9, 15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + 21, y - 20); ctx.lineTo(w.x + 25, y - 35); ctx.lineTo(w.x + 31, y - 20); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + 36, y - 19); ctx.lineTo(w.x + 41, y - 33); ctx.lineTo(w.x + 45, y - 19); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + 47, y - 12); ctx.lineTo(w.x + 59, y - 8); ctx.lineTo(w.x + 47, y - 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x - 30, y + 3); ctx.lineTo(w.x - 46, y - 12); ctx.lineTo(w.x - 39, y + 9); ctx.fill();
    const stride = Math.sin(w.phase) * 4;
    ctx.fillRect(w.x - 22 + stride, y + 12, 7, 17);
    ctx.fillRect(w.x + 13 - stride, y + 12, 7, 17);
    // Fangs under the muzzle.
    ctx.fillStyle = '#e6e2d0';
    ctx.beginPath(); ctx.moveTo(w.x + 50, y - 4); ctx.lineTo(w.x + 53, y + 3); ctx.lineTo(w.x + 55, y - 4); ctx.closePath(); ctx.fill();
    // Glowing eyes with a halo — the first thing you see in the dark.
    const glow = ctx.createRadialGradient(w.x + 37, y - 12, 1, w.x + 37, y - 12, 15);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.5)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(w.x + 37, y - 12, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath(); ctx.arc(w.x + 33, y - 12, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x + 41, y - 12, 3.8, 0, Math.PI * 2); ctx.fill();
    // Health pips on a wide dark plate with a pale edge, big enough to
    // read at contact-sheet size, not only at full resolution.
    ctx.fillStyle = 'rgba(10, 10, 18, 0.82)';
    ctx.fillRect(w.x - 30, y - 54, 62, 15);
    ctx.strokeStyle = 'rgba(245, 234, 210, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w.x - 30, y - 54, 62, 15);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < w.health ? '#ff6b5e' : 'rgba(255,255,255,0.3)';
      ctx.fillRect(w.x - 26 + i * 19, y - 50, 15, 7);
    }
  }

  function drawPlayer(p, time) {
    const bob = p.moving ? Math.sin(p.stepPhase) * 2.5 : Math.sin(time * 2) * 1.2;
    const x = p.x;
    const y = p.y + bob * 0.5;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(x, p.y + 26, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak, hem and belt: Wren stands half again as tall as before so the
    // character reads on a shrunken contact sheet, not only at full size.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(x - 19, y + 24);
    ctx.quadraticCurveTo(x - 22, y - 8, x, y - 18);
    ctx.quadraticCurveTo(x + 22, y - 8, x + 19, y + 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8f3520';
    ctx.beginPath();
    ctx.moveTo(x - 19, y + 24);
    ctx.quadraticCurveTo(x, y + 17, x + 19, y + 24);
    ctx.lineTo(x + 17, y + 15);
    ctx.quadraticCurveTo(x, y + 9, x - 17, y + 15);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4426';
    ctx.fillRect(x - 14, y + 4, 28, 5);
    ctx.fillStyle = '#d9b380';
    ctx.fillRect(x - 3, y + 4, 6, 5);
    // A small pack on the back, the gatherer's kit made visible.
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath(); ctx.ellipse(x - p.face * 13, y + 2, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(x, y - 21, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath(); ctx.arc(x + p.face * 4, y - 19, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(x, y - 25, 12, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#3a2c1e';
    ctx.beginPath(); ctx.arc(x + p.face * 7, y - 19, 1.7, 0, Math.PI * 2); ctx.fill();
    // Hatchet in hand at rest, so the tool of gathering is always on show.
    if (p.swing <= 0 && !p.torch) {
      const hx = x + p.face * 20;
      const hy = y + 10;
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(x + p.face * 12, y + 2); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.moveTo(hx, hy - 8);
      ctx.lineTo(hx + p.face * 10, hy - 4);
      ctx.lineTo(hx + p.face * 10, hy + 4);
      ctx.lineTo(hx, hy + 2);
      ctx.closePath(); ctx.fill();
    }
    // Torch in hand, when lit: a real flame with its own halo.
    if (p.torch) {
      const tx = x + p.face * 24;
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x + p.face * 13, y + 4); ctx.lineTo(tx, y - 16); ctx.stroke();
      const fl = 11 + Math.sin(time * 11) * 2.5;
      const halo = ctx.createRadialGradient(tx, y - 22, 1, tx, y - 22, 30);
      halo.addColorStop(0, 'rgba(255, 209, 102, 0.55)');
      halo.addColorStop(1, 'rgba(255, 180, 80, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(tx, y - 22, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath(); ctx.arc(tx, y - 22, fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath(); ctx.arc(tx, y - 22, fl * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    // Hatchet swing arc with the axe head at its tip.
    if (p.swing > 0) {
      const progress = 1 - p.swing / PLAYER.swingTime;
      const ang = p.swingAngle - 0.9 + progress * 1.8;
      ctx.strokeStyle = 'rgba(245, 234, 210, 0.95)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(x, y, 58, ang - 0.45, ang + 0.45); ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 234, 210, 0.4)';
      ctx.lineWidth = 14;
      ctx.beginPath(); ctx.arc(x, y, 58, ang - 0.45, ang + 0.2); ctx.stroke();
      const hx = x + Math.cos(ang) * 58;
      const hy = y + Math.sin(ang) * 58;
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath(); ctx.arc(hx, hy, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6a6e75';
      ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${p.hurtFlash * 0.8})`;
      ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawParticles(state, camX, camY) {
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - camX - pt.size / 2, pt.y - camY - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.font = `bold 21px ${FONT}`;
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 4;
      const sx = f.x - camX;
      const sy = f.y - camY;
      ctx.strokeText(f.text, sx, sy);
      ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  function drawRain(state, camX, camY) {
    if (state.weather !== 'rain') return;
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const d of state.rainDrops) {
      const sx = d.x - camX;
      const sy = d.y - camY;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 4, sy + 16);
    }
    ctx.stroke();
  }

  function drawNight(state, camX, camY) {
    const dark = darkness(state.phase, state.clock);
    if (dark <= 0.01) return;
    lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.fillStyle = `rgba(6, 9, 28, ${dark})`;
    lightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const cut = (x, y, r) => {
      const g = lightCtx.createRadialGradient(x, y, r * 0.12, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.88)');
      g.addColorStop(0.82, 'rgba(0,0,0,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath(); lightCtx.arc(x, y, r, 0, Math.PI * 2); lightCtx.fill();
    };
    cut(p.x - camX, p.y - camY, p.torch ? TORCH_LIGHT : 95);
    for (const f of state.fires) {
      if (f.lit) cut(f.x - camX, f.y - camY, state.weather === 'rain' ? FIRE.lightRadius * 0.85 : FIRE.lightRadius);
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Warmth inside the light: amber pools around every flame, so firelight
    // reads as firelight and not as a pale disc of revealed grass.
    ctx.globalCompositeOperation = 'lighter';
    const warm = (x, y, r, strength) => {
      const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
      g.addColorStop(0, `rgba(255, 176, 84, ${strength})`);
      g.addColorStop(0.55, `rgba(244, 132, 44, ${strength * 0.45})`);
      g.addColorStop(1, 'rgba(244, 132, 44, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    for (const f of state.fires) {
      if (f.lit) warm(f.x - camX, f.y - camY - 8, FIRE.lightRadius, 0.22);
    }
    if (p.torch) warm(p.x - camX + p.face * 24, p.y - camY - 20, TORCH_LIGHT, 0.17);
    ctx.globalCompositeOperation = 'source-over';
    // Stars prick through the dark while it lasts.
    if (state.phase === 'night' || state.phase === 'dusk') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 60; i += 1) {
        const hx = (i * 173.3 + 40) % VIEW_W;
        const hy = (i * 97.7 + 20) % 260;
        const tw = 0.5 + 0.5 * Math.sin(state.time * 2 + i);
        ctx.globalAlpha = 0.25 + 0.5 * tw;
        ctx.fillRect(hx, hy, 2.2, 2.2);
      }
      ctx.globalAlpha = 1;
    }
    // Dawn fog softens the first light.
    if (state.phase === 'dawn') {
      ctx.fillStyle = `rgba(220, 200, 180, ${0.14 * (1 - (state.clock - DAY.nightEnd) / (DAY.length - DAY.nightEnd))})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  // The colour of the hour: dusk pours orange over the valley, dawn lays
  // rose-gold light and low fog, and plain day keeps a warm vignette. This
  // is what makes the four phases tell apart at a glance.
  function drawPhaseTint(state) {
    if (state.phase === 'dusk') {
      const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      g.addColorStop(0, 'rgba(232, 135, 90, 0.34)');
      g.addColorStop(0.55, 'rgba(190, 90, 80, 0.16)');
      g.addColorStop(1, 'rgba(90, 50, 80, 0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (state.phase === 'dawn') {
      const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      g.addColorStop(0, 'rgba(242, 184, 128, 0.36)');
      g.addColorStop(0.5, 'rgba(226, 160, 150, 0.18)');
      g.addColorStop(1, 'rgba(160, 140, 170, 0.1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      // Low fog banks drifting through the first light: wide, thin and
      // feathered to nothing at the edge, so no oval rim ever shows.
      for (let i = 0; i < 3; i += 1) {
        const fx = ((i * 430 + state.time * 9) % (VIEW_W + 420)) - 210;
        const fy = 170 + i * 150 + Math.sin(state.time * 0.4 + i * 1.7) * 14;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.scale(1, 0.17);
        const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 300);
        g.addColorStop(0, 'rgba(245, 232, 215, 0.16)');
        g.addColorStop(0.6, 'rgba(245, 232, 215, 0.07)');
        g.addColorStop(1, 'rgba(245, 232, 215, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, 300, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (state.phase === 'day') {
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
      g.addColorStop(0, 'rgba(255, 240, 190, 0)');
      g.addColorStop(1, 'rgba(80, 60, 20, 0.16)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function bar(x, y, w, h, frac, fill, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#3a2c1e';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
    // Label and value carry a dark outline so they stay readable where the
    // fill's edge crosses them at middling health or hunger.
    ctx.font = `bold 15px ${FONT}`;
    ctx.strokeStyle = 'rgba(30, 20, 10, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.strokeText(label, x + 6, y + h - 5);
    ctx.fillText(label, x + 6, y + h - 5);
    ctx.textAlign = 'right';
    ctx.strokeText(value, x + w - 6, y + h - 5);
    ctx.fillText(value, x + w - 6, y + h - 5);
    ctx.textAlign = 'left';
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  function drawHud(state, screen) {
    const p = state.player;
    // Top-left: health and hunger, big and labelled.
    panel(16, 14, 300, 92);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('WREN · HEARTH-KEEPER', 28, 38);
    bar(28, 48, 276, 18, p.health / PLAYER.maxHealth, PALETTE.barHealth, '♥ HEALTH', `${Math.ceil(p.health)}`);
    bar(28, 74, 276, 18, p.hunger / 100, PALETTE.barHunger, '◐ HUNGER', `${Math.ceil(p.hunger)}`);
    // Top-centre: day and the sun/moon dial. Dawn already belongs to the
    // next day — the night is survived and the new day has begun — so the
    // label counts it as such instead of lagging one behind.
    const displayDay = state.phase === 'dawn' ? state.day + 1 : state.day;
    panel(VIEW_W / 2 - 130, 14, 260, 66);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 21px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${displayDay} OF 6`, VIEW_W / 2, 38);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const phaseName = state.phase === 'day' ? '☀ Day — gather & build' : state.phase === 'dusk' ? '◐ Dusk — light the fire' : state.phase === 'night' ? '☾ Night — Duskmaws hunt' : '☀ Dawn — you survived the night';
    ctx.fillText(phaseName, VIEW_W / 2, 60);
    ctx.textAlign = 'left';
    // Day track inside the panel: a sun or moon dot travelling a thin rail,
    // with the dusk and night stretches shaded, so the hour reads at once.
    const trackX = VIEW_W / 2 - 104;
    const trackW = 208;
    const trackY = 66;
    ctx.fillStyle = 'rgba(245,234,210,0.18)';
    ctx.fillRect(trackX, trackY, trackW, 4);
    ctx.fillStyle = 'rgba(232, 135, 90, 0.55)';
    ctx.fillRect(trackX + trackW * (DAY.dayEnd / DAY.length), trackY, trackW * ((DAY.duskEnd - DAY.dayEnd) / DAY.length), 4);
    ctx.fillStyle = 'rgba(90, 110, 190, 0.6)';
    ctx.fillRect(trackX + trackW * (DAY.duskEnd / DAY.length), trackY, trackW * ((DAY.nightEnd - DAY.duskEnd) / DAY.length), 4);
    const dotX = trackX + trackW * (state.clock / DAY.length);
    ctx.fillStyle = state.phase === 'night' ? '#f4f1de' : '#ffd94d';
    ctx.beginPath(); ctx.arc(dotX, trackY + 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(58, 44, 30, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(dotX, trackY + 2, 6, 0, Math.PI * 2); ctx.stroke();
    // Top-right: score.
    panel(VIEW_W - 266, 14, 250, 104);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('SCORE', VIEW_W - 254, 38);
    ctx.font = `bold 26px ${FONT}`;
    const score = (displayDay - 1) * 100 + state.wolvesFended * WOLF.fendedPoints + state.gathered * 5;
    ctx.fillText(String(score), VIEW_W - 254, 68);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`wolves fended ${state.wolvesFended}`, VIEW_W - 254, 90);
    ctx.fillText(`gathered ${state.gathered}`, VIEW_W - 254, 110);
    // Bottom: inventory bar with counts and a drawn icon per resource, in
    // the same hand as the world: a log, a stone, berries, fiber, a meal.
    const drawSlotIcon = (key, ix, iy) => {
      if (key === 'wood') {
        ctx.fillStyle = '#a9804f';
        ctx.beginPath(); ctx.ellipse(ix + 8, iy + 7, 10, 5.5, -0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d9b380';
        ctx.beginPath(); ctx.arc(ix + 15, iy + 4, 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#a9804f';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(ix + 15, iy + 4, 2, 0, Math.PI * 2); ctx.stroke();
      } else if (key === 'stone') {
        ctx.fillStyle = '#9aa0a8';
        ctx.beginPath();
        ctx.moveTo(ix + 1, iy + 11); ctx.lineTo(ix + 6, iy + 2); ctx.lineTo(ix + 15, iy + 3); ctx.lineTo(ix + 18, iy + 11);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.arc(ix + 7, iy + 5, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (key === 'berry') {
        ctx.fillStyle = '#3d7a33';
        ctx.beginPath(); ctx.arc(ix + 9, iy + 8, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c94f6d';
        for (const [ox, oy] of [[5, 5], [11, 4], [8, 10], [13, 9]]) {
          ctx.beginPath(); ctx.arc(ix + ox, iy + oy, 2.8, 0, Math.PI * 2); ctx.fill();
        }
      } else if (key === 'fiber') {
        ctx.strokeStyle = '#c9b458';
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 4; k += 1) {
          ctx.beginPath();
          ctx.moveTo(ix + 3 + k * 4.5, iy + 13);
          ctx.quadraticCurveTo(ix + 6 + k * 4.5, iy + 4, ix + 10 + k * 4.5, iy + 1);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#e8a34c';
        ctx.beginPath(); ctx.arc(ix + 9, iy + 6, 8, 0, Math.PI); ctx.fill();
        ctx.fillStyle = '#c9742c';
        ctx.fillRect(ix + 1, iy + 5, 16, 2.5);
        ctx.strokeStyle = 'rgba(245,234,210,0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ix + 6, iy + 3); ctx.quadraticCurveTo(ix + 5, iy - 1, ix + 7, iy - 3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ix + 12, iy + 3); ctx.quadraticCurveTo(ix + 11, iy - 1, ix + 13, iy - 3); ctx.stroke();
      }
    };
    const slots = [
      { key: 'wood', label: 'WOOD', color: '#d9b380' },
      { key: 'stone', label: 'STONE', color: '#c3c9d1' },
      { key: 'berry', label: 'BERRY', color: '#e58aa5' },
      { key: 'fiber', label: 'FIBER', color: '#dcc96e' },
      { key: 'meal', label: 'MEAL', color: '#f0b269' },
    ];
    const bw = 108;
    const bx = VIEW_W / 2 - (slots.length * (bw + 8)) / 2;
    panel(bx - 12, VIEW_H - 78, slots.length * (bw + 8) + 16, 64);
    slots.forEach((s, i) => {
      const x = bx + i * (bw + 8);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x, VIEW_H - 70, bw, 48);
      drawSlotIcon(s.key, x + 6, VIEW_H - 64);
      ctx.fillStyle = s.color;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(s.label, x + 30, VIEW_H - 50);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText(String(state.inv[s.key]), x + 8, VIEW_H - 27);
    });
    // Craft hints, bottom-right.
    panel(VIEW_W - 330, VIEW_H - 158, 314, 68);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('CRAFT', VIEW_W - 318, VIEW_H - 136);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('1 Campfire 5 wood 3 stone', VIEW_W - 318, VIEW_H - 116);
    ctx.fillText('2 Torch 2 wood 1 fiber · 3 Palisade 6 wood', VIEW_W - 318, VIEW_H - 98);
    // Context hint, bottom-left.
    const fire = state.fires.find((f) => f.lit && Math.hypot(f.x - p.x, f.y - p.y) < 120);
    panel(16, VIEW_H - 158, 314, 68);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('SURVIVE', 28, VIEW_H - 136);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Click / Space: swing hatchet', 28, VIEW_H - 116);
    if (fire) ctx.fillText('F cook meal (2 berries) · E feed fire (1 wood)', 28, VIEW_H - 98);
    else ctx.fillText('Q eat · M mute · P pause', 28, VIEW_H - 98);
    // Objective message bar.
    if (state.messageTimer > 0 && state.message) {
      ctx.font = `bold 18px ${FONT}`;
      const w = ctx.measureText(state.message).width + 32;
      panel(VIEW_W / 2 - w / 2, 78, w, 36);
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW_W / 2, 102);
      ctx.textAlign = 'left';
    }
    // Crafting panel (C key): every recipe with its icon, its cost, what it
    // does, and whether the pack can pay for it right now. The panel sits
    // right of centre so Wren and the fire stay in the frame beside it, and
    // every line is kept inside its border.
    if (state.showCraft) {
      // A compact panel hugging the right edge — about a third of the
      // frame — so Wren, the fire and the palisade stay fully visible
      // beside the list that describes them.
      const pw = 448;
      const px = VIEW_W - pw - 16;
      const py = 132;
      const ph = 356;
      panel(px, py, pw, ph);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 19px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('CRAFTING — WHAT WREN CAN BUILD', px + pw / 2, py + 32);
      ctx.textAlign = 'left';
      const afford = (cost) => Object.entries(cost).every(([k, v]) => state.inv[k] >= v);
      const missing = (cost) => Object.entries(cost)
        .filter(([k, v]) => state.inv[k] < v)
        .map(([k, v]) => `${v - state.inv[k]} ${k}`)
        .join(' + ');
      const drawRecipeIcon = (kind, ix, iy) => {
        if (kind === 'campfire') {
          ctx.fillStyle = PALETTE.fireEdge;
          ctx.beginPath(); ctx.moveTo(ix - 8, iy + 9); ctx.quadraticCurveTo(ix - 9, iy - 4, ix, iy - 14); ctx.quadraticCurveTo(ix + 9, iy - 4, ix + 8, iy + 9); ctx.closePath(); ctx.fill();
          ctx.fillStyle = PALETTE.fireCore;
          ctx.beginPath(); ctx.ellipse(ix, iy + 2, 3.5, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = PALETTE.trunk;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(ix - 10, iy + 11); ctx.lineTo(ix + 10, iy + 8); ctx.stroke();
        } else if (kind === 'torch') {
          ctx.strokeStyle = '#6b4a2f';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(ix - 3, iy + 12); ctx.lineTo(ix + 3, iy - 6); ctx.stroke();
          ctx.fillStyle = PALETTE.fireMid;
          ctx.beginPath(); ctx.arc(ix + 4, iy - 10, 6.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = PALETTE.fireCore;
          ctx.beginPath(); ctx.arc(ix + 4, iy - 10, 3.2, 0, Math.PI * 2); ctx.fill();
        } else if (kind === 'palisade') {
          ctx.fillStyle = '#7a5a34';
          for (let k = -1; k <= 1; k += 1) {
            ctx.beginPath();
            ctx.moveTo(ix + k * 9 - 4, iy + 12);
            ctx.lineTo(ix + k * 9 - 4, iy - 6);
            ctx.lineTo(ix + k * 9, iy - 14);
            ctx.lineTo(ix + k * 9 + 4, iy - 6);
            ctx.lineTo(ix + k * 9 + 4, iy + 12);
            ctx.closePath(); ctx.fill();
          }
          ctx.fillStyle = '#5d4426';
          ctx.fillRect(ix - 14, iy - 1, 28, 3.5);
        } else if (kind === 'meal') {
          ctx.fillStyle = '#e8a34c';
          ctx.beginPath(); ctx.arc(ix, iy + 1, 10, 0, Math.PI); ctx.fill();
          ctx.fillStyle = '#c9742c';
          ctx.fillRect(ix - 10, iy, 20, 3);
          ctx.strokeStyle = 'rgba(245,234,210,0.85)';
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(ix - 4, iy - 3); ctx.quadraticCurveTo(ix - 5, iy - 8, ix - 3, iy - 11); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(ix + 4, iy - 3); ctx.quadraticCurveTo(ix + 3, iy - 8, ix + 5, iy - 11); ctx.stroke();
        } else {
          ctx.fillStyle = '#a9804f';
          ctx.beginPath(); ctx.ellipse(ix, iy + 3, 12, 6, -0.25, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#d9b380';
          ctx.beginPath(); ctx.arc(ix + 9, iy, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = PALETTE.fireMid;
          ctx.beginPath(); ctx.arc(ix - 6, iy - 5, 3.5, 0, Math.PI * 2); ctx.fill();
        }
      };
      const rows = [
        { kind: 'campfire', name: '1 · Campfire', cost: { wood: 5, stone: 3 }, costText: '5 wood + 3 stone · burns 150s', desc: 'Warm light. Duskmaws stay out.' },
        { kind: 'torch', name: '2 · Torch', cost: { wood: 2, fiber: 1 }, costText: '2 wood + 1 fiber', desc: 'Carry light. Gather after dark.' },
        { kind: 'palisade', name: '3 · Palisade', cost: { wood: 6 }, costText: '6 wood', desc: 'Spiked wall. Blocks a Duskmaw charge.' },
        { kind: 'meal', name: 'F · Cooked meal', cost: { berry: 2 }, costText: '2 berries, by a fire', desc: '+55 hunger. A raw berry gives only +14.' },
        { kind: 'feed', name: 'E · Feed the fire', cost: { wood: 1 }, costText: '1 wood', desc: '+40 seconds of campfire burn.' },
      ];
      rows.forEach((r, i) => {
        const y = py + 74 + i * 54;
        drawRecipeIcon(r.kind, px + 28, y - 4);
        ctx.fillStyle = PALETTE.text;
        ctx.font = `bold 16px ${FONT}`;
        ctx.fillText(r.name, px + 54, y);
        // Readiness sits on the name line, right-aligned, so the cost and
        // description each get a full-width line of their own below.
        ctx.textAlign = 'right';
        if (afford(r.cost)) {
          ctx.fillStyle = PALETTE.good;
          ctx.font = `bold 14px ${FONT}`;
          ctx.fillText('✓ ready', px + pw - 16, y);
        } else {
          ctx.fillStyle = PALETTE.danger;
          ctx.font = `bold 14px ${FONT}`;
          ctx.fillText(`need ${missing(r.cost)} more`, px + pw - 16, y);
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `13px ${FONT}`;
        ctx.fillText(r.costText, px + 54, y + 18);
        ctx.fillStyle = PALETTE.text;
        ctx.font = `14px ${FONT}`;
        ctx.fillText(r.desc, px + 54, y + 36);
      });
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Press C to close · click a tree, rock or bush to gather', px + pw / 2, py + ph - 14);
      ctx.textAlign = 'left';
    }
    // Danger arrows: a Duskmaw beyond the frame still announces its side, so
    // the camera never hides a threat the player could not answer.
    if (state.phase === 'night' || state.phase === 'dusk') {
      const p2 = state.player;
      const camX2 = Math.min(Math.max(p2.x - VIEW_W / 2, 0), FIELD.width - VIEW_W);
      const camY2 = Math.min(Math.max(p2.y - VIEW_H / 2, 0), FIELD.height - VIEW_H);
      for (const w of state.wolves) {
        const sx = w.x - camX2;
        const sy = w.y - camY2;
        if (sx > 30 && sx < VIEW_W - 30 && sy > 30 && sy < VIEW_H - 30) continue;
        const ex = Math.min(Math.max(sx, 26), VIEW_W - 26);
        const ey = Math.min(Math.max(sy, 26), VIEW_H - 26);
        const ang = Math.atan2(sy - ey, sx - ex);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255, 107, 94, 0.9)';
        ctx.beginPath();
        ctx.moveTo(12, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = PALETTE.wolfEye;
        ctx.beginPath(); ctx.arc(ex, ey - 14, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + 6, ey - 14, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Rain banner, tucked under the score panel where nothing clips it.
    if (state.weather === 'rain') {
      ctx.font = `bold 15px ${FONT}`;
      const rainText = 'Rain — fires burn faster';
      const rw = ctx.measureText(rainText).width + 24;
      panel(VIEW_W - 16 - rw, 126, rw, 30);
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(rainText, VIEW_W - 16 - rw / 2, 147);
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8, 12, 26, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('EMBERHOLT', VIEW_W / 2, 190);
    ctx.font = `italic 24px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Last light of the Mossvale', VIEW_W / 2, 228);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Wren the hearth-keeper is stranded in a valley that forgets the sun.', VIEW_W / 2, 290);
    ctx.fillText('Gather wood, stone, berries and fiber by day. Build a fire before dark.', VIEW_W / 2, 318);
    ctx.fillText('When the Duskmaws come, stay in the light — and survive to the dawn of Day 6.', VIEW_W / 2, 346);
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillStyle = '#ffd166';
    ctx.fillText('WASD / arrows — move      Click / Space — swing hatchet', VIEW_W / 2, 408);
    ctx.fillText('1 campfire · 2 torch · 3 palisade · Q eat · F cook · E feed fire · C craft list', VIEW_W / 2, 434);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press Space or click to begin', VIEW_W / 2, 500);
    if (best > 0) {
      ctx.font = `17px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best score: ${best}`, VIEW_W / 2, 540);
    }
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 12, 26, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Escape to keep surviving', VIEW_W / 2, VIEW_H / 2 + 30);
    ctx.textAlign = 'left';
  }

  function drawOver(state) {
    ctx.fillStyle = 'rgba(20, 6, 8, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('THE VALLEY KEEPS YOU', VIEW_W / 2, 260);
    ctx.font = `22px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Wren lasted ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} · fended off ${state.wolvesFended} Duskmaw${state.wolvesFended === 1 ? '' : 's'} · gathered ${state.gathered} times`, VIEW_W / 2, 310);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(`Score ${state.score}   ·   Best ${Math.max(state.best, state.score)}`, VIEW_W / 2, 360);
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press R to try again', VIEW_W / 2, 420);
    ctx.textAlign = 'left';
  }

  function drawWin(state) {
    ctx.fillStyle = 'rgba(10, 22, 12, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('DAWN OF DAY 6', VIEW_W / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Six dawns. Six nights. The Mossvale lets Wren go —', VIEW_W / 2, 300);
    ctx.fillText('hearth lit, belly full, every Duskmaw driven back into the dark.', VIEW_W / 2, 330);
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(`Score ${state.score}   ·   Best ${Math.max(state.best, state.score)}`, VIEW_W / 2, 385);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press R to survive it all again', VIEW_W / 2, 435);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best) {
    resize();
    const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
    const ox = (canvas.width - VIEW_W * scale) / 2;
    const oy = (canvas.height - VIEW_H * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b1026';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    const p = state.player;
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
    const camX = clamp(p.x - VIEW_W / 2 + shakeX, 0, FIELD.width - VIEW_W);
    const camY = clamp(p.y - VIEW_H / 2 + shakeY, 0, FIELD.height - VIEW_H);

    // Day and night read through the ground's own colours, the dark overlay
    // after sunset, and the sun/moon dial in the HUD — this is a top-down
    // view, so there is no sky to paint behind the valley.

    // World layer, translated by the camera.
    ctx.save();
    ctx.translate(-camX, -camY);
    drawGround(state, camX, camY);
    const drawables = [];
    for (const r of state.resources) {
      // Gathered things leave their mark: stumps, rubble, picked bushes.
      if (r.hitsLeft <= 0) {
        if (r.kind === 'pine') drawables.push({ y: r.y, fn: () => drawStump(r.x, r.y) });
        else if (r.kind === 'rock') drawables.push({ y: r.y, fn: () => drawRubble(r.x, r.y) });
        else drawables.push({ y: r.y, fn: () => drawBush(r.x, r.y, r.size, r.kind, state.time, true) });
        continue;
      }
      drawables.push({ y: r.y, fn: () => {
        if (r.kind === 'pine') drawPine(r.x, r.y, r.size, r.height, r.sway, state.time);
        else if (r.kind === 'rock') drawRock(r.x, r.y, r.size);
        else drawBush(r.x, r.y, r.size, r.kind, state.time, false);
        if (r.hitsLeft < 3 && r.kind !== 'berryBush' && r.kind !== 'fiberShrub') {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.font = `bold 13px ${FONT}`;
          ctx.textAlign = 'center';
          ctx.fillText(`${r.hitsLeft}/3`, r.x, r.y - r.height * 0.7 - 8);
          ctx.textAlign = 'left';
        }
      } });
    }
    for (const w of state.walls) drawables.push({ y: w.y, fn: () => drawWall(w) });
    for (const f of state.fires) drawables.push({ y: f.y, fn: () => drawFire(f, state.time) });
    for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, state.time) });
    drawables.push({ y: p.y, fn: () => drawPlayer(p, state.time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    ctx.restore();
    // Particles, floating rewards and rain position themselves from the
    // camera, so they paint after the world transform is undone; inside it
    // they would be shifted by the camera twice and vanish.
    drawParticles(state, camX, camY);
    drawRain(state, camX, camY);

    drawNight(state, camX, camY);
    drawPhaseTint(state);

    // A Duskmaw's moonlit silhouette shines through the dark, so the whole
    // beast — body, ears, tail, health pips, glowing eyes — reads even
    // when it stands far outside the firelight. The shape is repainted
    // over the night overlay in pale violet, dimmer than firelight but
    // never invisible.
    if (darkness(state.phase, state.clock) > 0.3) {
      for (const w of state.wolves) {
        const sx = w.x - camX;
        const sy = w.y - camY + Math.sin(w.phase) * 2.5;
        if (sx < -70 || sx > VIEW_W + 70 || sy < -80 || sy > VIEW_H + 40) continue;
        // Faint moonlit ground pool so the beast stands on something.
        const pool = ctx.createRadialGradient(sx, sy + 12, 4, sx, sy + 12, 58);
        pool.addColorStop(0, 'rgba(141, 127, 184, 0.20)');
        pool.addColorStop(1, 'rgba(141, 127, 184, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath(); ctx.ellipse(sx, sy + 12, 58, 20, 0, 0, Math.PI * 2); ctx.fill();
        // Body silhouette with a bright rim along the back.
        ctx.fillStyle = 'rgba(58, 50, 92, 0.88)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 33, 17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 30, sy - 9, 15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx + 21, sy - 20); ctx.lineTo(sx + 25, sy - 35); ctx.lineTo(sx + 31, sy - 20); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx + 36, sy - 19); ctx.lineTo(sx + 41, sy - 33); ctx.lineTo(sx + 45, sy - 19); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx + 47, sy - 12); ctx.lineTo(sx + 59, sy - 8); ctx.lineTo(sx + 47, sy - 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx - 30, sy + 3); ctx.lineTo(sx - 46, sy - 12); ctx.lineTo(sx - 39, sy + 9); ctx.fill();
        const stride = Math.sin(w.phase) * 4;
        ctx.fillRect(sx - 22 + stride, sy + 12, 7, 17);
        ctx.fillRect(sx + 13 - stride, sy + 12, 7, 17);
        ctx.strokeStyle = 'rgba(190, 175, 235, 0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(sx, sy - 2, 33, 17, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
        ctx.beginPath(); ctx.arc(sx + 30, sy - 9, 15, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        // Fangs and glowing eyes with a wider halo.
        ctx.fillStyle = '#e6e2d0';
        ctx.beginPath(); ctx.moveTo(sx + 50, sy - 4); ctx.lineTo(sx + 53, sy + 3); ctx.lineTo(sx + 55, sy - 4); ctx.closePath(); ctx.fill();
        const halo = ctx.createRadialGradient(sx + 37, sy - 12, 1, sx + 37, sy - 12, 24);
        halo.addColorStop(0, 'rgba(255, 209, 102, 0.55)');
        halo.addColorStop(1, 'rgba(255, 209, 102, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(sx + 37, sy - 12, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.wolfEye;
        ctx.beginPath(); ctx.arc(sx + 33, sy - 12, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 41, sy - 12, 4.2, 0, Math.PI * 2); ctx.fill();
        // Health pips repainted on top, same wide plate as in daylight.
        ctx.fillStyle = 'rgba(10, 10, 18, 0.85)';
        ctx.fillRect(sx - 30, sy - 54, 62, 15);
        ctx.strokeStyle = 'rgba(245, 234, 210, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx - 30, sy - 54, 62, 15);
        for (let i = 0; i < 3; i += 1) {
          ctx.fillStyle = i < w.health ? '#ff6b5e' : 'rgba(255,255,255,0.3)';
          ctx.fillRect(sx - 26 + i * 19, sy - 50, 15, 7);
        }
      }
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state);
    else if (screen === SCREEN_WIN) drawWin(state);

    // Low-health heartbeat: the screen edges close in.
    if ((screen === SCREEN_PLAY) && p.health < 30 && p.health > 0) {
      const pulse = 0.12 + 0.08 * Math.sin(state.time * 5);
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
      g.addColorStop(0, 'rgba(200,30,20,0)');
      g.addColorStop(1, `rgba(200,30,20,${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  return { draw, resize };
}
