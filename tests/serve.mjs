// Minimal static server for tests, behaving like Cloudflare Pages: /path/ -> /path/index.html, 404.html for misses.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';

const root = new URL('../dist/', import.meta.url).pathname;
const port = Number(process.argv[2] ?? 4322);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain', '.scl': 'text/plain', '.tun': 'text/plain', '.wasm': 'application/wasm', '.pf_meta': 'application/octet-stream' };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = join(root, decodeURIComponent(url.pathname));
  try {
    const s = await stat(p);
    if (s.isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        res.writeHead(308, { location: url.pathname + '/' + url.search });
        return res.end();
      }
      p = join(p, 'index.html');
    }
    const body = await readFile(p);
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    try {
      const body = await readFile(join(root, '404.html'));
      res.writeHead(404, { 'content-type': types['.html'] });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  }
}).listen(port, () => console.log(`serving dist on ${port}`));
