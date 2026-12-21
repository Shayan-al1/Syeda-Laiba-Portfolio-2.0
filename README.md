# Syeda Laiba Raza: portfolio

React 19, Vite 8, GSAP, Three.js, Lenis. A static site: no server, database or keys.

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
