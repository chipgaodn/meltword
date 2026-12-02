// The letter tray: the row of tiles the player builds words from. A tile holds one
// letter, whether the forge's drip just made it fresh-forged (worth double) and
// whether it is picked into the word being built. The tray never refills by
// dealing new tiles: letters change only by melting and by the forge's drip.

import { LETTER_BAG, LETTER_VALUE, TRAY_SIZE } from './config.js';
import { pick } from './random.js';

const VOWELS = 'AEIOU';
const CONSONANTS = 'BCDFGHJKLMNPQRSTVWXYZ';

/**
 * What `letter` melts into when it is forged. A vowel melts into the next vowel
 * (A→E→I→O→U→A) and a consonant into the next consonant (B→C, T→V, Y→Z, Z→B),
 * so the tray's vowel count never changes and the game can never stall for want
 * of a vowel — or of a consonant.
 */
export function nextLetter(letter) {
  const vowelAt = VOWELS.indexOf(letter);
  if (vowelAt >= 0) return VOWELS[(vowelAt + 1) % VOWELS.length];
  const consonantAt = CONSONANTS.indexOf(letter);
  return CONSONANTS[(consonantAt + 1) % CONSONANTS.length];
}

/** Draw one letter from the bag. */
export function drawLetter(random) {
  return pick(random, LETTER_BAG);
}

export function createTray(random) {
  const tiles = [];
  for (let index = 0; index < TRAY_SIZE; index += 1) {
    tiles.push({ letter: drawLetter(random), fresh: false, picked: false });
  }
  // The word being built, as tile indexes in the order they were picked.
  const picked = [];

  function deal() {
    for (const tile of tiles) {
      tile.letter = drawLetter(random);
      tile.fresh = false;
      tile.picked = false;
    }
    picked.length = 0;
  }

  /** Pick the tile at `index` into the word, if it is free. */
  function pickTile(index) {
    const tile = tiles[index];
    if (!tile || tile.picked) return false;
    tile.picked = true;
    picked.push(index);
    return true;
  }

  /** Pick the first free tile showing `letter` (keyboard play). */
  function pickLetter(letter) {
    for (let index = 0; index < tiles.length; index += 1) {
      if (!tiles[index].picked && tiles[index].letter === letter) return pickTile(index);
    }
    return false;
  }

  /** Take the last picked tile back out of the word. */
  function unpickLast() {
    const index = picked.pop();
    if (index === undefined) return false;
    tiles[index].picked = false;
    return true;
  }

  /** Clear the word being built, putting every picked tile back. */
  function clearPicked() {
    while (unpickLast()) { /* empty */ }
  }

  /** The word the picked tiles spell, in pick order. */
  function currentWord() {
    return picked.map((index) => tiles[index].letter).join('');
  }

  /** The value of the word being built, with fresh-forged letters doubled. */
  function currentValue() {
    let total = 0;
    for (const index of picked) {
      const tile = tiles[index];
      total += LETTER_VALUE[tile.letter] * (tile.fresh ? 2 : 1);
    }
    return total;
  }

  /**
   * Melt every picked tile: its letter becomes the next letter of the alphabet.
   * The new letter is ordinary, not fresh: only the forge's drip makes a tile
   * fresh-forged. Returns the list of melts, each { from, to, index }, for the
   * renderer to show.
   */
  function meltPicked() {
    const melts = [];
    for (const index of picked) {
      const tile = tiles[index];
      const from = tile.letter;
      tile.letter = nextLetter(from);
      tile.fresh = false;
      tile.picked = false;
      melts.push({ from, to: tile.letter, index });
    }
    picked.length = 0;
    return melts;
  }

  /**
   * The forge drips one new letter into the tray: a random tile that is not picked
   * and not fresh is replaced by a fresh draw, marked fresh-forged.
   */
  function drip() {
    const candidates = [];
    for (let index = 0; index < tiles.length; index += 1) {
      if (!tiles[index].picked && !tiles[index].fresh) candidates.push(index);
    }
    if (candidates.length === 0) return null;
    const index = candidates[Math.floor(random() * candidates.length)];
    const from = tiles[index].letter;
    tiles[index].letter = drawLetter(random);
    tiles[index].fresh = true;
    return { from, to: tiles[index].letter, index };
  }

  return {
    tiles, picked,
    deal, pickTile, pickLetter, unpickLast, clearPicked,
    currentWord, currentValue, meltPicked, drip,
  };
}
