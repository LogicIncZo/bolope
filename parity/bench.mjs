// Benchmark: original TypeScript upiqr (in-process) vs Blood binary (in-process loop).
// Usage: ORIG=/path/to/upiqr UPIQR_BIN=/path/to/upiqr-blood/upiqr node bench.mjs [N]
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const ORIG = process.env.ORIG;
const BIN = process.env.UPIQR_BIN || new URL("../upiqr", import.meta.url).pathname;
const N = Number(process.argv[2] || 1000);
const { upiqrSync } = await import(pathToFileURL(join(ORIG, "dist/index.js")).href);

const params = { payeeVPA: "merchant@okhdfcbank", payeeName: "Merchant Store", amount: "499.00", currency: "INR", transactionNote: "Order 42" };
const options = { errorCorrectionLevel: "M" };

// warm-up
for (let i = 0; i < 10; i++) upiqrSync(params, options);

const t0 = process.hrtime.bigint();
let bytes = 0;
for (let i = 0; i < N; i++) {
  const r = upiqrSync(params, options);
  bytes += r.qr.length;
}
const t1 = process.hrtime.bigint();
const nodeNs = Number(t1 - t0);
console.log(`orig node: ${N} ops in ${(nodeNs / 1e6).toFixed(1)} ms = ${Math.round(nodeNs / N)} ns/op (${bytes} chars)`);

const out = execFileSync(BIN, [
  "--vpa", params.payeeVPA, "--name", params.payeeName, "--amount", params.amount,
  "--cu", params.currency, "--tn", params.transactionNote, "--ecc", "M", "--bench", "--repeat", String(N),
], { encoding: "utf8" });
console.log("blood: " + out.trim().split("\n").join(" | "));

// cold start: one generation including process startup
const cold = [];
for (let i = 0; i < 5; i++) {
  const s = process.hrtime.bigint();
  execFileSync(BIN, ["--vpa", params.payeeVPA, "--name", params.payeeName, "--ecc", "M", "--json"], { stdio: ["ignore", "pipe", "ignore"] });
  cold.push(Number(process.hrtime.bigint() - s) / 1e6);
}
console.log(`blood cold start (spawn+1 QR): ${cold.map((x) => x.toFixed(1)).join(", ")} ms`);
