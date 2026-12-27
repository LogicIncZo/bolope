import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAmount, extractDigits, amountToWords, formatINR, CUSTOMER_LANGS, INPUT_LANGS, PHRASES, normalizeDigits } from "../docs/pay-parse.js";
import { INFO_TEXT } from "../docs/info-i18n.js";
import { UI_TEXT } from "../docs/ui-i18n.js";
import { APP_VERSION } from "../docs/version.js";

const cases = [
  // digits
  ["247", "en-IN", "247"], ["₹247 रुपये", "hi-IN", "247"], ["२४७", "hi-IN", "247"], ["₹1,50,000", "en-IN", "150000"],
  ["247.50", "en-IN", "247.5"], ["rs 12,500 only", "en-IN", "12500"], ["௨௪௭", "ta-IN", "247"], ["247.00", "en-IN", "247"],
  // English words
  ["two hundred forty seven rupees", "en-IN", "247"], ["forty-seven", "en-IN", "47"], ["one lakh twenty five thousand", "en-IN", "125000"],
  ["fifty lakh only", "en-IN", "5000000"], ["twelve", "en-IN", "12"], ["a thousand", "en-IN", "1000"], ["three hundred and sixty five", "en-IN", "365"],
  // Hindi Devanagari
  ["दो सौ सैंतालीस रुपये", "hi-IN", "247"], ["सैंतालीस", "hi-IN", "47"], ["एक हज़ार पाँच सौ", "hi-IN", "1500"],
  ["तीन लाख", "hi-IN", "300000"], ["पंद्रह सौ", "hi-IN", "1500"], ["नौ सौ निन्यानवे रुपये", "hi-IN", "999"], ["पैंतालीस हज़ार", "hi-IN", "45000"],
  // Hinglish (romanised Hindi, e.g. en-IN recogniser)
  ["do sau saintalis rupaye", "hi-IN", "247"], ["do sau saintalis", "en-IN", "247"], ["paanch sau", "en-IN", "500"],
  ["ek lakh pachees hazar", "en-IN", "125000"], ["char sau chhihattar", "en-IN", "476"],
  // Tamil literary
  ["இருநூற்று நாற்பத்தேழு ரூபாய்", "ta-IN", "247"], ["இருபத்துமூன்று", "ta-IN", "23"], ["தொண்ணூற்றொன்பது", "ta-IN", "99"],
  ["ஆயிரம்", "ta-IN", "1000"], ["இரண்டாயிரம் ஐந்நூறு", "ta-IN", "2500"], ["நூற்று இருபத்தைந்து", "ta-IN", "125"],
  ["இரண்டு லட்சம்", "ta-IN", "200000"], ["ஐம்பது ஆயிரம்", "ta-IN", "50000"], ["பதினொன்று", "ta-IN", "11"], ["எழுபத்தைந்து", "ta-IN", "75"],
  // Tamil colloquial
  ["ரெண்டு நூத்து நாப்பத்தி ஏழு", "ta-IN", "247"], ["அஞ்சு நூறு", "ta-IN", "500"], ["மூணு ஆயிரம்", "ta-IN", "3000"],
  // Tamil two-token compounds
  ["இருபத்து மூன்று", "ta-IN", "23"], ["நூறு இருபத்தைந்து", "ta-IN", "125"],
  // mixed digit/word and connector-joined voice transcripts
  ["200 அண்ட் 508", "ta-IN", "258"], ["200 அண்ட் 58", "ta-IN", "258"], ["200 அண்ட் 50 8", "ta-IN", "258"],
  ["200 அண்ட் 508 ரூபாய்", "ta-IN", "258"], ["200 மற்றும் 58", "ta-IN", "258"],
  ["200 and fifty eight", "ta-IN", "258"], ["two hundred and 58", "en-IN", "258"],
  ["200 and 58", "en-IN", "258"], ["200 & 58", "en-IN", "258"],
  ["दो सौ और 58", "hi-IN", "258"], ["2 सौ 58", "hi-IN", "258"],
  ["2 ஆயிரம் 500", "ta-IN", "2500"], ["௨௦௦ அண்ட் ௫௦ ௮", "ta-IN", "258"],
  ["508", "ta-IN", "508"], ["200 அண்ட் 500", "ta-IN", "700"],
  ["200 rupees 50 paise", "en-IN", "200.5"], ["200 ரூபாய் 50 பைசா", "ta-IN", "200.5"],
  // other script language with digits
  ["500", "te-IN", "500"],
  // failures
  ["", "en-IN", null], ["hello there", "en-IN", null], ["0", "en-IN", null], ["10000001", "en-IN", null],
];

for (const [text, lang, expected] of cases) {
  test(`parse ${JSON.stringify(text)} [${lang}] -> ${expected}`, () => {
    const r = parseAmount(text, lang);
    assert.equal(r ? r.amount : null, expected);
  });
}

test("word parsers cover all 11 app languages", () => {
  const extra = [
    ["डेढ़ हज़ार रुपये", "hi-IN", "1500"], ["साढ़े तीन हज़ार", "hi-IN", "3500"],
    ["ஆயிரத்து ஐநூறு ரூபாய்", "ta-IN", "1500"], ["ஐநூறு ரூபாய்", "ta-IN", "500"],
    ["రెండు వందల నలభై ఏడు రూపాయలు", "te-IN", "247"], ["వెయ్యి ఐదు వందల రూపాయలు", "te-IN", "1500"],
    ["ಇನ್ನೂರ ನಲವತ್ತೇಳು ರೂಪಾಯಿ", "kn-IN", "247"], ["ಒಂದೂವರೆ ಸಾವಿರ ರೂಪಾಯಿ", "kn-IN", "1500"],
    ["ಒಂದು ಸಾವಿರ ಇನ್ನೂರು ಮೂವತ್ತನಾಲ್ಕು", "kn-IN", "1234"],
    ["ആയിരത്തി അഞ്ഞൂറ് രൂപ", "ml-IN", "1500"], ["അമ്പത്തി എട്ട് രൂപ", "ml-IN", "58"],
    ["ആയിരത്തി ഇരുനൂറ്റി മുപ്പത്തിനാല് രൂപ", "ml-IN", "1234"],
    ["दोनशे सत्तेचाळीस रुपये", "mr-IN", "247"], ["एक हजार पाचशे रुपये", "mr-IN", "1500"],
    ["बाराशे चौतीस रुपये", "mr-IN", "1234"],
    ["দুশো সাতচল্লিশ টাকা", "bn-IN", "247"], ["এক হাজার পাঁচশ টাকা", "bn-IN", "1500"],
    ["এক হাজার দুইশ চৌত্রিশ টাকা", "bn-IN", "1234"],
    ["બસો સુડતાલીસ રૂપિયા", "gu-IN", "247"], ["એક હજાર બસો ચોત્રીસ રૂપિયા", "gu-IN", "1234"],
    ["ਅਠਵੰਜਾ ਰੁਪਏ", "pa-IN", "58"], ["ਪੰਦਰ ਸੌ ਰੁਪਏ", "pa-IN", "1500"], ["ਬਾਰਾਂ ਸੌ ਚੌਂਤੀ ਰੁਪਏ", "pa-IN", "1234"],
    ["ଦୁଇ ଶହ ସତଚାଳିଶ ଟଙ୍କା", "or-IN", "247"], ["ଏକ ହଜାର ପାଞ୍ଚ ଶହ ଟଙ୍କା", "or-IN", "1500"],
  ];
  for (const [text, lang, expected] of extra) {
    const r = parseAmount(text, lang);
    assert.equal(r ? r.amount : null, expected, `${lang}: ${text}`);
  }
  assert.ok(INPUT_LANGS.every((l) => l.words), "all app languages have word parsers");
});

