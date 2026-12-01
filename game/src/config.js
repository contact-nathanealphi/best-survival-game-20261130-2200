// Every tuning number and colour for Emberholt in one place. The world is a
// fixed 2560x1600 mossy valley; the renderer shows a 1280x720 window of it
// through a camera that follows Wren, so no rule here depends on screen size.

export const FIELD = { width: 2560, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One full day: daylight, dusk, night, then dawn. Survive to the dawn of day 6. */
export const DAY = {
  length: 150,
  dayEnd: 85,
  duskEnd: 100,
  nightEnd: 140,
  winDay: 6,
};

/** Wren, the hearth-keeper. */
export const PLAYER = {
  radius: 16,
  speed: 235,
  swingReach: 74,
  swingArc: 1.9,
  swingTime: 0.28,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrainDay: 0.32,
  hungerDrainNight: 0.5,
  starveDamage: 2.5,
  regenNearFire: 1.6,
  regenFed: 0.8,
  touchRadius: 26,
};

/** What each thing in the valley gives, and how many swings it takes. */
export const GATHER = {
  pine: { hits: 3, give: { wood: 2 }, label: 'Wood' },
  rock: { hits: 3, give: { stone: 2 }, label: 'Stone' },
  berryBush: { hits: 1, give: { berry: 3 }, label: 'Berries', regrow: 45 },
  fiberShrub: { hits: 1, give: { fiber: 2 }, label: 'Fiber', regrow: 40 },
};

/** Crafting recipes: key, cost, and what it builds. */
export const RECIPES = {
  campfire: { key: '1', cost: { wood: 5, stone: 3 }, label: 'Campfire', hint: '1 Campfire · 5 wood 3 stone' },
  torch: { key: '2', cost: { wood: 2, fiber: 1 }, label: 'Torch', hint: '2 Torch · 2 wood 1 fiber' },
  palisade: { key: '3', cost: { wood: 6 }, label: 'Palisade', hint: '3 Palisade · 6 wood' },
};

export const COOK = { cost: { berry: 2 }, hunger: 55, label: 'Cooked meal' };
export const EAT = { berry: 14, meal: 55 };

/** A campfire burns this long; feeding it wood adds this many seconds. */
export const FIRE = { burnTime: 150, feedTime: 40, lightRadius: 230, warmRadius: 200 };

export const TORCH_LIGHT = 175;
export const PLAYER_LIGHT = 95;

/** Duskmaws, the shade-wolves that hunt after dark. */
export const WOLF = {
  radius: 15,
  speed: 150,
  speedNight: 175,
  health: 3,
  bite: 12,
  biteCooldown: 1.1,
  spawnPerNight: 2,
  spawnExtraPerDay: 1,
  maxAlive: 6,
  fireKeepOut: 235,
  fendedPoints: 15,
};

export const WORLD_GEN = {
  pines: 46,
  rocks: 22,
  berryBushes: 18,
  fiberShrubs: 20,
  clearingRadius: 125,
};

export const WEATHER = {
  rainChancePerSecond: 0.004,
  rainMin: 18,
  rainMax: 40,
};

export const PALETTE = {
  skyDay: ['#7ec8e3', '#bfe6f2'],
  skyDusk: ['#e8875a', '#7a4a72'],
  skyNight: ['#0b1026', '#1c2547'],
  skyDawn: ['#f2b880', '#c98bb0'],
  groundDay: '#63914e',
  groundNight: '#33482f',
  groundDawn: '#6d9455',
  mossLight: '#7fae62',
  mossDark: '#4a7038',
  dirt: '#8a6b46',
  pine: '#2f6b34',
  pineDark: '#1e4a24',
  trunk: '#6b4a2f',
  rock: '#8d9299',
  rockDark: '#6a6e75',
  berry: '#c94f6d',
  fiber: '#c9b458',
  playerCloak: '#b8452e',
  playerHood: '#7e2f1e',
  playerSkin: '#e8c39a',
  wolf: '#2e2a3f',
  wolfRim: '#8d7fb8',
  wolfEye: '#ffd166',
  fireCore: '#ffd166',
  fireMid: '#f4842c',
  fireEdge: '#c93b1e',
  panel: 'rgba(46, 34, 22, 0.88)',
  panelEdge: '#d9b380',
  text: '#f5ead2',
  muted: '#cbb693',
  danger: '#ff6b5e',
  good: '#9be15d',
  barHealth: '#e5534b',
  barHunger: '#f2a541',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export const BEST_KEY = 'emberholt.best';
export const DAYS_TO_WIN = 6;
