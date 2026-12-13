#!/usr/bin/env python3
"""
i18n 90-locale verification harness (dependency-free: stdlib only).

Checks, for every locale dir under frontend/src/locales:
  translation.json / pip.json / voice.json
  - file existence (except my, which ships translation.json only, frozen)
  - well-formed JSON objects
  - full key parity with en (no missing, no orphans)
  - key ORDER identical to en
  - {{...}} placeholder sets identical to en
  - no empty / non-string values
  - no U+2047 (HYPHENATION DOT) anywhere
  - protected keys (tests/i18n-protected-keys.json) stay byte-identical
    to English in the LIVE files
  - every non-my locale ships docs/review/protected-<lang>.json with
    _meta.status DRAFT, the exact approximate-translation notice, and a
    draft entry per protected key
Reports English-identical counts per locale per namespace (protected keys
listed separately since they are identical by design).

Burmese (my) follows bk-latest and is frozen: translation.json keeps the
old 1629-key set, no pip.json/voice.json, no parity expectations.

Usage: python3 tests/i18n-parity.py [--locales-dir PATH]
"""
import json
import re
import sys
from pathlib import Path

NAMESPACES = ("translation", "pip", "voice")
PH = re.compile(r"\{\{[^}]+\}\}")
U2047 = "⁤"
NOTICE = "Approximate translation from English/Spanish, may not be accurate."
MY_KEYS = 1629  # frozen bk-latest my/translation.json key count


def load_json(p):
    try:
        return json.loads(p.read_text(encoding="utf-8")), None
    except json.JSONDecodeError as e:
        return None, f"INVALID JSON in {p}: {e}"
    except OSError as e:
        return None, f"UNREADABLE {p}: {e}"


