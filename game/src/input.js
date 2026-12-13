// Keyboard input for a turn-based roguelike. One keypress is one turn.
// Held keys give nothing (repeats are ignored); one-shot presses (start,
// pause) are queued as bit flags. H enters shove-aim: the next direction
// key is the shove's direction. `press(code)` feeds a code through the same
// handler, so headless tests drive exactly what a player drives.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

// Movement is arrows + W/A/D: S is STRIKE, so "down" is ArrowDown only.
const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const GEAR_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8']);

export function createInput(target) {
  let actions = 0;
  let turns = [];
  let shoveAim = false;

  function handleCode(code, repeat) {
    if (repeat) return;
    if (CONFIRM.has(code)) {
      actions |= ACTION_CONFIRM;
      return;
    }
    if (PAUSE.has(code)) {
      if (shoveAim) shoveAim = false;
      else actions |= ACTION_PAUSE;
      return;
    }
    if (shoveAim) {
      const dir = MOVE_KEYS[code];
      shoveAim = false;
      if (dir) turns.push({ type: 'shove', dx: dir[0], dy: dir[1] });
      return;
    }
    const dir = MOVE_KEYS[code];
    if (dir) {
      turns.push({ type: 'move', dx: dir[0], dy: dir[1] });
      return;
    }
    if (code === 'KeyS') {
      turns.push({ type: 'strike' });
      return;
    }
    if (code === 'KeyH') {
      shoveAim = true;
      return;
    }
    if (code === 'KeyG') {
      turns.push({ type: 'guard' });
      return;
    }
    if (code === 'KeyL') {
      turns.push({ type: 'hearken' });
      return;
    }
    if (code === 'Period' || code === 'Space') {
      turns.push({ type: 'wait' });
      return;
    }
    if (GEAR_KEYS.has(code)) {
      turns.push({ type: 'gear', key: code.slice(-1) });
    }
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || CONFIRM.has(event.code) || PAUSE.has(event.code)
      || GEAR_KEYS.has(event.code) || ['KeyS', 'KeyH', 'KeyG', 'KeyL', 'Period'].includes(event.code)) {
      event.preventDefault();
    }
    handleCode(event.code, event.repeat);
  });
  window.addEventListener('blur', () => {
    shoveAim = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** One-shot screen presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The queued turn actions since the last call, in order. */
    takeTurns() {
      const taken = turns;
      turns = [];
      return taken;
    },
    /** Feed a key code through the same handler as a real keypress. */
    press(code) {
      handleCode(code, false);
    },
    /** True while the next direction key is a shove's direction. */
    get shoveAim() {
      return shoveAim;
    },
  };
}
