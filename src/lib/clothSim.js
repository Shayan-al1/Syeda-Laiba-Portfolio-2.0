/**
 * A hanging length of cloth: Verlet integration with position-based constraints on typed arrays.
 * No DOM and no Three.js in here, so it can be run and tested in Node.
 *
 * World units: the cloth is `height` tall and centred on the origin, x right, y up, z towards the viewer.
 * Particle (i, j) is column i from the left and row j from the top, at index j * nx + i.
 */
export const STEP = 1 / 120;
const VMAX = 9; // units per second
const TETHER = 1.015;

export function createCloth({ nx = 43, ny = 60, width = 1.36, height = 2, pins = 7, gather = 0.75, iterations = 5, wall = -0.3 } = {}) {
  const n = nx * ny;
  const pos = new Float32Array(n * 3);
  const prev = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const fold = new Float32Array(n); // > 0 on ridges facing the viewer, < 0 in valleys
  const im = new Float32Array(n).fill(1); // inverse mass
  const dx = width / (nx - 1);
  const dy = height / (ny - 1);
  const top = height / 2;

  /* ---- pins along the top edge, a little uneven so the pleats are not all alike ---- */
  const span = (nx - 1) / (pins - 1);
  const pinCols = [];
  const pinX = [];
  for (let k = 0; k < pins; k++) {
    const edge = k === 0 || k === pins - 1;
    pinCols.push(Math.round(k * span));
    pinX.push(((k / (pins - 1)) - 0.5) * width * gather + (edge ? 0 : Math.sin(k * 2.4) * dx * 0.55));
  }
  const pinned = new Uint8Array(n);
  pinCols.forEach((c) => { pinned[c] = 1; im[c] = 0; });

  /* ---- hanging start pose: pleats that swing front and back between the pins ---- */
  const amp = ((width * gather) / (pins - 1)) * (Math.sqrt(Math.max(0, 1 / gather - 1)) * 2 / Math.PI) * 1.04;
  const rest = new Float32Array(n * 3);
  for (let i = 0; i < nx; i++) {
    let k = 0;
    while (k < pins - 2 && i >= pinCols[k + 1]) k++;
    const s = (i - pinCols[k]) / (pinCols[k + 1] - pinCols[k]);
    const x = pinX[k] + (pinX[k + 1] - pinX[k]) * s;
    const z = Math.sin(Math.PI * s) * amp * (k % 2 ? -1 : 1);
    for (let j = 0; j < ny; j++) {
      const o = (j * nx + i) * 3;
      rest[o] = x;
      rest[o + 1] = top - j * dy;
      rest[o + 2] = z;
    }
  }

  /* ---- constraints, ordered top to bottom so gravity is resolved in few passes ---- */
  const cons = [];
  const link = (a, b, d, k) => cons.push([a, b, d, k]);
  const dd = Math.hypot(dx, dy);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = j * nx + i;
      if (j) link(p - nx, p, dy, 1);
      if (i) link(p - 1, p, dx, 1);
      if (i && j) { link(p - nx - 1, p, dd, 0.22); link(p - nx, p - 1, dd, 0.22); }
      if (j > 1) link(p - 2 * nx, p, 2 * dy, 0.1);
      if (i > 1) link(p - 2, p, 2 * dx, 0.09);
    }
  }
  const m = cons.length;
  const cIdx = new Uint16Array(m * 2);
  const cRest = new Float32Array(m);
  const cK = new Float32Array(m);
  cons.forEach(([a, b, d, k], q) => { cIdx[q * 2] = a; cIdx[q * 2 + 1] = b; cRest[q] = d; cK[q] = k; });
  cons.length = 0;

  /* ---- live state ---- */
  let time = 0;
  let gust = 0;
  let free = 9; // seconds since the cloth was last let go
  let untangle = 0;
  const grab = { on: false, n: 0, t: 0, tx: 0, ty: 0, tz: 0, x: 0, y: 0, z: 0, ax: 0, len: 0 };
  const gi = new Uint16Array(n);
  const gw = new Float32Array(n);
  const goff = new Float32Array(n * 3);

  const sim = {
    nx, ny, count: n, width, height, top, pos, nrm, fold, pinX,
    wind: 1,
    /** travelling ridge used while a new print comes down: { y, amp } in world units */
    front: { y: 0, amp: 0 },
    /** extra push towards or away from the viewer, for example from page scroll */
    push: 0,
    damping: 1.1,
    resets: 0,
  };

  sim.reset = () => {
    pos.set(rest);
    prev.set(rest);
    release();
    computeNormals();
  };

  function computeNormals() {
    for (let j = 0; j < ny; j++) {
      const up = j ? nx : 0;
      const dn = j < ny - 1 ? nx : 0;
      for (let i = 0; i < nx; i++) {
        const p = j * nx + i;
        const l = (i ? p - 1 : p) * 3;
        const r = (i < nx - 1 ? p + 1 : p) * 3;
        const u = (p - up) * 3;
        const d = (p + dn) * 3;
        const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2];
        const bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2];
        let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
        const q = Math.sqrt(x * x + y * y + z * z);
        const o = p * 3;
        if (q > 1e-9) { x /= q; y /= q; z /= q; } else { x = 0; y = 0; z = 1; }
        nrm[o] = x; nrm[o + 1] = y; nrm[o + 2] = z;
        // how far this point stands proud of its left and right neighbours, in cells
        const l2 = (i > 1 ? p - 2 : l / 3) * 3, r2 = (i < nx - 2 ? p + 2 : r / 3) * 3;
        const f = ((pos[o] - (pos[l2] + pos[r2]) / 2) * x + (pos[o + 1] - (pos[l2 + 1] + pos[r2 + 1]) / 2) * y
          + (pos[o + 2] - (pos[l2 + 2] + pos[r2 + 2]) / 2) * z) / dx;
        fold[p] = i && i < nx - 1 ? f : 0;
      }
    }
  }
  sim.computeNormals = computeNormals;

  /* ---- grabbing ---- */

  /** Nearest particle to a ray (origin o, unit direction d). Returns its index, or -1 if none within `reach`. */
  sim.pick = (ox, oy, oz, vx, vy, vz, reach = 0.06) => {
    let best = -1, score = Infinity;
    const r2 = reach * reach;
    for (let p = 0; p < n; p++) {
      const o = p * 3;
      const x = pos[o] - ox, y = pos[o + 1] - oy, z = pos[o + 2] - oz;
      const along = x * vx + y * vy + z * vz;
      const d2 = x * x + y * y + z * z - along * along;
      if (d2 > r2) continue;
      const s = d2 * 40 + along * 0.6; // prefer the layer closest to the viewer
      if (s < score) { score = s; best = p; }
    }
    return best;
  };

  sim.grabAt = (p, radius = 0.17) => {
    release();
    const o = p * 3;
    const cx = pos[o], cy = pos[o + 1], cz = pos[o + 2];
    let c = 0;
    for (let q = 0; q < n; q++) {
      if (pinned[q]) continue;
      const e = q * 3;
      const x = pos[e] - cx, y = pos[e + 1] - cy, z = pos[e + 2] - cz;
      const r = Math.sqrt(x * x + y * y + z * z) / radius;
      if (r >= 1) continue;
      const w = Math.min(1, (1 - r * r) * 1.25);
      gi[c] = q; gw[c] = w;
      goff[c * 3] = x; goff[c * 3 + 1] = y; goff[c * 3 + 2] = z;
      im[q] = 1 - w;
      c++;
    }
    grab.on = c > 0; grab.n = c; grab.t = 0;
    grab.x = grab.tx = cx; grab.y = grab.ty = cy; grab.z = grab.tz = cz;
    // the hand can never pull further than the cloth is long
    const i = p % nx, j = (p - i) / nx;
    grab.ax = rest[i * 3];
    grab.len = j * dy * 1.0 + 0.015;
    return { x: cx, y: cy, z: cz };
  };

  sim.moveTo = (x, y, z) => {
    if (!grab.on || !Number.isFinite(x + y + z)) return;
    const ex = x - grab.ax, ey = y - top, ez = z;
    const q = Math.sqrt(ex * ex + ey * ey + ez * ez);
    const k = q > grab.len ? grab.len / q : 1;
    grab.tx = grab.ax + ex * k; grab.ty = top + ey * k; grab.tz = ez * k;
  };

  function release() {
    for (let c = 0; c < grab.n; c++) im[gi[c]] = pinned[gi[c]] ? 0 : 1;
    grab.on = false; grab.n = 0;
  }
  sim.release = release;
  sim.grabbing = () => grab.on;

  /** A soft poke at a point: velocity (units per second) falling off over `radius` */
  sim.poke = (x, y, radius, vx, vy, vz) => {
    const r2 = radius * radius;
    for (let p = 0; p < n; p++) {
      if (!im[p]) continue;
      const o = p * 3;
      const ex = pos[o] - x, ey = pos[o + 1] - y;
      const d2 = (ex * ex + ey * ey) / r2;
      if (d2 > 4) continue;
      const f = Math.exp(-d2 * 1.6) * STEP;
      prev[o] -= vx * f; prev[o + 1] -= vy * f; prev[o + 2] -= vz * f;
    }
  };

  sim.gust = (a = 1) => { gust = Math.min(2.2, gust + a); };

  /** Fastest particle, units per second. Used to decide when a still cloth can sleep. */
  sim.speed = () => {
    let s = 0;
    for (let e = 0; e < n * 3; e++) { const d = Math.abs(pos[e] - prev[e]); if (d > s) s = d; }
    return s / STEP;
  };

  /** How many threads have folded back over their neighbour */
  const creases = () => {
    let c = 0;
    for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) {
      const o = (j * nx + i) * 3;
      if (pos[o] - pos[o - 3] < -0.15 * dx) c++;
    }
    return c;
  };

  /* ---- one fixed step ---- */
  sim.step = () => {
    const dt2 = STEP * STEP;
    const damp = Math.exp(-sim.damping * STEP);
    const vmax = VMAX * STEP, vmax2 = vmax * vmax;
    time += STEP;
    gust *= Math.exp(-1.5 * STEP);
    const breeze = sim.wind;
    const wx = (Math.sin(time * 0.43) * 0.55 + Math.sin(time * 1.13 + 1) * 0.3) * breeze + gust * Math.sin(time * 3.1) * 1.5;
    const { y: fy, amp: fa } = sim.front;
    // Pressed pleats: a faint pull back to the hanging pose, always there unless a hand has the cloth
    if (grab.on) { free = 0; untangle = 0; }
    const was = free;
    free += STEP;
    const memory = grab.on || free < 0.35 ? 0 : 3;
    // A rough grab can leave creases folded over on themselves. If so, ease those out once the swing has died down.
    if (was < 1.2 && free >= 1.2 && creases() > 6) untangle = 1;
    if (free > 3.6) untangle = 0;
    const ease = untangle ? Math.sin(Math.PI * Math.min(1, (free - 1.2) / 2.4)) ** 2 : 0;
    const home = ease * (1 - Math.exp(-7 * STEP));
    const firm = (1 - ease) ** 3; // links go slack meanwhile, or the creases would hold themselves shut

    for (let j = 0; j < ny; j++) {
      const low = j / (ny - 1);
      const ph = time * 1.25 - j * dy * 1.7;
      for (let i = 0; i < nx; i++) {
        const p = j * nx + i;
        const o = p * 3;
        if (!im[p]) { // pinned or held: moved by hand, but keep its history so letting go carries momentum
          prev[o] = pos[o]; prev[o + 1] = pos[o + 1]; prev[o + 2] = pos[o + 2];
          continue;
        }
        let vx = (pos[o] - prev[o]) * damp, vy = (pos[o + 1] - prev[o + 1]) * damp, vz = (pos[o + 2] - prev[o + 2]) * damp;
        const v2 = vx * vx + vy * vy + vz * vz;
        if (v2 > vmax2) { const k = vmax / Math.sqrt(v2); vx *= k; vy *= k; vz *= k; }
        const x = pos[o];
        const wz = (Math.sin(ph + x * 1.6) * 0.75 + Math.sin(ph * 1.7 - x * 2.7) * 0.45 - 0.12) * breeze
          + gust * (1.8 + Math.sin(ph * 2.6 + x * 4) * 1.6) + sim.push;
        const nX = nrm[o], nY = nrm[o + 1], nZ = nrm[o + 2];
        // pressure of the moving air on this patch, along its normal, with drag against the patch's own speed
        const air = (wx * nX + wz * nZ) * (0.35 + low * 0.9) - (vx * nX + vy * nY + vz * nZ) / STEP * 1.1;
        const d = pos[o + 1] - fy;
        const wave = fa ? fa * Math.exp(-d * d * 26) : 0;
        prev[o] = x; prev[o + 1] = pos[o + 1]; prev[o + 2] = pos[o + 2];
        pos[o] += vx + (nX * air + (rest[o] - x) * memory) * dt2;
        pos[o + 1] += vy + (nY * air - 7) * dt2;
        pos[o + 2] += vz + (nZ * air + wave + (rest[o + 2] - pos[o + 2]) * memory) * dt2;
      }
    }

    if (home) {
      for (let e = 0; e < n * 3; e++) {
        const d = (rest[e] - pos[e]) * home;
        pos[e] += d; prev[e] += d;
      }
    }

    if (grab.on) {
      grab.t += STEP;
      const e = 1 - Math.exp(-26 * STEP);
      let mx = (grab.tx - grab.x) * e, my = (grab.ty - grab.y) * e, mz = (grab.tz - grab.z) * e;
      const q = Math.sqrt(mx * mx + my * my + mz * mz), lim = 7 * STEP;
      if (q > lim) { mx *= lim / q; my *= lim / q; mz *= lim / q; }
      grab.x += mx; grab.y += my; grab.z += mz;
      const pinch = 1 - 0.38 * Math.min(1, grab.t / 0.25); // fingers gather the cloth, which throws wrinkles
      for (let c = 0; c < grab.n; c++) {
        const o = gi[c] * 3, w = gw[c], f = c * 3;
        pos[o] += (grab.x + goff[f] * pinch - pos[o]) * w;
        pos[o + 1] += (grab.y + goff[f + 1] * pinch - pos[o + 1]) * w;
        pos[o + 2] += (grab.z + goff[f + 2] * pinch - pos[o + 2]) * w;
      }
    }

    for (let it = 0; it < iterations; it++) {
      for (let q = 0; q < m; q++) {
        const a = cIdx[q * 2], b = cIdx[q * 2 + 1];
        const wa = im[a], wb = im[b], ws = wa + wb;
        if (ws === 0) continue;
        const A = a * 3, B = b * 3;
        const x = pos[B] - pos[A], y = pos[B + 1] - pos[A + 1], z = pos[B + 2] - pos[A + 2];
        const len = Math.sqrt(x * x + y * y + z * z);
        if (len < 1e-7) continue;
        const k = ((len - cRest[q]) / (len * ws)) * cK[q] * firm;
        const ka = k * wa, kb = k * wb;
        pos[A] += x * ka; pos[A + 1] += y * ka; pos[A + 2] += z * ka;
        pos[B] -= x * kb; pos[B + 1] -= y * kb; pos[B + 2] -= z * kb;
      }
    }

    // long-range tethers: nothing hangs further from the top edge than the cloth is long; and the wall is solid
    let bad = false;
    for (let j = 1; j < ny; j++) {
      const max = j * dy * TETHER;
      for (let i = 0; i < nx; i++) {
        const o = (j * nx + i) * 3, t = i * 3;
        const x = pos[o] - pos[t], y = pos[o + 1] - pos[t + 1], z = pos[o + 2] - pos[t + 2];
        const q2 = x * x + y * y + z * z;
        if (q2 > max * max) {
          const k = max / Math.sqrt(q2);
          pos[o] = pos[t] + x * k; pos[o + 1] = pos[t + 1] + y * k; pos[o + 2] = pos[t + 2] + z * k;
        }
        if (pos[o + 2] < wall) { pos[o + 2] = wall; prev[o + 2] = wall; }
        if (!(q2 < 1e4)) bad = true; // also true for NaN
      }
    }
    if (bad) { sim.reset(); sim.resets++; }
  };

  /** Advance by real time. Returns the number of steps run. Long gaps are dropped, never caught up. */
  let acc = 0;
  sim.advance = (dt, maxSteps = 5) => {
    acc += Math.min(Math.max(dt, 0) || 0, maxSteps * STEP);
    let k = 0;
    while (acc >= STEP && k < maxSteps) { sim.step(); acc -= STEP; k++; }
    if (acc > STEP) acc = 0;
    if (k) computeNormals();
    return k;
  };

  /** Run ahead without drawing (more drag, no wind) so the cloth starts out hanging naturally. */
  sim.settle = (steps) => {
    const w = sim.wind, d = sim.damping;
    sim.wind = 0; sim.damping = 5;
    for (let k = 0; k < steps; k++) { sim.step(); if (k % 2) computeNormals(); }
    computeNormals();
    sim.wind = w; sim.damping = d;
  };

  /** Largest stretch of any structural link, for tests */
  sim.maxStretch = () => {
    let s = 0;
    for (let q = 0; q < m; q++) {
      if (cK[q] !== 1) continue;
      const A = cIdx[q * 2] * 3, B = cIdx[q * 2 + 1] * 3;
      s = Math.max(s, Math.hypot(pos[A] - pos[B], pos[A + 1] - pos[B + 1], pos[A + 2] - pos[B + 2]) / cRest[q]);
    }
    return s;
  };

  sim.reset();
  return sim;
}
