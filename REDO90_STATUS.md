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

## Per-locale results

(eng-left = non-protected keys still byte-identical to English; all are
documented keeps: brands Mind at Ease Solutions/Books/Stripe/Plaid,
DataClean/Pip/Empire tokens, loanwords, autonyms, code/file/env tokens,
emails, URLs, numbers, currency, phone patterns, STOP.)

| locale | translation | pip | voice | drafts (new+old) | eng-left | notes |
|---|---|---|---|---|---|---|
| port: 85 locales from ref (1629 keys, verified identical) | … | … | … | … | … | … |

## Out of scope (follow-up, not this pass)

- `lead-magnets/`, `delete-data.html`, other static HTML on upstream.
- `ru` live translations exist in the port (as in bk-latest); the protected
  notice stays English per project rule.
