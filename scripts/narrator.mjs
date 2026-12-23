// narrator.mjs: who reads the script. By default that is Phonon (Miles, Preston, Juniper and more: a small local model that
// speaks English). Kokoro reads instead when the script or a flag names a Kokoro voice (am_michael, af_heart ...), when a line
// is not in English, or when Phonon is not installed yet (one plain line then says how to get it). The files are the same
// either way: one <id>.wav per line, with "file" set in script.json. narrator.mjs and phonon_lines.py are the same in every kit.
//
// Flags of the voice command: --engine phonon|kokoro, --voice NAME, --speed N, --only id1,id2, --seed N (Phonon: another
// reading of the same line) and --setup (install Phonon, once). script.json may set "engine", "voice" and "speed" at the top;
// a whole run writes them there, so a line taken again with --only sounds like the lines around it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url)), WIN = process.platform === 'win32';
const VENV = path.join(os.homedir(), '.cache', 'phonon', 'venv'), VENV_PY = path.join(VENV, ...(WIN ? ['Scripts', 'python.exe'] : ['bin', 'python']));
const PACKAGES = ['ptts==0.10.0', 'soundfile'];   // 0.10.0 on purpose: Windows Smart App Control blocked 0.10.1
const isKokoro = (v) => typeof v === 'string' && /^[a-z]{2}_[a-z]+$/.test(v);
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const say = (s) => console.log(`voice: ${s}`);
const clean = () => { const e = { ...process.env, PYTHONUTF8: '1' }; delete e.PYTHONHOME; delete e.PYTHONPATH; return e; };   // for the Phonon Python only
const quote = (a) => (/^[\w:\\/.=,+-]+$/.test(a) ? a : `"${String(a).replace(/"/g, '\\"')}"`);
// on Windows a Python behind a .cmd or .bat launcher only starts through the shell
const python = (bin, args, o) => (WIN && /\.(cmd|bat)$/i.test(bin) ? spawnSync([bin, ...args].map(quote).join(' '), { ...o, shell: true }) : spawnSync(bin, args, o));

let found;
/** The Python that has Phonon (ptts), or null. PHONON_PY names one outright; else ~/.cache/phonon/venv, the Kokoro Python, then python on PATH. */
export function phononPython(kokoroPy) {
  if (found !== undefined) return found;
  const tries = process.env.PHONON_PY ? [process.env.PHONON_PY] : [exists(VENV_PY) && VENV_PY, kokoroPy, WIN ? 'python' : 'python3'];
  return (found = tries.find((p) => { try { return p && python(p, ['-c', 'import ptts, soundfile'], { stdio: 'ignore', env: clean(), timeout: 120000 }).status === 0; } catch { return false; } }) || null);
}
const howTo = (cli) => `node "${cli}" voice --setup`;

// a line is not English when script.json (or the line) says so with "lang", or when it has a word in another alphabet
const OTHER = /(?:(?!\p{Script=Latin}|\p{Script=Common}|\p{Script=Inherited})\p{L}){2,}/u;
export const notEnglish = (l, S = {}) => { const lang = l.lang ?? S.lang; return lang ? !/^en(?![a-z])/i.test(lang) : OTHER.test(String(l.say ?? l.text ?? '')); };

function remember(file, o) {
  const raw = fs.readFileSync(file, 'utf8'), { lines, ...top } = JSON.parse(raw.replace(/^\uFEFF/, ''));
  let out = JSON.stringify({ ...top, ...o, lines }, null, 1);
  if (!/[^\x00-\x7f]/.test(raw)) out = out.replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);   // plain ASCII stays plain ASCII
  fs.writeFileSync(file, `${out}\n`);
}

/** Who read the script in the last speak(): { engine, voice, speed }, for a kit that does something to the takes afterwards. */
export const spoke = {};

