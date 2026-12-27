// Differential parity harness: original TypeScript `upiqr` (bhar4t/upiqr) vs the Blood rewrite.
// Usage: ORIG=/path/to/upiqr UPIQR_BIN=/path/to/upiqr-blood/upiqr node parity.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ORIG = process.env.ORIG;
const BIN = process.env.UPIQR_BIN || new URL("../upiqr", import.meta.url).pathname;
if (!ORIG) {
  console.error("set ORIG=/path/to/bhar4t/upiqr");
  process.exit(2);
}
const imp = (rel) => import(pathToFileURL(join(ORIG, rel)).href);
const { encodeQRMatrix, normalizeErrorCorrectionLevel } = await imp("dist/qr/encoder.js");
const { renderModulesToRGBA } = await imp("dist/qr/pixels.js");
const { resolveRenderOptions } = await imp("dist/qr/options.js");
const { parseHexColor } = await imp("dist/qr/color.js");
const { encodePNG } = await imp("dist/qr/png.js");
const { upiqrSync } = await imp("dist/index.js");
const jsQR = (await imp("node_modules/jsqr/dist/jsQR.js")).default;

const sha = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 16);

function decodeOwnPng(buffer) {
  if (!buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) throw new Error("bad png signature");
  let offset = 8, width = 0, height = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data.readUInt8(8) !== 8 || data.readUInt8(9) !== 6) throw new Error("unsupported png");
    } else if (type === "IDAT") idat.push(Buffer.from(data));
    else if (type === "IEND") break;
    offset += 8 + length + 4;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    if (raw[rowStart] !== 0) throw new Error(`filter ${raw[rowStart]}`);
    raw.copy(pixels, y * stride, rowStart + 1, rowStart + 1 + stride);
  }
  return { width, height, data: pixels };
}

function original(c) {
  const p = c.params ?? {};
  const o = c.options ?? {};
  try {
    const res = upiqrSync(p, o);
    const ecc = normalizeErrorCorrectionLevel(o.errorCorrectionLevel);
    const { matrix, version } = encodeQRMatrix(res.intent, ecc);
    const ro = resolveRenderOptions(matrix.length, o);
    const image = renderModulesToRGBA(matrix, ro);
    const png = encodePNG(image);
    return {
      ok: true,
      intent: res.intent,
      version,
      side: matrix.length,
      matrix: matrix.map((r) => r.join("")).join("\n"),
      pixels: Buffer.from(image.data),
      width: image.width,
      height: image.height,
      pngLen: png.length,
    };
  } catch (e) {
    return { ok: false, message: String(e.message) };
  }
}

