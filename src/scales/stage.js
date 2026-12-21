/** Scroll writes here, the WebGL loop reads it. Shapes: 0 moth, 1 d3, 2 d2, 3 leaf, 4 wing, 5 dust */
export const stage = { t: 0, photo: 0, contact: 0, intro: 0, burst: 0, webgl: null };

export function hasWebGL() {
  if (stage.webgl === null) {
    try { stage.webgl = !!document.createElement('canvas').getContext('webgl2'); } catch { stage.webgl = false; }
  }
  return stage.webgl;
}
if (import.meta.env.DEV) window.__stage = stage;
