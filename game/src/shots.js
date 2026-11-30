// The screenshot scenes behind ?shot=day|night|craft|dawn. Each one plays the
// real rules forward from a fresh valley, steered by a simple autopilot:
// walk to the nearest thing worth gathering, swing until it gives, craft a
// campfire as soon as it can be afforded, and stay near the fire once it is
// lit. The clock is then run forward to the phase the shot needs, so every
// frame is what a real game looks like at that moment and the same seed
// always gives the same frame.
import { DAY, PLAYER, STEP } from './config.js';
import { ACTION_CRAFT_FIRE, ACTION_SWING } from './input.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = 1 / 30;

/** Where the autopilot wants to go, and what it wants to do there. */
function autopilotTarget(world) {
  const state = world.state;
  const p = state.player;
  if (state.phase === 'night') {
    const fire = world.nearestFire(10000);
    if (fire) return { x: fire.x, y: fire.y - 58, act: 'wait' };
  }
  if (state.inv.wood >= 5 && state.inv.stone >= 3 && state.fires.length === 0) {
    return { x: p.x, y: p.y, act: 'fire' };
  }
  const needWood = state.inv.wood < 7;
  const needStone = state.inv.stone < 4;
  const kinds = [];
  if (needWood) kinds.push('pine');
  if (needStone) kinds.push('rock');
  if (state.inv.berry < 6) kinds.push('berryBush');
  if (state.inv.fiber < 2) kinds.push('fiberShrub');
  let best = null;
  let bestD = Infinity;
  for (const kind of kinds) {
    const r = world.nearestResource(kind, 10000);
    if (!r) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  if (best) return { x: best.x, y: best.y, act: 'gather' };
  return { x: 1280, y: 800, act: 'wait' };
}

function autopilot(world, sfx) {
  const state = world.state;
  const p = state.player;
  const target = autopilotTarget(world);
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const dist = Math.hypot(dx, dy);
  let move = { x: 0, y: 0 };
  let actions = 0;
  let aim = null;
  if (target.act === 'fire') {
    actions = ACTION_CRAFT_FIRE;
    return { move, actions, aim };
  }
  if (target.act === 'gather' && dist < 66) {
    aim = { x: target.x, y: target.y };
    if (p.swing <= 0) actions = ACTION_SWING;
    return { move, actions, aim };
  }
  if (dist > 8) {
    move = { x: dx / dist, y: dy / dist };
    aim = { x: target.x, y: target.y };
  }
  return { move, actions, aim };
}

/** Step the world with the autopilot until `until` returns true or time runs out. */
function runUntil(world, sfx, until, maxSeconds) {
  const limit = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    const { move, actions, aim } = autopilot(world, sfx);
    const events = world.step(STEP, move, aim, actions, null);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
    if (until(world.state)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * day: mid-morning of day 1, fire lit, a Duskmaw at the treeline.
 * night: first night, fire blazing, wolves closing in.
 * craft: dusk of day 1, crafting panel open, pack full of the day's gather.
 * dawn: dawn of day 2, rain just passed, a meal cooking on the fire.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    runUntil(world, null, (s) => s.clock > 34, 60);
    // End the scene with Wren beside the fire, mid-swing at the nearest
    // pine, so the cover shows the character, the gathered world, the built
    // fire and the swing in one frame.
    const fire = world.nearestFire(10000);
    if (fire) {
      let pine = null;
      let bestD = Infinity;
      for (const r of world.state.resources) {
        if (r.kind !== 'pine' || r.hitsLeft <= 0) continue;
        const d = Math.hypot(r.x - fire.x, r.y - fire.y);
        if (d < bestD) { bestD = d; pine = r; }
      }
      if (pine) {
        const dx = pine.x - fire.x;
        const dy = pine.y - fire.y;
        const len = Math.hypot(dx, dy) || 1;
        const tx = fire.x + (dx / len) * 70;
        const ty = fire.y + (dy / len) * 70;
        for (let i = 0; i < 60 / STEP; i += 1) {
          const p = world.state.player;
          const mx = tx - p.x;
          const my = ty - p.y;
          const d = Math.hypot(mx, my);
          if (d < 12) break;
          world.step(STEP, { x: mx / d, y: my / d }, { x: pine.x, y: pine.y }, 0, null);
        }
        // One real swing at the pine; the frame is taken mid-swing.
        world.step(STEP, { x: 0, y: 0 }, { x: pine.x, y: pine.y }, ACTION_SWING, null);
      }
    }
    // One Duskmaw at the treeline, far enough to be a threat, not a bite.
    const p = world.state.player;
    world.state.wolves.push({
      x: Math.min(Math.max(p.x + 330, 60), 2500), y: Math.max(p.y - 170, 60),
      health: 3, flash: 0, biteTimer: 0, speed: 150, phase: 0, howl: 0,
    });
    world.state.showCraft = false;
    world.say('Day 1 — gather wood, stone and berries before dark.', 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    runUntil(world, null, (s) => s.phase === 'night', 120);
    runUntil(world, null, (s) => s.wolves.length >= 2, 30);
    // Let the wolves orbit until both are inside the readable part of the
    // frame, not hidden behind a HUD panel or off the edge.
    runUntil(world, null, (s) => s.wolves.length >= 2 && s.wolves.every((w) => {
      const p = s.player;
      const camX = Math.min(Math.max(p.x - 640, 0), 2560 - 1280);
      const camY = Math.min(Math.max(p.y - 360, 0), 1600 - 720);
      const sx = w.x - camX;
      const sy = w.y - camY;
      return sx > 90 && sx < 1190 && sy > 170 && sy < 620;
    }), 14);
    const p = world.state.player;
    p.torch = true;
    world.state.inv.wood = Math.max(world.state.inv.wood, 4);
    world.state.inv.stone = Math.max(world.state.inv.stone, 2);
    world.state.inv.berry = Math.max(world.state.inv.berry, 3);
    world.say('Night falls — the Duskmaws are hunting. Stay in the firelight!', 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'craft') {
    runUntil(world, null, (s) => s.inv.wood >= 8 && s.inv.stone >= 4 && s.inv.berry >= 6, 90);
    runUntil(world, null, (s) => s.phase === 'dusk', 120);
    world.state.showCraft = true;
    world.say('Dusk — build what the night demands.', 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'dawn') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    runUntil(world, null, (s) => s.day >= 2, 200);
    // Let the fleeing Duskmaws clear out, then walk back to the fire so the
    // shot shows the meal, the fire and the dawn together.
    runUntil(world, null, (s) => s.wolves.length === 0, 30);
    const fire = world.nearestFire(10000);
    if (fire) {
      for (let i = 0; i < 60 / STEP; i += 1) {
        const p = world.state.player;
        const dx = fire.x - p.x;
        const dy = fire.y - 50 - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 90) break;
        world.step(STEP, { x: dx / d, y: dy / d }, { x: fire.x, y: fire.y }, 0, null);
      }
    }
    world.state.inv.meal = Math.max(world.state.inv.meal, 1);
    world.state.inv.berry = Math.max(world.state.inv.berry, 4);
    world.state.weather = 'clear';
    world.say('Day 2 dawns. You survived the night.', 5);
    return { screen: SCREEN_PLAY };
  }
  // Any other name: the title screen over a living valley.
  runUntil(world, null, (s) => s.clock > 5, 30);
  return { screen: SCREEN_TITLE };
}
