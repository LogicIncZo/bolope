# Bolo Pay — listing copy (F-Droid / IzzyOnDroid / custom repo)

## Fields

| Field | Value |
| --- | --- |
| Name | Bolo Pay |
| Package ID | `io.github.logicinczo.bolopay` |
| Version | 1.0.0 (versionCode 1) |
| Category | Money |
| License | MIT |
| Website | https://logicinczo.github.io/upiqr-blood/pay.html |
| Privacy policy | https://logicinczo.github.io/upiqr-blood/privacy.html |
| Source code | https://github.com/LogicIncZo/upiqr-blood |
| Issue tracker | https://github.com/LogicIncZo/upiqr-blood/issues |
| Anti-features | None (no ads, no tracking, no in-app purchases; works offline) |
| Permissions | INTERNET |

## Summary (en-US, 65 chars)

Offline UPI QR + voice helper for shops without a common language

## Description (en-US)

Bolo Pay is a free, offline helper for shops where the merchant and customer do not share a
language. Speak the amount, show a UPI QR, scan a QR to hear the amount, or show and say phrases —
in 11 Indian languages.

It is an open-source PWA built on the Blood WebAssembly QR encoder. No account, no ads, no
tracking.

**Collect (merchant):** tap the mic and say the amount, or type it on the keypad. Bolo Pay shows a
dynamic UPI QR and ₹amount in large type and speaks the amount in the customer's language. Your
UPI ID is asked once, only when a QR is needed — type it or scan your own UPI QR to fill it in.

**Pay (consumer):** scan the merchant's UPI QR with the camera (or pick a QR photo). Bolo Pay shows
the payee and amount, reads "Pay 499 rupees to Merchant Store" in your language, and hands the
original UPI link to your payment app. After paying, play an "I have paid 499 rupees — please
check" sound byte for the merchant in their language.

**Talk (either person):** an amount board that says any typed amount in either language, plus
phrase cards (scan the QR, show the QR, how much should I pay, payment received, I have paid) spoken on tap.

**Languages:** English, हिन्दी, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, मराठी, বাংলা, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ.

**Offline & private:** after the first load everything is cached on the phone. No account, no
server, no analytics. UPI ID and settings stay in the phone's browser. Optional on-device voice
(Udgam Labs Shruti, Apache-2.0) downloads a ~30 MB model once and then keeps audio on the phone;
the browser voice option uses the browser's speech service while online. The amount keypad works
without either.

**Open source:** MIT — https://github.com/LogicIncZo/upiqr-blood. QR encoder: Blood port of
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

> Bolo Pay is an offline, multilingual UPI payment helper for merchants and consumers who do not
> share a language. It shows a dynamic UPI QR (generated locally with a WebAssembly QR encoder),
> reads merchant QRs aloud, and speaks amounts/phrases in 11 Indian languages. No accounts, no
> analytics, no tracking; MIT licensed; TWA wrapper around the PWA at
> https://logicinczo.github.io/upiqr-blood/pay.html. Privacy policy:
> https://logicinczo.github.io/upiqr-blood/privacy.html. Source:
> https://github.com/LogicIncZo/upiqr-blood.
