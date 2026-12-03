// Bookkeeping lead-magnet signup capture — house-owned store + static host.
//
// Owner directive 2026-11-19: bookkeeping lead magnets ran BEFORE launch
// ("Coming soon" / "Sign up now for pre-launch"). Owner go-live order
// 2026-12-03: the set is LIVE with a live signup CTA — bookkeeping is open.
// No prices and no launch dates on any magnet, ever. The deliverable that
// matters is the email list, so signups land in a durable SQLite store we
// control (data/signups.sqlite) — no third-party form service, no dead
// endpoint.
//
// Zero dependencies: Node's built-in http + node:sqlite only.
// Binds 127.0.0.1 by default (staging). PORT / HOST / SIGNUPS_DB via env.

import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PUBLIC_DIR = join(HERE, 'public');
export const DEFAULT_DB = join(HERE, 'data', 'signups.sqlite');

// The only magnet ids a signup may claim. Anything else is rejected so the
// list stays attributable: every row names the magnet that earned it.
export const MAGNETS = Object.freeze({
  'health-check': 'Bookkeeping Health Check (Clarifier scorecard quiz)',
  'close-checklist': 'Month-End Close Checklist (Shortcut)',
  'diy-cost': 'DIY Bookkeeping Cost Calculator (Clarifier calculator)',
  'prelaunch-hub': 'Bookkeeping free-tools hub',
  // Market doors (Route 1, playbook 2026-11-19): one magnet per market
  // face so the list stays attributable to the face that earned it.
  // Queue order: US (default) → GB → CA (en, fr) → IE → AU → NZ.
  'door-en-us': 'Bookkeeping market door — United States (en-US)',
  'door-en-gb': 'Bookkeeping market door — United Kingdom (en-GB)',
  'door-en-ca': 'Bookkeeping market door — Canada (en-CA)',
  'door-fr-ca': 'Bookkeeping market door — Canada, Québec (fr-CA)',
  'door-en-ie': 'Bookkeeping market door — Ireland (en-IE)',
  'door-en-au': 'Bookkeeping market door — Australia (en-AU)',
  'door-en-nz': 'Bookkeeping market door — New Zealand (en-NZ)',
  // Route 3: the bookkeeper/accountant partner door.
  'partner-door': 'Bookkeeper & accountant partner door (Route 3)',
  // Switcher-intent pages (playbook §5.2; price gate lifted by the owner
  // 2026-11-19 — prices are set: Light $18.99/mo, Medium $39.99/mo,
  // Heavy $99/mo, up to 3 shops, +$21 per extra shop/mo). These are product pages, not magnets, so they carry
  // prices; their pre-launch signups land here like everything else.
  'switcher-quickbooks': 'Switcher page — QuickBooks alternative',
  'switcher-xero': 'Switcher page — Xero alternative',
  // Route 2 platforms: followers collected by the platform itself are
  // imported into THIS store under these ids — the store stays the one
  // list of record; no second list exists anywhere.
  'product-hunt-ship': 'Product Hunt Ship coming-soon page (import)',
  'play-prereg': 'Google Play pre-registration (import)',
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function createStore(dbPath = DEFAULT_DB) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS signups (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      email      TEXT NOT NULL,
      magnet     TEXT NOT NULL,
      created_at TEXT NOT NULL,
      source     TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS signups_email_magnet
      ON signups (email, magnet);
    -- Outreach follow-up queue: PREPARE-AND-QUEUE ONLY. Rows are drafted
    -- sequences (status 'prepared', mode 'prepare_and_queue',
    -- would_send = 1 meaning "would send if a sending lane were ever
    -- connected and approved"). Nothing in this server sends anything;
    -- there is no provider, no key, and no send path.
    CREATE TABLE IF NOT EXISTS followups (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      signup_id  INTEGER,
      email      TEXT,
      magnet     TEXT,
      step       INTEGER,
      channel    TEXT DEFAULT 'email',
      due_day    INTEGER,
      subject    TEXT,
      body       TEXT,
      status     TEXT DEFAULT 'prepared',
      mode       TEXT DEFAULT 'prepare_and_queue',
      would_send INTEGER DEFAULT 1,
      created_at TEXT
    );
  `);
  const insert = db.prepare(
    'INSERT OR IGNORE INTO signups (name, email, magnet, created_at, source) VALUES (?, ?, ?, ?, ?)',
  );
  const byEmailMagnet = db.prepare('SELECT * FROM signups WHERE email = ? AND magnet = ?');
  const all = db.prepare('SELECT * FROM signups ORDER BY id ASC');
  const count = db.prepare('SELECT COUNT(*) AS n FROM signups');
  const insertFollowup = db.prepare(
    'INSERT INTO followups (signup_id, email, magnet, step, channel, due_day, subject, body, status, mode, would_send, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const allFollowups = db.prepare('SELECT * FROM followups ORDER BY id ASC');
  const countFollowupsStmt = db.prepare('SELECT COUNT(*) AS n FROM followups');

  // The 3-touch follow-up sequence prepared for every NEW signup.
  // Copy stays inside the promise the surfaces make: bookkeeping is
  // open now, there is no card and nothing to buy to stay on the list,
  // and the list gets its full report plus the free tools as they are
  // ready. No prices, no offers, no dates.
  function prepareFollowups(signup) {
    const magnetName = MAGNETS[signup.magnet];
    const touches = [
      {
        step: 0,
        due_day: 0,
        subject: `You're on the list — ${magnetName}`,
        body:
          `Thanks for signing up. You're on the list for ${magnetName}.\n\n` +
          `Our bookkeeping service is open now — no card, nothing to buy to stay on this list. ` +
          `We'll send your full report and the new free tools as they're ready. That's the promise, and we'll keep it.`,
      },
      {
        step: 1,
        due_day: 3,
        subject: `A quick note on ${magnetName}`,
        body:
          `A short follow-up: you signed up through ${magnetName}, and you're on the list.\n\n` +
          `Nothing is needed from you. Your full report and the free tools land in your inbox as they're ready.`,
      },
      {
        step: 2,
        due_day: 7,
        subject: `Your report and tools — that's the deal`,
        body:
          `Checking in once more: your signup for ${magnetName} is on file.\n\n` +
          `We said we'd send the full report and the free tools as they're ready, and that's still the plan — no card, nothing to buy to stay on the list.`,
      },
    ];
    const createdAt = new Date().toISOString();
    for (const t of touches) {
      insertFollowup.run(
        signup.id, signup.email, signup.magnet, t.step, 'email', t.due_day,
        t.subject, t.body, 'prepared', 'prepare_and_queue', 1, createdAt,
      );
    }
  }

  return {
    db,
    /** Validate + store one signup. Returns { ok, duplicate?, signup? , error? }. */
    addSignup({ name, email, magnet, source = null } = {}) {
      const cleanName = String(name ?? '').trim().slice(0, 120);
      const cleanEmail = String(email ?? '').trim().toLowerCase().slice(0, 254);
      const cleanMagnet = String(magnet ?? '').trim();
      if (!cleanName) return { ok: false, error: 'name_required' };
      if (!EMAIL_RE.test(cleanEmail)) return { ok: false, error: 'email_invalid' };
      if (!Object.hasOwn(MAGNETS, cleanMagnet)) return { ok: false, error: 'magnet_unknown' };
      const createdAt = new Date().toISOString();
      const res = insert.run(cleanName, cleanEmail, cleanMagnet, createdAt, source);
      const row = byEmailMagnet.get(cleanEmail, cleanMagnet);
      // A NEW signup gets its prepared follow-up sequence queued.
      // A duplicate inserts no row, so it queues no second sequence.
      if (res.changes > 0) prepareFollowups(row);
      return { ok: true, duplicate: res.changes === 0, signup: row };
    },
    listSignups() {
      return all.all();
    },
    countSignups() {
      return count.get().n;
    },
    listFollowups() {
      return allFollowups.all();
    },
    countFollowups() {
      return countFollowupsStmt.get().n;
    },
    close() {
      db.close();
    },
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error('body_too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createApp(store) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');

      if (url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, signups: store.countSignups(), followups: store.countFollowups() });
      }

      if (url.pathname === '/api/signup' && req.method === 'POST') {
        let payload;
        try {
          payload = JSON.parse(await readBody(req));
        } catch {
          return sendJson(res, 400, { ok: false, error: 'bad_json' });
        }
        // Honeypot: real people never see or fill this field.
        if (payload.company_website) return sendJson(res, 200, { ok: true, duplicate: false });
        const result = store.addSignup({
          name: payload.name,
          email: payload.email,
          magnet: payload.magnet,
          source: typeof payload.source === 'string' ? payload.source.slice(0, 200) : null,
        });
        if (!result.ok) return sendJson(res, 400, { ok: false, error: result.error });
        return sendJson(res, 200, { ok: true, duplicate: result.duplicate });
      }

      // Staging admin read-back (the proof/export path). Local-only server:
      // it binds 127.0.0.1 unless HOST is deliberately set.
      if (url.pathname === '/api/signups' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, signups: store.listSignups() });
      }

      // Staging read-back of the prepared follow-up queue (prepare-and-
      // queue only — these rows are drafts, nothing here sends).
      if (url.pathname === '/api/followups' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, followups: store.listFollowups() });
      }

      if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'method' });

      // Static pages.
      let rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      rel = normalize(rel).replace(/^(\.\.[/\\])+/, '');
      const filePath = join(PUBLIC_DIR, rel);
      if (!filePath.startsWith(PUBLIC_DIR) || !existsSync(filePath)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        return res.end('Not found');
      }
      const body = await readFile(filePath);
      res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
      return res.end(body);
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: String(err?.message ?? err) });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const store = createStore(process.env.SIGNUPS_DB || DEFAULT_DB);
  const app = createApp(store);
  const port = Number(process.env.PORT || 8420);
  const host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => {
    console.log(`bookkeeping-prelaunch: http://${host}:${port}  db=${process.env.SIGNUPS_DB || DEFAULT_DB}`);
  });
}
