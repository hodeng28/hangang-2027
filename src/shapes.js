// 글자·그림을 불꽃이 멈출 좌표로 바꾼다 (가로 폭 1 기준, 중심 0)
function sample(draw, count, w = 640, h = 320) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  draw(g, w, h);
  const px = g.getImageData(0, 0, w, h).data, hit = [];
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (px[(y * w + x) * 4 + 3] > 128) {
    hit.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  // 고르게 뽑아야 획이 뭉치지 않는다
  const out = [], step = hit.length / count, s = x1 - x0;
  for (let i = 0; i < count; i++) {
    const [x, y] = hit[Math.floor((i + Math.random()) * step) % hit.length];
    out.push([(x - (x0 + x1) / 2) / s, -(y - (y0 + y1) / 2) / s]);
  }
  return out;
}

export const textShape = (text, count) => sample((g, w, h) => {
  g.font = '260px "Black Han Sans", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2, w * .96);
}, count);

// 글자 하나를 고른 간격의 점으로 바꾼다. 좌표는 글자 크기 1 기준이고 이모지는 원래 색을 살린다
export function glyph(char, count) {
  const c = document.createElement('canvas'), S = 220, E = 160; c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = `700 ${E}px "Gothic A1", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.fillText(char, S / 2, S / 2);
  const width = g.measureText(char).width / E, px = g.getImageData(0, 0, S, S).data, hit = [], out = [];
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) if (px[(y * S + x) * 4 + 3] > 128) hit.push([x, y]);
  for (let i = hit.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [hit[i], hit[j]] = [hit[j], hit[i]]; }
  // 서로 너무 가까운 점은 버려서 획이 뭉치지 않게 한다
  const gap = Math.max(Math.sqrt(hit.length * 4 / count) * .8, 3) ** 2;
  for (const [x, y] of hit) {
    if (out.length >= count) break;
    if (out.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 < gap)) continue;
    const o = (y * S + x) * 4; out.push([x, y, px[o] / 255, px[o + 1] / 255, px[o + 2] / 255]);
  }
  return { width, points: out.map(([x, y, r, gg, b]) => [(x - S / 2) / E, (S / 2 - y) / E, r, gg, b]) };
}

export const heartShape = (count) => sample((g, w, h) => {
  g.lineWidth = 16; g.beginPath();
  for (let a = 0; a <= Math.PI * 2 + .01; a += .05) {
    const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    g.lineTo(w / 2 + x * 8, h / 2 - y * 8);
  }
  g.stroke();
}, count);

export const starShape = (count) => sample((g, w, h) => {
  g.lineWidth = 15; g.beginPath();
  for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 58 : 138; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + 12 + Math.sin(a) * r); }
  g.stroke();
}, count);

// 우상향 캔들 차트. 가로로 8등분한 칸마다 봉 하나라서 칸별로 색을 줄 수 있다
export const chartShape = (count) => sample((g) => {
  [[236, 44], [204, 56], [212, 34], [160, 62], [118, 66], [130, 36], [70, 74], [22, 86]].forEach(([y, h], i) => {
    const x = 8 + i * 79; g.fillRect(x, y, 62, h); g.fillRect(x + 26, y - 16, 10, h + 32);
  });
}, count, 640, 330);

export const arrowShape = (count) => sample((g) => {
  g.lineWidth = 22; g.beginPath(); g.moveTo(20, 290); g.lineTo(200, 180); g.lineTo(300, 235); g.lineTo(585, 45); g.stroke();
  g.beginPath(); g.moveTo(480, 32); g.lineTo(600, 32); g.lineTo(600, 150); g.stroke();
}, count);

// 2027년은 정미년, 붉은 양의 해
export const sheepShape = (count) => sample((g) => {
  g.lineWidth = 11;
  const puffs = 11; g.beginPath();
  for (let i = 0; i <= puffs * 12; i++) {
    const a = i / (puffs * 12) * Math.PI * 2, r = 1 + .13 * Math.abs(Math.sin(a * puffs / 2));
    g.lineTo(290 + Math.cos(a) * 118 * r, 145 + Math.sin(a) * 78 * r);
  }
  g.stroke();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(425, 118, 47, 58, .25, 0, 7); g.fill();
  g.globalCompositeOperation = 'source-over'; g.beginPath(); g.ellipse(425, 118, 36, 47, .25, 0, 7); g.stroke();
  g.beginPath(); g.arc(432, 108, 7, 0, 7); g.fill();
  g.beginPath(); g.moveTo(392, 92); g.quadraticCurveTo(355, 88, 352, 118); g.stroke();
  for (const x of [225, 262, 325, 360]) { g.beginPath(); g.moveTo(x, 232); g.lineTo(x, 288); g.stroke(); }
}, count);
