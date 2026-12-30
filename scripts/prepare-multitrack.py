"""Crea una sesión para Audio Lab sin modificar la carpeta WAV."""
import argparse
import io
import json
import re
import struct
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path

import numpy as np
import soundfile as sf

RATE = 48000
BLOCK = 4 * RATE
PAD = RATE // 10


def encode(samples):
    buf = io.BytesIO()
    sf.write(buf, samples, RATE, format="OGG", subtype="OPUS", compression_level=0.74)
    return buf.getvalue()


def read_window(track, start, count):
    # Dejar margen al códec en ambos bordes. El reproductor descarta los márgenes.
    left = max(0, start - PAD)
    right = min(track.frames, start + count + PAD)
    track.seek(left)
    audio = track.read(right - left, dtype="float32", always_2d=True)
    if len(audio) != right - left:
        raise ValueError(f"Lectura incompleta de {track.name}")
    return np.pad(audio, ((left - start + PAD, start + count + PAD - right), (0, 0)))


def prepare(source, target):
    files = sorted(source.glob("*.wav"), key=lambda p: p.name.lower())
    if not files:
        raise ValueError("No se encontraron WAV")
    with ExitStack() as stack, ThreadPoolExecutor(max_workers=5) as pool:
        tracks = [stack.enter_context(sf.SoundFile(path)) for path in files]
        frames = tracks[0].frames
        names = []
        for path, track in zip(files, tracks):
            if (track.samplerate != RATE or track.frames != frames or
                    track.channels not in (1, 2) or frames <= 0):
                raise ValueError(f"Se esperan WAV mono o estéreo de 48 kHz y la misma duración. Revisá {path}")
            label = re.sub(r"-\d{6}_\d{4}$", "", path.stem).strip()
            names.extend([label] if track.channels == 1 else [label + " L", label + " R"])
        if len(names) > 128:
            raise ValueError("Máximo 128 canales")
        target.mkdir(parents=True, exist_ok=False)
        size = 0
        for i, start in enumerate(range(0, frames, BLOCK)):
            count = min(BLOCK, frames - start)
            audio = [channel for track in tracks for channel in read_window(track, start, count).T]
            parts = list(pool.map(encode, audio))
            # Una sola petición por bloque. Tabla de tamaños little-endian, luego un Ogg por canal.
            chunk = struct.pack(f"<{len(parts)}I", *map(len, parts)) + b"".join(parts)
            size += (target / f"{i}.bin").write_bytes(chunk)
            if i % 25 == 0:
                print(f"{i+1}/{(frames+BLOCK-1)//BLOCK} bloques", flush=True)
        manifest = dict(version=1, rate=RATE, frames=frames, block=BLOCK, pad=PAD, names=names)
        (target / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
        print(f"{len(names)} canales, {frames} muestras por canal, {size} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    prepare(args.source, args.target)
