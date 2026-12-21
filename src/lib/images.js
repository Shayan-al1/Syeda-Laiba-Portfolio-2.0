const files = import.meta.glob('../assets/work/*.jpg', { eager: true, import: 'default' });
const cuts = import.meta.glob('../assets/cut/*.webp', { eager: true, import: 'default' });
/** img('d3') -> url of the photo; cut('d3') -> transparent cutout (d2, d3, leaf, wing) */
export const img = (k) => files[`../assets/work/${k}.jpg`];
export const cut = (k) => cuts[`../assets/cut/${k}.webp`];
/** The picture as a blob: URL, so canvas reads and WebGL uploads also work in a sandboxed frame. Falls back to the plain URL. */
const blobs = new Map();
export const blobUrl = (url) => {
  if (!blobs.has(url)) blobs.set(url, fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => URL.createObjectURL(b)).catch(() => url));
  return blobs.get(url);
};
