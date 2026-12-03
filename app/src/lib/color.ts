// Couleur vive dominante d'une miniature (lue sans la modifier, pour teinter le fond).
const cache = new Map<string, string | null>();

export function thumbColor(id: string): Promise<string | null> {
  if (cache.has(id)) return Promise.resolve(cache.get(id)!);
  return new Promise((res) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 32; c.height = 18;
        const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, 32, 18);
        const d = x.getImageData(0, 0, 32, 18).data;
        let best = { score: 0, r: 0, g: 0, b: 0 };
        const bins = new Map<string, { n: number; r: number; g: number; b: number; s: number }>();
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const sat = mx ? (mx - mn) / mx : 0, val = mx / 255;
          if (val < 0.25 || sat < 0.3) continue;
          const k = `${r >> 5}-${g >> 5}-${b >> 5}`;
          const e = bins.get(k) || { n: 0, r: 0, g: 0, b: 0, s: 0 };
          e.n++; e.r += r; e.g += g; e.b += b; e.s += sat * val; bins.set(k, e);
        }
        for (const e of bins.values()) { const score = e.n * (e.s / e.n); if (score > best.score) best = { score, r: e.r / e.n, g: e.g / e.n, b: e.b / e.n }; }
        const out = best.score > 6 ? `rgb(${Math.round(best.r)}, ${Math.round(best.g)}, ${Math.round(best.b)})` : null;
        cache.set(id, out); res(out);
      } catch { cache.set(id, null); res(null); }
    };
    img.onerror = () => { cache.set(id, null); res(null); };
    img.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  });
}
