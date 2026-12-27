# BoloPe — personas and journey audit (2026-12-27)

Product: **BoloPe** (formerly Bolo Pay), the offline PWA in `docs/` at https://bolope.cashlessconsumer.in/.
This document defines the merchant and consumer personas separately and audits each journey step by step. It is a working audit, not marketing copy: gaps are listed at the end.

## How this audit was run

- Date: 2026-12-27. Build: local `docs/` served over `http://127.0.0.1:8145`, service worker cache v12 active at audit time; current cache `bolo-pay-v19`.
- Browser: headless Chromium via agent-browser, viewport 390×844 (portrait phone), two languages: merchant **hi-IN**, consumer **ta-IN**.
- Instrumentation: `speechSynthesis.speak`, `HTMLMediaElement.play` and `navigator.wakeLock.request/release` were wrapped in the page to record *what* was spoken/played. No audible sound or real microphone/camera was used, so "spoken" below means the app called TTS/played the clip with the stated text, not that a human heard it.
- Automated checks: `node --test parity/pay-parse.test.mjs` → 60/60 pass (includes UPI and cash phrases, exact English/Hindi/Tamil strings, 7 phrase cards, 11-language UI block parity, multi-page route hooks, display preference hooks, version consistency, all 77 clips + chime, manifest name/share target/shortcuts).
- **Post-audit pass (later 2026-12-27):** UI design refresh plus an inset amount badge in the QR (ECC H first, then Q/M fallback). Verified in Chromium: the QR now decodes with the badge across 5 cases (Shop One/₹247, a 50-character shop name/₹150000, Tamil shop name/₹125, Hindi shop name/₹5, Big Bazaar/₹99999999), full-screen QR and the 1080×1440 WhatsApp share card both decode to the same UPI intent; role labels and mode hints were shortened (e.g. “How they pay”, “Show the QR — they scan and pay.”) and a bundled Bricolage Grotesque display font was added. Some strings quoted in the earlier rows are the wording from the first audit pass.
- Not exercised in this pass: real camera QR scanning (`Scan UPI QR`), real microphone speech recognition (browser STT or TinyASR), installing the PWA/TWA, and real UPI-app hand-off. QR platform paths were exercised via shared links/QR images and the same rendering/scanning code as earlier tests.

---

## Persona A — Merchant (the phone on the counter)

**Who:** a small shop, stall, tea shop or service counter that takes payment by UPI QR, cash, or both. The phone is usually the shop's Android phone, sometimes handed to the customer to look at.

**Languages:** speaks one language (audit: Hindi). Customers speak another (audit: Tamil). The UI language defaults to *I speak* (11 languages) and can be set independently via the header 🌐 button or Settings → App language; the amount and customer-facing voice must be in the customer's language.

**Goals (jobs to be done):**
1. Tell the customer the exact amount quickly, even when they share no language.
2. Get paid — by showing a UPI QR **or** asking for cash when that is what they want.
3. Let the customer hear the amount and the request in their own language.
4. Work with no network, no sign-up, no bank login, and without typing a UPI ID unless a QR is actually needed.
5. Not misquote an amount when switching between languages or payment modes.

**Constraints and environment:**
- Low-end Android, portrait, possibly slow network; must work offline after first load.
- Noisy counter; short loud sentences are better than paragraphs.
- Shared device; no personal account or cloud sync.
- Merchant may not know English UI labels; voice and visual amount carry the meaning.

**What BoloPe stores for this persona (local only):** `payee` (UPI ID + shop name), `collectPayMode` (`upi` / `cash` / `either`), `inputLang` / `custLang`, `recentAmounts` (last 4), `speechRate`, `chime`, `announce`, onboarding flag, STT engine choice.

