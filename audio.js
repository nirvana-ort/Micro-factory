(function () {
  'use strict';

  // 合成音频引擎：无外部文件，离线可用的背景音乐与音效。
  let ctx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let enabled = true;
  let musicOn = true;

  // 舒缓的工业氛围和弦进行（每 2.4 秒换一个和弦）。
  const PROGRESSION = [
    { bass: 110.00, pad: [220.00, 261.63, 329.63] }, // Am
    { bass: 87.31, pad: [174.61, 220.00, 261.63] },  // F
    { bass: 130.81, pad: [261.63, 329.63, 392.00] }, // C
    { bass: 98.00, pad: [196.00, 246.94, 293.66] }   // G
  ];
  const CHORD_MS = 2400;
  let schedulerTimer = null;
  let stepIndex = 0;
  let nextChordTime = 0;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.30;
      musicBus.connect(master);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(opts) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;
    const type = opts.type || 'sine';
    const gain = opts.gain != null ? opts.gain : 0.2;
    const attack = opts.attack != null ? opts.attack : 0.008;
    const release = opts.release != null ? opts.release : 0.12;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(opts.endFreq, now + opts.duration);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration + release);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(now);
    osc.stop(now + opts.duration + release + 0.05);
  }

  function noise(opts) {
    const c = ensureContext();
    if (!c || !enabled) return;
    const now = c.currentTime;
    const duration = opts.duration || 0.12;
    const gain = opts.gain != null ? opts.gain : 0.15;
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * (duration + 0.1)), c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const g = c.createGain();
    g.gain.value = gain;
    let filter = null;
    if (opts.lowpass) {
      filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = opts.lowpass;
    }
    src.connect(g);
    if (filter) { g.connect(filter); filter.connect(sfxBus); }
    else g.connect(sfxBus);
    src.start(now);
  }

  const SFX = {
    open: () => { tone({ freq: 380, endFreq: 560, duration: 0.16, type: 'triangle', gain: 0.14 }); },
    start: () => { tone({ freq: 523.25, duration: 0.12, type: 'triangle', gain: 0.16 }); setTimeout(() => tone({ freq: 659.25, duration: 0.16, type: 'triangle', gain: 0.16 }), 90); },
    quit: () => { tone({ freq: 440, endFreq: 300, duration: 0.24, type: 'sine', gain: 0.15 }); },
    click: () => { tone({ freq: 720, duration: 0.05, type: 'triangle', gain: 0.12, release: 0.04 }); },
    place: () => { noise({ duration: 0.06, gain: 0.22, lowpass: 900 }); tone({ freq: 160, endFreq: 90, duration: 0.1, type: 'triangle', gain: 0.2 }); },
    buy: () => { tone({ freq: 1100, duration: 0.08, type: 'sine', gain: 0.16 }); setTimeout(() => tone({ freq: 1560, duration: 0.12, type: 'sine', gain: 0.16 }), 60); },
    turn: () => { tone({ freq: 130, endFreq: 70, duration: 0.14, type: 'triangle', gain: 0.22 }); },
    deliver: () => { [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => tone({ freq: f, duration: 0.14, type: 'triangle', gain: 0.16 }), i * 90)); },
    error: () => { tone({ freq: 210, endFreq: 150, duration: 0.22, type: 'square', gain: 0.08 }); },
    clean: () => { noise({ duration: 0.28, gain: 0.12, lowpass: 1400 }); tone({ freq: 520, endFreq: 780, duration: 0.2, type: 'sine', gain: 0.08 }); },
    remove: () => { noise({ duration: 0.14, gain: 0.16, lowpass: 700 }); tone({ freq: 220, endFreq: 110, duration: 0.18, type: 'triangle', gain: 0.14 }); }
  };

  function scheduleChord() {
    const c = ctx;
    if (!c || !musicOn || !enabled) return;
    while (nextChordTime < c.currentTime + 0.6) {
      const chord = PROGRESSION[stepIndex % PROGRESSION.length];
      const t0 = nextChordTime;
      const bass = c.createOscillator();
      const bg = c.createGain();
      bass.type = 'sine';
      bass.frequency.value = chord.bass;
      bg.gain.setValueAtTime(0.0001, t0);
      bg.gain.exponentialRampToValueAtTime(0.16, t0 + 0.4);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + CHORD_MS / 1000);
      bass.connect(bg); bg.connect(musicBus);
      bass.start(t0); bass.stop(t0 + CHORD_MS / 1000 + 0.1);
      chord.pad.forEach((freq, i) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = (i - 1) * 3;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.02);
        g.gain.exponentialRampToValueAtTime(0.045, t0 + 0.5 + i * 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + CHORD_MS / 1000 + 0.4);
        osc.connect(g); g.connect(musicBus);
        osc.start(t0); osc.stop(t0 + CHORD_MS / 1000 + 0.6);
      });
      stepIndex += 1;
      nextChordTime += CHORD_MS / 1000;
    }
  }

  function playMusic() {
    const c = ensureContext();
    if (!c) return;
    musicOn = true;
    if (!schedulerTimer) {
      nextChordTime = c.currentTime + 0.1;
      schedulerTimer = setInterval(scheduleChord, 250);
    }
  }

  function stopMusic() {
    musicOn = false;
    if (schedulerTimer) { clearInterval(schedulerTimer); schedulerTimer = null; }
  }

  window.MiniFactoryAudio = {
    init: ensureContext,
    sfx(name) { ensureContext(); if (SFX[name]) SFX[name](); },
    playMusic,
    stopMusic,
    setEnabled(value) { enabled = Boolean(value); },
    isEnabled() { return enabled; },
    state() { return ctx ? ctx.state : 'uninitialized'; }
  };
})();
