# Loop engineering — BoloPe

This repository is worked in verifiable loops: one tracked GitHub issue per
loop, one failing test first, one green verification gate, one commit.

The PWA is a zero-build static site in `docs/` and the encoder is a Blood
library/CLI in `src/`. There is no `package.json`; Node is used only by
`parity/*.mjs` and `scripts/`.

## The loop

1. Pick the next `pending` issue in `loop/state.json` (or run
   `node scripts/loop.mjs next`, or `node scripts/loop.mjs status`). Issues are
   mirrored from the GitHub milestone `v0.0.1 — release readiness` and labeled
   `loop`. Prefer `bug` > `security` > `release` > `hygiene` > docs/testing.
2. Mark it in progress with `node scripts/loop.mjs start <issue-number>` (or
   edit `loop/state.json`; `verify` also sets it).
3. Write or update an automated test/check that fails for the reported
   behaviour. Every behaviour change needs coverage in
   `parity/pay-parse.test.mjs` or another deterministic check in `scripts/` or
   `parity/`. A comment-only change is not a fix; docs/packaging changes need a
   contract check (asset lists, links, version sync, shell invariants, etc.).
4. Implement the smallest coherent fix. Respect the PWA gotchas in `AGENTS.md`:
   bump `CACHE_REV` in `docs/sw.js` when a precached asset changes, never rename
   the `bolo-pay-tinyasr-v1` / `bolo-pay-share-v1` cache prefixes, keep `docs/`
   deployable as-is, and never imply payment settlement is verified.
5. Run the verification gate:

   ```sh
   node scripts/loop.mjs verify <issue-number>
   ```

   The gate runs `blood check`, `blood lint`, `blood test`, the PWA/parser
   tests (`node --test parity/pay-parse.test.mjs`), a JS syntax check and
   `blood build -o bolopay`, then appends a timestamped result to
   `loop/evidence.jsonl`. On a green run the issue is marked `done` in
   `loop/state.json`; on a red run it stays `in_progress`.
6. Commit the fix, its tests, and the updated `loop/state.json` +
   `loop/evidence.jsonl` together. One issue per commit (and per PR titled
   `Fixes #N: <slug>` when using PRs).
7. Before handing the branch back — and at least once per batch of UI or
   service-worker changes — run the extended gate:

   ```sh
   node scripts/loop.mjs verify --e2e
   ```

   This adds `scripts/pwa-smoke.mjs`: it serves `docs/` over local HTTP and
   fetches the app shell, manifest assets, LICENSE and every service-worker
   precache entry, expecting HTTP 200. Full browser E2E (offline reload, share
   target, fullscreen QR, WhatsApp card) is tracked in issue #11 and can be
   wired into the same `--e2e` slot.

## Verifiability rules

- Every behaviour change has automated coverage in tests or a deterministic
  contract check. Do not mark an issue `done` without a green entry in
  `loop/evidence.jsonl` whose `head` + `dirty` state matches the change being
  committed.
- If an issue needs an external service, signing key or manual device/browser
  check that is unavailable, leave it `blocked` with `blockedReason` and add a
  deterministic contract test for the part that can be checked instead of
  marking it done.
- `blocked` issues are skipped by `next`; revisit them when unblocked.
- UI or service-worker changes keep the `--e2e` smoke green; run it at least
  once per batch. Missing/untracked files in `docs/sw.js` `ASSETS` must fail the
  smoke (this is how the untracked `docs/LICENSE` near-miss would be caught).
- One issue per commit/PR. Do not mix unrelated edits, and do not commit
  pre-existing dirty work from another session unless it is the chosen issue.

## Commands

- `node scripts/loop.mjs status` — table of issues and statuses.
- `node scripts/loop.mjs next` — print the next pending/in-progress issue.
- `node scripts/loop.mjs start <issue>` — mark an issue `in_progress`.
- `node scripts/loop.mjs verify <issue>` — run gates, record evidence, mark done on green.
- `node scripts/loop.mjs verify --e2e` — all gates plus `scripts/pwa-smoke.mjs` (no state change).
- `node scripts/pwa-smoke.mjs` — run the local HTTP/PWA smoke directly.

## Issue tracking

- GitHub: milestone **v0.0.1 — release readiness**; labels `loop`,
  `code-hygiene`, `release-readiness`, `security`, `bug`, `documentation`.
- Local state: `loop/state.json` mirrors the milestone issues with `id`,
  `title`, `kind`, `status`, `acceptance`, `tests` and verification metadata.
  When a new loop issue is created, add a `pending` entry (and the `loop` label)
  before starting it.
- Evidence: `loop/evidence.jsonl` is append-only; never rewrite old entries.
