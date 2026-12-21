/* Turns drawings and photos into scale positions + colours. World units: the view is 10 units tall. */
const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const TAU = Math.PI * 2;

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
}

/* The right half of the moth, painted in the collection's own colours. Origin = thorax. */
function paintMoth() {
  const W = 900, H = 1300, ox = 20, oy = 540, k = 800;
  const g = canvas(W, H);
  const X = (x) => ox + x * k, Y = (y) => oy + y * k;
  const fore = new Path2D(), hind = new Path2D();
  const curve = (p, pts) => {
    p.moveTo(X(pts[0][0]), Y(pts[0][1]));
    for (let i = 1; i < pts.length; i += 3) p.bezierCurveTo(...pts.slice(i, i + 3).flatMap(([x, y]) => [X(x), Y(y)]));
    p.closePath();
  };
  curve(fore, [[.02, -.07], [.2, -.36], [.56, -.62], [.98, -.6], [1.03, -.55], [.96, -.45], [.93, -.38], [.87, -.2], [.84, -.06], [.72, .1], [.5, .13], [.2, .08], [.02, .06]]);
  curve(hind, [[.02, 0], [.2, .02], [.45, .06], [.64, .1], [.8, .22], [.74, .44], [.57, .5], [.45, .54], [.42, .62], [.45, .72], [.48, .8], [.42, .9], [.33, .84], [.27, .79], [.31, .68], [.26, .54], [.2, .4], [.08, .26], [.02, .14]]);

  const eye = (x, y, r) => {
    [['#2b0f2e', 1.28], ['#f3c98b', 1.08], ['#2b0f2e', .88], ['#16706a', .72], ['#7fd6c0', .5], ['#1c0a20', .36]].forEach(([c, s]) => {
      g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), r * s * k, r * s * k * .9, 0, 0, TAU); g.fill();
    });
    g.strokeStyle = '#fff'; g.lineWidth = r * k * .1; g.beginPath(); g.arc(X(x), Y(y), r * k * .56, 3.5, 4.9); g.stroke();
  };
  const base = (path, stops, r) => {
    g.save(); g.clip(path);
    const f = g.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), r * k);
    stops.forEach(([o, c]) => f.addColorStop(o, c)); g.fillStyle = f; g.fillRect(0, 0, W, H);
  };
  const rim = (path, a, b) => { g.strokeStyle = '#2b0f2e'; g.lineWidth = a; g.stroke(path); g.strokeStyle = '#f3c98b'; g.lineWidth = b; g.stroke(path); };

  // hindwing: iridescent green and copper, from the Winged gown
  base(hind, [[0, '#5a1840'], [.2, '#b23a68'], [.34, '#1d7d72'], [.52, '#55b79b'], [.68, '#0f544f'], [.8, '#d9688f'], [1, '#7c1f52']], 1);
  g.fillStyle = '#c0764f';
  for (let i = 0; i < 90; i++) { const a = .12 + rand() * 1.3, d = .42 + rand() * .3; g.beginPath(); g.ellipse(X(Math.cos(a) * d), Y(Math.sin(a) * d), 8, 5, a, 0, TAU); g.fill(); }
  rim(hind, 34, 13); eye(.47, .3, .085); g.restore();

  // forewing: petal pink to blue, from Moth's Wings
  base(fore, [[0, '#3a1038'], [.16, '#7c1f52'], [.34, '#d64f7f'], [.5, '#f2a6bd'], [.6, '#5e78cf'], [.74, '#2c3f96'], [.86, '#e2839f'], [1, '#5a1840']], 1.16);
  const band = (d, w, c) => {
    g.strokeStyle = c; g.lineWidth = w; g.beginPath();
    for (let i = 0; i <= 60; i++) { const a = -1 + (i / 60) * 1.35, r = (d + Math.sin(i * .9) * .014) * k; g[i ? 'lineTo' : 'moveTo'](X(0) + Math.cos(a) * r, Y(0) + Math.sin(a) * r); }
    g.stroke();
  };
  band(.3, 15, '#2b0f2e'); band(.325, 7, '#f7dcc0'); band(.8, 17, '#2b0f2e'); band(.83, 8, '#f7dcc0');
  g.strokeStyle = 'rgba(43,15,46,.55)'; g.lineWidth = 5;
  for (let i = 0; i < 9; i++) { const a = -.82 + i * .115; g.beginPath(); g.moveTo(X(0), Y(0)); g.quadraticCurveTo(X(.45 * Math.cos(a - .1)), Y(.45 * Math.sin(a - .1)), X(1.15 * Math.cos(a)), Y(1.15 * Math.sin(a))); g.stroke(); }
  rim(fore, 40, 12); eye(.6, -.21, .092); g.restore();
  return { data: g.getImageData(0, 0, W, H).data, W, H, ox, oy, k };
}

/* Brick-laid sampling, like roof tiles, tuned to land close to `target` points */
function collect(data, W, H, target) {
  let area = 0;
  for (let i = 3; i < data.length; i += 28) if (data[i] > 128) area++;
  const step = Math.sqrt((area * 7) / target) * .985, pts = [];
  let row = 0;
  for (let y = step / 2; y < H; y += step, row++) for (let x = (row % 2 ? step * .75 : step * .25); x < W; x += step) {
    const px = Math.min(W - 1, Math.max(0, (x + (rand() - .5) * step * .5) | 0)), py = Math.min(H - 1, Math.max(0, (y + (rand() - .5) * step * .35) | 0));
    const i = (py * W + px) * 4;
    if (data[i + 3] > 128) pts.push([px, py, data[i], data[i + 1], data[i + 2]]);
  }
  return { pts, step };
}

