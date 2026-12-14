// Ember Banner — tiny WebAudio synth. No audio files: every sound is a few
// oscillators shaped by an envelope. Created lazily on first user gesture.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.16, slide = 0, delay = 0 } = {}) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, { vol = 0.14, freq = 900, delay = 0 } = {}) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
  }

  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() { return muted; },
    select() { tone(660, 0.09, { type: 'triangle', vol: 0.1 }); tone(990, 0.12, { type: 'triangle', vol: 0.08, delay: 0.05 }); },
    move() { noise(0.12, { vol: 0.05, freq: 500 }); },
    step() { noise(0.05, { vol: 0.035, freq: 380 }); },
    sword() { noise(0.16, { vol: 0.16, freq: 2400 }); tone(190, 0.14, { type: 'square', vol: 0.07, slide: -90 }); },
    bow() { tone(880, 0.16, { type: 'sawtooth', vol: 0.05, slide: -520 }); noise(0.1, { vol: 0.06, freq: 1800 }); },
    magic() { tone(320, 0.34, { type: 'sawtooth', vol: 0.08, slide: 640 }); noise(0.3, { vol: 0.1, freq: 700 }); },
    heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', vol: 0.1, delay: i * 0.09 })); },
    hurt() { tone(140, 0.16, { type: 'square', vol: 0.1, slide: -50 }); },
    death() { tone(220, 0.5, { type: 'triangle', vol: 0.14, slide: -160 }); noise(0.35, { vol: 0.08, freq: 300 }); },
    counter() { tone(440, 0.1, { type: 'square', vol: 0.08 }); tone(587, 0.12, { type: 'square', vol: 0.08, delay: 0.08 }); },
    phase() { tone(392, 0.18, { type: 'triangle', vol: 0.12 }); tone(523, 0.24, { type: 'triangle', vol: 0.12, delay: 0.13 }); },
    enemyPhase() { tone(196, 0.3, { type: 'sawtooth', vol: 0.09 }); tone(185, 0.36, { type: 'sawtooth', vol: 0.09, delay: 0.16 }); },
    victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.42, { type: 'triangle', vol: 0.15, delay: i * 0.16 })); },
    defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, { type: 'triangle', vol: 0.13, delay: i * 0.2 })); },
    error() { tone(160, 0.12, { type: 'square', vol: 0.07 }); },
  };
}
