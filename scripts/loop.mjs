#!/usr/bin/env node
// Loop-engine verification gate for BoloPe.
// Usage:
//   node scripts/loop.mjs status
//   node scripts/loop.mjs next
//   node scripts/loop.mjs start <issue-number>
//   node scripts/loop.mjs verify [issue-number] [--e2e]
//
// Appends one JSON line per run to loop/evidence.jsonl. When an issue number is
// supplied, a green gate marks that issue done in loop/state.json; a red gate
// leaves it in_progress.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE_PATH = resolve(ROOT, "loop/state.json");
const EVIDENCE_PATH = resolve(ROOT, "loop/evidence.jsonl");

const loadState = () => JSON.parse(readFileSync(STATE_PATH, "utf8"));
const saveState = (state) => writeFileSync(STATE_PATH, JSON.stringify(state, null, 4) + "\n");

const git = (args) => {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  return { ok: r.status === 0, out: (r.stdout || "").trim() };
};

const run = (name, command, args, options = {}) => {
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    shell: process.platform === "win32",
    env: { ...process.env, ...(options.env || {}) },
    maxBuffer: 32 * 1024 * 1024,
  });
  const durationMs = Date.now() - started;
  const output = `${result.error ? String(result.error) : ""}${result.stdout || ""}${result.stderr || ""}`;
  const exitCode = typeof result.status === "number" ? result.status : 1;
  const ok = exitCode === 0 && !result.error;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} (${(durationMs / 1000).toFixed(1)}s)`);
  if (!ok) {
    console.log(output.split("\n").slice(-60).join("\n"));
  } else {
    const summary = output
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(-3);
    if (summary.length) console.log(`  ${summary.join("\n  ")}`);
  }
  return { name, ok, durationMs, exitCode };
};

const runJsSyntax = () => {
  const started = Date.now();
  const files = [];
  for (const dir of ["docs", "scripts", "parity"]) {
    const abs = resolve(ROOT, dir);
    if (!existsSync(abs)) continue;
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!/\.(m?js)$/.test(entry.name)) continue;
      files.push(`${dir}/${entry.name}`);
    }
  }
  files.sort();
  const failures = [];
  for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", file], {
      cwd: ROOT,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      failures.push({ file, output: `${result.stdout || ""}${result.stderr || ""}` });
    }
  }
  const durationMs = Date.now() - started;
  const ok = failures.length === 0;
  console.log(`${ok ? "PASS" : "FAIL"} js-syntax (${(durationMs / 1000).toFixed(1)}s)`);
  if (!ok) {
    for (const failure of failures) {
      console.log(`  ${failure.file}\n${failure.output.split("\n").slice(-20).join("\n")}`);
    }
  } else {
    console.log(`  ${files.length} scripts checked`);
  }
  return { name: "js-syntax", ok, durationMs, exitCode: ok ? 0 : 1 };
};

const runGates = async ({ e2e }) => {
  const gates = [];
  gates.push(run("blood-check", "blood", ["check"]));
  gates.push(run("blood-lint", "blood", ["lint"]));
  gates.push(run("blood-test", "blood", ["test"]));
  gates.push(run("node-tests", process.execPath, ["--test", "parity/pay-parse.test.mjs"]));
  gates.push(runJsSyntax());
  gates.push(run("build", "blood", ["build", "-o", "bolopay"]));
  if (e2e) {
    gates.push(run("pwa-smoke", process.execPath, ["scripts/pwa-smoke.mjs"]));
  }
  return gates;
};

const cmdStatus = () => {
  const state = loadState();
  console.log(
    `repo: ${state.repo}  milestone: ${state.milestone || "—"}  branch: ${state.branch || "—"}`
  );
  console.log(`gate: ${(state.gate || []).join(" -> ")}`);
  for (const issue of state.issues) {
    const mark =
      issue.status === "done"
        ? "x"
        : issue.status === "blocked"
          ? "!"
          : issue.status === "in_progress"
            ? "~"
            : " ";
    const reason = issue.blockedReason ? ` — ${issue.blockedReason}` : "";
    console.log(
      `[${mark}] #${issue.id} ${String(issue.kind || "").padEnd(13)} ${String(issue.status).padEnd(11)} ${issue.title}${reason}`
    );
  }
};

