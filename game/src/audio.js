// Tiny WebAudio sounds, made from oscillators: no audio files to ship. The context
// is created lazily on the first user gesture (browsers block sound before one),
// and every call is safe when sound is off or unavailable.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** A short tone: `freq` in Hz, `seconds` long, `type` an oscillator shape. */
  function blip(freq, seconds, type = 'sine', volume = 0.08) {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    try {
      if (audio.state === 'suspended') void audio.resume();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = type;
      oscillator.frequency.value = freq;
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + seconds);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    /** Toggle sound on and off; returns the new muted state. */
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    pick() { blip(660, 0.06, 'triangle', 0.05); },
    unpick() { blip(440, 0.05, 'triangle', 0.04); },
    forge() { blip(523, 0.09, 'sine'); setTimeout(() => blip(784, 0.14, 'sine'), 70); },
    invalid() { blip(180, 0.18, 'sawtooth', 0.05); },
    drip() { blip(988, 0.08, 'sine', 0.04); },
    clear() {
      blip(523, 0.1, 'sine');
      setTimeout(() => blip(659, 0.1, 'sine'), 90);
      setTimeout(() => blip(784, 0.18, 'sine'), 180);
    },
    over() { blip(392, 0.2, 'sine'); setTimeout(() => blip(262, 0.3, 'sine'), 160); },
  };
}