test("amountToWords", () => {
  assert.equal(amountToWords(247), "two hundred forty-seven");
  assert.equal(amountToWords(125000), "one lakh twenty-five thousand");
  assert.equal(amountToWords(10000000), "one crore");
  assert.equal(amountToWords(15), "fifteen");
});

test("formatINR uses Indian grouping", () => {
  assert.equal(formatINR("247"), "247");
  assert.equal(formatINR("150000"), "1,50,000");
  assert.equal(formatINR("247.5"), "247.5");
  assert.equal(formatINR("12345678"), "1,23,45,678");
});

test("normalizeDigits covers Indic scripts", () => {
  assert.equal(normalizeDigits("०१२३४५६७८९"), "0123456789");
  assert.equal(normalizeDigits("೦೧೨೩೪೫೬೭೮೯"), "0123456789");
  assert.equal(normalizeDigits("୦୧୨୩୪୫୬୭୮୯"), "0123456789");
});

test("language tables", () => {
  assert.equal(CUSTOMER_LANGS.length, 11);
  for (const l of CUSTOMER_LANGS) {
    const p = l.phrase("247");
    assert.ok(p.includes("247"), l.code);
  }
  assert.equal(CUSTOMER_LANGS[1].phrase("247"), "कृपया 247 रुपये का भुगतान करने के लिए स्कैन करें");
  assert.equal(CUSTOMER_LANGS[2].phrase("247"), "தயவுசெய்து 247 ரூபாய் செலுத்த ஸ்கேன் செய்யுங்கள்");
  assert.equal(INPUT_LANGS.length, 11);
});

test("fuzzy romanised matches alone do not produce an amount", () => {
  assert.equal(parseAmount("those are santalis rupee those are santalis", "ta-IN"), null);
  assert.equal(parseAmount("santalis", "en-IN"), null);
  // Devanagari single fuzzy word is still allowed (speech spellings vary)
  assert.equal(parseAmount("सैंतालिस", "hi-IN").amount, "47");
});

test("studio: pay phrases, paid sound bytes, rupee words and phrase cards cover all languages", () => {
  for (const l of CUSTOMER_LANGS) {
    const p = l.pay("247", "Test Shop");
    assert.ok(p.includes("247") && p.includes("Test Shop"), l.code);
    assert.ok(l.rupee.length > 0, l.code);
    const paid = l.paid("247");
    assert.ok(paid.includes("247"), `${l.code} paid with amount`);
    const generic = l.paid("");
    assert.ok(generic.length > 5 && !generic.includes("undefined"), `${l.code} paid generic`);
    for (const k of ["cash", "either", "sayCash", "sayUpi"]) assert.ok(l[k]("247").includes("247"), `${l.code} ${k}`);
    assert.ok(l.either("247").includes("UPI"), `${l.code} either mentions UPI`);
    assert.ok(l.sayUpi("247").includes("UPI"), `${l.code} sayUpi mentions UPI`);
    assert.ok(l.payCash("247", "Test Shop").includes("Test Shop") && l.payCash("247", "Test Shop").includes("247"), `${l.code} payCash`);
    assert.ok(l.paidCash("247").includes("247"), `${l.code} paidCash amount`);
    assert.ok(l.paidCash("").length > 5 && !l.paidCash("").includes("undefined"), `${l.code} paidCash generic`);
  }
  assert.equal(CUSTOMER_LANGS[1].pay("247", "Test Shop"), "Test Shop को 247 रुपये का भुगतान करें");
  assert.equal(CUSTOMER_LANGS[2].pay("247", "Test Shop"), "Test Shop அவர்களுக்கு 247 ரூபாய் செலுத்துங்கள்");
  assert.equal(CUSTOMER_LANGS[0].paid("499"), "I have paid 499 rupees — please check");
  assert.equal(CUSTOMER_LANGS[1].paid("499"), "मैंने 499 रुपये भुगतान कर दिए हैं — कृपया जाँच लें");
  assert.equal(CUSTOMER_LANGS[0].cash("247"), "Please pay 247 rupees in cash");
  assert.equal(CUSTOMER_LANGS[0].either("247"), "Please pay 247 rupees — cash or UPI");
  assert.equal(CUSTOMER_LANGS[0].payCash("247", "Test Shop"), "Pay 247 rupees in cash to Test Shop");
  assert.equal(CUSTOMER_LANGS[0].paidCash("499"), "I have paid 499 rupees in cash — please check");
  assert.equal(CUSTOMER_LANGS[0].sayCash("247"), "247 rupees in cash");
  assert.equal(CUSTOMER_LANGS[0].sayUpi("247"), "247 rupees by UPI");
  assert.equal(CUSTOMER_LANGS[1].cash("247"), "कृपया 247 रुपये नकद दें");
  assert.equal(CUSTOMER_LANGS[2].payCash("247", "Test Shop"), "Test Shop அவர்களுக்கு 247 ரூபாயை ரொக்கமாக கொடுங்கள்");
  assert.equal(PHRASES.length, 7);
  assert.equal(PHRASES[5].en, "I have paid in cash — please check");
  assert.equal(PHRASES[6].en, "Can I pay in cash or UPI?");
  for (const ph of PHRASES) for (const l of CUSTOMER_LANGS) assert.ok(ph.tr[l.code], `${l.code} missing phrase`);
  for (const l of INPUT_LANGS) assert.ok(l.rupee.length > 0, l.code);
});

