import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildScene, shared, ledSpan, BRIDGE } from './scene.js';
import { Fireworks, PALETTE } from './fireworks.js?v=6';
import { textShape, heartShape, sheepShape, starShape, glyph, chartShape, arrowShape } from './shapes.js?v=6';
import { Sound } from './audio.js?v=6';
import { CHAT } from './chat-config.js?v=7';
import { censor } from './filter.js';

const $ = (id) => document.getElementById(id);
const NEW_YEAR = Date.parse('2027-01-01T00:00:00+09:00');
const FILL_SEC = 2.2, FINALE_SEC = 10;

/* ---------- Supabase: 소원 저장 및 다른 사람 소원 표시 ---------- */
let supaClient = null;
const initSupabase = () => {
  if (!CHAT.url || !CHAT.key || supaClient) return false;
  if (!window.supabase) return false;
  supaClient = window.supabase.createClient(CHAT.url, CHAT.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return true;
};
// 채팅에서 라이브러리 로드하므로 반복 시도
const tryInit = () => { if (!initSupabase()) setTimeout(tryInit, 500); };
setTimeout(tryInit, 1000);

// 소원 저장 (10분 보관)
const saveWish = async (content) => {
  initSupabase(); // 혹시 안 됐으면 다시 시도
  if (!supaClient || !content) return;
  try { await supaClient.from('wishes').insert({ content }); } catch (e) { console.log('소원 저장 실패:', e); }
};

// 다른 사람 소원 불러오기 (최신 5개, 뉴스티커처럼 순환)
let otherWishes = [], tickerIndex = 0, lastWishId = 0, wishIndex = 0;
const wishTicker = document.getElementById('wish-ticker');
const tickerText = document.getElementById('ticker-text');

// 티커 텍스트 변경 (애니메이션)
const showNextWish = () => {
  if (!otherWishes.length) return;
  tickerText.classList.remove('changing');
  void tickerText.offsetWidth; // reflow 트리거
  tickerText.textContent = otherWishes[tickerIndex % otherWishes.length];
  tickerText.classList.add('changing');
  tickerIndex++;
};

// 3초마다 다음 소원으로 변경
setInterval(showNextWish, 3000);

const loadOtherWishes = async () => {
  initSupabase();
  if (!supaClient) return;
  try {
    const { data } = await supaClient.from('wishes').select('id, content').order('id', { ascending: false }).limit(5);
    if (data?.length) {
      if (data[0].id !== lastWishId) {
        lastWishId = data[0].id;
        otherWishes = data.map(w => w.content);
        if (wishTicker.hidden) { wishTicker.hidden = false; showNextWish(); }
      }
    }
    console.log('다른 소원:', otherWishes.length + '개');
  } catch (e) { console.log('소원 불러오기 실패:', e); }
};
// 60초(1분)마다 새 소원 확인
setInterval(loadOtherWishes, 60000);
// 시작할 때 한 번 불러오기
setTimeout(loadOtherWishes, 3000);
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
const flash = new THREE.Color(); let shake = 0, userTapped = false;
const vibrate = (ms) => userTapped && navigator.vibrate?.(ms);
const fw = new Fireworks(small ? 110000 : 260000, {
  onLaunch: (s) => sound.launch(s),
  onBurst: (s) => {
    if (s.type === 'glyph') { sound.slam(.8); vibrate(25); } else sound.burst(s);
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

/* ---------- 충전: 다리 조명이 차오르는 것으로 보여준다 ---------- */
// 한 번 누르면 저절로 차오르고, 차는 동안 더 누르면 빨라진다
let charge = 0, charging = false, finaleAt = -1, nextShell = .1, idleAt = 1.2, nextOtherWishAt = 8;
const inFinale = () => finaleAt >= 0;
const spot = () => (Math.random() - .5) * Math.min(viewWidth * .8, 135);

function press(e) {
  sound.unlock(); userTapped = true; $('wish').blur();
  const touch = e?.clientX != null;
  const x = touch ? (e.clientX / innerWidth - .5) * viewWidth * .9 : spot();
  const y = touch ? THREE.MathUtils.clamp(92 - (e.clientY / innerHeight) * 90, 36, 84) : 60;
  // 클릭하면 3발씩 터짐
  for (let i = 0; i < 3; i++) {
    fw.after(i * .15, () => fw.random({
      x: x + (Math.random() - .5) * 20,
      y: y + (Math.random() - .5) * 10,
      size: (14 + Math.random() * 8) * Math.max(room, .7), rise: .8,
    }));
  }
  if (inFinale()) return;
  if (charging) charge = Math.min(charge + .05, 1);
  charging = true; document.body.classList.add('charging');
}
$('view').addEventListener('pointerdown', press);
$('fire').addEventListener('click', () => press());
const isKey = (e) => (e.code === 'Space' || e.code === 'Enter') && !e.target.closest?.('button, input');
addEventListener('keydown', (e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) press(); } });
// 한글 조합 중의 Enter는 글자 확정이므로 무시한다
$('wish').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) press(); });
$('sound').addEventListener('click', () => {
  const on = sound.toggle(); $('sound').setAttribute('aria-pressed', String(on)); $('sound').textContent = on ? '소리 끄기' : '소리 켜기';
});

