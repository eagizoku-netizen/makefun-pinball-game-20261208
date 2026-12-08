// Comet Lane — keyboard and pointer input. Held keys drive the flippers and the
// plunger; one-shot presses (start, restart, pause) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost or counted
// twice. Pointer presses on the left or right half of the table fire the matching
// flipper; pressing in the plunger lane charges the plunger.
//
// Space is both the confirm key and a plunger key, so the press that starts
// the game would also start charging the plunger: a quick tap would fire a
// weak launch and waste the first ball's saver. The loop therefore calls
// disarmPlunger() whenever a game starts; the plunger then stays dead until
// every plunger key and pointer from that press has been released.

export const ACTION_CONFIRM = 1;
export const ACTION_RESTART = 2;
export const ACTION_PAUSE = 4;

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyZ', 'ShiftLeft']);
const RIGHT_KEYS = new Set(['ArrowRight', 'Slash', 'ShiftRight']);
const PLUNGER_KEYS = new Set(['Space', 'ArrowDown']);
const CONFIRM_KEYS = new Set(['Space', 'Enter']);
const RESTART_KEYS = new Set(['KeyR']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const held = { left: false, right: false, plunger: false };
  let actions = 0;
  const pointers = new Map();
  // Which plunger sources are physically down right now: the key codes held
  // (Space / ArrowDown) and how many pointers are down in the plunger lane.
  // The plunger is live only while at least one source is down.
  const plungerKeys = new Set();
  let plungerPointers = 0;
  // True after disarmPlunger() until every plunger source has been released:
  // the press that started the game must not charge the plunger.
  let plungerSuppressed = false;

  function refreshPlunger() {
    held.plunger = (plungerKeys.size > 0 || plungerPointers > 0) && !plungerSuppressed;
  }

  function maybeClearSuppression() {
    if (plungerSuppressed && plungerKeys.size === 0 && plungerPointers === 0) {
      plungerSuppressed = false;
    }
    refreshPlunger();
  }

  function logicalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  // Held keys and one-shot presses are independent: Space both holds the plunger
  // and confirms (so it starts the game from the title screen). The plunger
  // half of that press is consumed by disarmPlunger() at the start, so the
  // game waits in serve with no charge until the key is released and pressed
  // again.
  window.addEventListener('keydown', (event) => {
    let handled = false;
    if (LEFT_KEYS.has(event.code)) {
      held.left = true;
      handled = true;
    }
    if (RIGHT_KEYS.has(event.code)) {
      held.right = true;
      handled = true;
    }
    if (PLUNGER_KEYS.has(event.code)) {
      plungerKeys.add(event.code);
      refreshPlunger();
      handled = true;
    }
    if (CONFIRM_KEYS.has(event.code) && !event.repeat) {
      actions |= ACTION_CONFIRM;
      handled = true;
    }
    if (RESTART_KEYS.has(event.code) && !event.repeat) {
      actions |= ACTION_RESTART;
      handled = true;
    }
    if (PAUSE_KEYS.has(event.code) && !event.repeat) {
      actions |= ACTION_PAUSE;
      handled = true;
    }
    if (handled) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT_KEYS.has(event.code)) held.left = false;
    else if (RIGHT_KEYS.has(event.code)) held.right = false;
    else if (PLUNGER_KEYS.has(event.code)) {
      plungerKeys.delete(event.code);
      maybeClearSuppression();
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.left = false;
    held.right = false;
    plungerKeys.clear();
    plungerPointers = 0;
    plungerSuppressed = false;
    refreshPlunger();
    pointers.clear();
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = logicalPoint(event);
    // In the plunger lane the pointer charges the plunger; elsewhere it fires a flipper.
    const zone = point.x > 880 ? 'plunger' : point.x < 640 ? 'left' : 'right';
    pointers.set(event.pointerId, zone);
    if (zone === 'left') held.left = true;
    else if (zone === 'right') held.right = true;
    else {
      plungerPointers += 1;
      refreshPlunger();
    }
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  function releasePointer(event) {
    const zone = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (!zone) return;
    if (zone === 'left' && ![...pointers.values()].includes('left')) held.left = false;
    if (zone === 'right' && ![...pointers.values()].includes('right')) held.right = false;
    if (zone === 'plunger') {
      plungerPointers = Math.max(0, plungerPointers - 1);
      maybeClearSuppression();
    }
  }
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  return {
    /** The held controls the game reads every step. */
    controls() {
      return { left: held.left, right: held.right, plunger: held.plunger };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /**
     * Consume the plunger press that started the game: while a plunger key
     * or pointer from that press is still down, controls().plunger stays
     * false, so the serve waits with no charge. The plunger comes back the
     * moment every plunger source has been released. A no-op when nothing
     * plunger-related is held (e.g. the game was started with Enter or R).
     */
    disarmPlunger() {
      if (plungerKeys.size > 0 || plungerPointers > 0) plungerSuppressed = true;
      refreshPlunger();
    },
  };
}
