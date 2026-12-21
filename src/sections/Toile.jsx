import { useCallback, useId, useRef, useState } from 'react';
import { gsap, SplitText, useGSAP, goTo, MQ } from '../lib/motion';
import { img, cut } from '../lib/images';
import { useUI } from '../lib/ui';
import { ARCH, DESIGNS, ITEMS } from '../data';
import './Toile.css';

/* ---------- content, all from data.js ---------- */
const item = (id) => ITEMS.find((i) => i.id === id);
const note = (key) => ARCH.find((a) => a[0] === key)?.[3] ?? '';
const petal = item('petal');
const leaf = item('leaf');
const STAGES = DESIGNS[0][1].map(([name, key]) => ({ name, key, text: key === 'il1' ? item('il1').desc : note(key) }));
const petalStory = petal.desc.slice(Math.max(0, petal.desc.indexOf('The look grew')));

/* ---------- the sewing path, in a 450 x 800 space that matches the frame ---------- */
const W = 450, H = 800, OUT = 34, AMP = 21, ROWS = [188, 384, 580, 762];
const clamp01 = gsap.utils.clamp(0, 1);
const smooth = (t) => t * t * (3 - 2 * t);
const rowY = (k, x) => {
  const t = (x + OUT) / (W + OUT * 2);
  return ROWS[k] + AMP * (k % 2 ? -1 : 1) * Math.sin(t * Math.PI * 4) * (1 - (2 * t - 1) ** 8);
};
const toD = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
const measure = (pts) => {
  let len = 0;
  pts.forEach((p, i) => { if (i) len += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.s = len; });
  return pts;
};
const SEW = [], ROW_D = [], LOOP_D = [];
ROWS.forEach((y, k) => {
  const row = [], dir = k % 2 ? -1 : 1;
  for (let i = 0; i <= 96; i++) {
    const t = i / 96, x = dir > 0 ? -OUT + t * (W + OUT * 2) : W + OUT - t * (W + OUT * 2);
    row.push({ x, y: rowY(k, x), k, t });
  }
  ROW_D.push(toD(row));
  SEW.push(...row);
  if (k < ROWS.length - 1) {
    const gap = (ROWS[k + 1] - y) / 2, x0 = dir > 0 ? W + OUT : -OUT, loop = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI;
      loop.push({ x: x0 + dir * Math.sin(a) * 44, y: y + gap - Math.cos(a) * gap, k, t: 1 });
    }
    LOOP_D.push(toD(loop));
    SEW.push(...loop.slice(1, -1));
  }
});
measure(SEW);
/* the way back up the outside of the frame, pulling the basting out */
const BACK = measure(Array.from({ length: 61 }, (_, i) => {
  const t = i / 60, u = 1 - t, y0 = ROWS[3], y1 = ROWS[0], b = -OUT - 112;
  return {
    x: u ** 3 * -OUT + 3 * u * u * t * b + 3 * u * t * t * b + t ** 3 * -OUT,
    y: u ** 3 * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t ** 3 * y1,
  };
}));
const SEW_D = toD(SEW), BACK_D = toD(BACK);

function at(pts, p) {
  const s = clamp01(p) * pts[pts.length - 1].s;
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], f = (s - a.s) / (b.s - a.s || 1);
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s, k: a.k,
    t: b.k === a.k ? a.t + (b.t - a.t) * f : 1,
    angle: Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI),
  };
}

/* Lower edge of the cloth sewn so far: pinked, hanging a seam allowance below the stitches */
function clothEdge(n) {
  const dir = n.k % 2 ? -1 : 1, pts = [];
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60) * W;
    const from = n.k ? rowY(n.k - 1, x) + 18 : -20;
    const to = n.k === ROWS.length - 1 ? H + 20 : rowY(n.k, x) + 18;
    const f = n.t >= 1 ? 1 : smooth(clamp01(((n.x - x) * dir + n.t * 44) / 76));
    pts.push({ x, y: from + (to - from) * f + (i % 2 ? 4.2 : -4.2) });
  }
  return pts;
}
const NONE = 'polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)';

/* ---------- scroll score, in arbitrary beats ---------- */
const LEAD = 0.28, T = 1, GAP = 0.46, TAIL = 0.62;
const startOf = (i) => LEAD + i * (T + GAP);
const TOTAL = startOf(2) + T + TAIL;
const restAt = (i) => (i ? startOf(i - 1) + T + GAP * 0.35 : 0);

