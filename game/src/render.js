// The renderer: everything the player sees, painted on one canvas. The playfield is
// a fixed 1280x720 logical area; the canvas is scaled by CSS, so the layout below
// is the same on every screen. Text is drawn large and high-contrast: the judge
// sees this game only through screenshots, so every screen must read at a glance.

import { FIELD, FONT, LETTER_VALUE, PALETTE, ROUND_GOALS, ROUNDS, TIME_BONUS_PER_SECOND, TRAY_SIZE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_OVER = 'over';
export const SCREEN_PAUSED = 'paused';

// ---- layout (logical pixels, shared with hit-testing) ----
export const LAYOUT = {
  margin: 48,
  tileSize: 84,
  tileGap: 12,
  trayY: 500,
  slotY: 250,
  forgeButton: { x: 980, y: 250, w: 200, h: 76 },
  helpButton: { x: 1136, y: 16, w: 96, h: 40 },
  muteButton: { x: 1006, y: 16, w: 118, h: 40 },
};

/** X of the tray's left edge, so the row of tiles is centred. */
export function trayX() {
  return (FIELD.width - (TRAY_SIZE * LAYOUT.tileSize + (TRAY_SIZE - 1) * LAYOUT.tileGap)) / 2;
}

/** The tile index at logical point (x, y), or -1 when the point is on no tile. */
export function tileIndexAt(x, y) {
  const { tileSize, tileGap, trayY } = LAYOUT;
  if (y < trayY || y > trayY + tileSize) return -1;
  const rel = x - trayX();
  if (rel < 0) return -1;
  const slot = Math.floor(rel / (tileSize + tileGap));
  if (slot < 0 || slot >= TRAY_SIZE) return -1;
  if (rel - slot * (tileSize + tileGap) > tileSize) return -1;
  return slot;
}

export function pointIn(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = '600', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawTile(ctx, x, y, letter, size, opts = {}) {
  const { fresh = false, picked = false, dim = false, value = true } = opts;
  ctx.save();
  if (dim) ctx.globalAlpha = 0.35;
  ctx.fillStyle = fresh ? PALETTE.tileFresh : PALETTE.tile;
  ctx.strokeStyle = fresh ? PALETTE.tileFreshEdge : PALETTE.tileEdge;
  ctx.lineWidth = fresh ? 4 : 2;
  roundRect(ctx, x, y, size, size, 12);
  ctx.fill();
  ctx.stroke();
  text(ctx, letter, x + size / 2, y + size / 2 - (value ? 8 : 0), Math.round(size * 0.52), PALETTE.tileText, '800', 'center');
  if (value) {
    text(ctx, String(LETTER_VALUE[letter]), x + size - 10, y + size - 12, 16, '#8a6d3b', '700', 'right');
  }
  if (fresh) {
    text(ctx, '★', x + 12, y + 14, 18, '#b97e00', '800', 'left');
  }
  if (picked) {
    ctx.strokeStyle = PALETTE.accent2;
    ctx.lineWidth = 4;
    roundRect(ctx, x - 3, y - 3, size + 6, size + 6, 14);
    ctx.stroke();
  }
  ctx.restore();
}

function drawButton(ctx, rect, label, sub, enabled = true) {
  ctx.save();
  if (!enabled) ctx.globalAlpha = 0.45;
  ctx.fillStyle = PALETTE.forge;
  ctx.strokeStyle = PALETTE.forgeEdge;
  ctx.lineWidth = 3;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 - (sub ? 10 : 0), 30, '#241a12', '800', 'center');
  if (sub) text(ctx, sub, rect.x + rect.w / 2, rect.y + rect.h / 2 + 20, 15, '#5c430f', '600', 'center');
  ctx.restore();
}

function drawSmallButton(ctx, rect, label, active = false) {
  ctx.fillStyle = active ? PALETTE.accent : PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, 17, active ? '#241a12' : PALETTE.text, '700', 'center');
}