test("studio: About / Privacy / Tutorial text exists in all 11 languages", () => {
  assert.deepEqual(Object.keys(INFO_TEXT).sort(), CUSTOMER_LANGS.map((l) => l.code).sort());
  for (const l of CUSTOMER_LANGS) {
    const t = INFO_TEXT[l.code];
    assert.ok(t, l.code);
    for (const k of ["about", "privacy", "tutorial", "listen", "stop", "close"]) assert.ok(t.ui[k] && t.ui[k].length > 0, `${l.code} ui.${k}`);
    assert.ok(t.about.length >= 2 && t.about.every((x) => x.length > 20), `${l.code} about`);
    assert.ok(t.privacy.length >= 4 && t.privacy.every((x) => x.length > 20), `${l.code} privacy`);
    assert.equal(t.tutorial.length, 6, `${l.code} tutorial steps`);
    for (const s of t.tutorial) assert.ok(s.title && s.text && s.text.length > 10, `${l.code} step`);
    assert.ok(JSON.stringify(t).includes("BoloPe") && !JSON.stringify(t).includes("Bolo Pay"), `${l.code} BoloPe brand`);
    assert.ok(t.tutorial[1].text.includes("UPI") && t.tutorial[2].text.includes("UPI"), `${l.code} tutorial cash/UPI mention`);
  }
});

test("studio: UI text exists in all 11 languages with matching keys and placeholders", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const codes = CUSTOMER_LANGS.map((l) => l.code).sort();
  assert.deepEqual(Object.keys(UI_TEXT).sort(), codes);
  const refKeys = Object.keys(UI_TEXT["en-IN"]).sort();
  assert.ok(refKeys.length > 150, "UI string table should cover the whole app");
  const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  for (const code of codes) {
    const t = UI_TEXT[code];
    assert.deepEqual(Object.keys(t).sort(), refKeys, `${code} keys`);
    for (const k of refKeys) {
      assert.ok(typeof t[k] === "string" && t[k].trim().length > 0, `${code} ${k} non-empty`);
      assert.equal(placeholders(t[k]), placeholders(UI_TEXT["en-IN"][k]), `${code} ${k} placeholders`);
    }
    assert.ok(!JSON.stringify(t).includes("Bolo Pay"), `${code} brand`);
  }
  const html = readFileSync(`${docs}index.html`, "utf8");
  assert.ok(html.includes('from "./ui-i18n.js"'), "app imports UI translations");
  const used = new Set();
  for (const m of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) used.add(m[1]);
  for (const m of html.matchAll(/\btr\("([^"]+)"/g)) used.add(m[1]);
  for (const m of html.matchAll(/\btrIn\([^,]+,\s*"([^"]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 100, "index.html should use the UI string table broadly");
  for (const k of used) assert.ok(refKeys.includes(k), `index.html uses unknown UI key: ${k}`);
  for (const key of ["tabCollect", "iSpeak", "settingsBtn", "payeeProfile", "shareWa", "qrFullHint", "keypadTitle"]) {
    assert.ok(html.includes(key), `index.html references ${key}`);
  }
  for (const id of ["langBtn", "setUiChips"]) assert.ok(html.includes(`id="${id}"`), `language selector hook ${id}`);
  assert.ok(html.includes("navigator.serviceWorker.addEventListener"), "service worker update hook");
  assert.ok(html.includes("location.reload()"), "auto-reload on SW update");
  for (const page of ["home", "collect", "collect-pay", "pay", "pay-result", "talk", "talk-phrases", "settings", "settings-languages", "settings-display", "settings-payees", "settings-voice", "settings-app"]) {
    assert.ok(html.includes(`data-page="${page}"`), `multi-page route ${page}`);
  }
  for (const nav of ["home", "collect", "pay", "talk"]) assert.ok(html.includes(`data-nav="${nav}"`), `bottom nav ${nav}`);
  assert.ok(html.includes("data-nav-to"), "page navigation buttons");
  assert.ok(html.includes("const PAGE_PARENT"), "page hierarchy map");
  assert.ok(html.includes("function navigate"), "page navigator");
  assert.ok(html.includes("function renderRoute"), "page renderer");
  assert.ok(html.includes("function maybeAutoOpenQr"), "auto full-screen QR helper");
  assert.ok(html.includes("collectAutoQrKey"), "auto full-screen QR one-shot guard");
  for (const id of ["setFontChips", "setThemeChips", "setAccentChips", "setAccentCustom", "customAccentRow", "setAccentCustomHex"]) assert.ok(html.includes(`id="${id}"`), `display preference hook ${id}`);
  for (const hook of ['data-font-size="small"', 'data-font-size="large"', 'data-font-size="xlarge"', 'data-theme="dark"', 'data-theme="light"', 'data-accent="teal"', 'data-accent="violet"', 'data-accent="rose"', 'data-accent="orange"', 'data-accent="gold"', 'data-accent="slate"', 'data-accent="indigo"', 'data-accent="maroon"', 'boloPay.fontSize', 'boloPay.theme', 'boloPay.accent', 'boloPay.customAccent', 'boloPeApplyDisplay']) {
    assert.ok(html.includes(hook), `display preference hook ${hook}`);
  }
  const sw = readFileSync(`${docs}sw.js`, "utf8");
  assert.ok(sw.includes("./ui-i18n.js"), "UI translations precached");
});

test("display prefs: accent palette keeps WCAG contrast in light and dark", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const html = readFileSync(fileURLToPath(new URL("../docs/index.html", import.meta.url)), "utf8");
  const hexToLum = (hex) => {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const contrast = (a, b) => {
    const x = hexToLum(a), y = hexToLum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const vars = (block, label) => {
    assert.ok(block, `${label} rule exists`);
    const out = {};
    for (const k of ["accent", "accent-fg", "accent-soft", "accent-soft-fg"]) {
      const m = block.match(new RegExp(`--${k}:\\s*(#[0-9a-f]{6})`, "i"));
      assert.ok(m, `${label} defines --${k}`);
      out[k] = m[1];
    }
    return out;
  };
  const accents = ["forest", "teal", "indigo", "violet", "maroon", "rose", "orange", "gold", "slate"];
  const palettes = [];
  for (const a of accents) {
    const lightBlock = html.match(new RegExp(`html\\[data-accent="${a}"\\]\\s*\\{([^}]+)\\}`))?.[1];
    const darkBlock = html.match(new RegExp(`html\\[data-theme="dark"\\]\\[data-accent="${a}"\\]\\s*\\{([^}]+)\\}`))?.[1];
    const sysBlock = html.match(new RegExp(`html:not\\(\\[data-theme="light"\\]\\)\\[data-accent="${a}"\\]\\s*\\{([^}]+)\\}`))?.[1];
    palettes.push([`${a} light`, vars(lightBlock, `${a} light`), "#f4f0e6", "#fffdf7"]);
    const dark = vars(darkBlock, `${a} dark`);
    assert.deepEqual(vars(sysBlock, `${a} system dark`), dark, `${a} system dark matches dark`);
    palettes.push([`${a} dark`, dark, "#13120f", "#1d1b16"]);
  }
  for (const [label, p, bg, card] of palettes) {
    assert.ok(contrast(p.accent, p["accent-fg"]) >= 4.5, `${label} button text contrast`);
    assert.ok(contrast(p.accent, bg) >= 4.5, `${label} accent on bg contrast`);
    assert.ok(contrast(p.accent, card) >= 4.5, `${label} accent on card contrast`);
    assert.ok(contrast(p["accent-soft"], p["accent-soft-fg"]) >= 4.5, `${label} soft text contrast`);
  }
});

test("versioning: app version is consistent across VERSION, app, manifests, SW and package", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/, "semver");
  assert.equal(readFileSync(`${root}VERSION`, "utf8").trim(), APP_VERSION);
  const manifest = JSON.parse(readFileSync(`${docs}manifest.webmanifest`, "utf8"));
  assert.equal(manifest.version, APP_VERSION);
  const sw = readFileSync(`${docs}sw.js`, "utf8");
  assert.ok(sw.includes(`const APP_VERSION = "${APP_VERSION}"`), "SW version");
  assert.ok(sw.includes("bolo-pay-v${APP_VERSION}-r${CACHE_REV}"), "versioned SW cache");
  assert.ok(sw.includes("./version.js"), "version module precached");
  const twa = JSON.parse(readFileSync(`${root}store/twa-manifest.json`, "utf8"));
  assert.equal(twa.appVersionName, APP_VERSION);
  assert.equal(twa.appVersion, APP_VERSION);
  assert.ok(twa.appVersionCode >= 1);
  const pkg = readFileSync(`${root}package.blood`, "utf8");
  assert.ok(pkg.includes(`version: "${APP_VERSION}"`), "package.blood version");
  const html = readFileSync(`${docs}index.html`, "utf8");
  assert.ok(html.includes('from "./version.js"'), "app imports version");
  assert.ok(html.includes("APP_VERSION"), "app uses APP_VERSION");
  assert.ok(html.includes('id="appVersion"') && html.includes('class="app-version"'), "version UI hooks");
  assert.ok(html.includes(`v${APP_VERSION}`), "version shown in UI");
});

