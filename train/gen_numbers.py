#!/usr/bin/env python3
"""Generate synthetic number-dictation clips for Shruti/Whistle fine-tuning.

For each (language, voice, number) it asks edge-tts to speak "<n> <rupee word>",
converts to 16 kHz mono WAV and writes JSONL rows {"audio", "text", "language"}
whose target is the ASCII digit string (so no word parser is needed at inference).

edge-tts rate-limits; this script backs off and resumes (existing WAVs are skipped).
Voices exist for 9 Indic languages in edge-tts (bn, gu, hi, kn, ml, mr, ta, te, ur)
plus en; pa, or and the other Eighth-Schedule languages need another TTS source.
"""
import argparse, json, os, subprocess, sys, time

VOICES = {
    "hi": ("hi-IN-MadhurNeural", "hi-IN-SwaraNeural"),
    "ta": ("ta-IN-ValluvarNeural", "ta-IN-PallaviNeural"),
    "te": ("te-IN-MohanNeural", "te-IN-ShrutiNeural"),
    "kn": ("kn-IN-GaganNeural", "kn-IN-SapnaNeural"),
    "ml": ("ml-IN-MidhunNeural", "ml-IN-SobhanaNeural"),
    "mr": ("mr-IN-ManoharNeural", "mr-IN-AarohiNeural"),
    "bn": ("bn-IN-BashkarNeural", "bn-IN-TanishaaNeural"),
    "gu": ("gu-IN-NiranjanNeural", "gu-IN-DhwaniNeural"),
    "ur": ("ur-IN-SalmanNeural", "ur-IN-GulNeural"),
    "en": ("en-IN-PrabhatNeural", "en-IN-NeerjaNeural"),
}
RUPEE = {"hi": "रुपये", "ta": "ரூபாய்", "te": "రూపాయలు", "kn": "ರೂಪಾಯಿ", "ml": "രൂപ",
         "mr": "रुपये", "bn": "টাকা", "gu": "રૂપિયા", "ur": "روپے", "en": "rupees"}


def say(voice, text, mp3):
    for attempt in range(6):
        r = subprocess.run(["edge-tts", "--voice", voice, "--text", text,
                            "--write-media", mp3], capture_output=True)
        if r.returncode == 0 and os.path.exists(mp3) and os.path.getsize(mp3) > 500:
            return True
        time.sleep(min(60, 5 * 2 ** attempt))
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--langs", default="hi,ta")
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=2000)
    ap.add_argument("--out", default="data")
    ap.add_argument("--voices", type=int, default=2, help="voices per language (max 2)")
    ap.add_argument("--with-suffix", action="store_true", help="generate '<n> <rupee word>' instead of bare n")
    ap.add_argument("--both", action="store_true", help="generate both bare n and '<n> <rupee word>'")
    args = ap.parse_args()
    os.makedirs(os.path.join(args.out, "clips"), exist_ok=True)
    rows = []
    for lang in args.langs.split(","):
        voices = VOICES.get(lang)
        if not voices:
            print(f"no edge-tts voice for {lang}", file=sys.stderr); continue
        suffix = RUPEE.get(lang, "")
        for n in range(args.start, args.end + 1):
            variants = []
            if args.both:
                variants = [("", str(n)), ("_s", f"{n} {suffix}".strip())]
            elif args.with_suffix:
                variants = [("_s", f"{n} {suffix}".strip())]
            else:
                variants = [("", str(n))]
            for vi, voice in enumerate(voices[:max(1, args.voices)]):
                for tag, phrase in variants:
                    base = f"{args.out}/clips/{lang}_{voice}_{n}{tag}"
                    wav, mp3 = base + ".wav", base + ".mp3"
                    if not (os.path.exists(wav) and os.path.getsize(wav) > 1000):
                        if not say(voice, phrase, mp3):
                            print(f"tts failed: {lang} {voice} {n}{tag}", file=sys.stderr); continue
                        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3,
                                        "-ar", "16000", "-ac", "1", wav], check=True)
                        os.remove(mp3)
                        time.sleep(0.8)
                    rows.append({"audio": os.path.relpath(wav, args.out),
                                 "text": str(n), "language": lang})
        print(f"{lang}: {len(rows)} rows so far", flush=True)
    with open(os.path.join(args.out, "all.jsonl"), "w") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
