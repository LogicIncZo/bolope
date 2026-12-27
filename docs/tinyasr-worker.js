/* TinyASR in the browser: the Web Worker that runs the speech engine, so the page never freezes.
 * TinyASR (engine and model files) is GPL-3.0-or-later — see docs/vendor/tinyasr/NOTICE-tinyasr.txt.
 *
 * The worker loads the vendored WebAssembly engine and Silero VAD, downloads the selected model
 * pack (.tzf.gz) once from a pinned upstream commit, checks its SHA-256, keeps the compressed file
 * in this site's Cache Storage, and transcribes the 16 kHz mono float audio the page sends it.
 * Audio and transcripts never leave the device: the only network requests are for the engine's
 * VAD file and the selected model pack.
 *
 * Messages in                                          Messages out
 *   {type:'load', file, url, sha256, bytes}             {type:'progress', stage, loaded, total}...
 *                                                        then {type:'ready', file, source, saved}
 *   {type:'transcribe', id, pcm, lang}                  {type:'result', id, text, seconds, ms}
 * Errors come back as {type:'error', stage, id, message}.
 */
'use strict'

var CACHE_NAME = 'bolo-pay-tinyasr-v1'
var SR = 16000
var VAD_URL = 'https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b/models/silero_vad.onnx.gz'
var VAD_SHA256 = '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'
var VAD_BYTES = 1936861
var BEAM = 1

var x = null // TinyASR WebAssembly exports
var MEM = null // Uint8Array view; always read HEAPU8 afresh because growth replaces the buffer
var enginePromise = null
var loaded = null // { file, ptr }
var vadBytes = null
var encoder = new TextEncoder()

function send(msg) {
  self.postMessage(msg)
}

function mem() {
  return new Uint8Array(MEM.buffer)
}

function str(p) {
  if (!p) return null
  var m = mem()
  var e = p
  while (m[e]) e++
  return new TextDecoder().decode(m.slice(p, e))
}

function put(bytes) {
  var p = x.tinyasr_alloc(bytes.length)
  if (!p) throw new Error('out of memory')
  mem().set(bytes, p)
  return [p, bytes.length]
}

function cstr(s) {
  return put(encoder.encode(s + '\0'))
}

function free(pair) {
  x.tinyasr_dealloc(pair[0], pair[1])
}

function withPcm(a, f) {
  var p = x.tinyasr_alloc(a.length * 4)
  if (!p) throw new Error('out of memory')
  new Float32Array(MEM.buffer, p, a.length).set(a)
  try {
    return f(p)
  } finally {
    x.tinyasr_dealloc(p, a.length * 4)
  }
}

async function sha256Hex(bytes) {
  var d = new Uint8Array(await self.crypto.subtle.digest('SHA-256', bytes))
  return Array.from(d, function (v) { return v.toString(16).padStart(2, '0') }).join('')
}

async function openCache() {
  try {
    return self.caches ? await self.caches.open(CACHE_NAME) : null
  } catch (e) {
    return null // private windows and blocked storage: it still works, it just downloads again next time
  }
}

async function gunzip(buf) {
  var b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength))
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot unpack the compressed speech model.')
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

async function getGzCached(url, sha256, expectedBytes, stage) {
  var cache = await openCache()
  if (cache) {
    var hit = await cache.match(url)
    if (hit) {
      var cached = await hit.arrayBuffer()
      var cachedOk = true
      if (sha256 && self.crypto && self.crypto.subtle) cachedOk = (await sha256Hex(cached)) === sha256
      if (cachedOk) {
        send({ type: 'progress', stage: stage, loaded: cached.byteLength, total: cached.byteLength, cached: true })
        return { buf: cached, source: 'cache', saved: true }
      }
      await cache.delete(url)
    }
  }
  var res = await fetch(url, { mode: 'cors', credentials: 'omit' })
  if (!res.ok) throw new Error('The speech model download failed (HTTP ' + res.status + ').')
  var total = Number(res.headers.get('content-length')) || expectedBytes || 0
  var parts = []
  var got = 0
  var last = 0
  var reader = res.body.getReader()
  for (;;) {
    var step = await reader.read()
    if (step.done) break
    parts.push(step.value)
    got += step.value.length
    if (Date.now() - last > 100) {
      last = Date.now()
      send({ type: 'progress', stage: stage, loaded: got, total: Math.max(total, got) })
    }
  }
  var bytes = new Uint8Array(got)
  var at = 0
  for (var i = 0; i < parts.length; i++) {
    bytes.set(parts[i], at)
    at += parts[i].length
  }
  if (sha256 && self.crypto && self.crypto.subtle) {
    var hex = await sha256Hex(bytes)
    if (hex !== sha256) throw new Error('The downloaded model has SHA-256 ' + hex + ', not the expected ' + sha256 + '.')
  }
  var saved = false
  if (cache) {
    try {
      await cache.put(url, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }))
      saved = true
    } catch (e) {
      /* storage full or blocked: it works now and downloads again next time */
    }
  }
  return { buf: bytes.buffer, source: 'network', saved: saved }
}

