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
    if (phase === 'night') return 0.82;
    if (phase === 'dusk') return 0.35 + 0.45 * ((clock - DAY.dayEnd) / (DAY.duskEnd - DAY.dayEnd));
    return 0.82 - 0.82 * ((clock - DAY.nightEnd) / (DAY.length - DAY.nightEnd));
  }

  function drawGround(state, camX, camY) {
    const night = state.phase === 'night' || state.phase === 'dusk';
    ctx.fillStyle = night ? PALETTE.groundNight : PALETTE.groundDay;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Moss patches and dirt speckles, placed by a fixed hash so they never move.
    for (let i = 0; i < 260; i += 1) {
      const hx = (i * 401.7) % FIELD.width;
      const hy = (i * 733.1) % FIELD.height;
      const sx = hx - camX;
      const sy = hy - camY;
      if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
      ctx.fillStyle = i % 3 === 0 ? PALETTE.mossLight : PALETTE.mossDark;
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.ellipse(sx, sy, 14 + (i % 5) * 4, 8 + (i % 3) * 3, (i % 7) * 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The clearing around the start, worn dirt where Wren woke up.
    const cx = FIELD.width / 2 - camX;
    const cy = FIELD.height / 2 - camY;
    ctx.fillStyle = PALETTE.dirt;
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(cx, cy, 150, 110, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // World edge: a ring of dark pines hems the valley in.
    ctx.strokeStyle = 'rgba(20, 40, 22, 0.9)';
    ctx.lineWidth = 26;
    ctx.strokeRect(8, 8, FIELD.width - 16, FIELD.height - 16);
  }

  function drawPine(x, y, size, height, sway, time) {
    const lean = Math.sin(time * 0.9 + sway) * 2;
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(x - 4 * size, y - 14 * size, 8 * size, 16 * size);
    for (let tier = 0; tier < 3; tier += 1) {
      const w = (46 - tier * 11) * size;
      const ty = y - (14 + tier * 26) * size;
      ctx.fillStyle = tier === 0 ? PALETTE.pineDark : PALETTE.pine;
      ctx.beginPath();
      ctx.moveTo(x + lean - w / 2, ty);
      ctx.lineTo(x + lean, ty - 34 * size);
      ctx.lineTo(x + lean + w / 2, ty);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawRock(x, y, size) {
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath(); ctx.ellipse(x, y + 4, 26 * size, 16 * size, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath(); ctx.ellipse(x - 2, y, 22 * size, 15 * size, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.ellipse(x - 7, y - 5, 8 * size, 4 * size, -0.3, 0, Math.PI * 2); ctx.fill();
  }

  function drawBush(x, y, size, kind, time) {
    ctx.fillStyle = kind === 'berryBush' ? '#3d7a33' : '#7a8a3d';
    ctx.beginPath(); ctx.arc(x, y - 8, 20 * size, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 12, y - 2, 13 * size, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, y - 2, 13 * size, 0, Math.PI * 2); ctx.fill();
    if (kind === 'berryBush') {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 6; i += 1) {
        const bx = x + Math.cos(i * 1.1) * 13 * size;
        const by = y - 8 + Math.sin(i * 1.1) * 9 * size;
        ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.strokeStyle = PALETTE.fiber;
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const bx = x - 12 + i * 6;
        ctx.beginPath(); ctx.moveTo(bx, y - 16); ctx.quadraticCurveTo(bx + 4, y - 30, bx + 8, y - 34); ctx.stroke();
      }
    }
  }

  function drawFire(f, time) {
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 10, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = PALETTE.trunk;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(f.x - 14, f.y + 4); ctx.lineTo(f.x + 14, f.y - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f.x + 14, f.y + 4); ctx.lineTo(f.x - 14, f.y - 2); ctx.stroke();
    if (!f.lit) return;
    const flick = Math.sin(time * 9 + f.x) * 3 + Math.sin(time * 23) * 2;
    const flameH = 34 + flick;
    const g = ctx.createRadialGradient(f.x, f.y - 10, 2, f.x, f.y - 10, 46);
    g.addColorStop(0, 'rgba(255, 209, 102, 0.55)');
    g.addColorStop(0.5, 'rgba(244, 132, 44, 0.28)');
    g.addColorStop(1, 'rgba(244, 132, 44, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(f.x, f.y - 10, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(f.x - 13, f.y + 2);
    ctx.quadraticCurveTo(f.x - 15, f.y - flameH * 0.6, f.x + flick * 0.4, f.y - flameH);
    ctx.quadraticCurveTo(f.x + 15, f.y - flameH * 0.6, f.x + 13, f.y + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(f.x - 8, f.y + 2);
    ctx.quadraticCurveTo(f.x - 9, f.y - flameH * 0.45, f.x, f.y - flameH * 0.7);
    ctx.quadraticCurveTo(f.x + 9, f.y - flameH * 0.45, f.x + 8, f.y + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath(); ctx.ellipse(f.x, f.y - 8, 5, 10 + flick * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawWall(w) {
    ctx.fillStyle = '#7a5a34';
    for (let i = -1; i <= 1; i += 1) {
      const lx = w.x + i * 16;
      ctx.beginPath();
      ctx.moveTo(lx - 8, w.y + 30);
      ctx.lineTo(lx - 8, w.y - 18);
      ctx.lineTo(lx, w.y - 32);
      ctx.lineTo(lx + 8, w.y - 18);
      ctx.lineTo(lx + 8, w.y + 30);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5d4426';
    ctx.fillRect(w.x - 26, w.y - 8, 52, 6);
    ctx.fillRect(w.x - 26, w.y + 12, 52, 6);
    if (w.health < 3) {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w.x - 10, w.y - 20); ctx.lineTo(w.x + 6, w.y + 10); ctx.stroke();
    }
  }

  function drawWolf(w, time) {
    const bob = Math.sin(w.phase) * 2;
    ctx.fillStyle = w.flash > 0 ? '#6b5a8a' : PALETTE.wolf;
    // Body, head, ears, tail, legs.
    ctx.beginPath(); ctx.ellipse(w.x, w.y + bob, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x + 20, w.y - 6 + bob, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + 14, w.y - 14 + bob); ctx.lineTo(w.x + 17, w.y - 24 + bob); ctx.lineTo(w.x + 21, w.y - 14 + bob); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + 24, w.y - 13 + bob); ctx.lineTo(w.x + 27, w.y - 23 + bob); ctx.lineTo(w.x + 30, w.y - 13 + bob); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + 32, w.y - 8 + bob); ctx.lineTo(w.x + 40, w.y - 6 + bob); ctx.lineTo(w.x + 32, w.y - 2 + bob); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x - 20, w.y + 2 + bob); ctx.lineTo(w.x - 30, w.y - 8 + bob); ctx.lineTo(w.x - 26, w.y + 6 + bob); ctx.fill();
    ctx.fillRect(w.x - 14, w.y + 8 + bob, 5, 12);
    ctx.fillRect(w.x + 8, w.y + 8 + bob, 5, 12);
    // Glowing eyes — the first thing you see in the dark.
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath(); ctx.arc(w.x + 22, w.y - 8 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x + 27, w.y - 8 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
    // Health pips.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < w.health ? '#ff6b5e' : 'rgba(255,255,255,0.25)';
      ctx.fillRect(w.x - 12 + i * 9, w.y - 34 + bob, 7, 4);
    }
  }

  function drawPlayer(p, time) {
    const bob = p.moving ? Math.sin(p.stepPhase) * 2 : Math.sin(time * 2) * 1;
    const x = p.x;
    const y = p.y + bob * 0.5;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, p.y + 18, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak and hood.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 16);
    ctx.quadraticCurveTo(x - 15, y - 6, x, y - 12);
    ctx.quadraticCurveTo(x + 15, y - 6, x + 13, y + 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(x, y - 14, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath(); ctx.arc(x + p.face * 3, y - 13, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(x, y - 17, 8, Math.PI, 0); ctx.fill();
    // Torch in hand, when lit.
    if (p.torch) {
      const tx = x + p.face * 16;
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + p.face * 10, y + 2); ctx.lineTo(tx, y - 12); ctx.stroke();
      const fl = 8 + Math.sin(time * 11) * 2;
      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath(); ctx.arc(tx, y - 16, fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath(); ctx.arc(tx, y - 16, fl * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    // Hatchet swing arc.
    if (p.swing > 0) {
      const progress = 1 - p.swing / PLAYER.swingTime;
      const ang = p.swingAngle - 0.9 + progress * 1.8;
      ctx.strokeStyle = 'rgba(245, 234, 210, 0.95)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(x, y, 52, ang - 0.45, ang + 0.45); ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 234, 210, 0.4)';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(x, y, 52, ang - 0.45, ang + 0.2); ctx.stroke();
      const hx = x + Math.cos(ang) * 52;
      const hy = y + Math.sin(ang) * 52;
      ctx.fillStyle = '#8d9299';
      ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill();
    }
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${p.hurtFlash * 0.8})`;
      ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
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
      ctx.font = `bold 17px ${FONT}`;
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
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
      const g = lightCtx.createRadialGradient(x, y, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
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

  function bar(x, y, w, h, frac, fill, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#3a2c1e';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 5);
    ctx.textAlign = 'right';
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
    // Top-centre: day and the sun/moon dial.
    panel(VIEW_W / 2 - 130, 14, 260, 56);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 21px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${state.day} OF 6`, VIEW_W / 2, 38);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const phaseName = state.phase === 'day' ? '☀ Day — gather & build' : state.phase === 'dusk' ? '◐ Dusk — light the fire' : state.phase === 'night' ? '☾ Night — Duskmaws hunt' : '☀ Dawn — you survived the night';
    ctx.fillText(phaseName, VIEW_W / 2, 60);
    ctx.textAlign = 'left';
    // Dial: a small arc showing where the sun/moon sits in the day.
    const arc = state.clock / DAY.length;
    ctx.strokeStyle = 'rgba(245,234,210,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(VIEW_W / 2, 150, 34, Math.PI, 0); ctx.stroke();
    const dx = VIEW_W / 2 + Math.cos(Math.PI + arc * Math.PI) * 34;
    const dy = 150 - Math.sin(arc * Math.PI) * 34;
    ctx.fillStyle = state.phase === 'night' ? '#f4f1de' : '#ffd94d';
    ctx.beginPath(); ctx.arc(dx, dy, 9, 0, Math.PI * 2); ctx.fill();
    // Top-right: score.
    panel(VIEW_W - 266, 14, 250, 104);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('SCORE', VIEW_W - 254, 38);
    ctx.font = `bold 26px ${FONT}`;
    const score = (state.day - 1) * 100 + state.wolvesFended * WOLF.fendedPoints + state.gathered * 5;
    ctx.fillText(String(score), VIEW_W - 254, 68);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`wolves fended ${state.wolvesFended}`, VIEW_W - 254, 90);
    ctx.fillText(`gathered ${state.gathered}`, VIEW_W - 254, 110);
    // Bottom: inventory bar with counts.
    const slots = [
      { key: 'wood', label: 'WOOD', color: '#a9804f' },
      { key: 'stone', label: 'STONE', color: '#9aa0a8' },
      { key: 'berry', label: 'BERRY', color: '#c94f6d' },
      { key: 'fiber', label: 'FIBER', color: '#c9b458' },
      { key: 'meal', label: 'MEAL', color: '#e8a34c' },
    ];
    const bw = 108;
    const bx = VIEW_W / 2 - (slots.length * (bw + 8)) / 2;
    panel(bx - 12, VIEW_H - 78, slots.length * (bw + 8) + 16, 64);
    slots.forEach((s, i) => {
      const x = bx + i * (bw + 8);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x, VIEW_H - 70, bw, 48);
      ctx.fillStyle = s.color;
      ctx.fillRect(x + 8, VIEW_H - 62, 12, 12);
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(s.label, x + 26, VIEW_H - 50);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(String(state.inv[s.key]), x + 8, VIEW_H - 28);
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
    // Crafting panel (C key): full recipe list.
    if (state.showCraft) {
      panel(VIEW_W / 2 - 240, VIEW_H / 2 - 160, 480, 300);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('CRAFTING — WHAT WREN CAN BUILD', VIEW_W / 2, VIEW_H / 2 - 126);
      ctx.textAlign = 'left';
      const rows = [
        ['1 · Campfire', '5 wood + 3 stone', 'Light & warmth. Duskmaws will not enter its glow. Burns 150s.'],
        ['2 · Torch', '2 wood + 1 fiber', 'Carry light with you. Lets you gather after dark.'],
        ['3 · Palisade', '6 wood', 'A spiked wall. Blocks a Duskmaw charge.'],
        ['F · Cooked meal', '2 berries, by a fire', 'Restores 55 hunger. Raw berries give only 14.'],
        ['E · Feed the fire', '1 wood', 'Adds 40 seconds of burn to a campfire.'],
      ];
      rows.forEach((r, i) => {
        const y = VIEW_H / 2 - 94 + i * 40;
        ctx.fillStyle = PALETTE.text;
        ctx.font = `bold 16px ${FONT}`;
        ctx.fillText(r[0], VIEW_W / 2 - 224, y);
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `15px ${FONT}`;
        ctx.fillText(r[1], VIEW_W / 2 - 224, y + 17);
        ctx.fillText(r[2], VIEW_W / 2 - 20, y);
      });
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Press C to close · click a tree, rock or bush to gather it', VIEW_W / 2, VIEW_H / 2 + 128);
      ctx.textAlign = 'left';
    }
    // Rain banner.
    if (state.weather === 'rain') {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText('🌧 Rain — fires burn a little faster', VIEW_W - 20, 150);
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
      if (r.hitsLeft <= 0) continue;
      drawables.push({ y: r.y, fn: () => {
        if (r.kind === 'pine') drawPine(r.x, r.y, r.size, r.height, r.sway, state.time);
        else if (r.kind === 'rock') drawRock(r.x, r.y, r.size);
        else drawBush(r.x, r.y, r.size, r.kind, state.time);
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
    drawParticles(state, camX, camY);
    drawRain(state, camX, camY);
    ctx.restore();

    drawNight(state, camX, camY);

    // A Duskmaw's eyes shine through the dark, so the threat reads even
    // when the beast itself is out of the firelight.
    if (darkness(state.phase, state.clock) > 0.3) {
      for (const w of state.wolves) {
        const sx = w.x - camX;
        const sy = w.y - camY - 8 + Math.sin(w.phase) * 2;
        if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
        ctx.fillStyle = PALETTE.wolfEye;
        ctx.beginPath(); ctx.arc(sx + 2, sy, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 7, sy, 3.2, 0, Math.PI * 2); ctx.fill();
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