**Permissions:** microphone only if the merchant taps the mic (browser voice sends audio to the browser's speech service while online; TinyASR keeps it local after a one-time ~35 MB model pack per language group); camera only if scanning own UPI QR. No account, no location, no contacts.

**Success signals:** amount shown + said correctly; QR present only when UPI is chosen; cash phrase spoken without needing UPI details; customer can confirm payment back.

**Out of scope:** settlement confirmation, receipts, order items, refunds, POS ledger.

### Merchant journey audit

| # | Step | Expected | Evidence from this run | Status |
| --- | --- | --- | --- | --- |
| M1 | First open & onboarding | Sees BoloPe brand; picks "I speak" (Hindi) and "They speak" (Tamil); onboarding closes | Title `BoloPe — offline payment studio`; brand `₹ BoloPe`; onboarding brand `₹ BoloPe`; after picking hi-IN/ta-IN, `#onboard` hidden and pair pill `हिन्दी → தமிழ்` | Pass |
| M2 | Identify persona on screen | Merchant lane is clearly marked, tabs explain role | Collect role tag renders `🏪 Merchant · Collect a payment`; tab aria-label "Merchant: collect a payment" | Pass |
| M3 | Set own UPI payee (only if UPI) | Inline VPA + name saved, or scan own QR; hidden once saved | Saved `testshop@upi` / `Test Shop`; inline form hidden; QR rendered (107,584 ink pixels in earlier full-QR check; QR `show` state true) | Pass |
| M4 | Enter amount | Quick chips / keypad / voice; last used amounts remembered; localised amount shown | Clicked ₹100 chip → `₹100`, words "one hundred", localised `100 ரூபாய்`; recent chip `₹100`; after reload recent list persisted `₹50 ₹200 ₹100` (earlier run) and `₹100` in this run | Pass |
| M5 | Choose UPI / QR mode | Phrase says scan to pay in customer language; QR visible; full-screen QR available | Default mode: phrase `தயவுசெய்து 100 ரூபாய் செலுத்த ஸ்கேன் செய்யுங்கள்`; QR shown; `fullQrBtn` visible/enabled; money phrase spoken via TTS capture (ta-IN, rate 0.92) | Pass |
| M6 | Choose Cash mode | No QR / UPI ID required; phrase says pay in cash in customer language; full-screen QR blocked | Cash chip: phrase `தயவுசெய்து 100 ரூபாயை ரொக்கமாக கொடுங்கள்`; placeholder `💵 Cash mode — no QR needed`; QR canvas hidden; full-QR button hidden + disabled and cannot open; with payee removed entirely, cash mode still hides payee form, enables voice button, and speaks `தயவுசெய்து 50 ரூபாயை ரொக்கமாக கொடுங்கள்` | Pass |
| M7 | Choose Cash or UPI mode | Phrase says cash or UPI; QR shown for customers who want UPI; full-screen QR shows same phrase | Either chip: phrase `தயவுசெய்து 100 ரூபாயை ரொக்கமாக அல்லது UPI மூலம் செலுத்துங்கள்`; QR shown; full QR opened with ₹50 and the same either-phrase; Esc closed it | Pass |
| M8 | Persistence & offline cache | Mode choice survives reload; all assets cached for offline | After reload collected mode pressed = `either`; cache `bolo-pay-v12` held 94 request entries including 78 `/audio/` files (77 clips + chime); no page errors or console errors | Pass |
| M9 | Hear confirmation from customer | Customer's "I've paid" sound byte reaches the merchant language | Audited on consumer side (C6/C7): merchant-language Tamil cash/UPI paid phrases rendered and clip indices 4/5 requested | Pass (depends on consumer) |
| M10 | Language change | Phrase and labels update everywhere | Code path re-renders Collect/Pay/Talk after language changes (previous run); onboarding hi→ta verified here | Pass (code + prior run) |
| M11 | Share payment request on WhatsApp | Generates a BoloPe-branded QR card offline; optional voice note; sends both via Web Share / WhatsApp, or falls back to downloads + `wa.me`; cash-only hides the action | Clicking `📤 Share to WhatsApp` opened the sheet with a 1080×1440 preview (blob PNG 129,850 bytes) for ₹247/Test Shop and Tamil phrase. With stubbed Web Share, files were `bolope-qr-247.png` + `bolope-voice-note.webm` and text carried ₹247, phrase, `UPI ID: testshop@upi`, "Scan the BoloPe QR…"; with Web Share removed, fallback recorded a PNG download and opened `https://wa.me/?text=…`. Voice note recording UI tested with a stubbed MediaRecorder (record → stop → preview/remove → attached file), including reset when the sheet closes while recording. Share button hidden/disabled in Cash-only mode; visible/enabled in UPI and Cash-or-UPI modes; Escape/Close resets preview and voice. | Pass (stub-tested; real mic + real WhatsApp hand-off not exercised) |
| M12 | Manage multiple payee profiles | Save up to 12 shop/UPI-ID profiles; switch with chips; QR, Share card and intro use the active profile; add/edit/delete from Collect and Settings; duplicate VPA rejected; legacy single payee migrates | First-time inline save created `Shop One` (`shop1@upi`) and QR decoded to `upi://pay?pa=shop1%40upi&pn=Shop+One&am=100.00&cu=INR`. `＋ Add profile` created `Shop Two`; QR switched to `pa=shop2%40upi`, chips `Shop One:false / Shop Two:true`; switching back restored the shop1 QR. `✎ Edit` changed name to `Shop One Updated` keeping the same id and QR `pn=Shop+One+Updated`. Duplicate add of `shop2@upi` showed `This UPI ID is already saved as “Shop Two”.`; Cancel closed the form cleanly. Settings showed the same profiles, added `Shop Three` (active, QR `shop3@upi`), chip click switched to `Shop Two`, Delete removed it and fell back to `Shop One Updated` with fields and QR in sync. Cash mode hides the payee bar; UPI restores it. Deleting the last profile cleared the list and fields, reopened the inline add form, and re-adding `Fresh Shop` worked. Legacy `{vpa,name}` migrated into `payees` as `Legacy Shop|legacy@upi`; a 13th profile was refused with `You can save up to 12 payee profiles.` while 12 stayed saved. Share sheet intro followed the active profile (`…to Alpha Shop` → `…to Beta Shop`). | Pass |

**Merchant gaps / notes:**
- Cash mode can still show the "Show QR full screen" *button hidden*, but the QR card remains as a placeholder card; acceptable, though a more compact cash card could reduce height on small screens.
- Mode labels/notes are English-only (`Payment mode`, `Cash selected — …`). Voice output is localised, but a merchant who reads only Hindi/Tamil relies on emoji/icons; localise mode labels in a future pass.
- No settlement proof: the merchant still has to check cash physically or the UPI app; BoloPe never confirms payment.
- WhatsApp share: file hand-off relies on Web Share API Level 2 (`navigator.canShare({files})`) so Android opens the system share sheet and the user picks WhatsApp; browsers without it get downloads + `wa.me` text and must attach the card manually. Voice notes are recorded via `MediaRecorder` in the browser's available audio container (Ogg/Opus, M4A or WebM); some formats (notably WebM) may arrive in WhatsApp as an audio file rather than a voice-note bubble. Voice notes are not synthesized TTS (browser `speechSynthesis` output cannot be captured), and cash-only mode has no QR to share.
- Payee profiles: deleting a profile is immediate (no confirmation/undo); profile chips show the shop name only (VPA is the tooltip); profile data is local to this browser, so switching phones does not carry profiles.

---

## Persona B — Consumer (the payer's phone)

**Who:** the customer standing at the counter. They may hold their own phone (Pay tab) or be handed the merchant's phone (Talk tab). They may prefer UPI, may have only cash, and do not necessarily read the merchant's language.

**Languages:** speaks their own language (audit: Hindi); needs to hear/read the amount and merchant's request in it, and needs a confirmation phrase the merchant understands (audit: Tamil).

**Goals (jobs to be done):**
1. Know exactly how much to pay, in my language.
2. Pay by UPI (open my UPI app) **or** pay cash — both should be first-class choices.
3. Tell the merchant "I've paid" in a language the merchant understands.
4. If I scan a merchant's QR, it should not force me to pay by UPI when I intend to pay cash.
5. Nothing should upload my location, contacts or payment credentials.

**Constraints and environment:**
- Camera permission may be denied; fallback image/share-link paths matter.
- May be on a slow phone; QR decode and scanning happen on-device (jsQR).
- May have no UPI app or prefer cash; the cash path must not depend on a UPI QR.
- Privacy: scanned images and audio stay on-device; browser voice sends audio to the browser speech service unless TinyASR is chosen.

**What BoloPe stores for this persona (local only):** language pair, `payMethod` (`upi` / `cash`), speech preferences; scanned QR data and shared-link stash are consumed and not persisted beyond the active result. No account.

**Success signals:** correct merchant and amount shown and spoken; UPI actions appear only in UPI mode; cash confirmation plays in the merchant's language; cash can be paid without scanning any QR.

### Consumer journey audit

| # | Step | Expected | Evidence from this run | Status |
| --- | --- | --- | --- | --- |
| C1 | Open Pay | Consumer lane is clearly marked; scan/share options visible | `role-tag` renders `🛒 Consumer · Pay a merchant`; tab aria-label "Consumer: pay a merchant"; "💵 Pay cash — no QR needed" button visible in scan card | Pass |
| C2 | Bring in a merchant QR / link | Pay decodes `pa/pn/am`, shows merchant name, VPA and amount | Shared text link `upi://pay?pa=demo@upi&pn=Demo%20Store&am=125.50` via `share-target` → Pay tab, `Demo Store`, `demo@upi`, `₹125.5`; URL cleaned after `?shared=1`; image share and camera decode code paths existed from the earlier pass (camera not re-tested here) | Pass (text link in this run) |
| C3 | Static QR without amount | Shows "Amount not in QR — tap to enter it"; amount button opens keypad | Shared link without `am` → amount `₹ —`, `payWords` = "Amount not in QR — tap to enter it", `#paySay` disabled | Pass |
| C4 | Hear amount in my language | My-language phrase spoken with amount and localised line | Hindi phrase captured via TTS: `Demo Store को 125.5 रुपये का भुगतान करें`, rate 0.92, lang hi-IN; localised line `125.5 रुपये` | Pass |
| C5 | Pay by UPI | UPI mode shows "Open UPI app", keeps copy-link, speaks UPI phrase, tells merchant "I've paid" | Default UPI: `payOpen` visible, `payCopy` enabled/visible; phrase as above; "I've paid — play sound in தமிழ்"; pressing it requested chime + `audio/phrases/ta-in/4.mp3` in no-voice fallback | Pass |
| C6 | Switch to Pay by Cash | UPI-open and copy-link disappear; cash phrase speaks; confirmation says cash in merchant language; paid sound uses cash clip | Cash chip: note "Cash selected — pay the merchant in cash…"; phrase `Demo Store को 125.5 रुपये नकद दें` captured (hi-IN); `payOpen` hidden; `payCopy` hidden + disabled; tell button `🔊 I've paid cash — play sound in தமிழ்`; tell phrase `நான் 125.5 ரூபாயை ரொக்கமாக கொடுத்துவிட்டேன் — சரிபார்க்கவும்`; pressing it requested chime + `audio/phrases/ta-in/5.mp3`; switching back to UPI restored UPI actions and clip 4 | Pass |
| C7 | Pay cash without any QR | No UPI QR/VPA required; amount via keypad; cash phrase + cash confirmation | Tapped "💵 Pay cash — no QR needed", keypad entered 75, Enter → name `Cash payment`, VPA line `No UPI QR scanned`, amount `₹75`, one mode chip `💵 Cash`, phrase `कृपया 75 रुपये नकद दें` captured (hi-IN), `payOpen`/`payCopy` hidden, paid sound clip `ta-in/5.mp3`; preference persisted (`payMethod = cash`) | Pass |
| C8 | Re-scan after manual cash | Normal QR flow restores both UPI/Cash choices | Shared UPI link after manual-cash test → chips `📱 UPI:false`, `💵 Cash:true` (stored preference applied), phrase `Demo Store को 60 रुपये नकद दें`, UPI link hidden because cash is selected; switching to UPI restores it | Pass |
| C9 | Share target / installed-app entry | Shared text/QR image opens Pay and is cleaned up | Text share target returned 200 and redirected to `/?shared=1`; page consumed stash, opened Pay, parsed link, cleaned URL to `/`; text without a UPI link shows a clear error (verified earlier); shortcuts `?mode=talk` verified earlier | Pass |
| C10 | Offline & privacy | Assets cached; no uploads; share stash cleared | Cache contains all 78 audio files; `bolo-pay-share-v1` used only for the stash; no analytics/network calls in app code; no console errors | Pass |

**Consumer gaps / notes:**
- Manual cash flow labels the merchant as "Cash payment" and omits a merchant name from the spoken phrase ("Please pay 75 rupees in cash"). Good enough for a quick cash payment, but editing the merchant/shop name would make the phrase friendlier.
- "I've paid" remains a **courtesy sound byte, not proof of payment**; a consumer can play it before actually paying. The UI says "I've paid" and the merchant must still check cash/UPI app. Consider an explicit "check in your UPI app" line next to the button.
- The cash/UPI mode switches are inside the Pay result card only (after a QR scan) for the scanned flow; the manual cash button is the only pre-scan cash entry. A consumer who wants cash and has no QR is covered by the manual button, but it is below the scan controls and could be missed.
- Camera scanning and real microphone flows were not exercised in this pass; rely on earlier browser checks and code review.

---

## Shared handover — Talk (same phone passed between people)

**Who:** either persona, when there is no separate phone or the merchant hands their phone to the customer. Not a third persona; it is the shared negotiation surface for Merchant + Consumer.

| # | Step | Expected | Evidence | Status |
| --- | --- | --- | --- | --- |
| T1 | Open Talk | Marked as shared; amount board + mode choice | Role tag `🤝 Shared · Merchant + consumer`; mode chips `📱 UPI` / `💵 Cash`; amount board works with keypad | Pass |
| T2 | Say the amount in either language with mode | UPI vs cash wording in both languages; live text line tracks mode | With amount ₹50 and Tamil customer: UPI line `50 ரூபாய் UPI மூலம்`, spoken captured in ta-IN; tapping Cash changed line to `50 ரூபாய் ரொக்கம்` and spoke it; `talkPayMode = cash` persisted | Pass |
| T3 | Phrase cards | 7 cards incl. cash-paid and cash-or-UPI; other-language text + English gloss; tap speaks; recorded fallback clip per card | 7 `.pcard` cards rendered; tapping last card (cash-or-UPI) requested chime + `audio/phrases/ta-in/6.mp3` in no-voice fallback | Pass |
| T4 | Hand back confirmation | Customer can show/play "I have paid in cash — please check" | Card index 5 text/translation present in `PHRASES` and clip `ta-in/5.mp3` exists and is precached; paid sound in Pay mode uses the same clip | Pass |

---

## Cross-persona journey: the money moment

1. **Merchant** opens Collect, sets amount, picks UPI / Cash / Cash or UPI, and the phone says it in the customer's language (M4–M7). In UPI or Cash-or-UPI mode, `📤 Share to WhatsApp` builds a BoloPe-branded QR card (plus an optional recorded voice note) and sends it through WhatsApp so the customer can scan it later (M11).
2. **Consumer** either scans the merchant's UPI QR on their own phone (C2) and picks UPI or Cash (C5–C6), or uses the merchant's phone in Talk (T1–T3), or uses "Pay cash — no QR needed" (C7).
3. **Consumer** confirms with the merchant-language paid sound (UPI: "I have paid X rupees — please check"; cash: "I have paid X rupees in cash — please check"), or the merchant checks the UPI app / cash directly.
4. **Settlement check is manual.** BoloPe builds an intent link or speaks phrases; it does not connect to UPI/banks and cannot verify that money moved. This is correctly stated in the Privacy page and must stay visible in any merchant/consumer training material.

---

## Open gaps and follow-ups (ranked)

1. **Payment confirmation is not verified** (by design). Add a persistent one-line reminder beside "I've paid": "Not a receipt — check your UPI app / count the cash."
2. **Manual cash merchant name** — allow optional shop name in the manual cash flow so the spoken phrase can say "Pay ₹75 in cash to <shop>".
3. **English-only mode labels and helper notes** inside an otherwise 11-language voice product; localise `Payment mode`, `Cash/UPI` chip labels, notes and role tags or add native wording under the icons.
4. **Recorded fallback clips cover only fixed phrases**; dynamic amount phrases in cash/UPI mode rely on device TTS or the device default voice. Extending the clip approach to a "please pay"/"in cash"/"by UPI" concatenation would help phones with no language voice.
5. **Browser speech recognition is online/vendor-dependent**; TinyASR downloads a 32–38 MB model pack once per language group and has known accuracy misses (Odia synthetic TTS clips failed evaluation). Word-number parsers now cover all 11 app languages, and the keypad remains the fallback.
6. **Cache bump footgun observed live**: after editing `index.html` without bumping `CACHE`, the service worker kept serving the old page (v11 cache) until the cache version was bumped to v12. Automate the cache version or make navigation network-first.
7. **No automated browser tests in-repo**; this audit was a scripted headless pass. Add Playwright tests for M5–M7 and C5–C8.
8. **Accessibility / install**: no focus trap in dialogs, English-only error/helper strings, install prompt only on Chromium `beforeinstallprompt`; TWA assetlinks still pending. Demo video (`demo.mp4`) still shows the old "Bolo Pay" branding and UPI-only script until re-rendered.
9. **WhatsApp share gaps**: Web Share files require a supporting browser (Android Chrome; otherwise downloads + manual attach). Real microphone capture and WhatsApp voice-note playback were not tested in the headless pass. The in-app About/Tutorial text (11 languages) and store screenshots/demo do not mention Share to WhatsApp yet; the policy page and README do.
