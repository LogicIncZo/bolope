# BoloPe design language — “The Talking Counter”

> A payment counter is a tiny stage. Two people who don't share a language still
> point, nod, read a number and listen. BoloPe is designed as that counter: a
> warm paper surface, a clear big number, the shopkeeper's QR frame, and a
> voice that speaks for whoever is holding the phone.

## 1. Creative concept

**The Talking Counter** turns the everyday Indian shop counter into an interface:

| Real counter | In BoloPe |
| --- | --- |
| Ruled account notebook / *khata* | Warm paper background with a faint 32 px ledger rule |
| Printed bill and counter mat | Cream cards with a soft paper shadow and generous rounding |
| QR finder squares on a stand | Four L-shaped finder corners frame every counter card |
| Spoken amount across the counter | A bold tabular amount, a speaker button, and two language roles |
| Red “listening” stamp | Live microphone turns stamp-red and pulses outwards |
| Handing the phone over | Talk mode's full-width amount board, readable from arm's length |

The atmosphere is **calm, warm, and legible**. It is not a bank dashboard and not
a playful fintech mascot. Trust comes from clarity: one task per page, one big
amount, one obvious next action.

## 2. Brand mark and app icon

- **Mark:** a speech-bubble / QR-finder frame — four rounded corner brackets —
  enclosing a Devanagari-style **₹** with its double horizontal bar. The ₹ is the
  “amount”; the brackets are the “QR” and the spoken frame. Together they read as
  *speak the amount, show the code*.
- **Icon:** forest `#14532d` field, cream `#fffdf7` mark, one faint concentric
  circle for depth. No text inside the icon; it must read at 48 px.
- **Assets:** `docs/icons/icon.svg` is the source of truth; render
  `icon-180.png`, `icon-192.png`, and `icon-512.png` from it. The in-app logo
  reuses the same symbol as `#i-mark`.
- **Clear space:** at least 18% of the icon width on every side. Do not rotate,
  gradient-fill, add shadows, or draw a second symbol on top.

## 3. Colour system

Tokens stay in `docs/index.html`; the nine accent presets remain the user's
choice and are contrast-tested in light and dark.

| Role | Light token | Value / rule |
| --- | --- | --- |
| Paper background | `--bg` | `#f4f0e6` — warm khata cream |
| Card surface | `--card` | `#fffdf7` — fresh bill paper |
| Ink text | `--ink` | near-black warm charcoal |
| Muted text | `--muted` | warm grey, 4.5:1 on card |
| Primary accent | `--accent` | default forest `#14532d`; presets for teal, indigo, violet, maroon, rose, orange, gold, slate |
| Accent ink | `--accent-fg` | derived for contrast on the accent |
| Listening stamp | `--bolo-stamp` | `#b42318` — reserved for live microphone / recording |
| Ledger rule | `--bolo-rule` | line colour at ~38% opacity, 32 px rhythm |
| Finder frame | `--bolo-finder` | accent at ~30% opacity |

**Rules**

1. Green (or the chosen accent) means *action and identity*, never “payment
   succeeded”. Red stamp means *the microphone is hot*, nothing else.
2. Surfaces are paper-on-paper: background → card → subtle inset rule. Avoid
   glassmorphism, neon glows, and dark-purple gradients.
3. Cash, UPI and “either” chips share the same shape and differ by label and
   accent fill, not by unrelated hues.
4. Dark mode keeps the same hierarchy: near-black warm paper (`#13120f`),
   elevated bone cards (`#1d1b16`), accent lifted for contrast.

## 4. Typography and numerals

- **Display / Latin UI:** Bricolage Grotesque (bundled, OFL-1.1), weights 600–800,
  tight tracking on headlines (`-0.04em` to `-0.055em`), balanced wrapping.
- **Indic UI:** Noto Sans / platform system fallback for the 10 non-Latin app
  languages. Never force uppercase, italics, or tight letter-spacing on Indic
  scripts; keep line-height at 1.4–1.6 so matras and descenders never clip.
- **Amounts:** the hero number uses tabular numerals, the largest type on the
  screen, with tight tracking; the rupee sign stays attached to the number.
- **Words under the number:** a localised amount line in the listener's language,
  max ~32ch, muted or accent-tinted card.
- **Eyebrow labels:** small semibold caps for Latin only, with a short accent
  tick before the label; never transform localized strings with CSS
  `text-transform`.
- **Dynamic type:** all sizes multiply by `--ui-scale` (Small → Extra large).
  Layouts must survive 4 text sizes without horizontal scroll.

## 5. Line iconography (no emoji)

All interface actions use one inline SVG sprite (`<symbol>` in `docs/index.html`)
rendered with `currentColor`, `stroke-width: 1.9`, round caps and joins.

- Sizes: 17–19 px inside compact ghost buttons, 22–24 px in rows/tabs, 27–30 px
  in Home cards and the microphone.
- Icons are decorative (`aria-hidden="true"`); text or an `aria-label` carries the
  meaning. When a label is localized dynamically, only the inner `<span>` is
  rewritten so the icon stays.
- Emoji are removed from UI strings because they render differently on every
  phone, carry unrelated colour, and read as clip-art next to the line set.
- Never ship emoji as the only representation of a control.

