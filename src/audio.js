// 소리도 파일 없이 전부 브라우저에서 합성한다
export class Sound {
  constructor() { this.on = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 8;
    this.out.connect(comp).connect(c.destination);
    const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.hum = c.createOscillator(); this.hum.type = 'triangle'; this.humGain = c.createGain(); this.humGain.gain.value = 0;
    this.hum.connect(this.humGain).connect(this.out); this.hum.start();
  }
  get ready() { return this.ctx && this.ctx.state === 'running' && this.on; }
  toggle() { this.on = !this.on; this.unlock(); if (this.ctx) this.out.gain.setTargetAtTime(this.on ? .8 : 0, this.ctx.currentTime, .03); return this.on; }
  hiss(at, dur, freq, type, gain, x = 0) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; p.pan.value = Math.max(-1, Math.min(1, x / 80));
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    s.connect(f).connect(g).connect(p).connect(this.out); s.start(at, Math.random()); s.stop(at + dur);
  }
  tone(at, dur, from, to, gain, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    o.connect(g).connect(this.out); o.start(at); o.stop(at + dur);
  }
  launch(s) { if (this.ready) this.tone(this.ctx.currentTime, s.rise, 500 + Math.random() * 300, 1500 + Math.random() * 500, .018); }
  burst(s) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + .12, p = Math.min(s.size / 26, 1.5);
    this.tone(t, .7, 95, 32, .55 * p); this.hiss(t, .9, 420, 'lowpass', .7 * p, s.x); this.hiss(t, .12, 1800, 'bandpass', .3 * p, s.x);
    if (s.type === 'crackle' || s.type === 'willow') for (let i = 0; i < 16; i++) this.hiss(t + .6 + Math.random() * 1.5, .035, 4200, 'highpass', .1, s.x);
  }
  charge(v, active) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.hum.frequency.setTargetAtTime(110 + v * v * 520, t, .05); this.humGain.gain.setTargetAtTime(active ? .03 + v * .05 : 0, t, .06);
  }
  // 글자가 꽂히는 타격음
  slam(power) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    this.tone(t, .22, 190, 45, .5 * power); this.hiss(t, .09, 2600, 'bandpass', .55 * power); this.tone(t, .1, 900, 300, .07 * power, 'square');
  }
  // 제야의 종
  bell() { if (this.ready) for (const [r, g, d] of [[1, .3, 7], [2.02, .16, 5], [2.74, .12, 4], [4.1, .06, 2.4]]) this.tone(this.ctx.currentTime, d, 116 * r, 115 * r, g); }
}
