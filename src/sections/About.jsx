import { useRef } from 'react';
import { gsap, useGSAP, SplitText, MQ } from '../lib/motion';
import { img } from '../lib/images';
import { ABOUT, SKILLS, EDU, D } from '../data';
import './About.css';

/* Swatch edges cut with pinking shears: a zigzag polygon, nx/ny teeth per side */
const pinked = (nx, ny) => {
  const p = [], dx = 50 / nx, dy = 50 / ny;
  for (let i = 0; i < nx; i++) p.push([(i / nx) * 100 + dx, 0], [((i + 1) / nx) * 100 - (i === nx - 1 ? dx : 0), dy]);
  for (let i = 0; i < ny; i++) p.push([100, (i / ny) * 100 + dy], [100 - dx, ((i + 1) / ny) * 100 - (i === ny - 1 ? dy : 0)]);
  for (let i = nx; i > 0; i--) p.push([(i / nx) * 100 - dx, 100], [((i - 1) / nx) * 100 + (i === 1 ? dx : 0), 100 - dy]);
  for (let i = ny; i > 0; i--) p.push([0, (i / ny) * 100 - dy], [dx, ((i - 1) / ny) * 100 + (i === 1 ? dy : 0)]);
  return `polygon(${p.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',')})`;
};
const SWATCH = pinked(32, 40);
const SAID = ABOUT.match(/[^.]+\.\s*/g)?.map((s) => s.trim()) || [ABOUT];

const Corner = ({ at }) => (
  <svg className={`about-corner about-corner-${at}`} viewBox="0 0 44 44" aria-hidden="true">
    <path d="M6 26L18 14M12 32L24 20M18 38L30 26" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export default function About() {
  const root = useRef(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      const split = SplitText.create('.about-said', { type: 'words' });
      gsap.fromTo(split.words, { opacity: 0.25 }, {
        opacity: 1, ease: 'none', duration: 1, stagger: 0.35,
        scrollTrigger: { trigger: '.about-text', start: 'top 78%', end: 'bottom 62%', scrub: 0.4 },
      });
      gsap.utils.toArray('.about-swatch img').forEach((el) => {
        gsap.fromTo(el, { yPercent: -20 }, { yPercent: -5, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
      });
      gsap.fromTo('.about-label', { rotate: 4, y: 50 }, { rotate: -2.5, y: 0, ease: 'none', scrollTrigger: { trigger: '.about-sewn', start: 'top bottom', end: 'bottom 55%', scrub: 0.6 } });
      return () => split.revert();
    });
  }, { scope: root });

  return (
    <section id="about" className="about sec" ref={root}>
      <h2 className="sr">About</h2>
      <div className="about-text display">
        <p className="about-said">{SAID[0]}</p>
        <figure className="about-swatch about-swatch-a" style={{ clipPath: SWATCH }}>
          <img src={img('tx5')} width="480" height="853" loading="lazy" alt="Butterfly in rose-gold thread and crystals, embroidered on organza" />
        </figure>
        {SAID.slice(1).map((s) => <p className="about-said" key={s}>{s}</p>)}
      </div>
      <div className="about-sewn">
        <figure className="about-swatch about-swatch-b" style={{ clipPath: SWATCH }}>
          <img src={img('tx1')} width="480" height="853" loading="lazy" alt="Pearls, crystals and glass beads on organza, from sparse to dense" />
        </figure>
        <div className="about-label">
          <Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" />
          <p className="about-label-name display">{D.name}</p>
          <div className="about-label-rows">
            <div>
              <h3>Skills</h3>
              <ul>{SKILLS.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
            <div>
              <h3>Education</h3>
              {EDU.map((e) => <p key={e}>{e}</p>)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
