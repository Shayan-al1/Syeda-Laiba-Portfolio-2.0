# Syeda Laiba Raza: portfolio 2.0

An interactive portfolio for fashion designer Syeda Laiba Raza, covering her collection, draping, prototypes, ethnic wear, illustrations and textiles. The site is built around the way she works, so visitors can follow a dress from sketch to finished piece.

**Live site:** [syeda-laiba-portfolio.vercel.app](https://syeda-laiba-portfolio.vercel.app)

## Highlights

- **Moth-scale dresses:** thousands of WebGL scales form a moth, then the dresses of the collection
- **From sketch to dress:** a sewing-line sequence follows the Moth's Wings look through each stage
- **Draping you can turn:** garments on the dress form rotate using real photos
- **Moving cloth:** her prints shown on simulated fabric
- **Worktable archive:** a draggable table of pieces, filtered by type, with a column layout on touch screens
- **Accessibility:** reduced-motion support

## Tech stack

React 19, Vite 8, Three.js, GSAP and Lenis. A static site: no server, database or keys.

Designed and built by [Shayan Ali](https://shayan-ali-seven.vercel.app/).

## Put it on Vercel

**With GitHub (updates itself on every push)**

1. Create an empty repository on github.com, then run in this folder:

       git init
       git add .
       git commit -m "Portfolio"
       git branch -M main
       git remote add origin https://github.com/<your-username>/<repository>.git
       git push -u origin main

2. On vercel.com choose **Add New > Project**, import the repository and press **Deploy**.
   Change no settings; `vercel.json` holds them.

**Without GitHub**, in this folder:

    npx vercel login
    npx vercel --prod

**To replace a site already on Vercel** and keep its address, push this code to the repository that project uses,
or pick that existing project when `npx vercel` asks.

**Own domain:** Project > Settings > Domains, then redeploy once so link previews use the new address.

## Work on it

Needs Node 24.

    npm install
    npm run dev      # local
    npm run build    # finished site in dist/
    npm run preview  # look at the finished site

- `src/data.js`: all the text and pieces
- `src/sections/`: one file per section
- `src/scales/`: the moth and the scale-built dresses (WebGL)
- `src/assets/work`: photos, `src/assets/cut`: dress cutouts, `src/assets/form`: draping cutouts
- `public/`: the CV (keep its file name when replacing it), `og.jpg` (picture shown when the link is shared), icon
- New archive photos need a size entry in `src/sections/Table.layout.js` (`DIMS`)
