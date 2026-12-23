"""Free local voice: Phonon 31m (ptts) takes, one wav per script line. Same arguments and same files as kokoro_lines.py.
usage: python tools/phonon_lines.py pieces/<name> [--voice Miles] [--speed 1.15] [--only id1,id2] [--seed 0] [--keep-own]
Writes <piece>/voice/<id>.wav (24 kHz mono, silence trimmed) and sets "file" on each line in script.json. With --keep-own
a line whose "file" has another name is your own recording and stays as it is.
       python tools/phonon_lines.py --job < job.json
job.json is { "voice": "Miles", "speed": 1.15, "seed": 0, "lines": [{ "text": "...", "out": "a.wav" }] }: one wav per line.
--voice  Miles, Preston, Juniper, Sterling, Micah or any other English Phonon voice (ptts --list-voices shows them all). A
         Kokoro name such as am_michael becomes Preston, or Juniper for a female one; PHONON_VOICE picks another voice.
--speed  on Kokoro's scale, so a skill can keep its number: 1.15 is Phonon's natural pace. It works from 0.98 to 1.50.
--seed   the same seed gives the same take; another number gives another reading (with --only, a retake of one line).
A line in script.json may set its own "voice", "speed" or "seed"; "say" is spoken instead of "text". English only.
Any Python can run it: it restarts itself in ~/.cache/phonon/venv (PHONON_PY names another Python). Use ptts==0.10.0:
Windows Smart App Control blocked 0.10.1. The model is pinned to the 31m English one (Apache 2.0, voices too); the other
sizes and every 40m model are CC BY-NC, so don't switch to them."""
import json, os, re, subprocess, sys
try:
    import ptts
except ImportError as e:
    py = os.environ.get('PHONON_PY') or os.path.expanduser('~/.cache/phonon/venv/' + ('Scripts/python.exe' if os.name == 'nt' else 'bin/python'))
    if os.environ.get('PHONON_CHILD') or not os.path.exists(py):
        sys.exit(f'Phonon did not load in {sys.executable}: {e}\nfix: {py} -m pip install ptts==0.10.0 soundfile')
    env = {k: v for k, v in os.environ.items() if k not in ('PYTHONHOME', 'PYTHONPATH')}
    sys.exit(subprocess.run([py, os.path.abspath(__file__), *sys.argv[1:]], env={**env, 'PHONON_CHILD': '1', 'PYTHONUTF8': '1'}).returncode)
import numpy as np, soundfile as sf
MODEL = 'hf://gradium/phonon-31m-en@92741c5b07d085ff840e26fea8ce43110b87852f'
VOICES = 'hf://gradium/phonon-voices@48cc4f312168a83651a71485b58640f09ad4bc36'
a = sys.argv[1:]; JOB = '--job' in a
if not a: sys.exit(__doc__)
opt = lambda k, d: a[a.index(k) + 1] if k in a else d
voice, speed, only, seed = opt('--voice', 'am_michael'), float(opt('--speed', '1.15')), opt('--only', ''), int(opt('--seed', '0'))
note = lambda s: print('note: ' + s, file=sys.stderr, flush=True)
# measured: speech gets this much faster or slower at each duration_delta (Preston, Miles and Juniper, two texts)
RATE = [.849, .873, .891, .927, .962, 1, 1.032, 1.094, 1.150, 1.204, 1.256, 1.302]
DELTA = [.5, .3, .2, .1, .05, 0, -.05, -.1, -.2, -.3, -.4, -.5]
def pick(v):
    if not re.fullmatch(r'[a-z]{2}_[a-z]+', v): return v
    p = os.environ.get('PHONON_VOICE') or ('Juniper' if v[1] == 'f' else 'Preston')
    if v not in told: told.add(v); note(f'{v} is a Kokoro voice, using Phonon {p}')
    return p
def pace(s):
    want = s / 1.15
    if not RATE[0] <= want <= RATE[-1]: note(f'speed {s} is outside what Phonon can do (0.98 to 1.50), using the nearest')
    d = float(np.interp(want, RATE, DELTA)); return {'duration_delta': round(d, 3)} if d else {}
