// 한강 야경: 하늘, 도시, 다리, 분수, 강물
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// 모든 셰이더가 함께 쓰는 값. 여기만 바꾸면 화면 전체가 반응한다.
export const shared = {
  uTime: { value: 0 },
  uCharge: { value: 0 },
  uFountain: { value: 0.25 },
  uScale: { value: 800 },
  uFlash: { value: new THREE.Color(0, 0, 0) },
  uFlashPos: { value: new THREE.Vector3(0, 60, -70) },
};

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p){ return noise(p) * .5 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 13.) * .2; }`;
const RAINBOW = /* glsl */ `
  vec3 rainbow(float h){ return clamp(abs(mod(h * 6. + vec3(0,4,2), 6.) - 3.) - 1., 0., 1.); }`;

function shader(vertexShader, fragmentShader, extra = {}, uniforms = {}) {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, ...extra });
}
const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function makeSky() {
  const mat = shader(
    `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    `${NOISE}
    uniform float uTime; uniform vec3 uFlash, uFlashPos; varying vec3 vP;
    void main(){
      vec3 d = normalize(vP); float h = max(d.y, 0.);
      vec3 c = mix(vec3(.052,.022,.078), vec3(.007,.011,.040), smoothstep(0., .26, h));
      c = mix(c, vec3(.001,.002,.012), smoothstep(.2, .7, h));
      c += vec3(.13,.045,.03) * exp(-h * 17.);
      vec2 sp = vec2(atan(d.x, -d.z), asin(clamp(d.y,-1.,1.))) * 130.;
      vec2 id = floor(sp); float r = hash(id);
      float star = smoothstep(.22, 0., length(fract(sp) - .5)) * step(.976, r);
      c += star * smoothstep(.08, .4, h) * (.35 + .35 * sin(uTime * (1. + r * 3.) + r * 90.)) * vec3(.8,.9,1.);
      float cl = smoothstep(.42, .85, fbm(d.xy / (abs(d.z) + .25) * vec2(2.2, 6.) + uTime * .006));
      c += cl * vec3(.011,.008,.02) * exp(-h * 2.);
      float g = max(dot(d, normalize(uFlashPos - vec3(0., 9., 95.))), 0.);
      c += uFlash * (pow(g, 22.) * .15 + pow(g, 4.) * .012) * (.55 + cl * 1.3);
      gl_FragColor = vec4(c, 1.);
    }`, { side: THREE.BackSide, depthWrite: false });
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), mat);
  m.renderOrder = -10;
  return m;
}

const BUILDING_VERT = /* glsl */ `
  attribute vec4 aInfo; varying vec3 vW, vN; varying vec4 vInfo; varying float vTop;
  void main(){
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
    vW = w.xyz; vN = normal; vInfo = aInfo; vTop = position.y + .5;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const BUILDING_FRAG = /* glsl */ `
  ${NOISE}
  uniform float uTime; uniform vec3 uFlash, uFlashPos;
  varying vec3 vW, vN; varying vec4 vInfo; varying float vTop;
  void main(){
    float across = abs(vN.x) > .5 ? vW.z : vW.x;
    vec2 g = vec2(across / 1.35, vW.y / 1.5); vec2 id = floor(g), f = fract(g);
    float r = hash(id + vInfo.x * 91.7);
    float win = step(.18, f.x) * step(f.x, .82) * step(.28, f.y) * step(f.y, .78) * step(abs(vN.y), .5);
    float on = step(1. - vInfo.y, r) * (.45 + .55 * hash(id.yx + vInfo.x));
    on *= .9 + .1 * sin(uTime * .7 + r * 60.);
    vec3 warm = mix(vec3(1.,.66,.32), vec3(.62,.8,1.), step(.72, hash(id * 1.7 + vInfo.x)));
    vec3 c = mix(vec3(.012,.013,.032), vec3(.03,.022,.05), vTop);
    c += win * on * warm * .75;
    c += vec3(1.,.3,.16) * vInfo.z * smoothstep(.985, 1., vTop) * 1.4;
    float l = max(dot(normalize(uFlashPos - vW), normalize(vN + vec3(0.,.2,.0))), 0.);
    c += uFlash * l * .055;
    float haze = smoothstep(150., 420., 95. - vW.z);
    c = mix(c, vec3(.04,.02,.055), haze * .55);
    gl_FragColor = vec4(c, 1.);
  }`;

function makeCity() {
  const n = 420, group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), shader(BUILDING_VERT, BUILDING_FRAG), n);
  const info = new Float32Array(n * 4), o = new THREE.Object3D();
  // 매번 같은 도시가 나오도록 고정 시드 난수를 쓴다
  let s = 2027; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < n; i++) {
    const row = i % 4, x = (rnd() - .5) * (520 + row * 90);
    const cluster = Math.exp(-(((x + 120) / 55) ** 2)) + Math.exp(-(((x - 120) / 60) ** 2));
    const h = 5 + rnd() * 8 + row * 2.5 + cluster * rnd() * 24;
    const w = 5 + rnd() * 8;
    o.position.set(x, h / 2 + 1.5, -152 - row * 24 - rnd() * 14);
    o.scale.set(w, h, 5 + rnd() * 7); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    info.set([rnd(), .22 + rnd() * .4, rnd() > .8 ? 1 : 0, 0], i * 4);
  }
  mesh.geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
  mesh.frustumCulled = false;
  group.add(mesh);

  const dark = new THREE.MeshBasicMaterial({ color: 0x05060d });
  const bank = new THREE.Mesh(new THREE.BoxGeometry(900, 3, 12), dark);
  bank.position.set(0, 1, -143); group.add(bank);
  return group;
}

function makeMountain() {
  const shape = new THREE.Shape(); shape.moveTo(-460, 0);
  for (let x = -460; x <= 460; x += 5) {
    const y = 15 + 34 * Math.exp(-(((x + 52) / 62) ** 2)) + 17 * Math.exp(-(((x - 190) / 95) ** 2))
      + 14 * Math.exp(-(((x + 260) / 80) ** 2)) + Math.sin(x * .09) * 1.4 + Math.sin(x * .23) * .7;
    shape.lineTo(x, y);
  }
  shape.lineTo(460, 0);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x0b0918 }));
  m.position.z = -275; return m;
}

const LIT_VERT = `varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;