test("studio: recorded phrase fallback audio exists for all 11 languages and 7 phrases", async () => {
  const { statSync, readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  for (const l of CUSTOMER_LANGS) {
    for (let i = 0; i < PHRASES.length; i++) {
      const p = `${docs}audio/phrases/${l.code.toLowerCase()}/${i}.mp3`;
      assert.ok(statSync(p).size > 1500, `${l.code} phrase ${i} clip too small: ${p}`);
    }
  }
  assert.ok(statSync(`${docs}audio/chime.mp3`).size > 500, "chime.mp3 missing");
  const manifest = JSON.parse(readFileSync(`${docs}manifest.webmanifest`, "utf8"));
  assert.equal(manifest.name, "BoloPe — offline payment studio");
  assert.equal(manifest.short_name, "BoloPe");
  assert.equal(manifest.share_target.action, "./share-target");
  assert.equal(manifest.share_target.method, "POST");
  assert.equal(manifest.shortcuts.length, 3);
});

test("studio: WhatsApp share card and optional voice note hooks exist", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const html = readFileSync(`${docs}index.html`, "utf8");
  assert.ok(html.includes('id="shareWaBtn"'), "share button");
  assert.ok(html.includes('id="shareSendBtn"'), "share sheet send button");
  assert.ok(html.includes("function drawShareCard"), "BoloPe card renderer");
  assert.ok(html.includes("BoloPe · offline payment card"), "card footer");
  assert.ok(html.includes("MediaRecorder"), "voice note recorder");
  assert.ok(html.includes("navigator.share"), "Web Share API");
  assert.ok(html.includes("wa.me/?text="), "WhatsApp fallback link");
  const priv = readFileSync(`${docs}privacy.html`, "utf8");
  assert.ok(priv.includes("Voice note in Share to WhatsApp"), "privacy voice note");
});

test("studio: multiple payee profiles hooks exist", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const html = readFileSync(`${docs}index.html`, "utf8");
  assert.ok(html.includes("const MAX_PAYEES = 12"), "profile cap");
  assert.ok(html.includes("function currentPayee"), "active payee helper");
  assert.ok(html.includes("function selectPayee"), "switch profile");
  assert.ok(html.includes("function openInlineAdd"), "add profile inline");
  assert.ok(html.includes("function deleteSettingsPayee"), "delete profile");
  assert.ok(html.includes('id="payeeChips"'), "Collect profile chips");
  assert.ok(html.includes('id="setPayeeChips"'), "Settings profile chips");
  assert.ok(html.includes("activePayeeId"), "active profile persisted");
  assert.ok(html.includes("is already saved as"), "duplicate VPA check");
  const priv = readFileSync(`${docs}privacy.html`, "utf8");
  assert.ok(priv.includes("up to 12 pairs of UPI ID"), "privacy profiles");
});