/* ---------- pattern pieces that hold the waiting stages (200 x 260) ---------- */
const PIECES = {
  sk1: { d: 'M14 42C42 62 66 48 76 14L130 30C120 80 134 112 178 124L164 236L14 246Z', im: [10, -8, 190, 338], notch: ['M124 74l11-4', 'M176 176l-12-1', 'M90 241l1-12'], grain: 'M52 104V206', pin: [60, 72] },
  il1: { d: 'M66 14L134 14Q152 122 190 226Q100 264 10 226Q48 122 66 14Z', im: [-25, -20, 258, 340], notch: ['M147 82l-11 3', 'M53 82l11 3', 'M100 245v-12'], grain: 'M100 70V196', pin: [82, 30] },
  dr2: { d: 'M100 250C46 232 4 172 12 92C18 42 58 14 100 14C142 14 182 42 188 92C196 172 154 232 100 250Z', im: [-2, -26, 204, 453], notch: ['M11 112h12', 'M189 112h-12', 'M100 14v12'], grain: 'M100 66V206', pin: [48, 62] },
  d3: { d: 'M8 116C44 104 48 18 100 14C152 18 156 104 192 116L166 246L34 246Z', im: [-5, -28, 204, 446], notch: ['M48 74l11 5', 'M152 74l-11 5', 'M100 246v-12'], grain: 'M100 62V210', pin: [136, 52] },
};

function Piece({ s, i, stage, onGo }) {
  const id = useId();
  const p = PIECES[s.key];
  return (
    <button
      type="button" className={`toile__piece toile__piece--${s.key}${stage === i ? ' is-used' : ''}`} onClick={() => onGo(i)}
      aria-label={`Go to the ${s.name.toLowerCase()} stage`} aria-current={stage === i ? 'step' : undefined}
    >
      <svg viewBox="0 0 200 260" aria-hidden="true">
        <defs><clipPath id={id}><path d={p.d} /></clipPath></defs>
        <path className="toile__piece-paper" d={p.d} />
        <path className="toile__piece-grain" d={`${p.grain}m-5 -8l5 8l5 -8`} />
        <g className="toile__piece-pic">
          <g clipPath={`url(#${id})`}><image href={img(s.key)} x={p.im[0]} y={p.im[1]} width={p.im[2]} height={p.im[3]} preserveAspectRatio="xMidYMid slice" /></g>
        </g>
        <path className="toile__piece-seam" d={p.d} transform="translate(100 130) scale(.9 .92) translate(-100 -130)" />
        <path className="toile__piece-cut" d={p.d} />
        {p.notch.map((n) => <path key={n} className="toile__piece-notch" d={n} />)}
        <g className="toile__pin" transform={`translate(${p.pin}) rotate(28)`}><path d="M0 0V38" /><circle r="6.5" /></g>
      </svg>
    </button>
  );
}

const Letters = ({ text }) => [...text].map((c, i) => <span key={i} style={{ '--i': i }}>{c}</span>);

/* ---------- beat two: prototype against finished dress, with a thread between them ---------- */
const seam = (v) => {
  const amp = 13 * Math.min(1, v / 7, (100 - v) / 7), pts = [];
  for (let i = 0; i <= 50; i++) pts.push({ x: v * 6 + amp * Math.sin((i / 50) * Math.PI * 7), y: i * 20 });
  return pts;
};
const STEP = { ArrowLeft: -4, ArrowDown: -4, ArrowRight: 4, ArrowUp: 4, PageDown: -20, PageUp: 20 };

