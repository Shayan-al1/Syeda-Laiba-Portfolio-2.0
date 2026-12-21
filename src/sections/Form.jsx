import { blobUrl } from '../lib/images';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gsap, Draggable, useGSAP, MQ, reduced } from '../lib/motion';
import { useUI } from '../lib/ui';
import { ITEMS } from '../data';
import './Form.css';

const files = import.meta.glob('../assets/form/*.webp', { eager: true, import: 'default' });
const src = (k) => files[`../assets/form/${k}.webp`];

/* Every view is a real photo, cut out and lined up on the neck axis of the form (880 x 1000 frame).
   Views are [photo, angle the camera stood at, label]. top: where the form starts in the frame.
   bare: the way from back to front passes the undressed half of the form.
   flat: only narrows as it turns, for shapes too wide to wrap from two photos (the big sleeves would warp).
   depth: how much narrower the garment gets edge-on, halfway between front and back. */
const GARMENTS = [
  {
    id: 'darted', words: [['Darted', 'bodice'], ['balloon', 'skirt']], top: 0.012, depth: 0.3,
    sets: {
      on: { loop: true, bare: true, views: [['n10', 0, 'Front'], ['n07', 90, 'Side'], ['n09', 180, 'Back']] },
      off: { loop: false, views: [['n11', 0, 'Front'], ['n12', 90, 'Side']] },
    },
  },
  { id: 'corset', words: [['Corset &', 'double'], ['box', 'pleat']], top: 0.012, depth: 0.22, sets: { on: { loop: true, bare: true, views: [['n04', 0, 'Front'], ['n05', 180, 'Back']] } } },
  { id: 'dfinal', words: [['Puff-', 'sleeve'], ['ruffle', 'dress']], top: 0.012, depth: 0.4, flat: true, sets: { on: { loop: true, views: [['n13', 0, 'Front'], ['n14', 180, 'Back']] } } },
  { id: 'side', words: [['Side-', 'drape'], ['', 'skirt']], top: 0.125, depth: 0.22, sets: { on: { loop: true, bare: true, views: [['n16', 0, 'Front'], ['n17', 180, 'Back']] } } },
].map((g) => ({ ...g, item: ITEMS.find((i) => i.id === g.id) }));

const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (v, n) => ((v % n) + n) % n;

/* ---------- angles ---------- */
function nearest(set, phi) {
  let best = null;
  set.views.forEach(([, deg], i) => {
    const a = deg + (set.loop ? 360 * Math.round((phi - deg) / 360) : 0);
    if (!best || Math.abs(a - phi) < Math.abs(best.a - phi)) best = { a, i };
  });
  return best;
}
function step(set, phi, dir) {
  const at = nearest(set, phi), n = set.views.length, i = at.i + dir;
  if (!set.loop) { const j = clamp(i, 0, n - 1); return { a: set.views[j][1], i: j }; }
  const turn = Math.floor(at.a / 360) + (i < 0 ? -1 : i >= n ? 1 : 0);
  return { a: set.views[mod(i, n)][1] + 360 * turn, i: mod(i, n) };
}
/* the two photos on either side of an angle */
function between(set, phi) {
  const v = set.views, n = v.length;
  const p = set.loop ? mod(phi, 360) : clamp(phi, v[0][1], v[n - 1][1]);
  for (let i = 0; i < (set.loop ? n : n - 1); i++) {
    const end = i + 1 < n ? v[i + 1][1] : v[0][1] + 360;
    if (p <= end) return { a: v[i][0], b: v[(i + 1) % n][0], da: p - v[i][1], gap: end - v[i][1], bare: !!set.bare && i === n - 1 };
  }
  return { a: v[0][0], b: v[1][0], da: 0, gap: 90 };
}

