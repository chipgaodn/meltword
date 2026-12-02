// Keyboard and pointer input. One-shot presses (forge, unpick, help, pause) are
// queued as bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. Typed letters are queued in order, and pointer
// clicks are queued with their logical coordinates; the loop maps a click to a tile.

export const ACTION_FORGE = 1;
export const ACTION_UNPICK = 2;
export const ACTION_HELP = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;
export const ACTION_MUTE = 32;

const FORGE = new Set(['Space', 'Enter']);
const UNPICK = new Set(['Backspace']);
// Help, pause and mute are function/escape keys on purpose: every letter key types
// a letter into the word, so no letter may also be a hotkey (typing HIGH must
// never open the help panel).
const HELP = new Set(['F1']);
const PAUSE = new Set(['Escape']);
const MUTE = new Set(['F2']);

export function createInput(canvas) {
  let actions = 0;
  const letters = [];
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    if (FORGE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_FORGE;
    } else if (UNPICK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_UNPICK;
    } else if (HELP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_HELP;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (/^Key[A-Z]$/.test(event.code)) {
      if (!event.repeat) letters.push(event.code.slice(3));
    } else {
      return;
    }
    event.preventDefault();
  });

  // Clicks carry logical coordinates (the canvas is scaled to the window, so the
  // click is mapped back into the 1280x720 field before it is queued).
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    clicks.push({ x, y });
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Typed letters since the last call, in order. */
    takeLetters() {
      return letters.splice(0, letters.length);
    },
    /** Pointer clicks since the last call, as { x, y } in logical coordinates. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
