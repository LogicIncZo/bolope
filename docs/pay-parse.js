// BoloPe — amount parsing and language tables.
// Pure functions, no DOM: tested by parity/pay-parse.test.mjs.

// ---------- digits ----------

const DIGIT_SCRIPTS = [
  [0x0966, 0x096f], // Devanagari
  [0x09e6, 0x09ef], // Bengali
  [0x0a66, 0x0a6f], // Gurmukhi
  [0x0ae6, 0x0aef], // Gujarati
  [0x0b66, 0x0b6f], // Oriya
  [0x0be6, 0x0bef], // Tamil
  [0x0c66, 0x0c6f], // Telugu
  [0x0ce6, 0x0cef], // Kannada
  [0x0d66, 0x0d6f], // Malayalam
  [0x0660, 0x0669], // Arabic-Indic
];

export function normalizeDigits(text) {
  let out = "";
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    let mapped = ch;
    for (const [lo, hi] of DIGIT_SCRIPTS) {
      if (cp >= lo && cp <= hi) { mapped = String.fromCharCode(48 + (cp - lo)); break; }
    }
    out += mapped;
  }
  return out;
}

export function formatINR(amount) {
  const [intPart, frac] = String(amount).split(".");
  let x = intPart.replace(/^0+(?=\d)/, "");
  if (x.length > 3) {
    const last3 = x.slice(-3);
    let rest = x.slice(0, -3);
    const groups = [];
    while (rest.length > 2) { groups.unshift(rest.slice(-2)); rest = rest.slice(0, -2); }
    if (rest) groups.unshift(rest);
    x = groups.join(",") + "," + last3;
  }
  return frac ? `${x}.${frac}` : x;
}

const MAX_AMOUNT = 10000000; // ₹1 crore sanity cap

/** Finds a numeric amount in the transcript (any script digits). Returns canonical string or null. */
export function extractDigits(text) {
  const norm = normalizeDigits(text);
  // Indian or western grouping inside numbers: 1,50,000.50
  const m = norm.match(/\d[\d,]*(?:\.\d{1,2})?/);
  if (!m) return null;
  const cleaned = m[0].replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0 || val > MAX_AMOUNT) return null;
  let out = cleaned;
  if (out.includes(".")) {
    out = out.replace(/0+$/, "").replace(/\.$/, "");
    out = out.replace(/^0+(?=\d)/, "");
  } else {
    out = out.replace(/^0+(?=\d)/, "");
  }
  return Number(out) > 0 ? out : null;
}

// ---------- English words ----------

export function amountToWords(n) {
  const ones = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function below100(x) { return x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? "-" + ones[x % 10] : ""); }
  function below1000(x) {
    const h = Math.floor(x / 100), r = x % 100;
    if (!h) return below100(r);
    return ones[h] + " hundred" + (r ? " " + below100(r) : "");
  }
  let x = Math.trunc(Number(n));
  if (!Number.isFinite(x) || x < 0) return "";
  if (x === 0) return "zero";
  const parts = [];
  const crore = Math.floor(x / 10000000); x %= 10000000;
  const lakh = Math.floor(x / 100000); x %= 100000;
  const thousand = Math.floor(x / 1000); x %= 1000;
  if (crore) parts.push(below1000(crore) + " crore");
  if (lakh) parts.push(below100(lakh) + " lakh");
  if (thousand) parts.push(below100(thousand) + " thousand");
  if (x) parts.push(below1000(x));
  return parts.join(" ");
}

// ---------- shared word-to-number ----------

