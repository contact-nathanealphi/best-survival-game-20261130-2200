// Serves game/ on http://localhost:8080 for local play-testing.
//   node serve.ts
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const GAME = resolve(join(import.meta.dirname ?? '.', 'game'));
const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  if (p === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (p.endsWith('/')) p += 'index.html';
  const file = resolve(join(GAME, p));
  if (!file.startsWith(GAME + sep) || !existsSync(file)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});

server.listen(8080, '127.0.0.1', () => {
  console.log('Emberholt at http://127.0.0.1:8080/');
});
