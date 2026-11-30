// All sound in Emberwild is synthesised live with WebAudio: no audio files,
// no network, just oscillators and filtered noise shaped into game sounds.
// The engine stays dormant until the first user gesture (browsers require it).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.muted = false;
    this.musicOn = false;
    this.musicTimer = null;
  }

  /** Call from the first key / pointer gesture. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.0;
      this.musicBus.connect(this.master);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // ---- tiny synth helpers ----

  blip(freq, dur, type, vol, slideTo, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  hiss(dur, vol, filterFreq, type = 'lowpass', delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  // ---- game sounds ----

  chop() {
    this.hiss(0.09, 0.5, 900);
    this.blip(140, 0.08, 'triangle', 0.35, 70);
  }

  thud() {
    this.hiss(0.12, 0.4, 500);
    this.blip(90, 0.12, 'sine', 0.4, 45);
  }

  pickup() {
    this.blip(660, 0.09, 'sine', 0.3, 880);
    this.blip(880, 0.12, 'sine', 0.22, 1180, 0.06);
  }

  eat() {
    this.blip(320, 0.1, 'sine', 0.3, 240);
    this.blip(280, 0.12, 'sine', 0.25, 200, 0.11);
  }

  craft() {
    this.blip(392, 0.1, 'triangle', 0.3);
    this.blip(523, 0.12, 'triangle', 0.3, null, 0.09);
    this.blip(659, 0.16, 'triangle', 0.28, null, 0.18);
  }

  denied() {
    this.blip(180, 0.14, 'square', 0.14, 140);
  }

  hurt() {
    this.blip(220, 0.18, 'sawtooth', 0.3, 110);
    this.hiss(0.15, 0.3, 700);
  }

  swing() {
    this.hiss(0.14, 0.22, 2400, 'bandpass');
  }

  wolfHit() {
    this.blip(300, 0.12, 'square', 0.25, 160);
    this.hiss(0.1, 0.35, 1200);
  }

  wolfDie() {
    this.blip(340, 0.5, 'sawtooth', 0.28, 70);
  }

  growl() {
    this.blip(85, 0.7, 'sawtooth', 0.22, 60);
    this.hiss(0.6, 0.12, 300);
  }

  fire() {
    this.hiss(0.5, 0.1, 1600, 'highpass');
    this.blip(120, 0.25, 'sine', 0.15, 90);
  }

  dawn() {
    [523, 659, 784].forEach((f, i) => this.blip(f, 0.35, 'sine', 0.16, null, i * 0.12));
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.blip(f, 0.5, 'triangle', 0.25, null, i * 0.22));
  }

  click() {
    this.blip(700, 0.05, 'sine', 0.18, 900);
  }

  // ---- generative ambient music: slow pentatonic plucks over a low drone ----

  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.musicBus.gain.linearRampToValueAtTime(0.14, this.ctx.currentTime + 2);
    // Low drone: two detuned sines.
    const drone = (freq) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = 0.5;
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start();
    };
    drone(55);
    drone(82.4);
    const scale = [220, 261.6, 293.7, 329.6, 392, 440, 523.3];
    const pluck = () => {
      if (!this.ctx || this.muted === undefined) return;
      if (!this.muted && Math.random() < 0.85) {
        const f = scale[Math.floor(Math.random() * scale.length)];
        const t0 = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
        osc.connect(g);
        g.connect(this.musicBus);
        osc.start(t0);
        osc.stop(t0 + 2.6);
      }
      this.musicTimer = setTimeout(pluck, 1400 + Math.random() * 2600);
    };
    this.musicTimer = setTimeout(pluck, 1200);
  }
}
