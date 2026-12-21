import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cut, blobUrl } from '../lib/images';
import { reduced, gsap } from '../lib/motion';
import { useUI } from '../lib/ui';
import { stage, hasWebGL } from './stage';
import { mothShape, dressShape, dustShape } from './shapes';
import { scaleVert, scaleFrag, photoVert, photoFrag } from './shaders';
import './ScaleField.css';

const DUST = 5;

/* one moth scale: narrow root, broad body, three soft teeth at the tip */
function scaleGeometry(side) {
  const count = side * side, g = new THREE.InstancedBufferGeometry();
  const o = [[0, 0], [.2, .16], [.4, .55], [.42, .86], [.27, 1], [.14, .92], [0, 1.03], [-.14, .92], [-.27, 1], [-.42, .86], [-.4, .55], [-.2, .16]];
  const v = [0, .5, .1], idx = [];
  o.forEach(([x, y], i) => { v.push(x, y, .1 * Math.sin(y * Math.PI) - x * x * .5); idx.push(0, i + 1, ((i + 1) % o.length) + 1); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
  const ref = new Float32Array(count * 2), rnd = new Float32Array(count * 4).map(Math.random);
  for (let i = 0; i < count; i++) { ref[i * 2] = ((i % side) + .5) / side; ref[i * 2 + 1] = (Math.floor(i / side) + .5) / side; }
  g.setAttribute('aRef', new THREE.InstancedBufferAttribute(ref, 2));
  g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4));
  g.instanceCount = count;
  return g;
}