function Compare() {
  const box = useRef(null);
  const drag = useRef(false);
  const tween = useRef(null);
  const [v, setV] = useState(52);
  const pts = seam(v);
  const line = toD(pts);
  const clip = `polygon(${pts.map((p) => `${(p.x / 6).toFixed(2)}% ${(p.y / 10).toFixed(1)}%`).join(',')},100% 100%,100% 0%)`;

  /* any touch, drag or key takes over from the opening sweep */
  const set = (n) => {
    tween.current?.scrollTrigger?.kill();
    tween.current?.kill();
    setV(Math.max(0, Math.min(100, n)));
  };
  const fromPointer = (e) => {
    const r = box.current.getBoundingClientRect();
    set(((e.clientX - r.left) / r.width) * 100);
  };
  const stop = () => { drag.current = false; };
  const onKey = (e) => {
    if (STEP[e.key]) set(v + STEP[e.key]);
    else if (e.key === 'Home') set(0);
    else if (e.key === 'End') set(100);
    else return;
    e.preventDefault();
  };

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      const o = { v: 92 };
      tween.current = gsap.to(o, { v: 52, duration: 1.8, onUpdate: () => setV(o.v), scrollTrigger: { trigger: box.current, start: 'top 60%', once: true } });
    });
    return () => mm.revert();
  }, { scope: box });

  const [proto, , dress] = DESIGNS[2][1];
  return (
    <figure className="toile__compare">
      <div
        ref={box} className="toile__cmp"
        onPointerDown={(e) => {
          if (e.button) return;
          drag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.pointerType === 'mouse') fromPointer(e);
        }}
        onPointerMove={(e) => { if (drag.current) fromPointer(e); }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
      >
        <div className="toile__cmp-pics">
          <img className="toile__cmp-a" src={img('dr1')} width="480" height="1066" alt={item('dr1').desc} loading="lazy" draggable="false" />
          <div className="toile__cmp-b" style={{ clipPath: clip }}>
            <img src={cut('leaf')} width="528" height="1150" alt={note('leaf')} loading="lazy" draggable="false" />
          </div>
        </div>
        <svg className="toile__cmp-seam" viewBox="0 0 600 1000" aria-hidden="true">
          <path className="toile__under" d={line} transform="translate(2 2)" />
          <path className="toile__stitch" d={line} />
        </svg>
        <div
          className="toile__knob" style={{ left: `${v}%` }} role="slider" tabIndex={0} onKeyDown={onKey}
          aria-label="Compare the prototype with the finished dress" aria-orientation="horizontal"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}
          aria-valuetext={`${Math.round(v)}% prototype, ${Math.round(100 - v)}% finished dress`}
        >
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="30" className="toile__knob-rim" />
            <circle cx="32" cy="32" r="22" className="toile__knob-dish" />
            {[[25, 25], [39, 25], [25, 39], [39, 39]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" className="toile__knob-hole" />)}
            <path d="M25 25L39 39M39 25L25 39" className="toile__knob-thread" />
          </svg>
        </div>
      </div>
      <figcaption className="toile__cmp-cap"><span>{proto[0]}</span><span>{dress[0]}</span></figcaption>
    </figure>
  );
}

