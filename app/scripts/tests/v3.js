const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(() => {
    window.echo = { desktop: true, pc: true, version: '1.3.1', onMedia() {}, setState() {}, setPref() {} };
    window.__log = []; window.__P = []; let n = 0;
    window.YT = { Player: function (el, opts) {
      const me = ++n; let st = 5, cur = opts.videoId, t = 0; this.muted = false; this.me = me; window.__P.push(this);
      const set = (s) => { st = s; opts.events.onStateChange({ data: s }); };
      this.getPlayerState = () => st; this.getCurrentTime = () => t; this.getDuration = () => 200; this.cur = () => cur;
      this.setVolume = () => {}; this.mute = () => { this.muted = true; }; this.unMute = () => { this.muted = false; }; this.seekTo = (x) => { t = x; };
      this.getIframe = () => document.createElement('iframe');
      this.loadVideoById = (a) => { const id = typeof a === 'string' ? a : a.videoId; cur = id; window.__log.push(`#${me} load ${id.slice(0, 4)}`); set(-1); set(3); const mine = cur; setTimeout(() => { if (cur === mine && st === 3) set(1); }, 900); };
      this.playVideo = () => { window.__log.push(`#${me} play`); if (st !== 1) setTimeout(() => set(1), 30); };
      this.pauseVideo = () => { window.__log.push(`#${me} pause`); set(2); }; this.stopVideo = () => { window.__log.push(`#${me} stop`); set(5); };
      setTimeout(() => opts.events.onReady(), 100);
    } };
    window.__aud = () => window.__P.filter(x => x.getPlayerState() === 1 && !x.muted).map(x => x.me + ':' + x.cur().slice(0, 4));
  });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const st = () => p.evaluate(() => { const s = window.__echoDebug.getState(); const l = window.__log.splice(0); return JSON.stringify({ i: s.index, playing: s.playing, loading: s.loading, audible: window.__aud(), muted: window.__P.map(x => x.muted) }) + '\n   ' + l.join(' | '); });
  await p.goto('http://localhost:4399/'); await p.waitForFunction(() => window.__echoDebug.getState().playlists.length > 0, null, { timeout: 30000 }); await p.addStyleTag({ content: '.scancard{display:none!important}' });
  // 1) file gardée en mémoire puis relance : le premier son doit être préparé en silence
  await p.evaluate(() => { const s = window.__echoDebug.getState(); const pl = s.playlists[1]; window.__echoDebug.setState({ queue: pl.tracks.map(t => t.id), index: 2, blocked: {}, shuffle: false, source: { kind: 'playlist', id: pl.id, title: pl.title }, view: { name: 'playlist', id: pl.id } }); });
  await p.reload(); await p.waitForFunction(() => window.__echoDebug.getState().playlists.length > 0); await p.waitForTimeout(3500);
  console.log('1 ouverture (préparé, silencieux)', await st());
  await p.keyboard.press('Space'); await p.waitForTimeout(200); console.log('2 lecture +200ms', await st());
  await p.waitForTimeout(3000);
  // 2) sélection
  await p.evaluate(() => { const s = window.__echoDebug.getState(); window.__echoDebug.setState({ view: { name: 'playlist', id: s.playlists[1].id }, mine: [] }); }); await p.waitForTimeout(700);
  const rows = p.locator('.list.table .track-main');
  await rows.nth(1).click({ modifiers: ['Control'] }); await rows.nth(4).click({ modifiers: ['Shift'] });
  console.log('3 sélection', await p.locator('.selbar b').textContent(), await p.locator('.track.sel').count());
  await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/v3-sel.png' });
  // 3) glisser la sélection sur « + » (nouvelle playlist)
  await rows.nth(2).dragTo(p.locator('.sb-add')); await p.waitForTimeout(800);
  console.log('4 dépôt sur +', await p.evaluate(() => { const s = window.__echoDebug.getState(); return JSON.stringify({ view: s.view, mine: s.mine.map(m => [m.title, m.tracks.length]) }); }));
  // retour à la playlist, glisser un seul morceau sur la playlist créée et sur Favoris
  await p.evaluate(() => { const s = window.__echoDebug.getState(); window.__echoDebug.setState({ view: { name: 'playlist', id: s.playlists[1].id }, favorites: [] }); }); await p.waitForTimeout(600);
  await rows.nth(8).dragTo(p.locator('.sb-pl', { hasText: 'Nouvelle playlist' }).first()); await p.waitForTimeout(500);
  await rows.nth(9).dragTo(p.locator('.sb-nav button', { hasText: 'Favoris' })); await p.waitForTimeout(500);
  console.log('5 dépôts', await p.evaluate(() => { const s = window.__echoDebug.getState(); return JSON.stringify({ mine: s.mine.map(m => [m.title, m.tracks.length]), favs: s.favorites.length, toast: s.toast && s.toast.text }); }));
  // 4) tri
  const first = () => p.locator('.list.table .track .tt b').first().textContent();
  const a = await first(); await p.click('.list-head .h-title'); await p.waitForTimeout(300); const b2 = await first(); await p.click('.list-head .h-title'); await p.waitForTimeout(300); const c = await first();
  console.log('6 tri', [a, b2, c]); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/v3-sort.png' });
  // 5) grand lecteur aller-retour + mode léger
  await p.click('.pb-cover'); await p.waitForTimeout(900); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/v3-player.png' }); await p.click('.pb-cover'); await p.waitForTimeout(900);
  await p.evaluate(() => window.__echoDebug.setState({ light: true })); await p.waitForTimeout(400); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/v3-lite.png' });
  await p.evaluate(() => window.__log.splice(0)); await p.keyboard.press('Control+ArrowRight'); await p.waitForTimeout(3000); console.log('7 mode léger : pas de préchargement', await st());
  await p.evaluate(() => window.__echoDebug.setState({ light: false, mine: [] }));
  console.log('errs', errs); await b.close();
})();
