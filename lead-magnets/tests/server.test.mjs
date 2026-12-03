import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, createApp } from '../server.mjs';

let server, base, dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bk-prelaunch-http-'));
  const store = createStore(join(dir, 'http.sqlite'));
  server = createApp(store);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(dir, { recursive: true, force: true });
});

test('E2E: POST a signup, read it back from the store over HTTP', async () => {
  const post = await fetch(`${base}/api/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Test Owner', email: 'test-owner@example.com', magnet: 'close-checklist', source: '/close-checklist.html' }),
  });
  assert.equal(post.status, 200);
  const posted = await post.json();
  assert.equal(posted.ok, true);
  assert.equal(posted.duplicate, false);

  const get = await fetch(`${base}/api/signups`);
  assert.equal(get.status, 200);
  const { signups } = await get.json();
  const row = signups.find((s) => s.email === 'test-owner@example.com');
  assert.ok(row, 'signup is readable from the store');
  assert.equal(row.name, 'Test Owner');
  assert.equal(row.magnet, 'close-checklist');
  assert.ok(!Number.isNaN(Date.parse(row.created_at)));
});

test('E2E: bad email gets a 400 and stores nothing', async () => {
  const post = await fetch(`${base}/api/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Bad', email: 'nope', magnet: 'diy-cost' }),
  });
  assert.equal(post.status, 400);
  const { signups } = await (await fetch(`${base}/api/signups`)).json();
  assert.equal(signups.filter((s) => s.name === 'Bad').length, 0);
});

test('pages serve: hub and all three magnets return 200 with the live framing', async () => {
  for (const path of ['/', '/health-check.html', '/close-checklist.html', '/diy-cost.html']) {
    const res = await fetch(`${base}${path}`);
    assert.equal(res.status, 200, path);
    const html = await res.text();
    assert.match(html, /Now open/i, `${path} says Now open`);
    assert.doesNotMatch(html, /Coming soon|pre-launch/i, `${path} carries no pre-launch framing`);
  }
});

test('partner door serves with framing and takes a partner signup into the same store', async () => {
  const res = await fetch(`${base}/for-bookkeepers.html`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Now open/i);
  assert.match(html, /Join the partner list/i);
  assert.doesNotMatch(html, /Coming soon|pre-launch/i);
  assert.match(html, /4th paying referral/i, 'settled referral terms are on the door');

  const post = await fetch(`${base}/api/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Pat Bookkeeper', email: 'pat@firmbooks.example.com',
      magnet: 'partner-door', source: 'firm: Firm Books LLC',
    }),
  });
  assert.equal(post.status, 200);
  const { signups } = await (await fetch(`${base}/api/signups`)).json();
  const row = signups.find((s) => s.email === 'pat@firmbooks.example.com');
  assert.ok(row, 'partner signup is in the one store');
  assert.equal(row.magnet, 'partner-door');
  assert.equal(row.source, 'firm: Firm Books LLC');
});

test('market-door and platform magnet ids are accepted by the one store', async () => {
  for (const magnet of ['door-en-us', 'door-en-gb', 'door-en-ca', 'door-fr-ca', 'door-en-ie', 'door-en-au', 'door-en-nz', 'product-hunt-ship', 'play-prereg']) {
    const post = await fetch(`${base}/api/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Door Test', email: `door-${magnet}@example.com`, magnet }),
    });
    assert.equal(post.status, 200, magnet);
    const out = await post.json();
    assert.equal(out.ok, true, magnet);
  }
});
