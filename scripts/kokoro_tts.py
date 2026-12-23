#!/usr/bin/env python3
# Kokoro: a free, local, human-sounding voice (https://huggingface.co/hexgrad/Kokoro-82M).
# render.js pipes in {"voice": "af_heart", "speed": 1.0, "lines": [{"text": ..., "out": "0.wav"}]};
# one process speaks every line, so the model loads once.
# Two backends, same voices:
#   - `kokoro` (PyTorch): pip install kokoro soundfile. Downloads the model on first use.
#     Japanese: "misaki[ja]" then python -m unidic download; Chinese: "misaki[zh]".
#   - `kokoro-onnx` (no torch, ~0.3 GB): pip install kokoro-onnx soundfile, plus the two model files from
#     https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0. Looked for at
#     KOKORO_ONNX_MODEL / KOKORO_ONNX_VOICES, else in $KOKORO_DIR/{models,voices}/, else in
#     ~/.cache/hyperframes/tts/{models,voices}/ (shared with hyperframes tts).
import json, os, sys
import numpy as np, soundfile as sf

job = json.loads(sys.stdin.buffer.read().decode('utf-8'))   # bytes, not text: Windows would read stdin in its own code page
voice, speed = job['voice'], job.get('speed', 1.0)

try:
    import torch   # PyTorch 2.16 dropped two helpers that the library behind Kokoro's English still asks for, so put stand-ins there
    for name, stand_in in (('script', lambda f: f), ('annotate', lambda kind, value: value)):
        if not hasattr(torch.jit, name): setattr(torch.jit, name, stand_in)
    from kokoro import KPipeline
    pipe = KPipeline(lang_code=voice[0], repo_id='hexgrad/Kokoro-82M')   # the voice's first letter is its language
    def speak(text):
        parts = [r.audio for r in pipe(text, voice=voice, speed=speed) if r.audio is not None]
        return np.concatenate([p.numpy() if hasattr(p, 'numpy') else p for p in parts]) if parts else None
except ImportError:
    try:
        import kokoro_onnx
    except ImportError:
        sys.exit('neither `kokoro` nor `kokoro_onnx` is installed in this Python (set KHAN_PYTHON to one that has it)')
    cache = os.path.expanduser(os.environ.get('KOKORO_DIR') or '~/.cache/hyperframes/tts')
    model = os.environ.get('KOKORO_ONNX_MODEL') or os.path.join(cache, 'models', 'kokoro-v1.0.onnx')
    voices = os.environ.get('KOKORO_ONNX_VOICES') or os.path.join(cache, 'voices', 'voices-v1.0.bin')
    for f in (model, voices):
        if not os.path.exists(f): sys.exit(f'kokoro-onnx model file missing: {f} (see the header of this script)')
    LANG = {'a': 'en-us', 'b': 'en-gb', 'e': 'es', 'f': 'fr-fr', 'h': 'hi', 'i': 'it', 'j': 'ja', 'p': 'pt-br', 'z': 'cmn'}
    k = kokoro_onnx.Kokoro(model, voices)
    def speak(text):
        samples, _ = k.create(text, voice=voice, speed=speed, lang=LANG.get(voice[0], 'en-us'))
        return samples if len(samples) else None

for line in job['lines']:
    audio = speak(line['text'])
    if audio is None: sys.exit(f'kokoro produced no audio for: {line["text"]}')
    sf.write(line['out'], audio, 24000)
