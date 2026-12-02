// Boot and the one loop: input is read every frame, the game advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between five screens: title, play, round clear,
// paused and game over, with a how-to overlay on top of play.
//
// ?seed=N fixes the tray and the drips. ?shot=start|play|late|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, EVENT_FORGED, EVENT_GAME_OVER, EVENT_INVALID, EVENT_ROUND_CLEAR, EVENT_TOO_SHORT } from './round.js';
import { ACTION_CONFIRM, ACTION_FORGE, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_UNPICK, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, LAYOUT, pointIn, SCREEN_CLEAR, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, tileIndexAt } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game.state, scene.screen, scene.best, { helpOpen: false, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let helpOpen = false;
  let accumulator = 0;
  let last = performance.now();

  // A handle for automated play-testing (and for curious players): the live game
  // state and the current screen. It changes nothing about the game itself.
  window.__meltword = { game, getScreen: () => screen };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each forge.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    game.reset();
    helpOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Three rounds, sixty seconds each. Forge the goal to clear a round.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (game.state.score > best) {
      best = game.state.score;
      saveBest(best);
    }
    announce(game.state.won
      ? `Master of the melt! Score ${game.state.score}.`
      : `Time up. Score ${game.state.score}. Best ${best}.`);
  }

  function forgeWord() {
    const events = game.forge();
    if (events & EVENT_FORGED) {
      audio.forge();
      announce(game.state.message);
      if (events & EVENT_ROUND_CLEAR) {
        audio.clear();
        screen = SCREEN_CLEAR;
        announce(game.state.message);
      }
    } else if (events & EVENT_INVALID) {
      audio.invalid();
      announce(game.state.message);
    } else if (events & EVENT_TOO_SHORT) {
      announce(game.state.message);
    }
  }

  /** A click at logical (x, y) while playing: tiles, the forge button, help, mute. */
  function handleClick(x, y) {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen === SCREEN_CLEAR) {
      const events = game.nextRound();
      if (events & EVENT_GAME_OVER) endGame();
      else {
        screen = SCREEN_PLAY;
        announce(`Round ${game.state.round}. Goal ${game.goal()} points.`);
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (pointIn(LAYOUT.helpButton, x, y)) {
      helpOpen = !helpOpen;
      return;
    }
    if (pointIn(LAYOUT.muteButton, x, y)) {
      audio.toggleMute();
      return;
    }
    if (helpOpen) {
      helpOpen = false;
      return;
    }
    const tile = tileIndexAt(x, y);
    if (tile >= 0) {
      if (game.state.tray.pickTile(tile)) audio.pick();
      return;
    }
    if (pointIn(LAYOUT.forgeButton, x, y)) forgeWord();
  }

  function handleActions() {
    const actions = input.takeActions();
    for (const letter of input.takeLetters()) {
      if (screen === SCREEN_PLAY && !helpOpen && game.state.tray.pickLetter(letter)) audio.pick();
    }
    for (const click of input.takeClicks()) handleClick(click.x, click.y);
    if (actions & ACTION_HELP && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      helpOpen = !helpOpen;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_MUTE) audio.toggleMute();
    // One press must never both forge and confirm: if this frame's forge moved
    // the game to the round-clear screen, the same press does not advance past it.
    let screenChangedByForge = false;
    if (actions & ACTION_FORGE && screen === SCREEN_PLAY && !helpOpen) {
      const before = screen;
      forgeWord();
      screenChangedByForge = screen !== before;
    }
    if (actions & ACTION_UNPICK && screen === SCREEN_PLAY && !helpOpen) {
      if (game.state.tray.unpickLast()) audio.unpick();
    }
    // Space and Enter both forge while playing and confirm everywhere else.
    if (actions & (ACTION_FORGE | ACTION_CONFIRM) && !screenChangedByForge) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_CLEAR) {
        const events = game.nextRound();
        if (events & EVENT_GAME_OVER) endGame();
        else {
          screen = SCREEN_PLAY;
          announce(`Round ${game.state.round}. Goal ${game.goal()} points.`);
        }
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY || helpOpen) return;
    const events = game.step(STEP);
    if (events & EVENT_GAME_OVER) {
      audio.over();
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(game.state, screen, best, { helpOpen, muted: audio.muted });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Meltword. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
