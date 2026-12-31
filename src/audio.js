// All sound is synthesised with WebAudio — no asset downloads, works offline.
export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.lastCoin = 0; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // engine: two detuned saws through a lowpass
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 300;
    this.engOsc = [0, 7].map((det) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50; o.detune.value = det * 4; o.connect(this.engFilter); o.start(); return o; });
    this.engFilter.connect(this.engGain).connect(this.master);
    // ball whoosh: looping noise through a bandpass
    const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
    this.whFilter = ctx.createBiquadFilter(); this.whFilter.type = 'bandpass'; this.whFilter.frequency.value = 300; this.whFilter.Q.value = 1.2;
    this.whGain = ctx.createGain(); this.whGain.gain.value = 0;
    n.connect(this.whFilter).connect(this.whGain).connect(this.master); n.start();
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }

  loops(speed, ballSpeed, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = Math.abs(speed);
    this.engOsc.forEach((o, i) => o.frequency.setTargetAtTime(42 + s * 5.5 + i * 0.7, t, 0.08));
    this.engFilter.frequency.setTargetAtTime(220 + s * 45, t, 0.1);
    this.engGain.gain.setTargetAtTime(active ? 0.045 + Math.min(s, 18) * 0.0035 : 0.02, t, 0.1);
    const b = Math.max(0, ballSpeed - 6);
    this.whFilter.frequency.setTargetAtTime(180 + b * 38, t, 0.06);
    this.whGain.gain.setTargetAtTime(Math.min(0.2, b * 0.009), t, 0.06);
  }

  tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, freq, q = 0.8, vol = 0.3, when = 0, type = 'lowpass', slide = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = 0.6 + Math.random() * 0.8;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (slide !== 1) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /** Ball impact. size 0..1 */
  thud(size = 0.5) {
    this.tone(95 - size * 40, 0.28 + size * 0.3, 'sine', 0.5 + size * 0.3, 0, 0.4);
    this.noise(0.12 + size * 0.1, 900 + size * 600, 0.7, 0.3 + size * 0.2, 0, 'lowpass', 0.3);
  }
  clank() { this.tone(520 + Math.random() * 200, 0.12, 'square', 0.06, 0, 0.6); this.tone(180, 0.15, 'triangle', 0.2, 0, 0.6); this.noise(0.06, 2500, 1, 0.12, 0, 'bandpass'); }
  crumble(size = 0.5) {
    const n = 4 + Math.round(size * 9);
    for (let i = 0; i < n; i++) this.noise(0.18 + Math.random() * 0.3, 300 + Math.random() * 900, 0.6, (0.1 + Math.random() * 0.16) * (0.5 + size), 0.04 + i * (0.05 + Math.random() * 0.07), 'lowpass', 0.5);
    this.tone(55, 0.9 + size, 'sine', 0.3 * (0.4 + size), 0.03, 0.5);
  }
  smash() { this.noise(0.14, 3200, 1.5, 0.2, 0, 'bandpass', 0.5); this.tone(260 + Math.random() * 160, 0.1, 'triangle', 0.16, 0, 0.5); for (let i = 0; i < 3; i++) this.tone(900 + Math.random() * 1400, 0.07, 'square', 0.03, 0.02 + i * 0.04); }
  coin() {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (t - this.lastCoin < 0.045) return; this.lastCoin = t;
    const f = 1250 + Math.random() * 500; this.tone(f, 0.09, 'square', 0.035); this.tone(f * 1.5, 0.16, 'sine', 0.07, 0.03);
  }
  scrap() { this.tone(700 + Math.random() * 200, 0.06, 'triangle', 0.05); }
  win(level = 0) {
    const notes = [[523, 659, 784], [523, 659, 784, 1047], [523, 659, 784, 1047, 1319, 1568]][Math.min(2, level)];
    notes.forEach((f, i) => { this.tone(f, 0.22, 'triangle', 0.16, i * 0.075); this.tone(f * 2, 0.18, 'sine', 0.05, i * 0.075); });
  }
  lose() { this.tone(170, 0.22, 'triangle', 0.1, 0.05, 0.6); }
  bigWinStart() { this.noise(1.1, 200, 2, 0.22, 0, 'bandpass', 14); [262, 330, 392, 523].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.05, i * 0.1)); this.tone(60, 1.2, 'sine', 0.5, 0, 0.5); }
  countTick(p) { this.tone(500 + p * 1300, 0.05, 'square', 0.03); }
  bigWinEnd() { [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(f, 0.7, 'triangle', 0.14, i * 0.06); this.tone(f * 1.005, 0.7, 'sawtooth', 0.03, i * 0.06); }); this.noise(0.9, 6000, 0.5, 0.08, 0.25, 'highpass'); }
  click() { this.tone(660, 0.06, 'triangle', 0.1, 0, 1.4); }
  deny() { this.tone(150, 0.16, 'square', 0.06); this.tone(110, 0.22, 'square', 0.06, 0.1); }
  buy() { [659, 880, 1175].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.14, i * 0.06)); }
  achievement() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.14, i * 0.09)); this.noise(0.5, 7000, 0.6, 0.04, 0.2, 'highpass'); }
  start() { this.tone(196, 0.3, 'sawtooth', 0.08, 0, 2); this.tone(392, 0.35, 'triangle', 0.14, 0.08, 1.5); this.noise(0.3, 500, 1, 0.14, 0, 'bandpass', 5); }
}
