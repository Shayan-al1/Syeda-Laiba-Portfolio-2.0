import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, LinearFilter,
  Mesh, NoToneMapping, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, ShaderMaterial, SRGBColorSpace,
  TextureLoader, TorusGeometry, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { gsap, useGSAP, MQ, reduced, isSmall } from '../lib/motion';
import { createCloth } from '../lib/clothSim';
import { useUI } from '../lib/ui';
import { img, blobUrl } from '../lib/images';
import { ARCH, ITEMS } from '../data';
import './Cloth.css';

/**
 * ground / ink: the colours the section takes on. base: the plain cloth colour, used for its back.
 * sheen: how much light the surface picks up on its own (dark cloth needs more for the folds to read).
 * crop: [centre x, centre y, zoom] of the small swatch.
 */
const PRINTS = [
  { key: 'e01', item: 'asymshirt', name: ['Blue', 'florals'], label: 'Asymmetrical shirt', ground: '#2440c4', ink: '#f6f1e2', base: '#f1efe2', sheen: 0.03, size: [716, 1150], crop: [0.33, 0.68, 3.2] },
  { key: 'e05', item: 'printshirt', name: ['Deep', 'green'], label: 'Printed shirt', ground: '#f58a3c', ink: '#0a302e', base: '#114742', sheen: 0.07, size: [765, 1078], crop: [0.25, 0.83, 2.6] },
  { key: 'e08', item: 'jalabiya', name: ['Pink', 'jalabiya'], label: 'Jalabiya', ground: '#4fb8a9', ink: '#2b0f2e', base: '#ebc9da', sheen: 0.03, size: [900, 1100], crop: [0.71, 0.4, 2.9] },
  { key: 'e04', item: 'kaftan', name: ['Maroon', 'kaftan'], label: 'Kaftan', ground: '#9db4f5', ink: '#4a0c14', base: '#500f16', sheen: 0.08, size: [642, 1078], crop: [0.19, 0.89, 2.8] },
  { key: 'e06', item: 'gharara', name: ['Ivory', 'gharara'], label: 'Gharara shirt', ground: '#b3261e', ink: '#fbf1df', base: '#f0e9dd', sheen: 0.03, size: [747, 1077], crop: [0.19, 0.85, 2.8] },
  { key: 'e10', item: 'goldaaman', name: ['Gol', 'daaman'], label: 'Black shirt', ground: '#e8bd3f', ink: '#1a1405', base: '#0b0a08', sheen: 0.09, size: [813, 1150], crop: [0.52, 0.17, 3.4] },
].map((p) => ({
  ...p,
  url: img(p.key),
  title: ITEMS.find((i) => i.id === p.item).name,
  line: ARCH.find((a) => a[0] === p.key)[3],
}));

const CLOTH_W = 1.36;
const CLOTH_H = 2;
const WALL = -0.3;
const LIGHT = new Vector3(-0.52, 0.42, 0.74).normalize();
const clamp = gsap.utils.clamp;

