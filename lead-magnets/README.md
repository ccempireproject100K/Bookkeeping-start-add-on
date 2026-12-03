# Bookkeeping Pre-Launch Lead Magnets — STAGING

Owner directive 2026-11-19 ~10:05 CST: bookkeeping goes first; build lead
magnets NOW to start the email list before launch. Every surface says
**"Coming soon"** and the CTA is **"Sign up now for pre-launch"** — no
launch date promised, no prices shown, nothing sold, nothing sent.

## What is here

| Surface | Framework type | File | Magnet id |
|---|---|---|---|
| Pre-launch hub | — (index of the set) | `public/index.html` | `prelaunch-hub` |
| The 2-Minute Bookkeeping Health Check | **Clarifier** (scorecard quiz) | `public/health-check.html` | `health-check` |
| The Month-End Close Checklist | **Shortcut** (done-for-you checklist) | `public/close-checklist.html` | `close-checklist` |
| What Is DIY Bookkeeping Costing You? | **Clarifier** (calculator) | `public/diy-cost.html` | `diy-cost` |
| For Bookkeepers & Accountants (partner door, Route 3) | Partner intake | `public/for-bookkeepers.html` | `partner-door` |

**Also feeding this same store** (built 2026-11-19, marketing routes
playbook): the seven market doors in the bookkeeping tree
(`door-en-us`, `door-en-gb`, `door-en-ca`, `door-fr-ca`, `door-en-ie`,
`door-en-au`, `door-en-nz`), the two switcher pages
(`switcher-quickbooks`, `switcher-xero`), and platform imports
(`product-hunt-ship`, `play-prereg`) — Product Hunt / Play collect
emails on their side; exports import into THIS store under those ids.
This store is the one list of record; no second list exists.

Framework: the house lead-magnet taxonomy (Clarifier / Sampler / Starter /
Shortcut + the five rules) from `../CLARIFIER-SPEC.md` and
`../STARTER-SHORTCUT-SPEC.md`. Copy follows the clarifier lint discipline:
hedged diagnosis language, no guarantees, no urgency/scarcity, no shame.

## Capture — the email list

`server.mjs` (Node, zero dependencies — built-in `http` + `node:sqlite`)
serves the pages and owns the list:

- `POST /api/signup` `{name, email, magnet}` → validated, stored in
  **`data/signups.sqlite`** (name, email, magnet, `created_at`, source page).
  Unique on (email, magnet): a repeat signup reports `duplicate: true`
  instead of double-listing. Honeypot field drops bot posts.
- `GET /api/signups` → read-back/export of the list (staging admin path;
  the server binds `127.0.0.1` unless `HOST` is set on purpose).
- `GET /api/health` → `{ ok, signups: <count> }`.

Run it: `npm start` (port 8420; `PORT`, `HOST`, `SIGNUPS_DB` via env).
Test it: `npm test` — 10 tests: store unit tests + live HTTP round trips
(POST a signup, read it back) + framing checks on the magnet pages, the
partner door, and acceptance of every door/switcher/platform magnet id.

## Proof (2026-11-19)

- Tests: 8/8 pass.
- Live E2E against the real store: POSTed a clearly-labeled test signup
  (`proof-test@example.com`, magnet `health-check`), read it back via
  `/api/signups` AND via a direct SQLite query — all fields present —
  then deleted the test row. The store now stands at 0 rows, ready for
  real signups.
- Screenshots: `proof/` — all four surfaces at desktop (1280) and phone
  (390) widths, plus the health-check result state.

## State / next steps

STAGING ONLY. Not deployed, not linked from any live page, no email sent.
To take it live later: host `server.mjs` (or port the two API routes into
the bookkeeping backend) behind the bookkeeping domain, keep the same
SQLite store file, and the list carries over untouched.
