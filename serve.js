import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DASHBOARD_DIR = path.dirname(fileURLToPath(import.meta.url));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function decodePath(urlPath) {
  try {
    return decodeURIComponent(String(urlPath ?? '/').split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
}

function insideRoot(filePath, root) {
  const normalizedRoot = path.resolve(root);
  const prefix = normalizedRoot.endsWith(path.sep) ? normalizedRoot : `${normalizedRoot}${path.sep}`;
  return filePath === normalizedRoot || filePath.startsWith(prefix);
}

export function isSafePath(urlPath, root = DASHBOARD_DIR) {
  const decoded = decodePath(urlPath);
  if (decoded === null || decoded.includes('\0')) return false;
  return insideRoot(path.resolve(root, decoded.replace(/^\/+/, '')), root);
}

export function resolvePath(urlPath, root = DASHBOARD_DIR) {
  if (!isSafePath(urlPath, root)) return null;
  const decoded = decodePath(urlPath).replace(/^\/+/, '');
  return path.resolve(root, decoded === '' ? 'index.html' : decoded);
}

export function contentType(filePath) {
  const name = String(filePath ?? '');
  const extension = name.startsWith('.') ? name : path.extname(name);
  return MIME_TYPES[extension.toLowerCase()] ?? 'application/octet-stream';
}

export function createDashboardServer(root = DASHBOARD_DIR) {
  return http.createServer((request, response) => {
    const urlPath = request.url ?? '/';
    let filePath = resolvePath(urlPath, root);
    if (filePath === null) {
      response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end('Forbidden');
      return;
    }
    if (path.extname(filePath) === '') filePath = path.join(root, 'index.html');

    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Not found');
        return;
      }
      response.writeHead(200, {
        'Content-Type': contentType(filePath),
        'Cache-Control': 'no-store',
      });
      response.end(data);
    });
  });
}

export function startServer(port = 3000, host = '127.0.0.1') {
  const server = createDashboardServer();
  server.listen(port, host, () => {
    console.log(`Solar Monitor dashboard: http://${host}:${port}/`);
  });
  return server;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT ?? 3000);
  startServer(port);
}
