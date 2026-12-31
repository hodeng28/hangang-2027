import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildScene, shared, ledSpan, BRIDGE } from './scene.js';
import { Fireworks, PALETTE } from './fireworks.js?v=4';
import { textShape, heartShape, sheepShape, starShape, chartShape, arrowShape } from './shapes.js?v=4';
import { Sound } from './audio.js?v=4';

const $ = (id) => document.getElementById(id);
const NEW_YEAR = Date.parse('2027-01-01T00:00:00+09:00');
const FILL_SEC = 2.2, FINALE_SEC = 19;
const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); }
catch { document.body.classList.add('unsupported'); throw new Error('WebGL을 사용할 수 없습니다'); }
let ratio = Math.min(devicePixelRatio, small ? 1.5 : 1.75);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

const { scene, water } = buildScene(small ? 512 : 1024);
const camera = new THREE.PerspectiveCamera(55, 1, .5, 2000);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .7, .6, .55);
composer.addPass(bloom); composer.addPass(new OutputPass());

const sound = new Sound();
const flash = new THREE.Color(); let shake = 0;
const fw = new Fireworks(small ? 80000 : 200000, {
  onLaunch: (s) => sound.launch(s),
  onBurst: (s) => {
    sound.burst(s);
    flash.lerp(s.color, .6).multiplyScalar(1).addScalar(.12);
    shared.uFlashPos.value.set(s.x, s.y, s.z); flashPower = Math.min(flashPower + s.size / 26, calm ? .7 : 2 * room * room);
    if (!calm) shake = Math.min(shake + s.size / 90, .7);
  },
});
scene.add(fw.points);
let flashPower = 0;

let room = 1, viewWidth = 150; // 불꽃이 터지는 거리에서 화면에 보이는 가로 폭
function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 66 : 55; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
  const tan = Math.tan(camera.fov * Math.PI / 360);
  shared.uScale.value = h * ratio / (2 * tan);
  viewWidth = 2 * tan * 155 * camera.aspect;
  // 좁은 화면에서는 불꽃이 한곳에 겹쳐 하얗게 뜨므로 양과 빛을 줄인다
  room = THREE.MathUtils.clamp(viewWidth / 150, .5, 1); bloom.strength = .7 * room;
  ledSpan.value = Math.min(2 * tan * (95 - BRIDGE.z) * camera.aspect * .98, BRIDGE.half * 2);
}
addEventListener('resize', resize); resize();

/* ---------- 게이지 ---------- */
// 한 번 누르면 저절로 차오르고, 차는 동안 더 누르면 빨라진다
let charge = 0, charging = false, finaleAt = -1, nextShell = .1, idleAt = 1.2;
const inFinale = () => finaleAt >= 0;
const spot = () => (Math.random() - .5) * Math.min(viewWidth * .8, 135);

function press(e) {
  sound.unlock(); $('wish').blur();
  const touch = e?.clientX != null;
  fw.random({
    x: touch ? (e.clientX / innerWidth - .5) * viewWidth * .9 : spot(),
    y: touch ? THREE.MathUtils.clamp(92 - (e.clientY / innerHeight) * 90, 36, 84) : 60, size: 17 * Math.max(room, .7), rise: .8,
  });
  if (inFinale()) return;
  if (charging) charge = Math.min(charge + .05, 1);
  charging = true; document.body.classList.add('charging');
}
$('view').addEventListener('pointerdown', press);
$('gauge').addEventListener('pointerdown', () => press());
$('fire').addEventListener('click', () => press());
const isKey = (e) => (e.code === 'Space' || e.code === 'Enter') && !e.target.closest?.('button, input');
addEventListener('keydown', (e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) press(); } });
// 한글 조합 중의 Enter는 글자 확정이므로 무시한다
$('wish').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) press(); });
$('sound').addEventListener('click', () => {
  const on = sound.toggle(); $('sound').setAttribute('aria-pressed', String(on)); $('sound').textContent = on ? '소리 끄기' : '소리 켜기';
});