async function ensureEngine() {
  if (x) return
  if (!enginePromise) {
    enginePromise = (async function () {
      var base = new URL('vendor/tinyasr/', self.location.href).href
      async function tryWasm(name) {
        var r = await fetch(base + name)
        if (!r.ok) throw new Error('Could not load the speech engine (HTTP ' + r.status + ').')
        var b = await r.arrayBuffer()
        if (!WebAssembly.validate(b)) throw new Error(name + ' is not supported by this browser.')
        return b
      }
      var bytes
      try {
        bytes = await tryWasm('tinyasr-relaxed.wasm')
      } catch (e) {
        bytes = await tryWasm('tinyasr.wasm')
      }
      var mod = await WebAssembly.compile(bytes)
      var inst = await WebAssembly.instantiate(mod, {
        env: { now: function () { return performance.now() / 1000 } },
      })
      x = inst.exports
      MEM = x.memory
    })()
  }
  try {
    await enginePromise
  } catch (e) {
    enginePromise = null
    throw e
  }
}

async function getVad() {
  if (vadBytes) return vadBytes
  var got = await getGzCached(VAD_URL, VAD_SHA256, VAD_BYTES, 'engine')
  vadBytes = new Uint8Array(await gunzip(got.buf))
  return vadBytes
}

async function load(msg) {
  await ensureEngine()
  var vad = await getVad()
  var got = await getGzCached(msg.url, msg.sha256, msg.bytes, 'model')
  var tzf = new Uint8Array(await gunzip(got.buf))
  var a = put(tzf)
  var v = put(vad)
  var err = x.tinyasr_alloc(512)
  if (!err) throw new Error('out of memory')
  mem()[err] = 0
  var ptr = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 512)
  var e = str(err)
  x.tinyasr_dealloc(err, 512)
  free(a)
  free(v)
  if (!ptr) throw new Error(e || 'Could not load the TinyASR model.')
  loaded = { file: msg.file, ptr: ptr }
  send({ type: 'ready', file: msg.file, source: got.source, saved: got.saved })
}

function transcribe(msg) {
  if (!loaded) throw new Error('The on-device model is not ready yet.')
  var pcm = msg.pcm // Float32Array, 16 kHz mono, [-1, 1]
  var seconds = pcm.length / SR
  var l = cstr(msg.lang || '')
  var err = x.tinyasr_alloc(512)
  if (!err) throw new Error('out of memory')
  mem()[err] = 0
  // tinyasr_file_new(models, lang, beam, err, err_len) — exactly one language code
  var f = x.tinyasr_file_new(loaded.ptr, l[0], BEAM, err, 512)
  var e = str(err)
  x.tinyasr_dealloc(err, 512)
  free(l)
  if (!f) throw new Error(e || 'Could not start recognition.')
  var pieces = []
  var drain = function () {
    for (var r; (r = x.tinyasr_file_next(f));) {
      var words = JSON.parse(str(r))
      for (var i = 0; i < words.length; i++) pieces.push(words[i])
    }
  }
  var t0 = performance.now()
  try {
    for (var off = 0; off < pcm.length; off += 80000) {
      var ch = pcm.subarray(off, Math.min(off + 80000, pcm.length))
      withPcm(ch, function (p) { x.tinyasr_file_push(f, p, ch.length) })
      drain()
    }
    x.tinyasr_file_finish(f)
    drain()
    var ms = performance.now() - t0
    var text = pieces.map(function (w, i) {
      return (i && !w.join ? ' ' : '') + w.text
    }).join('').trim()
    send({ type: 'result', id: msg.id, text: text, seconds: seconds, ms: ms })
  } finally {
    x.tinyasr_file_free(f)
  }
}

self.onmessage = async function (ev) {
  var msg = ev.data || {}
  try {
    if (msg.type === 'load') await load(msg)
    else if (msg.type === 'transcribe') {
      if (!loaded) throw new Error('The on-device model is not ready yet.')
      transcribe(msg)
    }
  } catch (err) {
    send({ type: 'error', stage: msg.type, id: msg.id, message: String((err && err.message) || err) })
  }
}
