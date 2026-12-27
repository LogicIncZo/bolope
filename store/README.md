# Listing kit — Droidify / F-Droid

**Droidify (Droid-ify) is an F-Droid client**: it lists apps from F-Droid-format repositories
(official F-Droid, IzzyOnDroid, and custom repos added under *Repositories → +*). Droidify cannot
list a PWA directly — a PWA is installed from the browser ("Add to Home screen"). To appear in
Droidify, BoloPe needs an Android package (a **Trusted Web Activity** wrapper around the same PWA)
plus F-Droid metadata. Everything needed to produce both is in this folder.

## What is prepared here

| File | Purpose |
| --- | --- |
| `twa-manifest.json` | Bubblewrap config for the TWA: package `io.github.logicinczo.bolopay`, host `bolope.cashlessconsumer.in`, start URL `/`, version 0.0.1 (code 1) |
| `build-twa.sh` | One script: creates the signing key, scaffolds + builds the TWA with Bubblewrap, prints the SHA-256 fingerprint, copies `releases/bolo-pay-0.0.1.apk` |
| `assetlinks.template.json` | Digital Asset Links entry to host at `https://bolope.cashlessconsumer.in/.well-known/assetlinks.json` (root of the origin, not under `/bolopay/`) |
| `fastlane/metadata/android/<locale>/` | `title.txt`, `short_description.txt`, `full_description.txt`, `changelogs/1.txt` for **11 locales** (en-US, hi-IN, ta-IN, te-IN, kn-IN, ml-IN, mr-IN, bn-IN, gu-IN, pa-IN, or-IN) + icon + 5 phone screenshots |
| `listing.md` | Copy-paste listing fields (name, summary, category, anti-features, links) |
| `releases/` | Created by `build-twa.sh` |

## Build the APK

Requirements: Node 18+, JDK 17+, Android SDK (`platforms`, `build-tools`), keytool.
This box has `/opt/android-sdk` (platforms 34/35/37, build-tools 34/36) and JDK 17.

```bash
cd /home/workspace/Projects/bolope
bash store/build-twa.sh
# -> store/releases/bolo-pay-0.0.1.apk and store/fingerprint.txt
```

Two things to settle before the first build:

1. **Signing key password** — change `bolopay-change-me` in `build-twa.sh`; keep
   `store/android.keystore` safe and out of the public repo (add it to `.gitignore`), it signs all future updates.
2. **Digital Asset Links** — for the TWA to open without a browser address bar, put the SHA-256
   fingerprint in `assetlinks.json` and host it at the **origin root**:
   `https://bolope.cashlessconsumer.in/.well-known/assetlinks.json`.
   The app is now served from its own domain, so publish the file from this repo at
   `docs/.well-known/assetlinks.json` (GitHub Pages serves `docs/` at the custom-domain root).
   Without it, the TWA falls back to a Custom Tab with an address bar.

Permissions in the generated manifest: `INTERNET` only. Camera and microphone prompts are handled
by Chrome for trusted content; no storage, location or contacts permissions are requested.

## Get it into Droidify

Droidify ships the official F-Droid repo and IzzyOnDroid by default and lets users add any custom
repo. Pick one (or all):

### A. Custom repo — works in Droidify today (fastest)
1. Build the APK (above).
2. Create an F-Droid repo with `fdroidserver`:
   ```bash
   pip install fdroidserver
   mkdir -p fdroid/repo && cd fdroid
   fdroid init                      # creates config.yml + keystore
   cp ../store/releases/bolo-pay-0.0.1.apk repo/
   fdroid update --create-metadata  # writes metadata/io.github.logicinczo.bolopay.yml from embedded fastlane data
   # copy listing/summary/description from store/listing.md into the generated yml
   fdroid update -c
   # host the folder (e.g. GitHub Pages at /fdroid/repo or a separate repo)
   ```
3. In Droidify: **Repositories → +** → paste the repo URL (`.../fdroid/repo/index-v1.json` or the
   repo folder URL). Enable it; BoloPe appears.

### B. IzzyOnDroid — included in Droidify's curated list
Open an inclusion request at https://github.com/IzzyOnDroid/repo/issues with the source repo, the
APK release URL (GitHub Releases), the fastlane metadata (already in `store/`) and privacy-policy
URL. IzzyOnDroid builds/checks and publishes; Droidify users get it by enabling the IzzyOnDroid
repo (offered in Droidify by default).

### C. Official F-Droid — visible to every F-Droid/Droidify user
1. File an RFP: https://gitlab.com/fdroid/rfp/-/issues/new (link source repo, license GPL-3.0-or-later, category).
2. After review, submit an `fdroiddata` merge request with a build recipe that builds the TWA
   from `store/twa-manifest.json` + `store/build-twa.sh` (the wrapper source is generated from the
   Bubblewrap template; commit `store/android-project` after the first local build if the reviewer
   wants the generated Gradle project in-tree). F-Droid builds from source and signs its own APK —
   the assetlinks fingerprint then changes; add F-Droid's fingerprint to `assetlinks.json` too.

## Listing facts (also in `listing.md`)

- **App name:** BoloPe · **Package:** `io.github.logicinczo.bolopay` · **Version:** 0.0.1 (1)
- **License:** GPL-3.0-or-later (wrapper + app); dependencies: jsQR Apache-2.0, TinyASR GPL-3.0-or-later + Silero VAD MIT, Cactus needle + Shruti models Apache-2.0, upstream upiqr MIT
- **Website / privacy policy:** https://bolope.cashlessconsumer.in/ ·
  https://bolope.cashlessconsumer.in/privacy.html
- **Source / issues:** https://github.com/LogicIncZo/bolope
- **Category:** Money (F-Droid); tags: UPI, QR, offline, languages, accessibility
- **Anti-features:** none (no ads, no tracking, no IAP; core works fully offline. Optional
  on-device voice offers two engines (TinyASR or Shruti) and downloads a pinned ~30–39 MB model pack once from raw.githubusercontent.com or huggingface.co;
  optional browser voice uses the browser's speech service — both disclosed in the description and
  privacy policy)

## Bump checklist for the next release

1. Update `appVersionName` / `appVersionCode` in `twa-manifest.json` (and `appVersion`).
2. Add `store/fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt`.
3. Re-run `store/build-twa.sh`, copy the APK to `releases/`.
4. `fdroid update -c` (custom repo / IzzyOnDroid) or update the `fdroiddata` build entry.
