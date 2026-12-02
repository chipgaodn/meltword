// The screenshot scenes behind ?shot=start|play|late|end. Each one plays the real
// rules forward from a fresh game for a fixed time, steered by a simple autopilot
// (look through the wordbook for the best word the tray can spell, forge it, and
// keep going), so the frame is what a short game really looks like and the same
// seed always gives the same frame.

import { FRESH_MULTIPLIER, LETTER_VALUE, MIN_WORD, STEP } from './config.js';
import { EVENT_GAME_OVER, EVENT_ROUND_CLEAR, scoreWord } from './round.js';
import { WORDS } from './words.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 25;
const LATE_ROUND_SECONDS = 12;
const END_LIMIT_SECONDS = 600;
/** Seconds of simulated play between two forges: the pilot is unhurried. */
const FORGE_EVERY_SECONDS = 1.5;

/** The best-scoring word the tray can spell right now, or null when there is none. */
function bestWord(game) {
  const { tray, streak } = game.state;
  let best = null;
  let bestPoints = 0;
  for (const word of WORDS) {
    if (word.length < MIN_WORD || word.length > 12) continue;
    // Value the word from the tiles it would actually use; null when the tray
    // cannot spell it. Fresh-forged tiles count double their letter value.
    const used = new Set();
    let value = 0;
    let spells = true;
    for (const letter of word) {
      let found = false;
      for (let i = 0; i < tray.tiles.length; i += 1) {
        const tile = tray.tiles[i];
        if (used.has(i) || tile.picked || tile.letter !== letter) continue;
        used.add(i);
        value += LETTER_VALUE[letter] * (tile.fresh ? FRESH_MULTIPLIER : 1);
        found = true;
        break;
      }
      if (!found) { spells = false; break; }
    }
    if (!spells) continue;
    const points = scoreWord(value, word.length, streak);
    if (points > bestPoints) {
      bestPoints = points;
      best = word;
    }
  }
  return best;
}

/** Forge the autopilot's best word, if the tray holds one. */
function autopilotForge(game) {
  const word = bestWord(game);
  if (word === null) return 0;
  for (const letter of word) game.state.tray.pickLetter(letter);
  return game.forge();
}

/**
 * Play forward for `seconds` of game time, forging about once a second and a half.
 * Returns true when the game ended while playing.
 */
function playForward(game, seconds) {
  const steps = Math.round(seconds / STEP);
  let sinceForge = FORGE_EVERY_SECONDS;
  for (let i = 0; i < steps; i += 1) {
    if (game.state.over) return true;
    const events = game.step(STEP);
    if (events & EVENT_GAME_OVER) return true;
    sinceForge += STEP;
    if (sinceForge >= FORGE_EVERY_SECONDS) {
      sinceForge = 0;
      const forged = autopilotForge(game);
      if (forged & EVENT_ROUND_CLEAR) {
        const next = game.nextRound();
        if (next & EVENT_GAME_OVER) return true;
      }
    }
  }
  return game.state.over;
}

/**
 * Set `game` to the named scene (start, play, late or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, game) {
  game.reset();
  if (name !== 'play' && name !== 'late' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playForward(game, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: game.state.score };
  }
  if (name === 'late') {
    // Clear rounds 1 and 2 for real, then play well into round 3.
    for (let round = 1; round <= 2; round += 1) {
      let guard = 0;
      while (!game.state.over && game.state.round === round && guard < 6000) {
        playForward(game, 2);
        guard += 1;
      }
      if (game.state.over) break;
    }
    if (!game.state.over) playForward(game, LATE_ROUND_SECONDS);
    return { screen: game.state.over ? SCREEN_OVER : SCREEN_PLAY, best: game.state.score };
  }
  // end: play the whole game out, however long the rounds take.
  playForward(game, END_LIMIT_SECONDS);
  return { screen: SCREEN_OVER, best: game.state.score };
}
