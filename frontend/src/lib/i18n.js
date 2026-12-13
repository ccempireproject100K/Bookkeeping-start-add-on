import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import en from "@/locales/en/translation.json";
import es from "@/locales/es/translation.json";
import fr from "@/locales/fr/translation.json";
import ZhCN from "@/locales/zh-CN/translation.json";
import ht from "@/locales/ht/translation.json";
import ar from "@/locales/ar/translation.json";
import vi from "@/locales/vi/translation.json";
import tl from "@/locales/tl/translation.json";
import hi from "@/locales/hi/translation.json";
import ko from "@/locales/ko/translation.json";
import pt from "@/locales/pt/translation.json";
import so from "@/locales/so/translation.json";
import ur from "@/locales/ur/translation.json";
import bn from "@/locales/bn/translation.json";
import pa from "@/locales/pa/translation.json";
import fa from "@/locales/fa/translation.json";
import am from "@/locales/am/translation.json";
import my from "@/locales/my/translation.json";
import ne from "@/locales/ne/translation.json";
import sw from "@/locales/sw/translation.json";
import loc_te from "@/locales/te/translation.json";
import az from "@/locales/az/translation.json";
import bg from "@/locales/bg/translation.json";
import bho from "@/locales/bho/translation.json";
import bs from "@/locales/bs/translation.json";
import ca from "@/locales/ca/translation.json";
import ceb from "@/locales/ceb/translation.json";
import cs from "@/locales/cs/translation.json";
import da from "@/locales/da/translation.json";
import de from "@/locales/de/translation.json";
import el from "@/locales/el/translation.json";
import et from "@/locales/et/translation.json";
import ff from "@/locales/ff/translation.json";
import fi from "@/locales/fi/translation.json";
import gu from "@/locales/gu/translation.json";
import ha from "@/locales/ha/translation.json";
import he from "@/locales/he/translation.json";
import hr from "@/locales/hr/translation.json";
import hu from "@/locales/hu/translation.json";
import hy from "@/locales/hy/translation.json";
import id from "@/locales/id/translation.json";
import ig from "@/locales/ig/translation.json";
import ilo from "@/locales/ilo/translation.json";
import it from "@/locales/it/translation.json";
import ja from "@/locales/ja/translation.json";
import jv from "@/locales/jv/translation.json";
import ka from "@/locales/ka/translation.json";
import kk from "@/locales/kk/translation.json";
import km from "@/locales/km/translation.json";
import kn from "@/locales/kn/translation.json";
import ku from "@/locales/ku/translation.json";
import ln from "@/locales/ln/translation.json";
import lo from "@/locales/lo/translation.json";
import lt from "@/locales/lt/translation.json";
import lv from "@/locales/lv/translation.json";
import mg from "@/locales/mg/translation.json";
import mk from "@/locales/mk/translation.json";
import ml from "@/locales/ml/translation.json";
import mr from "@/locales/mr/translation.json";
import ms from "@/locales/ms/translation.json";
import nl from "@/locales/nl/translation.json";
import no from "@/locales/no/translation.json";
import om from "@/locales/om/translation.json";
import pl from "@/locales/pl/translation.json";
import prs from "@/locales/prs/translation.json";
import ps from "@/locales/ps/translation.json";
import qu from "@/locales/qu/translation.json";
import rn from "@/locales/rn/translation.json";
import ro from "@/locales/ro/translation.json";
import ru from "@/locales/ru/translation.json";
import rw from "@/locales/rw/translation.json";
import si from "@/locales/si/translation.json";
import sk from "@/locales/sk/translation.json";
import sl from "@/locales/sl/translation.json";
import sm from "@/locales/sm/translation.json";
import sq from "@/locales/sq/translation.json";
import sr from "@/locales/sr/translation.json";
import sv from "@/locales/sv/translation.json";
import ta from "@/locales/ta/translation.json";
import th from "@/locales/th/translation.json";
import ti from "@/locales/ti/translation.json";
import tr from "@/locales/tr/translation.json";
import tw from "@/locales/tw/translation.json";
import uk from "@/locales/uk/translation.json";
import uz from "@/locales/uz/translation.json";
import wo from "@/locales/wo/translation.json";
import yi from "@/locales/yi/translation.json";
import yo from "@/locales/yo/translation.json";
import yue from "@/locales/yue/translation.json";
import zh from "@/locales/zh/translation.json";
import zu from "@/locales/zu/translation.json";

