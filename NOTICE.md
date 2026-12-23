# Notices

khan-explainer is MIT licensed (see LICENSE). It uses, but does not include, these pieces:

- Playwright (Apache-2.0), installed by `npm install`, draws the board in headless Chromium.
- ffmpeg (LGPL or GPL, depends on the build), installed separately, for sound and video.
- Phonon, optional, the narrator: the `phonon-31m-en` model and its voices by Gradium (Apache-2.0, https://huggingface.co/gradium/phonon-31m-en and https://huggingface.co/gradium/phonon-voices) and the `ptts` package that runs them (MIT or Apache-2.0, https://github.com/gradium-ai/xn-ptts). `scripts/narrator.mjs --setup` installs them. Only this English 31m model: Gradium's other sizes are CC BY-NC.
- Kokoro, optional: the Kokoro-82M weights and the `kokoro` package (Apache-2.0) or kokoro-onnx (MIT).
- faster-whisper (MIT), optional, writes the words of real-audio clips (`scripts/clip_audio.py`).
- The computer's own voices (macOS `say`, Windows speech voices, espeak-ng) under their own terms.
