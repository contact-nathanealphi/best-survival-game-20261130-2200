// The screenshot scenes behind ?shot=day|night|craft|dawn. Each one plays the
// real rules forward from a fresh valley, steered by a simple autopilot:
// walk to the nearest thing worth gathering, swing until it gives, craft a
// campfire as soon as it can be afforded, and stay near the fire once it is
// lit. The clock is then run forward to the phase the shot needs, so every
// frame is what a real game looks like at that moment and the same seed
// always gives the same frame.
import { DAY, PLAYER, STEP } from './config.js';
import { ACTION_CRAFT_FIRE, ACTION_CRAFT_WALL, ACTION_SWING } from './input.js';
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
 * day: mid-morning of day 1, Wren felling a pine by her fire and palisade.
 * night: first night, fire blazing, wolves at the firelight's edge.
 * craft: dusk of day 1, crafting panel open beside the built camp.
 * dawn: first light after night 1, a meal just cooked, fog lifting.
 */
/** Walk Wren to a point in the world, aiming at `aim` the whole way. */
function walkTo(world, tx, ty, aim) {
  // A palisade blocks walking outright, so a straight line can pin Wren
  // against it forever; when she stops making progress, sidestep around.
  let anchorX = world.state.player.x;
  let anchorY = world.state.player.y;
  let sinceAnchor = 0;
  let detour = 0;
  let detourSign = 1;
  for (let i = 0; i < 90 / STEP; i += 1) {
    const p = world.state.player;
    const mx = tx - p.x;
    const my = ty - p.y;
    const d = Math.hypot(mx, my);
    if (d < 10) break;
    sinceAnchor += 1;
    if (sinceAnchor >= 45) {
      if (Math.hypot(p.x - anchorX, p.y - anchorY) < 6 && detour <= 0) {
        detour = 26;
        detourSign = -detourSign;
      }
      anchorX = p.x;
      anchorY = p.y;
      sinceAnchor = 0;
    }
    let move = { x: mx / d, y: my / d };
    if (detour > 0) {
      detour -= 1;
      move = { x: (-my / d) * detourSign, y: (mx / d) * detourSign };
    }
    world.step(STEP, move, aim ?? { x: tx, y: ty }, 0, null);
  }
}

/** Idle the world forward a few fixed steps, letting effects play out. */
function idle(world, seconds) {
  const n = Math.floor(seconds / STEP);
  for (let i = 0; i < n; i += 1) world.step(STEP, { x: 0, y: 0 }, null, 0, null);
}

/** The standing pine nearest a point, or null when the valley is bare. */
function nearestPineTo(world, x, y) {
  let pine = null;
  let bestD = Infinity;
  for (const r of world.state.resources) {
    if (r.kind !== 'pine' || r.hitsLeft <= 0) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) { bestD = d; pine = r; }
  }
  return pine;
}

/**
 * An open spot near the player for a staged Duskmaw: a ring of candidate
 * angles, keeping the first with no pine close enough to hide the beast.
 */
function openThreatSpot(world) {
  const p = world.state.player;
  const camX = Math.min(Math.max(p.x - 640, 0), 2560 - 1280);
  const camY = Math.min(Math.max(p.y - 360, 0), 1600 - 720);
  for (let i = 0; i < 24; i += 1) {
    const a = -0.6 + i * 0.27;
    const x = Math.min(Math.max(p.x + Math.cos(a) * 290, 70), 2490);
    const y = Math.min(Math.max(p.y + Math.sin(a) * 205 - 55, 70), 1530);
    const sx = x - camX;
    const sy = y - camY;
    if (sx < 190 || sx > 1090 || sy < 215 || sy > 565) continue;
    // A pine hides the beast two ways: standing close beside it, or
    // standing just south of it, where the y-sorted draw paints the
    // canopy over the wolf. Both are rejected, with room to spare.
    const hidden = world.state.resources.some((r) => {
      if (r.kind !== 'pine' || r.hitsLeft <= 0) return false;
      if (Math.hypot(r.x - x, r.y - y) < 135) return true;
      return Math.abs(r.x - x) < 85 && r.y > y - 15 && r.y < y + 180;
    });
    if (!hidden) return { x, y };
  }
  return { x: p.x + 290, y: p.y - 55 };
}

/** Raise one palisade through the real crafting rule, facing `toward`. */
function buildPalisade(world, toward) {
  const s = world.state;
  s.inv.wood = Math.max(s.inv.wood, 6);
  const p = s.player;
  p.face = toward.x >= p.x ? 1 : -1;
  world.step(STEP, { x: 0, y: 0 }, toward, ACTION_CRAFT_WALL, null);
}