// Voice-input (dictation) strings live in their own small file per locale
// and merge into the same flat translation namespace, so the walk's
// language always follows the page language like everything else.
import voiceEn from "@/locales/en/voice.json";
import voiceEs from "@/locales/es/voice.json";
import voiceFr from "@/locales/fr/voice.json";
import voiceZhCN from "@/locales/zh-CN/voice.json";
import voiceHt from "@/locales/ht/voice.json";
import voiceAr from "@/locales/ar/voice.json";
import voiceVi from "@/locales/vi/voice.json";
import voiceTl from "@/locales/tl/voice.json";
import voiceHi from "@/locales/hi/voice.json";
import voiceKo from "@/locales/ko/voice.json";
import voicePt from "@/locales/pt/voice.json";
import voiceSo from "@/locales/so/voice.json";
import voiceUr from "@/locales/ur/voice.json";
import voiceBn from "@/locales/bn/voice.json";
import voicePa from "@/locales/pa/voice.json";
import voiceFa from "@/locales/fa/voice.json";
import voiceAm from "@/locales/am/voice.json";
import voiceNe from "@/locales/ne/voice.json";
import voiceSw from "@/locales/sw/voice.json";
import voiceLoc_te from "@/locales/te/voice.json";
import voiceAz from "@/locales/az/voice.json";
import voiceBg from "@/locales/bg/voice.json";
import voiceBho from "@/locales/bho/voice.json";
import voiceBs from "@/locales/bs/voice.json";
import voiceCa from "@/locales/ca/voice.json";
import voiceCeb from "@/locales/ceb/voice.json";
import voiceCs from "@/locales/cs/voice.json";
import voiceDa from "@/locales/da/voice.json";
import voiceDe from "@/locales/de/voice.json";
import voiceEl from "@/locales/el/voice.json";
import voiceEt from "@/locales/et/voice.json";
import voiceFf from "@/locales/ff/voice.json";
import voiceFi from "@/locales/fi/voice.json";
import voiceGu from "@/locales/gu/voice.json";
import voiceHa from "@/locales/ha/voice.json";
import voiceHe from "@/locales/he/voice.json";
import voiceHr from "@/locales/hr/voice.json";
import voiceHu from "@/locales/hu/voice.json";
import voiceHy from "@/locales/hy/voice.json";
import voiceId from "@/locales/id/voice.json";
import voiceIg from "@/locales/ig/voice.json";
import voiceIlo from "@/locales/ilo/voice.json";
import voiceIt from "@/locales/it/voice.json";
import voiceJa from "@/locales/ja/voice.json";
import voiceJv from "@/locales/jv/voice.json";
import voiceKa from "@/locales/ka/voice.json";
import voiceKk from "@/locales/kk/voice.json";
import voiceKm from "@/locales/km/voice.json";
import voiceKn from "@/locales/kn/voice.json";
import voiceKu from "@/locales/ku/voice.json";
import voiceLn from "@/locales/ln/voice.json";
import voiceLo from "@/locales/lo/voice.json";
import voiceLt from "@/locales/lt/voice.json";
import voiceLv from "@/locales/lv/voice.json";
import voiceMg from "@/locales/mg/voice.json";
import voiceMk from "@/locales/mk/voice.json";
import voiceMl from "@/locales/ml/voice.json";
import voiceMr from "@/locales/mr/voice.json";
import voiceMs from "@/locales/ms/voice.json";
import voiceNl from "@/locales/nl/voice.json";
import voiceNo from "@/locales/no/voice.json";
import voiceOm from "@/locales/om/voice.json";
import voicePl from "@/locales/pl/voice.json";
import voicePrs from "@/locales/prs/voice.json";
import voicePs from "@/locales/ps/voice.json";
import voiceQu from "@/locales/qu/voice.json";
import voiceRn from "@/locales/rn/voice.json";
import voiceRo from "@/locales/ro/voice.json";
import voiceRu from "@/locales/ru/voice.json";
import voiceRw from "@/locales/rw/voice.json";
import voiceSi from "@/locales/si/voice.json";
import voiceSk from "@/locales/sk/voice.json";
import voiceSl from "@/locales/sl/voice.json";
import voiceSm from "@/locales/sm/voice.json";
import voiceSq from "@/locales/sq/voice.json";
import voiceSr from "@/locales/sr/voice.json";
import voiceSv from "@/locales/sv/voice.json";
import voiceTa from "@/locales/ta/voice.json";
import voiceTh from "@/locales/th/voice.json";
import voiceTi from "@/locales/ti/voice.json";
import voiceTr from "@/locales/tr/voice.json";
import voiceTw from "@/locales/tw/voice.json";
import voiceUk from "@/locales/uk/voice.json";
import voiceUz from "@/locales/uz/voice.json";
import voiceWo from "@/locales/wo/voice.json";
import voiceYi from "@/locales/yi/voice.json";
import voiceYo from "@/locales/yo/voice.json";
import voiceYue from "@/locales/yue/voice.json";
import voiceZh from "@/locales/zh/voice.json";
import voiceZu from "@/locales/zu/voice.json";