function blood(c, tmp) {
  const p = c.params ?? {};
  const o = c.options ?? {};
  const args = [];
  const map = [
    ["payeeVPA", "--vpa"], ["payeeName", "--name"], ["amount", "--amount"],
    ["minimumAmount", "--mam"], ["currency", "--cu"], ["payeeMerchantCode", "--mc"],
    ["transactionId", "--tid"], ["transactionRef", "--tr"], ["transactionNote", "--tn"],
  ];
  for (const [k, flag] of map) if (p[k] !== undefined) args.push(flag, String(p[k]));
  if (o.errorCorrectionLevel !== undefined) args.push("--ecc", String(o.errorCorrectionLevel));
  if (o.scale !== undefined) args.push("--scale", String(o.scale));
  if (o.margin !== undefined) args.push("--margin", String(o.margin));
  if (o.width !== undefined) args.push("--width", String(o.width));
  if (o.color?.dark !== undefined) args.push("--dark", String(o.color.dark));
  if (o.color?.light !== undefined) args.push("--light", String(o.color.light));
  const outPath = join(tmp, "out.png");
  args.push("--out", outPath, "--matrix", "--json");
  let stdout = "", stderr = "", status = 0;
  try {
    stdout = execFileSync(BIN, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    status = e.status ?? 1;
    stderr = String(e.stderr ?? "");
  }
  if (status !== 0) {
    const m = stderr.match(/^error: ([\s\S]*)$/m);
    return { ok: false, message: m ? m[1].replace(/\n$/, "") : stderr.trim() };
  }
  const lines = stdout.split("\n");
  const json = JSON.parse(lines[0]);
  const header = lines[1].match(/^version (\d+) side (\d+)$/);
  const side = Number(header[2]);
  const rows = lines.slice(2, 2 + side);
  const png = readFileSync(outPath);
  const dec = decodeOwnPng(png);
  return {
    ok: true,
    intent: json.intent,
    version: json.version,
    side,
    matrix: rows.join("\n"),
    pixels: dec.data,
    width: dec.width,
    height: dec.height,
    pngLen: png.length,
    decodable: jsQR(new Uint8ClampedArray(dec.data.buffer, dec.data.byteOffset, dec.data.byteLength), dec.width, dec.height)?.data ?? null,
  };
}

const intents = [
  { payeeVPA: "bhar4t@upi", payeeName: "Bharat Sahu" },
  { payeeVPA: "merchant@okhdfcbank", payeeName: "Merchant Store", amount: "499.00", minimumAmount: "100.00", currency: "INR", payeeMerchantCode: "1234", transactionId: "txn123", transactionRef: "ref456", transactionNote: "Order 42" },
  { payeeVPA: "a@b", payeeName: "Cd" },
  { payeeVPA: "upi://pay?pa=a@b", payeeName: "Test Shop" },
  { payeeVPA: "shop@ybl", payeeName: "Bharat Sahu", amount: "12.50", transactionNote: "Tea & snacks = 2+1" },
  { payeeVPA: "shop@paytm", payeeName: "பரத் சாகு", amount: "99.00", transactionNote: "चाय" },
  { payeeVPA: "cashless@okaxis", payeeName: "Cashless Consumer", amount: "1.00", transactionNote: "100% * (yes) ~ done!" },
  { payeeVPA: "ms@oksbi", payeeName: "दुकान" },
];

const cases = [];
for (const p of intents) for (const ecc of ["L", "M", "Q", "H"]) cases.push({ name: `${p.payeeVPA} ecc=${ecc}`, params: p, options: { errorCorrectionLevel: ecc } });
cases.push(
  { name: "long payload 150a", params: { payeeVPA: "upi://pay?" + "a".repeat(150), payeeName: "Long Payload" }, options: { errorCorrectionLevel: "M" } },
  { name: "ecc long form low", params: intents[1], options: { errorCorrectionLevel: "low" } },
  { name: "ecc long form MEDIUM upper", params: intents[1], options: { errorCorrectionLevel: "MEDIUM" } },
  { name: "ecc Quartile", params: intents[0], options: { errorCorrectionLevel: "Quartile" } },
  { name: "ecc high", params: intents[2], options: { errorCorrectionLevel: "high" } },
  { name: "colors #rgb", params: intents[0], options: { color: { dark: "#000", light: "#fff" } } },
  { name: "colors #rgba", params: intents[0], options: { color: { dark: "#0a1f", light: "#fef6" } } },
  { name: "colors #rrggbb", params: intents[0], options: { color: { dark: "#0a1f44", light: "#fef6e4" } } },
  { name: "colors #rrggbbaa", params: intents[0], options: { color: { dark: "#0a1f44ff", light: "#fef6e4ff" }, scale: 6 } },
  { name: "scale 1 margin 4", params: intents[2], options: { errorCorrectionLevel: "H", scale: 1 } },
  { name: "scale 6 margin 2", params: intents[1], options: { scale: 6, margin: 2 } },
  { name: "margin 0", params: intents[2], options: { margin: 0 } },
  { name: "width 200", params: intents[1], options: { width: 200 } },
  { name: "width 17 too narrow", params: intents[0], options: { width: 17 } },
  { name: "width 1000", params: intents[1], options: { width: 1000, scale: 2 } },
  { name: "err missing fields", params: { payeeVPA: "", payeeName: "" } },
  { name: "err missing name only", params: { payeeVPA: "bhar4t@upi", payeeName: "" } },
  { name: "err short vpa", params: { payeeVPA: "a@b", payeeName: "Bharat Sahu" } },
  { name: "err short name", params: { payeeVPA: "bhar4t@upi", payeeName: "Cd" } },
  { name: "err invalid ecc", params: intents[0], options: { errorCorrectionLevel: "invalid" } },
  { name: "err bad color", params: intents[0], options: { color: { dark: "#00", light: "#ffffff" } } },
  { name: "err bad color digits", params: intents[0], options: { color: { dark: "#gggggg", light: "#ffffff" } } },
  { name: "err negative margin", params: intents[0], options: { margin: -1 } },
  { name: "err zero scale", params: intents[0], options: { scale: 0 } },
  { name: "err too long", params: { payeeVPA: "x".repeat(5000), payeeName: "Huge" }, options: { errorCorrectionLevel: "H" } },
  { name: "err too long small", params: { payeeVPA: "x".repeat(400), payeeName: "Huge" }, options: { errorCorrectionLevel: "H" } },
);

const tmp = mkdtempSync(join(tmpdir(), "upiqr-parity-"));
let pass = 0, fail = 0;
const results = [];
for (const c of cases) {
  const o = original(c);
  const b = blood(c, tmp);
  const diffs = [];
  if (o.ok !== b.ok) diffs.push(`ok mismatch: orig=${o.ok} blood=${b.ok}`);
  else if (!o.ok) {
    if (o.message !== b.message) diffs.push(`error msg mismatch:\n  orig : ${JSON.stringify(o.message)}\n  blood: ${JSON.stringify(b.message)}`);
  } else {
    if (o.intent !== b.intent) diffs.push(`intent: orig=${o.intent} blood=${b.intent}`);
    if (o.version !== b.version) diffs.push(`version: orig=${o.version} blood=${b.version}`);
    if (o.side !== b.side) diffs.push(`side: orig=${o.side} blood=${b.side}`);
    if (o.matrix !== b.matrix) diffs.push(`matrix differs (${o.matrix.length} vs ${b.matrix.length} chars)`);
    if (o.width !== b.width || o.height !== b.height) diffs.push(`size: ${o.width}x${o.height} vs ${b.width}x${b.height}`);
    else if (!o.pixels.equals(b.pixels)) diffs.push(`png pixels differ (${sha(o.pixels)} vs ${sha(b.pixels)})`);
    if (b.decodable !== b.intent) diffs.push(`jsQR decode mismatch: ${JSON.stringify(b.decodable)}`);
  }
  if (diffs.length) { fail++; results.push({ name: c.name, status: "FAIL", diffs }); }
  else { pass++; results.push({ name: c.name, status: o.ok ? "ok" : "ok(err)", detail: o.ok ? `v${o.version} side ${o.side} px ${o.width}x${o.height} matrix ${sha(o.matrix)} png ${o.pngLen}B vs ${b.pngLen}B` : o.message.split("\n")[0].slice(0, 80) }); }
}
rmSync(tmp, { recursive: true, force: true });
for (const r of results) {
  if (r.status === "FAIL") console.log(`FAIL  ${r.name}\n      ${r.diffs.join("\n      ")}`);
  else console.log(`ok    ${r.name} — ${r.detail}`);
}
console.log(`\n${pass}/${cases.length} parity cases passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
