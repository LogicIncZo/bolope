# Number-dictation fine-tune of Shruti (1–2000, all languages) — feasibility notes

Goal: post-train Shruti as a leaner, numbers-only recogniser that outputs ASCII digits for any
amount 1–2000 in each language (drop the number-word parser at inference).

## What was verified on this box (2026-12-27)

- **Tooling exists.** `pip install "cactus-compute[train]"` (4.4.1) installs on this CPU-only box
  (JAX 0.12 CPU). `cactus whistle finetune` does LoRA fine-tuning (`--checkpoint`, `--tokens`,
  `--epochs`, `--batch-size`, `--lora-rank`); `cactus whistle build --layers N` exports a 4-bit
  W4A8 `.cact` with a shallower decoder.
- **Shruti fp32 weights are published**: `udgamlabs/Shruti/shruti.safetensors` (222 MB) carries
  `config` and `run.pieces` in safetensors metadata — Shruti added 714 Devanagari pieces
  (cfg.text 8906, embedding 8914×512 = 8906 + 8 language tags). Digits 0–9 are already single
  tokens, so `--tokens` is not needed for digit targets.
- **Stock Cactus finetune rejects Shruti checkpoints** (its WhistleTokenizer assumes the base
  8200-piece vocab and re-inserts rows). Small patch applied locally and saved as
  `cactus_shruti_vocab.patch` (reads `run.pieces`, inserts only *new* rows).
  A 1-epoch run with `--checkpoint shruti.safetensors --language hi` then trained and wrote an
  adapter.
- **CPU speed is the blocker**: 8 clips × batch 4 × 1 epoch = 2 steps took **66.6 s wall** incl.
  JAX compile on 4 CPU cores (loss went 5.11 → 3.14; WER on the 2 test clips was 500% — noise,
  the run only proves the pipeline). Extrapolated, 44k clips (22 languages × 2000) ≈ many
  hours–days per epoch on this box → a GPU run (CUDA/Metal) is required for the real thing.
- **Leaner export measured** (`cactus whistle build --lora adapter --layers N`, W4A8):

  | decoder layers | .cact size |
  | --- | --- |
  | 8 (Shruti default) | 29.54 MB |
  | 4 | 25.12 MB |
  | 2 | **17.77 MB** |

  => `--layers 2` gives a ~40% smaller model (17.8 MB vs Shruti's 29.5 MB); accuracy to be
  evaluated after real training. Note: build resolved the base to the cached Whistle `.cact`
  (16.9 MB) rather than the Shruti fp checkpoint in our run — pass the checkpoint explicitly
  when doing the real export and verify the merged vocab.
- **Synthetic data sources**: `edge-tts` has 10 relevant voices sets — hi, ta, te, kn, ml, mr, bn,
  gu, ur, en (9 Indic + en). It does **not** cover pa, or, as, sa, ne-*, brx, doi, kok, ks, mai,
  mni, sat, sd (the remaining Eighth-Schedule languages). It also rate-limits after ~3–10
  requests (needs slow pacing / backoff; `gen_numbers.py` does this). `num2words` covers only
  te/kn/bn/en of the tested set. For all 22 languages, use AI4Bharat IndicTTS / Bhashini TTS
  (or pay-per-use) for audio; the target label is simply the digit string, so no number-word
  orthography is needed for training data.

## Dataset design (when GPU is available)

- Phrases per clip: `<n>` and `<n> <rupee word>`; target text = `str(n)` (digits).
- Per language: 2 voices × 2000 numbers × 2 phrasings ≈ 8k clips (~5 h audio); add ~3× noise /
  speed / reverb augmentation on the fly.
- Split by **number** and by **voice** (e.g., train 1–1600 with voice A, val 1601–1800, test
  1801–2000 with voice B) so the test set is unseen numbers in an unseen voice.
- Eval: exact digit match per clip; report per-language accuracy + WER; compare base Shruti,
  fine-tuned layers 4, fine-tuned layers 2.
- Suggested pilot: hi + ta only, 1–2000, one GPU hour — confirms whether digits come out clean
  before scaling to all languages.

## Files

- `gen_numbers.py` — edge-tts generator with voice map, rupee words, resume + backoff; writes
  `clips/*.wav` and `all.jsonl` (`{"audio","text","language"}`).
- `cactus_shruti_vocab.patch` — patch for `cactus/model/whistle_finetune.py` to fine-tune
  Shruti checkpoints (apply with `patch -p0` against the installed package or reapply manually).
