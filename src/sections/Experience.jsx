import { useRef } from 'react';
import { gsap, useGSAP, reduced } from '../lib/motion';
import { XP } from '../data';
import CvLink from '../lib/CvLink';
import './Experience.css';

let G = 2300;          // px/s2, tuned so a tag swings like card, not like lead
let EYE = 24;          // eyelet centre, px below the top of a tag
let FOOT = 14;         // where the next tag's string is tied, px above the bottom edge
const DROPS = [170, 78, 128, 64]; // string lengths on the wide layout
const clamp = gsap.utils.clamp;

export default function Experience() {
  const root = useRef(null);
  const shake = useRef(() => {});

  useGSAP(() => {
    const stage = root.current.querySelector('.experience-stage');
    const rail = stage.querySelector('.experience-rail');
    const svg = stage.querySelector('svg');
    const threadEl = svg.querySelector('.experience-thread');
    const strings = svg.querySelectorAll('.experience-string'), knots = svg.querySelectorAll('.experience-knot');
    const calm = reduced();
    let W = 0, sag = 0, cols = 4, running = false, clock = 0, greeted = false;
    let lastY = scrollY, lastV = 0, drag = null, prev = null;
    let y0 = 22, k1 = 1;
    const ctl = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };

    // a/w: string angle and velocity. b/wb: the tag's own angle and velocity around its eyelet.
    const tags = [...rail.children].map((li, i) => ({
      i, li, el: li.firstElementChild, string: strings[i], knot: knots[i],
      a: 0, w: 0, b: 0, wb: 0, L: 100, h: 300, half: 150, cx: 0, eyeY: 0, t: 0.5, parent: null,
      P: { x: 0, y: 0 }, E: { x: 0, y: 0 }, pvx: 0, px: null,
    }));

    /* point on the sagging thread; x is linear in t while the thread is at rest */
    const curve = (t, ox, oy) => {
      const u = 1 - t;
      return {
        x: u * u * -20 + 2 * u * t * (W / 2 + ox) + t * t * (W + 20),
        y: u * u * y0 + 2 * u * t * (y0 + sag * 2 + oy) + t * t * (y0 - 14),
      };
    };
    const tFor = (x) => clamp(0, 1, (x + 20) / (W + 40));
    const foot = (t) => { const r = t.h - EYE - FOOT; return { x: t.E.x + Math.sin(t.b) * r, y: t.E.y + Math.cos(t.b) * r }; };
    const solve = (t) => {
      t.P = t.parent ? foot(t.parent) : curve(t.t, ctl.x, ctl.y);
      t.E = { x: t.P.x + Math.sin(t.a) * t.L, y: t.P.y + Math.cos(t.a) * t.L };
    };

    const place = () => {
      threadEl.setAttribute('d', `M-20 ${y0}Q${(W / 2 + ctl.x).toFixed(1)} ${(y0 + sag * 2 + ctl.y).toFixed(1)} ${W + 20} ${y0 - 14}`);
      for (const t of tags) {
        solve(t);
        t.el.style.transform = `translate(${(t.E.x - t.cx).toFixed(2)}px, ${(t.E.y - t.eyeY).toFixed(2)}px) rotate(${(-t.b).toFixed(4)}rad)`;
        const px = t.P.x.toFixed(1), py = t.P.y.toFixed(1), ex = t.E.x.toFixed(1), ey = t.E.y.toFixed(1);
        const mx = (t.P.x + t.E.x) / 2, my = ((t.P.y + t.E.y) / 2).toFixed(1);
        t.string.setAttribute('d', `M${px} ${py}Q${(mx - 9).toFixed(1)} ${my} ${ex} ${ey}Q${(mx + 9).toFixed(1)} ${my} ${px} ${py}`);
        t.knot.setAttribute('cx', px); t.knot.setAttribute('cy', py);
      }
    };

    const layout = () => {
      W = stage.clientWidth;
      if (!W) return;
      cols = getComputedStyle(rail).gridTemplateColumns.split(' ').length; // whatever the stylesheet chose, scrollbar or not
      k1 = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16; // sizes are in rem and grow on very large screens
      G = 2300 * k1; EYE = 24 * k1; FOOT = 14 * k1; y0 = 22 * k1;
      sag = cols === 4 ? Math.min(120 * k1, W * 0.065) : cols === 2 ? 48 : 26;
      for (const t of tags) {
        t.parent = t.i >= cols ? tags[t.i - cols] : null;
        t.half = t.el.offsetWidth / 2;
        t.cx = t.el.offsetLeft + t.half;
        t.t = tFor(t.cx);
        const pad = t.parent ? 64 * k1 : curve(t.t, 0, 0).y + (cols === 4 ? DROPS[t.i] * k1 : 64 + t.i * 44) - EYE;
        t.li.style.paddingTop = `${Math.round(pad)}px`;
      }
      for (const t of tags) {
        t.h = t.el.offsetHeight;
        t.eyeY = t.el.offsetTop + EYE;
        const from = t.parent ? t.parent.eyeY + t.parent.h - EYE - FOOT : curve(t.t, 0, 0).y;
        t.L = Math.max(24, t.eyeY - from);
        t.px = null;
      }
      place();
    };

    const step = (dt) => {
      ctl.vx += ((ctl.tx - ctl.x) * 90 - ctl.vx * 5) * dt; ctl.vy += ((ctl.ty - ctl.y) * 90 - ctl.vy * 5) * dt;
      ctl.x = clamp(-140, 140, ctl.x + ctl.vx * dt); ctl.y = clamp(-90, 160, ctl.y + ctl.vy * dt);
      const wide = cols === 4, max = wide ? 0.55 : 0.2, maxB = wide ? 0.4 : 0.13, reach = wide ? 1 : 0.5;
      for (const t of tags) {
        solve(t);
        const { P } = t, arm = Math.max(90, t.L);
        const vx = t.px === null ? 0 : (P.x - t.px) / dt;
        const jolt = t.px === null ? 0 : clamp(-160, 160, vx - t.pvx);
        t.px = P.x; t.pvx = vx;
        const before = t.w;
        if (drag?.t === t) {
          const want = clamp(-reach, reach, drag.a0 + Math.atan2(drag.x - P.x, Math.max(40, drag.y - P.y)) - drag.p0);
          t.w = clamp(-9, 9, (want - t.a) * 16);
        } else {
          const breeze = calm ? 0 : Math.sin(clock * 0.9 + t.i * 1.7) * 0.22;
          t.w += (-(G / arm) * Math.sin(t.a) - t.w * 1.15 + breeze) * dt - (jolt / arm) * 0.5;
          // past the limit, ease back in rather than snapping after a big throw
          if (Math.abs(t.a) > max) { t.w -= (t.a - Math.sign(t.a) * max) * 60 * dt; t.w *= 1 - 3 * dt; }
        }
        t.w = clamp(-9, 9, t.w);
        t.a = clamp(-1.1, 1.1, t.a + t.w * dt);
        const H = Math.max(180, t.h * 0.62);
        t.wb += (-(G / H) * Math.sin(t.b) - t.wb * 1.5) * dt - clamp(-3, 3, ((t.w - before) * t.L) / H) * 0.55;
        t.b += t.wb * dt;
        if (Math.abs(t.b) > maxB) { t.b = Math.sign(t.b) * maxB; t.wb *= -0.25; }
      }
    };

    const tick = (_t, ms) => {
      const real = Math.max(ms / 1000, 1 / 240), dt = Math.min(real, 1 / 24);
      clock += dt;
      const v = (scrollY - lastY) / real;
      lastY = scrollY;
      if (!calm) {
        const dv = clamp(-900, 900, v - lastV), k = cols === 4 ? 1 : 0.4;
        for (const t of tags) {
          const side = t.i % 2 ? -1 : 1;
          t.w += dv * (0.00042 + t.i * 0.00006) * side * k; t.wb += dv * 0.0002 * side * k;
        }
        ctl.vy -= dv * 0.12;
      }
      lastV = v;
      const n = Math.max(1, Math.ceil(dt / 0.009));
      for (let k = 0; k < n; k++) step(dt / n);
      place();
    };
    const run = (on) => {
      if (on === running) return;
      running = on;
      if (on) { lastY = scrollY; lastV = 0; tags.forEach((t) => { t.px = null; }); gsap.ticker.add(tick); } else gsap.ticker.remove(tick);
    };

    shake.current = () => {
      const k = cols === 4 ? 1 : 0.5;
      ctl.vy += 620 * k; ctl.vx += 260 * k;
      tags.forEach((t) => { const side = t.i % 2 ? -1 : 1; t.w += side * (1.5 + t.i * 0.2) * k; t.wb -= side * 0.7 * k; });
    };

    /* pointer: brushing past pushes, holding pulls */
    const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const move = (e) => {
      const p = local(e);
      if (drag) {
        if (e.pointerId !== drag.id) return;
        drag.x = p.x; drag.y = p.y;
        ctl.tx = clamp(-90, 90, (p.x - drag.sx) * 0.22); ctl.ty = clamp(-70, 130, (p.y - drag.sy) * 0.4);
        return;
      }
      if (calm || e.pointerType === 'touch') return;
      if (prev && e.timeStamp - prev.t < 120) {
        const dx = clamp(-60, 60, p.x - prev.x), dy = clamp(-60, 60, p.y - prev.y);
        for (const t of tags) {
          if (Math.abs(p.x - t.E.x) > t.half + 12 || p.y < t.P.y - 6 || p.y > t.E.y + t.h - EYE + 12) continue;
          const arm = clamp(0.25, 1, (p.y - t.P.y) / (t.L + t.h));
          t.w = clamp(-4, 4, t.w + (dx / (t.L + 160)) * 1.5 * arm);
          t.wb = clamp(-3, 3, t.wb + (dx / 420) * arm);
        }
        if (Math.abs(curve(tFor(p.x), ctl.x, ctl.y).y - p.y) < 34) { ctl.vy += dy * 7; ctl.vx += dx * 5; }
      }
      prev = { ...p, t: e.timeStamp };
    };
    const drop = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag.t.li.classList.remove('is-held');
      drag = null; prev = null; ctl.tx = 0; ctl.ty = 0;
    };
    const grab = (e) => {
      if (e.button || drag) return;
      const t = tags.find((o) => o.el.contains(e.target));
      if (!t) return;
      const p = local(e);
      drag = { t, id: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, a0: t.a, p0: Math.atan2(p.x - t.P.x, Math.max(40, p.y - t.P.y)) };
      t.li.classList.add('is-held');
      try { t.el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    };
    const on = { pointerdown: grab, pointermove: move, pointerup: drop, pointercancel: drop, lostpointercapture: drop };
    Object.entries(on).forEach(([k, f]) => stage.addEventListener(k, f));

    layout();
    let alive = true;
    const relayout = () => { if (alive) layout(); };
    const ro = new ResizeObserver(relayout);
    ro.observe(stage); tags.forEach((t) => ro.observe(t.el));
    document.fonts?.ready.then(relayout);
    const io = new IntersectionObserver((entries) => {
      const seen = entries[entries.length - 1].isIntersecting;
      run(seen);
      if (seen && !greeted && !calm) { greeted = true; shake.current(); }
      if (!seen) drop();
    });
    io.observe(stage);

    return () => {
      alive = false; run(false); io.disconnect(); ro.disconnect(); shake.current = () => {};
      Object.entries(on).forEach(([k, f]) => stage.removeEventListener(k, f));
    };
  }, { scope: root });

  return (
    <section id="experience" className="experience" ref={root}>
      <header className="experience-head">
        <h2 className="display h2">Experience</h2>
        <div className="experience-actions">
          <CvLink />
          <button type="button" className="pill" onClick={() => shake.current()}>Shake the thread</button>
        </div>
      </header>
      <div className="experience-stage">
        <ol className="experience-rail">
          {XP.map(([dates, company, role, duties, current], i) => (
            <li key={company}>
              <article className={`experience-tag experience-tag-${i}`}>
                <h3 className="display">{company}</h3>
                <p className="experience-role">{role}</p>
                <p>{dates}</p>
                {current && <p className="experience-current">Current</p>}
                {duties.length > 0 && <ul>{duties.map((d) => <li key={d}>{d}</li>)}</ul>}
              </article>
            </li>
          ))}
        </ol>
        <svg aria-hidden="true">
          <path className="experience-thread" />
          {XP.map((x) => <path key={x[1]} className="experience-string" />)}
          {XP.map((x) => <circle key={x[1]} className="experience-knot" r="4.5" />)}
        </svg>
      </div>
    </section>
  );
}
