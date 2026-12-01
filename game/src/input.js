// Keyboard and mouse input for the warden: WASD or arrows steer, the mouse
// aims, holding the mouse button (or J) fires, SPACE or SHIFT dashes, E or
// right-click spends a blast charm. One-shot presses (dash, bomb, start,
// pause, restart, mute) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.
import { FIELD, fitView } from './config.js';

export const ACTION_DASH = 1;
export const ACTION_BOMB = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_RESTART = 16;
export const ACTION_MUTE = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const DASH = new Set(['Space', 'ShiftLeft', 'ShiftRight']);
const BOMB = new Set(['KeyE', 'KeyQ']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const FIRE_KEY = new Set(['KeyJ', 'KeyZ']);

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, fireKey: false };
  let actions = 0;
  let mouseDown = false;
  const aim = { x: FIELD.width / 2, y: FIELD.height / 2 - 120 };

  function toLogical(clientX, clientY) {
    const view = fitView(window.innerWidth, window.innerHeight);
    aim.x = (clientX - view.x) / view.scale;
    aim.y = (clientY - view.y) / view.scale;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (FIRE_KEY.has(event.code)) held.fireKey = true;
    else if (!event.repeat && DASH.has(event.code)) actions |= ACTION_DASH;
    else if (!event.repeat && BOMB.has(event.code)) actions |= ACTION_BOMB;
    else if (!event.repeat && CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (!event.repeat && PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (!event.repeat && RESTART.has(event.code)) actions |= ACTION_RESTART;
    else if (!event.repeat && MUTE.has(event.code)) actions |= ACTION_MUTE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (FIRE_KEY.has(event.code)) held.fireKey = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.fireKey = false;
    mouseDown = false;
  });
  window.addEventListener('mousemove', (event) => toLogical(event.clientX, event.clientY));
  canvas.addEventListener('mousedown', (event) => {
    toLogical(event.clientX, event.clientY);
    if (event.button === 0) {
      mouseDown = true;
      actions |= ACTION_CONFIRM;
    } else if (event.button === 2) {
      actions |= ACTION_BOMB;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** The steering and aiming state for one simulation step. */
  function poll() {
    const taken = actions;
    actions = 0;
    return {
      mx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
      my: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      aimX: aim.x,
      aimY: aim.y,
      firing: mouseDown || held.fireKey,
      dash: (taken & ACTION_DASH) !== 0,
      bomb: (taken & ACTION_BOMB) !== 0,
      confirm: (taken & ACTION_CONFIRM) !== 0,
      pause: (taken & ACTION_PAUSE) !== 0,
      restart: (taken & ACTION_RESTART) !== 0,
      mute: (taken & ACTION_MUTE) !== 0,
    };
  }

  return { poll };
}