/* rows of [x,y,z,size,r,g,b,angle] -> texture arrays, sorted left to right so neighbours travel together */
function pack(list, N) {
  while (list.length < N) { const p = list[(rand() * list.length) | 0].slice(); p[2] -= .02; list.push(p); }
  for (let i = list.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  list.length = N;
  list.sort((a, b) => a[0] - b[0]);
  const pos = new Float32Array(N * 4), col = new Uint8ClampedArray(N * 4);
  let halfWidth = 0, lo = 9, hi = -9;
  list.forEach((p, i) => {
    pos.set(p.slice(0, 4), i * 4); halfWidth = Math.max(halfWidth, Math.abs(p[0])); lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]);
    col[i * 4] = p[4]; col[i * 4 + 1] = p[5]; col[i * 4 + 2] = p[6];
    col[i * 4 + 3] = Math.round(((((p[7] % TAU) + TAU) % TAU) / TAU) * 255);
  });
  return { pos, col: new Uint8Array(col.buffer), halfWidth, lo, hi };
}

export function mothShape(N) {
  const m = paintMoth(), S = 5.1, out = [];
  const bodyN = Math.round(N * .05), antN = Math.round(N * .012);
  const { pts, step } = collect(m.data, m.W, m.H, (N - bodyN - antN * 2) / 2);
  const size = (step / m.k) * S;
  for (const [px, py, r, g, b] of pts) {
    const x = (px - m.ox) / m.k, y = (py - m.oy) / m.k, d = Math.hypot(x, y);
    for (const s of [1, -1]) {
      const a = Math.atan2(-y, x * s) + (rand() - .5) * .3, j = 1 + (rand() - .5) * .16;
      out.push([x * S * s, -y * S, .22 - d * .2 + (y < .02 ? .05 : 0), size, r * j, g * j, b * j, a - Math.PI / 2]);
    }
  }
  for (let i = 0; i < bodyN; i++) { // furry thorax and banded abdomen
    const a = rand() * TAU, y = .75 - rand() * 2.75;
    const r = y > .1 ? .3 * Math.sqrt(Math.max(.05, 1 - ((y - .28) / .55) ** 2)) : .235 * Math.sqrt(Math.max(.03, (y + 2.05) / 2.15));
    const c = y < .05 && Math.sin(y * 15) > .35 ? [243, 201, 139] : y > .45 ? [240, 169, 196] : [92, 26, 78], j = .8 + rand() * .4;
    out.push([Math.cos(a) * r, y, Math.sin(a) * r + .18, size * 1.05, c[0] * j, c[1] * j, c[2] * j, Math.PI + (rand() - .5) * .7 - Math.cos(a) * .5]);
  }
  for (let i = 0; i < antN * 2; i++) { // feathered antennae
    const s = i % 2 ? 1 : -1, u = rand(), q = rand() * .2 * Math.sin(Math.min(1, u * 1.15) * Math.PI);
    const x = .1 + u * 1.15, y = .78 + Math.sin(u * 1.75) * .95, t = Math.atan2(Math.cos(u * 1.75) * 1.66, 1.15) + (rand() < .5 ? -1.1 : 1.1);
    out.push([(x + Math.cos(t) * q) * s, y + Math.sin(t) * q, .2 + u * .3, size * .62, 60 + u * 130, 18 + u * 80, 56 + u * 30, (s > 0 ? t : Math.PI - t) - Math.PI / 2]);
  }
  return pack(out, N);
}

/* trace: the pixel height to read the cutout at, fixed so a sharper image file leaves the scales unchanged */
export async function dressShape(url, N, cropped, trace, height = 8.7) {
  const im = new Image(); im.src = url; await im.decode();
  const f = trace / im.naturalHeight;
  const W = Math.round(im.naturalWidth * f), H = Math.round(im.naturalHeight * f);
  const g = canvas(W, H); g.drawImage(im, 0, 0, W, H);
  const { data } = g.getImageData(0, 0, W, H), k = height / H, ext = [];
  for (let y = 0; y < H; y++) {
    let a = W, b = 0;
    for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 128) { if (x < a) a = x; b = x; }
    ext[y] = [a, b];
  }
  const { pts, step } = collect(data, W, H, N * .97);
  const edge = W * .07; // photos cropped by the frame fray out instead of ending in a line
  const out = pts.filter(([px]) => !cropped || rand() < Math.min(px, W - px) / edge + .1).map(([px, py, r, gg, b]) => {
    const [a, c] = ext[py], hw = Math.max(4, (c - a) / 2), u = (px - (a + c) / 2) / hw;
    const z = Math.min(hw * k * .42, .55) * Math.sqrt(Math.max(0, 1 - u * u)); // round the body a little
    return [(px - W / 2) * k, (H / 2 - py) * k, z + (1 - py / H) * .06, step * k, r, gg, b, Math.PI + u * .35 + (rand() - .5) * .35];
  });
  return { ...pack(out, N), aspect: im.naturalWidth / im.naturalHeight, height };
}

export function dustShape(N) {
  const out = [], c = [[214, 79, 127], [44, 63, 150], [29, 125, 114], [90, 24, 64], [192, 118, 79], [240, 169, 196]];
  for (let i = 0; i < N; i++) {
    const a = rand() * TAU, r = 9 + rand() * 9;
    out.push([Math.cos(a) * r, Math.sin(a) * r * .8, -3 + rand() * 6, .06, ...c[(rand() * c.length) | 0], rand() * TAU]);
  }
  return { ...pack(out, N), halfWidth: 1 };
}
