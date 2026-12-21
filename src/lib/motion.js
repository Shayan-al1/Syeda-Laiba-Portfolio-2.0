import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { Flip } from 'gsap/Flip';
import { Observer } from 'gsap/Observer';
import { CustomEase } from 'gsap/CustomEase';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin, Draggable, InertiaPlugin, Flip, Observer, CustomEase);
CustomEase.create('silk', '0.2,0.8,0.2,1');
gsap.defaults({ ease: 'silk', duration: 1 });
ScrollTrigger.config({ ignoreMobileResize: true });

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isSmall = () => window.innerWidth < 768;

/** gsap.matchMedia queries shared by every section */
export const MQ = {
  motion: '(prefers-reduced-motion: no-preference)',
  desktop: '(min-width: 768px) and (prefers-reduced-motion: no-preference)',
  mobile: '(max-width: 767px) and (prefers-reduced-motion: no-preference)',
  reduce: '(prefers-reduced-motion: reduce)',
};

let lenis = null;
export function startSmooth() {
  if (reduced() || lenis) return () => {};
  lenis = new Lenis({ lerp: 0.1, anchors: false });
  window.__lenis = lenis;
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (t) => lenis?.raf(t * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  return () => { gsap.ticker.remove(tick); lenis?.destroy(); lenis = null; };
}
/** Turning a phone or resizing the window changes the height of every section: stay with the one being looked at. */
export function keepPlace() {
  const marks = () => [...document.querySelectorAll('.toile__track, .toile__leaf, main > section[id]:not(#work):not(#process), #work')];
  let place = null, hold = false, width = innerWidth, timers = [];
  const read = () => {
    if (hold || innerWidth !== width) return;
    const mid = innerHeight / 2;
    for (const el of marks()) {
      const b = el.getBoundingClientRect();
      if (b.top <= mid && b.bottom > mid) { place = { el, at: (mid - b.top) / b.height }; return; }
    }
  };
  const restore = () => {
    if (!hold || !place?.el.isConnected) return;
    const b = place.el.getBoundingClientRect(), y = Math.max(0, scrollY + b.top + place.at * b.height - innerHeight / 2);
    if (Math.abs(y - scrollY) < 2) return;
    if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else window.scrollTo(0, y);
  };
  const release = () => { hold = false; timers.forEach(clearTimeout); timers = []; };
  const resize = () => {
    if (innerWidth === width) return; // only the address bar came or went
    width = innerWidth; hold = true;
    timers.forEach(clearTimeout);
    // again once the archive and the scroll scenes have measured themselves anew
    timers = [setTimeout(restore, 30), setTimeout(restore, 320), setTimeout(() => { restore(); release(); read(); }, 750)];
  };
  read();
  addEventListener('scroll', read, { passive: true }); addEventListener('resize', resize);
  const own = ['wheel', 'touchstart', 'keydown'];
  own.forEach((k) => addEventListener(k, release, { passive: true }));
  return () => { release(); removeEventListener('scroll', read); removeEventListener('resize', resize); own.forEach((k) => removeEventListener(k, release)); };
}
/** Scroll to '#id' (or a number). Works with and without Lenis. */
export function goTo(target) {
  // the first dress is fully formed a little way into its section
  if (target === '#work' && !reduced()) target = document.querySelector('#work').getBoundingClientRect().top + scrollY + innerHeight * .72;
  if (lenis) return lenis.scrollTo(target, { duration: 1.6, force: true });
  const y = typeof target === 'number' ? target : document.querySelector(target)?.getBoundingClientRect().top + scrollY;
  window.scrollTo(0, y || 0);
}
/** Freeze page scroll while a dialog is open */
export const lockScroll = (on) => { if (lenis) on ? lenis.stop() : lenis.start(); else document.documentElement.style.overflow = on ? 'clip' : ''; };

export { gsap, ScrollTrigger, SplitText, Draggable, Flip, Observer, useGSAP };