function editDistance(a, b) {
  const s = Array.from(a), t = Array.from(b);
  const dp = Array.from({ length: s.length + 1 }, (_, i) => i);
  for (let j = 1; j <= t.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= s.length; i++) {
      const tmp = dp[i];
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (s[i - 1] === t[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[s.length];
}

function makeDict(entries) {
  const map = new Map();
  for (const [key, value] of entries) {
    if (Array.isArray(key)) { for (const k of key) map.set(k.normalize("NFC"), value); }
    else map.set(key.normalize("NFC"), value);
  }
  return map;
}

function tokenize(text) {
  // Keep number tokens whole (including 1,50,000.50) so mixed digit/word
  // transcripts such as "200 அண்ட் 50 8" can be evaluated together.
  const norm = normalizeDigits(text).toLowerCase();
  const out = [];
  const re = /\d[\d,]*(?:\.\d+)?|[^\s.,!?;:"'()₹|।॥₹$&+\-]+/g;
  let m;
  while ((m = re.exec(norm))) {
    let t = m[0];
    if (/^\d/.test(t)) t = t.replace(/,/g, "");
    out.push(t.normalize("NFC"));
  }
  return out;
}

function lookupValue(token, dict) {
  const t = token.normalize("NFC");
  if (dict.has(t)) return dict.get(t);
  const len = Array.from(t).length;
  if (len < 5) return undefined;
  const threshold = len < 8 ? 1 : 2;
  let best = threshold + 1;
  let values = new Set();
  for (const [k, v] of dict) {
    const kl = Array.from(k).length;
    if (Math.abs(kl - len) > threshold) continue;
    const d = editDistance(t, k);
    if (d < best) { best = d; values = new Set([v]); }
    else if (d === best) values.add(v);
  }
  if (best <= threshold && values.size === 1) return [...values][0];
  return undefined;
}

// Spoken conjunctions between number chunks, across the 11 app languages.
const CONNECTORS = new Set([
  "and", "plus", "aur", "or",
  "और", "व", "एवं", "अंड", "एंड",
  "அண்ட்", "மற்றும்", "மேலும்",
  "అండ్", "మరియు",
  "ಅಂಡ್", "ಮತ್ತು",
  "ആൻഡ്", "ഒപ്പം", "കൂടാതെ",
  "অ্যান্ড", "এবং", "ও",
  "એન્ડ", "અને",
  "ਅੰਡ", "ਅਤੇ",
  "ଆଣ୍ଡ", "ଏବଂ", "ଓ",
].map((x) => x.normalize("NFC")));

// "200 rupees 50 paise" must not become 250. When a paise word follows a
// small chunk, move that chunk to the fractional part (200.50).
const PAISE = new Set([
  "paise", "paisa", "paisey", "paisay",
  "पैसे", "पैसा", "पैसें",
  "பைசா", "பைஸா",
  "పైసలు", "పైసా",
  "ಪೈಸೆ", "പൈസ", "പൈസെ",
  "পয়সা", "পঁয়সা", "પૈસા", "ਪੈਸੇ", "ପଇସା", "ପଇସେ",
].map((x) => x.normalize("NFC")));

function wordsToNumber(tokens, dict, fillers, opts = {}) {
  let total = 0, current = 0, found = 0, exact = 0, digits = 0, words = 0;
  let pendingConnector = false;
  let lastSmall = 0;
  for (const tok of tokens) {
    if (!tok) continue;
    if (CONNECTORS.has(tok)) { pendingConnector = true; continue; }
    if (PAISE.has(tok)) {
      if (lastSmall > 0 && lastSmall < 100) {
        current -= lastSmall;
        current += lastSmall / 100;
      }
      lastSmall = 0;
      pendingConnector = false;
      continue;
    }
    if (fillers.has(tok)) continue;
    const nt = tok.normalize("NFC");

    // Recognisers often return digits for part of a number and words for the
    // rest, or join chunks with "and"/"அண்ட்" ("200 அண்ட் 58"). Parse both
    // through the same place-value accumulator instead of grabbing the first
    // digit match.
    if (/^\d+(?:\.\d+)?$/.test(nt)) {
      let val = Number(nt);
      if (!Number.isFinite(val)) { pendingConnector = false; continue; }
      if (nt.includes(".") && !/^\d+\.\d{1,2}$/.test(nt)) { pendingConnector = false; continue; }
      found++;
      digits++;
      // Tamil STT can collapse a spoken tens+unit pair into one digit token:
      // "200 அண்ட் 508" means 200 + (50 + 8) = 258. Only repair this after a
      // connector and a round-hundred/thousand base, so standalone 508 stays 508.
      if (opts.taRepair && pendingConnector && /^[1-9]0[1-9]$/.test(nt)) {
        const base = total + current;
        if (base > 0 && base % 100 === 0) val = Number(nt.slice(0, 2)) + Number(nt.slice(2));
      }
      if (val === 0) { pendingConnector = false; continue; }
      // Digit chunks are additive components (200 + 58, 200 + 50 + 8);
      // word place values below still multiply the preceding small number.
      current += val;
      lastSmall = val < 100 ? val : 0;
      pendingConnector = false;
      continue;
    }

    const isExact = dict.has(nt);
    const v = lookupValue(tok, dict);
    if (v === undefined) continue;
    found++;
    words++;
    if (isExact) exact++;
    pendingConnector = false;
    if (v === 0) continue;
    if (v < 100) { current += v; lastSmall = v; }
    else if (v < 1000) { current = (current === 0 ? 1 : current) * v; lastSmall = 0; }
    else { total += (current === 0 ? 1 : current) * v; current = 0; lastSmall = 0; }
  }
  return found ? { value: total + current, found, exact, digits, words } : null;
}

// ---------- English ----------

const EN_ENTRIES = [
  [["zero"], 0], [["one", "a"], 1], [["two"], 2], [["three"], 3], [["four"], 4], [["five"], 5],
  [["six"], 6], [["seven"], 7], [["eight"], 8], [["nine"], 9], [["ten"], 10],
  [["eleven"], 11], [["twelve"], 12], [["thirteen"], 13], [["fourteen"], 14], [["fifteen"], 15],
  [["sixteen"], 16], [["seventeen"], 17], [["eighteen"], 18], [["nineteen"], 19],
  [["twenty"], 20], [["thirty"], 30], [["forty", "fourty"], 40], [["fifty"], 50], [["sixty"], 60],
  [["seventy"], 70], [["eighty"], 80], [["ninety"], 90],
  [["hundred"], 100], [["thousand", "thousands"], 1000],
  [["lakh", "lakhs", "lac", "lacs", "lak"], 100000],
  [["million"], 1000000], [["crore", "crores", "cr"], 10000000],
];
const EN_FILLERS = new Set(["rupees", "rupee", "rupaye", "rupaya", "rs", "inr", "only", "please", "pay", "scan", "to", "the", "for", "and", "amount", "tak"]);
const EN_DICT = makeDict(EN_ENTRIES);

// ---------- Hindi (Devanagari + romanised Hinglish) ----------

const HI_ENTRIES = [
  [["शून्य"], 0], [["एक"], 1], [["दो"], 2], [["तीन"], 3], [["चार"], 4], [["पाँच", "पांच", "पाच"], 5],
  [["छह", "छः", "छे"], 6], [["सात"], 7], [["आठ"], 8], [["नौ"], 9], [["दस"], 10],
  [["ग्यारह", "ग्यारा"], 11], [["बारह"], 12], [["तेरह"], 13], [["चौदह"], 14], [["पंद्रह", "पन्द्रह"], 15],
  [["सोलह"], 16], [["सत्रह"], 17], [["अठारह", "अठरह"], 18], [["उन्नीस", "उन्निस"], 19],
  [["बीस"], 20], [["इक्कीस", "इकीस"], 21], [["बाईस", "बाइस"], 22], [["तेईस", "तेइस"], 23],
  [["चौबीस", "चोबीस"], 24], [["पच्चीस", "पचीस"], 25], [["छब्बीस"], 26], [["सत्ताईस", "सताईस"], 27],
  [["अट्ठाईस", "अठाईस", "अट्ठाइस"], 28], [["उनतीस", "उन्तीस"], 29], [["तीस"], 30],
  [["इकतीस", "इकत्तीस"], 31], [["बत्तीस", "बतीस"], 32], [["तैंतीस", "तैतीस"], 33],
  [["चौंतीस", "चौतीस"], 34], [["पैंतीस", "पैतीस"], 35], [["छत्तीस", "छतीस"], 36],
  [["सैंतीस", "सैतीस"], 37], [["अड़तीस", "अड़तीस"], 38], [["उनतालीस", "उन्तालीस"], 39],
  [["चालीस"], 40], [["इकतालीस", "इकतालिस"], 41], [["बयालीस", "बयालिस"], 42],
  [["तैंतालीस", "तैतालीस"], 43], [["चौवालीस", "चवालीस"], 44], [["पैंतालीस", "पैतालीस"], 45],
  [["छियालीस", "छयालीस"], 46], [["सैंतालीस", "सैतालीस", "सैंतालिस"], 47], [["अड़तालीस", "अड़तालीस"], 48],
  [["उनचास", "उन्चास"], 49], [["पचास"], 50], [["इक्यावन", "इक्यावन्न"], 51], [["बावन"], 52],
  [["तिरेपन", "तिरपन", "तेपन"], 53], [["चौवन", "चवन"], 54], [["पचपन"], 55], [["छप्पन"], 56],
  [["सत्तावन", "सतावन"], 57], [["अट्ठावन", "अठावन"], 58], [["उनसठ"], 59], [["साठ"], 60],
  [["इकसठ"], 61], [["बासठ"], 62], [["तिरेसठ", "तिरसठ"], 63], [["चौंसठ", "चौसठ"], 64],
  [["पैंसठ", "पैसठ"], 65], [["छियासठ", "छयासठ"], 66], [["सड़सठ"], 67], [["अड़सठ"], 68],
  [["उनहत्तर"], 69], [["सत्तर"], 70], [["इकहत्तर"], 71], [["बहत्तर"], 72], [["तिहत्तर"], 73],
  [["चौहत्तर"], 74], [["पचहत्तर"], 75], [["छिहत्तर"], 76], [["सतहत्तर"], 77], [["अठहत्तर"], 78],
  [["उन्नासी", "उन्यासी"], 79], [["अस्सी"], 80], [["इक्यासी"], 81], [["बयासी"], 82],
  [["तिरासी"], 83], [["चौरासी"], 84], [["पचासी"], 85], [["छियासी"], 86], [["सत्तासी"], 87],
  [["अट्ठासी"], 88], [["नवासी"], 89], [["नब्बे"], 90], [["इक्यानवे"], 91], [["बानवे"], 92],
  [["तिरानवे"], 93], [["चौरानवे"], 94], [["पंचानवे"], 95], [["छियानवे"], 96], [["सत्तानवे"], 97],
  [["अट्ठानवे"], 98], [["निन्यानवे"], 99],
  [["सौ", "सौं"], 100], [["हज़ार", "हजार"], 1000], [["लाख"], 100000], [["करोड़", "करोड"], 10000000],
];
const HI_FILLERS = new Set(["रुपये", "रुपए", "रुपया", "रुपयों", "रु", "मात्र", "स्कैन", "करें", "करो", "कीजिए", "भुगतान", "कृपया", "दो", "दीजिए", "का", "के", "को", "है", "हैं"].filter((x) => x !== "दो"));
const HI_DICT = makeDict(HI_ENTRIES);

const HINGLISH_ENTRIES = [
  [["shunya", "zero"], 0], [["ek", "aik"], 1], [["do", "doh"], 2], [["teen", "tin"], 3], [["char", "chaar"], 4],
  [["panch", "paanch", "pach"], 5], [["chhe", "chheh", "che", "chah"], 6], [["saat", "sat"], 7], [["aath", "ath"], 8],
  [["nau", "no"], 9], [["das", "dus"], 10], [["gyarah", "gyara"], 11], [["barah", "bara"], 12],
  [["terah", "tera"], 13], [["chaudah", "chauda"], 14], [["pandrah", "pandra"], 15], [["solah"], 16],
  [["satrah"], 17], [["atharah", "athra"], 18], [["unnis", "unnis", "unnees"], 19], [["bees", "bis", "bees"], 20],
  [["ikkees", "ikees"], 21], [["baais", "bais", "bayees"], 22], [["teis", "teees", "tees"], 23],
  [["chaubis", "chaubees"], 24], [["pachees", "pachchis"], 25], [["chhabbis", "chhabees"], 26],
  [["sattais", "sattaais"], 27], [["atthais", "athaais"], 28], [["unatees", "unnatees"], 29],
  [["tees", "tihs"], 30], [["ikattees", "ikattis"], 31], [["battees", "batteas"], 32],
  [["taintis", "taintees"], 33], [["chauntis", "chautees"], 34], [["paintis", "paintees"], 35],
  [["chhattis", "chhatees"], 36], [["saintis", "saintees", "saitis"], 37], [["adtees", "arteess", "adhtees"], 38],
  [["unchalis", "untalis"], 39], [["chalis", "chaalis"], 40], [["iktalis", "iktalees"], 41],
  [["bayalis", "bayalees"], 42], [["taintalis", "taintalees"], 43], [["chauvalis", "chavalis"], 44],
  [["paintalis", "paintalees"], 45], [["chhiyalis", "chhiyalees"], 46], [["saintalis", "saintalees", "saintaalis"], 47],
  [["adtalis", "adtalees"], 48], [["unchaas", "unchas"], 49], [["pachaas", "pachas"], 50],
  [["ikyavan", "ikyawan"], 51], [["bavan", "bawan"], 52], [["tirepan", "tirpan"], 53], [["chauvan", "chavan"], 54],
  [["pachpan", "pachhpan"], 55], [["chhappan", "chappan"], 56], [["sattavan", "satawan"], 57],
  [["atthavan", "athawan"], 58], [["unsath", "unsaath"], 59], [["saath", "sath"], 60], [["iksath"], 61],
  [["basath"], 62], [["tiresath", "tirsath"], 63], [["chaunsath"], 64], [["painsath"], 65],
  [["chhiyasath"], 66], [["sadsath"], 67], [["adsath"], 68], [["unhattar", "unhatter"], 69],
  [["sattar"], 70], [["ikhattar"], 71], [["bahattar", "behattar"], 72], [["tihattar"], 73],
  [["chauhattar"], 74], [["pachhattar", "pachattar"], 75], [["chihattar", "chhihattar"], 76],
  [["sathattar"], 77], [["athhattar"], 78], [["unyasi", "unasi"], 79], [["assi", "asee"], 80],
  [["ikyasi"], 81], [["bayasi"], 82], [["tirasi"], 83], [["chaurasi"], 84], [["pachasi"], 85],
  [["chhiyasi"], 86], [["sattasi"], 87], [["atthasi"], 88], [["navasi"], 89], [["nabbe"], 90],
  [["ikyanve"], 91], [["banve"], 92], [["tiranve"], 93], [["chauranve"], 94], [["panchanve"], 95],
  [["chhiyanve"], 96], [["sattanve"], 97], [["atthanve"], 98], [["ninyanve"], 99],
  [["sau", "so", "sow"], 100], [["hazar", "hazaar", "hajar"], 1000], [["lakh", "lac", "lak"], 100000],
  [["crore", "karod"], 10000000],
];
const HINGLISH_FILLERS = new Set(["rupaye", "rupaya", "rupee", "rupees", "rs", "only", "please", "scan", "pay", "karo", "karen", "karne", "ka", "ke", "ko", "dena", "dijiye", "bhugtan", "bhugtaan", "rupiya", "rupiye"]);
const HINGLISH_DICT = makeDict(HINGLISH_ENTRIES);

// ---------- Tamil (literary + colloquial) ----------

const TA_UNITS = ["ஒன்று", "இரண்டு", "மூன்று", "நான்கு", "ஐந்து", "ஆறு", "ஏழு", "எட்டு", "ஒன்பது"];
const TA_TENS_STEM = ["இருபத்து", "முப்பத்து", "நாற்பத்து", "ஐம்பத்து", "அறுபத்து", "எழுபத்து", "எண்பத்து", "தொண்ணூற்று"];
const TA_TENS_PLAIN = ["இருபது", "முப்பது", "நாற்பது", "ஐம்பது", "அறுபது", "எழுபது", "எண்பது", "தொண்ணூறு"];
const TA_TENS_COLLOQ = ["இருபத்தி", "முப்பத்தி", "நாப்பத்தி", "ஐம்பத்தி", "அறுபத்தி", "எழுபத்தி", "எண்பத்தி", "தொண்ணூற்றி"];
const TA_UNITS_COLLOQ = ["ஒண்ணு", "ரெண்டு", "மூணு", "நாலு", "அஞ்சு", "ஆறு", "ஏழு", "எட்டு", "ஒம்பது"];
const TA_VOWEL_SIGNS = { "அ": "", "ஆ": "ா", "இ": "ி", "ஈ": "ீ", "உ": "ு", "ஊ": "ூ", "எ": "ெ", "ஏ": "ே", "ஐ": "ை", "ஒ": "ொ", "ஓ": "ோ", "ஔ": "ௌ" };

function taJoin(stem, unit) {
  const first = Array.from(unit)[0];
  if (first in TA_VOWEL_SIGNS) {
    const chars = Array.from(stem);
    if (chars[chars.length - 1] === "ு") {
      return chars.slice(0, -1).join("") + TA_VOWEL_SIGNS[first] + Array.from(unit).slice(1).join("");
    }
  }
  return stem + unit;
}

function buildTamilEntries() {
  const e = [];
  const add = (word, v) => e.push([[word], v]);
  add("பூஜ்யம்", 0); add("சுழியம்", 0);
  // 1-10 literary + colloquial
  TA_UNITS.forEach((u, i) => add(u, i + 1));
  TA_UNITS_COLLOQ.forEach((u, i) => add(u, i + 1));
  add("இரு", 2); add("மூ", 3); add("நா", 4);
  add("பத்து", 10); add("பத்து", 10);
  const teens = ["பதினொன்று", "பன்னிரண்டு", "பதின்மூன்று", "பதினான்கு", "பதினைந்து", "பதினாறு", "பதினேழு", "பதினெட்டு", "பத்தொன்பது"];
  const teensC = ["பதினொண்ணு", "பன்னெண்டு", "பதிமூணு", "பதினாலு", "பதினஞ்சு", "பதினாறு", "பதினேழு", "பதினெட்டு", "பத்தொம்பது"];
  teens.forEach((w, i) => add(w, 11 + i));
  teensC.forEach((w, i) => add(w, 11 + i));
  // tens and fused 21-99
  TA_TENS_PLAIN.forEach((w, i) => add(w, (i + 2) * 10));
  TA_TENS_COLLOQ.forEach((w, i) => add(w, (i + 2) * 10));
  TA_TENS_STEM.forEach((stem, i) => {
    const base = (i + 2) * 10;
    TA_UNITS.forEach((u, j) => add(taJoin(stem, u), base + j + 1));
    TA_UNITS_COLLOQ.forEach((u, j) => add(taJoin(stem, u), base + j + 1));
  });
  // tens + unit as two tokens (plain stems are already in dict); also colloquial "நாப்பத்தி" etc covered.
  // hundreds
  const hundreds = [
    ["நூறு", 100], ["நூற்று", 100], ["நூத்து", 100],
    ["இருநூறு", 200], ["இருநூற்று", 200], ["இருநூத்து", 200], ["ரெண்டுநூறு", 200], ["ரெண்டு", 2],
    ["முந்நூறு", 300], ["முந்நூற்று", 300], ["மூணுநூறு", 300],
    ["நானூறு", 400], ["நானூற்று", 400], ["நாலுநூறு", 400],
    ["ஐந்நூறு", 500], ["ஐந்நூற்று", 500], ["அஞ்சுநூறு", 500],
    ["அறுநூறு", 600], ["அறுநூற்று", 600],
    ["எழுநூறு", 700], ["எழுநூற்று", 700],
    ["எண்ணூறு", 800], ["எண்ணூற்று", 800],
    ["தொள்ளாயிரம்", 900], ["தொள்ளாயிரத்து", 900],
  ];
  for (const [w, v] of hundreds) add(w, v);
  // thousands
  const thousands = [
    ["ஆயிரம்", 1000], ["ஆயிரத்து", 1000], ["ஓராயிரம்", 1000], ["ஆயிரம்", 1000],
    ["இரண்டாயிரம்", 2000], ["ரெண்டாயிரம்", 2000], ["ஈராயிரம்", 2000],
    ["மூவாயிரம்", 3000], ["மூணாயிரம்", 3000],
    ["நாலாயிரம்", 4000], ["நான்காயிரம்", 4000],
    ["ஐயாயிரம்", 5000], ["அஞ்சாயிரம்", 5000],
    ["ஆறாயிரம்", 6000], ["ஏழாயிரம்", 7000], ["எட்டாயிரம்", 8000], ["ஒன்பதாயிரம்", 9000],
  ];
  for (const [w, v] of thousands) add(w, v);
  // lakh / crore
  for (const [w, v] of [["லட்சம்", 100000], ["இலட்சம்", 100000], ["லட்சத்து", 100000], ["இலட்சத்து", 100000], ["இலட்சமே", 100000], ["கோடி", 10000000], ["கோடியே", 10000000]]) add(w, v);
  return e;
}

const TA_DICT = makeDict(buildTamilEntries());
const TA_FILLERS = new Set(["ரூபாய்", "ரூபா", "ரூ", "ரூபாய்கள்", "மட்டும்", "கொடுங்கள்", "கொடுக்க", "செலுத்த", "செலுத்துங்கள்", "தயவுசெய்து", "ஸ்கேன்", "பணம்", "கட்டணம்", "ஆக", "மொத்தம்"]);

// ---------- public parse ----------

/**
 * Parse an amount from a dictated transcript.
 * @param {string} transcript
 * @param {string} lang BCP-47 input language (e.g. "en-IN", "hi-IN", "ta-IN")
 * @returns {{amount: string, via: "digits"|"words"}|null}
 */
export function parseAmount(transcript, lang = "en-IN") {
  if (transcript == null) return null;
  const text = String(transcript).trim();
  if (!text) return null;

  const tokens = tokenize(text);
  const attempts = [];
  if (lang.startsWith("hi")) attempts.push([HI_DICT, HI_FILLERS, true], [HINGLISH_DICT, HINGLISH_FILLERS, false], [EN_DICT, EN_FILLERS, false]);
  else if (lang.startsWith("ta")) attempts.push([TA_DICT, TA_FILLERS, true], [EN_DICT, EN_FILLERS, false]);
  else attempts.push([EN_DICT, EN_FILLERS, false], [HINGLISH_DICT, HINGLISH_FILLERS, false]);
  const taRepair = lang.startsWith("ta");

  let best = null;
  for (const [dict, fillers, fuzzyOnlyOk] of attempts) {
    const r = wordsToNumber(tokens, dict, fillers, { taRepair });
    if (!r || r.value <= 0 || r.value > MAX_AMOUNT) continue;
    if (!fuzzyOnlyOk && r.exact === 0 && r.digits === 0) continue; // romanised/English dictionaries need at least one exact word or digit
    if (!best || r.found > best.found || (r.found === best.found && r.exact > best.exact)) {
      best = { amount: String(r.value), via: r.words === 0 ? "digits" : "words", found: r.found, exact: r.exact };
    }
  }
  if (!best) return null;
  let out = best.amount;
  if (out.includes(".")) out = out.replace(/0+$/, "").replace(/\.$/, "").replace(/^0+(?=\d)/, "");
  else out = out.replace(/^0+(?=\d)/, "");
  return Number(out) > 0 ? { amount: out, via: best.via } : null;
}

// ---------- languages for the app ----------

export const INPUT_LANGS = [
  { code: "en-IN", short: "EN", native: "English", words: true, rupee: "rupees" },
  { code: "hi-IN", short: "हि", native: "हिन्दी", words: true, rupee: "रुपये" },
  { code: "ta-IN", short: "த", native: "தமிழ்", words: true, rupee: "ரூபாய்" },
  { code: "te-IN", short: "తె", native: "తెలుగు", words: false, rupee: "రూపాయలు" },
  { code: "kn-IN", short: "ಕ", native: "ಕನ್ನಡ", words: false, rupee: "ರೂಪಾಯಿ" },
  { code: "ml-IN", short: "മ", native: "മലയാളം", words: false, rupee: "രൂപ" },
  { code: "mr-IN", short: "म", native: "मराठी", words: false, rupee: "रुपये" },
  { code: "bn-IN", short: "বা", native: "বাংলা", words: false, rupee: "টাকা" },
  { code: "gu-IN", short: "ગુ", native: "ગુજરાતી", words: false, rupee: "રૂપિયા" },
  { code: "pa-IN", short: "ਪੰ", native: "ਪੰਜਾਬੀ", words: false, rupee: "ਰੁਪਏ" },
  { code: "or-IN", short: "ଓ", native: "ଓଡ଼ିଆ", words: false, rupee: "ଟଙ୍କା" },
];

export const CUSTOMER_LANGS = [
  { code: "en-IN", short: "EN", native: "English", rupee: "rupees",
    phrase: (a) => `Please scan to pay ${a} rupees`,
    cash: (a) => `Please pay ${a} rupees in cash`,
    either: (a) => `Please pay ${a} rupees — cash or UPI`,
    pay: (a, n) => `Pay ${a} rupees to ${n}`,
    payCash: (a, n) => `Pay ${a} rupees in cash to ${n}`,
    paid: (a) => a ? `I have paid ${a} rupees — please check` : "I have paid — please check",
    paidCash: (a) => a ? `I have paid ${a} rupees in cash — please check` : "I have paid in cash — please check",
    sayUpi: (a) => `${a} rupees by UPI`,
    sayCash: (a) => `${a} rupees in cash` },
  { code: "hi-IN", short: "हि", native: "हिन्दी", rupee: "रुपये",
    phrase: (a) => `कृपया ${a} रुपये का भुगतान करने के लिए स्कैन करें`,
    cash: (a) => `कृपया ${a} रुपये नकद दें`,
    either: (a) => `कृपया ${a} रुपये नकद या UPI से दें`,
    pay: (a, n) => `${n} को ${a} रुपये का भुगतान करें`,
    payCash: (a, n) => `${n} को ${a} रुपये नकद दें`,
    paid: (a) => a ? `मैंने ${a} रुपये भुगतान कर दिए हैं — कृपया जाँच लें` : "मैंने भुगतान कर दिया है — कृपया जाँच लें",
    paidCash: (a) => a ? `मैंने ${a} रुपये नकद दे दिए हैं — कृपया जाँच लें` : "मैंने नकद दे दिया है — कृपया जाँच लें",
    sayUpi: (a) => `${a} रुपये UPI से`,
    sayCash: (a) => `${a} रुपये नकद` },
  { code: "ta-IN", short: "த", native: "தமிழ்", rupee: "ரூபாய்",
    phrase: (a) => `தயவுசெய்து ${a} ரூபாய் செலுத்த ஸ்கேன் செய்யுங்கள்`,
    cash: (a) => `தயவுசெய்து ${a} ரூபாயை ரொக்கமாக கொடுங்கள்`,
    either: (a) => `தயவுசெய்து ${a} ரூபாயை ரொக்கமாக அல்லது UPI மூலம் செலுத்துங்கள்`,
    pay: (a, n) => `${n} அவர்களுக்கு ${a} ரூபாய் செலுத்துங்கள்`,
    payCash: (a, n) => `${n} அவர்களுக்கு ${a} ரூபாயை ரொக்கமாக கொடுங்கள்`,
    paid: (a) => a ? `நான் ${a} ரூபாய் செலுத்திவிட்டேன் — சரிபார்க்கவும்` : "நான் செலுத்திவிட்டேன் — சரிபார்க்கவும்",
    paidCash: (a) => a ? `நான் ${a} ரூபாயை ரொக்கமாக கொடுத்துவிட்டேன் — சரிபார்க்கவும்` : "நான் ரொக்கமாக கொடுத்துவிட்டேன் — சரிபார்க்கவும்",
    sayUpi: (a) => `${a} ரூபாய் UPI மூலம்`,
    sayCash: (a) => `${a} ரூபாய் ரொக்கம்` },
  { code: "te-IN", short: "తె", native: "తెలుగు", rupee: "రూపాయలు",
    phrase: (a) => `దయచేసి ${a} రూపాయలు చెల్లించడానికి స్కాన్ చేయండి`,
    cash: (a) => `దయచేసి ${a} రూపాయలు నగదుగా ఇవ్వండి`,
    either: (a) => `దయచేసి ${a} రూపాయలు నగదుగా లేదా UPI ద్వారా చెల్లించండి`,
    pay: (a, n) => `${n} కి ${a} రూపాయలు చెల్లించండి`,
    payCash: (a, n) => `${n} కి ${a} రూపాయలు నగదుగా ఇవ్వండి`,
    paid: (a) => a ? `నేను ${a} రూపాయలు చెల్లించాను — దయచేసి చూడండి` : "నేను చెల్లించాను — దయచేసి చూడండి",
    paidCash: (a) => a ? `నేను ${a} రూపాయలు నగదుగా ఇచ్చాను — దయచేసి చూడండి` : "నేను నగదుగా ఇచ్చాను — దయచేసి చూడండి",
    sayUpi: (a) => `${a} రూపాయలు UPI ద్వారా`,
    sayCash: (a) => `${a} రూపాయలు నగదు` },
  { code: "kn-IN", short: "ಕ", native: "ಕನ್ನಡ", rupee: "ರೂಪಾಯಿ",
    phrase: (a) => `ದಯವಿಟ್ಟು ${a} ರೂಪಾಯಿ ಪಾವತಿಸಲು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ`,
    cash: (a) => `ದಯವಿಟ್ಟು ${a} ರೂಪಾಯಿ ನಗದಾಗಿ ಕೊಡಿ`,
    either: (a) => `ದಯವಿಟ್ಟು ${a} ರೂಪಾಯಿ ನಗದಾಗಿ ಅಥವಾ UPI ಮೂಲಕ ಪಾವತಿಸಿ`,
    pay: (a, n) => `${n} ಗೆ ${a} ರೂಪಾಯಿ ಪಾವತಿಸಿ`,
    payCash: (a, n) => `${n} ಗೆ ${a} ರೂಪಾಯಿ ನಗದಾಗಿ ಕೊಡಿ`,
    paid: (a) => a ? `ನಾನು ${a} ರೂಪಾಯಿ ಪಾವತಿಸಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ` : "ನಾನು ಪಾವತಿಸಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ",
    paidCash: (a) => a ? `ನಾನು ${a} ರೂಪಾಯಿ ನಗದಾಗಿ ಕೊಟ್ಟಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ` : "ನಾನು ನಗದಾಗಿ ಕೊಟ್ಟಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ",
    sayUpi: (a) => `${a} ರೂಪಾಯಿ UPI ಮೂಲಕ`,
    sayCash: (a) => `${a} ರೂಪಾಯಿ ನಗದು` },
  { code: "ml-IN", short: "മ", native: "മലയാളം", rupee: "രൂപ",
    phrase: (a) => `ദയവായി ${a} രൂപ അടയ്ക്കാൻ സ്കാൻ ചെയ്യുക`,
    cash: (a) => `ദയവായി ${a} രൂപ പണമായി നൽകുക`,
    either: (a) => `ദയവായി ${a} രൂപ പണമായി അല്ലെങ്കിൽ UPI വഴി അടയ്ക്കുക`,
    pay: (a, n) => `${n} ന് ${a} രൂപ നൽകുക`,
    payCash: (a, n) => `${n} ന് ${a} രൂപ പണമായി നൽകുക`,
    paid: (a) => a ? `ഞാൻ ${a} രൂപ അടച്ചു — ദയവായി പരിശോധിക്കുക` : "ഞാൻ അടച്ചു — ദയവായി പരിശോധിക്കുക",
    paidCash: (a) => a ? `ഞാൻ ${a} രൂപ പണമായി നൽകി — ദയവായി പരിശോധിക്കുക` : "ഞാൻ പണമായി നൽകി — ദയവായി പരിശോധിക്കുക",
    sayUpi: (a) => `${a} രൂപ UPI വഴി`,
    sayCash: (a) => `${a} രൂപ പണം` },
  { code: "mr-IN", short: "म", native: "मराठी", rupee: "रुपये",
    phrase: (a) => `कृपया ${a} रुपये भरण्यासाठी स्कॅन करा`,
    cash: (a) => `कृपया ${a} रुपये रोखीने द्या`,
    either: (a) => `कृपया ${a} रुपये रोख किंवा UPI ने द्या`,
    pay: (a, n) => `${n} यांना ${a} रुपये द्या`,
    payCash: (a, n) => `${n} यांना ${a} रुपये रोखीने द्या`,
    paid: (a) => a ? `मी ${a} रुपये दिले आहेत — कृपया तपासा` : "मी दिले आहेत — कृपया तपासा",
    paidCash: (a) => a ? `मी ${a} रुपये रोखीने दिले आहेत — कृपया तपासा` : "मी रोखीने दिले आहेत — कृपया तपासा",
    sayUpi: (a) => `${a} रुपये UPI ने`,
    sayCash: (a) => `${a} रुपये रोख` },
  { code: "bn-IN", short: "বা", native: "বাংলা", rupee: "টাকা",
    phrase: (a) => `অনুগ্রহ করে ${a} টাকা দেওয়ার জন্য স্ক্যান করুন`,
    cash: (a) => `অনুগ্রহ করে ${a} টাকা নগদ দিন`,
    either: (a) => `অনুগ্রহ করে ${a} টাকা নগদ বা UPI-তে দিন`,
    pay: (a, n) => `${n} কে ${a} টাকা দিন`,
    payCash: (a, n) => `${n} কে ${a} টাকা নগদ দিন`,
    paid: (a) => a ? `আমি ${a} টাকা দিয়েছি — অনুগ্রহ করে দেখুন` : "আমি দিয়েছি — অনুগ্রহ করে দেখুন",
    paidCash: (a) => a ? `আমি ${a} টাকা নগদ দিয়েছি — অনুগ্রহ করে দেখুন` : "আমি নগদ দিয়েছি — অনুগ্রহ করে দেখুন",
    sayUpi: (a) => `${a} টাকা UPI-তে`,
    sayCash: (a) => `${a} টাকা নগদ` },
  { code: "gu-IN", short: "ગુ", native: "ગુજરાતી", rupee: "રૂપિયા",
    phrase: (a) => `કૃપા કરીને ${a} રૂપિયા ચૂકવવા માટે સ્કૅન કરો`,
    cash: (a) => `કૃપા કરીને ${a} રૂપિયા રોકડમાં આપો`,
    either: (a) => `કૃપા કરીને ${a} રૂપિયા રોકડમાં અથવા UPI થી ચૂકવો`,
    pay: (a, n) => `${n} ને ${a} રૂપિયા ચૂકવો`,
    payCash: (a, n) => `${n} ને ${a} રૂપિયા રોકડમાં આપો`,
    paid: (a) => a ? `મેં ${a} રૂપિયા ચૂકવ્યા છે — કૃપા કરીને તપાસો` : "મેં ચૂકવ્યા છે — કૃપા કરીને તપાસો",
    paidCash: (a) => a ? `મેં ${a} રૂપિયા રોકડમાં આપ્યા છે — કૃપા કરીને તપાસો` : "મેં રોકડમાં આપ્યા છે — કૃપા કરીને તપાસો",
    sayUpi: (a) => `${a} રૂપિયા UPI થી`,
    sayCash: (a) => `${a} રૂપિયા રોકડમાં` },
  { code: "pa-IN", short: "ਪੰ", native: "ਪੰਜਾਬੀ", rupee: "ਰੁਪਏ",
    phrase: (a) => `ਕਿਰਪਾ ਕਰਕੇ ${a} ਰੁਪਏ ਦੇਣ ਲਈ ਸਕੈਨ ਕਰੋ`,
    cash: (a) => `ਕਿਰਪਾ ਕਰਕੇ ${a} ਰੁਪਏ ਨਕਦ ਦਿਓ`,
    either: (a) => `ਕਿਰਪਾ ਕਰਕੇ ${a} ਰੁਪਏ ਨਕਦ ਜਾਂ UPI ਨਾਲ ਦਿਓ`,
    pay: (a, n) => `${n} ਨੂੰ ${a} ਰੁਪਏ ਦਿਓ`,
    payCash: (a, n) => `${n} ਨੂੰ ${a} ਰੁਪਏ ਨਕਦ ਦਿਓ`,
    paid: (a) => a ? `ਮੈਂ ${a} ਰੁਪਏ ਦੇ ਦਿੱਤੇ ਹਨ — ਕਿਰਪਾ ਕਰਕੇ ਵੇਖੋ` : "ਮੈਂ ਦੇ ਦਿੱਤੇ ਹਨ — ਕਿਰਪਾ ਕਰਕੇ ਵੇਖੋ",
    paidCash: (a) => a ? `ਮੈਂ ${a} ਰੁਪਏ ਨਕਦ ਦੇ ਦਿੱਤੇ ਹਨ — ਕਿਰਪਾ ਕਰਕੇ ਵੇਖੋ` : "ਮੈਂ ਨਕਦ ਦੇ ਦਿੱਤੇ ਹਨ — ਕਿਰਪਾ ਕਰਕੇ ਵੇਖੋ",
    sayUpi: (a) => `${a} ਰੁਪਏ UPI ਨਾਲ`,
    sayCash: (a) => `${a} ਰੁਪਏ ਨਕਦ` },
  { code: "or-IN", short: "ଓ", native: "ଓଡ଼ିଆ", rupee: "ଟଙ୍କା",
    phrase: (a) => `ଦୟାକରି ${a} ଟଙ୍କା ଦେବା ପାଇଁ ସ୍କାନ୍ କରନ୍ତୁ`,
    cash: (a) => `ଦୟାକରି ${a} ଟଙ୍କା ନଗଦ ଦିଅନ୍ତୁ`,
    either: (a) => `ଦୟାକରି ${a} ଟଙ୍କା ନଗଦ କିମ୍ବା UPI ରେ ଦିଅନ୍ତୁ`,
    pay: (a, n) => `${n} ଙ୍କୁ ${a} ଟଙ୍କା ଦିଅନ୍ତୁ`,
    payCash: (a, n) => `${n} ଙ୍କୁ ${a} ଟଙ୍କା ନଗଦ ଦିଅନ୍ତୁ`,
    paid: (a) => a ? `ମୁଁ ${a} ଟଙ୍କା ଦେଇଛି — ଦୟାକରି ଦେଖନ୍ତୁ` : "ମୁଁ ଦେଇଛି — ଦୟାକରି ଦେଖନ୍ତୁ",
    paidCash: (a) => a ? `ମୁଁ ${a} ଟଙ୍କା ନଗଦ ଦେଇଛି — ଦୟାକରି ଦେଖନ୍ତୁ` : "ମୁଁ ନଗଦ ଦେଇଛି — ଦୟାକରି ଦେଖନ୍ତୁ",
    sayUpi: (a) => `${a} ଟଙ୍କା UPI ରେ`,
    sayCash: (a) => `${a} ଟଙ୍କା ନଗଦ` },
];

// Short bilingual phrase cards for the Talk tab. Primary text is shown/spoken
// in the other person's language; English is the gloss.
export const PHRASES = [
  {
    en: "Please scan the QR to pay",
    tr: {
      "en-IN": "Please scan the QR to pay",
      "hi-IN": "भुगतान के लिए कृपया QR स्कैन करें",
      "ta-IN": "பணம் செலுத்த தயவுசெய்து QR ஸ்கேன் செய்யுங்கள்",
      "te-IN": "చెల్లించడానికి దయచేసి QR స్కాన్ చేయండి",
      "kn-IN": "ಪಾವತಿಸಲು ದಯವಿಟ್ಟು QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
      "ml-IN": "അടയ്ക്കാൻ ദയവായി QR സ്കാൻ ചെയ്യുക",
      "mr-IN": "भरण्यासाठी कृपया QR स्कॅन करा",
      "bn-IN": "টাকা দিতে অনুগ্রহ করে QR স্ক্যান করুন",
      "gu-IN": "ચૂકવવા માટે કૃપા કરીને QR સ્કૅન કરો",
      "pa-IN": "ਭੁਗਤਾਨ ਲਈ ਕਿਰਪਾ ਕਰਕੇ QR ਸਕੈਨ ਕਰੋ",
      "or-IN": "ଦେବା ପାଇଁ ଦୟାକରି QR ସ୍କାନ୍ କରନ୍ତୁ",
    },
  },
  {
    en: "Please show the QR code",
    tr: {
      "en-IN": "Please show the QR code",
      "hi-IN": "कृपया QR कोड दिखाएँ",
      "ta-IN": "தயவுசெய்து QR குறியீட்டைக் காட்டுங்கள்",
      "te-IN": "దయచేసి QR కోడ్ చూపండి",
      "kn-IN": "ದಯವಿಟ್ಟು QR ಕೋಡ್ ತೋರಿಸಿ",
      "ml-IN": "ദയവായി QR കോഡ് കാണിക്കുക",
      "mr-IN": "कृपया QR कोड दाखवा",
      "bn-IN": "অনুগ্রহ করে QR কোড দেখান",
      "gu-IN": "કૃપા કરીને QR કોડ બતાવો",
      "pa-IN": "ਕਿਰਪਾ ਕਰਕੇ QR ਕੋਡ ਦਿਖਾਓ",
      "or-IN": "ଦୟାକରି QR କୋଡ୍ ଦେଖାନ୍ତୁ",
    },
  },
  {
    en: "How much should I pay?",
    tr: {
      "en-IN": "How much should I pay?",
      "hi-IN": "मुझे कितना भुगतान करना है?",
      "ta-IN": "நான் எவ்வளவு செலுத்த வேண்டும்?",
      "te-IN": "నేను ఎంత చెల్లించాలి?",
      "kn-IN": "ನಾನು ಎಷ್ಟು ಪಾವತಿಸಬೇಕು?",
      "ml-IN": "ഞാൻ എത്ര നൽകണം?",
      "mr-IN": "मला किती द्यायचे?",
      "bn-IN": "আমাকে কত টাকা দিতে হবে?",
      "gu-IN": "મારે કેટલા ચૂકવવા છે?",
      "pa-IN": "ਮੈਨੂੰ ਕਿੰਨੇ ਦੇਣੇ ਹਨ?",
      "or-IN": "ମୁଁ କେତେ ଦେବି?",
    },
  },
  {
    en: "Payment received, thank you",
    tr: {
      "en-IN": "Payment received, thank you",
      "hi-IN": "भुगतान प्राप्त हुआ, धन्यवाद",
      "ta-IN": "பணம் கிடைத்தது, நன்றி",
      "te-IN": "చెల్లింపు అందింది, ధన్యవాదాలు",
      "kn-IN": "ಪಾವತಿ ಸಿಕ್ಕಿತು, ಧನ್ಯವಾದಗಳು",
      "ml-IN": "പേയ്മെന്റ് ലഭിച്ചു, നന്ദി",
      "mr-IN": "पेमेंट मिळाले, धन्यवाद",
      "bn-IN": "পেমেন্ট পেয়েছি, ধন্যবাদ",
      "gu-IN": "પેમેન્ટ મળ્યું, આભાર",
      "pa-IN": "ਭੁਗਤਾਨ ਮਿਲ ਗਿਆ, ਧੰਨਵਾਦ",
      "or-IN": "ପେମେଣ୍ଟ ମିଳିଲା, ଧନ୍ୟବାଦ",
    },
  },
  {
    en: "I have paid — please check",
    tr: {
      "en-IN": "I have paid — please check",
      "hi-IN": "मैंने भुगतान कर दिया है — कृपया जाँच लें",
      "ta-IN": "நான் செலுத்திவிட்டேன் — சரிபார்க்கவும்",
      "te-IN": "నేను చెల్లించాను — దయచేసి చూడండి",
      "kn-IN": "ನಾನು ಪಾವತಿಸಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ",
      "ml-IN": "ഞാൻ അടച്ചു — ദയവായി പരിശോധിക്കുക",
      "mr-IN": "मी दिले आहेत — कृपया तपासा",
      "bn-IN": "আমি দিয়েছি — অনুগ্রহ করে দেখুন",
      "gu-IN": "મેં ચૂકવ્યા છે — કૃપા કરીને તપાસો",
      "pa-IN": "ਮੈਂ ਦੇ ਦਿੱਤੇ ਹਨ — ਕਿਰਪਾ ਕਰਕੇ ਵੇਖੋ",
      "or-IN": "ମୁଁ ଦେଇଛି — ଦୟାକରି ଦେଖନ୍ତୁ",
    },
  },
  {
    en: "I have paid in cash — please check",
    tr: {
      "en-IN": "I have paid in cash — please check",
      "hi-IN": "मैंने नकद दे दिया है — कृपया जाँच लें",
      "ta-IN": "நான் ரொக்கமாக கொடுத்துவிட்டேன் — சரிபார்க்கவும்",
      "te-IN": "నేను నగదుగా ఇచ్చాను — దయచేసి చూడండి",
      "kn-IN": "ನಾನು ನಗದಾಗಿ ಕೊಟ್ಟಿದ್ದೇನೆ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ",
      "ml-IN": "ഞാൻ പണമായി നൽകി — ദയവായി പരിശോധിക്കുക",
      "mr-IN": "मी रोखीने दिले आहेत — कृपया तपासा",
      "bn-IN": "আমি নগদ দিয়েছি — অনুগ্রহ করে দেখুন",
      "gu-IN": "મેં રોકડમાં આપ્યા છે — કૃપા કરીને તપાસો",
      "pa-IN": "ਮੈਂ ਨਕਦ ਦੇ ਦਿੱਤੇ ਹਨ — ਕਿਰਪਾ ਕਰਕੇ ਵੇਖੋ",
      "or-IN": "ମୁଁ ନଗଦ ଦେଇଛି — ଦୟାକରି ଦେଖନ୍ତୁ",
    },
  },
  {
    en: "Can I pay in cash or UPI?",
    tr: {
      "en-IN": "Can I pay in cash or UPI?",
      "hi-IN": "क्या मैं नकद या UPI से भुगतान कर सकता हूँ?",
      "ta-IN": "நான் ரொக்கமாகவோ UPI-யிலோ செலுத்தலாமா?",
      "te-IN": "నేను నగదుగా లేదా UPI ద్వారా చెల్లించవచ్చా?",
      "kn-IN": "ನಾನು ನಗದಾಗಿ ಅಥವಾ UPI ಮೂಲಕ ಪಾವತಿಸಬಹುದೇ?",
      "ml-IN": "എനിക്ക് പണമായി അല്ലെങ്കിൽ UPI വഴി അടയ്ക്കാമോ?",
      "mr-IN": "मी रोख किंवा UPI ने भरू शकतो का?",
      "bn-IN": "আমি কি নগদ বা UPI দিয়ে দিতে পারি?",
      "gu-IN": "હું રોકડમાં અથવા UPI થી ચૂકવી શકું?",
      "pa-IN": "ਕੀ ਮੈਂ ਨਕਦ ਜਾਂ UPI ਨਾਲ ਭੁਗਤਾਨ ਕਰ ਸਕਦਾ ਹਾਂ?",
      "or-IN": "ମୁଁ ନଗଦ କିମ୍ବା UPI ରେ ଦେଇପାରିବି କି?",
    },
  },
];
