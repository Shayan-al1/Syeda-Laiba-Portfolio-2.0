import { useRef, useState } from 'react';
import { gsap, useGSAP, reduced } from '../lib/motion';
import './Preloader.css';

/* One continuous line, centred on 0,0: in from the left, hindwing, forewing, antennae, mirrored back, out to the right. */
const moth = (edge) => `M ${-edge} 120 C ${-edge * 0.7} 330 -110 250 0 172 C -16 140 -22 80 -14 20
 C -60 58 -190 108 -202 190 C -208 252 -112 242 -80 172 C -60 122 -32 70 -14 10
 C -110 42 -260 62 -340 -20 C -392 -80 -360 -152 -290 -152 C -190 -152 -70 -92 -14 -42
 C -14 -66 -9 -78 -6 -84 C -18 -132 -58 -192 -112 -204 C -66 -184 -18 -142 0 -88
 C 18 -142 66 -184 112 -204 C 58 -192 18 -132 6 -84 C 9 -78 14 -66 14 -42
 C 70 -92 190 -152 290 -152 C 360 -152 392 -80 340 -20 C 260 62 110 42 14 10
 C 32 70 60 122 80 172 C 112 242 208 252 202 190 C 190 108 60 58 14 20
 C 22 80 16 140 0 172 C 110 250 ${edge * 0.7} 330 ${edge} 120`;

const N = 180;
const EDGE = 26;
const clamp01 = gsap.utils.clamp(0, 1);

export default function Preloader({ onDone }) {
  const [gone, setGone] = useState(() => reduced());
  const root = useRef(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  const fired = useRef(false);

  useGSAP(() => {
    const done = () => { if (!fired.current) { fired.current = true; cb.current?.(); } };
    if (!root.current) { done(); return undefined; }

    const q = (s) => root.current.querySelector(s);
    const svg = q('svg'), stitch = q('.preloader-stitch'), mask = q('.preloader-mask'), tail = q('.preloader-tail');
    const taut = q('.preloader-taut'), needle = q('.preloader-needle');
    const top = q('.preloader-top'), bottom = q('.preloader-bottom'), hemA = q('.preloader-hem-a'), hemB = q('.preloader-hem-b');
    const ease = gsap.parseEase('power3.inOut');

    const s = Math.min(innerWidth / 860, innerHeight / 600) || 1;
    const W = innerWidth / s, H = innerHeight / s;
    svg.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`);
    svg.style.setProperty('--w', 2.4 / s);
    const d = moth(W / 2 + 60);
    [stitch, mask, tail].forEach((p) => p.setAttribute('d', d));

    const len = mask.getTotalLength();
    const pts = Array.from({ length: N + 1 }, (_, i) => mask.getPointAtLength((i / N) * len));
    const seam = (x) => (-0.1 * H * x) / W;

    const placeNeedle = (p) => {
      const a = mask.getPointAtLength(Math.max(0, p * len - 3)), b = mask.getPointAtLength(Math.min(len, p * len + 3));
      needle.setAttribute('transform', `translate(${b.x} ${b.y}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`);
      const from = Math.max(0, p - 0.05) * len;
      tail.setAttribute('stroke-dasharray', `0 ${from} ${p * len - from} ${len}`);
    };
    const pull = (t) => {
      let path = '';
      for (let i = 0; i <= N; i++) {
        const u = i / N, k = ease(clamp01(t * 1.45 - (1 - u) * 0.45)), tx = (u - 0.5) * (W + 40);
        const x = pts[i].x + (tx - pts[i].x) * k, y = pts[i].y + (seam(tx) - pts[i].y) * k;
        path += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      taut.setAttribute('d', path);
    };
    /* the slit opens from the right, the way cloth gives when a seam is pulled */
    const split = (t) => {
      const up = [], dn = []; let a = '', b = '';
      for (let i = 0; i <= EDGE; i++) {
        const u = i / EDGE, x = (u - 0.5) * W;
        const off = ease(clamp01(t * 1.5 - (1 - u) * 0.5)) * H * 0.64;
        const y1 = seam(x) - off, y2 = seam(x) + off;
        up.push(`${(u * 100).toFixed(2)}% ${((y1 / H + 0.5) * 100).toFixed(2)}%`);
        dn.push(`${(u * 100).toFixed(2)}% ${((y2 / H + 0.5) * 100).toFixed(2)}%`);
        a += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y1.toFixed(1)}`;
        b += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y2.toFixed(1)}`;
      }
      // the outer corners sit far above/below so the polygon never folds over itself
      top.style.clipPath = `polygon(0% -40%, 100% -40%, ${up.reverse().join(',')})`;
      bottom.style.clipPath = `polygon(${dn.join(',')}, 100% 140%, 0% 140%)`;
      hemA.setAttribute('d', a); hemB.setAttribute('d', b);
    };

    const o = { draw: 0, pull: 0, split: 0 };
    placeNeedle(0);
    const tl = gsap.timeline({ onComplete: () => { done(); setGone(true); } });
    tl.fromTo(mask, { drawSVG: '0%' }, { drawSVG: '100%', duration: 1.08, ease: 'sine.inOut' }, 0)
      .to(o, { draw: 1, duration: 1.08, ease: 'sine.inOut', onUpdate: () => placeNeedle(o.draw) }, 0)
      .add(() => { [stitch, tail, needle].forEach((n) => { n.style.display = 'none'; }); pull(0); })
      .to(o, { pull: 1, duration: 0.34, ease: 'none', onUpdate: () => pull(o.pull) })
      .add(() => { taut.style.display = 'none'; split(0); done(); })
      .to(o, { split: 1, duration: 0.7, ease: 'none', onUpdate: () => split(o.split) });

    const safety = setTimeout(() => { tl.kill(); done(); setGone(true); }, 3500);
    return () => clearTimeout(safety);
  }, { scope: root });

  if (gone) return null;
  return (
    <div className="preloader" ref={root} aria-hidden="true">
      <div className="preloader-half preloader-top" />
      <div className="preloader-half preloader-bottom" />
      <svg preserveAspectRatio="none">
        <defs>
          <mask id="preloader-reveal" maskUnits="userSpaceOnUse" x="-5000" y="-5000" width="10000" height="10000">
            <path className="preloader-mask" fill="none" stroke="#fff" strokeWidth="9" />
          </mask>
        </defs>
        <g mask="url(#preloader-reveal)"><path className="preloader-thread preloader-stitch" strokeDasharray="15 6" /></g>
        <path className="preloader-thread preloader-tail" />
        <path className="preloader-thread preloader-taut" />
        <path className="preloader-thread preloader-hem-a" />
        <path className="preloader-thread preloader-hem-b" />
        <g className="preloader-needle"><path fillRule="evenodd" d="M-2 0C0 -4 8 -4.6 16 -4L74 0L16 4C8 4.6 0 4 -2 0ZM4 0C6 1.7 14 1.7 17 0C14 -1.7 6 -1.7 4 0Z" /></g>
      </svg>
    </div>
  );
}
