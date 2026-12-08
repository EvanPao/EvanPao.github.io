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
  const st = () => p.evaluate(() => { const s = window.__echoDebug.getState(); const l = window.__log.splice(0); return JSON.stringify({ i: s.index, id: s.queue[s.index].slice(0, 4), playing: s.playing, audible: window.__aud() }) + '\n   ' + l.join(' | '); });
  await p.goto('http://localhost:4399/'); await p.waitForFunction(() => window.__echoDebug.getState().playlists.length > 0, null, { timeout: 30000 });
  await p.addStyleTag({ content: '.scancard{display:none!important}' });
  const s0 = await p.evaluate(() => { const s = window.__echoDebug.getState(); const pl = s.playlists[1]; return pl.tracks.slice(0, 5).map(t => t.id); });
  // lance la playlist à partir du 1er son
  await p.evaluate(() => window.__echoDebug.setState({ view: { name: 'playlist', id: window.__echoDebug.getState().playlists[1].id } }));
  await p.waitForTimeout(600);
  await p.locator('.list .track-main').first().click(); await p.waitForTimeout(1200);
  console.log('1 lecture', await st());
  // je n'aime pas le son en cours depuis la barre de lecture
  await p.locator('.iconbtn.dislike').first().click(); await p.waitForTimeout(1200);
  const r = await p.evaluate((ids) => { const s = window.__echoDebug.getState(); return { disliked: Object.keys(s.disliked).map(x => x.slice(0, 4)), cur: s.queue[s.index].slice(0, 4), toast: document.querySelector('.toast')?.textContent }; }, s0);
  console.log('2 dislike', JSON.stringify(r));
  // le son détesté est grisé dans la liste
  console.log('3 grisé', await p.locator('.track.disliked').count(), await p.locator('.track.disliked .track-sub, .track.disliked small').first().textContent().catch(() => '?'));
  // précédent ne revient pas dessus
  await p.locator('.playbar [aria-label="Précédent"], .playbar button[title="Précédent"]').first().click().catch(() => {}); await p.waitForTimeout(1200);
  console.log('4 précédent', await st());
  // réglages
  await p.evaluate(() => window.__echoDebug.setState({ view: { name: 'settings' } })); await p.waitForTimeout(600);
  const b2 = p.locator('button', { hasText: 'Sons que tu n' }); console.log('5 réglages', await b2.textContent());
  await b2.click(); await p.waitForTimeout(300); await b2.scrollIntoViewIfNeeded(); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/dl-set.png' });
  await p.locator('.disliked-set button', { hasText: 'Retirer' }).first().click(); await p.waitForTimeout(300);
  console.log('6 retiré', await p.evaluate(() => Object.keys(window.__echoDebug.getState().disliked).length));
  await b.close();
})();