/** Pinking-shears outline: small teeth cut all the way round */
const PINKED = (() => {
  const nx = 7, ny = 9, dx = 6.5, dy = 5;
  const pts = [];
  for (let i = 0; i < nx * 2; i++) pts.push([(i / (nx * 2)) * 100, i % 2 ? dy : 0]);
  for (let i = 0; i < ny * 2; i++) pts.push([i % 2 ? 100 - dx : 100, (i / (ny * 2)) * 100]);
  for (let i = nx * 2; i > 0; i--) pts.push([(i / (nx * 2)) * 100, i % 2 ? 100 - dy : 100]);
  for (let i = ny * 2; i > 0; i--) pts.push([i % 2 ? dx : 0, (i / (ny * 2)) * 100]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(',')})`;
})();

const swatchStyle = ({ url, size: [w, h], crop: [cx, cy, z] }) => {
  const zy = ((z * h) / w) * (56 / 66); // zoom of the image height against a 56 x 66 swatch
  const at = (c, k) => clamp(0, 100, ((c - 0.5 / k) / (1 - 1 / k)) * 100);
  return { backgroundImage: `url("${url}")`, backgroundSize: `${z * 100}% auto`, backgroundPosition: `${at(cx, z)}% ${at(cy, zy)}%` };
};

/** The wet edge of the new colour coming down the wall, as a clip-path. f: 0 top, 1 bottom. */
const floodPath = (f) => {
  const pts = ['0% -5%', '100% -5%'];
  for (let x = 100; x >= 0; x -= 4) pts.push(`${x}% ${(f * 100 + Math.sin(x * 0.085 + 0.6) * 2.3 + Math.sin(x * 0.21 + 2) * 1.1).toFixed(2)}%`);
  return `polygon(${pts.join(',')})`;
};

/* ------------------------------------------------------------------ shaders */

const CLOTH_VERT = /* glsl */ `
  attribute float aFold;
  uniform float uFront;
  uniform float uLift;
  varying vec2 vUv;
  varying vec3 vNor;
  varying vec3 vPos;
  varying float vFold;
  varying float vEdge;
  void main() {
    vUv = uv;
    // uneven lower edge of the incoming cloth, and the roll it makes on the way down
    vEdge = uv.y - (uFront + 0.016 * sin(uv.x * 9.0 + 0.6) + 0.007 * sin(uv.x * 23.0 + 2.0));
    float roll = uLift * exp(-vEdge * vEdge * 260.0);
    vec3 n = normalize(normal);
    vec3 p = position + n * roll;
    n = normalize(n + vec3(0.0, roll * vEdge * 260.0, 0.0));
    vNor = n;
    vPos = p;
    vFold = aFold;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const CLOTH_FRAG = /* glsl */ `
  uniform sampler2D uMapA;
  uniform sampler2D uMapB;
  uniform vec4 uCropA;
  uniform vec4 uCropB;
  uniform vec3 uBaseA;
  uniform vec3 uBaseB;
  uniform vec2 uSheen;
  uniform float uFade;
  uniform vec3 uLight;
  varying vec2 vUv;
  varying vec3 vNor;
  varying vec3 vPos;
  varying float vFold;
  varying float vEdge;

  void main() {
    float facing = gl_FrontFacing ? 1.0 : -1.0;
    vec3 N = normalize(vNor) * facing;
    vec3 V = normalize(cameraPosition - vPos);

    // which cloth is on top here
    float fresh = max(smoothstep(-0.0015, 0.0015, vEdge), uFade);
    vec3 mapA = texture2D(uMapA, vUv * uCropA.xy + uCropA.zw).rgb;
    vec3 mapB = texture2D(uMapB, vUv * uCropB.xy + uCropB.zw).rgb;
    vec3 albedo = mix(mapA, mapB, fresh);
    vec3 plain = mix(uBaseA, uBaseB, fresh);
    float sheen = mix(uSheen.x, uSheen.y, fresh);

    // the wrong side is paler, the way a printed cloth shows through
    if (!gl_FrontFacing) albedo = mix(albedo, plain, 0.45) * 0.9 + 0.025;

    // plain weave, only once a thread is wide enough on screen to be drawn cleanly
    vec2 thread = vUv * vec2(170.0, 250.0);
    vec2 fw = fwidth(thread);
    float closeUp = 1.0 - smoothstep(0.22, 0.5, max(fw.x, fw.y));
    vec2 cell = fract(thread) - 0.5;
    vec2 id = floor(thread);
    float weft = step(0.5, fract((id.x + id.y) * 0.5));
    float bump = mix(cos(cell.x * 3.1416), cos(cell.y * 3.1416), weft);
    albedo *= 1.0 + (bump - 0.637) * 0.13 * closeUp;
    N = normalize(N + vec3(cell.x * (1.0 - weft), cell.y * weft, 0.0) * 0.3 * closeUp);
    // uneven yarn, faint, readable from further away
    albedo *= 1.0 + 0.014 * sin(vUv.y * 211.0 + sin(vUv.x * 7.0) * 2.0) * sin(vUv.y * 73.0 + 1.3);

    // turned hem with a line of stitching
    vec2 inset = min(vUv, 1.0 - vUv) * vec2(${CLOTH_W.toFixed(2)}, ${CLOTH_H.toFixed(1)});
    float hem = min(inset.x, inset.y);
    float seam = (hem - 0.026) / 0.0026;
    albedo *= 1.0 - 0.17 * exp(-seam * seam) - 0.035 * (1.0 - step(0.026, hem));

    float nl = dot(N, uLight);
    float wrap = clamp((nl + 0.35) / 1.35, 0.0, 1.0);
    float lit = 0.27 + 0.81 * wrap * wrap * (3.0 - 2.0 * wrap);
    lit *= 1.0 + clamp(vFold * facing * 0.36, -0.44, 0.07);
    float nv = clamp(dot(N, V), 0.0, 1.0);
    float rim = pow(1.0 - nv, 3.0);
    vec3 H = normalize(uLight + V);
    float gloss = pow(clamp(dot(N, H), 0.0, 1.0), 14.0);

    vec3 col = albedo * lit;
    // light passing through where the cloth turns away from the lamp
    col += albedo * albedo * 0.2 * clamp(0.3 - nl, 0.0, 1.0);
    col += (vec3(sheen) + albedo * 0.16) * rim * (0.35 + 0.65 * wrap);
    col += plain / (max(max(plain.r, plain.g), plain.b) + 0.001) * sheen * 0.4 * gloss;

    // the new length throws a shadow on the old one, and catches light along its own hem
    float below = (1.0 - smoothstep(-0.0015, 0.0015, vEdge)) * exp(min(vEdge, 0.0) * 34.0);
    col *= 1.0 - 0.6 * below * (1.0 - uFade);
    float lip = smoothstep(0.0, 0.002, vEdge) * exp(-max(vEdge, 0.0) * 150.0);
    col += (albedo * 0.35 + 0.05) * lip;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const RAIL_VERT = /* glsl */ `
  varying vec3 vNor;
  void main() {
    vNor = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const RAIL_FRAG = /* glsl */ `
  uniform vec3 uInk;
  uniform vec3 uLight;
  varying vec3 vNor;
  void main() {
    float nl = dot(normalize(vNor), uLight);
    vec3 col = uInk * (0.72 + 0.32 * nl) + 0.1 * pow(clamp(nl, 0.0, 1.0), 24.0);
    gl_FragColor = vec4(max(col, 0.0), 1.0);
    #include <colorspace_fragment>
  }
`;
// everything slid along the light direction until it lies on the wall
const CAST_VERT = /* glsl */ `
  uniform vec3 uLight;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    float away = max(p.z - (${WALL.toFixed(2)}), 0.0);
    p.xy -= uLight.xy / uLight.z * away * 0.8;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
const QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const BLUR_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    float s = 0.0;
    float t = 0.0;
    for (int i = -6; i <= 6; i++) {
      float f = float(i);
      float w = exp(-f * f / 14.0);
      s += texture2D(uTex, vUv + uDir * f).r * w;
      t += w;
    }
    gl_FragColor = vec4(vec3(s / t), 1.0);
  }
`;
const SHADOW_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    gl_FragColor = vec4(uColor, texture2D(uTex, vUv).r * 0.42);
    #include <colorspace_fragment>
  }
`;

/* -------------------------------------------------------------------- stage */

/** uv scale and offset so a print covers the cloth without distortion; what is cut comes mostly off the top */
function cropOf([w, h], out) {
  const have = w / h, want = CLOTH_W / CLOTH_H, trim = 0.004; // a few exports carry a dark line on their edge
  let sx = 1, sy = 1;
  if (have > want) sx = want / have; else sy = have / want;
  sx *= 1 - trim * 2;
  sy *= 1 - trim * 2;
  return out.set(sx, sy, (1 - sx) / 2, trim + (1 - trim * 2 - sy) * 0.15);
}

function createStage({ canvas, section, box, start, still, onGrab, onLost }) {
  const small = isSmall();
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  const sim = createCloth({ ...(small ? { nx: 29, ny: 38, pins: 5 } : { nx: 43, ny: 60, pins: 7 }), width: CLOTH_W, height: CLOTH_H, wall: WALL + 0.02 });
  sim.wind = still ? 0 : 1;

  const trash = [];
  const keep = (x) => { trash.push(x); return x; };
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 40);

  /* textures */
  const loader = new TextureLoader();
  const textures = new Map();
  let dead = false;
  const plain = (hex) => { // a plain length of the right colour, if an image cannot be loaded
    const c = new Color(hex).convertLinearToSRGB();
    const t = new DataTexture(new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 255]), 1, 1);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return keep(t);
  };
  const load = (i) => {
    if (!textures.has(i)) {
      textures.set(i, blobUrl(PRINTS[i].url).then((u) => loader.loadAsync(u)).then((t) => {
        if (dead) { t.dispose(); return null; }
        keep(t);
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        renderer.initTexture(t);
        return t;
      }).catch(() => (dead ? null : plain(PRINTS[i].base))));
    }
    return textures.get(i);
  };

  /* cloth */
  const { nx, ny } = sim;
  const geo = keep(new BufferGeometry());
  const aPos = new BufferAttribute(sim.pos, 3).setUsage(DynamicDrawUsage);
  const aNor = new BufferAttribute(sim.nrm, 3).setUsage(DynamicDrawUsage);
  const aFold = new BufferAttribute(sim.fold, 1).setUsage(DynamicDrawUsage);
  const uv = new Float32Array(sim.count * 2);
  const idx = new Uint16Array((nx - 1) * (ny - 1) * 6);
  for (let j = 0, k = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = j * nx + i;
      uv[p * 2] = i / (nx - 1);
      uv[p * 2 + 1] = 1 - j / (ny - 1);
      if (i < nx - 1 && j < ny - 1) {
        // alternate the diagonal so folds do not lean one way
        const q = (i + j) % 2 ? [p, p + nx, p + 1, p + 1, p + nx, p + nx + 1] : [p, p + nx, p + nx + 1, p, p + nx + 1, p + 1];
        for (const v of q) idx[k++] = v;
      }
    }
  }
  geo.setAttribute('position', aPos);
  geo.setAttribute('normal', aNor);
  geo.setAttribute('aFold', aFold);
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(new BufferAttribute(idx, 1));

  const first = PRINTS[start];
  const blank = plain(first.base);
  const U = {
    uMapA: { value: blank }, uMapB: { value: blank },
    uCropA: { value: cropOf(first.size, new Vector4()) }, uCropB: { value: new Vector4(1, 1, 0, 0) },
    uBaseA: { value: new Color(first.base) }, uBaseB: { value: new Color(first.base) },
    uSheen: { value: new Vector2(first.sheen, first.sheen) },
    uFront: { value: 3 }, uLift: { value: 0 }, uFade: { value: 0 }, uLight: { value: LIGHT },
  };
  const cloth = new Mesh(geo, keep(new ShaderMaterial({ uniforms: U, vertexShader: CLOTH_VERT, fragmentShader: CLOTH_FRAG, side: DoubleSide })));
  cloth.frustumCulled = false;
  scene.add(cloth);

  /* rail, cords, rings and clips */
  const ink = { value: new Color(first.ink) };
  const railMat = keep(new ShaderMaterial({ uniforms: { uInk: ink, uLight: { value: LIGHT } }, vertexShader: RAIL_VERT, fragmentShader: RAIL_FRAG }));
  const add = (g, x, y) => {
    const m = new Mesh(g, railMat);
    m.position.set(x, y, 0);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const half = sim.pinX[sim.pinX.length - 1] + 0.13;
  const railY = sim.top + 0.052;
  add(keep(new CylinderGeometry(0.0095, 0.0095, half * 2, 14)), 0, railY).rotation.z = Math.PI / 2;
  const cap = keep(new CylinderGeometry(0.016, 0.016, 0.02, 14));
  const cord = keep(new CylinderGeometry(0.0028, 0.0028, 4, 6));
  for (const s of [-1, 1]) {
    add(cap, s * half, railY).rotation.z = Math.PI / 2;
    add(cord, s * (half - 0.05), railY + 2);
  }
  const ring = keep(new TorusGeometry(0.021, 0.0036, 8, 22));
  const clip = keep(new BoxGeometry(0.026, 0.052, 0.03));
  for (const x of sim.pinX) {
    add(ring, x, railY - 0.008).rotation.y = Math.PI / 2.6;
    add(clip, x, sim.top - 0.004);
  }

  /* soft shadow on the wall */
  const SPAN = 3.4;
  const target = () => keep(new WebGLRenderTarget(256, 256, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }));
  const rtA = target(), rtB = target();
  const castMat = keep(new ShaderMaterial({ uniforms: { uLight: { value: LIGHT } }, vertexShader: CAST_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: DoubleSide, depthTest: false }));
  const castCam = new OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 0.1, 10);
  castCam.position.set(0.1, -0.05, 5);
  const plane = keep(new PlaneGeometry(1, 1));
  const blurMat = keep(new ShaderMaterial({ uniforms: { uTex: { value: null }, uDir: { value: new Vector2() } }, vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false }));
  const blurScene = new Scene();
  blurScene.add(new Mesh(plane, blurMat));
  const blurCam = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 2);
  blurCam.position.z = 1;
  const shade = (hex, out) => out.set(hex).multiplyScalar(0.12);
  const shadowColor = { value: shade(first.ground, new Color()) };
  const shadow = new Mesh(plane, keep(new ShaderMaterial({ uniforms: { uTex: { value: rtA.texture }, uColor: shadowColor }, vertexShader: QUAD_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: false })));
  shadow.scale.set(SPAN, SPAN, 1);
  shadow.position.set(0.1, -0.05, WALL);
  scene.add(shadow);

  function drawShadow() {
    shadow.visible = false;
    scene.overrideMaterial = castMat;
    renderer.setRenderTarget(rtA);
    renderer.render(scene, castCam);
    scene.overrideMaterial = null;
    shadow.visible = true;
    blurMat.uniforms.uTex.value = rtA.texture;
    blurMat.uniforms.uDir.value.set(1 / 256, 0);
    renderer.setRenderTarget(rtB);
    renderer.render(blurScene, blurCam);
    blurMat.uniforms.uTex.value = rtB.texture;
    blurMat.uniforms.uDir.value.set(0, 1 / 256);
    renderer.setRenderTarget(rtA);
    renderer.render(blurScene, blurCam);
    renderer.setRenderTarget(null);
  }

  /* size: the CSS box says where the cloth hangs, the canvas covers the whole section */
  let W = 0, H = 0, quality = 1;
  let awake = 0; // seconds of simulation still wanted when motion is reduced
  let dirty = true;
  const resize = () => {
    const s = section.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (s.width < 2 || b.height < 2) return;
    W = s.width;
    H = s.height;
    let dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75) * quality;
    dpr = Math.min(dpr, Math.sqrt(5.2e6 / (W * H)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    const perUnit = b.height / CLOTH_H;
    camera.position.set(0, 0, H / perUnit / 2 / Math.tan((camera.fov * Math.PI) / 360));
    // shift the picture, not the camera, so the cloth is seen square on wherever it hangs
    camera.setViewOffset(W, H, W / 2 - (b.left - s.left + b.width / 2), H / 2 - (b.top - s.top + b.height / 2), W, H);
    camera.updateMatrixWorld();
    dirty = true;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(section);
  ro.observe(box);
  resize();

  /* pointer */
  const ray = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  };
  const onPlane = (r, z) => hit.copy(r.direction).multiplyScalar((z - r.origin.z) / r.direction.z).add(r.origin);
  const find = (r) => sim.pick(r.origin.x, r.origin.y, r.origin.z, r.direction.x, r.direction.y, r.direction.z, small ? 0.09 : 0.06);
  let held = null, last = null, hover = null;

  const move = (e) => {
    if (held) {
      if (e.pointerId !== held.id) return;
      const p = onPlane(aim(e), held.z);
      sim.moveTo(p.x + held.dx, p.y + held.dy, held.z);
      awake = 6;
    } else if (e.pointerType === 'mouse') hover = { clientX: e.clientX, clientY: e.clientY };
  };
  const down = (e) => {
    if (held || !ready || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const r = aim(e);
    const p = find(r);
    if (p < 0) return;
    const at = sim.grabAt(p);
    if (!at) return;
    const z = Math.min(at.z + 0.16, 0.4); // lifted slightly off the wall
    onPlane(r, z);
    held = { id: e.pointerId, dx: at.x - hit.x, dy: at.y - hit.y, z, t: e.timeStamp, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    canvas.dataset.cursor = 'held';
    onGrab();
    move(e);
  };
  const up = (e) => {
    if (!held || e.pointerId !== held.id) return;
    const tap = e.type === 'pointerup' && e.timeStamp - held.t < 260 && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8;
    held = null;
    last = null;
    sim.release();
    canvas.dataset.cursor = '';
    if (tap) { onPlane(aim(e), 0); sim.poke(hit.x, hit.y, 0.24, 0, 0, -2.6); }
    awake = 6;
  };
  const leave = () => { hover = null; last = null; };
  const brush = (dt) => { // the pointer passing over the cloth stirs it a little
    if (!hover || held) return;
    const r = aim(hover);
    hover = null;
    const over = find(r) >= 0;
    if ((canvas.dataset.cursor === 'over') !== over) canvas.dataset.cursor = over ? 'over' : '';
    onPlane(r, 0);
    if (last && over && !still) {
      const k = 0.3 / Math.max(dt, 0.008);
      const vx = clamp(-1.6, 1.6, (hit.x - last.x) * k), vy = clamp(-1.6, 1.6, (hit.y - last.y) * k);
      sim.poke(hit.x, hit.y, 0.13, vx, vy, -Math.hypot(vx, vy) * 0.7);
    }
    last = { x: hit.x, y: hit.y };
  };
  const ends = ['pointerup', 'pointercancel', 'lostpointercapture'];
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', leave);
  ends.forEach((n) => canvas.addEventListener(n, up));

  /* loop */
  let raf = 0, then = 0, on = false, ready = false, lost = false, greeted = false;
  let scrollY = window.scrollY, slow = 0, frames = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const gap = then ? (now - then) / 1000 : 1 / 60;
    then = now;
    if (!ready || lost || !W) return;
    const dt = Math.min(gap, 1 / 24);

    const dy = window.scrollY - scrollY;
    scrollY = window.scrollY;
    brush(dt);
    if (still) {
      if (awake > 0) { awake -= dt; sim.advance(dt); dirty = true; }
      if (!dirty) return;
    } else {
      const want = gap < 0.1 ? clamp(-2.6, 2.6, dy / Math.max(gap, 0.008) / 900) : 0;
      sim.push += (want - sim.push) * Math.min(1, dt * 6);
      sim.advance(dt);
    }
    dirty = false;
    aPos.needsUpdate = true;
    aNor.needsUpdate = true;
    aFold.needsUpdate = true;
    drawShadow();
    renderer.render(scene, camera);

    // If this machine cannot keep up, draw fewer pixels. Throttled (hidden) panes are not a sign of that.
    if (gap < 0.09 && quality > 0.6) {
      frames++;
      if (gap > 0.0235) slow++;
      if (frames >= 90) {
        if (slow > 55) { quality *= 0.8; resize(); }
        frames = 0;
        slow = 0;
      }
    }
  };
  const run = (yes) => {
    on = yes;
    if (yes && !raf && !dead) { then = 0; scrollY = window.scrollY; dirty = true; raf = requestAnimationFrame(frame); }
    if (!yes && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (yes && ready && !greeted) { greeted = true; if (!still) sim.gust(1.1); }
  };
  const io = new IntersectionObserver((e) => run(e[e.length - 1].isIntersecting));
  io.observe(section);

  const onCtxLost = (e) => { e.preventDefault(); if (!dead) { lost = true; onLost(true); } };
  const onCtxBack = () => { lost = false; dirty = true; onLost(false); };
  canvas.addEventListener('webglcontextlost', onCtxLost);
  canvas.addEventListener('webglcontextrestored', onCtxBack);

  /* let the cloth hang before anyone sees it, in slices so the page never stalls */
  let slices = 8;
  const settle = () => {
    sim.settle(30);
    if (--slices) { timer = setTimeout(settle, 12); return; }
    ready = true;
    dirty = true;
    if (on) run(true);
  };
  let timer = setTimeout(settle, 0);
  load(start).then((t) => { if (!dead && t && U.uMapA.value === blank) { U.uMapA.value = t; dirty = true; } });

  const mixA = new Color(), mixB = new Color();
  return {
    load,
    /** hang print i over the current one, ready to come down */
    prepare(i, tex) {
      U.uMapB.value = tex;
      cropOf(PRINTS[i].size, U.uCropB.value);
      U.uBaseB.value.set(PRINTS[i].base);
      U.uSheen.value.y = PRINTS[i].sheen;
      if (!still) sim.gust(0.55);
    },
    /** v: 1 at the top of the cloth, 0 at the hem */
    front(v) {
      U.uFront.value = v;
      U.uLift.value = 0.035;
      sim.front.y = (v - 0.5) * CLOTH_H;
      sim.front.amp = 6;
    },
    fade(f) { U.uFade.value = f; dirty = true; },
    tint(from, to, f) {
      ink.value.copy(mixA.set(PRINTS[from].ink)).lerp(mixB.set(PRINTS[to].ink), f);
      shadowColor.value.copy(shade(PRINTS[from].ground, mixA)).lerp(shade(PRINTS[to].ground, mixB), f);
      dirty = true;
    },
    commit() {
      U.uMapA.value = U.uMapB.value;
      U.uCropA.value.copy(U.uCropB.value);
      U.uBaseA.value.copy(U.uBaseB.value);
      U.uSheen.value.x = U.uSheen.value.y;
      U.uFront.value = 3;
      U.uLift.value = 0;
      U.uFade.value = 0;
      sim.front.amp = 0;
      dirty = true;
    },
    shake() { sim.gust(1.5); awake = 6; },
    dispose() {
      dead = true;
      clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
      ends.forEach((n) => canvas.removeEventListener(n, up));
      canvas.removeEventListener('webglcontextlost', onCtxLost);
      canvas.removeEventListener('webglcontextrestored', onCtxBack);
      trash.forEach((x) => x.dispose());
      renderer.dispose();
    },
  };
}

/* ------------------------------------------------------------------ section */

export default function Cloth() {
  const { openPiece } = useUI();
  const root = useRef(null);
  const canvas = useRef(null);
  const box = useRef(null);
  const flood = useRef(null);
  const info = useRef(null);
  const words = useRef([]);
  const stage = useRef(null);
  const show = useRef({ at: 0, want: 0, busy: false, tl: null, dead: false });
  const [pick, setPick] = useState(0); // the swatch that is chosen
  const [shown, setShown] = useState(0); // the print whose words are on the page
  const [grabbed, setGrabbed] = useState(false);
  const [flat, setFlat] = useState(false); // no WebGL: show the artwork itself

  /* the stage is only built once the section is getting close */
  useEffect(() => {
    const s = show.current;
    s.dead = false;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      try {
        stage.current = createStage({
          canvas: canvas.current, section: root.current, box: box.current, start: s.at, still: reduced(),
          onGrab: () => setGrabbed(true), onLost: setFlat,
        });
      } catch {
        setFlat(true);
      }
    }, { rootMargin: '120% 0px' });
    io.observe(root.current);
    return () => {
      s.dead = true;
      s.busy = false;
      io.disconnect();
      s.tl?.kill();
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      gsap.from('.cloth__word', { yPercent: 125, duration: 1.3, stagger: 0.12, scrollTrigger: { trigger: root.current, start: 'top 62%', once: true } });
      gsap.from('.cloth__swatch', { scale: 0.4, rotation: -14, duration: 0.9, stagger: 0.06, scrollTrigger: { trigger: '.cloth__picker', start: 'top 92%', once: true } });
      gsap.to('.cloth__hint span', { x: 7, duration: 0.8, ease: 'sine.inOut', repeat: -1, yoyo: true });
    });
    return () => mm.revert();
  }, { scope: root });

  const run = useCallback(async (to) => {
    const s = show.current;
    s.want = to;
    if (s.busy) { s.tl?.timeScale(2.4); return; } // finish quickly, then hang the one asked for last
    if (to === s.at) return;
    s.busy = true;
    const from = s.at;
    const st = stage.current;
    if (st) {
      const tex = await st.load(to);
      if (s.dead) return;
      if (tex) st.prepare(to, tex);
    }
    const el = root.current, wash = flood.current;
    const next = PRINTS[to];
    const swap = () => flushSync(() => setShown(to));
    const colours = () => { el.style.setProperty('--ground', next.ground); el.style.setProperty('--ink', next.ink); };
    const done = () => {
      el.style.backgroundColor = next.ground;
      wash.style.visibility = 'hidden';
      st?.commit();
      s.at = to;
      s.busy = false;
      s.tl = null;
      if (s.want !== to) run(s.want);
    };
    wash.style.backgroundColor = next.ground;
    const tl = gsap.timeline({ onComplete: done });
    s.tl = tl;
    if (s.want !== to) tl.timeScale(2.4);

    if (reduced()) {
      const f = { v: 0 };
      wash.style.clipPath = 'none';
      wash.style.opacity = 0;
      wash.style.visibility = 'visible';
      tl.to(f, { v: 1, duration: 0.5, ease: 'none', onUpdate: () => { wash.style.opacity = f.v; st?.fade(f.v); st?.tint(from, to, f.v); } }, 0)
        .to([info.current, ...words.current], { opacity: 0, duration: 0.22, ease: 'none' }, 0)
        .call(() => { swap(); colours(); }, null, 0.25)
        .to([info.current, ...words.current], { opacity: 1, duration: 0.22, ease: 'none' }, 0.28);
      return;
    }

    const f = { ground: -0.06, cloth: 1.08, tint: 0 };
    wash.style.opacity = 1;
    wash.style.clipPath = floodPath(f.ground);
    wash.style.visibility = 'visible';
    st?.front(f.cloth);
    tl.to(words.current, { yPercent: -125, duration: 0.5, stagger: 0.05, ease: 'power3.in', overwrite: 'auto' }, 0)
      .to(info.current, { opacity: 0, y: -10, duration: 0.3, ease: 'power2.in' }, 0)
      .to(f, { ground: 1.06, duration: 1.35, ease: 'power2.inOut', onUpdate: () => { wash.style.clipPath = floodPath(f.ground); } }, 0.05)
      .to(f, { cloth: -0.12, duration: 1.45, ease: 'power2.inOut', onUpdate: () => st?.front(f.cloth) }, 0.18)
      .to(f, { tint: 1, duration: 0.5, ease: 'none', onUpdate: () => st?.tint(from, to, f.tint) }, 0.4)
      .call(colours, null, 0.55)
      .call(swap, null, 0.62)
      .fromTo(words.current, { yPercent: 125 }, { yPercent: 0, duration: 1.05, stagger: 0.09, immediateRender: false }, 0.66)
      .fromTo(info.current, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, immediateRender: false }, 1.1);
  }, []);

  const choose = (i) => { setPick(i); run(i); };
  const p = PRINTS[shown];
  const start = PRINTS[0];

  return (
    <section id="prints" className="cloth" ref={root} aria-labelledby="cloth-title"
      style={{ '--ground': start.ground, '--ink': start.ink, '--pinked': PINKED, backgroundColor: start.ground }}>
      <div className="cloth__flood" ref={flood} aria-hidden="true" />
      <h2 id="cloth-title" className="sr">Prints and embroidery</h2>

      <p className="cloth__name display" aria-hidden="true">
        {p.name.map((w, k) => (
          <span className="cloth__mask" key={k}><span className="cloth__word" ref={(n) => { if (n) words.current[k] = n; }}>{w}</span></span>
        ))}
      </p>

      <div className="cloth__box" ref={box}>
        {flat && <img className="cloth__flat" src={PRINTS[pick].url} alt={`${PRINTS[pick].title}, artwork`} />}
      </div>
      <canvas className="cloth__canvas" ref={canvas} hidden={flat} role="img" aria-label={`A hanging length of cloth. ${p.line}`} />
      {!grabbed && !flat && <p className="cloth__hint" aria-hidden="true"><span>Grab the cloth</span></p>}

      <fieldset className="cloth__picker">
        <legend className="sr">Choose a print</legend>
        <div className="cloth__row">
          {PRINTS.map((q, i) => (
            <label className="cloth__opt" key={q.key}>
              <input type="radio" name="cloth-print" checked={pick === i} onChange={() => choose(i)} />
              <span className="cloth__swatch"><span style={swatchStyle(q)} /></span>
              <span className="cloth__label">{q.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="cloth__info">
        <div className="cloth__words" ref={info} aria-live="polite">
          <h3 className="h3 display">{p.title}</h3>
          <p className="cloth__line">{p.line}</p>
        </div>
        <div className="cloth__acts">
          <button type="button" className="pill" onClick={() => openPiece(PRINTS[pick].item)}>See the design</button>
          {!flat && <button type="button" className="cloth__shake" onClick={() => stage.current?.shake()}>Shake the cloth</button>}
        </div>
      </div>
    </section>
  );
}
