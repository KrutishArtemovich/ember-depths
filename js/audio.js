export class AudioFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }
  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.16;
    this.master.connect(this.ctx.destination);
  }
  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.16;
    return this.muted;
  }
  tone({ freq = 440, end = freq, dur = 0.1, type = 'square', vol = 1, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  noise({ dur = 0.15, vol = 0.5, freq = 1000, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }
  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'shoot': this.tone({ freq: 660, end: 220, dur: 0.07, type: 'square', vol: 0.35 }); break;
      case 'smg': this.tone({ freq: 780, end: 300, dur: 0.045, type: 'square', vol: 0.22 }); break;
      case 'shotgun': this.noise({ dur: 0.18, vol: 0.6, freq: 1400 }); this.tone({ freq: 200, end: 70, dur: 0.15, type: 'sawtooth', vol: 0.5 }); break;
      case 'laser': this.tone({ freq: 1400, end: 500, dur: 0.12, type: 'sawtooth', vol: 0.3 }); break;
      case 'rocket': this.noise({ dur: 0.25, vol: 0.4, freq: 900 }); this.tone({ freq: 160, end: 60, dur: 0.25, type: 'sawtooth', vol: 0.4 }); break;
      case 'slash': this.noise({ dur: 0.09, vol: 0.35, freq: 3500 }); this.tone({ freq: 900, end: 1500, dur: 0.07, type: 'triangle', vol: 0.25 }); break;
      case 'hit': this.tone({ freq: 300, end: 120, dur: 0.06, type: 'square', vol: 0.3 }); break;
      case 'kill': this.noise({ dur: 0.14, vol: 0.4, freq: 800 }); this.tone({ freq: 220, end: 60, dur: 0.16, type: 'triangle', vol: 0.4 }); break;
      case 'explosion': this.noise({ dur: 0.4, vol: 0.8, freq: 500 }); this.tone({ freq: 110, end: 40, dur: 0.35, type: 'sine', vol: 0.7 }); break;
      case 'playerhit': this.tone({ freq: 180, end: 60, dur: 0.22, type: 'sawtooth', vol: 0.6 }); this.noise({ dur: 0.15, vol: 0.4, freq: 700 }); break;
      case 'pickup': this.tone({ freq: 620, end: 940, dur: 0.08, type: 'sine', vol: 0.35 }); break;
      case 'coin': this.tone({ freq: 990, end: 1320, dur: 0.06, type: 'square', vol: 0.2 }); break;
      case 'weapon': this.tone({ freq: 440, end: 880, dur: 0.14, type: 'triangle', vol: 0.4 }); this.tone({ freq: 660, end: 1320, dur: 0.14, type: 'triangle', vol: 0.3, delay: 0.07 }); break;
      case 'dash': this.noise({ dur: 0.12, vol: 0.25, freq: 2500 }); break;
      case 'swap': this.tone({ freq: 500, end: 700, dur: 0.05, type: 'square', vol: 0.2 }); break;
      case 'chest': this.tone({ freq: 523, dur: 0.1, type: 'triangle', vol: 0.35 }); this.tone({ freq: 659, dur: 0.1, type: 'triangle', vol: 0.35, delay: 0.09 }); this.tone({ freq: 784, dur: 0.16, type: 'triangle', vol: 0.35, delay: 0.18 }); break;
      case 'portal': [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.35, delay: i * 0.09 })); break;
      case 'portalopen': this.tone({ freq: 392, end: 784, dur: 0.3, type: 'sine', vol: 0.35 }); break;
      case 'bossroar': this.tone({ freq: 140, end: 45, dur: 0.7, type: 'sawtooth', vol: 0.7 }); this.noise({ dur: 0.5, vol: 0.4, freq: 400 }); break;
      case 'bossdie': this.noise({ dur: 0.7, vol: 0.8, freq: 600 }); [220, 165, 110, 55].forEach((f, i) => this.tone({ freq: f, end: f * 0.7, dur: 0.3, type: 'sawtooth', vol: 0.4, delay: i * 0.12 })); break;
      case 'enrage': this.tone({ freq: 90, end: 200, dur: 0.4, type: 'sawtooth', vol: 0.5 }); break;
      case 'deflect': this.tone({ freq: 1200, end: 1800, dur: 0.06, type: 'square', vol: 0.25 }); break;
      case 'gameover': [330, 262, 196, 131].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.4, delay: i * 0.22 })); break;
      case 'victory': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.25, type: 'triangle', vol: 0.4, delay: i * 0.13 })); break;
      default: break;
    }
  }
}
