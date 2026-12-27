#!/usr/bin/env python3
"""Generate the offline speech-fallback clips for BoloPe.

When a device has no system SpeechSynthesis voice for a language, the app
assembles spoken amounts from small pre-recorded clips: number digits, a
decimal-point word, and the pre/post fragments of each language's phrase
templates in docs/pay-parse.js.

Outputs docs/audio/speech/<lang-code>/<segment>.mp3 and prints a JSON summary.
Run from the repo root: python3 scripts/gen_speech_audio.py
Sources: edge-tts (9 languages), gTTS (Punjabi), espeak-ng (Odia).
"""
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "audio", "speech")
MARK = "__BOLO_AMT__"

EDGE_VOICE = {
    "en-IN": "en-IN-NeerjaNeural", "hi-IN": "hi-IN-SwaraNeural", "ta-IN": "ta-IN-PallaviNeural",
    "te-IN": "te-IN-ShrutiNeural", "kn-IN": "kn-IN-SapnaNeural", "ml-IN": "ml-IN-SobhanaNeural",
    "mr-IN": "mr-IN-AarohiNeural", "bn-IN": "bn-IN-TanishaaNeural", "gu-IN": "gu-IN-DhwaniNeural",
}
GTTS_LANG = {"pa-IN": "pa"}
ESPEAK_LANG = {"or-IN": "or"}

DIGIT_WORDS = {
    "en-IN": ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"],
    "hi-IN": ["शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ"],
    "ta-IN": ["பூஜ்ஜியம்", "ஒன்று", "இரண்டு", "மூன்று", "நான்கு", "ஐந்து", "ஆறு", "ஏழு", "எட்டு", "ஒன்பது"],
    "te-IN": ["సున్నా", "ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది"],
    "kn-IN": ["ಸೊನ್ನೆ", "ಒಂದು", "ಎರಡು", "ಮೂರು", "ನಾಲ್ಕು", "ಐದು", "ಆರು", "ಏಳು", "ಎಂಟು", "ಒಂಬತ್ತು"],
    "ml-IN": ["പൂജ്യം", "ഒന്ന്", "രണ്ട്", "മൂന്ന്", "നാല്", "അഞ്ച്", "ആറ്", "ഏഴ്", "എട്ട്", "ഒമ്പത്"],
    "mr-IN": ["शून्य", "एक", "दोन", "तीन", "चार", "पाच", "सहा", "सात", "आठ", "नऊ"],
    "bn-IN": ["শূন্য", "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়"],
    "gu-IN": ["શૂન્ય", "એક", "બે", "ત્રણ", "ચાર", "પાંચ", "છ", "સાત", "આઠ", "નવ"],
    "pa-IN": ["ਸਿਫ਼ਰ", "ਇੱਕ", "ਦੋ", "ਤਿੰਨ", "ਚਾਰ", "ਪੰਜ", "ਛੇ", "ਸੱਤ", "ਅੱਠ", "ਨੌਂ"],
    "or-IN": ["ଶୂନ୍ୟ", "ଏକ", "ଦୁଇ", "ତିନି", "ଚାରି", "ପାଞ୍ଚ", "ଛଅ", "ସାତ", "ଆଠ", "ନଅ"],
}
POINT_WORDS = {
    "en-IN": "point", "hi-IN": "दशमलव", "ta-IN": "புள்ளி", "te-IN": "దశాంశం",
    "kn-IN": "ದಶಮಾಂಶ", "ml-IN": "ദശാംശം", "mr-IN": "दशांश", "bn-IN": "দশমিক",
    "gu-IN": "દશાંશ", "pa-IN": "ਦਸ਼ਮਲਵ", "or-IN": "ଦଶମିକ",
}
TEMPLATE_KEYS = ["phrase", "cash", "either", "sayUpi", "sayCash", "paid", "paidCash"]

