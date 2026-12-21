import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { gsap, ScrollTrigger, Draggable, Flip, useGSAP, goTo, reduced } from '../lib/motion';
import { img, cut } from '../lib/images';
import { useUI } from '../lib/ui';
import { ITEMS, FCATS } from '../data';
import { DIMS, faceOf, flowItems, masonry, scatter, sorted } from './Table.layout';
import './Table.css';

const COUNTS = [['all', 'All', ITEMS.length], ...FCATS.map(([id, name]) => [id, name, ITEMS.filter((i) => i.cat === id).length]).filter((c) => c[2])];
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const FIRST = 14; // pieces shown before "Show all" in the column layout
const LABEL = 76; // caption height under a picture in the column layout

/* The big draggable table needs a mouse; touch screens and reduced motion get columns in the page flow. */
const PAN = '(min-width: 768px) and (pointer: fine) and (prefers-reduced-motion: no-preference)';
const usePan = () => useSyncExternalStore(
  (cb) => { const m = window.matchMedia(PAN); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
  () => window.matchMedia(PAN).matches,
);

export default function Table() {
  const pan = usePan();
  const [cat, setCat] = useState('all');
  const beforeChange = useRef(null);
  const choose = (id) => { if (id !== cat) { beforeChange.current?.(); setCat(id); } };
  const current = COUNTS.find((c) => c[0] === cat);

  // the two layouts have very different heights
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    const t = setTimeout(() => ScrollTrigger.refresh(), 250);
    return () => clearTimeout(t);
  }, [pan]);

  const filter = (
    <div className="tb-filter" role="group" aria-label="Show pieces by type">
      {COUNTS.map(([id, name, n]) => (
        <button key={id} type="button" className="tb-cat" aria-pressed={cat === id} onClick={() => choose(id)}>
          <span className="tb-cat-name">{name}</span> <span className="tb-cat-n">{n}</span>
        </button>
      ))}
    </div>
  );

  return (
    <section id="archive" className="tb" data-mode={pan ? 'pan' : 'flow'}>
      <header className="tb-head">
        <h2 className="display h2">Everything on the cutting table</h2>
        <p className="lede">
          Finished looks, calico drapes, sketches, prints and samples, {ITEMS.length} pieces in all.{' '}
          {pan ? 'Drag the mat to look around, and click a piece to unfold its page.' : 'Choose a piece to unfold its page.'}
        </p>
      </header>
      {pan
        ? <div className="tb-stage">{filter}<Mat cat={cat} /></div>
        : <>{filter}<Flow cat={cat} beforeChange={beforeChange} /></>}
      <p className="sr" role="status">{cat === 'all' ? '' : `${current[1]}, showing ${current[2]}`}</p>
    </section>
  );
}

function Face({ item, eager }) {
  const f = faceOf(item), load = eager ? 'eager' : 'lazy';
  if (f.cut) {
    return (
      <>
        <img className="tb-doll-shadow" src={cut(f.cut)} alt="" width={f.w} height={f.h} loading={load} decoding="async" draggable={false} />
        <img className="tb-face" src={cut(f.cut)} alt="" width={f.w} height={f.h} loading={load} decoding="async" draggable={false} />
      </>
    );
  }
  return (
    <>
      <span className="tb-shadow" />
      <span className="tb-face tb-print" style={{ background: f.tint }}>
        <img src={img(item.pics[0][0])} alt="" width={f.w} height={f.h} loading={load} decoding="async" draggable={false} />
      </span>
    </>
  );
}

const Marks = ({ n, cell }) => Array.from({ length: Math.round(n) }, (_, i) => <span key={i} style={{ '--at': `${i * cell}px` }}>{i * 5}</span>);

