# BoloPe — listing copy (F-Droid / IzzyOnDroid / custom repo)

## Fields

| Field | Value |
| --- | --- |
| Name | BoloPe |
| Package ID | `io.github.logicinczo.bolopay` |
| Version | 0.0.1 (versionCode 1) |
| Category | Money |
| License | GPL-3.0-or-later |
| Website | https://bolope.cashlessconsumer.in/ |
| Privacy policy | https://bolope.cashlessconsumer.in/privacy.html |
| Source code | https://github.com/LogicIncZo/bolope |
| Issue tracker | https://github.com/LogicIncZo/bolope/issues |
| Anti-features | None (no ads, no tracking, no in-app purchases; works offline) |
| Permissions | INTERNET |

## Summary (en-US, 65 chars)

Offline UPI / cash voice helper for shops without a common language

## Description (en-US)

BoloPe is a free, offline helper for shops where the merchant and customer do not share a
language. Speak the amount, ask for cash or show a UPI QR, scan a QR to hear the amount, or show
and say phrases — in 11 Indian languages.

It is an open-source PWA built on the Blood WebAssembly QR encoder. No account, no ads, no
tracking.

**Collect (merchant):** tap the mic and say the amount, or type it on the keypad. Choose UPI / QR,
Cash, or Cash or UPI — BoloPe shows a dynamic UPI QR when needed, displays ₹amount in large type
and speaks the amount and payment mode in the customer's language. Your UPI ID is asked once,
only when a QR is needed — type it or scan your own UPI QR to fill it in. Cash mode needs no UPI
ID or QR. Save up to 12 payee profiles (UPI IDs) and switch with one tap. Tap "Share to WhatsApp"
to generate a BoloPe-branded QR card and optionally attach a voice note.

**Pay (consumer):** scan the merchant's UPI QR with the camera (or pick a QR photo), or tap "Pay
cash — no QR needed". Choose UPI or Cash. BoloPe shows the payee and amount, reads "Pay 499 rupees"
or "Pay 499 rupees in cash" in your language, and hands the original UPI link to your payment app
when you choose UPI. After paying, play an "I have paid 499 rupees (in cash) — please check" sound
byte for the merchant in their language.

**Talk (either person):** an amount board that says any typed amount in either language, by UPI or
in cash, plus phrase cards (scan the QR, show the QR, how much should I pay, payment received, I
have paid, I have paid in cash, can I pay in cash or UPI?) spoken on tap.

**Languages:** English, हिन्दी, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, मराठी, বাংলা, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ.

**Offline & private:** after the first load everything is cached on the phone. No account, no
server, no analytics. UPI ID and settings stay in the phone's browser. Optional on-device voice
offers TinyASR (GPL-3.0-or-later) or Shruti (Apache-2.0) — Settings lets you choose one, downloads
a model pack (~30–39 MB) once, shows downloaded model info, and then keeps audio on the phone; the
browser voice option uses the browser's speech service while online. The amount keypad works
without either.

**Open source:** GPL-3.0-or-later — https://github.com/LogicIncZo/bolope. QR encoder: Blood port of
bhar4t/upiqr (MIT) compiled to WebAssembly. QR decoder: jsQR (Apache-2.0).

## Screenshots (store/fastlane/metadata/android/en-US/images/phoneScreenshots/)

1. Onboarding — choose "I speak" and "They speak" in two taps
2. Collect — ₹247 + UPI QR + Hindi voice caption
3. Pay — scanned merchant QR read aloud: "Pay 499 rupees to Merchant Store"
4. Talk — amount board + Tamil phrase cards
5. Tutorial — localized steps inside the app (Tamil)

## Localized metadata

`store/fastlane/metadata/android/<locale>/` contains title, short description, full description and
changelog for: en-US, hi-IN, ta-IN, te-IN, kn-IN, ml-IN, mr-IN, bn-IN, gu-IN, pa-IN, or-IN.

## RFP / submission text

> BoloPe is an offline, multilingual UPI and cash payment helper for merchants and consumers who
> do not share a language. It shows a dynamic UPI QR (generated locally with a WebAssembly QR
> encoder) or speaks cash phrases without any QR, reads merchant QRs aloud, and speaks amounts and
> phrases in 11 Indian languages. No accounts, no analytics, no tracking; GPL-3.0-or-later licensed; TWA wrapper
> around the PWA at https://bolope.cashlessconsumer.in/. Privacy policy:
> https://bolope.cashlessconsumer.in/privacy.html. Source:
> https://github.com/LogicIncZo/bolope.
