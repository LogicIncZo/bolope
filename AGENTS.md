# AGENTS.md — bolope

Two products in one repo, sharing one QR encoder:

- **Blood library + CLI** (`src/*.blood`, `package.blood`, entry `upiqr.cli.main`): a port of `bhar4t/upiqr`. Builds `bolopay`.
- **BoloPe PWA** (`docs/`): zero-build static site deployed as-is by GitHub Pages at `https://bolope.cashlessconsumer.in` (`docs/CNAME`). `docs/` files are production artifacts — no bundler, no npm project.

See `README.md` for the full feature/architecture map. `REVIEW-2026-12-27.md` is a dated snapshot, not current state.

## Commands

```sh
blood check && blood lint && blood test    # 12 Blood tests
blood build -o bolopay                     # native CLI
BLOOD_WASM_LD=wasm-ld-16 blood build upiqr.cli.main --target wasm32-unknown-unknown --emit cdylib -o docs/upiqr.wasm
node --test parity/pay-parse.test.mjs      # 78 PWA/parser tests; no npm install needed
```

- There is no `package.json` / test runner config. Node is used only by `parity/*.mjs` and `scripts/`.
- `parity/parity.mjs` and `parity/wasm-check.mjs` differential-test against the upstream TypeScript checkout: `ORIG=/path/to/bhar4t/upiqr` (must have `npm install` + `dist/`). If you build a new binary, pass `UPIQR_BIN=../bolopay` — scripts default to the legacy ignored duplicate `./upiqr`.
- PWA smoke testing: serve `docs/` (e.g. `python3 -m http.server` from `docs/`) and open in Chromium; relative URLs and the service worker require HTTP, not `file://`.

## PWA gotchas (`docs/`)

- **Bump `CACHE` in `docs/sw.js` on every change to a precached asset.** The SW is cache-first; forgetting leaves users on stale HTML/JS. Any new precached file must also be added to `ASSETS`.
- SW cleanup deletes only caches starting `bolo-pay-v`; do not change the prefixes of `bolo-pay-tinyasr-v1` (~32–38 MB downloaded TinyASR models), `bolo-pay-shruti-v1` (~30 MB downloaded Shruti models) or `bolo-pay-share-v1` or updates wipe them.
- `docs/pay-parse.js` is pure ESM, imported by both `docs/index.html` and Node tests. It owns amount parsing (digits in Indic scripts + number words in all 11 app languages) and all 11-language phrase tables.
- `PHRASES` (7 entries × 11 languages) is coupled to recorded fallback clips `docs/audio/phrases/<lang>/<0-6>.mp3` and `scripts/gen_fallback_audio.py`. Changing phrases requires regenerating clips (needs `ffmpeg`, `edge-tts`, `gTTS`, `espeak-ng`) and updating `ASSETS`; tests enforce clip presence, manifest fields, specific DOM hooks and brand copy.
- Brand name is **BoloPe** (tests reject "Bolo Pay"). UI strings/about/tutorial live in `docs/info-i18n.js` for all 11 languages; add a language across `pay-parse.js`, `info-i18n.js`, manifest/screenshots/store metadata.
- No payment is ever verified or sent; "I've paid" is only a courtesy sound cue. Don't add wording implying settlement confirmation.

## Other directories

- `store/`: F-Droid/Droidify listing + TWA (Bubblewrap) kit; prepared only, no APK/assetlinks shipped (`store/build-twa.sh`).
- `train/`: Shruti number-dictation fine-tune notes/notebook; CPU-only box, real training needs a GPU.
- `demo/`: HyperFrames source for `docs/demo.mp4`; `.hyperframes/`, renders and segments are gitignored/generated.
- Vendor assets are checked in (`docs/vendor/jsQR.js`, `docs/vendor/tinyasr/`); keep apps fully offline-capable and keep PII in `localStorage` only.

## Loop workflow

- `LOOP.md` is the issue-loop contract; `loop/state.json` mirrors the
  `v0.0.1 — release readiness` milestone issues and `loop/evidence.jsonl` is
  append-only gate evidence. Run `node scripts/loop.mjs status` / `next`.
- One tracked issue per loop and commit: mark it with `node scripts/loop.mjs
  start <issue>`, write a failing test or deterministic contract check first,
  make the smallest coherent fix, then run `node scripts/loop.mjs verify
  <issue>` (Blood check/lint/test, PWA tests, JS syntax, build). Green appends
  evidence and marks the issue `done`; never mark an issue `done` without a
  green matching evidence entry. Blocked issues need `blockedReason` plus a
  contract test. Use `node scripts/loop.mjs verify --e2e` before handoff and
  for UI/service-worker batches; it currently runs `scripts/pwa-smoke.mjs`
  (serves `docs/` over local HTTP and checks app shell, manifest, LICENSE and
  every SW precache URL). Full browser E2E is tracked in issue #11.
- Label loop-ready GitHub issues `loop`; add new issues to `loop/state.json`
  before starting them.