/* ---------- 빠바바박 문구 ---------- */
const chars = (t) => (Intl.Segmenter ? [...new Intl.Segmenter('ko').segment(t)].map((g) => g.segment) : [...t]);
let letters = [], wishFrom = 0;

// "2027년" + 소원. 소원은 이 화면에서만 쓰고 어디에도 저장하거나 보내지 않는다.
function buildText() {
  const typed = $('wish').value.trim().replace(/\s+/g, ' ') || '주식대박';
  const wish = /[!?~.♥]$/.test(typed) ? typed : typed + '!', box = $('slam');
  box.replaceChildren(); box.style.fontSize = ''; letters = [];
  for (const [text, hot] of [['2027년', false], [wish, true]]) {
    const line = document.createElement('b'); if (hot) wishFrom = letters.length;
    for (const c of chars(text)) {
      if (c === ' ') { line.append('\u2002'); continue; }
      const el = document.createElement('i'), i = letters.length; el.textContent = el.dataset.c = c;
      el.className = (hot ? 'hot' : '') + (/\p{Extended_Pictographic}/u.test(c) ? ' emoji' : '');
      el.style.setProperty('--i', i); el.style.setProperty('--r', `${i % 2 ? 28 : -28}deg`); line.append(el); letters.push(el);
    }
    box.append(line);
  }
  box.classList.toggle('long', chars(wish).length > 6); // 길면 두 줄로
  const widest = box.classList.contains('long') ? Math.max(...[...box.children].map((l) => l.offsetWidth)) : [...box.children].reduce((w, l) => w + l.offsetWidth, 0) * 1.05;
  const fit = (innerWidth - 48) / widest; if (fit < 1) box.style.fontSize = `${fit}em`;
  document.querySelector('h1').setAttribute('aria-label', `2027년 ${wish} 새해 복 많이 받으세요`);
}
const ray = new THREE.Vector3();

function hit(el, power) {
  sound.slam(power); navigator.vibrate?.(25);
  if (calm) return;
  shake = Math.min(shake + power * .7, 1.3);
  const d = 9 * power, r = () => (Math.random() - .5) * d * 2;
  document.querySelector('h1').animate([{ translate: `${r()}px ${d}px` }, { translate: `${r()}px ${-d / 2}px` }, { translate: '0 0' }], 130);
  // 글자의 화면 위치를 3D 공간으로 옮겨 그 자리에서 불똥을 튀긴다
  const b = el.getBoundingClientRect();
  ray.set((b.left + b.width / 2) / innerWidth * 2 - 1, 1 - (b.top + b.height / 2) / innerHeight * 2, .5).unproject(camera).sub(camera.position).normalize();
  const p = ray.multiplyScalar(48).add(camera.position), hot = el.className.includes('hot');
  for (let i = 0; i < 46 * power; i++) {
    const a = Math.random() * Math.PI * 2, v = (14 + Math.random() * 30) * power * room;
    fw.emit(p.x, p.y, p.z, Math.cos(a) * v, Math.sin(a) * v + 5, Math.random() * 6, hot && i % 3 ? PALETTE.red : PALETTE.gold, .45 + Math.random() * .6, .34, 2.4, 16, 0, 9, .014);
  }
}

function slamText() {
  buildText(); let at = .1;
  letters.forEach((el, i) => {
    const hot = i >= wishFrom, power = i >= letters.length - 3 ? 1.5 : hot ? 1.15 : .7;
    if (i === wishFrom) at += .22; // "2027년" 다음에 한 박자 쉬고
    fw.after(at, () => el.classList.add('in')); fw.after(at + .17, () => hit(el, power));
    at += hot ? .17 : .085;
  });
}

