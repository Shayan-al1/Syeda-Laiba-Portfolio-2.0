import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap, useGSAP, lockScroll, reduced } from '../lib/motion';
import { img } from '../lib/images';
import { ITEMS } from '../data';
import { BY_ID, DIMS } from './Table.layout';
import './PieceDialog.css';

const THIRD = 33.34;
const ZOOM = 2;
const dims = (k) => DIMS[k] || [800, 1000, '#cfc9c0'];

/** A tech pack page that unfolds from tissue paper. id = an ITEMS id, or null when closed. */
export default function PieceDialog({ id, onClose, onOpen }) {
  const wanted = (id && BY_ID[id]) || null;
  const [shown, setShown] = useState(null); // stays set while the page folds away
  const [pic, setPic] = useState(0);
  if (wanted && wanted.id !== shown) { setShown(wanted.id); setPic(0); }
  const item = BY_ID[shown];

  const dlg = useRef(null), sheet = useRef(null), scrim = useRef(null), scroll = useRef(null), copy = useRef(null), strip = useRef(null);
  const frame = useRef(null), photo = useRef(null), loupe = useRef(null);
  const S = useRef({ open: false, tl: null, opener: null, dir: 1, last: null, touch: null, zoom: false }).current;

  /* ---- open and close: two folds, each hinged on a crease at a third of the page ---- */
  const buildFold = () => {
    const el = sheet.current, [top, bottom, left, right] = el.querySelectorAll('.pd-flap');
    const f = { v: -1, h: -1 };
    const paint = () => {
      const y = THIRD * (1 - Math.max(0, f.v)), x = THIRD * (1 - Math.max(0, f.h));
      el.style.clipPath = x + y > .01 ? `inset(${y}% ${x}% ${y}% ${x}%)` : 'none';
      [top, bottom].forEach((e) => { e.style.visibility = f.v < 0 ? 'visible' : 'hidden'; e.style.transform = `scaleY(${f.v})`; });
      [left, right].forEach((e) => { e.style.visibility = f.h < 0 ? 'visible' : 'hidden'; e.style.transform = `scaleX(${f.h})`; });
    };
    paint();
    return gsap.timeline({ onUpdate: paint, onComplete: paint, onReverseComplete: finish })
      .fromTo(scrim.current, { opacity: 0 }, { opacity: 1, duration: .4, ease: 'none' }, 0)
      .fromTo(el, { rotation: -3, y: 40 }, { rotation: 0, y: 0, duration: .7, ease: 'power3.out' }, 0)
      .to(f, { v: 1, duration: .34, ease: 'power2.inOut' }, 0)
      .to(f, { h: 1, duration: .4, ease: 'power2.inOut' }, .3);
  };
  const release = () => {
    S.open = false;
    S.tl?.kill();
    S.tl = null;
    lockScroll(false);
  };
  const finish = () => {
    const back = S.opener;
    release();
    S.opener = null;
    if (dlg.current?.open) dlg.current.close();
    if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
  };

  const wantedId = wanted?.id;
  useLayoutEffect(() => {
    const d = dlg.current;
    if (wantedId) {
      if (!S.open) {
        S.opener = document.activeElement;
        S.open = true;
        if (!d.open) d.showModal();
        lockScroll(true);
        scroll.current.scrollTop = 0;
        copy.current.scrollTop = 0;
        if (!reduced()) S.tl = buildFold();
        else { sheet.current.style.cssText = ''; scrim.current.style.opacity = ''; sheet.current.querySelectorAll('.pd-flap').forEach((e) => { e.style.cssText = ''; }); }
      } else S.tl?.timeScale(1).play(); // asked for again while folding away
    } else if (S.open) {
      hideLoupe();
      if (S.tl) S.tl.timeScale(1.25).reverse(); else finish();
    }
  }, [wantedId]); // eslint-disable-line

  useEffect(() => {
    const d = dlg.current;
    return () => { if (S.open) release(); if (d.open) d.close(); };
  }, []); // eslint-disable-line

  // some browsers close a dialog on a second Esc without asking
  const onNativeClose = () => { if (S.open && !dlg.current.open) { const back = S.opener; release(); if (back?.isConnected) back.focus({ preventScroll: true }); if (id) onClose(); } };

  /* ---- pictures ---- */
  const n = item ? item.pics.length : 0;
  const show = (to) => {
    if (n < 2) return;
    const next = (to + n) % n;
    if (next === pic) return;
    S.dir = to > pic ? 1 : -1;
    hideLoupe();
    setPic(next);
  };
  useGSAP(() => {
    const was = S.last;
    S.last = { shown, pic };
    if (!item || !was || !was.shown || !S.open) return;
    const st = strip.current, thumb = st?.children[pic];
    if (thumb) st.scrollTo({ left: thumb.offsetLeft - (st.clientWidth - thumb.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
    if (was.shown !== shown) { scroll.current.scrollTop = 0; copy.current.scrollTop = 0; }
    if (reduced()) return;
    if (was.shown === shown) {
      gsap.fromTo(photo.current, { clipPath: S.dir > 0 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)', xPercent: S.dir * 7 }, { clipPath: 'inset(0% 0% 0% 0%)', xPercent: 0, duration: .6, clearProps: 'clipPath,transform' });
    } else if (S.tl && S.tl.progress() === 1) {
      gsap.fromTo(photo.current, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .75, clearProps: 'clipPath' });
      gsap.fromTo('.pd-turn', { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .05, clearProps: 'transform,opacity' });
    }
  }, { dependencies: [shown, pic], scope: dlg });

  /* ---- loupe: follows the mouse; on touch, press and hold ---- */
  function hideLoupe() {
    clearTimeout(S.hold);
    S.zoom = false;
    loupe.current?.removeAttribute('data-on');
  }
  const moveLoupe = (cx, cy, touch) => {
    const l = loupe.current, p = photo.current;
    if (!l || !p) return;
    const r = p.getBoundingClientRect(), R = l.offsetWidth / 2, b = l.clientLeft;
    const x = Math.min(r.width, Math.max(0, cx - r.left)), y = Math.min(r.height, Math.max(0, cy - r.top));
    if (!touch && (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom)) { hideLoupe(); return; }
    l.style.backgroundSize = `${r.width * ZOOM}px ${r.height * ZOOM}px`;
    l.style.backgroundPosition = `${R - b - x * ZOOM}px ${R - b - y * ZOOM}px`;
    l.style.transform = `translate(${x - R}px, ${y - R - (touch ? R + 24 : 0)}px)`; // above the finger
    l.setAttribute('data-on', '');
  };
  const down = (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    S.touch = { x: e.clientX, y: e.clientY };
    clearTimeout(S.hold);
    const { clientX, clientY } = e;
    S.hold = setTimeout(() => { S.zoom = true; moveLoupe(clientX, clientY, true); }, 280);
  };
  const move = (e) => {
    if (e.pointerType === 'mouse') { if (!S.tl || S.tl.progress() === 1) moveLoupe(e.clientX, e.clientY, false); return; }
    if (!S.touch) return;
    if (S.zoom) { moveLoupe(e.clientX, e.clientY, true); return; }
    if (Math.hypot(e.clientX - S.touch.x, e.clientY - S.touch.y) > 8) clearTimeout(S.hold);
  };
  const up = (e) => {
    const t = S.touch, zoomed = S.zoom;
    S.touch = null;
    if (e.pointerType === 'mouse') return;
    hideLoupe();
    if (!t || zoomed || e.type !== 'pointerup') return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) show(pic + (dx < 0 ? 1 : -1));
  };
  useEffect(() => { // the page must not scroll under the finger while the loupe is held
    const el = frame.current;
    if (!el) return undefined;
    const stop = (e) => { if (S.zoom && e.cancelable) e.preventDefault(); };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => { el.removeEventListener('touchmove', stop); clearTimeout(S.hold); };
  }, [!!item]); // eslint-disable-line

  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d && n > 1) { e.preventDefault(); show(pic + d); }
  };

  const group = item ? ITEMS.filter((i) => i.cat === item.cat) : [];
  const at = group.indexOf(item);
  const prev = group[(at - 1 + group.length) % group.length], next = group[(at + 1) % group.length];
  const key = item?.pics[pic]?.[0], label = item?.pics[pic]?.[1];
  const [w, h, tint] = dims(key);

  return (
    <dialog ref={dlg} className="pd" aria-labelledby="pd-name" data-lenis-prevent="" onCancel={(e) => { e.preventDefault(); onClose(); }} onClose={onNativeClose} onKeyDown={onKey}>
      <div ref={scrim} className="pd-scrim" onClick={onClose} />
      <div ref={sheet} className="pd-sheet">
        <button type="button" className="pill pd-close" onClick={onClose}>Close</button>
        <div ref={scroll} className="pd-scroll">
          <div className="pd-left">
            <div ref={frame} className="pd-frame" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideLoupe(); }} onContextMenu={(e) => { if (S.touch || S.zoom) e.preventDefault(); }}>
              {item && (
                <div className="pd-pic" style={{ '--r': w / h, '--max': `${Math.round(w * 1.2)}px`, aspectRatio: `${w} / ${h}` }}>
                  <img key={key} ref={photo} src={img(key)} alt={`${item.name}, ${label.toLowerCase()}`} width={w} height={h} style={{ background: tint }} draggable={false} />
                  <div ref={loupe} className="pd-loupe" aria-hidden="true" style={{ backgroundImage: `url("${img(key)}")` }} />
                </div>
              )}
            </div>
            {n > 1 ? (
              <div ref={strip} className="pd-strip" role="group" aria-label="Pictures of this piece">
                {item.pics.map(([k, name], i) => {
                  const [tw, th, tt] = dims(k);
                  return (
                    <button key={k} type="button" className="pd-thumb" aria-current={i === pic || undefined} onClick={() => show(i)}>
                      <img src={img(k)} alt="" width={tw} height={th} style={{ background: tt }} draggable={false} />
                      <span>{name}</span>
                    </button>
                  );
                })}
              </div>
            ) : <p className="pd-caption">{label}</p>}
          </div>
          <div ref={copy} className="pd-copy">
            <h2 id="pd-name" className="display pd-name pd-turn">{item?.name}</h2>
            <p className="lede pd-turn">{item?.desc}</p>
            <dl className="pd-specs pd-turn">
              {item?.specs.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
            {group.length > 1 && (
              <nav className="pd-nav" aria-label="Other pieces of this type">
                <button type="button" onClick={() => onOpen(prev.id)}><span>Previous</span><b>{prev.name}</b></button>
                <button type="button" onClick={() => onOpen(next.id)}><span>Next</span><b>{next.name}</b></button>
              </nav>
            )}
          </div>
        </div>
        <i className="pd-crease" aria-hidden="true" />
        <i className="pd-flap" data-at="left" aria-hidden="true" />
        <i className="pd-flap" data-at="right" aria-hidden="true" />
        <i className="pd-flap" data-at="top" aria-hidden="true" />
        <i className="pd-flap" data-at="bottom" aria-hidden="true" />
        <p className="sr" role="status">{item && wanted ? `${item.name}, ${label}${n > 1 ? `, picture ${pic + 1} of ${n}` : ''}` : ''}</p>
      </div>
    </dialog>
  );
}