def main():
    locales_dir = (
        Path(sys.argv[sys.argv.index("--locales-dir") + 1])
        if "--locales-dir" in sys.argv
        else Path(__file__).resolve().parents[1] / "frontend" / "src" / "locales"
    )
    repo = Path(__file__).resolve().parents[1]
    errors = []

    prot_path = repo / "tests" / "i18n-protected-keys.json"
    prot_data, err = load_json(prot_path)
    if err:
        print(f"FATAL: {err}")
        return 1
    prot_keys = prot_data if isinstance(prot_data, list) else sorted(prot_data.keys())
    print(f"protected keys: {len(prot_keys)}")

    langs = sorted(d.name for d in locales_dir.iterdir() if d.is_dir())
    print(f"locale dirs: {len(langs)}")
    if "en" not in langs:
        print("FATAL: en locale dir missing")
        return 1

    en = {}
    for ns in NAMESPACES:
        data, err = load_json(locales_dir / "en" / f"{ns}.json")
        if err:
            print(f"FATAL: {err}")
            return 1
        if not isinstance(data, dict):
            print(f"FATAL: en/{ns}.json is not a JSON object")
            return 1
        en[ns] = data
        for k, v in data.items():
            if not isinstance(v, str) or not v.strip():
                errors.append(f"en {ns} key '{k}' has empty/non-string value")

    print(f"en keys: translation={len(en['translation'])} pip={len(en['pip'])} voice={len(en['voice'])}")
    print()
    print(f"{'locale':<8} {'ns':<12} {'keys':>6} {'missing':>8} {'orphans':>8} {'order-ok':>9} {'ph-bad':>7} {'en-ident':>9} {'nonprot-ident':>13}")
    print("-" * 95)

    for lang in langs:
        if lang == "en":
            continue
        frozen_my = lang == "my"
        for ns in NAMESPACES:
            p = locales_dir / lang / f"{ns}.json"
            if frozen_my and ns != "translation":
                if p.exists():
                    errors.append(f"{lang}/{ns}.json must NOT exist (my ships translation only)")
                continue
            if not p.exists():
                errors.append(f"MISSING FILE: {lang}/{ns}.json")
                continue
            data, err = load_json(p)
            if err:
                errors.append(err)
                continue
            if not isinstance(data, dict):
                errors.append(f"{lang}/{ns}.json is not a JSON object")
                continue
            en_keys = list(en[ns].keys())
            keys = list(data.keys())
            missing = [k for k in en_keys if k not in data]
            orphans = [k for k in keys if k not in en[ns]]
            order_ok = keys == en_keys
            if frozen_my:
                if len(keys) != MY_KEYS:
                    errors.append(f"my/translation.json must stay frozen at {MY_KEYS} keys, has {len(keys)}")
                continue
            for k in missing:
                errors.append(f"MISSING key '{k}' in {lang}/{ns}")
            for k in orphans:
                errors.append(f"ORPHAN key '{k}' in {lang}/{ns} (not in en)")
            if not order_ok and not missing and not orphans:
                errors.append(f"ORDER MISMATCH in {lang}/{ns} (same keys, different order vs en)")
            ph_bad = 0
            for k in en_keys:
                if k not in data:
                    continue
                v = data[k]
                if not isinstance(v, str) or not v.strip():
                    errors.append(f"{lang}/{ns} key '{k}' has empty/non-string value")
                    continue
                if set(PH.findall(en[ns][k])) != set(PH.findall(v)):
                    errors.append(
                        f"PLACEHOLDER MISMATCH in {lang}/{ns} key '{k}': "
                        f"en={sorted(set(PH.findall(en[ns][k])))} vs {lang}={sorted(set(PH.findall(v)))}"
                    )
                    ph_bad += 1
                if U2047 in v:
                    errors.append(f"U+2047 found in {lang}/{ns} key '{k}'")
            n_ident = sum(1 for k in en_keys if k in data and data[k] == en[ns][k])
            n_nonprot = sum(
                1 for k in en_keys if k in data and data[k] == en[ns][k] and not (ns == "translation" and k in prot_keys)
            )
            print(
                f"{lang:<8} {ns:<12} {len(keys):>6} {len(missing):>8} {len(orphans):>8} "
                f"{str(order_ok):>9} {ph_bad:>7} {n_ident:>9} {n_nonprot:>13}"
            )
            if ns == "translation":
                for k in prot_keys:
                    if k in data and data[k] != en[ns].get(k):
                        errors.append(f"PROTECTED key '{k}' not English in live {lang}/translation.json")

    # protected review drafts
    review_dir = repo / "docs" / "review"
    for lang in langs:
        # es ships no protected drafts by design; my is frozen per bk-latest.
        if lang in ("en", "my", "es"):
            continue
        rp = review_dir / f"protected-{lang}.json"
        if not rp.exists():
            errors.append(f"MISSING protected draft: docs/review/protected-{lang}.json")
            continue
        rdata, err = load_json(rp)
        if err:
            errors.append(err)
            continue
        meta = rdata.get("_meta", {})
        if "DRAFT" not in str(meta.get("status", "")):
            errors.append(f"{rp.name}: _meta.status is not DRAFT")
        if meta.get("notice") != NOTICE:
            errors.append(f"{rp.name}: _meta.notice text mismatch")
        strings = rdata.get("strings", {})
        for k in prot_keys:
            if k not in strings:
                errors.append(f"{rp.name}: missing draft for protected key '{k}'")
            else:
                e = strings[k].get("en")
                if e != en["translation"].get(k):
                    errors.append(f"{rp.name}: draft en mismatch for '{k}'")
                if not isinstance(strings[k].get("draft"), str) or not strings[k]["draft"].strip():
                    errors.append(f"{rp.name}: empty draft for '{k}'")
                if U2047 in json.dumps(strings[k], ensure_ascii=False):
                    errors.append(f"U+2047 found in {rp.name} key '{k}'")
    # U+2047 sweep over every live locale file
    for lang in langs:
        for ns in NAMESPACES:
            p = locales_dir / lang / f"{ns}.json"
            if not p.exists():
                continue
            if U2047 in p.read_text(encoding="utf-8"):
                errors.append(f"U+2047 found in raw {lang}/{ns}.json")

    print()
    if errors:
        print(f"FAILED: {len(errors)} problem(s)")
        for e in errors[:60]:
            print(" -", e)
        if len(errors) > 60:
            print(f" ... and {len(errors) - 60} more")
        return 1

    print("PASS: all languages have full key parity with en (my frozen per bk-latest)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
