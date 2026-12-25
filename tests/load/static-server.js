/**
 * Lightweight, non-blocking, zero-log Node.js static HTTP server for load testing florra/web/.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const WEB_DIR = path.resolve(__dirname, '..', '..', 'web');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

// Preload HTML files in memory so load benchmarks measure real HTTP concurrency instead of disk I/O
const cache = new Map();
if (fs.existsSync(WEB_DIR)) {
  for (const name of fs.readdirSync(WEB_DIR)) {
    const full = path.join(WEB_DIR, name);
    if (fs.statSync(full).isFile() && (name.endsWith('.html') || name.endsWith('.css') || name.endsWith('.js'))) {
      cache.set('/' + name, {
        body: fs.readFileSync(full),
        type: MIME[path.extname(name).toLowerCase()] || 'application/octet-stream'
      });
    }
  }
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const key = urlPath === '/' ? '/index.html' : urlPath;

  const cached = cache.get(key);
  if (cached) {
    res.writeHead(200, { 'Content-Type': cached.type, 'Content-Length': cached.body.length });
    res.end(cached.body);
    return;
  }

  const safePath = path.normalize(path.join(WEB_DIR, key));
  if (!safePath.startsWith(WEB_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  const type = MIME[path.extname(safePath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type });
  fs.createReadStream(safePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Florra static server listening on http://${HOST}:${PORT} (${cache.size} cached assets)`);
});
