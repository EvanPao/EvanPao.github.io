const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1440, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    if (w > 600) await p.addInitScript(() => { window.echo = { desktop: true, pc: true, titlebar: true, setTitlebar() {}, version: '1.3.9', onMedia() {}, ytFetch: async () => '{}', setState() {}, setPref() {}, mini() {}, restart() {} }; });
    await p.goto('http://localhost:4399/'); await p.waitForFunction(() => window.__echoDebug.getState().playlists.length > 0, null, { timeout: 30000 });
    const r = await p.evaluate(() => { const D = window.__echoDebug; const s = D.getState(); const tr = s.playlists.flatMap(p => p.tracks).slice(0, 40);
      const log = []; const t0 = new Date(2026, 10, 1).getTime();
      for (let d = 0; d < 30; d++) { const n = (d * 7) % 11; for (let k = 0; k < n; k++) log.push({ i: tr[(d * 3 + k * k) % 40].id, t: t0 + d * 864e5 + k * 1800e3 + 9 * 3600e3, s: 200 }); }
      D.setState({ log, disliked: { [tr[1].id]: Date.now() }, view: { name: 'recap', month: '2026-11' } });
      return { dis: tr[1].id };
    });
    await p.waitForTimeout(900);
    await p.screenshot({ path: (process.env.SHOTS || '/tmp') + `/rc-${w}.png`, fullPage: true });
    // vérifie : son détesté marqué dans une liste
    await p.evaluate(() => window.__echoDebug.setState({ view: { name: 'favorites' } }));
    console.log(w, 'erreurs', errs);
    await p.close();
  }
  await b.close();
})();