test("studio: inset QR amount badge and display font assets exist", async () => {
  const { readFileSync, statSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const html = readFileSync(`${docs}index.html`, "utf8");
  assert.ok(html.includes("function drawQrAmountBadge"), "QR inset badge renderer");
  assert.ok(html.includes("QR_BADGE_FONT"), "badge font stack");
  assert.ok(html.includes("BoloPe Display"), "display font family");
  assert.ok(html.includes("fonts/bricolage-grotesque-latin.woff2"), "font asset referenced");
  assert.ok(statSync(`${docs}fonts/bricolage-grotesque-latin.woff2`).size > 20000, "font file exists");
  assert.ok(statSync(`${docs}fonts/OFL.txt`).size > 500, "font licence exists");
  const sw = readFileSync(`${docs}sw.js`, "utf8");
  assert.ok(sw.includes("./fonts/bricolage-grotesque-latin.woff2"), "font precached");
});

test("licensing: BoloPe is GPL-3.0-or-later and vendored notices stay compatible", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const license = readFileSync(`${root}LICENSE`, "utf8");
  assert.equal(readFileSync(`${docs}LICENSE`, "utf8"), license, "docs/LICENSE matches root LICENSE");
  assert.match(license, /GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/, "GPLv3 text");
  assert.ok(license.includes("GNU General Public License"), "GPL title");
  const readme = readFileSync(`${root}README.md`, "utf8");
  assert.ok(readme.includes("GPL-3.0-or-later"), "README license");
  assert.ok(readme.includes("LICENSE.upstream-upiqr"), "upstream MIT licence retained");
  const priv = readFileSync(`${docs}privacy.html`, "utf8");
  assert.ok(priv.includes("GPL-3.0-or-later"), "privacy license");
  assert.ok(priv.includes('<a href="LICENSE">LICENSE</a>'), "privacy links LICENSE");
  const tinyLicense = readFileSync(`${docs}vendor/tinyasr/LICENSE`, "utf8");
  assert.match(tinyLicense, /GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/, "TinyASR GPLv3 licence");
  const silero = readFileSync(`${docs}vendor/tinyasr/LICENSE-silero-vad.txt`, "utf8");
  assert.ok(/MIT/i.test(silero), "Silero VAD MIT licence");
  assert.ok(existsSync(`${docs}vendor/tinyasr/NOTICE-tinyasr.txt`), "TinyASR notice");
  assert.ok(existsSync(`${docs}vendor/shruti/NOTICE-needle.txt`), "needle/Shruti notice");
  const needleLicense = readFileSync(`${docs}vendor/shruti/LICENSE-needle.txt`, "utf8");
  assert.ok(needleLicense.includes("Apache License") && needleLicense.includes("Version 2.0"), "needle Apache-2.0 licence");
  assert.ok(readFileSync(`${docs}vendor/shruti/LICENSE-shruti.txt`, "utf8").includes("Apache License"), "Shruti Apache-2.0 licence");
  assert.ok(existsSync(`${docs}fonts/OFL.txt`), "Bricolage OFL licence");
  assert.ok(existsSync(`${docs}vendor/jsQR.js`), "jsQR vendored");
});

