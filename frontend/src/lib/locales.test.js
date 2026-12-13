const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "locales");
const load = (c, ns) => JSON.parse(fs.readFileSync(path.join(dir, c, `${ns}.json`), "utf8"));
const flatten = (o, p = "", out = {}) => {
  Object.entries(o).forEach(([k, v]) => {
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else out[key] = v;
  });
  return out;
};

// Groundwork 90-locale set plus zh-CN (kept alongside zh, as shipped).
const EXPECTED = ["am","ar","az","bg","bho","bn","bs","ca","ceb","cs","da","de","el","en","es","et","fa","ff","fi","fr","gu","ha","he","hi","hr","ht","hu","hy","id","ig","ilo","it","ja","jv","ka","kk","km","kn","ko","ku","ln","lo","lt","lv","mg","mk","ml","mr","ms","my","ne","nl","no","om","pa","pl","prs","ps","pt","qu","rn","ro","ru","rw","si","sk","sl","sm","so","sq","sr","sv","sw","ta","te","th","ti","tl","tr","tw","uk","ur","uz","vi","wo","yi","yo","yue","zh","zh-CN","zu"];

// Burmese follows bk-latest: translation only (1629 old keys), frozen.
// It has no pip.json/voice.json and is exempt from new-key parity.
const MY_EXEMPT = new Set(["my"]);

const en = {
  translation: flatten(load("en", "translation")),
  pip: flatten(load("en", "pip")),
  voice: flatten(load("en", "voice")),
};
const tokens = (s) => (typeof s === "string" ? (s.match(/\{\{[^}]+\}\}/g) || []).sort() : []);

test("all 91 locale dirs exist", () => {
  EXPECTED.forEach((c) => expect(fs.existsSync(path.join(dir, c, "translation.json"))).toBe(true));
});

describe.each(["translation", "pip", "voice"])("namespace %s", (ns) => {
  test("every locale (except frozen my pip/voice) ships the file", () => {
    EXPECTED.forEach((c) => {
      if (ns !== "translation" && MY_EXEMPT.has(c)) return;
      expect(fs.existsSync(path.join(dir, c, `${ns}.json`))).toBe(true);
    });
  });

  // my is frozen at the bk-latest set (checked below), exempt from parity.
  describe.each(EXPECTED.filter((c) => !MY_EXEMPT.has(c)))("locale %s",
    (code) => {
      const loc = flatten(load(code, ns));
      test("has every key en has", () => {
        expect(Object.keys(en[ns]).filter((k) => !(k in loc))).toEqual([]);
      });
      test("has no orphan keys", () => {
        expect(Object.keys(loc).filter((k) => !(k in en[ns]))).toEqual([]);
      });
      test("keeps interpolation tokens", () => {
        const bad = Object.keys(en[ns]).filter(
          (k) => k in loc && JSON.stringify(tokens(en[ns][k])) !== JSON.stringify(tokens(loc[k])),
        );
        expect(bad).toEqual([]);
      });
    },
  );
});

test("my/translation.json stays frozen at the bk-latest set (do not change)", () => {
  const loc = flatten(load("my", "translation"));
  expect(Object.keys(loc).length).toBe(1629);
});