/** Speak voice/script.json, one wav per line. Returns the exit code. phonon and kokoro are the kit's defaults: { voice, speed }; keepOwn leaves lines with your own recording alone. */
export function speak({ piece, opt, cli, kokoroPy, kokoroEnv = process.env, phonon, kokoro, keepOwn = false }) {
  const file = path.join(piece, 'voice', 'script.json'), stop = (s, code = 2) => { console.error(s); return code; };
  if (!exists(file)) return stop(`${file} is missing: write the script there first`);
  let S; try { S = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return stop(`${file} is not valid JSON: ${e.message}`); }
  const E = opt('engine'), V = opt('voice'), only = opt('only'), names = ['phonon', 'kokoro'];
  if (E && !names.includes(E)) return stop('use --engine phonon or --engine kokoro');
  if (S.engine && !names.includes(S.engine)) return stop(`"engine" in ${file} has to be "phonon" or "kokoro"`);
  if (E === 'kokoro' && V && !isKokoro(V)) return stop(`${V} is a Phonon voice: leave --engine away, or name a Kokoro voice such as ${kokoro.voice}`);
  const lines = Array.isArray(S.lines) ? S.lines : [], ids = only ? only.split(',') : null, now = ids ? lines.filter((l) => ids.includes(l.id)) : lines;
  const kind = (v) => (v ? (isKokoro(v) ? 'kokoro' : 'phonon') : null);
  const flag = E || kind(V), script = S.engine || kind(S.voice) || (lines.some((l) => isKokoro(l.voice)) ? 'kokoro' : null);   // a Kokoro name anywhere keeps an old script on Kokoro
  const foreign = now.filter((l) => notEnglish(l, S)).map((l) => l.id), old = ids ? lines.some((l) => !ids.includes(l.id) && exists(path.join(piece, 'voice', `${l.id}.wav`))) : false;
  let engine = flag || script, why = '';
  if (foreign.length && flag === 'phonon') say(`Phonon speaks only English, so ${foreign.join(', ')} will sound wrong`);
  else if (foreign.length && engine !== 'kokoro') { engine = 'kokoro'; why = `${foreign.join(', ')} ${foreign.length > 1 ? 'are' : 'is'} not in English, and Phonon speaks only English`; }
  else if (!engine && old) { engine = 'kokoro'; why = 'the other lines of this piece are Kokoro takes; without --only, Phonon reads them all'; }
  if (engine !== 'kokoro') {
    if (phononPython(kokoroPy)) engine = 'phonon';
    else if (flag || (only && script)) return stop(`Phonon is not installed. Get it once, for free: ${howTo(cli)}   (or read with Kokoro: --engine kokoro)`, 1);
    else { engine = 'kokoro'; why = `Phonon, the new narrator, is not installed. Get it once, for free: ${howTo(cli)}`; }
  }
  const run = (eng) => {
    const own = S.engine || kind(S.voice), same = own ? own === eng : eng === 'phonon', D = eng === 'phonon' ? phonon : kokoro;   // the script's voice and speed count for its own engine
    const voice = V && (eng === 'phonon' || isKokoro(V)) ? V : same && S.voice ? S.voice : D.voice, speed = opt('speed') ?? (same && S.speed != null ? S.speed : D.speed);
    say(`${eng === 'phonon' ? 'Phonon' : 'Kokoro'} ${voice}, speed ${speed}${why ? ` (${why})` : ''}`);
    const args = ['-u', path.join(TOOLS, `${eng}_lines.py`), piece, '--voice', voice, '--speed', String(speed), ...(only ? ['--only', only] : []), ...(eng === 'phonon' && opt('seed') ? ['--seed', opt('seed')] : []), ...(eng === 'phonon' && keepOwn ? ['--keep-own'] : [])];
    const r = eng === 'phonon' ? python(phononPython(kokoroPy), args, { stdio: 'inherit', env: clean() }) : python(kokoroPy, args, { stdio: 'inherit', env: { ...kokoroEnv, PYTHONUTF8: '1' } });
    if (r.error) console.error(`${eng === 'phonon' ? 'Phonon' : 'Kokoro'} did not start: ${r.error.message}`);
    return { code: r.status ?? 1, stopped: !!r.signal, voice, speed: Number(speed) };
  };
  let r = run(engine);
  if (r.code && engine === 'phonon' && !flag && !only && !r.stopped) { why = 'Phonon stopped, see above'; engine = 'kokoro'; r = run('kokoro'); }   // the whole script again, never half and half
  if (r.code) { if (engine === 'kokoro' && !r.stopped) console.error('voice: Kokoro did not work here. The doctor command says what it needs'); return r.code; }
  Object.assign(spoke, { engine, voice: r.voice, speed: r.speed });
  if (!why && (engine === 'phonon' ? !only || !S.engine : flag && !only)) remember(file, { engine, voice: r.voice, speed: r.speed });
  return 0;
}