test("on-device engines: TinyASR and Shruti are pinned, vendored, precached and available for all 11 languages", async () => {
  const { readFileSync, existsSync, statSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const html = readFileSync(`${docs}index.html`, "utf8");
  const worker = readFileSync(`${docs}tinyasr-worker.js`, "utf8");
  const shrutiWorker = readFileSync(`${docs}shruti-worker.js`, "utf8");
  const sw = readFileSync(`${docs}sw.js`, "utf8");
  const notice = readFileSync(`${docs}vendor/tinyasr/NOTICE-tinyasr.txt`, "utf8");

  const commit = "39021c5372df3d311c9968583c60331e03ab097b";
  const base = `https://raw.githubusercontent.com/dkaraush/tinyasr/${commit}/models/`;
  assert.ok(notice.includes(commit), "notice pinned commit");
  assert.ok(html.includes(`const TINYASR_BASE = "${base}";`), "index pins TinyASR base URL");
  assert.ok(worker.includes(`https://raw.githubusercontent.com/dkaraush/tinyasr/${commit}/models/silero_vad.onnx.gz`), "worker pins VAD URL");
  assert.ok(worker.includes(`var VAD_SHA256 = '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'`), "worker pins VAD SHA-256");
  assert.ok(worker.includes("var VAD_BYTES = 1936861"), "worker pins VAD size");
  assert.ok(worker.includes("var CACHE_NAME = 'bolo-pay-tinyasr-v1'"), "worker cache name");
  assert.ok(worker.includes("var BEAM = 1"), "greedy beam width 1");
  assert.ok(worker.includes("DecompressionStream('gzip')"), "gzip model unpacking");
  assert.ok(worker.includes("if (hex !== sha256) throw new Error("), "SHA-256 mismatch rejected");
  for (const sym of ["tinyasr_load", "tinyasr_file_new", "tinyasr_file_push", "tinyasr_file_next", "tinyasr_file_finish"]) {
    assert.ok(worker.includes(sym), `worker calls ${sym}`);
  }
  assert.ok(worker.includes("tinyasr-relaxed.wasm") && worker.includes("tinyasr.wasm"), "relaxed engine with fallback");

  const expectedPacks = {
    "en-ru-uk.tzf.gz": ["5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53", 33400935],
    "hi-mr-ur.tzf.gz": ["5f537351717b1770462a9d5b5c073e02a8f861b7610afcf517f7b7127cff3840", 31845599],
    "ta-te-kn-ml.tzf.gz": ["650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853", 38749394],
    "bn.tzf.gz": ["acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791", 35834382],
    "gu-bn-pa-si-or-as.tzf.gz": ["5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d", 38290793],
  };
  const packs = {};
  for (const m of html.matchAll(/"([^"]+\.tzf\.gz)": \{ url: TINYASR_BASE \+ "([^"]+)", sha256: "([0-9a-f]{64})", bytes: (\d+), model: "([^"]+)" \}/g)) {
    packs[m[1]] = { url: m[2], sha256: m[3], bytes: Number(m[4]), model: m[5] };
  }
  assert.deepEqual(Object.keys(packs).sort(), Object.keys(expectedPacks).sort(), "all five language-group packs");
  for (const [file, [sha, bytes]] of Object.entries(expectedPacks)) {
    assert.equal(packs[file].url, file, `${file} URL`);
    assert.equal(packs[file].sha256, sha, `${file} SHA-256`);
    assert.equal(packs[file].bytes, bytes, `${file} byte size`);
    assert.ok(notice.includes(file) && notice.includes(sha) && notice.includes(String(bytes)), `${file} pinned in NOTICE`);
  }
  const expectedTinyModels = {
    "en-IN": ["en-ru-uk.tzf.gz", "en"],
    "hi-IN": ["hi-mr-ur.tzf.gz", "hi"],
    "mr-IN": ["hi-mr-ur.tzf.gz", "mr"],
    "ta-IN": ["ta-te-kn-ml.tzf.gz", "ta"],
    "te-IN": ["ta-te-kn-ml.tzf.gz", "te"],
    "kn-IN": ["ta-te-kn-ml.tzf.gz", "kn"],
    "ml-IN": ["ta-te-kn-ml.tzf.gz", "ml"],
    "bn-IN": ["bn.tzf.gz", "bn"],
    "gu-IN": ["gu-bn-pa-si-or-as.tzf.gz", "gu"],
    "pa-IN": ["gu-bn-pa-si-or-as.tzf.gz", "pa"],
    "or-IN": ["gu-bn-pa-si-or-as.tzf.gz", "or"],
  };
  const models = {};
  for (const m of html.matchAll(/"([a-z]{2}-IN)": \{ file: "([^"]+)", lang: "([a-z]+)" \}/g)) {
    models[m[1]] = [m[2], m[3]];
  }
  assert.deepEqual(Object.keys(models).sort(), INPUT_LANGS.map((l) => l.code).sort(), "TinyASR covers all 11 app languages");
  assert.deepEqual(models, expectedTinyModels, "TinyASR language to pack mapping");
  assert.ok(html.includes('new Worker("tinyasr-worker.js")'), "page uses TinyASR worker");

  const shrutiSha = {
    "hi-IN": ["https://huggingface.co/udgamlabs/Shruti/resolve/main/shruti.cact", "b189e954aaed4a9fd41acbad3ac05e486381e96325b22a4c695b9ea5153d7065", 29546527],
    "en-IN": ["https://huggingface.co/udgamlabs/Shruti/resolve/main/shruti.cact", "b189e954aaed4a9fd41acbad3ac05e486381e96325b22a4c695b9ea5153d7065", 29546527],
    "ta-IN": ["https://huggingface.co/udgamlabs/shruti-tamil/resolve/main/shruti-tamil.cact", "8202f454350fb9ca2d2115ef5e81332c99de93b7c2f7c06fc9d2457995a4dec8", 29743335],
    "te-IN": ["https://huggingface.co/udgamlabs/shruti-telugu/resolve/main/shruti-telugu.cact", "197166720f32163bc2102ebf9dc0374d51ec9928175649071da92d943cca0d9e", 29742633],
    "kn-IN": ["https://huggingface.co/udgamlabs/shruti-kannada/resolve/main/shruti-kannada.cact", "492cdfdea934061edfefd14f2bd1e0255468adc8d0f0e3e9c2847cee69d5d5d8", 29742447],
    "ml-IN": ["https://huggingface.co/udgamlabs/shruti-malayalam/resolve/main/shruti-malayalam.cact", "5c8e3904c6fcbe984a26140835026ebb30f0df29596860ca5b9dabdc64513372", 29743065],
    "mr-IN": ["https://huggingface.co/udgamlabs/shruti-marathi/resolve/main/shruti-marathi.cact", "f51a92944cc25515e703518cfef5ec9c52bf0db4cf91741530ebdded1df5bb05", 29659445],
    "bn-IN": ["https://huggingface.co/udgamlabs/shruti-bengali/resolve/main/shruti-bengali.cact", "0a423c25f534e2099b43bc4e826018978c44a9f523cea19125686883a2a7c572", 29742459],
    "gu-IN": ["https://huggingface.co/udgamlabs/shruti-gujarati/resolve/main/shruti-gujarati.cact", "23fd52c8edb36b24383c70b82d6dd21bfa7b070ca1606b15510e75bbf3822e1f", 29742045],
    "pa-IN": ["https://huggingface.co/udgamlabs/shruti-punjabi/resolve/main/shruti-punjabi.cact", "30d8f09ceac37a0d009f480896e3daac123dde94d1e2e913a0983ecdcde7fa36", 29742303],
    "or-IN": ["https://huggingface.co/udgamlabs/shruti-odia/resolve/main/shruti-odia.cact", "e2818089abbd521b2224c01eec0d40e926673427d1abb0f78c27ebcfef71541d", 29742249],
  };
  const shrutiModels = {};
  for (const m of html.matchAll(/"([a-z]{2}-IN)": \{ model: "([^"]+)", url: "([^"]+)", sha256: "([0-9a-f]{64})", bytes: (\d+), lang: ("[a-z]+"|null) \}/g)) {
    shrutiModels[m[1]] = { model: m[2], url: m[3], sha256: m[4], bytes: Number(m[5]), lang: m[6] === "null" ? null : JSON.parse(m[6]) };
  }
  assert.deepEqual(Object.keys(shrutiModels).sort(), INPUT_LANGS.map((l) => l.code).sort(), "Shruti covers all 11 app languages");
  for (const [code, [url, sha, bytes]] of Object.entries(shrutiSha)) {
    assert.equal(shrutiModels[code].url, url, `${code} Shruti URL`);
    assert.equal(shrutiModels[code].sha256, sha, `${code} Shruti SHA-256`);
    assert.equal(shrutiModels[code].bytes, bytes, `${code} Shruti byte size`);
  }
  assert.equal(shrutiModels["en-IN"].lang, "en", "Shruti English uses en hint");
  assert.ok(html.includes('new Worker("shruti-worker.js")'), "page uses Shruti worker");
  assert.ok(html.includes('let sttEngine = storedStt === "shruti" || storedStt === "tinyasr" ? storedStt : "browser";'), "stored engine choice preserved");
  for (const value of ["browser", "tinyasr", "shruti"]) assert.ok(html.includes(`<option value="${value}"`), `engine option ${value}`);

  assert.ok(shrutiWorker.includes("importScripts('vendor/shruti/needle.js')"), "Shruti worker imports vendored needle");
  assert.ok(shrutiWorker.includes("var CACHE_NAME = 'bolo-pay-shruti-v1'"), "Shruti cache name");
  assert.ok(shrutiWorker.includes("_needle_load") && shrutiWorker.includes("_needle_transcribe"), "Shruti worker uses needle");
  assert.ok(shrutiWorker.includes("needle.wasm"), "Shruti worker loads needle wasm");

  for (const [file, sha] of [
    ["tinyasr.wasm", "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7"],
    ["tinyasr-relaxed.wasm", "02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d"],
  ]) {
    const p = `${docs}vendor/tinyasr/${file}`;
    assert.ok(statSync(p).size > 500000, `${file} vendored`);
    const got = createHash("sha256").update(readFileSync(p)).digest("hex");
    assert.equal(got, sha, `${file} SHA-256`);
    assert.ok(notice.includes(sha), `${file} hash in NOTICE`);
  }
  assert.ok(statSync(`${docs}vendor/shruti/needle.wasm`).size > 500000, "needle.wasm restored");
  assert.ok(statSync(`${docs}shruti-worker.js`).size > 4000, "Shruti worker restored");

  const assets = [...sw.matchAll(/^\s*"(\.\/[^"]+)",?\s*$/gm)].map((m) => m[1]);
  for (const a of [
    "./tinyasr-worker.js", "./capture-worklet.js",
    "./vendor/tinyasr/tinyasr.wasm", "./vendor/tinyasr/tinyasr-relaxed.wasm", "./vendor/tinyasr/LICENSE", "./vendor/tinyasr/NOTICE-tinyasr.txt", "./vendor/tinyasr/LICENSE-silero-vad.txt",
    "./shruti-worker.js", "./vendor/shruti/needle.js", "./vendor/shruti/needle.wasm", "./vendor/shruti/LICENSE-needle.txt", "./vendor/shruti/LICENSE-shruti.txt", "./vendor/shruti/NOTICE-needle.txt",
  ]) {
    assert.ok(assets.includes(a), `SW precaches ${a}`);
  }
  const cleanup = sw.split("\n").find((line) => line.includes("const old = keys.filter"));
  assert.ok(cleanup && cleanup.includes('k.startsWith("bolo-pay-v")') && cleanup.includes("k !== CACHE"), "old app shell caches cleaned");
  assert.ok(!/tinyasr|shruti|share/.test(cleanup), "both model caches and share stash survive updates");
  assert.ok(Number(sw.match(/const CACHE_REV = (\d+)/)[1]) >= 10, "SW cache rev bumped");

  for (const l of CUSTOMER_LANGS) {
    const t = INFO_TEXT[l.code];
    assert.ok(t.privacy.some((p) => p.includes("TinyASR") && p.includes("Shruti")), `${l.code} privacy mentions both engines`);
    assert.ok(!/35 MB|30 MB/.test(JSON.stringify(t)), `${l.code} info has no stale one-engine size copy`);
    const dir = l.code === "en-IN" ? "en-US" : l.code;
    const desc = readFileSync(`${docs}../store/fastlane/metadata/android/${dir}/full_description.txt`, "utf8");
    assert.ok(desc.includes("TinyASR") && desc.includes("Shruti"), `${dir} store description mentions both engines`);
    assert.ok(desc.includes("GPL-3.0-or-later"), `${dir} store description license`);
    assert.ok(!/35 MB|30 MB/.test(desc), `${dir} store description has no stale one-engine size copy`);
  }
});