const cmdNext = () => {
  const state = loadState();
  const next = state.issues.find((i) => i.status === "pending" || i.status === "in_progress");
  if (!next) {
    console.log("no pending issues");
    return;
  }
  console.log(JSON.stringify(next, null, 2));
};

const findIssue = (idArg) => {
  const id = Number(idArg);
  if (!idArg || !Number.isInteger(id) || id <= 0) {
    console.error(`invalid issue id: ${idArg || "(missing)"}`);
    process.exit(1);
  }
  const state = loadState();
  const issue = state.issues.find((i) => i.id === id);
  if (!issue) {
    console.error(`issue #${id} is not in loop/state.json`);
    process.exit(1);
  }
  return { state, issue, id };
};

const cmdStart = (idArg) => {
  const { state, issue, id } = findIssue(idArg);
  issue.status = "in_progress";
  delete issue.blockedReason;
  saveState(state);
  console.log(`issue #${id} marked in_progress`);
};

const cmdVerify = async (idArg, { e2e }) => {
  let state;
  let issue = null;
  if (idArg) {
    const found = findIssue(idArg);
    state = found.state;
    issue = found.issue;
    issue.status = "in_progress";
    delete issue.blockedReason;
    saveState(state);
  } else {
    state = loadState();
  }
  const head = git(["rev-parse", "--short", "HEAD"]).out || "unknown";
  const dirty = git(["status", "--porcelain"]).out.length > 0;
  const gates = await runGates({ e2e });
  const ok = gates.every((g) => g.ok);
  const record = {
    timestamp: new Date().toISOString(),
    issue: issue ? issue.id : null,
    repo: state.repo,
    branch: git(["branch", "--show-current"]).out,
    head,
    dirty,
    e2e: !!e2e,
    ok,
    gates: gates.map((g) => ({
      name: g.name,
      ok: g.ok,
      durationMs: g.durationMs,
      exitCode: g.exitCode,
    })),
  };
  if (existsSync(EVIDENCE_PATH)) appendFileSync(EVIDENCE_PATH, JSON.stringify(record) + "\n");
  else writeFileSync(EVIDENCE_PATH, JSON.stringify(record) + "\n");
  if (issue) {
    issue.tests = issue.tests || [];
    if (ok) {
      issue.status = "done";
      issue.verifiedAt = record.timestamp;
      issue.verifiedHead = head;
      issue.verifiedDirty = dirty;
    } else {
      issue.status = "in_progress";
    }
    saveState(state);
  }
  if (!ok) {
    console.error(`GATE FAILED${issue ? ` for issue #${issue.id}` : ""}`);
    process.exit(1);
  }
  console.log(
    `GATE PASSED${issue ? ` for issue #${issue.id}` : ""}${issue ? ` (status: ${issue.status})` : ""}`
  );
  if (issue && !e2e) {
    console.log("Commit the fix, tests and loop state/evidence together (one issue per commit).");
  }
};

const [cmd, ...rest] = process.argv.slice(2);
const e2e = rest.includes("--e2e");
const positional = rest.filter((arg) => !arg.startsWith("--"));

if (cmd === "status") cmdStatus();
else if (cmd === "next") cmdNext();
else if (cmd === "start") cmdStart(positional[0]);
else if (cmd === "verify") await cmdVerify(positional[0], { e2e });
else {
  console.log(
    "Usage: node scripts/loop.mjs <status|next|start <issue>|verify [issue] [--e2e]>"
  );
  process.exit(cmd ? 1 : 0);
}
