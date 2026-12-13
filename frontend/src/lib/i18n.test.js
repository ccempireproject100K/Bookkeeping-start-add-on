// Sticky language toggle — behavior pins for lib/i18n + LanguageSwitcher.
//
// The owner's ruling (2026-10-26): the same toggle on every page, and once
// a visitor picks a language it STAYS picked — across pages and return
// visits — until they pick a different one. These tests pin the mechanism
// behind that ruling:
//
//   precedence: stored explicit choice > browser language > English
//   persistence: one localStorage key ("app-language"), written by
//                setLanguage — the only path the switcher uses
//   normalization: regional codes (es-MX, fr-CA, de-DE, bho-IN) resolve to
//                the exact supported code so the toggle never mis-displays
//
// The registry now covers the 91-locale Groundwork set (plus zh-CN) across
// all three namespaces (translation, voice, pip); zh and zh-CN coexist.

const KEY = "app-language";

const EXPECTED_CODES = ["am","ar","az","bg","bho","bn","bs","ca","ceb","cs","da","de","el","en","es","et","fa","ff","fi","fr","gu","ha","he","hi","hr","ht","hu","hy","id","ig","ilo","it","ja","jv","ka","kk","km","kn","ko","ku","ln","lo","lt","lv","mg","mk","ml","mr","ms","my","ne","nl","no","om","pa","pl","prs","ps","pt","qu","rn","ro","ru","rw","si","sk","sl","sm","so","sq","sr","sv","sw","ta","te","th","ti","tl","tr","tw","uk","ur","uz","vi","wo","yi","yo","yue","zh","zh-CN","zu"];

const setNavigator = (language, languages) => {
  Object.defineProperty(window, "navigator", {
    value: {
      language,
      languages: languages || [language],
      userAgent: "jest",
    },
    configurable: true,
    writable: true,
  });
};

const loadI18nModule = () => {
  jest.resetModules();
  return require("./i18n");
};

describe("language detection precedence (first visit vs return visit)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("uses the browser language on a first visit, normalized to a supported code", () => {
    setNavigator("es-MX", ["es-MX", "en-US"]);
    const { default: i18n } = loadI18nModule();
    expect(i18n.language).toBe("es");
  });

  it("normalizes zh-TW to zh-CN and fr-CA to fr", () => {
    setNavigator("zh-TW", ["zh-TW"]);
    expect(loadI18nModule().default.language).toBe("zh-CN");
    // The detector caches the first detection under the same key, so a
    // genuinely fresh visit starts from an empty store.
    window.localStorage.clear();
    setNavigator("fr-CA", ["fr-CA"]);
    expect(loadI18nModule().default.language).toBe("fr");
  });

  it("maps regional variants onto their exact supported code", () => {
    setNavigator("de-DE", ["de-DE"]);
    expect(loadI18nModule().default.language).toBe("de");
    window.localStorage.clear();
    setNavigator("bho-IN", ["bho-IN"]);
    expect(loadI18nModule().default.language).toBe("bho");
  });

  it("passes 3-letter codes through untouched", () => {
    for (const code of ["bho", "ceb", "ilo", "prs", "yue"]) {
      window.localStorage.clear();
      setNavigator(code, [code]);
      expect(loadI18nModule().default.language).toBe(code);
    }
  });

  it("keeps zh and zh-CN distinct and working", () => {
    setNavigator("zh", ["zh"]);
    expect(loadI18nModule().default.language).toBe("zh");
    window.localStorage.clear();
    setNavigator("zh-CN", ["zh-CN"]);
    expect(loadI18nModule().default.language).toBe("zh-CN");
  });

  it("falls back to English for an unsupported browser language", () => {
    setNavigator("xx-YY", ["xx-YY"]);
    expect(loadI18nModule().default.language).toBe("en");
  });

  it("skips an unsupported first browser language for a supported second one", () => {
    setNavigator("xx-YY", ["xx-YY", "es-ES"]);
    expect(loadI18nModule().default.language).toBe("es");
  });

  it("a stored explicit choice beats the browser language on a return visit", () => {
    window.localStorage.setItem(KEY, "fr");
    setNavigator("es-ES", ["es-ES"]);
    expect(loadI18nModule().default.language).toBe("fr");
  });
});

