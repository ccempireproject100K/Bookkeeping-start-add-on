import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, MAGNETS } from '../server.mjs';

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'bk-prelaunch-'));
  const store = createStore(join(dir, 'test.sqlite'));
  return { store, cleanup: () => { store.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test('signup is stored with name, email, magnet and timestamp', () => {
  const { store, cleanup } = tempStore();
  const r = store.addSignup({ name: 'Jane Alvarez', email: 'Jane@Example.com', magnet: 'health-check' });
  assert.equal(r.ok, true);
  assert.equal(r.duplicate, false);
  assert.equal(r.signup.name, 'Jane Alvarez');
  assert.equal(r.signup.email, 'jane@example.com'); // normalized
  assert.equal(r.signup.magnet, 'health-check');
  assert.ok(!Number.isNaN(Date.parse(r.signup.created_at)), 'created_at is a timestamp');
  assert.equal(store.countSignups(), 1);
  cleanup();
});

test('same email + same magnet dedupes instead of double-listing', () => {
  const { store, cleanup } = tempStore();
  store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'diy-cost' });
  const r2 = store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'diy-cost' });
  assert.equal(r2.ok, true);
  assert.equal(r2.duplicate, true);
  assert.equal(store.countSignups(), 1);
  cleanup();
});

test('same email may join from more than one magnet', () => {
  const { store, cleanup } = tempStore();
  store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'health-check' });
  const r = store.addSignup({ name: 'Jane', email: 'jane@example.com', magnet: 'close-checklist' });
  assert.equal(r.duplicate, false);
  assert.equal(store.countSignups(), 2);
  cleanup();
});

test('invalid email and unknown magnet are rejected, nothing stored', () => {
  const { store, cleanup } = tempStore();
  assert.equal(store.addSignup({ name: 'X', email: 'not-an-email', magnet: 'health-check' }).error, 'email_invalid');
  assert.equal(store.addSignup({ name: 'X', email: 'x@example.com', magnet: 'nope' }).error, 'magnet_unknown');
  assert.equal(store.addSignup({ name: '', email: 'x@example.com', magnet: 'health-check' }).error, 'name_required');
  assert.equal(store.countSignups(), 0);
  cleanup();
});

test('every magnet id in the allowlist is accepted', () => {
  const { store, cleanup } = tempStore();
  for (const magnet of Object.keys(MAGNETS)) {
    const r = store.addSignup({ name: 'T', email: `t-${magnet}@example.com`, magnet });
    assert.equal(r.ok, true, magnet);
  }
  assert.equal(store.countSignups(), Object.keys(MAGNETS).length);
  cleanup();
});
