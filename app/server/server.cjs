// Petit serveur d'Écho : sert l'application et l'expose sur le réseau local (pour le téléphone).
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { readFeed } = require('./youtube.cjs');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain' };

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address) && !/vbox|vmware|docker|veth|br-|vethernet|wsl/i.test(name)) out.push(a.address);
  }
  return out.sort((a, b) => (/^192\.168\./.test(b) ? 1 : 0) - (/^192\.168\./.test(a) ? 1 : 0));
}

function start({ dir, port = 4321, host = '0.0.0.0', tries = 10 } = {}) {
  const feedCache = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname === '/api/info') {
        const p = server.address().port;
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        return res.end(JSON.stringify({ urls: lanAddresses().map((a) => `http://${a}:${p}`), port: p }));
      }
      if (url.pathname === '/api/feed') {
        const list = (url.searchParams.get('list') || '').replace(/[^A-Za-z0-9_-]/g, '');
        if (!list) { res.writeHead(400); return res.end('{}'); }
        let f = feedCache.get(list);
        if (!f || Date.now() - f.at > 3600e3) { f = { at: Date.now(), data: await readFeed(list) }; feedCache.set(list, f); }
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(f.data));
      }
      let file = path.normalize(path.join(dir, decodeURIComponent(url.pathname)));
      if (!file.startsWith(path.normalize(dir))) { res.writeHead(403); return res.end(); }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, 'index.html');
      const ext = path.extname(file);
      const immutable = file.includes(`${path.sep}assets${path.sep}`);
      res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e && e.message)); }
  });
  return new Promise((resolve, reject) => {
    let p = port;
    const tryListen = () => server.listen(p, host);
    server.on('error', (e) => { if (e.code === 'EADDRINUSE' && p < port + tries) { p++; tryListen(); } else reject(e); });
    server.on('listening', () => resolve({ server, port: server.address().port, lan: lanAddresses().map((a) => `http://${a}:${server.address().port}`) }));
    tryListen();
  });
}

module.exports = { start, lanAddresses };

if (require.main === module) {
  const dir = path.join(__dirname, '..', 'dist');
  start({ dir, port: +(process.env.PORT || 4321) }).then(({ port, lan }) => {
    console.log(`Écho est lancé : http://localhost:${port}`);
    for (const u of lan) console.log(`Sur ton téléphone (même Wi-Fi) : ${u}`);
  });
}
