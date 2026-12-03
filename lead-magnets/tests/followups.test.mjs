import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, createApp, MAGNETS } from '../server.mjs';

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'bk-prelaunch-followups-'));
  const store = createStore(join(dir, 'test.sqlite'));
  return { store, cleanup: () => { store.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test('a new signup creates exactly 3 prepared followups for that email + magnet', () => {
  const { store, cleanup } = tempStore();
  const r = store.addSignup({ name: 'Jane Alvarez', email: 'Jane@Example.com', magnet: 'health-check' });
  assert.equal(r.ok, true);
  assert.equal(r.duplicate, false);
  assert.equal(store.countSignups(), 1);
  assert.equal(store.countFollowups(), 3);

  const followups = store.listFollowups();
  assert.equal(followups.length, 3);
  assert.deepEqual(followups.map((f) => f.step), [0, 1, 2]);
  assert.deepEqual(followups.map((f) => f.due_day), [0, 3, 7]);
  for (const f of followups) {
    assert.equal(f.signup_id, r.signup.id);
    assert.equal(f.email, 'jane@example.com'); // normalized like the signup
    assert.equal(f.magnet, 'health-check');
    assert.equal(f.channel, 'email');
    assert.equal(f.status, 'prepared');
    assert.equal(f.mode, 'prepare_and_queue');
    assert.equal(f.would_send, 1);
    assert.ok(f.subject.length > 0, 'subject is drafted');
    assert.ok(f.body.length > 0, 'body is drafted');
    assert.ok(!Number.isNaN(Date.parse(f.created_at)), 'created_at is a timestamp');
  }
  // Copy references the magnet's display name and the live-list promise.
  assert.match(followups[0].subject, /Bookkeeping Health Check/);
  assert.match(followups[0].body, /open now/i);
  assert.doesNotMatch(followups[0].body, /pre-launch|coming soon/i);
  assert.equal(MAGNETS['health-check'], 'Bookkeeping Health Check (Clarifier scorecard quiz)');
  cleanup();
});

test('a duplicate signup creates no additional followups', () => {
  const { store, cleanup } = tempStore();
  store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'diy-cost' });
  assert.equal(store.countFollowups(), 3);
  const r2 = store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'diy-cost' });
  assert.equal(r2.ok, true);
  assert.equal(r2.duplicate, true);
  assert.equal(store.countSignups(), 1);
  assert.equal(store.countFollowups(), 3, 'no second sequence for a duplicate');
  cleanup();
});

test('a rejected signup queues no followups, and a second magnet queues its own sequence', () => {
  const { store, cleanup } = tempStore();
  assert.equal(store.addSignup({ name: 'X', email: 'not-an-email', magnet: 'health-check' }).ok, false);
  assert.equal(store.addSignup({ name: 'X', email: 'x@example.com', magnet: 'nope' }).ok, false);
  assert.equal(store.countFollowups(), 0);

  store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'health-check' });
  store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'close-checklist' });
  assert.equal(store.countSignups(), 2);
  assert.equal(store.countFollowups(), 6);
  cleanup();
});

test('no followup is ever in sent state — prepare-and-queue only', () => {
  const { store, cleanup } = tempStore();
  for (const magnet of Object.keys(MAGNETS)) {
    store.addSignup({ name: 'T', email: `t-${magnet}@example.com`, magnet });
  }
  const followups = store.listFollowups();
  assert.equal(followups.length, Object.keys(MAGNETS).length * 3);
  assert.equal(followups.filter((f) => f.status === 'sent').length, 0);
  assert.ok(followups.every((f) => f.status === 'prepared'));
  assert.ok(followups.every((f) => f.mode === 'prepare_and_queue'));
  cleanup();
});

// --- HTTP surface -----------------------------------------------------------

let server, base, dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bk-prelaunch-followups-http-'));
  const store = createStore(join(dir, 'http.sqlite'));
  server = createApp(store);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(dir, { recursive: true, force: true });
});

test('E2E: POST a signup, GET /api/followups returns its 3 queued touches', async () => {
  const post = await fetch(`${base}/api/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Queue Owner', email: 'queue-owner@example.com', magnet: 'close-checklist' }),
  });
  assert.equal(post.status, 200);
  assert.equal((await post.json()).ok, true);

  const get = await fetch(`${base}/api/followups`);
  assert.equal(get.status, 200);
  const { ok, followups } = await get.json();
  assert.equal(ok, true);
  const mine = followups.filter((f) => f.email === 'queue-owner@example.com');
  assert.equal(mine.length, 3);
  assert.deepEqual(mine.map((f) => f.due_day), [0, 3, 7]);
  assert.ok(mine.every((f) => f.magnet === 'close-checklist'));
  assert.ok(mine.every((f) => f.status === 'prepared'));
  assert.ok(mine.every((f) => f.status !== 'sent'));

  // The signup itself is in the store, and health counts both tables.
  const { signups } = await (await fetch(`${base}/api/signups`)).json();
  assert.ok(signups.some((s) => s.email === 'queue-owner@example.com' && s.magnet === 'close-checklist'));
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.signups, signups.length);
  assert.equal(health.followups, followups.length);
});

test('E2E: a duplicate POST over HTTP queues no extra followups', async () => {
  const beforeRes = await (await fetch(`${base}/api/followups`)).json();
  const post = await fetch(`${base}/api/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Queue Owner', email: 'queue-owner@example.com', magnet: 'close-checklist' }),
  });
  assert.equal(post.status, 200);
  assert.equal((await post.json()).duplicate, true);
  const afterRes = await (await fetch(`${base}/api/followups`)).json();
  assert.equal(afterRes.followups.length, beforeRes.followups.length);
});
