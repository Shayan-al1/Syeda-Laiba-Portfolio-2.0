/* Pure layout maths for the archive table (no DOM), shared with PieceDialog for picture sizes. */
import { ITEMS } from '../data';

/** natural width, height and average colour of every photo in assets/work */
export const DIMS = { d2: [546, 1150, '#be969d'], d3: [526, 1150, '#a9949e'], dr1: [480, 1066, '#75716f'], dr2: [480, 1066, '#8a8585'], e01: [716, 1150, '#e1e5dc'], e02: [721, 1062, '#f3f7e8'], e03: [900, 900, '#c7bab6'], e04: [642, 1078, '#53141c'], e05: [765, 1078, '#1f4a44'], e06: [747, 1077, '#eee5d7'], e07: [837, 1024, '#a08a7d'], e08: [900, 1100, '#dabcc7'], e09: [900, 446, '#51757a'], e10: [813, 1150, '#091208'], gr: [1100, 619, '#837b7d'], il1: [872, 1150, '#cfc7cb'], il2: [863, 1150, '#cdc9c9'], leaf: [280, 610, '#9b8c89'], mb1: [835, 1150, '#513d30'], mb2: [786, 1150, '#8a7c6b'], mb3: [795, 1150, '#86613e'], mi1: [866, 1150, '#64775c'], n02: [619, 1100, '#9d9795'], n03: [619, 1100, '#a99682'], n04: [825, 1100, '#a3a39e'], n05: [825, 1100, '#a8a8a3'], n07: [825, 1100, '#a6a7a1'], n08: [825, 1100, '#8a8780'], n09: [825, 1100, '#aaaaa5'], n10: [825, 1100, '#a7a7a2'], n11: [825, 1100, '#b5b5b0'], n12: [825, 1100, '#b5b5b0'], n13: [736, 980, '#cac5bb'], n14: [736, 980, '#cdc8bf'], n15: [825, 1100, '#aaa9a4'], n16: [825, 1100, '#abaaa6'], n17: [825, 1100, '#b0afab'], n18: [900, 900, '#dad2ca'], n19: [825, 1100, '#a0a09c'], n20: [900, 900, '#979797'], n21: [900, 900, '#9f9fa0'], n22: [825, 1100, '#a28d77'], n23: [900, 900, '#ddd5ce'], n27: [870, 1122, '#d1a3a4'], n28: [684, 1122, '#e9dde9'], n30: [619, 1100, '#9f9083'], n31: [800, 1100, '#d0ccc8'], n32: [619, 1100, '#78736f'], n33: [619, 1100, '#838079'], n35: [647, 1150, '#875f4a'], nm1: [1400, 989, '#e1ded8'], nm2: [1400, 989, '#edebe6'], nm3: [1400, 989, '#f0eeea'], nm5: [1400, 989, '#f3f1ec'], nm6: [1400, 989, '#f4f2ed'], sk1: [480, 853, '#a7a3a0'], sk2: [480, 853, '#b1afaa'], sk3: [408, 906, '#928a84'], sk4: [480, 1066, '#6b6762'], tx1: [480, 853, '#a7a299'], tx2: [768, 1024, '#bbb7b3'], tx3: [480, 853, '#867e78'], tx5: [480, 853, '#908882'], tx6: [480, 853, '#a69d96'], ux1: [1000, 667, '#b4846a'], ux2: [1000, 667, '#ba8f78'], wing: [450, 670, '#6e6d6d'], zm1: [624, 1150, '#766c65'], zm2: [640, 1150, '#443f3c'], zm3: [591, 1150, '#5f534c'] };
/** The four finished dresses lie on the table as cut-out paper dolls: [cut key, width, height] */
export const CUTS = { petal: ['d3', 526, 1150], hooded: ['d2', 546, 1150], leaf: ['leaf', 492, 1770], wing: ['wing', 1392, 1936] };

export const BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const faceOf = (item) => {
  const c = CUTS[item.id];
  if (c) return { w: c[1], h: c[2], cut: c[0] };
  const [w, h, tint] = DIMS[item.pics[0][0]] || [800, 1000, '#cfc9c0'];
  return { w, h, tint };
};

