# REDO90 — 90-locale catch-up to Groundwork standard (branch `i18n-90`)

## Starting HEAD

- Branch `i18n-90` from `main` at `c118058` (clean tree).
- Stay on `i18n-90`. Local commits only — never push, force-push, merge to
  `main`, open a PR, deploy, or spend money. Batch commits after each locale
  group. No unrelated files.
- Reference (READ-ONLY): `/workspace/bk-latest` branch `i18n-21-languages`
  (HEAD `a003601`, based on OLD main `4855525`); local ref of it here as
  `bk-latest-i18n-21-ref` (b4249b0, 2973adb, a003601). Ported by checkout,
  never by merging main-related histories; no merge commits to main.
- `ru` notice rule: every `protected-<lang>.json` keeps `_meta.notice`
  exactly `Approximate translation from English/Spanish, may not be accurate.`
  (English in every locale file, `ru` included) and `_meta.status` DRAFT.

## The gap (why this pass exists)

- `en/translation.json`: OLD 1,629 keys → now **2,281 keys** (**652 new**,
  no deletions, exact key arithmetic 1629+652=2281).
- Plus `en/pip.json` (**38 keys**) and `en/voice.json` (**16 keys**) — both new
  namespaces since the 90-language work (54 keys, English-only for the 85
  ported locales; the 6 main locales already have full pip/voice parity).
- Main's `i18n.js` registers only 6 locales (en es fr zh-CN hi ar) and merges
  three namespaces per locale (translation + voice + pip).
- es/fr/zh-CN have 2,211 translation keys (missing 70 of 2,281);
  hi/ar have 1,757 (missing 524).

## Per-namespace key counts (main, starting HEAD)

| ns | en | es | fr | zh-CN | hi | ar |
|---|---|---|---|---|---|---|
| translation | 2281 | 2211 | 2211 | 2211 | 1757 | 1757 |
| pip | 38 | 38 | 38 | 38 | 38 | 38 |
| voice | 16 | 16 | 16 | 16 | 16 | 16 |

## New-key list grouped by prefix (652 translation keys)

| count | prefix |
|---|---|
| 160 | cleanupConsole |
| 84 | datacleanApi |
| 75 | datacleanStudio |
| 53 | welcomeGift |
| 38 | datacleanCheckout |
| 37 | datacleanLanding |
| 36 | referral |
| 35 | platformCredentials |
| 26 | payroll |
| 26 | datacleanDemo |
| 25 | passwordreset |
| 22 | guide |
| 21 | household |
| 13 | nav |
| 1 | login |

Full ordered list: `/tmp` scratch `newkeys.json` used during the build
(canonical order = `en` key order; live files keep exact `en` order).

Missing-key fills for the 6 main locales (add ONLY the missing ones):
- es/fr/zh-CN: 70 missing = 40 protected (live keeps English) + 30
  translatable (household 21, datacleanLanding 4, nav 3, datacleanApi 1).
- hi/ar: 524 missing = 87 protected (live keeps English) + 437 translatable.

## The 6 changed English values (DO NOT overwrite translations)

Listed as "English changed after translation, needs refresh" — existing
translations stay untouched; a human approves the refresh.

1. `payroll.deductionsAreComputedAutomaticallyFederalWithholding`
   - OLD: `Deductions are computed automatically: federal withholding % (per-member setting), FICA 7.65%, and booth rent.`
   - NEW: `Deductions are computed with the real 2026 tables: Pub 15-T federal withholding from each employee's W-4, FICA (Social Security cap applied), CA/NY state withholding, standing deductions, and booth rent. A legacy flat-% override, when set on a member, replaces the federal figure and is labeled an estimate.`
2. `payroll.thisAppEstimatesOnly`
   - OLD: `— this app (estimates only)`
   - NEW: `— this app (calculates & tracks; you remit)`
3. `payroll.defaultFederalWithholdingEstimate`
   - OLD: `Default federal withholding % (estimate)`
   - NEW: `Legacy default federal withholding % override (estimate)`
4. `payroll.employerTaxEst`
   - OLD: `Employer payroll tax (est.)`
   - NEW: `Employer payroll taxes`
5. `portalview.payNow`
   - OLD: `Pay now`
   - NEW: `Report payment`
6. `portalview.paymentsAreRecordedImmediatelyAgainstThe`
   - OLD: `Payments are recorded immediately against the invoice.`
   - NEW: `Reported payments count toward the invoice once the shop confirms them.`

## Protected keys