// Pip File Door strings follow the same per-feature file pattern.
import pipEn from "@/locales/en/pip.json";
import pipEs from "@/locales/es/pip.json";
import pipFr from "@/locales/fr/pip.json";
import pipZhCN from "@/locales/zh-CN/pip.json";
import pipHt from "@/locales/ht/pip.json";
import pipAr from "@/locales/ar/pip.json";
import pipVi from "@/locales/vi/pip.json";
import pipTl from "@/locales/tl/pip.json";
import pipHi from "@/locales/hi/pip.json";
import pipKo from "@/locales/ko/pip.json";
import pipPt from "@/locales/pt/pip.json";
import pipSo from "@/locales/so/pip.json";
import pipUr from "@/locales/ur/pip.json";
import pipBn from "@/locales/bn/pip.json";
import pipPa from "@/locales/pa/pip.json";
import pipFa from "@/locales/fa/pip.json";
import pipAm from "@/locales/am/pip.json";
import pipNe from "@/locales/ne/pip.json";
import pipSw from "@/locales/sw/pip.json";
import pipLoc_te from "@/locales/te/pip.json";
import pipAz from "@/locales/az/pip.json";
import pipBg from "@/locales/bg/pip.json";
import pipBho from "@/locales/bho/pip.json";
import pipBs from "@/locales/bs/pip.json";
import pipCa from "@/locales/ca/pip.json";
import pipCeb from "@/locales/ceb/pip.json";
import pipCs from "@/locales/cs/pip.json";
import pipDa from "@/locales/da/pip.json";
import pipDe from "@/locales/de/pip.json";
import pipEl from "@/locales/el/pip.json";
import pipEt from "@/locales/et/pip.json";
import pipFf from "@/locales/ff/pip.json";
import pipFi from "@/locales/fi/pip.json";
import pipGu from "@/locales/gu/pip.json";
import pipHa from "@/locales/ha/pip.json";
import pipHe from "@/locales/he/pip.json";
import pipHr from "@/locales/hr/pip.json";
import pipHu from "@/locales/hu/pip.json";
import pipHy from "@/locales/hy/pip.json";
import pipId from "@/locales/id/pip.json";
import pipIg from "@/locales/ig/pip.json";
import pipIlo from "@/locales/ilo/pip.json";
import pipIt from "@/locales/it/pip.json";
import pipJa from "@/locales/ja/pip.json";
import pipJv from "@/locales/jv/pip.json";
import pipKa from "@/locales/ka/pip.json";
import pipKk from "@/locales/kk/pip.json";
import pipKm from "@/locales/km/pip.json";
import pipKn from "@/locales/kn/pip.json";
import pipKu from "@/locales/ku/pip.json";
import pipLn from "@/locales/ln/pip.json";
import pipLo from "@/locales/lo/pip.json";
import pipLt from "@/locales/lt/pip.json";
import pipLv from "@/locales/lv/pip.json";
import pipMg from "@/locales/mg/pip.json";
import pipMk from "@/locales/mk/pip.json";
import pipMl from "@/locales/ml/pip.json";
import pipMr from "@/locales/mr/pip.json";
import pipMs from "@/locales/ms/pip.json";
import pipNl from "@/locales/nl/pip.json";
import pipNo from "@/locales/no/pip.json";
import pipOm from "@/locales/om/pip.json";
import pipPl from "@/locales/pl/pip.json";
import pipPrs from "@/locales/prs/pip.json";
import pipPs from "@/locales/ps/pip.json";
import pipQu from "@/locales/qu/pip.json";
import pipRn from "@/locales/rn/pip.json";
import pipRo from "@/locales/ro/pip.json";
import pipRu from "@/locales/ru/pip.json";
import pipRw from "@/locales/rw/pip.json";
import pipSi from "@/locales/si/pip.json";
import pipSk from "@/locales/sk/pip.json";
import pipSl from "@/locales/sl/pip.json";
import pipSm from "@/locales/sm/pip.json";
import pipSq from "@/locales/sq/pip.json";
import pipSr from "@/locales/sr/pip.json";
import pipSv from "@/locales/sv/pip.json";
import pipTa from "@/locales/ta/pip.json";
import pipTh from "@/locales/th/pip.json";
import pipTi from "@/locales/ti/pip.json";
import pipTr from "@/locales/tr/pip.json";
import pipTw from "@/locales/tw/pip.json";
import pipUk from "@/locales/uk/pip.json";
import pipUz from "@/locales/uz/pip.json";
import pipWo from "@/locales/wo/pip.json";
import pipYi from "@/locales/yi/pip.json";
import pipYo from "@/locales/yo/pip.json";
import pipYue from "@/locales/yue/pip.json";
import pipZh from "@/locales/zh/pip.json";
import pipZu from "@/locales/zu/pip.json";

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English", flag: "🇺🇸" },
  { code: "es", label: "Español", flag: "🇪🇸" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "zh-CN", label: "简体中文", flag: "🇨🇳" },
  { code: "ht", label: "Kreyòl Ayisyen", flag: "🇭🇹" },
  { code: "ar", label: "العربية", flag: "🇸🇦" },
  { code: "vi", label: "Tiếng Việt", flag: "🇻🇳" },
  { code: "tl", label: "Tagalog", flag: "🇵🇭" },
  { code: "hi", label: "हिन्दी", flag: "🇮🇳" },
  { code: "ko", label: "한국어", flag: "🇰🇷" },
  { code: "pt", label: "Português", flag: "🇧🇷" },
  { code: "so", label: "Soomaali", flag: "🇸🇴" },
  { code: "ur", label: "اردو", flag: "🇵🇰" },
  { code: "bn", label: "বাংলা", flag: "🇧🇩" },
  { code: "pa", label: "ਪੰਜਾਬੀ", flag: "🇮🇳" },
  { code: "fa", label: "فارسی", flag: "🇮🇷" },
  { code: "am", label: "አማርኛ", flag: "🇪🇹" },
  { code: "my", label: "မြန်မာ", flag: "🇲🇲" },
  { code: "ne", label: "नेपाली", flag: "🇳🇵" },
  { code: "sw", label: "Kiswahili", flag: "🇰🇪" },
  { code: "te", label: "తెలుగు", flag: "🌐" },
  { code: "az", label: "Azərbaycanca", flag: "🇦🇿" },
  { code: "bg", label: "Български", flag: "🇧🇬" },
  { code: "bho", label: "भोजपुरी", flag: "🇮🇳" },
  { code: "bs", label: "Bosanski", flag: "🇧🇦" },
  { code: "ca", label: "Català", flag: "🌐" },
  { code: "ceb", label: "Cebuano", flag: "🇵🇭" },
  { code: "cs", label: "Čeština", flag: "🇨🇿" },
  { code: "da", label: "Dansk", flag: "🇩🇰" },
  { code: "de", label: "Deutsch", flag: "🇩🇪" },
  { code: "el", label: "Ελληνικά", flag: "🇬🇷" },
  { code: "et", label: "Eesti", flag: "🇪🇪" },
  { code: "ff", label: "Fulfulde", flag: "🌐" },
  { code: "fi", label: "Suomi", flag: "🇫🇮" },
  { code: "gu", label: "ગુજરાતી", flag: "🇮🇳" },
  { code: "ha", label: "Hausa", flag: "🇳🇬" },
  { code: "he", label: "עברית", flag: "🇮🇱" },
  { code: "hr", label: "Hrvatski", flag: "🇭🇷" },
  { code: "hu", label: "Magyar", flag: "🇭🇺" },
  { code: "hy", label: "Հայերեն", flag: "🇦🇲" },
  { code: "id", label: "Bahasa Indonesia", flag: "🇮🇩" },
  { code: "ig", label: "Igbo", flag: "🇳🇬" },
  { code: "ilo", label: "Ilokano", flag: "🇵🇭" },
  { code: "it", label: "Italiano", flag: "🇮🇹" },
  { code: "ja", label: "日本語", flag: "🇯🇵" },
  { code: "jv", label: "Basa Jawa", flag: "🇮🇩" },
  { code: "ka", label: "ქართული", flag: "🇬🇪" },
  { code: "kk", label: "Қазақ", flag: "🇰🇿" },
  { code: "km", label: "ខ្មែរ", flag: "🇰🇭" },
  { code: "kn", label: "ಕನ್ನಡ", flag: "🇮🇳" },
  { code: "ku", label: "Kurdî", flag: "🌐" },
  { code: "ln", label: "Lingála", flag: "🇨🇩" },
  { code: "lo", label: "ລາວ", flag: "🇱🇦" },
  { code: "lt", label: "Lietuvių", flag: "🇱🇹" },
  { code: "lv", label: "Latviešu", flag: "🇱🇻" },
  { code: "mg", label: "Malagasy", flag: "🇲🇬" },
  { code: "mk", label: "Македонски", flag: "🇲🇰" },
  { code: "ml", label: "മലയാളം", flag: "🇮🇳" },
  { code: "mr", label: "मराठी", flag: "🇮🇳" },
  { code: "ms", label: "Bahasa Melayu", flag: "🇲🇾" },
  { code: "nl", label: "Nederlands", flag: "🇳🇱" },
  { code: "no", label: "Norsk", flag: "🇳🇴" },
  { code: "om", label: "Afaan Oromoo", flag: "🇪🇹" },
  { code: "pl", label: "Polski", flag: "🇵🇱" },
  { code: "prs", label: "دری", flag: "🇦🇫" },
  { code: "ps", label: "پښتو", flag: "🇦🇫" },
  { code: "qu", label: "Runasimi", flag: "🌐" },
  { code: "rn", label: "Ikirundi", flag: "🇧🇮" },
  { code: "ro", label: "Română", flag: "🇷🇴" },
  { code: "ru", label: "Русский", flag: "🇷🇺" },
  { code: "rw", label: "Kinyarwanda", flag: "🇷🇼" },
  { code: "si", label: "සිංහල", flag: "🇱🇰" },
  { code: "sk", label: "Slovenčina", flag: "🇸🇰" },
  { code: "sl", label: "Slovenščina", flag: "🇸🇮" },
  { code: "sm", label: "Gagana Sāmoa", flag: "🇼🇸" },
  { code: "sq", label: "Shqip", flag: "🇦🇱" },
  { code: "sr", label: "Српски", flag: "🇷🇸" },
  { code: "sv", label: "Svenska", flag: "🇸🇪" },
  { code: "ta", label: "தமிழ்", flag: "🇮🇳" },
  { code: "th", label: "ไทย", flag: "🇹🇭" },
  { code: "ti", label: "ትግርኛ", flag: "🇪🇷" },
  { code: "tr", label: "Türkçe", flag: "🇹🇷" },
  { code: "tw", label: "Twi", flag: "🇬🇭" },
  { code: "uk", label: "Українська", flag: "🇺🇦" },
  { code: "uz", label: "Oʻzbek", flag: "🇺🇿" },
  { code: "wo", label: "Wolof", flag: "🇸🇳" },
  { code: "yi", label: "ייִדיש", flag: "🌐" },
  { code: "yo", label: "Yorùbá", flag: "🇳🇬" },
  { code: "yue", label: "粵語", flag: "🌐" },
  { code: "zh", label: "中文简体", flag: "🇨🇳" },
  { code: "zu", label: "isiZulu", flag: "🇿🇦" },
];

