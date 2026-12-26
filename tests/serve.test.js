import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createDashboardServer, contentType, resolvePath, isSafePath } from '../serve.js';

const DASHBOARD_DIR = path.resolve('dashboard');

test('root and assets resolve inside the dashboard folder', () => {
  assert.equal(resolvePath('/'), path.join(DASHBOARD_DIR, 'index.html'));
  assert.equal(resolvePath('/styles.css'), path.join(DASHBOARD_DIR, 'styles.css'));
  assert.equal(resolvePath('/app.js'), path.join(DASHBOARD_DIR, 'app.js'));
});

test('paths outside the dashboard folder are rejected', () => {
  assert.equal(isSafePath('/../FILE_GUIDE.md'), false);
  assert.equal(resolvePath('/../FILE_GUIDE.md'), null);
  assert.equal(isSafePath('/../../FILE_GUIDE.md'), false);
});

test('known extensions map to browser MIME types', () => {
  assert.equal(contentType('.html'), 'text/html; charset=utf-8');
  assert.equal(contentType('.css'), 'text/css; charset=utf-8');
  assert.equal(contentType('.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('.svg'), 'image/svg+xml');
  assert.equal(contentType('.png'), 'image/png');
  assert.equal(contentType('.xyz'), 'application/octet-stream');
});

function request(port, requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: requestPath }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
  });
}

test('server serves the dashboard with no-store and blocks traversal', async () => {
  const server = createDashboardServer(DASHBOARD_DIR);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const root = await request(port, '/');
    assert.equal(root.status, 200);
    assert.match(root.headers['content-type'], /text\/html/);
    assert.match(root.headers['cache-control'], /no-store/);
    assert.match(root.body, /lang="ar" dir="rtl"/);

    const script = await request(port, '/app.js');
    assert.equal(script.status, 200);
    assert.match(script.headers['content-type'], /text\/javascript/);

    const traversal = await request(port, '/../FILE_GUIDE.md');
    assert.equal(traversal.status, 403);

    const missing = await request(port, '/missing.js');
    assert.equal(missing.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