/* ---------- 피날레: 다섯 가지 쇼 ---------- */
const P = PALETTE, any = (a) => a[Math.floor(Math.random() * a.length)];
const wide = () => Math.min(viewWidth, 150), W = (f) => wide() * f;
const at = (t, fn) => fw.after(t, fn), shell = (t, o) => at(t, () => fw.launch(typeof o === 'function' ? o() : o));
const dots = (n) => Math.round(n * (small ? .6 : 1));

// 모양 불꽃. span은 화면 폭에 대한 비율, max는 넓은 화면에서의 한계
const figure = (t, shape, span, max, o) => shell(t, () => ({ x: 0, y: 64, z: -60, type: 'shape', shape, size: Math.min(viewWidth * span, max), life: 4.6, dot: .95, ...o }));
const year = (colors, t = 2.9) => figure(t, textShape('2027', dots(1900)), .82, 118, { colors, rise: 1.2, life: 6, dot: viewWidth < 100 ? .8 : 1.15 });
const barrage = (from, count, types, colors) => {
  const n = Math.round(count * room);
  for (let i = 0; i < n; i++) shell(from + i * 3.6 / n, () => ({ x: W((Math.random() - .5) * .95), y: 42 + Math.random() * 42, size: (20 + Math.random() * 16) * room, rise: .9, type: any(types), color: any(colors) }));
};
const ending = (type, colors, size = 40) => { for (let i = 0; i < 5; i++) shell(15.3 + i * .12, () => ({ x: W((i - 2) * .22), y: 74 - Math.abs(i - 2) * 4, type, size: size * room, color: any(colors) })); };
const sides = (types, colors) => { for (let i = 0; i < 6; i++) shell(5.2 + i * .45, () => ({ x: W(i % 2 ? .42 : -.42), y: 32 + Math.random() * 10, z: -80, size: 13, type: any(types), color: any(colors) })); };

// 다리에서 뿜는 여는 불기둥도 쇼마다 순서가 다르다
const opening = (order, colors) => {
  for (let i = 0; i <= 12; i++) {
    const u = i / 12 - .5, c = colors[i % colors.length], lean = -Math.sign(u);
    if (order === 'cross') at(i * .08, () => { fw.comet(W(u), lean, c); fw.comet(W(-u), -lean, c); });
    if (order === 'sweep') { at(i * .07, () => fw.comet(W(u), .6, c)); at(1.1 + i * .07, () => fw.comet(W(-u), -.6, c)); }
    if (order === 'bloom') at(Math.abs(u) * 1.8, () => fw.comet(W(u), u * 2.4, c));
    if (order === 'climb') at(i * .11, () => { for (let k = 0; k <= i / 5; k++) fw.comet(W(u), .3, c); });
  }
};

