import { useCallback, useEffect, useMemo, useState } from 'react';
import { startSmooth, keepPlace, ScrollTrigger } from './lib/motion';
import { UI } from './lib/ui';
import Preloader from './sections/Preloader';
import Nav from './sections/Nav';
import Hero from './sections/Hero';
import Looks from './sections/Looks';
import Toile from './sections/Toile';
import Form from './sections/Form';
import Cloth from './sections/Cloth';
import Table from './sections/Table';
import About from './sections/About';
import Experience from './sections/Experience';
import Contact from './sections/Contact';
import PieceDialog from './sections/PieceDialog';
import ScaleField from './scales/ScaleField';

export default function App() {
  const [ready, setReady] = useState(false);
  const [piece, setPiece] = useState(null);
  const openPiece = useCallback((id) => setPiece(id), []);
  const ui = useMemo(() => ({ openPiece, ready }), [openPiece, ready]);
  useEffect(() => startSmooth(), []);
  useEffect(() => keepPlace(), []);
  useEffect(() => { const t = setTimeout(() => setReady(true), 4500); return () => clearTimeout(t); }, []); // never wait on the intro
  useEffect(() => { document.fonts?.ready.then(() => ScrollTrigger.refresh()); }, [ready]);
  return (
    <UI.Provider value={ui}>
      <a className="skip" href="#work">Skip to the work</a>
      <Preloader onDone={() => setReady(true)} />
      <Nav />
      <ScaleField />
      <main>
        <Hero />
        <Looks />
        <Toile />
        <Form />
        <Cloth />
        <Table />
        <About />
        <Experience />
        <Contact />
      </main>
      <PieceDialog id={piece} onClose={() => setPiece(null)} onOpen={openPiece} />
    </UI.Provider>
  );
}