function makeLandmarks() {
  const g = new THREE.Group();
  const lit = (body) => shader(LIT_VERT, `${NOISE} uniform float uTime, uCharge; uniform vec3 uFlash; varying vec3 vP, vN;
    void main(){ vec3 c; ${body} gl_FragColor = vec4(c + uFlash * .012, 1.); }`);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

  // 남산서울타워
  const tower = lit(`c = mix(vec3(.10,.32,.62), vec3(.75,.25,.5), .5 + .5 * sin(uTime * .35)) * (.55 + .45 * smoothstep(-12., 12., vP.y));`);
  const deck = lit(`c = vec3(1.,.72,.42) * (.35 + .9 * step(.45, fract(vP.y * .9)));`);
  const tx = -52, tz = -272, ty = 48;
  add(new THREE.CylinderGeometry(1.1, 1.9, 24, 12), tower, tx, ty + 12, tz);
  add(new THREE.CylinderGeometry(4.6, 3.1, 5, 20), deck, tx, ty + 25, tz);
  add(new THREE.CylinderGeometry(2.6, 4.2, 3, 20), tower, tx, ty + 29, tz);
  add(new THREE.CylinderGeometry(.16, .8, 19, 8), tower, tx, ty + 40, tz);

  // 롯데월드타워: 위로 갈수록 좁아지고 꼭대기가 갈라진 형태
  const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new THREE.Vector2(7.6 * Math.pow(1 - u * .93, .55), u * 98)); }
  const lotte = lit(`float r = hash(floor(vec2(atan(vP.x, vP.z) * 9., vP.y / 1.4)));
    float w = step(.25, fract(vP.y / 1.4)) * step(.45, r);
    c = vec3(.02,.028,.06) + vec3(.65,.82,1.) * w * .42;
    c += vec3(1.,.82,.55) * smoothstep(80., 97., vP.y) * 1.1;
    c += vec3(.4,.7,1.) * exp(-pow((fract(uTime * .12) * 120. - vP.y) / 3., 2.)) * .8;`);
  const l = add(new THREE.LatheGeometry(pts, 20), lotte, 104, 1, -232); l.scale.z = .8;

  // 63빌딩: 금빛 유리
  const gold = lit(`float w = step(.2, fract(vP.y / 1.5)) * step(.12, fract(vP.x / 1.3));
    c = vec3(.09,.05,.015) + vec3(1.,.6,.2) * w * (.22 + .3 * smoothstep(-27., 27., vP.y));`);
  const b63 = add(new THREE.CylinderGeometry(7, 10, 54, 4, 1), gold, -118, 28, -205); b63.rotation.y = Math.PI / 4; b63.scale.z = .6;
  return g;
}