const shows = {
  classic() {
    opening('cross', [P.red, P.gold, P.cyan, P.pink]);
    for (const [t, f, y] of [[.5, -.3, 62], [.7, .3, 62], [1, 0, 74]]) shell(t, { x: W(f), y, type: 'double', size: 26 * room });
    year([P.red, P.gold, P.gold, P.coral]); sides(['peony', 'ring', 'crackle'], [P.cyan, P.green, P.violet, P.pink]);
    figure(8.4, sheepShape(dots(800)), .5, 58, { x: W(-.2), color: P.coral });
    figure(9.1, heartShape(dots(420)), .3, 38, { x: W(.29), y: 68, color: P.pink, life: 4 });
    barrage(11.6, 28, ['peony', 'double', 'ring', 'crackle', 'palm', 'rainbow'], Object.values(P)); ending('willow', [P.gold]);
  },
  gold() {
    const G = [P.gold, P.gold, P.white, P.coral];
    opening('bloom', G);
    for (const f of [-.34, 0, .34]) shell(.6 + Math.abs(f), { x: W(f), y: 68, type: 'willow', size: 28 * room, color: P.gold });
    year([P.gold, P.white, P.white, P.gold]); sides(['crackle', 'palm'], G);
    figure(7.6, textShape('福', dots(900)), .5, 46, { y: 62, color: P.gold });
    at(9.6, () => fw.curtain(W(1), 82, 4.2, G));
    barrage(12, 16, ['palm', 'crackle', 'split'], G); ending('willow', [P.gold], 44);
  },
  cosmos() {
    const N = [P.violet, P.blue, P.cyan, P.pink];
    opening('sweep', N);
    for (const [t, f] of [[.5, -.32], [.8, .32], [1.1, 0]]) shell(t, { x: W(f), y: 66, type: 'spiral', size: 25 * room, color: any(N) });
    year([P.cyan, P.blue, P.violet, P.pink]); sides(['saturn', 'ring'], N);
    for (const [t, f, y] of [[8, -.33, 54], [8.3, 0, 72], [8.6, .33, 54]]) figure(t, starShape(dots(330)), .27, 32, { x: W(f), y, color: any([P.cyan, P.gold, P.pink]) });
    shell(9.6, { x: 0, y: 48, type: 'saturn', size: 24 * room, color: P.gold });
    barrage(11.6, 24, ['spiral', 'saturn', 'spiral', 'crackle'], N); ending('saturn', N, 28);
  },
  bloom() {
    const F = [P.pink, P.coral, P.violet, P.red, P.white];
    opening('bloom', [P.pink, P.green, P.coral]);
    for (const [t, f, y] of [[.5, 0, 72], [.8, -.3, 60], [.8, .3, 60]]) shell(t, { x: W(f), y, type: 'flower', size: 27 * room, color: any(F) });
    year([P.pink, P.coral, P.pink, P.violet]); sides(['flower'], F);
    for (let i = 0; i < 5; i++) figure(7.8 + i * .4, heartShape(dots(280)), .24, 27, { x: W((i - 2) * .2), y: i % 2 ? 50 : 70, color: F[i], life: 3.6 });
    barrage(11.6, 26, ['flower', 'flower', 'double', 'peony'], [...F, P.gold]); ending('flower', F, 34);
  },
  bull() {
    const R = [P.red, P.red, P.gold, P.coral];
    opening('climb', R);
    for (let i = 0; i < 5; i++) shell(.4 + i * .2, { x: W(i * .18 - .36), y: 44 + i * 9, type: 'peony', size: (13 + i * 3) * room, color: i === 4 ? P.gold : P.red });
    year([P.red, P.gold, P.gold, P.red]); sides(['split', 'crackle'], R);
    figure(7.7, chartShape(dots(1300)), .8, 84, { y: 62, colors: [P.red, P.red, P.blue, P.red, P.red, P.blue, P.red, P.red], life: 5 });
    figure(9.6, arrowShape(dots(650)), .84, 92, { y: 66, z: -56, color: P.gold, life: 4 });
    barrage(12.2, 24, ['split', 'peony', 'rainbow', 'palm'], R); ending('split', R, 30);
  },
};

