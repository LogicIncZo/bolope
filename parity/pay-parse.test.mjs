import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAmount, extractDigits, amountToWords, formatINR, CUSTOMER_LANGS, INPUT_LANGS, PHRASES, normalizeDigits } from "../docs/pay-parse.js";
import { INFO_TEXT } from "../docs/info-i18n.js";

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
