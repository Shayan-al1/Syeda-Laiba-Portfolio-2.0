/* The hosted preview cannot start downloads, so there the button opens the same PDF on the live site. */
const FILE = 'Syeda_Laiba_Raza_CV.pdf';
const props = import.meta.env.VITE_HOSTED
  ? { href: `https://syeda-laiba-raza-portfolio.vercel.app/${FILE}`, target: '_blank', rel: 'noopener' }
  : { href: `./${FILE}`, download: FILE };

export default function CvLink({ className = 'pill', children = 'Download CV' }) {
  return <a className={className} {...props}>{children}</a>;
}