/* ---------- 빠바바박 소원 글자 ---------- */
const chars = (t) => (Intl.Segmenter ? [...new Intl.Segmenter('ko').segment(t)].map((g) => g.segment) : [...t]);

// 한 줄에 담기 어려우면 가운데와 가까운 띄어쓰기(없으면 한가운데)에서 두 줄로 나눈다
function splitLines(wish, max) {
  const c = chars(wish); if (c.length <= max) return [c];
  const mid = c.length / 2, gaps = c.map((v, i) => (v === ' ' ? i : -1)).filter((i) => i > 0).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid));
  const cut = gaps.length && Math.abs(gaps[0] - mid) < 3 ? gaps[0] : Math.ceil(mid);
  return [c.slice(0, cut), c.slice(cut)].map((l) => chars(l.join('').trim()));
}

// 넓은 화면에서는 점이 촘촘해 하얗게 번지므로 밝기를 낮춘다
const glow = small ? 1.25 : .85, wishRed = PALETTE.red.clone().multiplyScalar(glow), wishGold = PALETTE.gold.clone().multiplyScalar(glow * .8);

// 소원을 DB에 저장하고 불꽃 글자로 표시
function writeWish(start, wishText, isOther = false) {
  const raw = (wishText || $('wish').value).trim().replace(/\s+/g, ' ') || '주식대박';
  const typed = censor(raw); // 욕설 필터링
  const wish = /[!?~.♥]$/.test(typed) ? typed : typed + '!', width = Math.min(viewWidth * .88, 128);
  if (!isOther) {
    $('caption').textContent = `2027년 ${wish}`;
    saveWish(typed); // DB에 저장 (필터링된 버전)
  }
  const lines = splitLines(wish, 8).map((l) => l.map((c) => (c === ' ' ? { width: .35 } : { ...glyph(c, small ? 230 : 330), emoji: /\p{Extended_Pictographic}/u.test(c) })));
  const total = (l) => l.reduce((sum, g) => sum + g.width + .06, 0);
  const em = Math.min(width / Math.max(...lines.map(total)), lines.length > 1 ? 17 : 24);
  let when = start;
  lines.forEach((l, row) => {
    let x = -total(l) * em / 2; const y = (lines.length > 1 ? 53 : 56) + ((lines.length - 1) / 2 - row) * em * 1.12;
    for (const g of l) {
      const cx = x + g.width * em / 2; x += (g.width + .06) * em; if (!g.points) continue;
      fw.after(when, () => fw.launch({ x: cx, y, z: -58, type: 'glyph', points: g.points, emoji: g.emoji, size: em, color: wishRed, shine: wishGold, rise: .5, life: 5.8 - (when - start) * .3, dot: Math.max(em * .052, .5) }));
      when += .17;
    }
  });
}

/* ---------- 피날레: 10초 압축 화려한 쇼 ---------- */
const P = PALETTE, any = (a) => a[Math.floor(Math.random() * a.length)];
const wide = () => Math.min(viewWidth, 150), W = (f) => wide() * f;
// 10초에 맞게 압축 (0.45배속)
const T = (t) => t * 0.45;
const at = (t, fn) => fw.after(T(t), fn), shell = (t, o) => at(t, () => fw.launch(typeof o === 'function' ? o() : o));
const dots = (n) => Math.round(n * (small ? .7 : 1.2)); // 더 많은 점