test("settings: downloaded speech model info hooks and localized labels exist", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const html = readFileSync(`${docs}index.html`, "utf8");
  for (const id of ["downloadedModels", "downloadedModelsTotal"]) assert.ok(html.includes(`id="${id}"`), `settings model info element ${id}`);
  for (const key of ["downloadedModelsTitle", "downloadedModelsNote", "downloadedModelsEmpty", "downloadedModelsTotal"]) {
    assert.ok(html.includes(`data-i18n="${key}"`), `settings model info label ${key}`);
  }
  assert.ok(html.includes("function refreshDownloadedModels"), "downloaded model refresh helper");
  assert.ok(html.includes("bolo-pay-tinyasr-v1") && html.includes("bolo-pay-shruti-v1"), "downloaded model helper reads both caches");
  assert.ok(html.includes("TINYASR_VAD"), "download info includes Silero VAD entry");
  assert.ok(html.includes("caches.keys()") || html.includes("cache.keys()"), "download info reads Cache Storage keys");
  assert.ok((html.match(/refreshDownloadedModels\(/g) || []).length >= 2, "downloaded model info refreshes on settings/engine changes");
  const codes = CUSTOMER_LANGS.map((l) => l.code).sort();
  const oldShrutiKeys = ["micIdleShruti", "micListeningShruti", "shrutiVoiceOpt", "shrutiTranscribing", "shrutiPreparing", "shrutiDownloading", "shrutiUnavailableLang", "shrutiFirstUse", "shrutiNoModel", "shrutiShort", "shrutiNoSpeech", "shrutiMicHttps", "shrutiMicNotFound", "shrutiMicOpenFail", "shrutiConvertFail"];
  for (const code of codes) {
    const t = UI_TEXT[code];
    for (const k of oldShrutiKeys) assert.ok(typeof t[k] === "string" && t[k].trim().length > 0, `${code} ${k}`);
    for (const k of ["downloadedModelsTitle", "downloadedModelsNote", "downloadedModelsEmpty"]) {
      assert.ok(typeof t[k] === "string" && t[k].trim().length > 3, `${code} ${k}`);
    }
    assert.ok(t.downloadedModelsTotal.includes("{count}") && t.downloadedModelsTotal.includes("{size}"), `${code} downloadedModelsTotal placeholders`);
  }
});