const SUPPORTED_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

// The one localStorage key the language choice lives under. The detector
// reads it first on every load; setLanguage writes it on every explicit
// pick. Nothing else may write a language key (an earlier switcher wrote
// "i18nextLng", which nothing read — the pick only survived because the
// detector happened to cache changeLanguage under this key too).
export const LANGUAGE_STORAGE_KEY = "app-language";

// Map any detected/stored code (e.g. a browser's "es-MX", "de-DE",
// "bho-IN", "pt-BR") onto one of the supported codes, so i18n.language is
// always an exact toggle position and never a regional variant the
// switcher would mis-display. Exact supported codes (including the
// 3-letter codes bho/ceb/ilo/prs/yue and both "zh" and "zh-CN") pass
// through untouched; other regional variants fall back to their base
// code when that base is supported, else to Simplified Chinese for zh
// variants (legacy behavior), else through untouched: supportedLngs
// matching then skips them and the English fallback applies when
// nothing supported remains.
export const normalizeLanguage = (lng) => {
  if (!lng) return "en";
  const raw = String(lng).replace(/_/g, "-");
  const lower = raw.toLowerCase();
  const exact = SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase() === lower);
  if (exact) return exact.code;
  const base = lower.split("-")[0];
  if (base !== "zh" && SUPPORTED_CODES.has(base)) return base;
  if (base === "zh") return "zh-CN";
  return lng;
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: { ...en, ...voiceEn, ...pipEn } },
      es: { translation: { ...es, ...voiceEs, ...pipEs } },
      fr: { translation: { ...fr, ...voiceFr, ...pipFr } },
      "zh-CN": { translation: { ...ZhCN, ...voiceZhCN, ...pipZhCN } },
      ht: { translation: { ...ht, ...voiceHt, ...pipHt } },
      ar: { translation: { ...ar, ...voiceAr, ...pipAr } },
      vi: { translation: { ...vi, ...voiceVi, ...pipVi } },
      tl: { translation: { ...tl, ...voiceTl, ...pipTl } },
      hi: { translation: { ...hi, ...voiceHi, ...pipHi } },
      ko: { translation: { ...ko, ...voiceKo, ...pipKo } },
      pt: { translation: { ...pt, ...voicePt, ...pipPt } },
      so: { translation: { ...so, ...voiceSo, ...pipSo } },
      ur: { translation: { ...ur, ...voiceUr, ...pipUr } },
      bn: { translation: { ...bn, ...voiceBn, ...pipBn } },
      pa: { translation: { ...pa, ...voicePa, ...pipPa } },
      fa: { translation: { ...fa, ...voiceFa, ...pipFa } },
      am: { translation: { ...am, ...voiceAm, ...pipAm } },
      my: { translation: { ...my } },
      ne: { translation: { ...ne, ...voiceNe, ...pipNe } },
      sw: { translation: { ...sw, ...voiceSw, ...pipSw } },
      te: { translation: { ...loc_te, ...voiceLoc_te, ...pipLoc_te } },
      az: { translation: { ...az, ...voiceAz, ...pipAz } },
      bg: { translation: { ...bg, ...voiceBg, ...pipBg } },
      bho: { translation: { ...bho, ...voiceBho, ...pipBho } },
      bs: { translation: { ...bs, ...voiceBs, ...pipBs } },
      ca: { translation: { ...ca, ...voiceCa, ...pipCa } },
      ceb: { translation: { ...ceb, ...voiceCeb, ...pipCeb } },
      cs: { translation: { ...cs, ...voiceCs, ...pipCs } },
      da: { translation: { ...da, ...voiceDa, ...pipDa } },
      de: { translation: { ...de, ...voiceDe, ...pipDe } },
      el: { translation: { ...el, ...voiceEl, ...pipEl } },
      et: { translation: { ...et, ...voiceEt, ...pipEt } },
      ff: { translation: { ...ff, ...voiceFf, ...pipFf } },
      fi: { translation: { ...fi, ...voiceFi, ...pipFi } },
      gu: { translation: { ...gu, ...voiceGu, ...pipGu } },
      ha: { translation: { ...ha, ...voiceHa, ...pipHa } },
      he: { translation: { ...he, ...voiceHe, ...pipHe } },
      hr: { translation: { ...hr, ...voiceHr, ...pipHr } },
      hu: { translation: { ...hu, ...voiceHu, ...pipHu } },
      hy: { translation: { ...hy, ...voiceHy, ...pipHy } },
      id: { translation: { ...id, ...voiceId, ...pipId } },
      ig: { translation: { ...ig, ...voiceIg, ...pipIg } },
      ilo: { translation: { ...ilo, ...voiceIlo, ...pipIlo } },
      it: { translation: { ...it, ...voiceIt, ...pipIt } },
      ja: { translation: { ...ja, ...voiceJa, ...pipJa } },
      jv: { translation: { ...jv, ...voiceJv, ...pipJv } },
      ka: { translation: { ...ka, ...voiceKa, ...pipKa } },
      kk: { translation: { ...kk, ...voiceKk, ...pipKk } },
      km: { translation: { ...km, ...voiceKm, ...pipKm } },
      kn: { translation: { ...kn, ...voiceKn, ...pipKn } },
      ku: { translation: { ...ku, ...voiceKu, ...pipKu } },
      ln: { translation: { ...ln, ...voiceLn, ...pipLn } },
      lo: { translation: { ...lo, ...voiceLo, ...pipLo } },
      lt: { translation: { ...lt, ...voiceLt, ...pipLt } },
      lv: { translation: { ...lv, ...voiceLv, ...pipLv } },
      mg: { translation: { ...mg, ...voiceMg, ...pipMg } },
      mk: { translation: { ...mk, ...voiceMk, ...pipMk } },
      ml: { translation: { ...ml, ...voiceMl, ...pipMl } },
      mr: { translation: { ...mr, ...voiceMr, ...pipMr } },
      ms: { translation: { ...ms, ...voiceMs, ...pipMs } },
      nl: { translation: { ...nl, ...voiceNl, ...pipNl } },
      no: { translation: { ...no, ...voiceNo, ...pipNo } },
      om: { translation: { ...om, ...voiceOm, ...pipOm } },
      pl: { translation: { ...pl, ...voicePl, ...pipPl } },
      prs: { translation: { ...prs, ...voicePrs, ...pipPrs } },
      ps: { translation: { ...ps, ...voicePs, ...pipPs } },
      qu: { translation: { ...qu, ...voiceQu, ...pipQu } },
      rn: { translation: { ...rn, ...voiceRn, ...pipRn } },
      ro: { translation: { ...ro, ...voiceRo, ...pipRo } },
      ru: { translation: { ...ru, ...voiceRu, ...pipRu } },
      rw: { translation: { ...rw, ...voiceRw, ...pipRw } },
      si: { translation: { ...si, ...voiceSi, ...pipSi } },
      sk: { translation: { ...sk, ...voiceSk, ...pipSk } },
      sl: { translation: { ...sl, ...voiceSl, ...pipSl } },
      sm: { translation: { ...sm, ...voiceSm, ...pipSm } },
      sq: { translation: { ...sq, ...voiceSq, ...pipSq } },
      sr: { translation: { ...sr, ...voiceSr, ...pipSr } },
      sv: { translation: { ...sv, ...voiceSv, ...pipSv } },
      ta: { translation: { ...ta, ...voiceTa, ...pipTa } },
      th: { translation: { ...th, ...voiceTh, ...pipTh } },
      ti: { translation: { ...ti, ...voiceTi, ...pipTi } },
      tr: { translation: { ...tr, ...voiceTr, ...pipTr } },
      tw: { translation: { ...tw, ...voiceTw, ...pipTw } },
      uk: { translation: { ...uk, ...voiceUk, ...pipUk } },
      uz: { translation: { ...uz, ...voiceUz, ...pipUz } },
      wo: { translation: { ...wo, ...voiceWo, ...pipWo } },
      yi: { translation: { ...yi, ...voiceYi, ...pipYi } },
      yo: { translation: { ...yo, ...voiceYo, ...pipYo } },
      yue: { translation: { ...yue, ...voiceYue, ...pipYue } },
      zh: { translation: { ...zh, ...voiceZh, ...pipZh } },
      zu: { translation: { ...zu, ...voiceZu, ...pipZu } },
    },
    supportedLngs: SUPPORTED_LANGUAGES.map((l) => l.code),
    fallbackLng: "en",
    defaultNS: "translation",
    interpolation: { escapeValue: false },
    detection: {
      // Precedence: the visitor's stored explicit choice first, then
      // their browser language, then the English fallback above.
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      convertDetectedLanguage: normalizeLanguage,
    },
    react: { useSuspense: false },
  });

