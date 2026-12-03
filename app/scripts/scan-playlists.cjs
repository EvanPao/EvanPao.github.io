// Analyse les playlists YouTube (sans clé API) et écrit public/playlists.json.
// 1) flux RSS public -> titres + vidéos candidates ; 2) lecteur IFrame officiel -> liste complète ;
// 3) oEmbed officiel -> titre/chaîne de chaque vidéo.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { readFeed, oembed } = require('../server/youtube.cjs');

// Deux listes : tes playlists (public/playlists.json) et les classements YouTube de la zone Découvrir (public/discover.json).
const JOBS = [
  { out: path.join(__dirname, '..', 'public', 'playlists.json'), items: require('../playlists.links.json').map((l) => ({ id: new URL(l).searchParams.get('list') })) },
  { out: path.join(__dirname, '..', 'public', 'discover.json'), items: require('../discover.links.json') },
];

const PAGE = `<!DOCTYPE html><html><body><script>
window.probe = (list, seeds) => new Promise(res => {
  const tries = [null, ...seeds]; let k = 0;
  const go = () => {
    if (k >= tries.length) return res({ ids: [], seed: null });
    const seed = tries[k++]; const el = document.createElement('div'); el.id = 'p' + Math.random().toString(36).slice(2); document.body.appendChild(el);
    let failed = false, done = false;
    const pv = { listType: 'playlist', list };
    const opts = { width: 320, height: 200, playerVars: pv }; if (seed) opts.videoId = seed; const p = new YT.Player(el.id, Object.assign(opts, { events: {
      onReady: e => { let n = 0; const t = setInterval(() => { const pl = e.target.getPlaylist();
        if (pl && pl.length) { clearInterval(t); done = true; res({ ids: pl, seed }); }
        else if (failed || ++n > 25) { clearInterval(t); try { e.target.destroy(); } catch {} go(); } }, 300); },
      onError: () => { failed = true; } } }));
  };
  go();
});
</script><script src="https://www.youtube.com/iframe_api"></script></body></html>`;

async function pool(items, n, fn) { const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }

(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGE); }).listen(0);
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch(); const page = await browser.newPage();
  await page.goto(url); await page.waitForFunction('window.YT && YT.Player', null, { timeout: 30000 });
  for (const { out: OUT, items } of JOBS) {
  const before = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
  const result = [];
  for (const item of items) {
    const id = item.id;
    const feed = await readFeed(id);
    const prev = before.find(p => p.id === id);
    const seeds = [prev && prev.seed, ...feed.videos.map(v => v.id)].filter(Boolean);
    const { ids, seed } = await page.evaluate(([l, s]) => window.probe(l, s), [id, seeds]);
    if (!ids.length && prev) { console.log(`${id} : lecture impossible, ancienne liste conservée`); result.push(prev); continue; }
    console.log(`${id} « ${feed.title} » : ${ids.length} vidéos (départ : ${seed || 'normal'})`);
    const known = new Map(((prev && prev.tracks) || []).map(t => [t.id, t]));
    const tracks = (await pool(ids, 8, async vid => {
      if (known.has(vid) && known.get(vid).title) return known.get(vid);
      const o = await oembed(vid); return o ? { id: vid, title: o.title, author: o.author_name } : { id: vid, title: null, author: null, unavailable: true };
    }));
    result.push({ id, title: item.title || feed.title || (prev && prev.title) || id, author: feed.author, seed, tracks, scannedAt: new Date().toISOString() });
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
  console.log('écrit', OUT);
  }
  await browser.close(); srv.close();
})();
