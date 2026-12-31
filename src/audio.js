// 소리도 파일 없이 전부 브라우저에서 합성한다
export class Sound {
  constructor() { this.on = true; } // 소리 기본 켜짐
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
  launch(s) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    // 휘이잉~ 올라가는 소리
    this.tone(t, s.rise, 400 + Math.random() * 200, 1800 + Math.random() * 600, .025);
    this.hiss(t, s.rise * .8, 3000, 'highpass', .015, s.x);
  }
  burst(s) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + .08, p = Math.min(s.size / 24, 1.8);
    // 쿵! 저음 폭발
    this.tone(t, .9, 85, 25, .7 * p);
    this.tone(t, .4, 140, 50, .35 * p);
    // 파지직 불꽃 소리
    this.hiss(t, 1.1, 350, 'lowpass', .85 * p, s.x);
    this.hiss(t, .15, 2200, 'bandpass', .4 * p, s.x);
    this.hiss(t + .05, .2, 4000, 'highpass', .2 * p, s.x);
    // 에코 효과
    this.hiss(t + .3, .6, 300, 'lowpass', .25 * p, s.x);
    // 불꽃 타입별 추가 효과
    if (s.type === 'crackle' || s.type === 'willow') {
      for (let i = 0; i < 20; i++) this.hiss(t + .5 + Math.random() * 1.8, .04, 4500, 'highpass', .12, s.x);
    }
    if (s.type === 'flower' || s.type === 'peony') {
      this.tone(t + .1, .5, 220, 80, .15 * p);
    }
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
  // 제야의 종 - 보신각 종 느낌
  bell() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    // 깊은 종소리 기본음
    for (const [r, g, d] of [[1, .4, 8], [2.02, .2, 6], [2.74, .15, 5], [4.1, .08, 3]]) {
      this.tone(t, d, 110 * r, 108 * r, g);
    }
    // 타격 순간 쿵
    this.tone(t, .3, 65, 40, .5);
    this.hiss(t, .15, 800, 'lowpass', .3, 0);
    // 울림 여운
    this.hiss(t + .1, 2, 200, 'lowpass', .15, 0);
  }
}