export default function ScaleField() {
  const host = useRef(null), { ready } = useUI();

  useEffect(() => {
    if (!hasWebGL()) return;
    const el = host.current, still = reduced();
    const small = Math.min(innerWidth, innerHeight) < 600;
    const side = small ? 104 : 160, N = side * side;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }); }
    catch { stage.webgl = false; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // lower caps left the dress photos soft on phones
    const dom = renderer.domElement; el.appendChild(dom);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 60), group = new THREE.Group();
    cam.position.z = 5 / Math.tan((14 * Math.PI) / 180); scene.add(group);

    const val = (value) => ({ value });
    const u = {
      tPosA: val(null), tPosB: val(null), tColA: val(null), tColB: val(null), uMix: val(0), uT: val(0), uPhase: val(0), uAmp: val(.46),
      uMothA: val(1), uMothB: val(0), uPhoto: val(0), uBurst: val(0), uPtrOn: val(0), uFitA: val(new THREE.Vector4(0, 0, 0, 1)), uFitB: val(new THREE.Vector4(0, 0, 0, 1)),
      uPtr: val(new THREE.Vector2(0, 9)), uSway: val(new THREE.Vector3()),
    };
    const geo = scaleGeometry(side);
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: scaleVert, fragmentShader: scaleFrag, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);

    const shapes = [], photos = [], trash = [geo, mat];
    let dead = false, lost = false, dirty = true, viewW = 10, w = 1, h = 1;
    const tex = (s) => {
      s.tp = new THREE.DataTexture(s.pos, side, side, THREE.RGBAFormat, THREE.FloatType);
      s.tc = new THREE.DataTexture(s.col, side, side, THREE.RGBAFormat, THREE.UnsignedByteType);
      s.tp.needsUpdate = s.tc.needsUpdate = true; trash.push(s.tp, s.tc);
      return s;
    };
    shapes[0] = tex(mothShape(N)); shapes[0].hi += 1.1; // the wings rise as they beat
    shapes[DUST] = tex(dustShape(N));
    (async () => {
      const keys = ['d3', 'd2', 'leaf', 'wing'], trace = [805, 805, 1239, 1355];
      for (let i = 0; i < 4; i++) {
        await new Promise((r) => setTimeout(r, 30));
        const cropped = i < 2; // leaf and wing are traced all the way round
        const s = await dressShape(await blobUrl(cut(keys[i])), N, cropped, trace[i]); if (dead) return;
        const t = await new THREE.TextureLoader().loadAsync(await blobUrl(cut(keys[i]))); if (dead) { t.dispose(); return; }
        t.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const m = new THREE.ShaderMaterial({ uniforms: { map: val(t), uShow: val(0), uAspect: val(s.aspect), uFade: val(cropped ? 1 : 0) }, vertexShader: photoVert, fragmentShader: photoFrag, transparent: true, depthWrite: false });
        const g = new THREE.PlaneGeometry(s.height * s.aspect, s.height), p = new THREE.Mesh(g, m);
        p.visible = false; group.add(p); trash.push(t, m, g);
        photos[i + 1] = p; shapes[i + 1] = tex(s); dirty = true;
      }
    })().catch((e) => console.warn('Dress shapes failed to load', e));

    const size = () => {
      w = el.clientWidth || innerWidth; h = el.clientHeight || innerHeight;
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); viewW = 10 * cam.aspect; dirty = true;
    };
    addEventListener('resize', size); size();

    /* The free space each shape may use, read from the real text so nothing collides on any screen.
       Pixels from the top left of the window; offsets ignore the scroll animations. */
    const $ = (q) => document.querySelector(q), room = {};
    const measure = () => {
      const upright = viewW < 9.9, hb = $('.hero-b'), hf = $('.hero-front');
      // beside the words, the lower wings must stop short of the text on the left
      room.wide = !upright && hf ? Math.max(.25, (w / 2 - hf.offsetLeft - hf.offsetWidth - 4) / .86 * 2 / w) : .6;
      room.hero = upright && hb && hf ? { t: hb.offsetTop + hb.offsetHeight * .8, b: hf.offsetTop - 6 } : null;
      for (let i = 0; i < 4; i++) {
        const word = $(`.looks-w${i} .looks-b`), text = $(`.looks-f${i}`);
        room[i + 1] = upright && word && text ? { t: word.offsetTop + word.offsetHeight * .82, b: text.offsetTop - 8 } : null;
      }
      const c = $('#contact'), ct = c?.querySelector('.contact-title'), cf = c?.querySelector('.contact-foot');
      if (ct && cf) {
        const top = innerHeight - c.offsetHeight, mail = c.querySelector('.contact-email'), beside = innerHeight <= 520 && innerWidth / innerHeight >= 11 / 9;
        room.contact = beside
          ? { l: Math.max(ct.offsetLeft + ct.offsetWidth, mail.offsetLeft + mail.offsetWidth) + 8, r: w - 8, t: 12, b: top + cf.offsetTop - 4 }
          : { t: 14, b: top + ct.offsetTop + 4 };
      }
      dirty = true;
    };
    const watch = new ResizeObserver(measure);
    document.querySelectorAll('.hero-front, .hero-b, .looks-f, .looks-b, #contact, .contact-title, .contact-email').forEach((n) => watch.observe(n));
    addEventListener('resize', measure); document.fonts?.ready.then(() => { if (!dead) measure(); }); measure();

    /* centre a shape in its free space, as large as fits */
    const seat = (v, r, s, max) => {
      const l = r.l ?? w * .01, right = r.r ?? w * .99, unit = 10 / h, lo = s.lo ?? -s.height / 2, hi = s.hi ?? s.height / 2;
      const k = Math.max(.12, Math.min(max, ((right - l) * unit) / (s.halfWidth * 2), ((r.b - r.t) * unit) / (hi - lo)));
      return v.set(((l + right) / 2 - w / 2) * unit, 5 - ((r.t + r.b) / 2) * unit - k * (lo + hi) / 2, 0, k);
    };
    /* where each shape sits in this viewport */
    const fit = (i, v) => {
      const s = shapes[i], full = s.halfWidth * 2;
      if (i === DUST) return v.set(0, 0, 0, 1);
      if (i === 0) {
        if (stage.contact > 0) return room.contact ? seat(v, room.contact, s, .66) : v.set(0, 1.9, 0, Math.min(.62, (viewW * .6) / full));
        return room.hero ? seat(v, room.hero, s, .8) : v.set(0, -.6, 0, Math.min(.95, (viewW * Math.min(.6, room.wide)) / full));
      }
      return room[i] ? seat(v, room[i], { ...s, lo: -s.height / 2, hi: s.height / 2 }, .8) : v.set(0, -.1, 0, Math.min(1, (viewW * .98) / full));
    };

    const ptr = { x: 0, y: 0, on: 0, tx: 0, ty: 0 };
    const move = (e) => { ptr.tx = (e.clientX / w - .5) * viewW; ptr.ty = (.5 - e.clientY / h) * 10; ptr.on = 1; dirty = true; };
    const leave = () => { ptr.on = 0; dirty = true; };
    const seen = new Set();
    const press = (e) => {
      if (still || !seen.size || e.target.closest?.('a,button,dialog,input,[role=slider]') || !e.target.closest?.('#top,#work,#contact')) return;
      move(e); gsap.killTweensOf(stage, 'burst');
      gsap.timeline().to(stage, { burst: 1, duration: .5, ease: 'power3.out' }).to(stage, { burst: 0, duration: 1.7, ease: 'power2.inOut' });
    };
    addEventListener('pointermove', move, { passive: true }); addEventListener('click', press);
    document.documentElement.addEventListener('pointerleave', leave);
    dom.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
    dom.addEventListener('webglcontextrestored', () => { lost = false; dirty = true; });

    /* draw only while a see-through section is on screen */
    const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))); dirty = true; });
    ['top', 'work', 'contact'].forEach((id) => { const n = document.getElementById(id); if (n) io.observe(n); });

    let grounds = null, time = 0, phase = 0, vel = 0, lastT = 0;
    const tick = (_t, ms) => {
      if (!seen.size || lost || document.hidden || (still && !dirty)) return;
      dirty = false;
      const dt = Math.min(ms / 1000, .05), ease = (k) => (still ? 1 : 1 - Math.exp(-dt * k));
      // the moth comes back as the last section arrives, on lilac again
      const end = document.getElementById('contact'), top = end && seen.has(end) ? end.getBoundingClientRect().top / innerHeight : 9;
      stage.contact = top < .9 ? Math.min(1, Math.max(.0001, (.9 - top) / .85)) : 0;
      if (!grounds) grounds = document.querySelector('.looks-grounds');
      if (grounds) grounds.style.visibility = top < 1.05 ? 'hidden' : '';
      let a = 0, b = 0, m = 0;
      if (stage.contact > 0 || stage.intro < 1) { a = DUST; m = still ? 1 : stage.contact > 0 ? stage.contact : stage.intro; }
      else if (!still) { const t = Math.min(3.9999, Math.max(0, stage.t)); a = Math.floor(t); b = a + 1; m = t - a; }
      if (!shapes[a] || !shapes[b]) { a = b = 0; m = 0; }
      if (u.tPosA.value !== shapes[a].tp || u.tPosB.value !== shapes[b].tp) {
        u.tPosA.value = shapes[a].tp; u.tColA.value = shapes[a].tc; u.tPosB.value = shapes[b].tp; u.tColB.value = shapes[b].tc;
      }
      u.uMix.value = m; u.uMothA.value = +(a === 0); u.uMothB.value = +(b === 0);
      fit(a, u.uFitA.value); fit(b, u.uFitB.value);

      vel += (Math.abs(stage.t - lastT) * 40 - vel) * ease(4); lastT = stage.t;
      if (!still) { time += dt; phase += dt * (1.7 + Math.min(6, vel) + stage.burst * 9 + (stage.intro < 1 ? 4 : 0)); }
      ptr.x += (ptr.tx - ptr.x) * ease(7); ptr.y += (ptr.ty - ptr.y) * ease(7);
      u.uT.value = time; u.uPhase.value = phase; u.uAmp.value = still ? .2 : .46; u.uBurst.value = stage.burst;
      u.uPtr.value.set(ptr.x, ptr.y); u.uPtrOn.value += (ptr.on - u.uPtrOn.value) * ease(4);
      u.uSway.value.set(-.34 + ptr.y * .025 + Math.sin(time * .9) * .05, ptr.x * .03, Math.sin(time * .55) * .06 - ptr.x * .012);
      if (a === 0) { u.uFitA.value.x += ptr.x * .05; u.uFitA.value.y += Math.sin(phase - .8) * .09 + ptr.y * .035; }
      if (b === 0) { u.uFitB.value.x += ptr.x * .05; u.uFitB.value.y += Math.sin(phase - .8) * .09 + ptr.y * .035; }

      const cur = Math.round(stage.t), on = !still && stage.contact === 0 && stage.intro >= 1 && photos[cur];
      u.uPhoto.value = on ? stage.photo : 0;
      photos.forEach((p, i) => {
        p.visible = i === cur && u.uPhoto.value > .001;
        if (!p.visible) return;
        const v = cur === a ? u.uFitA.value : u.uFitB.value;
        p.material.uniforms.uShow.value = stage.photo; p.position.set(v.x, v.y, .12); p.scale.setScalar(v.w);
      });
      const calm = a === 0 || b === 0 ? .4 : 1;
      group.rotation.y += (ptr.x * .022 * calm - group.rotation.y) * ease(5);
      group.rotation.x += (-ptr.y * .012 * calm - group.rotation.x) * ease(5);
      mesh.visible = stage.intro > 0;
      renderer.render(scene, cam);
    };
    gsap.ticker.add(tick);
    const wake = () => { dirty = true; };
    addEventListener('scales:draw', wake); if (still) addEventListener('scroll', wake, { passive: true });

    return () => {
      dead = true; watch.disconnect(); removeEventListener('resize', measure); gsap.ticker.remove(tick); io.disconnect();
      removeEventListener('resize', size); removeEventListener('pointermove', move); removeEventListener('click', press); removeEventListener('scales:draw', wake); removeEventListener('scroll', wake);
      document.documentElement.removeEventListener('pointerleave', leave);
      trash.forEach((x) => x.dispose()); renderer.dispose(); dom.remove();
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (reduced()) { stage.intro = 1; dispatchEvent(new Event('scales:draw')); return; }
    const tw = gsap.to(stage, { intro: 1, duration: 2.6, ease: 'power2.inOut' });
    return () => { tw.kill(); };
  }, [ready]);

  return <div className="scales" ref={host} aria-hidden="true" />;
}
