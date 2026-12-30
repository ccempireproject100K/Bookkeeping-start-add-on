# Mileage year boundary

Run from a clean, disposable repository checkout with no service credentials or
.env files. Use a machine with local loopback ports 18776–18778 available.
The test starts its own MongoDB instance, API and static site. It creates a
fictional no-card workspace, then removes the temporary database on exit.
It uses the complete frontend build and backend server. No mocked routes,
components or database adapters are needed.

## Local setup

Tested with Python 3.12.16, Node 24.24.0, npm 11.21.3, MongoDB Community
7.0.14 and Chromium 131.0.6778.0 on Linux. Put mongod on PATH or export
MONGOD with its absolute path. Export CHROMIUM with the absolute path of
a local Chromium executable or run python -m playwright install chromium
in the activated environment to use Playwright's bundled version.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt playwright==1.66.1
python -m pip check
(cd tax-engine && npm ci --include=dev && npm run build)
(cd frontend && npm install --legacy-peer-deps && \
  ALLOW_LOCAL_BACKEND=1 REACT_APP_BACKEND_URL=http://127.0.0.1:18777 \
  GENERATE_SOURCEMAP=false npm run build)
python tests/mileage_2027_e2e.py
```

Use an isolated build directory. The frontend install can update the lockfile
locally. At 82e78037 the frontend lockfile omitted four dependencies and
react-day-picker 8.10.1 declared an incompatible date-fns peer range.
The build completed with warnings. No dependency changes belong in this fix.

## Expected results

From the dashboard, open Mileage and start with 2026 selected. Enter 100 miles
for December 31, 2026. The saved trip and summary should each show $76.00.
Repeat from 2026 for January 1, 2027. The selector should move to 2027 and
show $76.50 in both places. The original build saved $76.50 but stayed on
2026. Each case checks the actual POST response, stored MongoDB document,
reloaded trip, one-trip annual and monthly totals, and downloaded CSV row.
After a reload the page defaults to the current year, so the test reselects
the trip year when necessary.

The browser allows only the local app and API plus its file downloads. The
API runs with local-only proxy settings and no service keys. The optional
external password check is offline. The initial dashboard health score
logged a separate KeyError for unbalanced_entries during local testing.
That endpoint is outside the assertions here.