Live files keep these byte-identical English; fluent drafts live only in
`docs/review/protected-<lang>.json` (`{_meta, strings:{key:{en,draft}}}`).
Base list = the 104-key set in `docs/TRANSLATION_PLAN.md` (all 104 verified
still present in current `en`), PLUS the new protected keys below (186).

New protected keys (186): all of `datacleanCheckout` (38),
`platformCredentials` (35), `payroll` (26), `passwordreset` (25);
`datacleanApi` subscription/key/deletion subset (23:
errSubscriptionInactive, errApiKeyMissing, errForbiddenCheckKey,
errNoSecretSet, errRotateFailed, errUnauthorizedBadKey,
errUnknownCheckingKey, usageNote, rateLimitNote, privacyNote, noStoreNote,
retentionNote, deleteWorkspaceData, deleteWorkspaceDataBody,
deleteWorkspaceDataConfirm, rotateKey, rotateKeyBody, newKeyIssued,
keyShownOnce, apiKeysTitle, apiKeysSubtitle, createFirstKey, emptyKeys);
`referral` payout/fair-play subset (13); `welcomeGift` money/tax-estimate
subset (10); `datacleanLanding` pricing/billing/security subset (10: bundleBody, f4Body,
footer, overage, placeholderNote, productDatacleanBody, s1Body, s1Title,
s3Body, testModeNote); `datacleanStudio` key/deletion subset (4:
connectBody, connectTitle, invalidKey, keyMemoryNote);
`cleanupConsole.mergeBody` (1); `guide.unavailableBody` (1, tax/legal
flag for human).

Rule of thumb applied: legal, consent, privacy, money/billing/checkout/
plan/price, tax and payroll-withholding wording, payment and
credentials/security-critical, data-deletion, and crisis/safety text stays
English live. Everything else is translated live.

`es` has no protected drafts by design (source + untouched reference
baseline). All other 89 non-English locales have
`docs/review/protected-<lang>.json`.

## Method

1. Port the finished 85 locales (`translation.json`, OLD 1,629 keys) from
   `bk-latest-i18n-21-ref` by file checkout onto `i18n-90`; existing
   translated strings untouched (verified by parsed flattened-value
   comparison against the ref source files).
2. Main's 6 locales (en es fr zh-CN hi ar) keep their newer files; only the
   missing keys are added (protected → English copy; rest → fresh
   translation). Voice/pip already at parity for the 6.
3. Fresh translation from the English source (Spanish as baseline, French as
   grammar cross-check). Reuse from `bk-latest`/`100k-groundwork`/
   `momoempire`/`brand-hvac` ONLY where the English source is byte-identical
   (measured: 9 overlapping strings, e.g. `Cancel`, `Close`, `Due date`).
   Never copied files blindly. No network, no installs, no external APIs.
4. Registry/tests adapted to main's newer three-namespace `i18n.js`:
   ALL THREE namespaces (translation, voice, pip) registered for every
   locale. 3-letter codes (bho ceb ilo prs yue) work in detection, switcher
   and tests; 2-letter codes and zh/zh-CN unbroken. RTL: ar ur fa he ps
   prs yi.
5. Verification: dependency-free harness (parse all 91 dirs × 3 namespaces,
   key parity vs `en`, key order, placeholders, U+2047 sweep,
   protected byte-identical, per-locale English-identical counts).
   Jest/build run only if they work without installs.

## Per-locale results (final: 2026-12-13, harness PASS)

- 90 of 91 locale dirs hold full key parity: `translation.json` 2,281 keys,
  `pip.json` 38 keys, `voice.json` 16 keys, key order identical to `en`,
  placeholders intact, no U+2047.
- `my` (Burmese) is frozen per bk-latest: `translation.json` keeps the old
  1,629-key set, no `pip.json`/`voice.json`, exempt from parity (verified
  byte-identical to `bk-latest-i18n-21-ref`).
- All 36 remaining locales (az bg bho ca ceb et ff ht hy ilo jv ka kk km ku
  ln lo lt lv mg ml my om prs ps qu rn rw si sm sq ti tw uz wo yi yue zu
  minus my) received the 652 new translation keys + 38 pip + 16 voice in
  per-locale commits on `i18n-90`. Malayalam got a clean fresh pass (no
  Dravidian-script contamination; verified Tamil/Kannada/Telugu/Devanagari
  sweep clean). Lao got a Thai-script → Lao-script normalization pass.
- New protected keys (186) are live-English in all 90 locales (the 5 main
  locales es/fr/zh-CN/hi/ar were corrected from translated fills to English
  live; drafts carry the fluent translations). Old-104 protected keys keep
  main's live values untouched (never overwrite existing strings).