// 모양 불꽃. span은 화면 폭에 대한 비율, max는 넓은 화면에서의 한계
const figure = (t, shape, span, max, o) => shell(t, () => ({ x: 0, y: 64, z: -60, type: 'shape', shape, size: Math.min(viewWidth * span, max), life: 3.5, dot: .95, ...o }));
const year = (colors) => figure(1, textShape('2027', dots(1300)), .62, 66, { colors, y: 88, rise: 1, life: 5, dot: viewWidth < 100 ? .7 : .85 });
const barrage = (from, count, types, colors) => {
  const n = Math.round(count * 2 * room); // 더 많이
  for (let i = 0; i < n; i++) shell(from + i * 2 / n, () => ({ x: (Math.random() - .5) * Math.min(viewWidth * .92, 230), y: 42 + Math.random() * 42, size: (22 + Math.random() * 18) * room, rise: .9, type: any(types), color: any(colors) }));
};
const ending = (type, colors, size = 44) => {
  for (const [wave, lift] of [[0, 0], [.5, -14]]) for (let i = 0; i < 7; i++) shell(16 + wave + i * .08, () => ({ x: W((i - 3) * .18), y: 76 + lift - Math.abs(i - 3) * 3, type, size: size * room * (wave ? .85 : 1), color: any(colors) }));
};
const sides = (types, colors) => { for (let i = 0; i < 24; i++) shell(2.5 + i * .25, () => ({ x: (i % 2 ? 1 : -1) * viewWidth * (viewWidth > 150 ? .3 + Math.random() * .1 : .42), y: 34 + Math.random() * 22, z: -80, size: 13 + Math.random() * 7, type: any(types), color: any(colors) })); };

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

// 2027년 붉은 양의 해. 모든 쇼에 나온다
const sheep = (t, color, o) => figure(t, sheepShape(dots(800)), .5, 58, { color, ...o });

const shows = {
  classic() {
    opening('cross', [P.red, P.gold, P.cyan, P.pink]);
    for (const [t, f, y] of [[.5, -.3, 62], [.7, .3, 62], [1, 0, 74]]) shell(t, { x: W(f), y, type: 'double', size: 26 * room });
    year([P.red, P.gold, P.gold, P.coral]); sides(['peony', 'ring', 'crackle'], [P.cyan, P.green, P.violet, P.pink]);
    sheep(8.4, P.coral, { x: W(-.2) });
    figure(9.1, heartShape(dots(420)), .3, 38, { x: W(.29), y: 68, color: P.pink, life: 4 });
    barrage(11.6, 28, ['peony', 'double', 'ring', 'crackle', 'palm', 'rainbow'], Object.values(P)); ending('willow', [P.gold]);
  },
  gold() {
    const G = [P.gold, P.gold, P.white, P.coral];
    opening('bloom', G);
    for (const f of [-.34, 0, .34]) shell(.6 + Math.abs(f), { x: W(f), y: 68, type: 'willow', size: 28 * room, color: P.gold });
    year([P.gold, P.white, P.white, P.gold]); sides(['crackle', 'palm'], G);
    figure(7.6, textShape('福', dots(900)), .36, 40, { x: W(.27), y: 62, color: P.gold }); sheep(7.9, P.coral, { x: W(-.2) });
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
    sheep(10.8, P.cyan);
    barrage(11.6, 24, ['spiral', 'saturn', 'spiral', 'crackle'], N); ending('saturn', N, 28);
  },
  bloom() {
    const F = [P.pink, P.coral, P.violet, P.red, P.white];
    opening('bloom', [P.pink, P.green, P.coral]);
    for (const [t, f, y] of [[.5, 0, 72], [.8, -.3, 60], [.8, .3, 60]]) shell(t, { x: W(f), y, type: 'flower', size: 27 * room, color: any(F) });
    year([P.pink, P.coral, P.pink, P.violet]); sides(['flower'], F);
    for (let i = 0; i < 5; i++) figure(7.8 + i * .4, heartShape(dots(280)), .24, 27, { x: W((i - 2) * .2), y: i % 2 ? 50 : 70, color: F[i], life: 3.6 });
    sheep(10.8, P.pink);
    barrage(11.6, 26, ['flower', 'flower', 'double', 'peony'], [...F, P.gold]); ending('flower', F, 34);
  },
  bull() {
    const R = [P.red, P.red, P.gold, P.coral];
    opening('climb', R);
    for (let i = 0; i < 5; i++) shell(.4 + i * .2, { x: W(i * .18 - .36), y: 44 + i * 9, type: 'peony', size: (13 + i * 3) * room, color: i === 4 ? P.gold : P.red });
    year([P.red, P.gold, P.gold, P.red]); sides(['split', 'crackle'], R);
    figure(7.7, chartShape(dots(1300)), .8, 84, { y: 62, colors: [P.red, P.red, P.blue, P.red, P.red, P.blue, P.red, P.red], life: 5 });
    figure(9.6, arrowShape(dots(650)), .84, 92, { y: 66, z: -56, color: P.gold, life: 4 });
    sheep(12.4, P.red);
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
  nextOtherWishAt = -1; // 다른 소원 표시 중단
  document.body.classList.remove('charging'); document.body.classList.add('finale');
  $('wish').blur(); writeWish(2.1, null, false); sound.bell(); vibrate(200);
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
    if (lastLeft > 0) {
      midnight = true; // 보고 있는 동안 자정이 되면 자동으로 터진다
      // 자정 종소리 12번!
      for (let i = 0; i < 12; i++) setTimeout(() => sound.bell(), i * 800);
    }
  }
  $('count').textContent = left > 0 && left <= 10 ? left : '';
  lastLeft = left;
}

