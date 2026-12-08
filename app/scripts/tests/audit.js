const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1440, 900], [900, 760]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { window.echo = { desktop: true, pc: true, titlebar: true, setTitlebar() {}, version: '1.2.5', onMedia() {}, ytFetch: async () => '{}', setState() {}, setPref() {}, mini() {}, restart() {} }; });
    await p.goto('http://localhost:4399/'); await p.waitForFunction(() => window.__echoDebug.getState().playlists.length > 0, null, { timeout: 30000 });
    await p.evaluate(() => { const s = window.__echoDebug.getState(); const pl = s.playlists[1]; const tr = pl.tracks.slice(0, 8);
      const log = []; let t = Date.now() - 10 * 864e5; for (let k = 0; k < 60; k++) { t += 3600e3 * 3; log.push({ i: tr[k % 8].id, t, s: 180 }); }
      window.__echoDebug.setState({ queue: pl.tracks.map(t => t.id), index: 0, source: { kind: 'playlist', id: pl.id, title: pl.title }, log, history: tr.map(t => t.id), favorites: tr.slice(0, 4).map(t => t.id), blocked: {} }); });
    const views = [{ name: 'home' }, { name: 'discover' }, { name: 'search', q: '' }, { name: 'search', q: 'love' }, { name: 'playlists' }, { name: 'favorites' }, { name: 'history' }, { name: 'stats' }, { name: 'recap' }, { name: 'settings' }, { name: 'phone' }, { name: 'artist', artist: 'U2' }, { name: 'player', tab: 'queue' }, { name: 'player', tab: 'lyrics' }, { name: 'car' }];
    for (const v of views) {
      await p.evaluate((v) => { window.__echoDebug.setState({ view: v }); scrollTo(0, 0); }, v); await p.waitForTimeout(700);
      const info = await p.evaluate(() => {
        const over = document.documentElement.scrollWidth > innerWidth + 1;
        const oops = !!document.querySelector('.empty-title') && /plant/.test(document.querySelector('.empty-title').textContent);
        const bar = document.querySelectorAll('.desktop-bar .search, .search.big').length;
        return { over, oops, bar };
      });
      const tag = `${w}-${v.name}${v.q ? '-q' : ''}${v.tab ? '-' + v.tab : ''}`;
      await p.screenshot({ path: (process.env.SHOTS || '/tmp') + `/a-${tag}.png` });
      console.log(tag, JSON.stringify(info));
    }
    console.log(w, 'erreurs', errs);
    await p.close();
  }
  await b.close();
})();