/* ---------------------------------------------------------------- the table */
function Mat({ cat }) {
  const { openPiece } = useUI();
  const view = useRef(null), plane = useRef(null), rx = useRef(null), ry = useRef(null), mapRect = useRef(null);
  const [size, setSize] = useState(null);
  const [near, setNear] = useState(false);
  const S = useRef({ dragged: false, goal: null, drag: null, paint: null, run: 0, lx: 0, ly: 0, vx: 0, vy: 0 }).current;

  useLayoutEffect(() => {
    const el = view.current;
    let t;
    const read = () => setSize((s) => (s && s.vw === el.clientWidth && s.vh === el.clientHeight ? s : { vw: el.clientWidth, vh: el.clientHeight }));
    read();
    const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(read, 160); });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);

  const geo = useMemo(() => {
    if (!size || size.vw < 50 || size.vh < 50) return null;
    const { vw, vh } = size;
    const cell = rem() * 3.75; // one printed square of the mat
    const snap = (n) => Math.ceil(n / cell) * cell;
    const W = snap(vw * 2.2), H = snap(Math.max(vh * 1.3, Math.min(vh * 2.4, W * .75)));
    return { vw, vh, W, H, cell, home: scatter(W, H, vh) };
  }, [size]);
  const spots = useMemo(() => geo && (cat === 'all' ? geo.home : sorted(geo.home, cat, geo.W, geo.H, geo.vw, geo.vh)), [geo, cat]);

  const pos = () => ({ x: Number(gsap.getProperty(plane.current, 'x')) || 0, y: Number(gsap.getProperty(plane.current, 'y')) || 0 });
  const clampPos = (x, y) => ({ x: Math.min(0, Math.max(geo.vw - geo.W, x)), y: Math.min(0, Math.max(geo.vh - geo.H, y)) });
  /** slide the table so its top-left corner sits at (x, y) in the window */
  const moveTo = (x, y, duration = .9) => {
    const p = clampPos(x, y);
    gsap.killTweensOf(plane.current);
    if (!duration) { S.goal = null; gsap.set(plane.current, p); S.drag?.update(); return; }
    S.goal = p;
    gsap.to(plane.current, { ...p, duration, onComplete: () => { S.goal = null; S.drag?.update(); } });
  };
  const centreOn = (cx, cy, d) => moveTo(geo.vw / 2 - cx, geo.vh / 2 - cy, d);

  // Put every piece in its spot: at once on load and resize, with Flip when the filter changes.
  const last = useRef(null);
  useGSAP(() => {
    if (!spots) return;
    const els = [...plane.current.querySelectorAll('.tb-piece')];
    const prev = last.current, animate = prev === geo;
    const run = ++S.run; // the end of an interrupted sort must not hide pieces of the new one
    const state = animate ? Flip.getState(els) : null;
    Flip.killFlipsOf(els);
    els.forEach((el) => {
      const p = spots[el.dataset.id];
      el.classList.remove('is-off');
      Object.assign(el.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px`, zIndex: p.off ? 1 : 2 });
      gsap.set(el, { x: 0, y: 0, scaleX: 1, scaleY: 1, skewX: 0, rotation: p.r });
    });
    const stow = () => { if (run === S.run) els.forEach((el) => el.classList.toggle('is-off', !!spots[el.dataset.id].off)); };
    if (animate) {
      Flip.from(state, { scale: true, duration: 1.15, ease: 'silk', stagger: { amount: .22, from: 'random' }, onComplete: stow });
      centreOn(geo.W / 2, geo.H / 2, 1.15);
    } else {
      stow();
      if (prev) { // keep looking at the same part of the table after a resize
        const c = pos();
        centreOn((prev.vw / 2 - c.x) / prev.W * geo.W, (prev.vh / 2 - c.y) / prev.H * geo.H, 0);
      } else centreOn(geo.W / 2, geo.H / 2, 0);
    }
    last.current = geo;
  }, { dependencies: [geo, spots], scope: view });

  // Dealt out from a pile in the middle, once, as the table comes into view.
  useGSAP(() => {
    if (!geo) return;
    const spot = (el) => geo.home[el.closest('.tb-piece').dataset.id];
    gsap.from('.tb-drop', {
      x: (i, el) => { const p = spot(el); return (geo.W / 2 - p.x - p.w / 2) * .82; },
      y: (i, el) => { const p = spot(el); return (geo.H / 2 - p.y - p.h / 2) * .82; },
      rotation: (i) => ((i * 47) % 50) - 25,
      duration: 1.5, stagger: { amount: .45, from: 'random' }, clearProps: 'transform',
      scrollTrigger: { trigger: view.current, start: 'top 62%', once: true },
    });
  }, { dependencies: [!!geo], scope: view });

  // Dragging
  useEffect(() => {
    if (!geo) return undefined;
    const v = view.current;
    const [drag] = Draggable.create(plane.current, {
      type: 'x,y', trigger: v, inertia: true, dragClickables: true, zIndexBoost: false, minimumMovement: 5,
      bounds: { minX: geo.vw - geo.W, maxX: 0, minY: geo.vh - geo.H, maxY: 0 },
      edgeResistance: .88, throwResistance: 2200, maxDuration: 1.8, overshootTolerance: .3,
      cursor: 'grab', activeCursor: 'grabbing',
      onPressInit() { S.goal = null; S.dragged = false; },
      onDragStart() { S.dragged = true; v.classList.add('is-dragging'); },
      onRelease() { v.classList.remove('is-dragging'); },
    });
    S.drag = drag;
    return () => { S.drag = null; v.classList.remove('is-dragging'); drag.kill(); };
  }, [geo, S]);

  // Rulers, overview and the lag of the pieces follow the table; runs only while it is on screen.
  useEffect(() => {
    if (!geo) return undefined;
    const box = view.current;
    const lifts = [...plane.current.querySelectorAll('.tb-lift')].map((el, i) => [el, .25 + ((i * 37) % 10) * .055]);
    let still = true, live = false;
    S.paint = ({ x, y }) => {
      if (!rx.current || !ry.current || !mapRect.current) return;
      rx.current.style.transform = `translate3d(${x}px,0,0)`;
      ry.current.style.transform = `translate3d(0,${y}px,0)`;
      mapRect.current.style.transform = `translate(${-x / geo.vw * 100}%, ${-y / geo.vh * 100}%)`;
    };
    const cap = gsap.utils.clamp(-60, 60);
    const tick = (_, delta) => {
      const p = pos(), { x, y } = p, dt = Math.min(64, Math.max(8, delta));
      const moved = x !== S.lx || y !== S.ly;
      if (!moved && still) return;
      const k = 1 - Math.exp(-dt / 90);
      S.vx += (cap((x - S.lx) / dt * 16.7) - S.vx) * k;
      S.vy += (cap((y - S.ly) / dt * 16.7) - S.vy) * k;
      S.lx = x; S.ly = y;
      still = !moved && Math.abs(S.vx) + Math.abs(S.vy) < .05;
      if (still) { S.vx = 0; S.vy = 0; }
      const s = 1 - Math.min(.05, Math.hypot(S.vx, S.vy) * .0012);
      lifts.forEach(([el, d]) => { el.style.transform = still ? '' : `translate3d(${(-S.vx * d).toFixed(2)}px,${(-S.vy * d).toFixed(2)}px,0) scale(${s.toFixed(4)})`; });
      S.paint(p);
    };
    const settle = () => { const p = pos(); S.lx = p.x; S.ly = p.y; S.vx = 0; S.vy = 0; still = true; S.paint(p); };
    settle();
    const set = (on) => {
      if (on === live) return;
      live = on;
      box.classList.toggle('is-live', on);
      if (on) { settle(); gsap.ticker.add(tick); } else gsap.ticker.remove(tick);
    };
    const io = new IntersectionObserver((es) => set(es[es.length - 1].isIntersecting));
    io.observe(box);
    return () => { io.disconnect(); set(false); lifts.forEach(([el]) => { el.style.transform = ''; }); };
  }, [geo, S]);

  // Pictures just outside the window would otherwise only start loading once dragged into it.
  useEffect(() => {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '900px 0px' });
    io.observe(view.current);
    const el = plane.current;
    return () => { io.disconnect(); gsap.killTweensOf(el); };
  }, []);

  // Focusing a piece outside the window makes the browser scroll the clipped box: hand that offset to the table instead.
  const absorb = () => {
    const v = view.current, l = v.scrollLeft, t = v.scrollTop;
    if (!geo || (!l && !t)) return;
    const goal = S.goal, p = pos();
    v.scrollLeft = 0; v.scrollTop = 0;
    gsap.killTweensOf(plane.current);
    gsap.set(plane.current, { x: p.x - l, y: p.y - t });
    if (goal) moveTo(goal.x, goal.y);
    else S.drag?.update();
  };

  const onKey = (e) => {
    const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d || !geo || e.altKey || e.ctrlKey || e.metaKey) return;
    const from = S.goal || pos(), step = Math.min(geo.vw, geo.vh) * .35;
    const to = clampPos(from.x + d[0] * step, from.y + d[1] * step);
    if (Math.abs(to.x - from.x) + Math.abs(to.y - from.y) < 1) return; // at the edge the key scrolls the page as usual
    e.preventDefault();
    moveTo(to.x, to.y, .6);
  };

  // label and fanned prints open towards the roomier side
  const side = (el) => {
    const v = view.current.getBoundingClientRect(), r = el.getBoundingClientRect();
    el.dataset.side = r.right + 240 > v.right ? 'l' : 'r';
    el.dataset.fan = r.left - v.left > v.right - r.right ? 'l' : 'r';
    el.dataset.end = r.bottom + 90 > v.bottom ? 't' : 'b';
  };

  const focusPiece = (e, id) => {
    side(e.currentTarget);
    if (!spots || !e.currentTarget.matches(':focus-visible')) return;
    const p = spots[id], r = view.current.getBoundingClientRect();
    centreOn(p.x + p.w / 2, p.y + p.h / 2);
    if (r.top > window.innerHeight * .35 || r.bottom < window.innerHeight * .65) goTo(r.top + window.scrollY);
  };

  const click = (e, id) => {
    if (S.dragged && e.detail !== 0) return; // the end of a drag, not a click
    e.currentTarget.focus({ preventScroll: true }); // focus comes back here when the page is folded away
    openPiece(id);
  };

  const mapGo = (e, d) => {
    const r = e.currentTarget.getBoundingClientRect();
    centreOn((e.clientX - r.left) / r.width * geo.W, (e.clientY - r.top) / r.height * geo.H, d);
  };

  return (
    <div className="tb-mat">
      <div className="tb-corner" aria-hidden="true">cm</div>
      <div className="tb-ruler tb-ruler-x" aria-hidden="true"><div ref={rx} style={{ width: geo?.W }}>{geo && <Marks n={geo.W / geo.cell} cell={geo.cell} />}</div></div>
      <div className="tb-ruler tb-ruler-y" aria-hidden="true"><div ref={ry} style={{ height: geo?.H }}>{geo && <Marks n={geo.H / geo.cell} cell={geo.cell} />}</div></div>
      <div ref={view} className="tb-view" role="group" tabIndex={0} aria-label="Cutting table with every piece. Use the arrow keys to move around." onKeyDown={onKey} onScroll={absorb}>
        <div ref={plane} className="tb-plane" style={{ width: geo?.W, height: geo?.H }}>
          {geo && (
            <svg className="tb-lines" viewBox={`0 0 ${geo.W} ${geo.H}`} width={geo.W} height={geo.H} aria-hidden="true">
              <rect x="1" y="1" width={geo.W - 2} height={geo.H - 2} />
              <path d={`M0 ${geo.H}L${geo.H} 0M${geo.W} ${geo.H}L${geo.W - geo.H} 0M${geo.W / 2} ${geo.H}L${geo.W / 2 + geo.H / 1.732} 0`} />
              {[5, 8, 11].map((n) => <circle key={n} cx={geo.W / 2} cy={geo.H / 2} r={n * geo.cell} />)}
            </svg>
          )}
          <div className="tb-chalks" data-on={cat !== 'all' || undefined} aria-hidden="true">
            {geo && ITEMS.map((i) => { const p = geo.home[i.id]; return <i key={i.id} style={{ left: p.x, top: p.y, width: p.w, height: p.h, transform: `rotate(${p.r}deg)` }} />; })}
          </div>
          {ITEMS.map((item) => {
            const off = cat !== 'all' && item.cat !== cat, more = item.pics.slice(1), doll = !!faceOf(item).cut;
            return (
              <button
                key={item.id} type="button" className="tb-piece" data-id={item.id} data-doll={doll || undefined} data-many={more.length ? '' : undefined}
                tabIndex={off ? -1 : 0} aria-hidden={off || undefined}
                onPointerEnter={(e) => side(e.currentTarget)} onFocus={(e) => focusPiece(e, item.id)} onClick={(e) => click(e, item.id)}
              >
                <span className="tb-lift"><span className="tb-drop">
                  {more.length > 0 && (
                    <span className="tb-fan" style={{ '--step': `${Math.min(46, 130 / more.length)}%`, '--turn': `${Math.min(7, 22 / more.length)}deg` }}>
                      {more.map(([k], i) => {
                        const [w, h, tint] = DIMS[k] || [800, 1000, '#cfc9c0'];
                        return (
                          <span key={k} className="tb-under" style={{ '--i': i + 1, zIndex: -i - 1, aspectRatio: `${w} / ${h}`, background: tint }}>
                            <img src={img(k)} alt="" width={w} height={h} loading={near ? 'eager' : 'lazy'} decoding="async" draggable={false} />
                          </span>
                        );
                      })}
                    </span>
                  )}
                  <span className="tb-hover"><Face item={item} eager={near} /></span>
                  <span className="tb-tag"><b>{item.name}</b>{more.length > 0 && <span className="small">{more.length + 1} pictures</span>}</span>
                </span></span>
              </button>
            );
          })}
        </div>
      </div>
      {geo && (
        <div
          className="tb-map" aria-hidden="true" style={{ aspectRatio: `${geo.W} / ${geo.H}` }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); mapGo(e, .5); }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) mapGo(e, .25); }}
        >
          {ITEMS.map((i) => {
            const p = spots[i.id], tint = faceOf(i).tint || (DIMS[i.pics[0][0]] || [])[2];
            return <i key={i.id} style={{ left: `${p.x / geo.W * 100}%`, top: `${p.y / geo.H * 100}%`, width: `${p.w / geo.W * 100}%`, height: `${p.h / geo.H * 100}%`, background: tint, opacity: p.off ? 0 : 1 }} />;
          })}
          <div ref={mapRect} className="tb-map-view" style={{ width: `${geo.vw / geo.W * 100}%`, height: `${geo.vh / geo.H * 100}%` }} />
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- columns in the page flow */
function Flow({ cat, beforeChange }) {
  const { openPiece } = useUI();
  const wrap = useRef(null), before = useRef(null), seen = useRef(null);
  const [w, setW] = useState(0);
  const [all, setAll] = useState(false);

  useLayoutEffect(() => {
    const read = () => setW(Math.round(wrap.current?.clientWidth || 0));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const capture = useCallback(() => {
    before.current = reduced() ? null : Flip.getState(wrap.current.querySelectorAll('.tb-tile'));
  }, []);
  useEffect(() => { beforeChange.current = capture; return () => { beforeChange.current = null; }; }, [beforeChange, capture]);

  const list = useMemo(() => (cat === 'all' ? (all ? flowItems : flowItems.slice(0, FIRST)) : flowItems.filter((i) => i.cat === cat)), [cat, all]);
  const layout = useMemo(() => masonry(list, w || 340, w < 720 ? 2 : w < 1080 ? 3 : 4, w < 720 ? 12 : 24, LABEL * rem() / 16), [list, w]);

  useGSAP(() => {
    const state = before.current, old = seen.current, tiles = [...wrap.current.querySelectorAll('.tb-tile')];
    before.current = null;
    seen.current = null;
    if (state) {
      Flip.from(state, {
        targets: tiles, scale: true, duration: .75, ease: 'silk',
        onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: .88 }, { opacity: 1, scale: 1, duration: .55, stagger: .02, clearProps: 'opacity,transform' }),
      });
    }
    if (old) tiles.find((t) => !old.has(t.dataset.id))?.focus({ preventScroll: true }); // the button that had focus is gone
  }, { dependencies: [layout], scope: wrap });

  useGSAP(() => {
    if (reduced()) return;
    gsap.from('.tb-drop', {
      y: (i) => 50 + (i % 3) * 30, rotation: (i) => (i % 2 ? 5 : -5), duration: 1.1, stagger: .05, clearProps: 'transform',
      scrollTrigger: { trigger: wrap.current, start: 'top 88%', once: true },
    });
  }, { scope: wrap });

  // when the height changes the sections below have moved
  const h0 = useRef(null);
  useEffect(() => {
    if (!w || h0.current === layout.height) return undefined;
    const initial = h0.current === null;
    h0.current = layout.height;
    if (initial) return undefined;
    const t = setTimeout(() => ScrollTrigger.refresh(), 200);
    return () => clearTimeout(t);
  }, [layout.height, w]);

  return (
    <div className="tb-flow">
      <div ref={wrap} className="tb-tiles" style={{ height: layout.height }}>
        {layout.tiles.map(({ item, x, y, w: tw, h }) => (
          <button key={item.id} type="button" className="tb-tile" data-id={item.id} style={{ left: x, top: y, width: tw }} onClick={(e) => { e.currentTarget.focus({ preventScroll: true }); openPiece(item.id); }}>
            <span className="tb-drop">
              <span className="tb-tile-pic" style={{ height: h }}>
                {item.pics.length > 1 && !faceOf(item).cut && <span className="tb-tile-stack" style={{ background: (DIMS[item.pics[1][0]] || [])[2] }} />}
                <Face item={item} />
              </span>
              <span className="tb-tile-name">{item.name}</span>
            </span>
          </button>
        ))}
      </div>
      {cat === 'all' && !all && (
        <button type="button" className="pill tb-more" onClick={() => { capture(); seen.current = new Set(list.map((i) => i.id)); setAll(true); }}>
          Show all {ITEMS.length} pieces
        </button>
      )}
    </div>
  );
}
