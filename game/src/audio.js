// Every sound in the game is synthesised here with Web Audio — no audio
// files, no network. Fire crackle is filtered noise with random pops, wind
// is a slow-breathing lowpass, and the rest are short oscillator envelopes.
export function createAudio() {
  let ctx = null;
  let master = null;
  let fireGain = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startAmbience();
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startAmbience() {
    // Fire: looping brownish noise through a lowpass, quiet and warm.
    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = noiseBuffer(2);
    fireSrc.loop = true;
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.frequency.value = 420;
    fireGain = ctx.createGain();
    fireGain.gain.value = 0.0;
    fireSrc.connect(fireFilter).connect(fireGain).connect(master);
    fireSrc.start();
    // Wind: looping noise through a slow-wandering bandpass.
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer(3);
    windSrc.loop = true;
    windSrc.playbackRate.value = 0.7;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 300;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();
    // Crackle pops: a little burst every now and then, louder at night.
    const pop = () => {
      if (!ctx) return;
      if (fireGain.gain.value > 0.01 && Math.random() < 0.8) {
        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer(0.05);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900 + Math.random() * 1800;
        bp.Q.value = 2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12 + Math.random() * 0.15, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        src.connect(bp).connect(g).connect(master);
        src.start(t);
        src.stop(t + 0.06);
      }
      crackleTimer = window.setTimeout(pop, 90 + Math.random() * 260);
    };
    crackleTimer = window.setTimeout(pop, 200);
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    /** Call from any user gesture; safe to call repeatedly. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** fuel 0..100, night true after dark: the fire and wind follow. */
    setMood(fuel, night, raining) {
      if (!ctx) return;
      const t = ctx.currentTime;
      fireGain.gain.setTargetAtTime(0.05 + (fuel / 100) * 0.11, t, 0.4);
      windGain.gain.setTargetAtTime(night ? 0.11 : 0.05, t, 0.8);
      windFilter.frequency.setTargetAtTime(raining ? 700 : night ? 380 : 260, t, 1.2);
    },
    pickup() {
      blip(660, 0.12, 'sine', 0.16, 990);
      blip(990, 0.18, 'sine', 0.1, 1320);
    },
    chop() {
      blip(180, 0.08, 'square', 0.12, 90);
    },
    feedFire() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(0.4);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(500, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      src.connect(bp).connect(g).connect(master);
      src.start(t);
      src.stop(t + 0.42);
    },
    craft() {
      blip(520, 0.1, 'triangle', 0.14, 780);
      window.setTimeout(() => blip(780, 0.14, 'triangle', 0.12, 1040), 90);
    },
    build() {
      blip(140, 0.12, 'square', 0.14, 90);
      window.setTimeout(() => blip(110, 0.16, 'square', 0.12, 70), 110);
    },
    eat() {
      blip(420, 0.09, 'sine', 0.12, 620);
    },
    hurt() {
      // Goofy yelp: a quick high "yip" that falls back down.
      blip(700, 0.1, 'sine', 0.16, 1150);
      window.setTimeout(() => blip(1150, 0.16, 'sine', 0.12, 420), 90);
    },
    growl() {
      // Goofy wobbly honk instead of a scary growl.
      blip(300, 0.16, 'square', 0.1, 150);
      window.setTimeout(() => blip(240, 0.22, 'square', 0.09, 110), 130);
    },
    banish() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      // Wet splat: a short burst of low noise.
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(0.15);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      src.connect(bp).connect(g).connect(master);
      src.start(t);
      src.stop(t + 0.16);
      // Silly boing: a quick pitch rise.
      blip(150, 0.35, 'sine', 0.14, 620);
    },
    dawn() {
      [523, 659, 784].forEach((f, i) => window.setTimeout(() => blip(f, 0.5, 'sine', 0.1), i * 130));
    },
    nightfall() {
      [392, 330, 262].forEach((f, i) => window.setTimeout(() => blip(f, 0.5, 'sine', 0.09), i * 150));
    },
    gameOver() {
      [330, 262, 196, 131].forEach((f, i) => window.setTimeout(() => blip(f, 0.7, 'triangle', 0.11), i * 220));
    },
    stop() {
      if (crackleTimer !== null) window.clearTimeout(crackleTimer);
      if (ctx) void ctx.close().catch(() => undefined);
      ctx = null;
    },
  };
}
