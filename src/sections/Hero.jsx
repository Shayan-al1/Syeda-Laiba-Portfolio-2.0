import { useRef } from 'react';
import { gsap, useGSAP, SplitText, MQ, goTo } from '../lib/motion';
import { useUI } from '../lib/ui';
import { EDU } from '../data';
import './Hero.css';

export default function Hero() {
  const root = useRef(null), { ready } = useUI();
  useGSAP(() => {
    if (!ready) return;
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      const s = SplitText.create('.hero-word', { type: 'chars', charsClass: 'hero-ch', aria: 'none' });
      gsap.from(s.chars, { yPercent: 125, rotate: 5, duration: 1.5, stagger: .035, delay: .25 });
      gsap.from('.hero-front > *', { y: 28, autoAlpha: 0, duration: 1.1, stagger: .1, delay: 1.1 });
      gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom 15%', scrub: .4 }, defaults: { ease: 'none' } })
        .to('.hero-a', { xPercent: -16, yPercent: -30 }, 0).to('.hero-b', { xPercent: 22, yPercent: 24 }, 0)
        .to(root.current.children, { opacity: 0, duration: .2 }, .42).to({}, { duration: .01 }, .99);
      return () => s.revert();
    });
  }, { scope: root, dependencies: [ready] });
  return (
    <section className="hero" id="top" ref={root}>
      <h1 className="hero-back display" aria-label="Syeda Laiba Raza, fashion designer">
        <span className="hero-line hero-a" aria-hidden="true"><span className="hero-word">Syeda</span> <span className="hero-word">Laiba</span></span>
        <span className="hero-line hero-b" aria-hidden="true"><span className="hero-word">Raza</span></span>
      </h1>
      <div className="hero-front">
        <p className="lede">Fashion designer. A moth’s wing is made of thousands of tiny scales, and so is this page. Touch it.</p>
        <button className="pill" onClick={() => goTo('#work')}>See the collection</button>
        <p className="small hero-edu">{EDU[0]}, {EDU[2]}</p>
      </div>
    </section>
  );
}