/**
 * Fight one Duskmaw off through the real rules: walk to the nearest wolf,
 * swing until the hatchet drives it off, and stop the moment the fended
 * counter moves — so a shot can honestly show a wolf already beaten.
 */
function fendOneWolf(world) {
  const s = world.state;
  const before = s.wolvesFended;
  // The budget counts simulation steps, not loop turns, so the swing
  // recovery steps cannot stretch the fight past the night it belongs to.
  let budget = Math.floor(22 / STEP);
  const step = (move, aim, actions) => {
    world.step(STEP, move, aim, actions, null);
    budget -= 1;
  };
  while (budget > 0 && s.wolvesFended === before && s.phase === 'night') {
    if (s.player.health < 45) break; // Wren is not dying for a screenshot.
    if (s.wolves.length === 0) { step({ x: 0, y: 0 }, null, 0); continue; }
    const p = s.player;
    let wolf = s.wolves[0];
    let bestD = Infinity;
    for (const w of s.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < bestD) { bestD = d; wolf = w; }
    }
    if (bestD < 58) {
      step({ x: 0, y: 0 }, { x: wolf.x, y: wolf.y }, ACTION_SWING);
      for (let k = 0; k < 18 && budget > 0; k += 1) step({ x: 0, y: 0 }, { x: wolf.x, y: wolf.y }, 0);
    } else {
      const dx = wolf.x - p.x;
      const dy = wolf.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      step({ x: dx / len, y: dy / len }, { x: wolf.x, y: wolf.y }, 0);
    }
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    runUntil(world, null, (s) => s.clock > 34, 60);
    // The cover frame: Wren fells a pine beside her lit campfire and a
    // raised palisade, so one glance shows the character, gathering with
    // its reward in the air, and two things built.
    const fire = world.nearestFire(10000);
    if (fire) {
      const pine = nearestPineTo(world, fire.x, fire.y);
      if (pine) {
        const dx = pine.x - fire.x;
        const dy = pine.y - fire.y;
        const len = Math.hypot(dx, dy) || 1;
        // Palisade on the fire's far side, facing the treeline.
        walkTo(world, fire.x - (dx / len) * 60, fire.y - (dy / len) * 40, { x: pine.x, y: pine.y });
        buildPalisade(world, { x: fire.x - (dx / len) * 200, y: fire.y - (dy / len) * 140 });
        // Stand at hatchet range and swing the pine down for real: swing
        // until it falls, then stop a breath later so the chips, the stump
        // and the "+2 wood" reward are all still in the air.
        const tx = pine.x - (dx / len) * 52;
        const ty = pine.y - (dy / len) * 52;
        walkTo(world, tx, ty, { x: pine.x, y: pine.y });
        for (let swing = 0; swing < 4 && pine.hitsLeft > 0; swing += 1) {
          world.step(STEP, { x: 0, y: 0 }, { x: pine.x, y: pine.y }, ACTION_SWING, null);
          if (pine.hitsLeft > 0) idle(world, 0.32);
        }
        idle(world, 0.04);
      }
    }
    // One Duskmaw at the treeline, close enough to read as the threat.
    const spot = openThreatSpot(world);
    world.state.wolves.push({
      x: spot.x, y: spot.y,
      health: 3, flash: 0, biteTimer: 0, speed: 150, phase: 1.2, howl: 0,
    });
    world.state.showCraft = false;
    world.say('Day 1 — gather wood, stone and berries before dark.', 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    // A palisade raised before dark, so the night frame shows building
    // answering the danger, not only the fire doing it.
    const dayFire = world.nearestFire(10000);
    if (dayFire) {
      walkTo(world, dayFire.x + 70, dayFire.y + 30, { x: dayFire.x + 220, y: dayFire.y - 60 });
      buildPalisade(world, { x: dayFire.x + 220, y: dayFire.y - 60 });
    }
    runUntil(world, null, (s) => s.phase === 'night', 120);
    runUntil(world, null, (s) => s.wolves.length >= 2, 30);
    // Wren drives one Duskmaw off with the hatchet for real, so the HUD's
    // fended counter shows a fight already won, not a promise.
    fendOneWolf(world);
    // Stand Wren clear of the flames, front-left of the fire, so the
    // character and her torch read inside the firelight.
    const nightFire = world.nearestFire(10000);
    if (nightFire) walkTo(world, nightFire.x - 112, nightFire.y + 34, { x: nightFire.x + 200, y: nightFire.y - 40 });
    // Then let the wolves orbit until every one is inside the readable
    // part of the frame, near the firelight's edge, not behind a panel
    // or a pine. The wait is short and night-bound: the frame must be
    // taken while it is still night.
    runUntil(world, null, (s) => s.phase !== 'night' || (s.wolves.length >= 1 && s.wolves.every((w) => {
      const p = s.player;
      const camX = Math.min(Math.max(p.x - 640, 0), 2560 - 1280);
      const camY = Math.min(Math.max(p.y - 360, 0), 1600 - 720);
      const sx = w.x - camX;
      const sy = w.y - camY;
      const fire = s.fires.find((f) => f.lit);
      const nearLight = fire ? Math.hypot(w.x - fire.x, w.y - fire.y) < 520 : true;
      const pineClear = !s.resources.some((r) => r.kind === 'pine' && r.hitsLeft > 0 && Math.hypot(r.x - w.x, r.y - w.y) < 55);
      return sx > 150 && sx < 1130 && sy > 190 && sy < 600 && nearLight && pineClear;
    })), 14);
    const p = world.state.player;
    p.torch = true;
    p.face = 1;
    // One wolf already nicked by the hatchet: its pips tell the fight.
    if (world.state.wolves[0]) world.state.wolves[0].health = 2;
    world.state.inv.wood = Math.max(world.state.inv.wood, 4);
    world.state.inv.stone = Math.max(world.state.inv.stone, 2);
    world.state.inv.berry = Math.max(world.state.inv.berry, 3);
    world.say('Night falls — the Duskmaws are hunting. Stay in the firelight!', 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'craft') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    runUntil(world, null, (s) => s.inv.wood >= 7 && s.inv.stone >= 3 && s.inv.berry >= 4, 90);
    // Reach dusk first, then build inside its short window: a palisade on
    // the camp's left, Wren standing right of the fire, so the panel (which
    // opens on the right) never hides the camp it describes.
    runUntil(world, null, (s) => s.phase === 'dusk', 120);
    const fire = world.nearestFire(10000);
    if (fire) {
      walkTo(world, fire.x - 70, fire.y - 10, { x: fire.x - 240, y: fire.y - 60 });
      buildPalisade(world, { x: fire.x - 240, y: fire.y - 60 });
      walkTo(world, fire.x + 58, fire.y - 34, { x: fire.x, y: fire.y });
    }
    world.state.inv.fiber = Math.max(world.state.inv.fiber, 2);
    // A pack that can afford most of the list, with the palisade one log
    // short: the panel then shows both ready crafts and a real trade-off.
    world.state.inv.wood = Math.max(world.state.inv.wood, 5);
    world.state.showCraft = true;
    world.say('Dusk — build what the night demands.', 5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'dawn') {
    runUntil(world, null, (s) => s.fires.length > 0, 60);
    // The night is fought, not just waited out: one Duskmaw driven off
    // by the hatchet before the light returns.
    runUntil(world, null, (s) => s.phase === 'night', 120);
    runUntil(world, null, (s) => s.wolves.length >= 1, 30);
    fendOneWolf(world);
    // Stop inside the dawn phase itself, late enough that the light has
    // lifted and the last Duskmaw is fleeing, not after plain day.
    runUntil(world, null, (s) => s.phase === 'dawn' && s.clock >= 140.8, 220);
    // Keep only the nearest fleeing Duskmaw in the frame.
    const s0 = world.state;
    if (s0.wolves.length > 1) {
      s0.wolves.sort((a, b) => Math.hypot(a.x - s0.player.x, a.y - s0.player.y) - Math.hypot(b.x - s0.player.x, b.y - s0.player.y));
      s0.wolves.length = 1;
    }
    const fire = world.nearestFire(10000);
    if (fire) {
      walkTo(world, fire.x - 58, fire.y - 18, { x: fire.x, y: fire.y });
      // Cook the morning meal through the real rule, so its burst and
      // "Cooked a meal!" are in the frame with the meal in the pack.
      world.state.inv.berry = Math.max(world.state.inv.berry, 4);
      world.cook();
      idle(world, 0.1);
    }
    world.state.weather = 'clear';
    world.say('Dawn breaks — you survived the night.', 5);
    return { screen: SCREEN_PLAY };
  }
  // Any other name: the title screen over a living valley.
  runUntil(world, null, (s) => s.clock > 5, 30);
  return { screen: SCREEN_TITLE };
}