/* Hand-placed: five loose rows, [id, size]. The finished dresses sit around the centre, where the table opens. */
const ROWS = [
  [['tx2', .8], ['sk2', .85], ['n28', 1.1], ['corset', 1], ['gharara', .8], ['mb1', 1.05], ['sk4', .75], ['jalabiya', 1.1], ['tx3', .75], ['asym', 1]],
  [['choli', .75], ['tulle', 1.15], ['ux1', 1.25], ['il1', .9], ['hood', 1.05], ['n31', 1.1], ['dr1', .8], ['nomadic', 1.2], ['kaftan', 1.1]],
  [['mb2', 1.05], ['cowl', .8], ['wing', 2.5], ['sk1', .7], ['petal', 2.1], ['collection', 1.7], ['hooded', 2.1], ['tx5', .75], ['leaf', 1.9], ['n27', 1.2]],
  [['printshirt', .95], ['dfinal', 1.15], ['zm', 1.05], ['hoodie', .85], ['sk3', .65], ['darted', 1.15], ['mi1', .85], ['tx1', .7], ['goldaaman', .9], ['shirt', 1]],
  [['nomadic-motif', 1.25], ['side', .85], ['mb3', 1.05], ['il2', .95], ['pleated', 1], ['ux2', 1.25], ['asymshirt', .8], ['dr2', .8], ['n35', .95], ['tx6', .75]],
];
/* Reading order when the pieces are stacked in columns on small screens. */
const FLOW = ['petal', 'sk2', 'corset', 'hooded', 'collection', 'tx5', 'n31', 'wing', 'jalabiya', 'il1', 'nomadic', 'leaf', 'dfinal', 'mb2', 'ux1', 'n28', 'tulle', 'kaftan', 'sk1', 'darted', 'zm', 'tx2'];
export const flowItems = [...FLOW.map((id) => BY_ID[id]).filter(Boolean), ...ITEMS.filter((i) => !FLOW.includes(i.id))];

/** small repeatable pseudo-random numbers, -1..1 */
const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

const PLACED = (() => {
  const out = [];
  ROWS.forEach((row, r) => row.forEach(([id, s], c) => {
    if (BY_ID[id]) out.push({ id, s, u: (c + .5 + (r % 2 ? .12 : -.06)) / row.length, v: (r + .5) / ROWS.length });
  }));
  // anything added to data.js later still finds a place
  ITEMS.filter((i) => !out.some((o) => o.id === i.id)).forEach((i, k) => out.push({ id: i.id, s: .8, u: .5 + rnd(k + 90) * .4, v: .5 + rnd(k + 70) * .4 }));
  return out;
})();

/** Scatter every piece over a W x H plane: no overlaps, slight rotation. Returns { id: {x, y, w, h, r} } (top-left, unrotated box). */
export function scatter(W, H, viewH) {
  const edge = 40, gap = 18;
  for (let fill = .66; fill > .12; fill *= .96) {
    const total = PLACED.reduce((a, p) => a + p.s ** 1.3, 0);
    const unit = (W * H * fill) / total;
    const b = PLACED.map((p, i) => {
      const f = faceOf(BY_ID[p.id]), k = f.w / f.h;
      let w = Math.min(Math.sqrt(unit * p.s ** 1.3 * k), f.w * 1.1, viewH * .86 * k);
      const h = w / k, r = rnd(i + 1) * (f.cut ? 5 : 3.4), t = Math.abs(r) * Math.PI / 180;
      return { id: p.id, w, h, r, bw: w * Math.cos(t) + h * Math.sin(t) + gap, bh: h * Math.cos(t) + w * Math.sin(t) + gap, cx: p.u * W + rnd(i + 200) * W * .03, cy: p.v * H + rnd(i + 300) * H * .075 };
    });
    let hit = true;
    for (let it = 0; it < 700 && hit; it++) {
      hit = false;
      for (let i = 0; i < b.length; i++) {
        const p = b[i];
        for (let j = i + 1; j < b.length; j++) {
          const q = b[j], dx = q.cx - p.cx, dy = q.cy - p.cy;
          const ox = (p.bw + q.bw) / 2 - Math.abs(dx), oy = (p.bh + q.bh) / 2 - Math.abs(dy);
          if (ox > .5 && oy > .5) {
            hit = true;
            if (ox < oy) { const m = (ox / 2 + .3) * (dx < 0 ? -1 : 1); p.cx -= m; q.cx += m; }
            else { const m = (oy / 2 + .3) * (dy < 0 ? -1 : 1); p.cy -= m; q.cy += m; }
          }
        }
        p.cx = Math.min(W - edge - p.bw / 2, Math.max(edge + p.bw / 2, p.cx));
        p.cy = Math.min(H - edge - p.bh / 2, Math.max(edge + p.bh / 2, p.cy));
      }
    }
    if (!hit || fill < .13) return Object.fromEntries(b.map((p) => [p.id, { x: p.cx - p.w / 2, y: p.cy - p.h / 2, w: p.w, h: p.h, r: p.r }]));
  }
}

