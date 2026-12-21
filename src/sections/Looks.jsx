import { useRef } from 'react';
import { gsap, useGSAP, reduced } from '../lib/motion';
import { stage, hasWebGL } from '../scales/stage';
import { useUI } from '../lib/ui';
import { cut } from '../lib/images';
import './Looks.css';

const L = [
  { key: 'd3', id: 'petal', a: 'Moth’s', b: 'Wings', text: 'Layered petals with butterfly clasps and a long train.', ground: '#26347f', ink: '#f6e3ee' },
  { key: 'd2', id: 'hooded', a: 'Embroidered', b: 'Velvet', long: true, text: 'Feathered ruffle cape and peplum over a pink mesh skirt.', ground: '#a3153f', ink: '#ffdde8' },
  { key: 'leaf', id: 'leaf', a: 'Leaf', b: 'dress', text: 'Hand-cut leaf shapes with falling strips.', ground: '#4a4a1c', ink: '#f4e6d2' },
  { key: 'wing', id: 'wing', a: 'Winged', b: 'gown', text: 'Organza wings with metallic scales over a fitted gown.', ground: '#0c4a46', ink: '#d8f3e6' },
];
const FROM = 'circle(0% at 50% 54%)', TO = 'circle(120% at 50% 54%)';

export default function Looks() {
  const root = useRef(null), { openPiece } = useUI();
  const flat = reduced() || !hasWebGL();

  useGSAP(() => {
    const grounds = document.querySelector('.looks-grounds');
    if (flat) return undefined;
    const q = gsap.utils.selector(root);
    gsap.set(q('.looks-in'), { yPercent: 150 }); gsap.set(q('.looks-f'), { autoAlpha: 0, y: 26 });
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: root.current, start: 'top 45%', end: 'bottom 200%', scrub: .5, invalidateOnRefresh: true }, onUpdate() { root.current.dataset.deep = this.time() > .62 ? '1' : ''; } });
    L.forEach((_, i) => {
      const at = i * 2, words = q(`.looks-w${i} .looks-in`), front = q(`.looks-f${i}`);
      tl.to(stage, { t: i + 1, duration: 1.05 }, at);
      tl.fromTo(grounds.children[i], { clipPath: FROM }, { clipPath: TO, duration: .62, ease: 'power1.in' }, at + .25);
      tl.to(words, { yPercent: 0, duration: .45, stagger: .08, ease: 'power3.out' }, at + .62);
      tl.to(front, { autoAlpha: 1, y: 0, duration: .25, ease: 'power2.out' }, at + .92);
      tl.to(stage, { photo: 1, duration: .3 }, at + 1.05);
      if (i < 3) {
        tl.to(stage, { photo: 0, duration: .2 }, at + 1.8);
        tl.to(front, { autoAlpha: 0, y: -20, duration: .16 }, at + 1.84);
        tl.to(words, { yPercent: -150, duration: .34, stagger: .05, ease: 'power2.in' }, at + 1.9);
      }
    });
    tl.to({}, { duration: .1 }, 7.9);
    return () => { stage.t = 0; stage.photo = 0; };
  }, { scope: root });

  if (flat) return (
    <section className="looks looks-flat" id="work" ref={root} aria-label="The collection">
      {L.map((l) => (
        <article key={l.key} style={{ background: l.ground, color: l.ink }}>
          <img src={cut(l.key)} alt={`${l.a} ${l.b} on a mannequin`} loading="lazy" />
          <div>
            <h2 className="display h2">{l.a} {l.b}</h2>
            <p className="lede">{l.text}</p>
            <button className="pill" onClick={() => openPiece(l.id)}>How it was made</button>
          </div>
        </article>
      ))}
    </section>
  );

  return (
    <>
      <section className="looks" id="work" ref={root} aria-label="The collection">
        <div className="looks-layer looks-back"><div className="looks-stick">
          {L.map((l, i) => (
            <h2 key={l.key} className={`display looks-w looks-w${i}${l.long ? ' looks-long' : ''}`} style={{ color: l.ink }}>
              <span className="looks-a"><span className="looks-in">{l.a}</span></span>{' '}
              <span className="looks-b"><span className="looks-in">{l.b}</span></span>
            </h2>
          ))}
        </div></div>
        <div className="looks-layer looks-front"><div className="looks-stick">
          {L.map((l, i) => (
            <div key={l.key} className={`looks-f looks-f${i}`} style={{ color: l.ink }}>
              <p className="lede">{l.text}</p>
              <button className="pill" onClick={() => openPiece(l.id)}>How it was made<span className="sr">: {l.a} {l.b}</span></button>
            </div>
          ))}
        </div></div>
      </section>
      <div className="looks-grounds" aria-hidden="true">
        {L.map((l, i) => <div key={l.key} className={`looks-g${i}`} style={{ background: l.ground, clipPath: FROM }} />)}
      </div>
    </>
  );
}