NODE_DUMP = r"""
import { CUSTOMER_LANGS } from "./docs/pay-parse.js";
const M = %s;
const make = {
  phrase: (l) => l.phrase(M), cash: (l) => l.cash(M), either: (l) => l.either(M),
  sayUpi: (l) => l.sayUpi(M), sayCash: (l) => l.sayCash(M),
  paid: (l) => l.paid(M), paidCash: (l) => l.paidCash(M),
};
const out = CUSTOMER_LANGS.map((l) => {
  const t = {};
  for (const [k, fn] of Object.entries(make)) {
    const s = fn(l);
    const i = s.indexOf(M);
    if (i < 0) throw new Error(l.code + " " + k + " missing marker");
    t[k] = { pre: s.slice(0, i).trim(), post: s.slice(i + M.length).trim() };
  }
  return { code: l.code, templates: t };
});
console.log(JSON.stringify(out));
"""


def load_templates():
    src = NODE_DUMP % json.dumps(MARK)
    r = subprocess.run(["node", "--input-type=module", "-e", src], cwd=ROOT,
                       check=True, capture_output=True, text=True)
    return json.loads(r.stdout)


TRIM_FILTER = (
    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,"
    "areverse,"
    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04,"
    "areverse"
)


def to_mp3(src, dst, bitrate="24k"):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-af", TRIM_FILTER,
                    "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", bitrate, dst],
                   check=True)


def synth_once(lang, text, dst):
    tmp = dst + ".raw.mp3"
    if lang in EDGE_VOICE:
        subprocess.run(["edge-tts", "--voice", EDGE_VOICE[lang], "--text", text, "--write-media", tmp],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)
        to_mp3(tmp, dst)
        os.remove(tmp)
    elif lang in GTTS_LANG:
        from gtts import gTTS
        gTTS(text=text, lang=GTTS_LANG[lang]).save(tmp)
        to_mp3(tmp, dst)
        os.remove(tmp)
    elif lang in ESPEAK_LANG:
        with tempfile.TemporaryDirectory() as td:
            wav = os.path.join(td, "raw.wav")
            subprocess.run(["espeak-ng", "-v", ESPEAK_LANG[lang], "-s", "140", "-w", wav, text],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            to_mp3(wav, dst)
    else:
        raise SystemExit("no voice for " + lang)


def synth(lang, text, dst):
    last = None
    for attempt in range(4):
        try:
            synth_once(lang, text, dst)
            if os.path.getsize(dst) > 300:
                return
        except Exception as e:  # noqa: BLE001 - retry network/TTS failures
            last = e
            try:
                if os.path.exists(dst):
                    os.remove(dst)
            except OSError:
                pass
    raise RuntimeError(f"failed to synthesize {lang}: {text!r}: {last}")


def main():
    langs = load_templates()
    jobs = []
    for lang in langs:
        code = lang["code"]
        d = os.path.join(OUT, code.lower())
        os.makedirs(d, exist_ok=True)
        for i, word in enumerate(DIGIT_WORDS[code]):
            jobs.append((code, word, os.path.join(d, f"d{i}.mp3")))
        jobs.append((code, POINT_WORDS[code], os.path.join(d, "point.mp3")))
        for key in TEMPLATE_KEYS:
            parts = lang["templates"][key]
            if parts["pre"]:
                jobs.append((code, parts["pre"], os.path.join(d, f"{key}-pre.mp3")))
            if parts["post"]:
                jobs.append((code, parts["post"], os.path.join(d, f"{key}-post.mp3")))
    print(f"generating {len(jobs)} clips...", flush=True)
    done = 0
    errors = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(synth, code, text, dst): (code, text, dst) for code, text, dst in jobs}
        for fut in as_completed(futs):
            code, text, dst = futs[fut]
            try:
                fut.result()
                done += 1
                if done % 25 == 0:
                    print(f"  {done}/{len(jobs)}", flush=True)
            except Exception as e:  # noqa: BLE001
                errors.append(str(e))
                print("ERROR", e, flush=True)
    if errors:
        print(f"{len(errors)} failures", file=sys.stderr)
        return 1
    total = sum(os.path.getsize(dst) for _, _, dst in jobs)
    print(json.dumps({"languages": len(langs), "clips": len(jobs), "bytes": total}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
