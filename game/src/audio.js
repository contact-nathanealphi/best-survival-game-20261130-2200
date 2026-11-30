// All sound is synthesised with WebAudio: no audio files, no network. Each
// effect is a short oscillator or filtered-noise burst, so the game stays
// silent until the player first interacts (browsers block audio before that).

export function createAudio() {
  let context = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (context === null) {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, vol, cutoff) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    chop() {
      noise(0.08, 0.25, 900);
      tone(180, 0.07, 'triangle', 0.18, 90);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.16, 990);
    },
    craft() {
      tone(392, 0.1, 'triangle', 0.18);
      setTimeout(() => tone(523, 0.12, 'triangle', 0.18), 90);
    },
    eat() {
      tone(300, 0.08, 'sine', 0.16, 420);
      setTimeout(() => tone(380, 0.08, 'sine', 0.14, 500), 80);
    },
    hurt() {
      tone(160, 0.18, 'sawtooth', 0.22, 60);
      noise(0.12, 0.2, 500);
    },
    wolfDie() {
      tone(220, 0.25, 'sawtooth', 0.16, 50);
    },
    growl() {
      tone(75, 0.5, 'sawtooth', 0.12, 55);
    },
    fireLit() {
      noise(0.4, 0.2, 1400);
      tone(220, 0.2, 'triangle', 0.12, 330);
    },
    dawn() {
      tone(523, 0.18, 'sine', 0.14);
      setTimeout(() => tone(659, 0.18, 'sine', 0.14), 140);
      setTimeout(() => tone(784, 0.3, 'sine', 0.14), 280);
    },
    night() {
      tone(196, 0.4, 'sine', 0.12, 98);
    },
    gameOver() {
      tone(330, 0.3, 'triangle', 0.16, 165);
      setTimeout(() => tone(220, 0.5, 'triangle', 0.16, 110), 260);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.16), i * 130));
    },
    startCrackle() {
      if (crackleTimer !== null || muted) return;
      crackleTimer = setInterval(() => {
        if (!muted && Math.random() < 0.6) noise(0.05, 0.05, 2400);
      }, 320);
    },
    stopCrackle() {
      if (crackleTimer !== null) {
        clearInterval(crackleTimer);
        crackleTimer = null;
      }
    },
  };
}