- Protected drafts: 89 locales ship `docs/review/protected-<lang>.json`
  (290 strings = 104 old + 186 new, `_meta.status` DRAFT, exact notice);
  `es` has none by design; `my` keeps its ported file frozen.
- eng-left = non-protected keys still byte-identical to English (documented
  keeps: brands Mind at Ease Solutions/Books/Stripe/Plaid, DataClean/Pip/
  Empire tokens, loanwords, autonyms, code/file/env tokens, emails, URLs,
  numbers, currency, phone patterns, STOP keyword). pip/voice show 0–1
  identical strings each: only `AI scan` (product term) and `Stop` (the STOP
  keyword, byte-exact by rule).

| locale | trans keys | trans eng-ident | nonprot-ident | pip | voice |
|---|---|---|---|---|---|
| am | 2281 | 317 | 131 | 38/0 | 16/0 |
| ar | 2281 | 242 | 56 | 38/0 | 16/0 |
| az | 2281 | 342 | 156 | 38/0 | 16/0 |
| bg | 2281 | 319 | 133 | 38/0 | 16/0 |
| bho | 2281 | 318 | 132 | 38/0 | 16/0 |
| bn | 2281 | 316 | 130 | 38/0 | 16/0 |
| bs | 2281 | 349 | 163 | 38/0 | 16/1 Stop |
| ca | 2281 | 364 | 178 | 38/0 | 16/0 |
| ceb | 2281 | 336 | 150 | 38/1 AIscan | 16/0 |
| cs | 2281 | 325 | 139 | 38/0 | 16/1 Stop |
| da | 2281 | 387 | 201 | 38/0 | 16/1 Stop |
| de | 2281 | 377 | 191 | 38/0 | 16/0 |
| el | 2281 | 326 | 140 | 38/0 | 16/0 |
| es | 2281 | 320 | 134 | 38/0 | 16/0 |
| et | 2281 | 327 | 141 | 38/0 | 16/0 |
| fa | 2281 | 314 | 128 | 38/0 | 16/0 |
| ff | 2281 | 329 | 143 | 38/0 | 16/0 |
| fi | 2281 | 321 | 135 | 38/0 | 16/1 Stop |
| fr | 2281 | 404 | 218 | 38/0 | 16/0 |
| gu | 2281 | 318 | 132 | 38/0 | 16/0 |
| ha | 2281 | 324 | 138 | 38/0 | 16/0 |
| he | 2281 | 318 | 132 | 38/0 | 16/0 |
| hi | 2281 | 245 | 59 | 38/0 | 16/0 |
| hr | 2281 | 347 | 161 | 38/0 | 16/1 Stop |
| ht | 2281 | 346 | 160 | 38/0 | 16/0 |
| hu | 2281 | 326 | 140 | 38/0 | 16/0 |
| hy | 2281 | 318 | 132 | 38/0 | 16/0 |
| id | 2281 | 386 | 200 | 38/0 | 16/0 |
| ig | 2281 | 324 | 138 | 38/0 | 16/0 |
| ilo | 2281 | 343 | 157 | 38/1 AIscan | 16/0 |
| it | 2281 | 343 | 157 | 38/0 | 16/1 Stop |
| ja | 2281 | 318 | 132 | 38/0 | 16/0 |
| jv | 2281 | 384 | 198 | 38/0 | 16/0 |
| ka | 2281 | 318 | 132 | 38/0 | 16/0 |
| kk | 2281 | 319 | 133 | 38/0 | 16/0 |
| km | 2281 | 319 | 133 | 38/0 | 16/0 |
| kn | 2281 | 318 | 132 | 38/0 | 16/0 |
| ko | 2281 | 314 | 128 | 38/0 | 16/0 |
| ku | 2281 | 341 | 155 | 38/0 | 16/0 |
| ln | 2281 | 324 | 138 | 38/0 | 16/0 |
| lo | 2281 | 319 | 133 | 38/0 | 16/0 |
| lt | 2281 | 316 | 130 | 38/0 | 16/0 |
| lv | 2281 | 317 | 131 | 38/0 | 16/0 |
| mg | 2281 | 321 | 135 | 38/0 | 16/0 |
| mk | 2281 | 319 | 133 | 38/0 | 16/0 |
| ml | 2281 | 318 | 132 | 38/0 | 16/0 |
| mr | 2281 | 318 | 132 | 38/0 | 16/0 |
| ms | 2281 | 369 | 183 | 38/0 | 16/0 |
| my | 1629 frozen | — | — | — | — |
| ne | 2281 | 312 | 126 | 38/0 | 16/0 |
| nl | 2281 | 398 | 212 | 38/0 | 16/1 Stop |
| no | 2281 | 370 | 184 | 38/0 | 16/0 |
| om | 2281 | 320 | 134 | 38/0 | 16/0 |
| pa | 2281 | 316 | 130 | 38/0 | 16/0 |
| pl | 2281 | 352 | 166 | 38/0 | 16/1 Stop |
| prs | 2281 | 317 | 131 | 38/0 | 16/0 |
| ps | 2281 | 317 | 131 | 38/0 | 16/0 |
| pt | 2281 | 365 | 179 | 38/0 | 16/0 |
| qu | 2281 | 327 | 141 | 38/0 | 16/0 |
| rn | 2281 | 320 | 134 | 38/0 | 16/0 |
| ro | 2281 | 370 | 184 | 38/0 | 16/1 Stop |
| ru | 2281 | 324 | 138 | 38/0 | 16/0 |
| rw | 2281 | 320 | 134 | 38/0 | 16/0 |
| si | 2281 | 318 | 132 | 38/0 | 16/0 |
| sk | 2281 | 325 | 139 | 38/0 | 16/1 Stop |
| sl | 2281 | 321 | 135 | 38/0 | 16/1 Stop |
| sm | 2281 | 324 | 138 | 38/0 | 16/0 |
| so | 2281 | 326 | 140 | 38/0 | 16/0 |
| sq | 2281 | 340 | 154 | 38/0 | 16/0 |
| sr | 2281 | 352 | 166 | 38/0 | 16/1 Stop |
| sv | 2281 | 372 | 186 | 38/0 | 16/0 |
| sw | 2281 | 323 | 137 | 38/0 | 16/0 |
| ta | 2281 | 318 | 132 | 38/0 | 16/0 |
| te | 2281 | 318 | 132 | 38/0 | 16/0 |
| th | 2281 | 318 | 132 | 38/0 | 16/0 |
| ti | 2281 | 318 | 132 | 38/0 | 16/0 |
| tl | 2281 | 427 | 241 | 38/1 AIscan | 16/0 |
| tr | 2281 | 324 | 138 | 38/0 | 16/0 |
| tw | 2281 | 330 | 144 | 38/1 AIscan | 16/0 |
| uk | 2281 | 324 | 138 | 38/0 | 16/0 |
| ur | 2281 | 314 | 128 | 38/0 | 16/0 |
| uz | 2281 | 329 | 143 | 38/0 | 16/0 |
| vi | 2281 | 327 | 141 | 38/0 | 16/0 |
| wo | 2281 | 327 | 141 | 38/0 | 16/0 |
| yi | 2281 | 323 | 137 | 38/0 | 16/0 |
| yo | 2281 | 322 | 136 | 38/0 | 16/0 |
| yue | 2281 | 317 | 131 | 38/0 | 16/0 |
| zh | 2281 | 316 | 130 | 38/0 | 16/0 |
| zh-CN | 2281 | 302 | 116 | 38/0 | 16/0 |
| zu | 2281 | 317 | 131 | 38/0 | 16/0 |

