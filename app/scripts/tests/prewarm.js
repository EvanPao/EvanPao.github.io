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
  await p.waitForSelector('.sb-pl'); await p.click('.sb-pl'); await p.waitForTimeout(500);
  await p.evaluate(() => window.__echoDebug.setState({ blocked: {}, shuffle: false }));
  await p.locator('.track-main').first().click(); await p.waitForTimeout(6000); console.log('1 départ', await st());
  await p.keyboard.press('Control+ArrowRight'); await p.waitForTimeout(150); console.log('2 suivant +150ms', await st());
  await p.waitForTimeout(5000); console.log('3 après 5 s', await st());
  await p.locator('.track-main').nth(6).hover(); await p.waitForTimeout(1500); await p.locator('.track-main').nth(6).click(); await p.waitForTimeout(150); console.log('4 survol+clic +150ms', await st());
  await p.waitForTimeout(4000);
  for (let i = 0; i < 6; i++) { await p.keyboard.press('Control+ArrowRight'); await p.waitForTimeout(120); }
  await p.waitForTimeout(6000); console.log('5 rafale', await st());
  await p.keyboard.press('Space'); await p.waitForTimeout(4000); console.log('6 pause', await st());
  await p.keyboard.press('Space'); await p.waitForTimeout(4000); console.log('7 reprise', await st());
  await b.close();
})();