/* ---------- renderer: wraps each photo round the garment's own outline, row by row ---------- */
const ROWS = 512;
const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D tA, tB; uniform highp sampler2D eA, eB;
uniform float da, gap, depth, reach, edge, keep, flatTurn;
vec4 ext(highp sampler2D e, float y){
  float r = clamp(y*${ROWS}.-.5, 0., ${ROWS - 1}.); int i = int(floor(r));
  return mix(texelFetch(e, ivec2(0,i), 0), texelFetch(e, ivec2(0,min(i+1,${ROWS - 1})), 0), fract(r));
}
// outline -> x = c0 + a*u + b*u*u, so the turning axis stays near the neck line
vec3 curve(vec2 lr){ float c = (lr.x+lr.y)*.5, a = max((lr.y-lr.x)*.5, .004), b = clamp(c, -.4*a, .4*a); return vec3(c-b, a, b); }
vec4 look(sampler2D t, vec4 e, float ang, float mid, float over){
  vec3 k = curve(e.xy); float s = sin(clamp(ang, -1.5, 1.5));
  float x = k.x + k.y*s + k.z*s*s + over;
  // away from rest, stay on the cloth; ragged rows (hem, shoulders) keep their gaps
  float inset = min(mid*.022, max(e.w-e.z, 0.)*.3), full = 1.-smoothstep(.05, .12, (e.y-e.x)-(e.w-e.z));
  // starts only once the outline trim in main() is fully on (mid .015), or edge pixels would smear sideways
  x = mix(x, clamp(x, e.z+inset, max(e.w-inset, e.z+inset)), full*smoothstep(.015, .06, mid));
  return texture(t, vec2(x+.5, v.y));
}
void main(){
  float t = da/gap, mid = max(sin(3.14159265*t), 0.);
  bool wide = gap > 2.;
  vec4 A = ext(eA, v.y), B = ext(eB, v.y);
  vec2 lr = mix(A.xy, B.xy, smoothstep(0., 1., t)) * (1. - depth*mid*mid);
  vec3 k = curve(lr);
  float X = v.x-.5-k.x;
  float u = 2.*X/(k.y + sqrt(max(k.y*k.y + 4.*k.z*X, 0.)));
  float cu = clamp(u, -1., 1.), al = asin(cu);
  // how far this pixel lies outside the outline: keep reading outward there instead of repeating the edge
  float over = X - k.y*cu - k.z*cu*cu;
  // neighbours 90 degrees apart wrap exactly; front to back has no photo between, so each only wraps as far as "reach"
  float ta = wide ? reach*tanh(da/reach) : da, tb = wide ? -reach*tanh((gap-da)/reach) : da-gap;
  vec4 ca = look(tA, A, al-ta, mid, over), cb = look(tB, B, al-tb, mid, over);
  float fa = cos(al-da), fb = cos(al-da+gap);
  float wa = wide ? smoothstep(-.14, .14, fa) : pow(max(fa, 0.), 7.);
  float wb = wide ? smoothstep(-.14, .14, fb) : pow(max(fb, 0.), 7.);
  wa = (wa + .01*(1.-smoothstep(0., .08, t))) * (1.-smoothstep(.9, 1., t));
  wb = (wb + .01*smoothstep(.92, 1., t)) * smoothstep(0., .1, t);
  float q = smoothstep(0., .3, mid);
  wa *= mix(1., ca.a, q); wb *= mix(1., cb.a, q);
  vec4 c = (ca*wa + cb*wb)/max(wa+wb, 1e-4);
  float aa = min(fwidth(u)*1.6 + .004, .5);
  c *= mix(1., 1.-smoothstep(1.-aa, 1., abs(u)), smoothstep(0., .015, mid));
  c.rgb *= mix(1., .7 + .3*cos(al), smoothstep(0., .5, mid)*.8);
  if (flatTurn > .5) {
    float cd = cos(da), narrow = sqrt((cd*cd + .16)/1.16);
    vec2 q2 = vec2((v.x-.5)/narrow + .5, v.y);
    c = mix(texture(tA, q2), texture(tB, q2), smoothstep(.45, .55, t));
    c.rgb *= mix(.8, 1., narrow);
  }
  float s = smoothstep(edge-.012, edge+.012, v.y);
  o = c * mix(1.-s, s, keep);
}`;

function createStage(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl || gl.isContextLost()) return null;
  const sh = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG), prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Form shader:', gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['tA', 'tB', 'eA', 'eB', 'da', 'gap', 'depth', 'reach', 'edge', 'keep', 'flatTurn'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
  gl.uniform1i(U.tA, 0); gl.uniform1i(U.tB, 1); gl.uniform1i(U.eA, 2); gl.uniform1i(U.eB, 3);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0, 0, 0, 0);
  const tex = new Map();
  let dead = false;

  /* left and right edge of the cloth on every row: a soft outer line to wrap round, and the exact one */
  function outline(image) {
    const w = 440, c = document.createElement('canvas'); c.width = w; c.height = ROWS;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0, w, ROWS);
    const d = x.getImageData(0, 0, w, ROWS).data, L = [], R = [];
    for (let y = 0; y < ROWS; y++) {
      let a = -1, b = -1;
      for (let i = 0; i < w; i++) if (d[(y * w + i) * 4 + 3] > 24) { if (a < 0) a = i; b = i; }
      L.push(a < 0 ? null : a / w - 0.5); R.push(b < 0 ? null : (b + 1) / w - 0.5);
    }
    // empty rows borrow from the closest row that has cloth
    const fill = (arr) => {
      let last = null;
      for (let i = 0; i < ROWS; i++) { if (arr[i] === null) arr[i] = last; else last = arr[i]; }
      last = null;
      for (let i = ROWS - 1; i >= 0; i--) { if (arr[i] === null) arr[i] = last ?? 0; else last = arr[i]; }
    };
    fill(L); fill(R);
    const soft = (arr, pick) => {
      const n = 6, at = (s, i) => s[clamp(i, 0, ROWS - 1)];
      const wide = arr.map((_, i) => { let m = arr[i]; for (let j = -n; j <= n; j++) m = pick(m, at(arr, i + j)); return m; });
      return wide.map((_, i) => { let s = 0; for (let j = -n; j <= n; j++) s += at(wide, i + j); return s / (2 * n + 1); });
    };
    const l = soft(L, Math.min), r = soft(R, Math.max), out = new Float32Array(ROWS * 4);
    for (let i = 0; i < ROWS; i++) out.set([l[i] - 0.004, r[i] + 0.004, L[i], R[i]], i * 4);
    return out;
  }
  function add(key, image) {
    if (dead || tex.has(key)) return;
    const t = gl.createTexture(), e = gl.createTexture();
    const wrap = () => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); wrap();
    gl.bindTexture(gl.TEXTURE_2D, e);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, ROWS, 0, gl.RGBA, gl.FLOAT, outline(image));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); wrap();
    tex.set(key, { t, e });
  }
  /* layers: [{ set, depth, phi, keep, edge }]; two at once only while one garment replaces another */
  function draw(layers) {
    if (dead || gl.isContextLost()) return false;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    let ok = false;
    for (const l of layers) {
      const s = between(l.set, l.phi), A = tex.get(s.a), B = tex.get(s.b);
      if (!A || !B) continue;
      [A.t, B.t, A.e, B.e].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      gl.uniform1f(U.da, s.da * RAD); gl.uniform1f(U.gap, s.gap * RAD);
      gl.uniform1f(U.depth, s.gap > 120 ? l.depth : 0); gl.uniform1f(U.reach, (s.bare ? 110 : 60) * RAD); gl.uniform1f(U.edge, l.edge); gl.uniform1f(U.keep, l.keep); gl.uniform1f(U.flatTurn, l.flat ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3); ok = true;
    }
    return ok;
  }
  function dispose() {
    dead = true;
    tex.forEach(({ t, e }) => { gl.deleteTexture(t); gl.deleteTexture(e); }); tex.clear();
    gl.deleteBuffer(quad); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
  }
  return { add, draw, dispose };
}

const TICKS = Array.from({ length: 72 }, (_, i) => i);
const Arrow = ({ flip }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M4 14.5c2.4 2.6 10.6 3.4 15.4-1.6M19.8 8.2l-.2 5-5-.4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function Form() {
  const root = useRef(null), turn = useRef(null), canvas = useRef(null), ring = useRef(null), sweep = useRef(null), list = useRef(null);
  const eng = useRef(null);
  const { openPiece } = useUI();
  const [active, setActive] = useState(0);
  const [sleeve, setSleeve] = useState(true);
  const [view, setView] = useState(0);
  const [live, setLive] = useState(false); // true once the turning canvas has drawn; until then a plain photo stands in

  const g = GARMENTS[active];
  const set = sleeve || !g.sets.off ? g.sets.on : g.sets.off;
  const shot = set.views[view] ?? set.views[0];
  const facts = useMemo(() => g.item.specs.filter(([k, v]) => v && !['Category', 'Year', 'Assignment'].includes(k)), [g]);

  useGSAP(() => {
    const cv = canvas.current, el = turn.current, proxy = document.createElement('div');
    const images = new Map();
    const s = { g: GARMENTS[0], set: GARMENTS[0].sets.on, phi: 0, old: null, edge: 1, view: 0, token: 0, touched: false, seen: false };
    let stage = null, dead = false, shown = false, spin = null, swap = null;
    try { stage = createStage(cv); } catch { stage = null; }

    const load = (key) => {
      if (!images.has(key)) {
        images.set(key, new Promise((res, rej) => {
          const im = new Image(); im.onload = () => res(im); im.onerror = rej; blobUrl(src(key)).then((u) => { im.src = u; });
        }).then((im) => { if (!dead) stage?.add(key, im); }));
      }
      return images.get(key);
    };
    const loadSet = (st) => Promise.all(st.views.map(([k]) => load(k)));

    const paint = () => {
      if (dead) return;
      const at = nearest(s.set, s.phi), phi = reduced() ? at.a : s.phi;
      if (stage) {
        const layers = [{ set: s.set, depth: s.g.depth, flat: s.g.flat, phi, keep: 0, edge: s.old ? s.edge : 2 }];
        if (s.old) layers.push({ ...s.old, keep: 1, edge: s.edge });
        if (stage.draw(layers) && !shown) { shown = true; setLive(true); }
      }
      if (ring.current) ring.current.style.transform = `rotate(${-phi}deg)`;
      if (at.i !== s.view) { s.view = at.i; setView(at.i); }
    };
    const size = () => {
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 1.75);
      if (!w || !h) return;
      const W = Math.round(w * d), H = Math.round(h * d);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      paint();
    };

    const stop = () => { spin?.kill(); spin = null; gsap.killTweensOf(proxy); };
    const turnTo = (a, duration = 1.15, ease = 'power2.inOut') => {
      stop();
      if (reduced()) { s.phi = a; paint(); return; }
      spin = gsap.to(s, { phi: a, duration, ease, data: 'step', onUpdate: paint, onComplete: () => { spin = null; } });
    };
    // pressing the button twice quickly goes two views on
    const go = (dir) => { s.touched = true; turnTo(step(s.set, spin?.data === 'step' ? spin.vars.phi : s.phi, dir).a); };

    /* a red tape line runs down the form: above it the new garment, below it the old one */
    const change = async (next, nextSet, sameAngle) => {
      s.touched = true;
      const token = ++s.token;
      try { await loadSet(nextSet); } catch { /* the photo that did load still shows */ }
      if (dead || token !== s.token) return;
      stop(); swap?.kill();
      let now = mod(s.phi, 360); if (now > 270) now -= 360;
      const from = { set: s.set, depth: s.g.depth, flat: s.g.flat, phi: now };
      const rest = sameAngle ? nearest(nextSet, now).a : 0;
      s.g = next; s.set = nextSet; s.view = -1;
      if (reduced() || !stage) { s.old = null; s.phi = rest; paint(); return; }
      s.old = from; s.edge = -0.02; s.phi = sameAngle ? now : -70;
      paint();
      const line = sweep.current;
      swap = gsap.timeline({ onUpdate: paint, onComplete: () => { s.old = null; swap = null; paint(); } })
        .to(s, { edge: 1.02, duration: 1, ease: 'power2.inOut' }, 0)
        .fromTo(line, { y: 0, scaleX: 0, opacity: 1 }, { scaleX: 1, duration: 0.3, ease: 'power2.out' }, 0)
        .to(line, { y: cv.clientHeight, duration: 1, ease: 'power2.inOut' }, 0)
        .to(line, { scaleX: 0, duration: 0.25, ease: 'power2.in' }, 0.8)
        .set(line, { opacity: 0 });
      spin = gsap.to(s, {
        phi: rest, duration: sameAngle ? 0.7 : 1.5, ease: 'power3.out', data: 'step',
        onUpdate: () => { if (sameAngle) from.phi = s.phi; paint(); }, onComplete: () => { spin = null; },
      });
    };

    /* drag, throw, and always come to rest on a real photo */
    const still = reduced();
    const perPx = () => 300 / (cv.clientHeight || 600);
    const limit = (p) => (s.set.loop ? p : clamp(p, 0, 90));
    let startPhi = 0;
    const follow = () => { s.phi = limit(gsap.getProperty(proxy, 'x') * perPx()); paint(); };
    const settle = (px) => {
      const k = perPx(), end = limit(px * k), start = nearest(s.set, startPhi), moved = end - startPhi;
      let near = nearest(s.set, end);
      if (near.a === start.a && Math.abs(moved) > 14) near = step(s.set, startPhi, Math.sign(moved)); // a short swipe is enough
      return near.a / k;
    };
    const [drag] = Draggable.create(proxy, {
      type: 'x', trigger: el, inertia: !still, ...(still ? {} : { snap: { x: settle }, minDuration: 0.45, maxDuration: 1.5 }),
      cursor: 'grab', activeCursor: 'grabbing', zIndexBoost: false, minimumMovement: 4,
      onPressInit() { s.touched = true; stop(); startPhi = s.phi; gsap.set(proxy, { x: s.phi / perPx() }); },
      onDrag: follow, onThrowUpdate: follow, onThrowComplete: follow,
      onRelease() {
        if (this.isThrowing) return;
        const a = settle(gsap.getProperty(proxy, 'x')) * perPx();
        if (Math.abs(a - s.phi) > 0.01) turnTo(a, 0.7, 'power3.out');
      },
    });

    /* one slow turn as an invitation the first time it is on screen, then it rests */
    const invite = () => {
      if (dead || s.touched || !s.seen || !shown || reduced()) return;
      s.touched = true;
      spin = gsap.timeline({ onUpdate: paint, onComplete: () => { spin = null; } })
        .to(s, { phi: 180, duration: 4.6, ease: 'sine.inOut' }).to(s, { phi: 0, duration: 3.4, ease: 'sine.inOut' }, '+=.5');
    };
    const near = new IntersectionObserver((en) => {
      if (!en.some((e) => e.isIntersecting)) return;
      near.disconnect();
      loadSet(s.set).then(() => { paint(); invite(); return Promise.all(GARMENTS.flatMap((x) => Object.values(x.sets).map(loadSet))); }).catch(() => {});
    }, { rootMargin: '900px 0px' });
    near.observe(el);
    const see = new IntersectionObserver((en) => {
      if (en[en.length - 1].isIntersecting) { s.seen = true; spin?.play(); invite(); } else spin?.pause();
    }, { threshold: 0.45 });
    see.observe(el);
    const ro = new ResizeObserver(size); ro.observe(cv);
    const lost = () => { stage?.dispose(); stage = null; setLive(false); };
    cv.addEventListener('webglcontextlost', lost);

    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const far = innerWidth < 1024 ? 5 : 10; // never past the page margin
      const st = () => ({ trigger: root.current, start: 'top 85%', end: 'top 5%', scrub: 0.6 });
      gsap.fromTo('.form-half-l', { xPercent: -far }, { xPercent: 0, ease: 'none', scrollTrigger: st() });
      gsap.fromTo('.form-half-r', { xPercent: far }, { xPercent: 0, ease: 'none', scrollTrigger: st() });
      gsap.fromTo('.form-plumb-line', { scaleY: 0.1 }, { scaleY: 1, ease: 'none', scrollTrigger: st() });
    });

    size();
    eng.current = { go, change, home: () => { s.touched = true; turnTo(s.set.loop ? Math.round(s.phi / 360) * 360 : 0); } };
    return () => {
      dead = true; eng.current = null;
      stop(); swap?.kill(); drag.kill(); near.disconnect(); see.disconnect(); ro.disconnect(); mm.revert();
      cv.removeEventListener('webglcontextlost', lost); stage?.dispose();
    };
  }, { scope: root });

  const choose = useCallback((i) => {
    if (i === active) return;
    setActive(i); setSleeve(true); setView(0);
    eng.current?.change(GARMENTS[i], GARMENTS[i].sets.on, false);
  }, [active]);
  const toggleSleeve = () => {
    const next = !sleeve;
    setSleeve(next);
    if (!next && view > 1) setView(1); // the back was only photographed with the sleeve on
    eng.current?.change(g, next ? g.sets.on : g.sets.off, true);
  };
  /* keep the chosen name in sight in the sideways list on phones */
  useEffect(() => {
    const ul = list.current, li = ul?.children[active];
    if (li && ul.scrollWidth > ul.clientWidth) ul.scrollTo({ left: li.offsetLeft - 16, behavior: reduced() ? 'auto' : 'smooth' });
  }, [active]);

  const onKey = (e) => {
    const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (k) { e.preventDefault(); eng.current?.go(k); }
    if (e.key === 'Home') { e.preventDefault(); eng.current?.home(); }
  };
  const atStart = !set.loop && view === 0, atEnd = !set.loop && view === set.views.length - 1;

  return (
    <section id="draping" ref={root} className="form" aria-labelledby="form-title">
      <div className="form-stage">
        <header className="form-head">
          <h2 id="form-title" className="display h3">Walk around the form</h2>
          <p className="form-intro">Drag to turn it. Each stop is a photo of the real garment on its dress form.</p>
        </header>

        <div className="form-names" aria-hidden="true">
          {GARMENTS.map((x, i) => (
            <div key={x.id} className="form-name display" data-s={i === active ? 'on' : i < active ? 'before' : 'after'}>
              {['l', 'r'].map((side, c) => (
                <div key={side} className={`form-half-${side}`}>
                  {x.words.map((row, r) => <span key={r} className="form-mask"><span className="form-word" style={{ '--d': `${r * 70 + c * 40}ms` }}>{row[c] || '\u00a0'}</span></span>)}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="form-turnwrap">
          <span className="form-plumb" aria-hidden="true" style={{ '--top': g.top }}><i className="form-plumb-line" /></span>
          <div
            ref={turn} className="form-turn" role="slider" tabIndex={0} aria-label={`Turn the form: ${g.item.name}`} aria-orientation="horizontal"
            aria-valuemin={0} aria-valuemax={360} aria-valuenow={shot[1]} aria-valuetext={shot[2]} onKeyDown={onKey}
          >
            <div className="form-floor" aria-hidden="true">
              <svg ref={ring} className="form-ring" viewBox="-500 -500 1000 1000">
                <circle r="482" /><circle r="380" className="form-ring-in" />
                <path d="M-380 0H380M0 -380V380" className="form-ring-in" />
                {TICKS.map((i) => <line key={i} x1="0" x2="0" y1={i % 6 ? 452 : 424} y2="482" transform={`rotate(${i * 5})`} />)}
                {set.views.map(([k, deg]) => <line key={k} x1="0" x2="0" y1="396" y2="498" className="form-ring-view" transform={`rotate(${deg})`} />)}
              </svg>
            </div>
            <span className="form-shadow" aria-hidden="true" />
            <svg className="form-stand" viewBox="0 0 200 360" aria-hidden="true">
              <defs>
                <linearGradient id="form-steel" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#17141c" /><stop offset=".32" stopColor="#6d6a76" /><stop offset=".5" stopColor="#2c2833" /><stop offset="1" stopColor="#0e0c12" /></linearGradient>
              </defs>
              <ellipse cx="100" cy="337" rx="88" ry="21" fill="#0e0c12" /><ellipse cx="100" cy="331" rx="88" ry="21" fill="url(#form-steel)" />
              <ellipse cx="100" cy="331" rx="20" ry="5.5" fill="#0e0c12" /><rect x="92.5" y="0" width="15" height="331" fill="url(#form-steel)" />
            </svg>
            <canvas ref={canvas} className="form-canvas" aria-hidden="true" style={{ visibility: live ? 'visible' : 'hidden' }} />
            {!live && <img className="form-canvas" src={src(shot[0])} alt="" draggable="false" loading="lazy" width="880" height="1000" />}
            <span ref={sweep} className="form-sweep" aria-hidden="true" />
          </div>
          <div className="form-controls">
            <button type="button" className="form-btn" onClick={() => eng.current?.go(-1)} disabled={atStart} aria-label="Turn left"><Arrow flip /></button>
            <span className="form-view" aria-hidden="true">{shot[2]}</span>
            <button type="button" className="form-btn" onClick={() => eng.current?.go(1)} disabled={atEnd} aria-label="Turn right"><Arrow /></button>
          </div>
        </div>

        <ul className="form-list" ref={list} aria-label="Garments on the form">
          {GARMENTS.map((x, i) => (
            <li key={x.id}><button type="button" className="form-pick" aria-pressed={i === active} onClick={() => choose(i)}><span>{x.item.name}</span></button></li>
          ))}
        </ul>

        <div className="form-facts">
          <p className="form-desc" aria-live="polite">{g.item.desc}</p>
          <dl className="form-specs small">
            {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <div className="form-actions">
            <button type="button" className="pill" onClick={() => openPiece(g.id)}>Open this piece</button>
            {g.sets.off && <button type="button" className="form-sleeve" onClick={toggleSleeve}>{sleeve ? 'Take the sleeve off' : 'Put the sleeve on'}</button>}
          </div>
        </div>
      </div>
    </section>
  );
}