/** For a skill that keeps its own takes (khan-explainer): { voice, speed, seed, lines: [{ text, out }] }, one wav per line. Returns the exit code. */
export const speakJob = (kokoroPy, job, stdio = 'inherit') => python(phononPython(kokoroPy), [path.join(TOOLS, 'phonon_lines.py'), '--job'], { input: JSON.stringify(job), stdio: ['pipe', stdio, stdio], env: clean() }).status ?? 1;

/** Install Phonon into ~/.cache/phonon/venv (or into PHONON_PY), and make one test take. Returns the exit code. */
export function setup(kokoroPy) {
  const target = process.env.PHONON_PY || VENV_PY, fail = (s) => { console.error(s); return 1; };
  const works = (p, ...args) => python(p, args, { stdio: 'ignore', env: clean() }).status === 0;
  if (target === VENV_PY && !(exists(VENV_PY) && works(VENV_PY, '-m', 'pip', '--version'))) {   // not there yet, or an earlier try stopped halfway
    const base = [WIN ? 'python' : 'python3', 'python', WIN && 'py', kokoroPy].find((p) => p && works(p, '-c', 'import sys; sys.exit(sys.version_info < (3, 9))'));
    if (!base) return fail('Phonon needs Python 3.9 or newer. Get it from https://www.python.org/downloads, then run this again');
    console.log(`making a folder for it: ${VENV}`);
    if (python(base, ['-m', 'venv', '--clear', VENV], { stdio: 'inherit', env: clean() }).status !== 0) return fail(`could not make ${VENV} (see above). Fix that, then run this again`);
  }
  console.log('installing Phonon (free, about 30 MB)');
  if (python(target, ['-m', 'pip', 'install', '--disable-pip-version-check', ...PACKAGES], { stdio: 'inherit', env: clean() }).status !== 0) return fail('the install did not finish (see above)');
  console.log('one test take (the first one downloads the model, about 65 MB)');
  const out = path.join(os.tmpdir(), `phonon-test-${process.pid}.wav`), job = JSON.stringify({ voice: 'Miles', lines: [{ text: 'Hello, I am the new narrator.', out }] });
  const r = python(target, [path.join(TOOLS, 'phonon_lines.py'), '--job'], { input: job, stdio: ['pipe', 'inherit', 'inherit'], env: clean() }), good = r.status === 0 && exists(out);
  fs.rmSync(out, { force: true }); found = undefined;
  console.log(good ? 'done: from now on the voice step uses Phonon' : 'Phonon is installed, but the test take failed (see above)');
  return good ? 0 : 1;
}

/** The doctor's voice lines. One working narrator is enough. kokoro: [[ok, what, fix], ...]. Returns false when no narrator works. */
export function voiceDoctor({ cli, kokoroPy, kokoro }) {
  const ph = phononPython(kokoroPy), ko = kokoro.every(([ok]) => ok);
  const line = (ok, what, fix, spare) => console.log(`  ${ok ? 'ok     ' : spare ? 'optional' : 'MISSING'} ${what}${ok ? '' : `  ->  ${fix}`}`);
  line(!!ph, `phonon, the narrator${ph ? ` (${ph})` : ''}`, `${howTo(cli)}   (once, free${ko ? '; until then Kokoro reads' : ''})`, ko);
  for (const [ok, what, fix] of kokoro) line(ok, what, `${fix}${ph ? '   (only for the Kokoro voices and lines in another language)' : ''}`, !!ph);
  return !!ph || ko;
}

// a skill without a voice command of its own (khan-explainer) installs Phonon with: node narrator.mjs --setup
const isMain = (() => { try { return fs.realpathSync.native(process.argv[1]) === fs.realpathSync.native(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) { if (process.argv.includes('--setup')) process.exit(setup(process.env.KHAN_PYTHON)); console.log('node narrator.mjs --setup installs Phonon, the narrator, once (free)'); }
