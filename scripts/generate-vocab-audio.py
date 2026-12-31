#!/usr/bin/env python3
"""Generate cached US English neural MP3 pronunciation files for all words in vocab.json.

Usage:
    uv run --with edge-tts python3 scripts/generate-vocab-audio.py
    uv run --with edge-tts python3 scripts/generate-vocab-audio.py --force
"""

from __future__ import annotations

import argparse
import asyncio
import json
import time
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
VOCAB_PATH = PUBLIC_DIR / "data" / "vocab.json"
DEFAULT_VOICE = "en-US-AriaNeural"


async def synthesize_word(
    sem: asyncio.Semaphore,
    word: str,
    output_path: Path,
    voice: str,
    force: bool,
) -> str:
    if not force and output_path.exists() and output_path.stat().st_size > 500:
        return "cached"

    output_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = output_path.with_suffix(".tmp.mp3")

    async with sem:
        last_err: Exception | None = None
        for attempt in range(1, 5):
            try:
                comm = edge_tts.Communicate(text=word, voice=voice)
                await comm.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 500:
                    tmp_path.replace(output_path)
                    return "generated"
                raise RuntimeError("Empty or undersized MP3 output")
            except Exception as exc:
                last_err = exc
                tmp_path.unlink(missing_ok=True)
                if attempt < 4:
                    await asyncio.sleep(0.8 * (2 ** (attempt - 1)))
        raise RuntimeError(f"{word}: {last_err}")


async def main() -> int:
    parser = argparse.ArgumentParser(description="Generate US English word MP3s via edge-tts")
    parser.add_argument("--force", action="store_true", help="Regenerate existing MP3s")
    parser.add_argument("--concurrency", type=int, default=26, help="Concurrent TTS streams")
    parser.add_argument("--voice", type=str, default=DEFAULT_VOICE, help="edge-tts US voice")
    args = parser.parse_args()

    payload = json.loads(VOCAB_PATH.read_text(encoding="utf-8"))
    words = payload["words"]
    total = len(words)
    sem = asyncio.Semaphore(max(1, args.concurrency))
    t0 = time.time()

    generated = 0
    cached = 0
    failed = 0
    done = 0

    async def worker(entry: dict) -> None:
        nonlocal generated, cached, failed, done
        w = entry["w"]
        out_path = PUBLIC_DIR / entry["a"]
        try:
            res = await synthesize_word(sem, w, out_path, args.voice, args.force)
            if res == "generated":
                generated += 1
            else:
                cached += 1
        except Exception as exc:
            failed += 1
            if failed <= 10:
                print(f"[WARN] {exc}")
        finally:
            done += 1
            if done % 400 == 0 or done == total:
                elapsed = max(0.1, time.time() - t0)
                rate = done / elapsed
                print(
                    f"[{done}/{total}] gen={generated} cached={cached} fail={failed} "
                    f"({rate:.1f} words/s, {elapsed:.0f}s)"
                )

    await asyncio.gather(*(worker(e) for e in words))
    elapsed = time.time() - t0
    print(
        f"\nCompleted in {elapsed:.1f}s: {generated} generated, {cached} cached, {failed} failed."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
