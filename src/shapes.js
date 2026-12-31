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

export const heartShape = (count) => sample((g, w, h) => {
  g.lineWidth = 16; g.beginPath();
  for (let a = 0; a <= Math.PI * 2 + .01; a += .05) {
    const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    g.lineTo(w / 2 + x * 8, h / 2 - y * 8);
  }
  g.stroke();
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