## 6. Motifs and surfaces

1. **Ledger paper:** body background combines a soft top glow with a repeating
   32 px horizontal rule at very low opacity.
2. **Finder-corner frame:** `.card`, `.qr-card`, `.collect-pay-top`, `.scan-card`
   and the primary Home card get four L-shaped corner marks inset 8 px. They are
   decorative and never intercept touches.
3. **Sound signal:** five vertical bars on Home breathe slowly like a level
   meter; the live microphone pulse uses rings expanding from the stamp-red disc.
4. **Tear / dashed rules:** dashed borders separate paper notes, model rows,
   profile actions and the amount card from payment actions.
5. **Keycap chips:** keypad keys sit on a 2 px solid bottom edge and press down
   1 px on tap, echoing a physical calculator.
6. **Counter hierarchy:** cards use 20–26 px radius; sheets use 28 px top radius;
   shadows are soft, low-contrast and warm, never black halos.

## 7. Components

- **Top bar:** icon back button, brand mark + wordmark, offline badge (dashed
  outline), globe language pill, settings pill. No hamburger.
- **Home:** signal motif, balanced headline, two-language pair strip joined by a
  circular swap button, then the accent-filled **Collect** card and a row with
  **Pay** and **Talk**.
- **Amount card:** large tabular amount, localised words, mic button with a soft
  accent halo, hold-to-hear state in stamp red, quick-amount chips.
- **QR card:** payee bar, finder-framed QR area, full-screen / slow-voice actions,
  primary WhatsApp share. The central inset amount badge stays part of the QR
  canvas so full-screen and shared cards inherit it.
- **Scan / Pay result:** quiet card with large amount, mode chips, phrase panel
  with speaker, and a single primary action. “I've paid” is explicitly a sound cue,
  not settlement confirmation.
- **Talk:** full-width amount board, payment mode, two speaker buttons (my
  language / their language), phrase-card link.
- **Settings:** rows with tinted icon tiles, dashed-divided downloaded model list,
  readable controls and 44 px+ targets.
- **Sheets / overlays:** dim scrim, grab handle, rounded top, content aligned to
  the thumb zone; full-screen QR uses a bright white QR card and close button.
- **Share card (canvas):** 1080×1440 paper canvas, forest brand mark, ledger-style
  header, cream inner bill with finder corners around the QR, amount at top,
  payee + VPA below, short footer. Uses the same palette as the app.

## 8. Motion

- Purposeful and short: 120–200 ms ease for press and page feedback; 1.15 s
  stamp pulse only while listening; 1.9 s signal-bar loop on Home.
- Press states move down 1 px or scale to 0.97–0.995; never bounce.
- `prefers-reduced-motion: reduce` disables the signal loop and mic pulse.
- No motion may delay showing a QR or amount.

## 9. Voice and copy

- **Tone:** plain, warm, respectful, non-technical. Speak to the person holding
  the phone in their language; never make either side feel tested.
- **Honesty:** BoloPe never verifies or sends a payment. Copy says
  “I've paid — play sound” and “Payment received” only as spoken phrase cards;
  it must not claim “Payment successful”.
- **Brevity:** buttons are verbs (“Continue”, “Show QR”, “Share to WhatsApp”).
  Hints explain offline/local privacy in one sentence.
- **Multilingual:** every string lives in `ui-i18n.js` / `info-i18n.js` with
  matching keys and placeholders across all 11 languages. Icons carry actions,
  so translations don't depend on emoji.

## 10. Accessibility

- WCAG AA contrast for text, controls and all accent palettes in both themes.
- Minimum 44×44 px touch targets; visible focus rings on keyboard navigation.
- Icons paired with text or accessible names; live regions announce listening,
  errors and scan results.
- Respect `prefers-reduced-motion`. Support system text scaling via
  `--ui-scale`. Avoid colour-only state: active chips and pressed tabs change
  fill + text weight.
- Platform speech fallbacks: fixed phrase clips, digit/template speech segments and chime remain offline-cached and play through Web Audio without a system TTS voice.

## 11. Implementation map

| Design element | Where |
| --- | --- |
| Tokens, CSS, SVG sprite | `docs/index.html` (`.svg-sprite`, `#i-*`, “BoloPe design language” stylesheet block) |
| Brand icon source and PNGs | `docs/icons/icon.svg`, `icon-180/192/512.png` |
| Manifest colours and icons | `docs/manifest.webmanifest` |
| Offline precache / revision | `docs/sw.js` (`CACHE_REV`, includes `icons/icon.svg`) |
| UI strings (emoji-free) | `docs/ui-i18n.js` |
| Screenshots | `docs/screenshots/` (regenerated from the current app) |
| Contract checks | `parity/pay-parse.test.mjs` (“design language” test) |

## 12. Do / don't

- **Do** keep one big amount and one primary action per screen.
- **Do** use the finder corners as a quiet frame, not as a border on everything.
- **Do** test every screen in all four text sizes, light/dark, and at least Hindi
  and Tamil before shipping.
- **Don't** add emoji icons, stock illustrations, or a second accent colour.
- **Don't** imply payment settlement, bank endorsement, or connectivity
  requirements. BoloPe works offline and never uploads payer data.
