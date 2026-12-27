# khan-explainer

A Claude Code skill that makes Khan Academy style explainer videos: a pen draws while a voice explains. You describe the video, Claude writes a scene file, and one command renders the MP4.

Write-up: [Claude Code skills for content: how I make Khan Academy style videos for free](https://haiderfarooq.dev/blog/claude-code-skills-for-content)

Want one made for your product or channel instead? [Pick a style and say what it's for](https://haiderfarooq.dev/content?style=blackboard-explainer#start). Or ask for [a style of your own](https://haiderfarooq.dev/content?style=own#start), as finished videos or as a skill like this one.

![The same scene on the blackboard and on the whiteboard](docs/board.jpg)

It runs on your Mac or Windows PC with an HTML canvas, Playwright, ffmpeg and a free narrator that runs on your own computer (Phonon). Without the narrator it uses the computer's own voice (`say` on a Mac, the Windows speech voices on Windows). No API keys, no accounts, no editor.

## What it makes

| Mode | What you get |
|---|---|
| Blackboard lesson | A diagram drawn stroke by stroke while the voice explains it. |
| Draw-over-UI tutorial | Arrows, circles and numbered steps drawn over your product screenshots. |
| Real-audio clip | A YouTube video or podcast in, vertical shorts out. The speaker's own voice plays while the board is drawn to their words. It can also cut the speaker out and stand them in front of the board. |

Every mode renders as chalk on a blackboard or marker on a whiteboard, landscape or vertical. One flag switches between them, and a single beat can flip the board mid-video.

## Why the pen stays in sync

The voice drives the clock. A scene is a list of beats, and a beat is one spoken clause plus the drawing that happens while it is said. The renderer speaks each beat first, measures it, and fits that beat's drawing to its length. Nobody types a timestamp, so the pen cannot run ahead of the words.

```js
scene({
  beats: [
    { say: 'What is an AI agent?', draw: p => {
        write('What is an AI agent?', 60, 85, p, { size: 56, color: C.yellow });
    } },
    { say: "It's software that uses a language model to think,", draw: p => {
        stroke(oval(300, 330, 155, 82), seg(p, 0, .4), { color: C.blue });
        write('1. THINK', 300, 328, seg(p, .4, 1), { size: 40, color: C.blue, center: true });
    } },
  ],
})
```

## Install

You need macOS or Windows 10/11, Node 20 or newer, and ffmpeg (`brew install ffmpeg` on a Mac, `winget install Gyan.FFmpeg` on Windows).

```sh
git clone https://github.com/haiderfarooq3/khan-explainer ~/.claude/skills/khan-explainer
cd ~/.claude/skills/khan-explainer/scripts && npm install && npx playwright install chromium
node narrator.mjs --setup
```

On Windows, in PowerShell:

```powershell
git clone https://github.com/haiderfarooq3/khan-explainer $HOME\.claude\skills\khan-explainer
cd $HOME\.claude\skills\khan-explainer\scripts; npm install; npx playwright install chromium
node narrator.mjs --setup
```

The last line is optional. It installs the narrator, Phonon, once (free, about 100 MB to download; it needs Python 3.9 or newer). Without it the videos use the computer's own voice.

## Use

Ask Claude Code for the video you want:

> Make a 30-second Khan-style explainer on how DNS works.

> Draw over these screenshots and show a new user how to send their first invoice.

> Khanify this YouTube video: find the best moments and clip them, light and dark.

Or render one of the examples yourself:

```sh
cd ~/.claude/skills/khan-explainer
node scripts/render.js examples/ai-agents.js agents.mp4                    # blackboard
KHAN_THEME=light node scripts/render.js examples/ai-agents.js light.mp4    # whiteboard
node scripts/render.js examples/ui-tutorial.js tutorial.mp4                # drawn over screenshots
node scripts/render.js examples/arabic.js arabic.mp4                      # right-to-left writing
node scripts/render.js examples/languages.js languages.mp4                # one word in eight languages
```

Each render also prints the path of a contact sheet: the board at the end of every beat, in one image. That sheet is how Claude checks its own layout before it shows you anything.

[SKILL.md](SKILL.md) is the full reference: the scene API, layout rules, the capture recipe for tutorials and the clip pipeline.

## The voice

The narrator is [Phonon](https://huggingface.co/gradium/phonon-31m-en), a small open voice model that runs on your own CPU. It speaks every English scene once it is installed. The model and its voices are Apache 2.0, so you can use them in paid work too.

- `Preston` (the default): low, steady, clear. For lessons, facts, numbers
- `Miles`: lively, drops low and comes back up. For stories and how things work
- `Juniper`: a warm woman's voice. For gentle and personal topics
- `Sterling`: a showman. `Micah`: bright and quick, for light videos

Put `phonon: 'Miles'` on a scene to change it. A scene in another language, or one that names its own voice, keeps the voice it had. `KHAN_TTS=say` uses the computer's own voice.

## Optional extras

- **A human voice.** Export `ELEVENLABS_API_KEY` and add `eleven: '<voice id>'` to a scene. The script is read in one take and cut back into beats, and takes are cached, so re-rendering the same words is free.
- **Kokoro, more free local voices and languages.** `pip install kokoro soundfile`, then `kokoro: true` on a scene or `KHAN_TTS=kokoro` for any scene. English, Spanish, French, Hindi, Italian, Japanese, Portuguese and Chinese. No PyTorch? `pip install kokoro-onnx soundfile` works too, with its two model files (see the top of `scripts/kokoro_tts.py`).
- **Any language on the board.** Arabic, Urdu and Hebrew are written right to left, Hindi, Thai, Chinese, Japanese, Korean, Russian and more left to right, each in a face that writes it properly. `lang: 'ar'` on a scene picks the matching voice. `node tests/run.js` renders them all.
- **Real-audio clips** need [uv](https://docs.astral.sh/uv/). `scripts/clip_audio.py` transcribes locally with faster-whisper.
- **The talking-head cutout** uses macOS Vision. It builds itself with `swiftc` the first time, which needs the Xcode command line tools.

## Windows notes

Tested on Windows 11 with Node 26, ffmpeg from winget and Playwright's Chromium, in 16:9 and 9:16.

- The computer's own voice is the Windows speech voice: Microsoft David or Zira for English. Other languages need their speech pack (Settings > Time & language > Speech). `voice: 'Microsoft Zira Desktop'` on a scene picks one by name.
- For Kokoro: `pip install kokoro-onnx soundfile`, put `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [kokoro-onnx releases](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) in `%USERPROFILE%\.cache\hyperframes\tts\models` and `...\tts\voices`, then render with `$env:KHAN_TTS = "kokoro"`. If `python` is not the Python that has it, set `$env:KHAN_PYTHON` to the right one (a `.cmd` launcher works too).
- Environment variables are set the PowerShell way: `$env:KHAN_THEME = "light"; node scripts/render.js examples/ai-agents.js light.mp4`.
- The board writes in Ink Free, the handwriting font Windows ships with. A Mac uses Bradley Hand.
- The talking-head cutout needs macOS.

## Credits

Made by [Haider Farooq](https://github.com/haiderfarooq3). MIT licensed: use it, change it, ship videos with it.

Not affiliated with or endorsed by Khan Academy. "Khan Academy style" describes the look: handwriting on a board, drawn as it is explained.
