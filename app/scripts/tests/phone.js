const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const errs = []; const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.echo = { desktop: true, onMedia() {}, setState() {} }; });
  await p.goto('http://localhost:4399/'); await p.waitForTimeout(1500);
  if (await p.locator('input').count()) { try { await p.keyboard.type(process.env.ECHO_PIN || ''); } catch {} }
  await p.waitForFunction(() => window.__echoDebug && window.__echoDebug.getState().playlists.length > 0, null, { timeout: 30000 });
  await p.addStyleTag({ content: '.scancard{display:none!important}' });
  await p.evaluate(() => { const D = window.__echoDebug; const s = D.getState(); const pl = s.playlists[1]; const tr = s.playlists.flatMap(p => p.tracks).slice(0, 40);
    const log = []; const t0 = new Date(2026, 10, 1).getTime();
    for (let d = 0; d < 30; d++) { const n = (d * 7) % 11; for (let k = 0; k < n; k++) log.push({ i: tr[(d * 3 + k * k) % 40].id, t: t0 + d * 864e5 + k * 1800e3 + 9 * 3600e3, s: 200 }); }
    for (let d = 0; d < 14; d++) log.push({ i: tr[d].id, t: Date.now() - d * 864e5, s: 60 * (5 + (d * 13) % 40) });
    D.setState({ log, queue: pl.tracks.map(t => t.id), index: 0, view: { name: 'player' } }); });
  await p.waitForTimeout(1200); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/m-player.png' });
  await p.evaluate(() => window.__echoDebug.setState({ view: { name: 'recap', month: '2026-11' } })); await p.waitForTimeout(900); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/m-recap.png', fullPage: true });
  await p.evaluate(() => window.__echoDebug.setState({ view: { name: 'stats' } })); await p.waitForTimeout(900); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/m-stats.png', fullPage: true });
  console.log('errs', errs.filter(e => !/target/.test(e))); await b.close(); })();