## Verification (final)

- `python3 tests/i18n-parity.py` → **PASS** (2026-12-13): 91 locale
  dirs × 3 namespaces — key parity, key order, placeholders, U+2047 sweep,
  new-protected byte-identical live, review-draft shape/coverage (es exempt
  by design, my frozen) — plus per-locale English-identical counts above.
- `frontend/src/lib/i18n.js` rewritten: 91-locale three-namespace registry
  (translation+voice+pip merged per locale; `my` translation-only),
  `normalizeLanguage` handles exact codes (incl. 3-letter bho/ceb/ilo/prs/
  yue and zh vs zh-CN), regional fallbacks, legacy zh*→zh-CN; explicit
  `RTL_LANGUAGES` (ar ur fa he ps prs yi); `getActiveLocale` BCP 47 map for
  all locales (`zh*`→zh-CN, `ar`→ar-u-nu-latn Western digits).
- `frontend/src/lib/locales.test.js` (new) and `frontend/src/lib/i18n.test.js`
  updated for the 91-locale registry (detection, 3-letter codes, zh/zh-CN
  split, all-7 RTL, switcher labels).
- Jest/build not runnable here: no `node_modules` in the workspace and package
  installs are forbidden, so `craco test` cannot execute. The dependency-free
  Python harness above is the verification gate and it is green.
- Final push authorized on completion: normal `git push origin i18n-90`
  (no force, no PR, no merge).

## Out of scope (follow-up, not this pass)

- `lead-magnets/`, `delete-data.html`, other static HTML on upstream.
- `ru` live translations exist in the port (as in bk-latest); the protected
  notice stays English per project rule.