// 다섯 쇼를 섞어서 하나씩 꺼내므로 다 볼 때까지 겹치지 않는다. ?show=gold 처럼 고를 수도 있다
let deck = [], lastShow = '';
function nextShow() {
  const asked = new URLSearchParams(location.search).get('show');
  if (Object.hasOwn(shows, asked)) return asked;
  if (!deck.length) {
    deck = Object.keys(shows).map((k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    if (deck.at(-1) === lastShow) deck.unshift(deck.pop());
  }
  return (lastShow = deck.pop());
}

function finale() {
  if (inFinale()) return;
  finaleAt = fw.now; charge = 1; nextShell = .1; charging = false;
  document.body.classList.remove('charging'); document.body.classList.add('finale');
  $('wish').blur(); slamText(); sound.bell(); navigator.vibrate?.(200);
  const name = document.body.dataset.show = nextShow(); shows[name]();
}

/* ---------- 새해 카운트다운 ---------- */
let lastLeft = null, midnight = false;
function tickClock() {
  const left = Math.ceil((NEW_YEAR - Date.now()) / 1000), el = $('clock');
  if (left === lastLeft) return;
  const p = (n) => String(n).padStart(2, '0');
  if (left > 0) {
    const d = Math.floor(left / 86400);
    el.textContent = `${d ? d + '일 ' : ''}${p(Math.floor(left / 3600) % 24)}:${p(Math.floor(left / 60) % 60)}:${p(left % 60)}`;
    $('clock-label').textContent = '2027년까지';
  } else {
    el.textContent = '2027'; $('clock-label').textContent = '새해가 밝았습니다';
    if (lastLeft > 0) midnight = true; // 보고 있는 동안 자정이 되면 자동으로 터진다
  }
  $('count').textContent = left > 0 && left <= 10 ? left : '';
  lastLeft = left;
}

/* ---------- 루프 ---------- */
const look = new THREE.Vector2(), aim = new THREE.Vector2();
addEventListener('pointermove', (e) => aim.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
const clock = new THREE.Clock(); let slow = 0, shown = -1, fountain = .25;

function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, .05), t = (shared.uTime.value += dt);
  water.material.uniforms.uTime.value = t;
  tickClock();
  // 다른 쇼가 진행 중이면 끝나자마자 이어서 터뜨린다
  if (midnight && !inFinale()) { midnight = false; finale(); }

  if (inFinale()) {
    charge = Math.max(1 - (t - finaleAt) / FINALE_SEC, 0);
    if (!charge) { finaleAt = -1; idleAt = t + 3; document.body.classList.remove('finale'); }
  } else if (charging) {
    charge = Math.min(charge + dt / FILL_SEC, 1);
    if (charge >= nextShell) { nextShell += .2; fw.random({ x: spot(), size: 14 + charge * 12 }); }
    if (charge >= 1) finale();
  } else {
    if (t > idleAt) { idleAt = t + 2.4 + Math.random() * 2; fw.random({ x: spot() }); }
  }
  sound.charge(charge, charging);
  fw.update();

  shared.uCharge.value = inFinale() ? 1 : charge;
  fountain += ((inFinale() ? 1.15 : .25 + charge * .75) - fountain) * dt * 2.5; shared.uFountain.value = fountain;
  flashPower *= Math.exp(-dt * 3.2); shared.uFlash.value.copy(flash).multiplyScalar(flashPower * 1.5);

  look.lerp(aim, 1 - Math.exp(-dt * 2.5)); shake *= Math.exp(-dt * 5);
  const drift = calm ? 0 : Math.sin(t * .09) * 5;
  camera.position.set(drift + look.x * 16 + Math.sin(t * 61) * shake * .4, 9 - look.y * 5 + Math.sin(t * 53) * shake * .4, 95 - (inFinale() && !calm ? 5 : 0) * Math.sin(Math.min((t - finaleAt) / FINALE_SEC, 1) * Math.PI));
  camera.lookAt(look.x * 8, 31, -60);

  const pct = Math.round(charge * 100);
  if (pct !== shown) { shown = pct; $('fill').style.clipPath = `inset(0 ${100 - pct}% 0 0 round 9px)`; $('pct').textContent = pct; $('gauge').setAttribute('aria-valuenow', pct); }
  composer.render();

  // 느린 기기에서는 해상도를 단계적으로 낮춘다
  if (raw < .25) slow = slow * .97 + (raw > 1 / 38 ? 1 : 0) * .03;
  if (slow > .75 && ratio > .8) { ratio = Math.max(ratio * .8, .75); slow = 0; resize(); }
}

// 불꽃 글자가 이 글꼴로 그려지므로 미리 불러둔다. 실패해도 기본 글꼴로 진행한다.
document.fonts?.load('260px "Black Han Sans"', '2027').catch(() => {});
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => clock.getDelta());
