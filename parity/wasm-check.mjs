// Verifies docs/upiqr.wasm (the Blood encoder compiled to wasm32-unknown-unknown)
// returns the same matrices as the original TypeScript upiqr.
// Usage: ORIG=/path/to/upiqr node wasm-check.mjs [path/to/upiqr.wasm]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const ORIG = process.env.ORIG;
const WASM = process.argv[2] || new URL("../docs/upiqr.wasm", import.meta.url).pathname;
const { encodeQRMatrix, normalizeErrorCorrectionLevel } = await import(pathToFileURL(join(ORIG, "dist/qr/encoder.js")).href);

const { instance } = await WebAssembly.instantiate(readFileSync(WASM), {});
const e = instance.exports;
e.__wasm_call_ctors?.();
const alloc = (n) => e.blood_alloc(n, 16) >>> 0;
const mem = () => new Uint8Array(e.memory.buffer);

function wasmMatrix(text, ecc) {
  const codes = { L: 0, M: 1, Q: 2, H: 3 };
  const bytes = new TextEncoder().encode(text);
  const tp = alloc(bytes.length);
  const cap = 57 * 57;
  const op = alloc(cap);
  mem().set(bytes, tp);
  const side = e.upiqr_encode(tp, bytes.length, codes[ecc], op, cap);
  e.blood_free(tp, bytes.length);
  if (side <= 0) {
    e.blood_free(op, cap);
    return { error: side };
  }
  const cells = mem().slice(op, op + side * side);
  e.blood_free(op, cap);
  return { side, matrix: Array.from({ length: side }, (_, r) => Array.from(cells.subarray(r * side, (r + 1) * side)).join("")).join("\n") };
}

const texts = [
  "upi://pay?pa=a@b",
  "upi://pay?pa=bhar4t%40upi&pn=Bharat+Sahu",
  "upi://pay?pa=merchant%40okhdfcbank&pn=Merchant+Store&am=499.00&mam=100.00&cu=INR&mc=1234&tid=txn123&tr=ref456&tn=Order+42",
  "upi://pay?pa=shop%40paytm&pn=%E0%AE%AA%E0%AE%B0%E0%AE%A4%E0%AF%8D+%E0%AE%9A%E0%AE%BE%E0%AE%95%E0%AF%81&am=99.00&tn=%E0%A4%9A%E0%A4%BE%E0%A4%AF",
  "upi://pay?pa=upi://pay?pa=a@b&pn=Test+Shop",
  "upi://pay?" + "a".repeat(150),
];

let pass = 0, fail = 0;
for (const t of texts) {
  for (const ecc of ["L", "M", "Q", "H"]) {
    const orig = (() => {
      try {
        const { matrix, version } = encodeQRMatrix(t, normalizeErrorCorrectionLevel(ecc));
        return { side: matrix.length, matrix: matrix.map((r) => r.join("")).join("\n"), version };
      } catch (err) { return { error: String(err.message) }; }
    })();
    const w = wasmMatrix(t, ecc);
    if (orig.error) {
      if (w.error === -3) { pass++; } else { fail++; console.log(`FAIL error case ${JSON.stringify(t.slice(0, 30))} ${ecc}: wasm=${JSON.stringify(w)}`); }
      continue;
    }
    if (w.error) { fail++; console.log(`FAIL wasm error ${w.error} for ${t.slice(0, 30)} ${ecc}`); continue; }
    if (w.side === orig.side && w.matrix === orig.matrix) { pass++; }
    else { fail++; console.log(`FAIL matrix mismatch ${t.slice(0, 30)} ${ecc}`); }
  }
}
// error path: bad ecc code and invalid utf-8
const tp = alloc(4); mem().set([0xff, 0xfe, 0xfd, 0xfc], tp);
const op = alloc(100);
const bad = e.upiqr_encode(tp, 4, 1, op, 100);
const badEcc = e.upiqr_encode(tp, 0, 9, op, 100);
console.log(`wasm invalid-utf8 -> ${bad} (want -1), bad-ecc -> ${badEcc} (want -2)`);
if (bad === -1 && badEcc === -2) pass++; else fail++;
console.log(`\n${pass}/${pass + fail} wasm parity checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
