// SKYWARD POST — all-synthesised sound: a WebAudio engine hum and wind
// rush whose pitch and volume follow the aeroplane, a stall warbler, and
// little chimes for rings, success and the crash nobody wanted. No audio
// files exist; everything is oscillators and filtered noise, started on
// the pilot's first interaction because browsers insist on that.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windSource = null;
  let muted = false;
  let stallOsc = null;
  let stallGain = null;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    // Engine: a sawtooth through a lowpass, pitch tracks rpm.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 52;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    // Wind: looped noise buffer through a bandpass, gain tracks speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSource.start();

    // Stall warbler, silent until the wing gives up.
    stallOsc = ctx.createOscillator();
    stallOsc.type = 'square';
    stallOsc.frequency.value = 740;
    stallGain = ctx.createGain();
    stallGain.gain.value = 0;
    stallOsc.connect(stallGain).connect(ctx.destination);
    stallOsc.start();
  }

  function tone(freq, at, dur, type, gainPeak) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  return {
    unlock: ensureStarted,
    setMuted(value) {
      muted = value;
      if (muted) {
        if (engineGain) engineGain.gain.value = 0;
        if (windGain) windGain.gain.value = 0;
        if (stallGain) stallGain.gain.value = 0;
      }
    },
    get muted() { return muted; },
    // Called every frame with the flight state.
    update(state) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = state.onGround && state.speed < 1 && state.throttle < 0.03 ? state.throttle * 0.4 + 0.12 : 0.18 + state.throttle * 0.82;
      const engineLevel = muted ? 0 : (state.crashed ? 0 : 0.05 + state.throttle * 0.1);
      engineOsc.frequency.setTargetAtTime(46 + rpm * 105, t, 0.08);
      engineFilter.frequency.setTargetAtTime(240 + rpm * 620, t, 0.1);
      engineGain.gain.setTargetAtTime(engineLevel, t, 0.09);
      const windLevel = muted ? 0 : Math.min(0.16, state.speed * state.speed * 0.000032);
      windGain.gain.setTargetAtTime(state.crashed ? 0 : windLevel, t, 0.15);
      const warbling = state.stalled && !state.crashed && !muted;
      stallGain.gain.setTargetAtTime(warbling ? (Math.sin(t * 16) > 0 ? 0.035 : 0.004) : 0, t, 0.03);
    },
    play(name) {
      if (!ctx || muted) return;
      if (name === 'ring') {
        tone(1318, 0, 0.16, 'sine', 0.12);
        tone(1760, 0.07, 0.22, 'sine', 0.1);
      } else if (name === 'success') {
        tone(523, 0, 0.18, 'triangle', 0.14);
        tone(659, 0.12, 0.18, 'triangle', 0.14);
        tone(784, 0.24, 0.3, 'triangle', 0.15);
      } else if (name === 'crash') {
        // A noise burst and a low thump: the sound of paperwork.
        const len = ctx.sampleRate * 0.5;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = 0.4;
        src.connect(gain).connect(ctx.destination);
        src.start();
        tone(58, 0, 0.5, 'sine', 0.4);
      } else if (name === 'gear') {
        tone(196, 0, 0.1, 'square', 0.05);
        tone(147, 0.1, 0.14, 'square', 0.05);
      }
    },
  };
}
