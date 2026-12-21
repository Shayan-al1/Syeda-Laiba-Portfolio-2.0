import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap, useGSAP, reduced, goTo, lockScroll } from '../lib/motion';
import { D } from '../data';
import CvLink from '../lib/CvLink';
import './Nav.css';

const LINKS = [['Work', 'work'], ['Process', 'process'], ['Draping', 'draping'], ['Prints', 'prints'], ['Archive', 'archive'], ['Contact', 'contact']];
const SHEET = [...LINKS.slice(0, 5), ['About', 'about'], LINKS[5]];
const LILAC = [217, 213, 242], PLUM = [43, 15, 46];

const parse = (c) => {
  const n = c.match(/-?[\d.]+(e-?\d+)?/g)?.map(Number);
  if (!n || n.length < 3) return null;
  if (c.startsWith('color(srgb ')) return { rgb: n.slice(0, 3).map((v) => v * 255), a: n[3] ?? 1 };
  return c.startsWith('rgb') ? { rgb: n.slice(0, 3), a: n[3] ?? 1 } : null;
};
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const PL = lum(PLUM);

export default function Nav() {
  const root = useRef(null), bar = useRef(null), thread = useRef(null), needle = useRef(null);
  const sheet = useRef(null), menuBtn = useRef(null), tl = useRef(null);
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState('top');

  /* The bar wears the ground of whatever section is under it, and picks the ink with the better contrast. */
  useEffect(() => {
    let last = scrollY, raf = 0, stamp = 0, late = 0;
    const sample = () => {
      stamp = performance.now();
      const el = bar.current;
      if (!el || document.hidden) return;
      let ground = null, sec = null;
      for (const n of document.elementsFromPoint(innerWidth / 2, el.offsetHeight / 2)) {
        if (n.closest('.nav, .nav-sheet, .preloader, [role="dialog"], dialog')) continue;
        sec ??= n.closest('section[id]')?.id ?? null;
        if (ground || n.offsetWidth < innerWidth * 0.9) continue;
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c && c.a > 0.9) ground = c.rgb;
      }
      // Contact lets the pointer through, so it cannot be hit-tested
      const end = document.getElementById('contact')?.getBoundingClientRect().top ?? Infinity;
      if (end < el.offsetHeight) { sec = 'contact'; ground = LILAC; }
      // the looks flood their ground on a fixed layer: they say when it is deep
      if (sec === 'work') ground = document.getElementById('work').dataset.deep ? [38, 52, 127] : LILAC;
      ground ??= LILAC;
      const L = lum(ground);
      const dark = (L + 0.05) / (PL + 0.05) >= 1.05 / (L + 0.05);
      const clear = scrollY < innerHeight * 0.5 || sec === 'contact' || (sec === 'work' && 'deep' in document.getElementById('work').dataset);
      el.style.setProperty('--nav-ink', dark ? 'var(--plum)' : '#fff');
      el.style.setProperty('--nav-ground', clear ? 'transparent' : `rgb(${ground.map(Math.round).join(' ')})`);
      if (sec) setHere(sec);
    };
    const frame = () => {
      raf = 0;
      const y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      const x = Math.min(1, Math.max(0, y / max)) * (document.documentElement.clientWidth - 34);
      thread.current.style.transform = `scaleX(${(x + 3) / innerWidth})`;
      needle.current.style.transform = `translateX(${x}px)`;
      if (Math.abs(y - last) > 6) {
        root.current.classList.toggle('is-away', y > last && y > 120);
        last = y;
      }
      if (performance.now() - stamp > 120) sample();
      clearTimeout(late);
      late = setTimeout(sample, 160);
    };
    const onScroll = () => { raf ||= requestAnimationFrame(frame); };
    frame();
    const poll = setInterval(sample, 500); // grounds also change without scrolling (prints, looks)
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll);
      clearInterval(poll); clearTimeout(late); cancelAnimationFrame(raf);
    };
  }, []);

  const travel = useCallback((e, id) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    setOpen(false);
    lockScroll(false);
    goTo(id === 'top' ? 0 : `#${id}`);
    const el = document.getElementById(id);
    if (el) {
      if (!el.hasAttribute('tabindex')) { el.tabIndex = -1; el.style.outline = 'none'; }
      el.focus({ preventScroll: true });
    }
  }, []);

  const close = useCallback(() => { setOpen(false); lockScroll(false); menuBtn.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    if (!open) return undefined;
    lockScroll(true);
    const el = sheet.current;
    el.querySelector('button').focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll('a, button')], first = f[0], end = f[f.length - 1];
      const at = document.activeElement;
      if (!el.contains(at)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && at === first) { e.preventDefault(); end.focus(); }
      else if (!e.shiftKey && at === end) { e.preventDefault(); first.focus(); }
    };
    const wide = matchMedia('(min-width: 900px)');
    const onWide = () => { if (wide.matches) setOpen(false); };
    document.addEventListener('keydown', onKey);
    wide.addEventListener('change', onWide);
    return () => { document.removeEventListener('keydown', onKey); wide.removeEventListener('change', onWide); lockScroll(false); };
  }, [open, close]);

  useGSAP(() => {
    const el = sheet.current;
    if (!open && !tl.current) return;
    tl.current?.kill();
    tl.current = gsap.timeline();
    if (reduced()) return;
    if (open) {
      tl.current
        .fromTo(el, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7 }, 0)
        .fromTo(el.querySelectorAll('.nav-giant > span'), { yPercent: 115, rotate: 5 }, { yPercent: 0, rotate: 0, duration: 0.9, stagger: 0.055 }, 0.12)
        .fromTo(el.querySelector('.nav-stitch path'), { drawSVG: '0%' }, { drawSVG: '100%', duration: 1.2, ease: 'power2.inOut' }, 0.2);
    } else {
      tl.current.to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.5, ease: 'power3.inOut' }, 0);
    }
  }, { dependencies: [open] });

  return (
    <>
      <header className="nav" ref={root}>
        <div className="nav-bar" ref={bar}>
          <a className="nav-name" href="#top" onClick={(e) => travel(e, 'top')}>{D.name}</a>
          <nav className="nav-links" aria-label="Main">
            {LINKS.map(([label, id]) => (
              <a key={id} href={`#${id}`} aria-current={here === id ? 'true' : undefined} onClick={(e) => travel(e, id)}>{label}</a>
            ))}
            <CvLink className="nav-cv" />
          </nav>
          <button ref={menuBtn} type="button" className="nav-menu" aria-expanded={open} aria-controls="nav-sheet" aria-haspopup="dialog" onClick={() => setOpen(true)}>Menu</button>
        </div>
        <div className="nav-progress" aria-hidden="true">
          <span className="nav-thread" ref={thread} />
          <svg ref={needle} className="nav-needle" viewBox="0 0 34 8" width="34" height="8">
            <path fillRule="evenodd" d="M0 4C1 1.6 5 1.4 9 1.7L34 4L9 6.3C5 6.6 1 6.4 0 4ZM3 4C4 5 8 5 10 4C8 3 4 3 3 4Z" />
          </svg>
        </div>
      </header>
      <div id="nav-sheet" ref={sheet} className={`nav-sheet${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Menu" inert={!open} data-lenis-prevent>
        <div className="nav-sheet-top">
          <span className="nav-name">{D.name}</span>
          <button type="button" className="nav-menu" onClick={close}>Close</button>
        </div>
        <ul className="nav-giants">
          {SHEET.map(([label, id]) => (
            <li key={id}><a className="nav-giant display" href={`#${id}`} onClick={(e) => travel(e, id)}><span>{label}</span></a></li>
          ))}
        </ul>
        <svg className="nav-stitch" viewBox="0 0 400 60" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M0 40C70 40 90 6 130 10S150 58 118 50S170 12 240 26S330 50 400 20" stroke="currentColor" strokeWidth="2" /></svg>
        <div className="nav-foot">
          <a className="nav-mail" href={`mailto:${D.email}`}>{D.email}</a>
          <CvLink className="nav-cv" />
        </div>
      </div>
    </>
  );
}
