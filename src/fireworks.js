// 불꽃 입자. 위치 계산은 전부 GPU가 하고, CPU는 터지는 순간의 초기값만 쓴다.
import * as THREE from 'three';
import { shared, BRIDGE } from './scene.js';

const STRIDE = 16;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const C = (hex) => new THREE.Color(hex);
export const PALETTE = {
  gold: C('#ffb347'), red: C('#ff3148'), coral: C('#ff7a52'), pink: C('#ff5fae'),
  violet: C('#9a6bff'), blue: C('#3f8cff'), cyan: C('#38e4ff'), green: C('#4dff9a'), white: C('#fff1d6'),
};
const COLORS = Object.values(PALETTE);

export class Fireworks {
  constructor(capacity, { onLaunch, onBurst }) {
    this.cap = capacity; this.head = 0; this.shells = []; this.timers = [];
    this.onLaunch = onLaunch; this.onBurst = onBurst; this.density = capacity > 60000 ? 1 : .6;
    this.data = new Float32Array(capacity * STRIDE);
    this.buf = new THREE.InterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) this.data[i * STRIDE + 9] = -999;
    const geo = new THREE.BufferGeometry(), attr = (n, size, off) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, size, off));
    attr('position', 3, 0); attr('aVel', 3, 3); attr('aCol', 3, 6); attr('aLife', 3, 9); attr('aMove', 4, 12);
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime, uScale; attribute vec3 aVel, aCol, aLife; attribute vec4 aMove; varying vec3 vC;
        void main(){
          float age = uTime - aLife.x, t = age - aMove.x, u = age / aLife.y;
          if (t < 0. || u >= 1.) { gl_Position = vec4(0., 0., -9., 1.); gl_PointSize = 0.; vC = vec3(0.); return; }
          float k = aMove.y, s = (1. - exp(-k * t)) / k;
          vec3 p = position + aVel * s; p.y -= aMove.z * (t - s) / k;
          float tail = 1. - aMove.x / .64;
          float a = (aMove.w > 1.5 ? .72 * (1. - smoothstep(.62, 1., u)) : pow(1. - u, 1.4)) * tail * tail;
          float seed = fract(dot(aVel, vec3(12.9, 78.2, 37.7)));
          if (aMove.w > .5 && aMove.w < 1.5) a *= mix(1., step(.55, fract(seed * 7. + uTime * (9. + seed * 9.))) * 2.4, smoothstep(.25, .5, u));
          vC = mix(aCol, vec3(1., .93, .8), exp(-age * 5.) * .75) * a * (2.1 + 2.2 * exp(-age * 7.)) * mix(.12, 1., smoothstep(0., .3, age));
          vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
          gl_PointSize = max(aLife.z * (.45 + .55 * tail) * uScale / -mv.z, 1.);
        }`,
      fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; float g = max(1. - d, 0.); gl_FragColor = vec4(vC * (g * g * .7 + smoothstep(.5, .1, d)), 1.); }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 5;
  }

  get now() { return shared.uTime.value; }

  emit(x, y, z, vx, vy, vz, col, life, size, drag, grav, twinkle = 0, trail = 1, gap = .035) {
    for (let i = 0; i < trail; i++) {
      const o = this.head * STRIDE, d = this.data;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
      d[o + 6] = col.r; d[o + 7] = col.g; d[o + 8] = col.b; d[o + 9] = this.now; d[o + 10] = life; d[o + 11] = size;
      d[o + 12] = Math.min(i * gap, .6); d[o + 13] = drag; d[o + 14] = grav; d[o + 15] = twinkle;
      this.head = (this.head + 1) % this.cap; this.written = (this.written || 0) + 1;
    }
  }

  after(sec, fn) { this.timers.push({ at: this.now + sec, fn }); }

  launch(o = {}) {
    const s = { x: rand(-55, 55), y: rand(48, 78), z: rand(-85, -50), type: 'peony', size: rand(18, 28), color: pick(COLORS), rise: rand(1.0, 1.4), ...o };
    s.x0 = s.x * .82; s.y0 = BRIDGE.y; s.t0 = this.now; this.shells.push(s); this.onLaunch(s);
  }

  random(o = {}) {
    this.launch({ type: pick(['peony', 'double', 'ring', 'willow', 'crackle', 'palm', 'saturn', 'spiral', 'flower', 'split', 'rainbow']), ...o });
  }

  burst(s) {
    const { x, y, z, size: R, color } = s, n = (v) => Math.round(v * this.density);
    const sphere = (count, radius, col, o = {}) => {
      const { drag = 1.6, life = 2.3, sz = .95, grav = 5, tw = 0, trail = 14, gap = .019, even = .12 } = o;
      for (let i = 0; i < count; i++) {
        const u = 1 - 2 * (i + .5) / count, a = i * 2.39996 + Math.random() * .25, r = Math.sqrt(1 - u * u), v = radius * drag * rand(1 - even, 1 + even);
        this.emit(x, y, z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, col, life * rand(.8, 1.1), sz, drag, grav, tw, trail, gap);
      }
    };
    if (s.type === 'peony') sphere(n(230), R, color);
    if (s.type === 'double') { sphere(n(170), R, color); sphere(n(80), R * .48, pick(COLORS), { trail: 4 }); }
    if (s.type === 'crackle') sphere(n(230), R, color, { tw: 1, life: 2.9, trail: 3, even: .4 });
    if (s.type === 'willow') sphere(n(150), R * 1.15, PALETTE.gold, { drag: 1.1, life: 4.1, grav: 7.5, trail: 30, gap: .02, sz: .85, tw: 1, even: .25 });
    if (s.type === 'palm') sphere(n(34), R * 1.1, color, { drag: 1.2, life: 2.8, grav: 8, trail: 30, gap: .02, sz: 1.6 });
    if (s.type === 'ring') {
      sphere(n(70), R * .4, pick(COLORS), { trail: 3 });
      const tilt = rand(-.7, .7), lean = rand(.25, .7), v = R * 1.6;
      for (let i = 0; i < n(90); i++) {
        const a = i / n(90) * Math.PI * 2, px = Math.cos(a), py = Math.sin(a) * lean;
        this.emit(x, y, z, (px * Math.cos(tilt) - py * Math.sin(tilt)) * v, (px * Math.sin(tilt) + py * Math.cos(tilt)) * v, Math.sin(a) * v * .7, color, 2.3, 1.1, 1.6, 4, 0, 12, .019);
      }
    }
    // 기울어진 원판 위에 그리는 불꽃. path(u)는 [각도, 세기, 색]을 돌려준다
    const disc = (count, path, o = {}) => {
      const { life = 2.6, trail = 10, sz = 1, tilt = rand(-.6, .6), lean = rand(.45, .85) } = o;
      for (let i = 0; i < count; i++) {
        const [a, f, c] = path(i / count, i), v = R * 1.6 * f, px = Math.cos(a), py = Math.sin(a) * lean;
        this.emit(x, y, z, (px * Math.cos(tilt) - py * Math.sin(tilt)) * v, (px * Math.sin(tilt) + py * Math.cos(tilt)) * v, Math.sin(a) * v * (1 - lean), c, life * rand(.85, 1.1), sz, 1.6, 3.5, 0, trail, .019);
      }
    };
    const second = pick(COLORS), TAU = Math.PI * 2;
    if (s.type === 'saturn') { sphere(n(150), R * .55, color, { trail: 6 }); disc(n(130), (u) => [u * TAU, rand(1.05, 1.25), second], { lean: .28, trail: 7 }); }
    if (s.type === 'spiral') disc(n(210), (u, i) => [u * TAU * .8 + (i % 3) * TAU / 3, .12 + u, u < .35 ? PALETTE.white : i % 3 ? color : second], { life: 3.1 });
    if (s.type === 'flower') {
      disc(n(230), (u) => { const a = u * TAU; return [a, (.35 + .75 * Math.abs(Math.cos(a * 2.5))) * rand(.88, 1), color]; }, { lean: .92, trail: 12 });
      sphere(n(45), R * .22, PALETTE.gold, { trail: 3 });
    }
    if (s.type === 'rainbow') for (const [i, c] of [PALETTE.red, PALETTE.gold, PALETTE.green, PALETTE.cyan, PALETTE.violet].entries()) sphere(n(34 + i * 16), R * (.35 + i * .17), c, { trail: 6, even: .04 });
    if (s.type === 'split') {
      // 한 번 터진 별이 다시 터진다
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU, v = R * 1.5, vx = Math.cos(a) * v, vy = Math.sin(a) * v * .8, k = 1.6, t = .85, e = (1 - Math.exp(-k * t)) / k;
        this.emit(x, y, z, vx, vy, 0, PALETTE.gold, 1, 1.4, k, 3, 0, 16, .02);
        this.after(t, () => this.burst({ x: x + vx * e, y: y + vy * e, z, type: 'mini', size: R * .36, color: i % 2 ? color : second }));
      }
    }
    if (s.type === 'mini') sphere(n(46), R, color, { trail: 7, life: 1.5, sz: .75 });
    if (s.type === 'glyph') {
      const k = 4.5, tint = new THREE.Color();
      for (const [px, py, r, g, b] of s.points) this.emit(x, y, z, px * R * k, py * R * k, rand(-.6, .6), s.emoji ? tint.setRGB(r, g, b, THREE.SRGBColorSpace) : tint.copy(color).lerp(s.shine, Math.max(0, 1 - Math.abs(px + py * .6 - .12) * 4.5)), s.life * rand(.94, 1.04), s.dot, k, .35, 2, 2, .03);
      sphere(n(40), R * .75, PALETTE.gold, { life: .8, trail: 5, sz: .5 });
    }
    if (s.type === 'shape') {
      for (const [px, py] of s.shape) {
        const k = 2.6, c = s.colors ? s.colors[Math.min(s.colors.length - 1, Math.floor((px + .5) * s.colors.length))] : color;
        this.emit(x, y, z, px * R * k, py * R * k, rand(-1, 1), c, s.life || 5.2, s.dot || 1.05, k, .5, 2, 2, .05);
      }
      sphere(n(110), R * .5, PALETTE.white, { life: 1.1, trail: 3, sz: .6 });
    }
    this.onBurst(s);
  }

  // 다리에서 좌우로 뿜는 불기둥
  comet(x, dir, color) {
    for (let i = 0; i < 26 * this.density; i++) {
      const v = rand(34, 60);
      this.emit(x, BRIDGE.y + 1, BRIDGE.z, dir * v * .3 + rand(-3, 3), v, rand(-3, 3), color, rand(1.3, 2.1), .9, 1, 11, 1, 7);
    }
  }

  // 하늘에서 강까지 쏟아지는 불꽃 커튼 (나이아가라)
  curtain(width, top, sec, colors) {
    for (let t = 0; t < sec; t += .06) this.after(t, () => {
      for (let i = 0; i < 30 * this.density; i++) {
        const u = rand(-.5, .5);
        this.emit(u * width, top - u * u * 34 + rand(-.5, .5), -62, rand(-1, 1), rand(-7, -1), rand(-1, 1), pick(colors), rand(2, 3.4), rand(.6, 1), .7, 13, Math.random() > .6 ? 1 : 0, 7, .03);
      }
    });
  }

  update() {
    const t = this.now;
    // 실행 중에 새 예약이 추가될 수 있으므로 먼저 나눈 뒤에 실행한다
    const due = this.timers.filter((e) => e.at <= t);
    this.timers = this.timers.filter((e) => e.at > t); due.forEach((e) => e.fn());
    this.shells = this.shells.filter((s) => {
      const u = Math.min((t - s.t0) / s.rise, 1), e = 1 - (1 - u) ** 2;
      const x = s.x0 + (s.x - s.x0) * e + Math.sin(u * 14 + s.t0) * .35, y = s.y0 + (s.y - s.y0) * e;
      for (let i = 0; i < 4; i++) this.emit(x, y - i * .35, s.z, rand(-1.4, 1.4), rand(-9, -2), rand(-1, 1), PALETTE.gold, rand(.35, .8), .62, 2, 5, 1);
      if (u >= 1) { this.burst(s); return false; }
      return true;
    });
    if (this.written) {
      const w = Math.min(this.written, this.cap), start = (this.head - w + this.cap) % this.cap, first = Math.min(w, this.cap - start);
      this.buf.addUpdateRange(start * STRIDE, first * STRIDE);
      if (w > first) this.buf.addUpdateRange(0, (w - first) * STRIDE);
      this.buf.needsUpdate = true; this.written = 0;
    }
  }
}
