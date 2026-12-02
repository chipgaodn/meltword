// The game's rules and state, with no drawing and no browser in it: the rounds, the
// timer, the score, the streak, the word history and the forge itself. step()
// advances one fixed step and returns what happened as bit flags, so the caller can
// react without this module knowing about screens or sound.

import {
  DRIP_SECONDS, FRESH_MULTIPLIER, LENGTH_BONUS, LETTER_VALUE, MIN_WORD,
  ROUND_GOALS, ROUND_SECONDS, ROUNDS, STREAK_MAX, STREAK_STEP,
  TIME_BONUS_PER_SECOND,
} from './config.js';
import { createTray } from './tray.js';
import { isWord } from './words.js';

export const EVENT_FORGED = 1;
export const EVENT_INVALID = 2;
export const EVENT_TOO_SHORT = 4;
export const EVENT_ROUND_CLEAR = 8;
export const EVENT_GAME_OVER = 16;
export const EVENT_DRIP = 32;

/** Score for a word of `letters` values and `length`, at the given streak. */
export function scoreWord(letterValues, length, streak) {
  const bonus = length >= 8 ? 20 : (LENGTH_BONUS[length] ?? 0);
  const multiplier = Math.min(STREAK_MAX, 1 + streak * STREAK_STEP);
  return Math.round((letterValues + bonus) * multiplier);
}

export function createGame(random) {
  const tray = createTray(random);
  const state = {
    tray,
    round: 1,
    score: 0,
    roundScore: 0,
    timeLeft: ROUND_SECONDS,
    streak: 0,
    bestStreak: 0,
    words: [], // { word, points, fresh } newest last
    lastForge: null, // { word, points, melts } for the popup
    lastDrip: null,
    message: '',
    shake: 0,
    popup: 0,
    dripTimer: DRIP_SECONDS,
    over: false,
    won: false,
    roundsCleared: 0,
  };

  function goal() {
    return ROUND_GOALS[state.round - 1];
  }

  function reset() {
    state.round = 1;
    state.score = 0;
    state.roundScore = 0;
    state.timeLeft = ROUND_SECONDS;
    state.streak = 0;
    state.bestStreak = 0;
    state.words = [];
    state.lastForge = null;
    state.lastDrip = null;
    state.message = '';
    state.shake = 0;
    state.popup = 0;
    state.dripTimer = DRIP_SECONDS;
    state.over = false;
    state.won = false;
    state.roundsCleared = 0;
    tray.deal();
  }

  function startRound() {
    state.roundScore = 0;
    state.timeLeft = ROUND_SECONDS;
    state.streak = 0;
    state.dripTimer = DRIP_SECONDS;
    state.message = `Round ${state.round}: forge ${goal()} points!`;
    tray.deal();
  }

  /** Forge the word the player has picked. Returns an EVENT_* flag. */
  function forge() {
    const word = tray.currentWord();
    if (word.length < MIN_WORD) {
      state.message = `Too short — words need ${MIN_WORD}+ letters.`;
      state.shake = 0.45;
      return EVENT_TOO_SHORT;
    }
    if (!isWord(word)) {
      state.message = `"${word}" is not in the wordbook.`;
      state.shake = 0.45;
      state.streak = 0;
      tray.clearPicked();
      return EVENT_INVALID;
    }
    const letterValues = tray.currentValue();
    const points = scoreWord(letterValues, word.length, state.streak);
    const freshUsed = tray.picked.some((index) => tray.tiles[index].fresh);
    const melts = tray.meltPicked();
    state.score += points;
    state.roundScore += points;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.words.push({ word, points, fresh: freshUsed });
    state.lastForge = { word, points, melts };
    state.popup = 1.4;
    state.message = freshUsed
      ? `"${word}" forged for ${points} — fresh letters doubled!`
      : `"${word}" forged for ${points}!`;
    if (state.roundScore >= goal()) {
      const timeBonus = Math.round(state.timeLeft * TIME_BONUS_PER_SECOND);
      state.score += timeBonus;
      state.roundsCleared += 1;
      state.message = `Round ${state.round} cleared! +${timeBonus} time bonus.`;
      return EVENT_FORGED | EVENT_ROUND_CLEAR;
    }
    return EVENT_FORGED;
  }

  /** Move to the next round, or end the game after the last one. */
  function nextRound() {
    if (state.round >= ROUNDS) {
      state.over = true;
      state.won = true;
      state.message = 'You forged every round — master of the melt!';
      return EVENT_GAME_OVER;
    }
    state.round += 1;
    startRound();
    return 0;
  }

  /** One fixed step of the round clock. Only runs while the game is being played. */
  function step(dt) {
    if (state.over) return 0;
    let events = 0;
    state.timeLeft -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.popup > 0) state.popup = Math.max(0, state.popup - dt);
    state.dripTimer -= dt;
    if (state.dripTimer <= 0) {
      state.dripTimer += DRIP_SECONDS;
      state.lastDrip = tray.drip();
      if (state.lastDrip) events |= EVENT_DRIP;
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      state.won = false;
      state.message = state.roundScore >= goal()
        ? 'Time! Round cleared on the bell.'
        : `Time! Round ${state.round} needed ${goal()} — you forged ${state.roundScore}.`;
      return events | EVENT_GAME_OVER;
    }
    return events;
  }

  reset();
  return { state, goal, reset, startRound, forge, nextRound, step };
}

// Re-export the letter values for the renderer (one import for tile faces).
export { FRESH_MULTIPLIER, LETTER_VALUE };