// The single way anything changes the language: switch i18next now and
// persist the pick under LANGUAGE_STORAGE_KEY so it sticks across pages
// and return visits until the visitor picks a different one.
export const setLanguage = (code) => {
  const normalized = normalizeLanguage(code);
  i18n.changeLanguage(normalized);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
  } catch {
    /* storage unavailable */
  }
};

// Right-to-left languages: the page direction (and lang) follow the
// language so the whole layout mirrors, not just the text. The list is
// explicit because i18next's built-in RTL table does not cover every
// code we ship (notably prs/ps/yi).
export const RTL_LANGUAGES = ["ar", "ur", "fa", "he", "ps", "prs", "yi"];

export const isRtl = (lng) =>
  RTL_LANGUAGES.includes(String(lng || "").split("-")[0]);

export const getActiveLocale = () => {
  const lng = i18n.language || "en";
  // Map i18next codes to BCP 47 locales for Intl
  if (lng.startsWith("zh")) return "zh-CN";
  if (lng.startsWith("es")) return "es-ES";
  if (lng.startsWith("fr")) return "fr-FR";
  const extra = {ht: "ht-HT", ar: "ar-u-nu-latn", vi: "vi-VN", tl: "fil-PH", hi: "hi-IN", ko: "ko-KR", pt: "pt-BR", so: "so-SO", ur: "ur-PK", bn: "bn-BD", pa: "pa-IN", fa: "fa-IR", am: "am-ET", my: "my-MM", ne: "ne-NP", sw: "sw-KE", az: "az-AZ", bg: "bg-BG", bho: "bho-IN", bs: "bs-BA", ca: "ca-ES", ceb: "ceb-PH", cs: "cs-CZ", da: "da-DK", de: "de-DE", el: "el-GR", et: "et-EE", ff: "ff", fi: "fi-FI", gu: "gu-IN", ha: "ha-NG", he: "he-IL", hr: "hr-HR", hu: "hu-HU", hy: "hy-AM", id: "id-ID", ig: "ig-NG", ilo: "ilo-PH", it: "it-IT", ja: "ja-JP", jv: "jv-ID", ka: "ka-GE", kk: "kk-KZ", km: "km-KH", kn: "kn-IN", ku: "ku", ln: "ln-CD", lo: "lo-LA", lt: "lt-LT", lv: "lv-LV", mg: "mg-MG", mk: "mk-MK", ml: "ml-IN", mr: "mr-IN", ms: "ms-MY", nl: "nl-NL", no: "no-NO", om: "om-ET", pl: "pl-PL", prs: "prs-AF", ps: "ps-AF", qu: "qu-PE", rn: "rn-BI", ro: "ro-RO", ru: "ru-RU", rw: "rw-RW", si: "si-LK", sk: "sk-SK", sl: "sl-SI", sm: "sm-WS", sq: "sq-AL", sr: "sr-SR", sv: "sv-SE", ta: "ta-IN", th: "th-TH", ti: "ti-ER", tr: "tr-TR", tw: "tw-GH", uk: "uk-UA", uz: "uz-UZ", wo: "wo-SN", yi: "yi", yo: "yo-NG", yue: "yue-HK", zu: "zu-ZA"};
  const base = lng.split("-")[0];
  if (extra[base]) return extra[base];
  return "en-US";
};

// Arabic text, Western digits: amounts stay in the 0-9 the books use.
// (Handled above via ar-u-nu-latn; Hindi keeps Indian grouping.)
const syncDocumentLanguage = (lng) => {
  try {
    const code = normalizeLanguage(lng || i18n.language);
    document.documentElement.lang = code;
    document.documentElement.dir = isRtl(code) ? "rtl" : "ltr";
  } catch {
    /* no document (tests, native shell startup) */
  }
};
i18n.on("languageChanged", syncDocumentLanguage);
syncDocumentLanguage(i18n.language);

export default i18n;