export default function Toile() {
  const root = useRef(null);
  const stageRef = useRef(0);
  const [stage, setStage] = useState(0);
  const { openPiece } = useUI();
  const uid = useId();

  useGSAP(() => {
    const q = gsap.utils.selector(root);
    const one = (s) => q(s)[0];
    const mm = gsap.matchMedia();

    mm.add(MQ.motion, () => {
      const layers = q('.toile__layer'), lips = q('.toile__lip');
      const needle = one('.toile__needle'), flood = one('.toile__flood');
      const sewn = one('.toile__sewn'), back = one('.toile__back'), frame = one('.toile__frame');
      let scale = 1;
      let now = 0;

      const apply = (time) => {
        now = time;
        let next = 0, lip = '', pos = at(SEW, 0), sewing = true;
        for (let i = 0; i < 3; i++) {
          const local = time - startOf(i), p = clamp01(local / T), n = at(SEW, p);
          const layer = layers[i + 1];
          if (p > 0.5) next = i + 1;
          if (p <= 0) layer.style.clipPath = NONE;
          else if (p >= 1) layer.style.clipPath = 'none';
          else {
            const edge = clothEdge(n);
            layer.style.clipPath = `polygon(0% -2%,100% -2%,${edge.map((e) => `${((e.x / W) * 100).toFixed(2)}% ${((e.y / H) * 100).toFixed(2)}%`).reverse().join(',')})`;
            lip = toD(edge);
          }
          if (local >= 0) {
            sewing = local <= T;
            pos = sewing ? n : at(BACK, i < 2 ? (local - T) / GAP : ((local - T) / TAIL) * 0.5);
          }
          if (i === 2) flood.style.clipPath = `circle(${(smooth(p) * 74).toFixed(2)}% at 50% 50%)`;
        }
        lips.forEach((l) => l.setAttribute('d', lip || 'M0 -50'));
        const sway = sewing ? Math.sin(pos.s / 17) * 4 : 0;
        needle.setAttribute('transform', `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)}) rotate(${(pos.angle + sway).toFixed(2)}) scale(${scale})`);
        if (next !== stageRef.current) { stageRef.current = next; setStage(next); }
      };

      /* everything is drawn in frame units, so a resize only has to keep the needle legible */
      const ro = new ResizeObserver(() => { scale = frame.offsetWidth < 320 ? 1.45 : 1; apply(now); });
      ro.observe(frame);

      gsap.set([sewn, back], { drawSVG: '0% 0%' });
      const tl = gsap.timeline({
        defaults: { ease: 'none', immediateRender: false },
        scrollTrigger: { trigger: one('.toile__track'), start: 'top top', end: 'bottom bottom', scrub: 0.45 },
        onUpdate: () => apply(tl.time()),
      });
      for (let i = 0; i < 3; i++) {
        const t0 = startOf(i), rest = i < 2 ? GAP : TAIL;
        tl.fromTo(sewn, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: T }, t0)
          .fromTo(sewn, { drawSVG: '0% 100%' }, { drawSVG: '100% 100%', duration: rest }, t0 + T)
          .fromTo(back, { drawSVG: '0% 0%' }, { drawSVG: i < 2 ? '0% 100%' : '0% 50%', duration: rest }, t0 + T);
        if (i < 2) tl.fromTo(back, { drawSVG: '0% 100%' }, { drawSVG: '100% 100%', duration: 0.2 }, startOf(i + 1));
      }
      apply(0);

      const enter = { trigger: one('.toile__stage'), start: 'top 62%', once: true };
      gsap.from(q('.toile__word > span'), { yPercent: 115, duration: 1.3, stagger: 0.09, scrollTrigger: enter });
      gsap.from(q('.toile__piece'), { yPercent: -28, rotation: (i) => (i % 2 ? 16 : -16), autoAlpha: 0, duration: 1.2, stagger: 0.1, clearProps: 'all', scrollTrigger: { ...enter } });

      const title = one('.toile__leaf-title');
      const split = SplitText.create(title, { type: 'words,chars', mask: 'words' });
      gsap.from(split.chars, { yPercent: 125, duration: 1.2, stagger: 0.03, scrollTrigger: { trigger: title, start: 'top 85%', once: true } });
      q('.toile__capsule').forEach((c, i) => gsap.fromTo(c, { y: i * 60 }, {
        y: -70 - i * 50, ease: 'none',
        scrollTrigger: { trigger: one('.toile__samples'), start: 'top bottom', end: 'bottom top', scrub: true },
      }));

      return () => {
        ro.disconnect();
        split.revert();
        layers.forEach((l) => { l.style.clipPath = ''; });
        flood.style.clipPath = '';
      };
    });
    return () => mm.revert();
  }, { scope: root });

  const goStage = useCallback((i) => {
    const r = root.current.querySelector('.toile__track').getBoundingClientRect();
    goTo(Math.round(r.top + window.scrollY + (restAt(i) / TOTAL) * (r.height - window.innerHeight)));
  }, []);

  return (
    <section id="process" className="toile" ref={root} aria-labelledby={`${uid}-h`}>
      <div className="toile__track">
        <div className="toile__stage">
          <svg className="toile__draft" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path d="M-20 612C190 640 330 560 402 330C424 250 470 190 560 150M-20 640C200 668 356 580 428 340C448 268 494 214 572 176M960-20C930 210 1010 420 1230 470C1330 492 1400 470 1470 430M120 920C150 760 260 690 430 700M1010 920C1040 700 1180 610 1470 640M1036 920C1066 726 1194 638 1470 668" />
            <path className="toile__draft-dash" d="M-20 626C195 654 343 570 415 335C436 259 482 202 566 163M934-20C904 226 996 446 1222 496C1326 518 1402 496 1470 456M720-20V920" />
          </svg>
          <div className="toile__flood" aria-hidden="true" />

          <div className="toile__head">
            <h2 id={`${uid}-h`} className="display toile__title">
              <span className="sr">Pencil, calico, colour</span>
              {['Pencil,', 'calico,', 'colour'].map((w) => <span key={w} className="toile__word" aria-hidden="true"><span>{w}</span></span>)}
            </h2>
            <p className="toile__story">{petalStory}</p>
          </div>

          <div className="toile__rack toile__rack--a">{STAGES.slice(0, 2).map((s, i) => <Piece key={s.key} s={s} i={i} stage={stage} onGo={goStage} />)}</div>

          <div className="toile__frame">
            <div className="toile__layers">
              {STAGES.map((s) => (
                <div key={s.key} className={`toile__layer toile__crop--${s.key}`}><img src={img(s.key)} alt={`${petal.name}, ${s.name.toLowerCase()}`} draggable="false" /></div>
              ))}
            </div>
            <svg className="toile__sew" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
              <defs>
                <mask id={`${uid}-m`} maskUnits="userSpaceOnUse" x="-160" y="-60" width="770" height="920"><path className="toile__sewn" d={SEW_D} fill="none" stroke="#fff" strokeWidth="18" /></mask>
                <clipPath id={`${uid}-c`}><rect width={W} height={H} /></clipPath>
                <linearGradient id={`${uid}-n`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".42" stopColor="#c9ccd6" /><stop offset=".6" stopColor="#747888" /><stop offset="1" stopColor="#d9dbe2" /></linearGradient>
              </defs>
              <g clipPath={`url(#${uid}-c)`}>
                <path className="toile__lip toile__lip--shade" d="M0 -50" transform="translate(0 6)" />
                <path className="toile__lip toile__lip--cloth" d="M0 -50" />
              </g>
              <g mask={`url(#${uid}-m)`}>
                {ROW_D.map((d) => (
                  <g key={d}>
                    <path className="toile__under" d={d} transform="translate(1.5 2.5)" />
                    <path className="toile__stitch" d={d} />
                    <path className="toile__glint" d={d} transform="translate(0 -1)" />
                  </g>
                ))}
                {LOOP_D.map((d) => <path key={d} className="toile__loose" d={d} />)}
              </g>
              <path className="toile__back toile__loose" d={BACK_D} />
              <g className="toile__needle">
                <path d="M-7 5C-7 0 4 .4 15 1.6L88 4.4L100 5L88 5.6L15 8.4C4 9.6-7 10-7 5Z" fill="#2b0f2e" opacity=".28" />
                <path d="M-7 0C-7-5 4-4.6 15-3.6L88-.7L100 0L88 .7L15 3.6C4 4.6-7 5-7 0Z" fill={`url(#${uid}-n)`} stroke="#2b0f2e" strokeOpacity=".45" strokeWidth=".7" />
                <rect x="-2" y="-1.5" width="14" height="3" rx="1.5" fill="#2b0f2e" />
                <path className="toile__loose" d="M-1 0C2 0 4-1 6 3C7 6 2 9-4 6" />
              </g>
            </svg>
          </div>

          <div className="toile__rack toile__rack--b">{STAGES.slice(2).map((s, i) => <Piece key={s.key} s={s} i={i + 2} stage={stage} onGo={goStage} />)}</div>

          <div className="toile__info">
            <div className="toile__names display" aria-hidden="true">
              {STAGES.map((s, i) => <p key={s.key} className={i === stage ? 'is-on' : i < stage ? 'is-past' : ''}><Letters text={s.name} /></p>)}
            </div>
            <div className="toile__notes" aria-hidden="true">
              {STAGES.map((s, i) => <p key={s.key} className={i === stage ? 'is-on' : ''}>{s.text}</p>)}
            </div>
            <ol className="sr toile__list">{STAGES.map((s) => <li key={s.key}>{s.name}: {s.text}</li>)}</ol>
            <button type="button" className="pill toile__open" onClick={() => openPiece('petal')}>Open {petal.name}</button>
          </div>

          <ul className="toile__still">
            {STAGES.map((s) => (
              <li key={s.key}>
                <div className={`toile__crop--${s.key}`}><img src={img(s.key)} alt={`${petal.name}, ${s.name.toLowerCase()}`} loading="lazy" /></div>
                <h3 className="display h3">{s.name}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="toile__leaf">
        <div className="toile__leaf-text">
          <h3 className="display toile__leaf-title">{leaf.name}</h3>
          <p className="lede">{leaf.desc}</p>
          <button type="button" className="pill" onClick={() => openPiece('leaf')}>Open {leaf.name}</button>
        </div>
        <Compare />
        <figure className="toile__samples">
          <div className="toile__capsule toile__capsule--big"><img src={img('tx6')} width="480" height="853" alt={note('tx6')} loading="lazy" /></div>
          <div className="toile__capsule toile__capsule--small" aria-hidden="true"><img src={img('tx6')} width="480" height="853" alt="" loading="lazy" /></div>
          <figcaption>{note('tx6')}</figcaption>
        </figure>
      </div>
    </section>
  );
}