// 화면에 보이는 다리 폭. 휴대폰에서도 게이지가 화면 안에서 차도록 main.js가 맞춘다.
export const ledSpan = { value: 200 };
export const BRIDGE = { z: -28, y: 8.5, half: 190 };

function makeBridge() {
  const g = new THREE.Group(), H = BRIDGE.half, Y = BRIDGE.y;
  const dark = shader(LIT_VERT, `uniform vec3 uFlash; varying vec3 vP, vN;
    void main(){ gl_FragColor = vec4(vec3(.022,.023,.045) + uFlash * .025 * max(vN.y + vN.z * .5, 0.), 1.); }`);
  const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark); m.position.set(x, y, z); g.add(m); };
  box(H * 2, 1.1, 9, 0, Y, 0);
  box(H * 2, .7, 7, 0, Y - 3.6, 0);
  for (let x = -H; x <= H; x += 19) { box(2, Y, 5.5, x, Y / 2 - .4, 0); box(4, 1, 8, x, .4, 0); }

  // 다리 조명 자체가 게이지다. 충전한 만큼 왼쪽부터 무지개로 켜진다.
  const led = shader(
    `varying float vU; void main(){ vec4 w = modelMatrix * vec4(position,1.); vU = w.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
    `${RAINBOW} uniform float uTime, uCharge, uSpan; varying float vU;
    void main(){
      float u = vU / uSpan + .5; float on = smoothstep(uCharge + .004, uCharge - .004, u) * step(.001, uCharge);
      vec3 idle = vec3(1.,.62,.3) * .42;
      vec3 hot = (rainbow(u * .85 - uTime * .12) * .85 + .15) * (1.5 + .4 * sin(u * 60. - uTime * 9.));
      float edge = exp(-pow((u - uCharge) * 70., 2.)) * step(.002, uCharge) * step(uCharge, .998);
      gl_FragColor = vec4(mix(idle, hot, on) + edge * vec3(3.,2.8,2.4), 1.);
    }`, {}, { uSpan: ledSpan });
  const strip = (y, z, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(H * 2, h, .25), led); m.position.set(0, y, z); g.add(m); };
  strip(Y + .75, 4.6, .32); strip(Y - 3.3, 3.7, .2);
  for (const [cx, span, rise] of [[-76, 38, 13], [0, 38, 19], [76, 38, 13]]) {
    for (const z of [-4, 4]) {
      const curve = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
        const u = i / 12 - 1; return new THREE.Vector3(cx + u * span, Y + .5 + rise * (1 - u * u), z);
      }));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, z > 0 ? .3 : .2, 6), led));
    }
    for (let i = -5; i <= 5; i++) { const u = i / 6; box(.22, rise * (1 - u * u), .22, cx + u * span, Y + .5 + rise * (1 - u * u) / 2, 4); }
  }

  // 달리는 차
  const n = 150, pos = new Float32Array(n * 3), lane = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([Math.random() * H * 2, Y + 1.3, i % 2 ? 2.2 : -2.2], i * 3); lane[i] = (i % 2 ? 1 : -1) * (10 + Math.random() * 5); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aLane', new THREE.BufferAttribute(lane, 1));
  const cars = new THREE.Points(geo, shader(
    `uniform float uTime, uScale; attribute float aLane; varying vec3 vC;
    void main(){ vec3 p = position; p.x = mod(p.x + aLane * uTime, ${(H * 2).toFixed(1)}) - ${H.toFixed(1)};
      vC = aLane > 0. ? vec3(1.,.12,.08) : vec3(1.,.93,.78); vec4 mv = modelViewMatrix * vec4(p,1.);
      gl_Position = projectionMatrix * mv; gl_PointSize = .75 * uScale / -mv.z; }`,
    `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * pow(max(1. - d, 0.), 2.) * 1.6, 1.); }`, GLOW));
  cars.frustumCulled = false; g.add(cars);
  g.position.z = BRIDGE.z; g.rotation.y = .1;
  g.add(makeFountain());
  return g;
}


function makeFountain() {
  // 반포대교 달빛무지개분수
  const n = 9000, H = 150, pos = new Float32Array(n * 3), seed = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    pos.set([(Math.round((Math.random() - .5) * 130) / 130) * H * 2 + (Math.random() - .5) * .5, BRIDGE.y - 1, 4.8], i * 3);
    seed.set([Math.random(), Math.random()], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  const p = new THREE.Points(geo, shader(
    `${RAINBOW} uniform float uTime, uFountain, uScale; attribute vec2 aSeed; varying vec3 vC; varying float vA;
    void main(){
      float t = fract(aSeed.x + uTime * .5) * 2.; float pw = uFountain * (.8 + .2 * sin(position.x * .09 + uTime * 1.6));
      vec3 p = position;
      p.z += t * (3. + 9. * pw) + (aSeed.y - .5) * t * .8;
      p.y += t * (1. + 9.5 * pw) - 5.4 * t * t; p.x += (aSeed.y - .5) * t * .9;
      vC = rainbow(position.x / 150. - uTime * .06) * .8 + .2;
      vA = smoothstep(0., .15, t) * smoothstep(-.2, 1., p.y) * (.12 + .45 * uFountain);
      vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv; gl_PointSize = .62 * uScale / -mv.z;
    }`,
    `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * vA * pow(max(1. - d, 0.), 1.5), 1.); }`, GLOW));
  p.frustumCulled = false; return p;
}

function makeLights() {
  // 강변 가로등과 물 위 소원등
  const pos = [], col = [], sz = [];
  for (let x = -300; x <= 300; x += 7) { pos.push(x, 5, -136); col.push(1, .62, .28); sz.push(1.9); }
  for (let i = 0; i < 46; i++) {
    const z = 48 - Math.random() * 62; pos.push((Math.random() - .5) * (150 - z), .55, z);
    col.push(1, .42 + Math.random() * .25, .14); sz.push(-(.8 + Math.random() * .5));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sz, 1));
  const p = new THREE.Points(geo, shader(
    `uniform float uTime, uScale; attribute vec3 aCol; attribute float aSize; varying vec3 vC;
    void main(){ vec3 p = position; float f = 1.;
      if (aSize < 0.) { p.x += sin(uTime * .12 + position.z) * 3.; p.y += sin(uTime * 1.2 + position.x) * .1; f = .8 + .2 * sin(uTime * 5. + position.x * 9.); }
      vC = aCol * f; vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv; gl_PointSize = abs(aSize) * uScale / -mv.z; }`,
    `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (pow(max(1. - d, 0.), 3.) * 1.3 + smoothstep(.32, .2, d) * .7), 1.); }`, GLOW));
  p.frustumCulled = false; return p;
}

function makeWater(size) {
  const water = new Reflector(new THREE.PlaneGeometry(1000, 400), {
    textureWidth: size, textureHeight: size, multisample: 0, clipBias: .002,
    shader: {
      name: 'HanRiver',
      uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `${NOISE} uniform sampler2D tDiffuse; uniform vec3 color; uniform float uTime; varying vec4 vUv; varying vec3 vW;
        float wave(vec2 p){ return noise(p * vec2(.16,.5) + vec2(uTime * .25, uTime * .5)) + .5 * noise(p * vec2(.5,1.4) - vec2(uTime * .4, uTime * .7)) + .25 * noise(p * vec2(1.3,3.1) + uTime); }
        void main(){
          vec2 p = vW.xz; float e = .12, h = wave(p);
          vec2 n = vec2(wave(p + vec2(e,0.)) - h, wave(p + vec2(0.,e)) - h) / e;
          float dist = length(cameraPosition - vW); float k = 1. / (1. + dist * .014);
          vec2 uv = vUv.xy / vUv.w + n * vec2(.022,.05) * k;
          vec3 c = vec3(0.); float s = 0.;
          for (int i = -3; i <= 3; i++) { float w = 1. - abs(float(i)) * .22; c += texture2D(tDiffuse, clamp(uv + vec2(0., float(i) * .011 * k), .001, .999)).rgb * w; s += w; }
          c = min(c / s, vec3(4.));
          vec3 v = normalize(cameraPosition - vW);
          float fr = mix(.42, .95, pow(1. - max(dot(v, normalize(vec3(-n.x * .3, 1., -n.y * .3))), 0.), 3.));
          gl_FragColor = vec4(c * fr * vec3(.82,.92,1.) + color * (.6 + .4 * h), 1.);
        }`,
    },
    color: 0x060d1c,
  });
  water.rotation.x = -Math.PI / 2; water.position.z = -60;
  return water;
}

export function buildScene(waterSize) {
  const scene = new THREE.Scene(), water = makeWater(waterSize);
  scene.add(makeSky(), makeMountain(), makeLandmarks(), makeCity(), makeBridge(), makeLights(), water);
  return { scene, water };
}