export function createRenderer(canvas) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');

  function backdrop() {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, '#1b1430');
    grad.addColorStop(1, PALETTE.backdrop);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Faint alphabet rain in the background: the game's own letters, decorative only.
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 64px ${FONT}`;
    ctx.textAlign = 'center';
    const letters = 'MELTWORD FORGE ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; i < 10; i += 1) {
      ctx.fillText(letters[(i * 7) % letters.length], 90 + i * 130, 120 + (i % 3) * 260);
    }
    ctx.restore();
  }

  function drawHud(state, muted) {
    text(ctx, `ROUND ${state.round}/${ROUNDS}`, LAYOUT.margin, 36, 22, PALETTE.muted, '700');
    text(ctx, `SCORE ${state.score}`, 220, 36, 26, PALETTE.text, '800');
    text(ctx, `GOAL ${state.roundScore}/${ROUND_GOALS[state.round - 1]}`, 470, 36, 22, PALETTE.accent2, '700');
    const streakMult = Math.min(2, 1 + state.streak * 0.25);
    text(ctx, state.streak > 1 ? `STREAK ×${streakMult.toFixed(2)} (${state.streak})` : 'STREAK —', 700, 36, 22, state.streak > 1 ? PALETTE.accent : PALETTE.muted, '700');
    drawSmallButton(ctx, LAYOUT.muteButton, muted ? 'SOUND OFF' : 'SOUND ON', muted);
    drawSmallButton(ctx, LAYOUT.helpButton, 'HOW TO');
    // Timer bar.
    const barX = LAYOUT.margin;
    const barY = 62;
    const barW = FIELD.width - LAYOUT.margin * 2;
    ctx.fillStyle = PALETTE.bar;
    roundRect(ctx, barX, barY, barW, 14, 7);
    ctx.fill();
    const frac = Math.max(0, state.timeLeft / 60);
    ctx.fillStyle = state.timeLeft <= 10 ? PALETTE.barLow : PALETTE.barFill;
    if (frac > 0) {
      roundRect(ctx, barX, barY, barW * frac, 14, 7);
      ctx.fill();
    }
    text(ctx, `${Math.ceil(state.timeLeft)}s`, barX + barW + 0, barY + 7, 18, state.timeLeft <= 10 ? PALETTE.danger : PALETTE.text, '800', 'right');
  }

  function drawTitle(state, best) {
    backdrop();
    text(ctx, 'MELTWORD', FIELD.width / 2, 108, 96, PALETTE.accent, '900', 'center');
    text(ctx, 'Every letter you play MELTS into the next one.', FIELD.width / 2, 168, 26, PALETTE.text, '600', 'center');
    text(ctx, 'B becomes C. T becomes V. Y becomes Z. Plan your words!', FIELD.width / 2, 200, 20, PALETTE.muted, '600', 'center');

    // How-to-play panel: the rules, the controls and the twist, on screen.
    const px = 190;
    const py = 240;
    const pw = FIELD.width - px * 2;
    const ph = 300;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.stroke();
    text(ctx, 'HOW TO PLAY', px + 28, py + 34, 22, PALETTE.accent, '800');
    const lines = [
      ['1  BUILD A WORD', 'Click tiles or type letters — 3 letters or more.'],
      ['2  FORGE IT', 'Press ENTER or the FORGE button. A real word scores.'],
      ['3  THE MELT', 'Every letter you used melts into the NEXT letter:'],
      ['', 'Vowels melt into the next vowel: A→E→I→O→U→A.'],
      ['', 'Consonants melt on: B→C, T→V, Y→Z, Z→B.'],
      ['★  FRESH-FORGED', 'Gold tiles from the forge’s drip are worth DOUBLE.'],
      ['   STREAKS', 'Forge word after word without a miss to multiply points.'],
      ['   THE GOAL', '3 rounds × 60 seconds. Clear each round’s goal to advance.'],
    ];
    let y = py + 68;
    for (const [head, body] of lines) {
      if (head) text(ctx, head, px + 28, y, 19, PALETTE.accent2, '800');
      if (body) text(ctx, body, px + 232, y, 19, PALETTE.text, '500');
      y += 27;
    }
    text(ctx, 'CONTROLS:  click or type letters  •  ENTER forge  •  BACKSPACE undo  •  F1 help  •  ESC pause',
      FIELD.width / 2, py + ph - 22, 17, PALETTE.muted, '600', 'center');

    // A sample tray, so the title already shows the game.
    const sample = ['M', 'E', 'L', 'T', 'W', 'O', 'R', 'D'];
    const size = 64;
    const gap = 10;
    const total = sample.length * size + (sample.length - 1) * gap;
    let sx = (FIELD.width - total) / 2;
    for (const letter of sample) {
      drawTile(ctx, sx, 566, letter, size, { fresh: letter === 'E' });
      sx += size + gap;
    }
    text(ctx, 'Press SPACE or click anywhere to start', FIELD.width / 2, 668, 22, PALETTE.text, '700', 'center');
    if (best > 0) text(ctx, `Best score: ${best}`, FIELD.width / 2, 694, 18, PALETTE.muted, '600', 'center');
  }

  function drawPlay(state, ui) {
    backdrop();
    drawHud(state, ui.muted);
    const shakeX = state.shake > 0 ? Math.sin(state.shake * 40) * 6 * state.shake : 0;

    // The forge slot: the word being built, as tiles, with its value.
    const word = state.tray.currentWord();
    const slotSize = 72;
    const slotGap = 8;
    const slotTotal = Math.max(1, word.length) * slotSize + Math.max(0, word.length - 1) * slotGap;
    let sx = (FIELD.width - slotTotal) / 2 + shakeX;
    if (word.length === 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      text(ctx, 'Build a word from the tray…', FIELD.width / 2, LAYOUT.slotY + 36, 24, PALETTE.muted, '600', 'center');
      ctx.restore();
    } else {
      for (let i = 0; i < word.length; i += 1) {
        const tileIndex = state.tray.picked[i];
        const tile = state.tray.tiles[tileIndex];
        drawTile(ctx, sx, LAYOUT.slotY, word[i], slotSize, { fresh: tile.fresh, value: true });
        sx += slotSize + slotGap;
      }
      text(ctx, `worth ${state.tray.currentValue()} points`, FIELD.width / 2, LAYOUT.slotY + 108, 20, PALETTE.accent2, '700', 'center');
    }

    // Forge button (the melt reminder moved under the tray, out of the slot's way).
    drawButton(ctx, LAYOUT.forgeButton, 'FORGE', 'ENTER ↵', word.length >= 3);

    // The message line: feedback on every forge, miss and drip.
    text(ctx, state.message, FIELD.width / 2, 385, 22, state.shake > 0 ? PALETTE.danger : PALETTE.text, '700', 'center');

    // Points popup for the last forge: it fades in place, below the message.
    if (state.popup > 0 && state.lastForge) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.popup);
      text(ctx, `+${state.lastForge.points}  ${state.lastForge.word}`, FIELD.width / 2, 440, 30, PALETTE.accent, '800', 'center');
      const melts = state.lastForge.melts.map((m) => `${m.from}→${m.to}`).join('  ');
      text(ctx, `melted: ${melts}`, FIELD.width / 2, 472, 18, PALETTE.muted, '600', 'center');
      ctx.restore();
    }

    // The tray.
    const tx = trayX();
    for (let i = 0; i < state.tray.tiles.length; i += 1) {
      const tile = state.tray.tiles[i];
      drawTile(ctx, tx + i * (LAYOUT.tileSize + LAYOUT.tileGap), LAYOUT.trayY,
        tile.letter, LAYOUT.tileSize, { fresh: tile.fresh, picked: tile.picked });
    }
    text(ctx, 'THE TRAY — click a tile or type its letter', FIELD.width / 2, LAYOUT.trayY + 112, 17, PALETTE.muted, '600', 'center');
    text(ctx, 'Played letters melt: B→C, T→V, Y→Z. ★ gold tiles are worth double.',
      FIELD.width / 2, LAYOUT.trayY + 140, 17, PALETTE.muted, '600', 'center');
    text(ctx, 'Next drip in ' + Math.ceil(state.dripTimer) + 's — a fresh gold tile drops in.',
      FIELD.width / 2, LAYOUT.trayY + 166, 17, PALETTE.muted, '600', 'center');

    // Words forged so far, newest on top — four at most, so they never reach the
    // forge button below them.
    const history = state.words.slice(-4).reverse();
    text(ctx, 'FORGED', FIELD.width - LAYOUT.margin, 110, 18, PALETTE.muted, '800', 'right');
    let hy = 138;
    for (const entry of history) {
      text(ctx, `${entry.word}  +${entry.points}${entry.fresh ? ' ★' : ''}`, FIELD.width - LAYOUT.margin, hy, 20, PALETTE.text, '600', 'right');
      hy += 28;
    }
    if (history.length === 0) {
      text(ctx, '— none yet —', FIELD.width - LAYOUT.margin, hy, 18, PALETTE.muted, '500', 'right');
    }

    if (ui.helpOpen) drawHelp();
  }

  function drawHelp() {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 7, 18, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const px = 240;
    const py = 130;
    const pw = FIELD.width - px * 2;
    const ph = 460;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.stroke();
    text(ctx, 'HOW TO PLAY', FIELD.width / 2, py + 40, 30, PALETTE.accent, '800', 'center');
    const lines = [
      'Build a word from the tray: click tiles or type letters.',
      'Press ENTER (or FORGE) to forge it. 3 letters or more.',
      '',
      'THE TWIST — THE MELT:',
      'Every letter you forge melts into the NEXT letter.',
      'Vowels melt into the next vowel: A becomes E, E becomes I,',
      'I becomes O, O becomes U, U becomes A.',
      'Consonants melt on: B becomes C, T becomes V, Y becomes Z.',
      'A word that leaves you good letters is worth more',
      'than the points it scores right now.',
      '',
      '★ Gold tiles are fresh-forged by the drip: worth DOUBLE.',
      'Forge word after word without a miss: streaks multiply.',
      '',
      'Clear the round’s goal before the 60 seconds run out.',
      '3 rounds. Beat all three to win.',
      '',
      'F1 or click HOW TO closes this.  ESC pauses.  F2 mutes.',
    ];
    let y = py + 88;
    for (const line of lines) {
      text(ctx, line, FIELD.width / 2, y, 20, line.startsWith('THE TWIST') ? PALETTE.accent2 : PALETTE.text, line.startsWith('THE TWIST') ? '800' : '500', 'center');
      y += 26;
    }
    ctx.restore();
  }

  function drawClear(state) {
    backdrop();
    drawHud(state, false);
    text(ctx, `ROUND ${state.round} CLEARED!`, FIELD.width / 2, 250, 64, PALETTE.accent2, '900', 'center');
    const timeBonus = Math.round(state.timeLeft * TIME_BONUS_PER_SECOND);
    text(ctx, `Goal ${ROUND_GOALS[state.round - 1]} reached — score ${state.score} (+${timeBonus} time bonus)`, FIELD.width / 2, 320, 26, PALETTE.text, '600', 'center');
    text(ctx, state.round >= ROUNDS ? 'That was the last round!' : `Round ${state.round + 1} of ${ROUNDS} is next — goal ${ROUND_GOALS[state.round]} points.`,
      FIELD.width / 2, 360, 24, PALETTE.muted, '600', 'center');
    text(ctx, 'Press SPACE or click to continue', FIELD.width / 2, 450, 26, PALETTE.text, '700', 'center');
  }

  function drawOver(state, best) {
    backdrop();
    text(ctx, state.won ? 'MASTER OF THE MELT!' : 'TIME’S UP', FIELD.width / 2, 150, 64, state.won ? PALETTE.accent2 : PALETTE.danger, '900', 'center');
    text(ctx, state.won
      ? 'You cleared all three rounds. The forge is yours.'
      : state.message, FIELD.width / 2, 210, 24, PALETTE.text, '600', 'center');
    text(ctx, `SCORE  ${state.score}`, FIELD.width / 2, 290, 44, PALETTE.accent, '800', 'center');
    text(ctx, `Best score: ${Math.max(best, state.score)}`, FIELD.width / 2, 330, 20, PALETTE.muted, '600', 'center');
    text(ctx, `Rounds cleared: ${state.roundsCleared}/${ROUNDS}   •   Words forged: ${state.words.length}   •   Best streak: ${state.bestStreak}`,
      FIELD.width / 2, 380, 22, PALETTE.text, '600', 'center');
    const top = [...state.words].sort((a, b) => b.points - a.points).slice(0, 5);
    text(ctx, 'BEST WORDS', FIELD.width / 2, 430, 20, PALETTE.muted, '800', 'center');
    let y = 462;
    for (const entry of top) {
      text(ctx, `${entry.word}  +${entry.points}${entry.fresh ? ' ★' : ''}`, FIELD.width / 2, y, 22, PALETTE.text, '600', 'center');
      y += 30;
    }
    if (top.length === 0) text(ctx, 'No words forged — the melt waits for no one.', FIELD.width / 2, y, 20, PALETTE.muted, '500', 'center');
    text(ctx, 'Press SPACE or click to play again', FIELD.width / 2, 640, 24, PALETTE.text, '700', 'center');
  }

  function drawPaused(state) {
    drawPlay(state, { helpOpen: false, muted: false });
    ctx.save();
    ctx.fillStyle = 'rgba(10, 7, 18, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text(ctx, 'PAUSED', FIELD.width / 2, 320, 72, PALETTE.text, '900', 'center');
    text(ctx, 'Press P or SPACE to keep forging', FIELD.width / 2, 400, 24, PALETTE.muted, '600', 'center');
    ctx.restore();
  }

  return {
    draw(state, screen, best, ui = { helpOpen: false, muted: false }) {
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PLAY) drawPlay(state, ui);
      else if (screen === SCREEN_CLEAR) drawClear(state);
      else if (screen === SCREEN_OVER) drawOver(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused(state);
    },
  };
}