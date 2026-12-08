// Comet Lane — all sounds are synthesized here with WebAudio: short oscillator
// blips, no audio files, nothing fetched. The context is created on the first
// user gesture; if audio is unavailable every call is a silent no-op.

export function createAudio() {
  let context = null;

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

  /** One blip: a sine or square wave sliding from `fromHz` to `toHz`. */
  function blip(fromHz, toHz, seconds, type, gainValue) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(fromHz, ctx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), ctx.currentTime + seconds);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + seconds + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  const sounds = {
    bumper() {
      blip(880, 1320, 0.09, 'sine', 0.12);
    },
    target() {
      blip(660, 660, 0.07, 'square', 0.06);
    },
    lane() {
      blip(520, 780, 0.08, 'sine', 0.08);
    },
    ramp() {
      blip(440, 880, 0.16, 'sine', 0.1);
      setTimeout(() => blip(660, 1320, 0.16, 'sine', 0.08), 70);
    },
    sling() {
      blip(300, 200, 0.06, 'square', 0.05);
    },
    flip() {
      blip(220, 180, 0.04, 'square', 0.04);
    },
    launch() {
      blip(180, 720, 0.25, 'sawtooth', 0.05);
    },
    drain() {
      blip(320, 90, 0.4, 'sawtooth', 0.07);
    },
    saved() {
      blip(523, 784, 0.15, 'sine', 0.1);
    },
    bonus() {
      [523, 659, 784, 1046].forEach((hz, i) => setTimeout(() => blip(hz, hz, 0.12, 'sine', 0.09), i * 80));
    },
    over() {
      [392, 330, 262, 196].forEach((hz, i) => setTimeout(() => blip(hz, hz * 0.9, 0.22, 'triangle', 0.09), i * 160));
    },
  };

  return {
    /** Play one named sound; unknown names and audio failures are ignored. */
    play(name) {
      if (sounds[name]) sounds[name]();
    },
    /** Unlock the context from a user gesture (call on pointerdown/keydown). */
    unlock() {
      ensure();
    },
  };
}
