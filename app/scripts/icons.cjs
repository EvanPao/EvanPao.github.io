// Génère les icônes PNG de l'app à partir de public/icons/icon.svg
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../public/icons/icon.svg'), 'utf8');
  const b = await chromium.launch(); const p = await b.newPage();
  const shot = async (size, file, pad = 0, bg = 'transparent') => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:${bg}"><div style="width:${size}px;height:${size}px;display:grid;place-items:center">
      <div style="width:${size - pad * 2}px;height:${size - pad * 2}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div></body></html>`);
    await p.screenshot({ path: path.join(__dirname, '../public/icons', file), omitBackground: bg === 'transparent' });
  };
  await shot(192, 'icon-192.png'); await shot(512, 'icon-512.png'); await shot(180, 'apple-touch-icon.png', 0, '#0b0a0e');
  await shot(512, 'icon-maskable-512.png', 60, '#0b0a0e'); await shot(256, 'icon-256.png'); await shot(1024, 'icon-1024.png');
  await b.close();
})();