describe("setLanguage — the pick sticks", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setNavigator("en-US", ["en-US"]);
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("switches immediately and persists under the one storage key", () => {
    const mod = loadI18nModule();
    mod.setLanguage("es");
    expect(mod.default.language).toBe("es");
    expect(window.localStorage.getItem(KEY)).toBe("es");
    // The orphaned key an earlier switcher wrote must stay untouched:
    // nothing reads it, and writing it again would resurrect the split.
    expect(window.localStorage.getItem("i18nextLng")).toBeNull();
  });

  it("accepts 3-letter codes and zh-CN through setLanguage", () => {
    const mod = loadI18nModule();
    mod.setLanguage("yue");
    expect(mod.default.language).toBe("yue");
    expect(window.localStorage.getItem(KEY)).toBe("yue");
    mod.setLanguage("zh-CN");
    expect(loadI18nModule().default.language).toBe("zh-CN");
  });

  it("the pick survives a fresh visit (module reload)", () => {
    const first = loadI18nModule();
    first.setLanguage("zh-CN");
    const second = loadI18nModule();
    expect(second.default.language).toBe("zh-CN");
  });

  it("picking a different language replaces the stored pick", () => {
    const mod = loadI18nModule();
    mod.setLanguage("es");
    mod.setLanguage("fr");
    expect(window.localStorage.getItem(KEY)).toBe("fr");
    expect(loadI18nModule().default.language).toBe("fr");
  });
});

describe("LanguageSwitcher reflects and drives the same mechanism", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setNavigator("en-US", ["en-US"]);
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("renders the active language as the selected option", () => {
    // Require everything AFTER loadI18nModule's resetModules so the
    // component, React and the renderer all come from one registry
    // generation (mixing generations breaks the hooks dispatcher).
    const mod = loadI18nModule();
    mod.setLanguage("fr");
    const React = require("react");
    const { renderToString } = require("react-dom/server");
    const LanguageSwitcher = require("../components/LanguageSwitcher").default;
    const html = renderToString(
      React.createElement(LanguageSwitcher, { compact: true }),
    );
    // React SSR marks the option matching the select's value as selected.
    expect(html).toMatch(/<option[^>]*selected[^>]*>Français<\/option>/);
    expect(html).toContain('data-testid="language-switcher"');
  });
});

describe("Hindi and Arabic", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("a Hindi or Arabic browser opens in that language", () => {
    setNavigator("hi-IN", ["hi-IN", "en-US"]);
    expect(loadI18nModule().default.language).toBe("hi");
    window.localStorage.clear();
    setNavigator("ar-SA", ["ar-SA"]);
    expect(loadI18nModule().default.language).toBe("ar");
  });

  it("all seven RTL languages flip the page; others stay left to right", () => {
    setNavigator("en-US", ["en-US"]);
    const mod = loadI18nModule();
    for (const code of ["ar", "ur", "fa", "he", "ps", "prs", "yi"]) {
      mod.setLanguage(code);
      expect(document.documentElement.dir).toBe("rtl");
      expect(document.documentElement.lang).toBe(code);
    }
    for (const code of ["en", "de", "bho", "yue", "zh", "zh-CN"]) {
      mod.setLanguage(code);
      expect(document.documentElement.dir).toBe("ltr");
    }
    mod.setLanguage("en");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("money keeps Western digits in Arabic and uses the Indian grouping in Hindi", () => {
    setNavigator("en-US", ["en-US"]);
    const mod = loadI18nModule();
    mod.setLanguage("ar");
    const ar = (123456.78).toLocaleString(mod.getActiveLocale(), { style: "currency", currency: "USD" });
    expect(ar).toMatch(/123,456\.78/);
    mod.setLanguage("hi");
    const hi = (123456.78).toLocaleString(mod.getActiveLocale(), { style: "currency", currency: "USD" });
    expect(hi).toMatch(/1,23,456\.78/);
  });

  it("both appear in the switcher, named in their own language", () => {
    const mod = loadI18nModule();
    expect(mod.SUPPORTED_LANGUAGES.find((l) => l.code === "hi").label).toBe("हिन्दी");
    expect(mod.SUPPORTED_LANGUAGES.find((l) => l.code === "ar").label).toBe("العربية");
  });
});

describe("91-locale registry", () => {
  it("registers every Groundwork code plus zh-CN", () => {
    const mod = loadI18nModule();
    expect(mod.SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(EXPECTED_CODES);
  });

  it("keeps zh and zh-CN as distinct entries", () => {
    const mod = loadI18nModule();
    const codes = mod.SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toContain("zh");
    expect(codes).toContain("zh-CN");
    expect(mod.SUPPORTED_LANGUAGES.find((l) => l.code === "zh-CN").label).toBe("简体中文");
  });

  it("names 3-letter codes in their own language", () => {
    const mod = loadI18nModule();
    const byCode = Object.fromEntries(mod.SUPPORTED_LANGUAGES.map((l) => [l.code, l.label]));
    expect(byCode.bho).toBe("भोजपुरी");
    expect(byCode.ceb).toBe("Cebuano");
    expect(byCode.ilo).toBe("Ilokano");
    expect(byCode.prs).toBe("دری");
    expect(byCode.yue).toBe("粵語");
  });
});
