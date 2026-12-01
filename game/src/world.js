// The valley itself: what grows and stands in it, Wren's body and pack, the
// Duskmaws that hunt after dark, and the clock that turns day into night.
// Everything here is plain state plus one fixed-step update; drawing lives
// in render.js and the file layout stays: config, random, input, audio,
// world, render, shots, main.
import {
  COOK, DAY, EAT, FIELD, FIRE, GATHER, PLAYER, RECIPES, TORCH_LIGHT, WEATHER, WOLF, WORLD_GEN,
} from './config.js';
import { pickFloat, pickInt } from './random.js';
import {
  ACTION_COOK, ACTION_CRAFT_FIRE, ACTION_CRAFT_TORCH, ACTION_CRAFT_WALL,
  ACTION_EAT, ACTION_FEED, ACTION_SWING,
} from './input.js';

export const EVENT_NONE = 0;
export const EVENT_HURT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_PICKUP = 8;
export const EVENT_CRAFT = 16;
export const EVENT_WOLF_DOWN = 32;
export const EVENT_NIGHT = 64;
export const EVENT_DAWN = 128;

const RESOURCE_KINDS = ['pine', 'rock', 'berryBush', 'fiberShrub'];

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** A fresh, empty state object; reset() fills it from the seeded stream. */
export function createWorld(random) {
  const state = {
    time: 0,
    day: 1,
    clock: 8,
    phase: 'day',
    weather: 'clear',
    weatherTimer: 0,
    rainDrops: [],
    player: {
      x: FIELD.width / 2, y: FIELD.height / 2,
      vx: 0, vy: 0, face: 1, aim: 0,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      swing: 0, swingAngle: 0, hurtFlash: 0, torch: false,
      moving: false, stepPhase: 0,
    },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meal: 0 },
    resources: [],
    fires: [],
    walls: [],
    wolves: [],
    particles: [],
    floaters: [],
    gathered: 0,
    crafted: 0,
    wolvesFended: 0,
    wolvesSpawnedTonight: 0,
    nightSpawnTimer: 0,
    shake: 0,
    message: '',
    messageTimer: 0,
    score: 0,
    over: false,
    won: false,
    best: 0,
  };

  function scatter(kind, count) {
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = pickFloat(random, 60, FIELD.width - 60);
        y = pickFloat(random, 60, FIELD.height - 60);
        tries += 1;
      } while (tries < 20 && distance(x, y, FIELD.width / 2, FIELD.height / 2) < WORLD_GEN.clearingRadius);
      const base = { kind, x, y, hitsLeft: GATHER[kind].hits, sway: random() * Math.PI * 2, regrow: 0 };
      if (kind === 'pine') { base.size = pickFloat(random, 0.85, 1.25); base.height = pickFloat(random, 78, 108); }
      if (kind === 'rock') base.size = pickFloat(random, 0.8, 1.3);
      if (kind === 'berryBush') base.size = pickFloat(random, 0.9, 1.2);
      if (kind === 'fiberShrub') base.size = pickFloat(random, 0.9, 1.2);
      state.resources.push(base);
    }
  }

  function phaseAt(clock) {
    if (clock < DAY.dayEnd) return 'day';
    if (clock < DAY.duskEnd) return 'dusk';
    if (clock < DAY.nightEnd) return 'night';
    return 'dawn';
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color: color ?? '#f5ead2', life: 1.1 });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = pickFloat(random, speed * 0.4, speed);
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
        life: pickFloat(random, 0.3, 0.7), maxLife: 0.7, color, size: pickFloat(random, 2, 4.5),
      });
    }
  }

  function nearestResource(kind, maxDist) {
    const p = state.player;
    let best = null;
    let bestD = maxDist;
    for (const r of state.resources) {
      if (kind && r.kind !== kind) continue;
      if (r.hitsLeft <= 0) continue;
      const d = distance(p.x, p.y, r.x, r.y);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  function nearestFire(maxDist) {
    const p = state.player;
    let best = null;
    let bestD = maxDist;
    for (const f of state.fires) {
      const d = distance(p.x, p.y, f.x, f.y);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  function fireAt(x, y, radius) {
    for (const f of state.fires) {
      if (f.fuel > 0 && distance(x, y, f.x, f.y) < radius) return f;
    }
    return null;
  }

  function say(message, seconds) {
    state.message = message;
    state.messageTimer = seconds ?? 3;
  }

  function reset() {
    state.time = 0;
    state.day = 1;
    state.clock = 8;
    state.phase = 'day';
    state.weather = 'clear';
    state.weatherTimer = pickFloat(random, 25, 60);
    state.rainDrops = [];
    state.player.x = FIELD.width / 2;
    state.player.y = FIELD.height / 2;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.face = 1;
    state.player.aim = 0;
    state.player.health = PLAYER.maxHealth;
    state.player.hunger = PLAYER.maxHunger;
    state.player.swing = 0;
    state.player.hurtFlash = 0;
    state.player.torch = false;
    state.player.moving = false;
    state.resources = [];
    state.fires = [];
    state.walls = [];
    state.wolves = [];
    state.particles = [];
    state.floaters = [];
    state.gathered = 0;
    state.crafted = 0;
    state.wolvesFended = 0;
    state.wolvesSpawnedTonight = 0;
    state.nightSpawnTimer = 0;
    state.shake = 0;
    state.message = 'Day 1 — gather wood, stone and berries before dark.';
    state.messageTimer = 5;
    state.score = 0;
    state.over = false;
    state.won = false;
    scatter('pine', WORLD_GEN.pines);
    scatter('rock', WORLD_GEN.rocks);
    scatter('berryBush', WORLD_GEN.berryBushes);
    scatter('fiberShrub', WORLD_GEN.fiberShrubs);
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([k, v]) => state.inv[k] >= v);
  }

  function pay(cost) {
    for (const [k, v] of Object.entries(cost)) state.inv[k] -= v;
  }

  function tryCraft(kind) {
    const recipe = RECIPES[kind];
    if (!recipe) return EVENT_NONE;
    if (!canAfford(recipe.cost)) {
      const missing = Object.entries(recipe.cost)
        .filter(([k, v]) => state.inv[k] < v)
        .map(([k, v]) => `${v - state.inv[k]} more ${k}`)
        .join(', ');
      say(`Need ${missing} for a ${recipe.label}.`);
      return EVENT_NONE;
    }
    pay(recipe.cost);
    const p = state.player;
    if (kind === 'campfire') {
      const fx = clamp(p.x + p.face * 46, 40, FIELD.width - 40);
      const fy = clamp(p.y + 30, 40, FIELD.height - 40);
      state.fires.push({ x: fx, y: fy, fuel: FIRE.burnTime, lit: true });
      burst(fx, fy, '#f4842c', 14, 90);
      say('Campfire lit — its light keeps the Duskmaws back.');
    } else if (kind === 'torch') {
      p.torch = true;
      say('Torch lit — you carry your own light now.');
    } else if (kind === 'palisade') {
      const wx = clamp(p.x + p.face * 52, 40, FIELD.width - 40);
      const wy = p.y;
      state.walls.push({ x: wx, y: wy, health: 3 });
      burst(wx, wy - 10, '#d9b380', 12, 80);
      addFloater(wx, wy - 52, 'Palisade raised!', '#d9b380');
      say('Palisade raised — it blocks a Duskmaw charge.');
    }
    state.crafted += 1;
    return EVENT_CRAFT;
  }

  function eat() {
    if (state.inv.meal > 0) {
      state.inv.meal -= 1;
      state.player.hunger = clamp(state.player.hunger + EAT.meal, 0, PLAYER.maxHunger);
      addFloater(state.player.x, state.player.y - 30, `+${EAT.meal} hunger`, '#9be15d');
      say('A warm meal. Hunger restored.');
      return true;
    }
    if (state.inv.berry > 0) {
      state.inv.berry -= 1;
      state.player.hunger = clamp(state.player.hunger + EAT.berry, 0, PLAYER.maxHunger);
      addFloater(state.player.x, state.player.y - 30, `+${EAT.berry} hunger`, '#9be15d');
      return true;
    }
    say('Nothing to eat — pick berries from the red bushes.');
    return false;
  }

  function cook() {
    const fire = nearestFire(120);
    if (!fire) {
      say('Stand by a lit campfire to cook.');
      return EVENT_NONE;
    }
    if (state.inv.berry < COOK.cost.berry) {
      say(`Cooking needs ${COOK.cost.berry} berries.`);
      return EVENT_NONE;
    }
    state.inv.berry -= COOK.cost.berry;
    state.inv.meal += 1;
    burst(fire.x, fire.y - 10, '#ffd166', 10, 70);
    addFloater(fire.x, fire.y - 34, 'Cooked a meal!', '#ffd166');
    return EVENT_CRAFT;
  }

  function feedFire() {
    const fire = nearestFire(110);
    if (!fire) {
      say('No campfire close enough to feed.');
      return false;
    }
    if (state.inv.wood < 1) {
      say('Feeding the fire takes 1 wood.');
      return false;
    }
    state.inv.wood -= 1;
    fire.fuel += FIRE.feedTime;
    burst(fire.x, fire.y - 8, '#f4842c', 8, 60);
    say('The fire burns brighter.');
    return true;
  }

  function swingHatchet() {
    const p = state.player;
    if (p.swing > 0) return EVENT_NONE;
    p.swing = PLAYER.swingTime;
    p.swingAngle = p.aim;
    let events = EVENT_NONE;
    // Hit the closest thing inside the swing arc: a resource, a wolf, or nothing.
    let best = null;
    let bestScore = Infinity;
    const consider = (x, y, dist, angleDiff) => {
      if (dist > PLAYER.swingReach + 26) return;
      const score = dist + Math.abs(angleDiff) * 40;
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    };
    for (const r of state.resources) {
      if (r.hitsLeft <= 0) continue;
      const d = distance(p.x, p.y, r.x, r.y);
      const ang = Math.atan2(r.y - p.y, r.x - p.x) - p.aim;
      const norm = Math.atan2(Math.sin(ang), Math.cos(ang));
      if (Math.abs(norm) < PLAYER.swingArc) consider(r.x, r.y, d, norm);
    }
    for (const w of state.wolves) {
      const d = distance(p.x, p.y, w.x, w.y);
      const ang = Math.atan2(w.y - p.y, w.x - p.x) - p.aim;
      const norm = Math.atan2(Math.sin(ang), Math.cos(ang));
      if (Math.abs(norm) < PLAYER.swingArc) consider(w.x, w.y, d, norm);
    }
    if (!best) return EVENT_NONE;
    // A wolf in the arc takes the hit.
    for (const w of state.wolves) {
      if (distance(w.x, w.y, best.x, best.y) < 4) {
        w.health -= 1;
        w.flash = 0.2;
        const kb = 260;
        const dx = w.x - p.x;
        const dy = w.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        w.x += (dx / len) * kb * 0.08;
        w.y += (dy / len) * kb * 0.08;
        burst(w.x, w.y, '#ffd166', 8, 120);
        addFloater(w.x, w.y - 24, 'Hit!', '#ffd166');
        if (w.health <= 0) {
          state.wolves = state.wolves.filter((o) => o !== w);
          state.wolvesFended += 1;
          burst(w.x, w.y, '#8d7fb8', 16, 130);
          addFloater(w.x, w.y - 24, 'Duskmaw driven off! +15', '#9be15d');
          return EVENT_WOLF_DOWN;
        }
        return EVENT_NONE;
      }
    }
    // Otherwise a resource is chopped, mined or picked.
    for (const r of state.resources) {
      if (distance(r.x, r.y, best.x, best.y) < 4) {
        r.hitsLeft -= 1;
        const chipColor = r.kind === 'pine' ? '#a9804f' : r.kind === 'rock' ? '#9aa0a8' : r.kind === 'berryBush' ? '#c94f6d' : '#c9b458';
        burst(r.x, r.y - 14, chipColor, 9, 90);
        if (r.hitsLeft <= 0) {
          const give = GATHER[r.kind].give;
          for (const [k, v] of Object.entries(give)) state.inv[k] += v;
          state.gathered += 1;
          const label = Object.entries(give).map(([k, v]) => `+${v} ${k}`).join(' ');
          addFloater(r.x, r.y - 30, label, '#9be15d');
          if (GATHER[r.kind].regrow) r.regrow = GATHER[r.kind].regrow;
          burst(r.x, r.y - 10, '#9be15d', 10, 80);
          return EVENT_PICKUP;
        }
        return EVENT_NONE;
      }
    }
    return events;
  }

  function spawnWolf() {
    const p = state.player;
    const angle = random() * Math.PI * 2;
    const dist = pickFloat(random, 620, 780);
    const x = clamp(p.x + Math.cos(angle) * dist, 40, FIELD.width - 40);
    const y = clamp(p.y + Math.sin(angle) * dist, 40, FIELD.height - 40);
    state.wolves.push({
      x, y, health: WOLF.health, flash: 0, biteTimer: 0,
      speed: WOLF.speedNight, phase: random() * Math.PI * 2, howl: 0,
    });
    state.wolvesSpawnedTonight += 1;
  }

  function step(dt, move, aimWorld, actions, sfx) {
    if (state.over || state.won) return EVENT_NONE;
    let events = EVENT_NONE;
    const p = state.player;

    // --- clock and weather ---
    const prevPhase = state.phase;
    state.time += dt;
    state.clock += dt;
    if (state.clock >= DAY.length) {
      state.clock -= DAY.length;
      state.day += 1;
      state.wolvesSpawnedTonight = 0;
      events |= EVENT_DAWN;
      if (sfx) sfx.dawn();
      say(`Day ${state.day} dawns. ${state.day >= DAY.winDay ? 'One more dawn and the valley lets you go.' : 'Gather, craft, and be ready for dark.'}`, 4);
      if (state.day >= DAY.winDay) {
        state.won = true;
        state.score = state.day * 100 + state.wolvesFended * WOLF.fendedPoints + state.gathered * 5;
        return EVENT_WIN;
      }
    }
    state.phase = phaseAt(state.clock);
    if (state.phase === 'night' && prevPhase !== 'night') {
      events |= EVENT_NIGHT;
      if (sfx) sfx.night();
      say('Night falls — the Duskmaws are hunting. Stay in the firelight!', 4);
    }
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) {
      if (state.weather === 'clear' && random() < 0.45) {
        state.weather = 'rain';
        state.weatherTimer = pickFloat(random, WEATHER.rainMin, WEATHER.rainMax);
      } else {
        state.weather = 'clear';
        state.weatherTimer = pickFloat(random, 30, 80);
      }
    }
    if (state.weather === 'rain') {
      for (let i = 0; i < 3; i += 1) {
        state.rainDrops.push({
          x: p.x + pickFloat(random, -700, 700), y: p.y + pickFloat(random, -420, 420),
          speed: pickFloat(random, 500, 700),
        });
      }
    }
    for (const drop of state.rainDrops) drop.y += drop.speed * dt;
    state.rainDrops = state.rainDrops.filter((d) => d.y < p.y + 460);
    if (state.rainDrops.length > 220) state.rainDrops.length = 220;

    // --- movement ---
    p.moving = move.x !== 0 || move.y !== 0;
    if (p.moving) {
      p.face = move.x < 0 ? -1 : move.x > 0 ? 1 : p.face;
      p.stepPhase += dt * 11;
    }
    const nx = clamp(p.x + move.x * PLAYER.speed * dt, 24, FIELD.width - 24);
    const ny = clamp(p.y + move.y * PLAYER.speed * dt, 24, FIELD.height - 24);
    // Palisades block walking (and wolves).
    let blocked = false;
    for (const w of state.walls) {
      if (Math.abs(nx - w.x) < 26 && Math.abs(ny - w.y) < 34) { blocked = true; break; }
    }
    if (!blocked) { p.x = nx; p.y = ny; }
    if (aimWorld) p.aim = Math.atan2(aimWorld.y - p.y, aimWorld.x - p.x);

    // --- one-shot actions ---
    if (actions) {
      if (actions & ACTION_SWING) { // swing
        const ev = swingHatchet();
        events |= ev;
        if (sfx && (ev & EVENT_PICKUP)) sfx.pickup();
        else if (sfx && (ev & EVENT_WOLF_DOWN)) sfx.wolfDie();
        else if (sfx) sfx.chop();
      }
      if (actions & ACTION_CRAFT_FIRE) { const ev = tryCraft('campfire'); events |= ev; if (sfx && (ev & EVENT_CRAFT)) sfx.fireLit(); }
      if (actions & ACTION_CRAFT_TORCH) { const ev = tryCraft('torch'); events |= ev; if (sfx && (ev & EVENT_CRAFT)) sfx.fireLit(); }
      if (actions & ACTION_CRAFT_WALL) { const ev = tryCraft('palisade'); events |= ev; if (sfx && (ev & EVENT_CRAFT)) sfx.craft(); }
      if (actions & ACTION_EAT) { if (eat() && sfx) sfx.eat(); }
      if (actions & ACTION_COOK) { const ev = cook(); events |= ev; if (sfx && (ev & EVENT_CRAFT)) sfx.craft(); }
      if (actions & ACTION_FEED) { if (feedFire() && sfx) sfx.fireLit(); }
    }
    if (p.swing > 0) p.swing -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (state.shake > 0) state.shake -= dt * 3;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    // --- hunger and health ---
    const drain = state.phase === 'night' ? PLAYER.hungerDrainNight : PLAYER.hungerDrainDay;
    p.hunger = clamp(p.hunger - drain * dt, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) {
      p.health -= PLAYER.starveDamage * dt;
    } else if (p.hunger > 60) {
      const nearFire = fireAt(p.x, p.y, FIRE.warmRadius);
      p.health = clamp(p.health + (nearFire ? PLAYER.regenNearFire : PLAYER.regenFed) * dt, 0, PLAYER.maxHealth);
    }
    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      state.score = (state.day - 1) * 100 + state.wolvesFended * WOLF.fendedPoints + state.gathered * 5;
      return EVENT_OVER;
    }

    // --- fires burn down; rain shortens them a little ---
    for (const f of state.fires) {
      f.fuel -= dt * (state.weather === 'rain' ? 1.25 : 1);
      if (f.fuel <= 0) f.lit = false;
    }
    state.fires = state.fires.filter((f) => f.fuel > -30);

    // --- bushes regrow ---
    for (const r of state.resources) {
      if (r.hitsLeft <= 0 && r.regrow > 0) {
        r.regrow -= dt;
        if (r.regrow <= 0) r.hitsLeft = GATHER[r.kind].hits;
      }
    }

    // --- wolves: spawn at night, hunt, fear firelight ---
    if (state.phase === 'night') {
      state.nightSpawnTimer -= dt;
      const want = Math.min(WOLF.spawnPerNight + (state.day - 1) * WOLF.spawnExtraPerDay, WOLF.maxAlive);
      if (state.nightSpawnTimer <= 0 && state.wolves.length < want && state.wolvesSpawnedTonight < want + 2) {
        spawnWolf();
        state.nightSpawnTimer = pickFloat(random, 4, 8);
        if (sfx && random() < 0.5) sfx.growl();
      }
    }
    for (const w of state.wolves) {
      if (w.flash > 0) w.flash -= dt;
      if (w.biteTimer > 0) w.biteTimer -= dt;
      const d = distance(w.x, w.y, p.x, p.y);
      // Daylight sends them back to the dark: they flee, and are gone once
      // far away or after a short while — none of them lingers into dusk.
      if (state.phase !== 'night') {
        const awayX = (w.x - p.x) / (d || 1);
        const awayY = (w.y - p.y) / (d || 1);
        w.x = clamp(w.x + awayX * 215 * dt, 24, FIELD.width - 24);
        w.y = clamp(w.y + awayY * 215 * dt, 24, FIELD.height - 24);
        w.phase += dt * 10;
        w.flee = (w.flee ?? 0) + dt;
        if (distance(w.x, w.y, p.x, p.y) > 700 || w.flee > 15) {
          state.wolves = state.wolves.filter((o) => o !== w);
        }
        continue;
      }
      const fire = fireAt(w.x, w.y, WOLF.fireKeepOut);
      let dirX = (p.x - w.x) / (d || 1);
      let dirY = (p.y - w.y) / (d || 1);
      if (fire) {
        // Firelight drives them off: circle the fire, never inside it.
        const fd = distance(w.x, w.y, fire.x, fire.y);
        const awayX = (w.x - fire.x) / (fd || 1);
        const awayY = (w.y - fire.y) / (fd || 1);
        const ox = dirX;
        const oy = dirY;
        dirX = awayX * 0.9 - oy * 0.4;
        dirY = awayY * 0.9 + ox * 0.4;
      }
      const speed = state.phase === 'night' ? WOLF.speedNight : WOLF.speed;
      let wx = w.x + dirX * speed * dt;
      let wy = w.y + dirY * speed * dt;
      // Walls stop them.
      for (const wall of state.walls) {
        if (Math.abs(wx - wall.x) < 26 && Math.abs(wy - wall.y) < 34) { wx = w.x; wy = w.y; break; }
      }
      w.x = clamp(wx, 24, FIELD.width - 24);
      w.y = clamp(wy, 24, FIELD.height - 24);
      w.phase += dt * 8;
      if (d < PLAYER.touchRadius + WOLF.radius && w.biteTimer <= 0) {
        w.biteTimer = WOLF.biteCooldown;
        p.health -= WOLF.bite;
        p.hurtFlash = 0.4;
        state.shake = 0.5;
        const kb = 190;
        p.x = clamp(p.x + dirX * kb * 0.09, 24, FIELD.width - 24);
        p.y = clamp(p.y + dirY * kb * 0.09, 24, FIELD.height - 24);
        burst(p.x, p.y, '#ff6b5e', 10, 120);
        events |= EVENT_HURT;
        if (sfx) sfx.hurt();
        if (p.health <= 0) {
          p.health = 0;
          state.over = true;
          state.score = (state.day - 1) * 100 + state.wolvesFended * WOLF.fendedPoints + state.gathered * 5;
          return events | EVENT_OVER;
        }
      }
    }

    // --- particles and floating text ---
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 160 * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floaters) {
      f.y -= 34 * dt;
      f.life -= dt;
    }
    state.floaters = state.floaters.filter((f) => f.life > 0);

    return events;
  }

  return {
    state,
    reset,
    step,
    tryCraft,
    eat,
    cook,
    feedFire,
    swingHatchet,
    nearestResource,
    nearestFire,
    fireAt,
    say,
    phaseAt,
  };
}
