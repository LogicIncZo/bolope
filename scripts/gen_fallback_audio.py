#!/usr/bin/env python3
"""Generate the offline recorded-phrase fallback clips for BoloPe.

Outputs docs/audio/phrases/<lang-code>/<phrase-index>.mp3 (one per PHRASES entry x 11 languages)
and docs/audio/chime.mp3. Run from the repo root: python3 scripts/gen_fallback_audio.py
Sources: edge-tts (9 languages), gTTS (Punjabi), espeak-ng (Odia)."""
import json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "audio")
PHRASES_JS = os.path.join(ROOT, "docs", "pay-parse.js")

EDGE_VOICE = {
    "en-IN": "en-IN-NeerjaNeural", "hi-IN": "hi-IN-SwaraNeural", "ta-IN": "ta-IN-PallaviNeural",
    "te-IN": "te-IN-ShrutiNeural", "kn-IN": "kn-IN-SapnaNeural", "ml-IN": "ml-IN-SobhanaNeural",
    "mr-IN": "mr-IN-AarohiNeural", "bn-IN": "bn-IN-TanishaaNeural", "gu-IN": "gu-IN-DhwaniNeural",
}
GTTS_LANG = {"pa-IN": "pa"}
ESPEAK_LANG = {"or-IN": "or"}

def load_phrases():
    src = open(PHRASES_JS, encoding="utf-8").read()
    start = src.index("export const PHRASES = [")
    chunk = src[start:]
    rows = []
    for m in re.finditer(r'en:\s*"([^"]+)",\s*tr:\s*\{(.*?)\n    \},', chunk, re.S):
        en, body = m.group(1), m.group(2)
        tr = dict(re.findall(r'"([a-z]{2}-IN)":\s*"([^"]+)"', body))
        rows.append({"en": en, "tr": tr})
    assert len(rows) >= 5, f"expected at least 5 phrases, got {len(rows)}"
    return rows

def to_mp3(src, dst, bitrate="24k"):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", "24000",
                    "-codec:a", "libmp3lame", "-b:a", bitrate, dst], check=True)

def synth_edge(text, voice, dst):
    tmp = dst + ".raw.mp3"
    subprocess.run(["edge-tts", "--voice", voice, "--text", text, "--write-media", tmp],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)
    to_mp3(tmp, dst)
    os.remove(tmp)

def synth_gtts(text, lang, dst):
    from gtts import gTTS
    tmp = dst + ".raw.mp3"
    gTTS(text=text, lang=lang).save(tmp)
    to_mp3(tmp, dst)
    os.remove(tmp)

def synth_espeak(text, voice, dst):
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, "raw.wav")
        subprocess.run(["espeak-ng", "-v", voice, "-s", "140", "-w", wav, text], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        to_mp3(wav, dst)

def main():
    phrases = load_phrases()
    langs = list(phrases[0]["tr"].keys())
    assert len(langs) == 11, langs
    total = 0
    for lang in langs:
        d = os.path.join(OUT, "phrases", lang.lower())
        os.makedirs(d, exist_ok=True)
        for i, p in enumerate(phrases):
            text = p["tr"][lang]
            dst = os.path.join(d, f"{i}.mp3")
            if lang in EDGE_VOICE:
                synth_edge(text, EDGE_VOICE[lang], dst)
            elif lang in GTTS_LANG:
                synth_gtts(text, GTTS_LANG[lang], dst)
            elif lang in ESPEAK_LANG:
                synth_espeak(text, ESPEAK_LANG[lang], dst)
            else:
                raise SystemExit("no voice for " + lang)
            total += os.path.getsize(dst)
    os.makedirs(OUT, exist_ok=True)
    chime = os.path.join(OUT, "chime.mp3")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error",
                    "-f", "lavfi", "-i", "sine=frequency=880:duration=0.12",
                    "-f", "lavfi", "-i", "sine=frequency=1175:duration=0.18",
                    "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1,volume=0.35,afade=t=out:st=0.24:d=0.06",
                    "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "32k", chime], check=True)
    total += os.path.getsize(chime)
    print(json.dumps({"languages": len(langs), "phrases": len(phrases), "files": len(langs) * len(phrases) + 1, "bytes": total}))

if __name__ == "__main__":
    main()
