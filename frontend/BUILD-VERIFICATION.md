# Reproducing the frontend build

Run these commands from `frontend/` for a local build with a local API.

```sh
npm ci
ALLOW_LOCAL_BACKEND=1 REACT_APP_BACKEND_URL=http://127.0.0.1:18683 GENERATE_SOURCEMAP=false npm run build
```

The local URL and override apply only to this test. The repository's npm build path uses package-lock.json. The frontend .npmrc records the legacy peer resolution already described in MOBILE.md. This keeps the existing React 19 and date-fns 4 versions while react-day-picker 8 declares older peer ranges. It does not resolve upstream peer compatibility. Revisit the setting when those dependencies change.

## Verification on Node 24.24.0 and npm 11.21.3

On parent `a48e2e6563d810abadd4146909b76d7a6036088b`, npm ci failed with ERESOLVE. Using the documented peer mode exposed four missing lock entries and failed with EUSAGE. Running `npm install --package-lock-only --ignore-scripts` with the checked-in frontend setting added @stripe/react-stripe-js 7.1.0, @stripe/stripe-js 10.5.1, canvas-confetti 1.9.4 and lottie-web 5.13.0. All 1,561 existing package records stayed identical. The manifest and its Yarn metadata were unchanged.

Two clean directories passed npm ci and the production build with existing warnings. The first disabled dependency scripts. The second used npm defaults for scripts and also checked that npm install --ignore-scripts left the lock unchanged. All 57 output files matched byte for byte. The lockfile SHA-256 was `fba805a27bd6ffbf24f1cc8160cb0cd6ba3077a1eea87247bea36093784cf5c0`.

Chromium exercised the first build with local FastAPI and MongoDB 7.0.14. The Tax, Expenses and CPA reports kept the fictional 2026 legacy payment, 2027 mixed payments and backup withholding in manual review. Only the ordinary 2027 control appeared as a recipient. The original payment documents were unchanged, and a separate $1 backup-withholding payment persisted after reload. No production deployment or live filing was tested.
