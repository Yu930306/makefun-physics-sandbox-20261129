// Synthesized sound effects: every sound is built with WebAudio, no audio
// files. The AudioContext is created only after the first user gesture, so
// screenshot mode never touches audio at all.

export function createSound() {
  const sound = {
    ctx: null,
    muted: false,
    setMuted(m) { sound.muted = m; },
    ensure() {
      if (!sound.ctx) {
        try {
          sound.ctx = new (window.AudioContext || window.webkitAudioContext)();
        } catch {
          sound.ctx = null;
        }
      }
      if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume();
      return sound.ctx;
    },
    tone(freq, dur, type, gain) {
      if (sound.muted) return;
      const ctx = sound.ensure();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    },
    noise(dur, gain, sweepTo) {
      if (sound.muted) return;
      const ctx = sound.ensure();
      if (!ctx) return;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      // Deterministic pseudo-noise (a tiny LCG): the game never uses
      // Math.random, so even the sound stays reproducible.
      let s = 123456789;
      for (let i = 0; i < len; i++) {
        s = (Math.imul(s, 1103515245) + 12345) | 0;
        data[i] = ((s >>> 0) / 4294967296) * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3000, ctx.currentTime);
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(filter).connect(g).connect(ctx.destination);
      src.start();
    },
    click() { sound.tone(600, 0.05, 'square', 0.12); },
    thud(v) { sound.tone(90, 0.12, 'sine', Math.min(0.3, 0.05 + v * 0.0002)); },
    crack() { sound.noise(0.12, 0.2, 300); sound.tone(300, 0.08, 'sawtooth', 0.08); },
    blast() { sound.noise(0.5, 0.4, 120); sound.tone(55, 0.5, 'sine', 0.35); },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        window.setTimeout(() => sound.tone(f, 0.22, 'triangle', 0.18), i * 110);
      });
    },
  };
  return sound;
}

// A silent stand-in for screenshot mode: same methods, no AudioContext.
export function createSilentSound() {
  return {
    setMuted() {},
    click() {}, thud() {}, crack() {}, blast() {}, win() {},
  };
}
