// Development tool (not part of the game): serve game/ over HTTPS with a throwaway certificate, so
// the sandbox's Chromium build (which insists on a secure origin here) can open the game.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:https';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../game', import.meta.url)));
const port = Number(process.env.PORT ?? 8443);
const keyFile = process.env.TLS_KEY ?? '/tmp/key.pem';
const certFile = process.env.TLS_CERT ?? '/tmp/cert.pem';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

createServer({ key: await import('node:fs').then((fs) => fs.readFileSync(keyFile)), cert: (await import('node:fs')).readFileSync(certFile) }, (request, response) => {
  const url = new URL(request.url ?? '/', 'https://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(root, normalize(pathname)));
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  try {
    if (!statSync(file).isFile()) throw new Error('not a file');
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, '0.0.0.0', () => {
  console.log(`secure game/ on https://localhost:${port}`);
});