/* ---------- 루프 ---------- */
const look = new THREE.Vector2(), aim = new THREE.Vector2();
addEventListener('pointermove', (e) => aim.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
const clock = new THREE.Clock(); let slow = 0, fountain = .25;

function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, .05), t = (shared.uTime.value += dt);
  water.material.uniforms.uTime.value = t;
  tickClock();
  // 다른 쇼가 진행 중이면 끝나자마자 이어서 터뜨린다
  if (midnight && !inFinale()) { midnight = false; finale(); }

  if (inFinale()) {
    charge = Math.max(1 - (t - finaleAt) / FINALE_SEC, 0);
    if (!charge) {
      finaleAt = -1; idleAt = t + 3; document.body.classList.remove('finale');
      wishIndex = 0;
      nextOtherWishAt = t + 6.5;
    }
  } else if (charging) {
    charge = Math.min(charge + dt / FILL_SEC, 1);
    if (charge >= nextShell) { nextShell += .2; fw.random({ x: spot(), size: 14 + charge * 12 }); }
    if (charge >= 1) finale();
  } else {
    // 배경 불꽃: 1~2초마다 2~3발씩 계속 터지게
    if (t > idleAt) {
      idleAt = t + 1 + Math.random() * 1;
      const count = 2 + Math.floor(Math.random() * 2); // 2~3발
      for (let i = 0; i < count; i++) {
        fw.after(i * .3, () => fw.random({ x: spot(), size: 12 + Math.random() * 14, rise: .7 + Math.random() * .3 }));
      }
    }
    // 다른 사람 소원 6.5초마다 불꽃으로 표시 (최신순)
    if (nextOtherWishAt > 0 && t > nextOtherWishAt && otherWishes.length > 0) {
      const wish = otherWishes[wishIndex % otherWishes.length];
      writeWish(fw.now, wish, true);
      wishIndex++;
      nextOtherWishAt = t + 6.5;
    }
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

  composer.render();

  // 느린 기기에서는 해상도를 단계적으로 낮춘다
  if (raw < .25) slow = slow * .97 + (raw > 1 / 38 ? 1 : 0) * .03;
  if (slow > .75 && ratio > .8) { ratio = Math.max(ratio * .8, .75); slow = 0; resize(); }
}

// 불꽃 글자가 이 글꼴로 그려지므로 미리 불러둔다. 실패해도 기본 글꼴로 진행한다.
document.fonts?.load('260px "Black Han Sans"', '2027').catch(() => {});
const loadWishFont = () => document.fonts?.load('700 160px "Gothic A1"', $('wish').value + '주식대박!').catch(() => {});
$('wish').addEventListener('input', loadWishFont); loadWishFont();
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => clock.getDelta());
