#!/usr/bin/env node
// Local HTTP smoke for the BoloPe PWA. Serves docs/ over 127.0.0.1 and checks
// that the app shell, manifest, LICENSE and every service-worker precache
// entry resolve with HTTP 200. Full browser-level E2E is tracked separately.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../docs/", import.meta.url)));
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".wasm": "application/wasm",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
};

function resolveRequestPath(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(urlPath, "http://localhost").pathname);
  } catch {
    return null;
  }
  if (pathname === "/") pathname = "/index.html";
  const full = normalize(join(ROOT, pathname));
  if (full !== ROOT && !full.startsWith(ROOT + sep)) return null;
  return full;
}

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain" });
    res.end("method not allowed");
    return;
  }
  const file = resolveRequestPath(req.url || "/");
  if (!file) {
    res.writeHead(403, { "content-type": "text/plain" });
    res.end("forbidden");
    return;
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not a file");
    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
      "content-length": body.length,
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
});

await new Promise((resolveListen, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolveListen);
});
const base = `http://127.0.0.1:${server.address().port}`;
const failures = [];
let assetCount = 0;

const check = (ok, message) => {
  if (!ok) failures.push(message);
};

try {
  const shellRes = await fetch(`${base}/`);
  check(shellRes.status === 200, `GET / -> ${shellRes.status}`);
  const html = await shellRes.text();
  check(html.includes("<title>BoloPe"), "index.html does not contain the BoloPe title");

  const swRes = await fetch(`${base}/sw.js`);
  check(swRes.status === 200, `GET /sw.js -> ${swRes.status}`);
  const sw = await swRes.text();
  const assets = [...sw.matchAll(/^\s*"(\.\/[^"]+)",?\s*$/gm)].map((m) => m[1]);
  assetCount = assets.length;
  check(assets.length > 0, "could not parse ASSETS from docs/sw.js");
  for (const asset of assets) {
    const url = asset === "./" ? `${base}/` : `${base}/${asset.slice(2)}`;
    const res = await fetch(url);
    check(res.status === 200, `precache ${asset} -> ${res.status}`);
  }

  const versionRes = await fetch(`${base}/version.js`);
  check(versionRes.status === 200, `GET /version.js -> ${versionRes.status}`);
  const manifestRes = await fetch(`${base}/manifest.webmanifest`);
  check(manifestRes.status === 200, `GET /manifest.webmanifest -> ${manifestRes.status}`);
  if (manifestRes.status === 200) {
    const manifest = await manifestRes.json();
    for (const icon of manifest.icons || []) {
      const res = await fetch(new URL(icon.src, `${base}/`));
      check(res.status === 200, `manifest icon ${icon.src} -> ${res.status}`);
    }
    for (const shot of manifest.screenshots || []) {
      const res = await fetch(new URL(shot.src, `${base}/`));
      check(res.status === 200, `manifest screenshot ${shot.src} -> ${res.status}`);
    }
  }

  const licenseRes = await fetch(`${base}/LICENSE`);
  check(licenseRes.status === 200, `GET /LICENSE -> ${licenseRes.status}`);
} catch (err) {
  failures.push(`smoke error: ${err?.stack || err}`);
} finally {
  await new Promise((resolveClose) => server.close(resolveClose));
}

if (failures.length) {
  console.error(`PWA smoke FAILED (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(
  `PWA smoke passed: app shell, manifest, LICENSE and ${assetCount} precache URLs returned 200.`
);
