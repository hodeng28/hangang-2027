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
          float a = pow(1. - u, 1.4) * tail * tail;
          float seed = fract(dot(aVel, vec3(12.9, 78.2, 37.7)));
          if (aMove.w > .5) a *= mix(1., step(.55, fract(seed * 7. + uTime * (9. + seed * 9.))) * 2.4, smoothstep(.25, .5, u));
          vC = mix(aCol, vec3(1., .93, .8), exp(-age * 5.) * .75) * a * (2.1 + 2.2 * exp(-age * 7.));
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
    this.launch({ type: pick(['peony', 'peony', 'double', 'ring', 'willow', 'crackle', 'palm']), ...o });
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
    if (s.type === 'shape') {
      for (const [px, py] of s.shape) {
        const k = 2.6, c = s.colors ? s.colors[Math.min(s.colors.length - 1, Math.floor((px + .5) * s.colors.length))] : color;
        this.emit(x, y, z, px * R * k, py * R * k, rand(-1, 1), c, s.life || 5.2, s.dot || 1.05, k, .7, 0, 2, .05);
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

  update() {
    const t = this.now;
    this.timers = this.timers.filter((e) => (e.at <= t ? (e.fn(), false) : true));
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
