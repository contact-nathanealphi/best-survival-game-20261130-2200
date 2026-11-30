// Keyboard and mouse, read fresh every frame. Movement keys are WASD or the
// arrow keys; the mouse aims the hatchet swing and clicks to swing. Number
// keys craft, Q eats, F cooks at a campfire, E feeds a campfire wood, M mutes,
// P or Escape pauses, R restarts after the end, Space or Enter confirms.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_COOK = 8;
export const ACTION_FEED = 16;
export const ACTION_MUTE = 32;
export const ACTION_CRAFT_FIRE = 64;
export const ACTION_CRAFT_TORCH = 128;
export const ACTION_CRAFT_WALL = 256;
export const ACTION_RESTART = 512;
export const ACTION_SWING = 1024;
export const ACTION_CRAFT_PANEL = 2048;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyQ: ACTION_EAT,
  KeyF: ACTION_COOK,
  KeyE: ACTION_FEED,
  KeyM: ACTION_MUTE,
  KeyC: ACTION_CRAFT_PANEL,
  Digit1: ACTION_CRAFT_FIRE,
  Digit2: ACTION_CRAFT_TORCH,
  Digit3: ACTION_CRAFT_WALL,
  KeyR: ACTION_RESTART,
};

export function createInput(canvas) {
  const keys = new Set();
  const queue = [];
  let mouseX = 0;
  let mouseY = 0;
  let swingQueued = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action !== undefined) {
      queue.push(action);
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    swingQueued = true;
  }

  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  function axis(neg, pos) {
    return (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
  }

  return {
    /** Normalised movement direction for this frame. */
    direction() {
      const x = axis('KeyA', 'KeyD') + axis('ArrowLeft', 'ArrowRight');
      const y = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown');
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** Mouse position in canvas (CSS) pixels. */
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** One-shot actions pressed since the last read, plus a swing if clicked. */
    takeActions() {
      let actions = 0;
      while (queue.length > 0) actions |= queue.shift();
      if (swingQueued) {
        swingQueued = false;
        actions |= ACTION_SWING;
      }
      return actions;
    },
    /** True while the player holds a swing key (Space also swings in play). */
    swingHeld() {
      return keys.has('Space');
    },
  };
}
