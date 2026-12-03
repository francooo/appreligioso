"""Narra as orações com o Kokoro (hexgrad/Kokoro-82M, código aberto) em português do Brasil.

Uso: python speak.py <arquivo.json> [--voice pf_dora] [--speed 0.95]

Lê a lista de orações (gerada por daily.ts ou library.ts), grava um MP3 por oração ao lado do
JSON e atualiza o próprio JSON com "mp3" e "duration_s" para o publish.ts enviar.
Precisa de: pip install kokoro soundfile numpy  +  espeak-ng e ffmpeg instalados no sistema.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

RATE = 24_000  # taxa de amostragem do Kokoro
PAUSE = np.zeros(int(RATE * 0.6), dtype=np.float32)  # pausa entre frases/parágrafos


def to_numpy(audio):
    return audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio, dtype=np.float32)


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # acentos no log também no Windows
    parser = argparse.ArgumentParser()
    parser.add_argument("file")
    parser.add_argument("--voice", default="pf_dora")  # pf_dora (feminina), pm_alex, pm_santa (masculinas)
    parser.add_argument("--speed", type=float, default=0.95)  # um pouco mais calmo, para oração
    args = parser.parse_args()

    src = Path(args.file).resolve()
    items = json.loads(src.read_text(encoding="utf-8"))
    out_dir = src.parent / src.stem
    out_dir.mkdir(parents=True, exist_ok=True)

    pipeline = KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M")  # "p" = português do Brasil

    for i, item in enumerate(items):
        if not item.get("body", "").strip():
            continue
        text = f"{item['title']}.\n{item['body']}"
        chunks = []
        for _, _, audio in pipeline(text, voice=args.voice, speed=args.speed, split_pattern=r"\n+"):
            if audio is not None:
                chunks += [to_numpy(audio), PAUSE]
        if not chunks:
            print(f"sem áudio: {item['title']}", file=sys.stderr)
            continue
        wave = np.concatenate(chunks)
        wav = out_dir / f"{i}.wav"
        mp3 = out_dir / f"{i}.mp3"
        sf.write(wav, wave, RATE)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "48k", str(mp3)],
            check=True,
        )
        wav.unlink()
        item["mp3"] = str(mp3)
        item["duration_s"] = round(len(wave) / RATE)
        print(f"{item['tradition']} · {item['title']}: {item['duration_s']} s")

    src.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