def trim(x, sr):   # Kokoro's takes come trimmed; Phonon leaves 0.6 s at the end, with a hiss 57 dB under the voice on short lines
    w = sr // 100; e = np.array([np.sqrt((x[i:i + w] ** 2).mean()) for i in range(0, len(x) - w + 1, w)]); on = np.nonzero(e > e.max() * 10 ** -2.5)[0] if len(e) else []
    if not len(on): return x
    x = x[max(0, on[0] * w - sr * 3 // 100):(on[-1] + 1) * w + sr * 8 // 100].copy(); f = sr // 200; r = np.linspace(0, 1, f, dtype=x.dtype)
    x[:f] *= r; x[-f:] *= r[::-1]; return x
# Phonon says 1849 as "one thousand eight hundred forty-nine", so 1010 to 1899 are written out here the way people say a year: eighteen
# forty-nine, ten sixty-six, the eighteen forties. It says 1900 to 2099 right by itself. 1,849 with a comma stays a plain number.
# A few more it gets wrong: 10x (said "ten bikes"), .5 (said "five"), 60 fps (said "sixty feet per second"), e.g. and i.e. (noise).
FIX = [(r'(?<=\d)[x\u00d7](?!\w)', ' X'), (r'(?<![\w.])\.(?=\d)', '0.'), (r'(?<=\d) ?fps\b', ' frames per second'), (r'\be\.g\.,?', 'for example'), (r'\bi\.e\.,?', 'that is'),
       (r'\bWW ?(?:II|2)\b', 'World War Two'), (r'\bWW ?(?:I|1)\b', 'World War One')]
# It says Henry VIII and John Paul II right, but World War I as "World War eye" and Part II as "Part I": after these words the number is spelled out.
COUNTED = 'World War|Part|Chapter|Act|Scene|Book|Volume|Season|Phase|Stage|Episode|Type|Apollo|Super Bowl'
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split()
two = lambda n: ONES[n] if n < 20 else TENS[n // 10 - 2] + ('-' + ONES[n % 10] if n % 10 else '')
MONEY = '$\u00a3\u20ac\u00a5#+'; ALONE = r'(?![\w/]|[.,]\d|-\d| \d)'   # not a price, a decimal, a date like 1849-07-04 or a phone number
def span(m): return f'{m[1]} to {m[2]}' if int(m[2]) > int(m[1][-len(m[2]):]) else m[0]
def year(m):
    a, b = divmod(int(m[1]), 100); s = m[2] or ''
    if a == 10 and b < 10: return m[0]
    w = two(a) + (' hundred' if not b else ' oh ' + ONES[b] if b < 10 else ' ' + two(b))
    if s == 'p': s = ' p'   # 1080p
    elif s and b % 10 == 0: w, s = (w[:-1] + 'ie' if w[-1] == 'y' else w), 's'   # the 1840s
    return (w[0].upper() + w[1:] if re.search(r'(^|[.!?]\W*\s)\W*$', m.string[:m.start()]) else w) + s
def roman(m):
    if m[2] == 'I' and m[1] != 'World War' and re.match(' [A-Z]', m.string[m.end():]): return m[0]   # The Best Book I Read
    v = [{'I': 1, 'V': 5, 'X': 10, 'L': 50}[c] for c in m[2]]; return f'{m[1]} {two(sum(-a if a < b else a for a, b in zip(v, v[1:] + [0])))}'
def spoken(t):
    for a, b in FIX: t = re.sub(a, b, t, flags=re.I)
    t = re.sub(rf"\b({COUNTED}) (?=[IVXL])((?:XL|L?X{{0,3}})(?:IX|IV|V?I{{0,3}}))(?<=[IVXL])\b(?!['\u2019]\w)", roman, t)
    t = re.sub(rf'(?<![\w.,/{MONEY}-])([12]\d{{3}}) ?[-\u2013] ?(\d{{4}}|\d\d){ALONE}', span, t)
    return re.sub(rf"(?<![\w.,/{MONEY}])(?<!\d\d\d[ -])(1[0-8]\d\d)(['\u2019]?s\b|p\b)?{ALONE}", year, t)
told = set()
ptts.set_num_threads(1)   # more threads give a different reading each time, even with the same seed
try: tts = ptts.TTS(MODEL, lang='en', quant='q8', voice_catalog=VOICES)
except Exception as e: sys.exit(f'the Phonon model did not load (the first run downloads it, about 65 MB): {e}')
sr = tts.sample_rate
def take(text, v, s, n):
    tts.set_conditions(pace(s))
    try: x = tts.synth(spoken(text), voice=pick(v), seed=n)
    except LookupError: sys.exit(f'Phonon has no voice called "{v}". Good ones: Miles, Preston, Juniper, Sterling, Micah')
    return trim(np.asarray(x), sr)
if JOB:
    J = json.loads(sys.stdin.buffer.read().decode('utf-8-sig')); v, s, n = J.get('voice', voice), float(J.get('speed', speed)), int(J.get('seed', seed))
    for L in J['lines']: sf.write(L['out'], take(L['text'], L.get('voice', v), float(L.get('speed', s)), int(L.get('seed', n))), sr)
    sys.exit()
piece = a[0]; sp = os.path.join(piece, 'voice', 'script.json'); raw = open(sp, encoding='utf-8-sig').read(); S = json.loads(raw)
for L in S['lines']:
    if L['id'] == 'voice': sys.exit('a line id cannot be "voice" (voice/voice.wav is the assembled track); rename it')
    if only and L['id'] not in only.split(','): continue
    if '--keep-own' in a and L.get('file', L['id'] + '.wav') != L['id'] + '.wav': print(f"{L['id']}: your own recording, {L['file']}"); continue
    text = L.get('say', L['text'])
    s = take(text, L.get('voice', voice), float(L.get('speed', speed)), int(L.get('seed', seed)))
    sf.write(os.path.join(piece, 'voice', L['id'] + '.wav'), s, sr); L['file'] = L['id'] + '.wav'
    print(f"{L['id']}: {len(s)/sr:.2f}s  {len(text.split())/(len(s)/sr):.2f} w/s", flush=True)
with open(sp, 'w', encoding='utf-8', newline='\n') as f: json.dump(S, f, indent=1, ensure_ascii=raw.isascii()); f.write('\n')   # accents stay as you typed them