/** Matching pieces in neat centred rows, the others pushed straight out over the nearest way off the table. */
export function sorted(home, cat, W, H, vw, vh) {
  const items = ITEMS.filter((i) => i.cat === cat), out = {};
  const maxW = vw * .88, maxH = vh * .78, gap = Math.max(24, vw * .026);
  const ratio = (i) => { const f = faceOf(i); return f.w / f.h; };
  const n = items.length, cuts = [[]];
  for (let a = 1; a < n; a++) { cuts.push([a]); for (let b = a + 1; b < n; b++) cuts.push([a, b]); }
  let best = null;
  cuts.forEach((c) => {
    const groups = [0, ...c].map((from, k) => items.slice(from, c[k] ?? n));
    let hs = groups.map((g) => Math.min((maxW - gap * (g.length - 1)) / g.reduce((a, i) => a + ratio(i), 0), maxH, ...g.map((i) => faceOf(i).h * 1.1)));
    const fit = Math.min(1, (maxH - gap * (groups.length - 1)) / hs.reduce((a, b) => a + b, 0));
    hs = hs.map((h) => h * fit);
    if (Math.max(...hs) > Math.min(...hs) * 1.7) return;
    const area = groups.reduce((a, g, k) => a + hs[k] * hs[k] * g.reduce((t, i) => t + ratio(i), 0), 0);
    if (!best || area > best.area) best = { area, groups, hs };
  });
  const { groups, hs } = best;
  let y = H / 2 - (hs.reduce((a, b) => a + b, 0) + gap * (hs.length - 1)) / 2;
  groups.forEach((g, k) => {
    const h = hs[k];
    let x = W / 2 - (g.reduce((a, i) => a + h * ratio(i), 0) + gap * (g.length - 1)) / 2;
    g.forEach((i) => { out[i.id] = { x, y, w: h * ratio(i), h, r: 0 }; x += h * ratio(i) + gap; });
    y += h + gap;
  });
  Object.entries(home).forEach(([id, p], n) => {
    if (out[id]) return;
    const cx = p.x + p.w / 2 - W / 2, cy = p.y + p.h / 2 - H / 2, pad = Math.hypot(p.w, p.h);
    const k = Math.min((W / 2 + pad) / Math.max(1, Math.abs(cx)), (H / 2 + pad) / Math.max(1, Math.abs(cy)));
    out[id] = { ...p, x: W / 2 + cx * k - p.w / 2, y: H / 2 + cy * k - p.h / 2, r: p.r + rnd(n + 400) * 24, off: true };
  });
  return out;
}

/** Masonry with wide pictures spanning two columns. Returns placed items in visual order plus the total height. */
export function masonry(items, W, cols, gap, label) {
  const cw = (W - gap * (cols - 1)) / cols, heights = Array.from({ length: cols }, (_, i) => (i % 2 && items.length > 3 ? 44 : 0));
  const queue = [...items], out = [];
  const wide = (i) => { const f = faceOf(i); return f.w / f.h > 1.2; };
  while (queue.length) {
    let pick = 0, col = heights.indexOf(Math.min(...heights));
    if (wide(queue[0])) {
      let bestC = 0, bestD = Infinity;
      for (let c = 0; c < cols - 1; c++) { const d = Math.abs(heights[c] - heights[c + 1]) + Math.max(heights[c], heights[c + 1]) * .001; if (d < bestD) { bestD = d; bestC = c; } }
      const next = queue.findIndex((i) => !wide(i));
      if (bestD > 64 && next > 0) pick = next; // wait until two columns are level
      else {
        const it = queue.shift(), f = faceOf(it), y = Math.max(heights[bestC], heights[bestC + 1]), w = cw * 2 + gap, h = w * f.h / f.w;
        out.push({ item: it, x: bestC * (cw + gap), y, w, h });
        heights[bestC] = heights[bestC + 1] = y + h + label;
        continue;
      }
    }
    const [it] = queue.splice(pick, 1), f = faceOf(it), h = cw * f.h / f.w;
    out.push({ item: it, x: col * (cw + gap), y: heights[col], w: cw, h });
    heights[col] += h + label;
  }
  return { tiles: out, height: Math.max(0, ...heights) };
}