test("studio: design language — The Talking Counter tokens, mark, icons, screenshots and emoji-free UI", async () => {
  const { readFileSync, existsSync, statSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const design = readFileSync(`${root}DESIGN.md`, "utf8");
  for (const phrase of [
    "The Talking Counter", "Creative concept", "Brand mark", "Colour system", "Typography",
    "Line iconography", "Motifs and surfaces", "Components", "Motion", "Voice and copy",
    "Accessibility", "Implementation map",
  ]) assert.ok(design.includes(phrase), `DESIGN.md covers ${phrase}`);
  assert.ok(design.includes("#14532d") && design.includes("#b42318") && design.includes("#f4f0e6"), "design palette documented");

  const html = readFileSync(`${docs}index.html`, "utf8");
  const sw = readFileSync(`${docs}sw.js`, "utf8");
  const manifest = JSON.parse(readFileSync(`${docs}manifest.webmanifest`, "utf8"));
  const readme = readFileSync(`${root}README.md`, "utf8");
  assert.ok(readme.includes("DESIGN.md"), "README links DESIGN.md");
  for (const hook of [
    "BoloPe design language", 'class="svg-sprite"', 'id="i-mark"', 'id="i-camera"', 'id="i-share"',
    "--bolo-stamp", "--bolo-finder", "prefers-reduced-motion", "prefers-color-scheme", "finder",
    "fonts/bricolage-grotesque-latin.woff2", 'href="icons/icon.svg"',
  ]) assert.ok(html.includes(hook), `index implements design hook ${hook}`);
  assert.ok(html.includes("function drawShareCard") && html.includes("#f4f0e6"), "share card follows paper palette");

  const emoji = /[\u{1F000}-\u{1FAFF}]/u;
  assert.ok(!emoji.test(html), "index.html has no emoji icons");
  assert.ok(!emoji.test(JSON.stringify(UI_TEXT)), "UI translations have no emoji icons");
  assert.ok(!emoji.test(readFileSync(`${docs}ui-i18n.js`, "utf8")), "ui-i18n source has no emoji icons");

  const iconSvg = readFileSync(`${docs}icons/icon.svg`, "utf8");
  assert.ok(iconSvg.includes("<svg") && iconSvg.includes("#14532d") && iconSvg.includes("#fffdf7"), "brand icon SVG palette");
  assert.ok(iconSvg.includes('aria-label="BoloPe"'), "brand icon SVG label");
  const pngSize = (file) => {
    const b = readFileSync(file);
    assert.equal(b.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${file} PNG signature`);
    return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
  };
  assert.equal(pngSize(`${docs}icons/icon-180.png`), "180x180", "180px icon");
  assert.equal(pngSize(`${docs}icons/icon-192.png`), "192x192", "192px icon");
  assert.equal(pngSize(`${docs}icons/icon-512.png`), "512x512", "512px icon");
  assert.ok(statSync(`${docs}icons/icon.svg`).size > 300, "icon.svg exists");
  for (const icon of manifest.icons) assert.ok(existsSync(`${docs}${icon.src}`), `manifest icon ${icon.src}`);
  assert.equal(manifest.background_color, "#f4f0e6", "manifest paper background");
  assert.equal(manifest.theme_color, "#14532d", "manifest forest theme");
  assert.ok(manifest.screenshots.length >= 4, "manifest screenshot coverage");
  for (const shot of manifest.screenshots) {
    const file = `${docs}${shot.src}`;
    assert.ok(existsSync(file), `screenshot exists ${shot.src}`);
    const size = pngSize(file);
    assert.equal(size, shot.sizes, `${shot.src} matches manifest size`);
  }
  for (const file of ["1-onboarding.png", "2-collect-hindi.png", "3-pay-scan.png", "4-talk-tamil.png", "5-tutorial-tamil.png"]) {
    assert.ok(existsSync(`${docs}screenshots/${file}`), `screenshot ${file} present`);
  }

  assert.ok(sw.includes("./icons/icon.svg"), "SW precaches SVG brand icon");
  assert.ok(Number(sw.match(/const CACHE_REV = (\d+)/)[1]) >= 11, "SW cache rev bumped for design pass");
  const cleanup = sw.split("\n").find((line) => line.includes("const old = keys.filter"));
  assert.ok(cleanup && cleanup.includes("bolo-pay-v") && cleanup.includes("k !== CACHE"), "design pass keeps cache cleanup scoped");
  assert.ok(!/tinyasr|shruti|share/.test(cleanup), "design pass keeps model/share caches");
});

test("speech: offline recorded fallback covers dynamic amounts in all 11 languages", async () => {
  const { readFileSync, existsSync, readdirSync, statSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const docs = fileURLToPath(new URL("../docs/", import.meta.url));
  const html = readFileSync(`${docs}index.html`, "utf8");
  const sw = readFileSync(`${docs}sw.js`, "utf8");
  const MARK = "__BOLO_AMT__";
  const builders = {
    phrase: (l) => l.phrase(MARK),
    cash: (l) => l.cash(MARK),
    either: (l) => l.either(MARK),
    sayUpi: (l) => l.sayUpi(MARK),
    sayCash: (l) => l.sayCash(MARK),
    paid: (l) => l.paid(MARK),
    paidCash: (l) => l.paidCash(MARK),
  };
  const expected = [];
  for (const lang of CUSTOMER_LANGS) {
    const dir = `${docs}audio/speech/${lang.code.toLowerCase()}/`;
    for (let d = 0; d <= 9; d++) {
      const f = `${dir}d${d}.mp3`;
      assert.ok(existsSync(f) && statSync(f).size > 400, `${lang.code} digit ${d} clip`);
      expected.push(`./audio/speech/${lang.code.toLowerCase()}/d${d}.mp3`);
    }
    const point = `${dir}point.mp3`;
    assert.ok(existsSync(point) && statSync(point).size > 400, `${lang.code} decimal-point clip`);
    expected.push(`./audio/speech/${lang.code.toLowerCase()}/point.mp3`);
    for (const [key, make] of Object.entries(builders)) {
      const text = String(make(lang));
      const idx = text.indexOf(MARK);
      assert.ok(idx >= 0, `${lang.code} ${key} includes amount placeholder`);
      const pre = text.slice(0, idx), post = text.slice(idx + MARK.length);
      for (const [side, part] of [["pre", pre], ["post", post]]) {
        if (!part.trim()) continue;
        const name = `${key}-${side}.mp3`;
        const f = `${dir}${name}`;
        assert.ok(existsSync(f) && statSync(f).size > 400, `${lang.code} ${name} clip`);
        expected.push(`./audio/speech/${lang.code.toLowerCase()}/${name}`);
      }
    }
  }
  const assets = [...sw.matchAll(/^\s*"(\.\/[^"]+)",?\s*$/gm)].map((m) => m[1]);
  for (const a of expected) assert.ok(assets.includes(a), `SW precaches ${a}`);
  const onDisk = [];
  const walk = (rel) => {
    for (const ent of readdirSync(`${docs}${rel}`, { withFileTypes: true })) {
      const p = `${rel}${ent.name}`;
      if (ent.isDirectory()) walk(`${p}/`);
      else if (p.endsWith(".mp3")) onDisk.push(`./${p}`);
    }
  };
  walk("audio/speech/");
  assert.equal(onDisk.length, expected.length, "speech clip manifest matches files on disk");
  for (const p of onDisk) assert.ok(assets.includes(p), `SW precaches generated clip ${p}`);

  for (const hook of [
    "function speechTemplateUrls", "function speechAmountUrls", "function findVoiceNow",
    "function ensureAudioContext", "function playSpeechUrls", "decodeAudioData",
    "audio/speech/", 'id="infoVoiceNote"',
  ]) assert.ok(html.includes(hook), `index implements speech fallback hook ${hook}`);
  assert.ok((html.match(/speechTemplateUrls\(/g) || []).length >= 5, "collect/pay/talk/paid use template fallback");
  assert.ok(Number(sw.match(/const CACHE_REV = (\d+)/)[1]) >= 12, "SW cache rev bumped for speech fallback");

  for (const code of CUSTOMER_LANGS.map((l) => l.code)) {
    const t = UI_TEXT[code];
    assert.ok(typeof t.voiceUnavailableNote === "string" && t.voiceUnavailableNote.trim().length > 5, `${code} voiceUnavailableNote`);
  }
});
