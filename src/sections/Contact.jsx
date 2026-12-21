import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP, SplitText, MQ, goTo } from '../lib/motion';
import { D } from '../data';
import './Contact.css';

export default function Contact() {
  const root = useRef(null), timer = useRef(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(D.email);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 3000);
    } catch { /* clipboard blocked: the mailto link still works */ }
  };

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      const split = SplitText.create('.contact-title', { type: 'words,chars', mask: 'words', wordsClass: 'contact-word' });
      gsap.fromTo(split.chars, { yPercent: 112, rotate: 8 }, {
        yPercent: 0, rotate: 0, duration: 1.1, stagger: 0.035,
        scrollTrigger: { trigger: '.contact-title', start: 'top 96%', once: true },
      });
      return () => split.revert();
    });
    mm.add(`${MQ.motion} and (hover: hover) and (pointer: fine)`, () => {
      const link = root.current.querySelector('.contact-email'), word = link.firstElementChild;
      const x = gsap.quickTo(word, 'x', { duration: 0.6, ease: 'power3' }), y = gsap.quickTo(word, 'y', { duration: 0.6, ease: 'power3' });
      const move = (e) => {
        const r = link.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.045); y((e.clientY - r.top - r.height / 2) * 0.16);
      };
      const leave = () => { x(0); y(0); };
      link.addEventListener('pointermove', move); link.addEventListener('pointerleave', leave);
      return () => { link.removeEventListener('pointermove', move); link.removeEventListener('pointerleave', leave); };
    });
  }, { scope: root });

  return (
    <section id="contact" className="contact" ref={root}>
      <h2 className="contact-title display">Write to Laiba</h2>
      <a className="contact-email display" href={`mailto:${D.email}`} onClick={copy}><span>{D.email}</span></a>
      <p className="contact-note">
        <span className={copied ? 'is-off' : undefined}>Opens your mail app and copies the address</span>
        <strong role="status" aria-live="polite">{copied ? 'Copied' : ''}</strong>
      </p>
      <div className="contact-foot">
        <p className="contact-ways">
          <a href={D.tel}>{D.phone}</a>
          <a href={D.whatsapp} target="_blank" rel="noopener">WhatsApp</a>
        </p>
        <p className="contact-sign">{D.name}<br />Fashion designer</p>
        <button type="button" className="pill" onClick={() => goTo(0)}>Back to top</button>
      </div>
    </section>
  );
}
