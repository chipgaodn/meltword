// MELTWORD — every tuning number, colour and rule constant in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many letter tiles sit in the tray. */
export const TRAY_SIZE = 12;

/** A word must be at least this long to forge. */
export const MIN_WORD = 3;

/** Seconds in one round, and how many rounds a full game has. */
export const ROUND_SECONDS = 60;
export const ROUNDS = 3;

/** The score a round must reach to clear it. */
export const ROUND_GOALS = [100, 170, 250];

/** Seconds left at a round clear pay this many bonus points each. */
export const TIME_BONUS_PER_SECOND = 2;

/** Letter values, by how rare the letter is (Scrabble-like, tuned for the melt). */
export const LETTER_VALUE = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

/** Extra points for the word's length, on top of the letters' values. */
export const LENGTH_BONUS = { 3: 0, 4: 2, 5: 5, 6: 9, 7: 14, 8: 20 };

/** A fresh-forged letter (born from a melt) is worth this many times its value. */
export const FRESH_MULTIPLIER = 2;

/** Each forged word in a row without a miss raises the streak by one; the score
 *  multiplier is 1 + streak * STREAK_STEP, capped at STREAK_MAX. */
export const STREAK_STEP = 0.25;
export const STREAK_MAX = 2;

/** How often a fresh letter drips into the tray on its own (seconds). */
export const DRIP_SECONDS = 12;

/** How the tray is dealt: a letter's weight in the bag it is drawn from. */
export const LETTER_BAG =
  'AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHIIIIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUUVVWWXYYZ';

/** Seconds a forged word's points float on screen, and a bad word shakes. */
export const POPUP_SECONDS = 1.4;
export const SHAKE_SECONDS = 0.45;

export const PALETTE = {
  backdrop: '#14101f',
  panel: '#221b33',
  panelEdge: '#3d3157',
  tray: '#1d1729',
  tile: '#f7ead1',
  tileEdge: '#c9a86a',
  tileText: '#241a12',
  tileFresh: '#ffe9a8',
  tileFreshEdge: '#ffb02e',
  tileUsed: '#4a3f5e',
  text: '#f4efe6',
  muted: '#a89ec2',
  accent: '#ffb02e',
  accent2: '#7fe0c3',
  danger: '#ff6b6b',
  forge: '#ff9f1c',
  forgeEdge: '#ffd166',
  bar: '#3d3157',
  barFill: '#7fe0c3',
  barLow: '#ff6b6b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'meltword.best';
