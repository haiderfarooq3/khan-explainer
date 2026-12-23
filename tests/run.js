#!/usr/bin/env node
// Render every example and every language scene, and fail on any WARN or FAIL:  node tests/run.js [outDir]
// A language with no built-in voice on this machine is reported as skipped, not failed. On GitHub's machines (CI) it then installs
// Phonon, the narrator, the way README says and renders an English scene with it, so a Mac and Linux get tested too.
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || path.join(root, 'out'));
fs.mkdirSync(out, { recursive: true });
const scenes = [...fs.readdirSync(path.join(root, 'examples')).filter(f => f.endsWith('.js')).map(f => path.join(root, 'examples', f)),
                ...fs.readdirSync(path.join(__dirname, 'languages')).filter(f => f.endsWith('.js')).map(f => path.join(__dirname, 'languages', f))];
let bad = 0;
function test(f, name, voice = '') {
  const mp4 = path.join(out, name + '.mp4');
  const r = spawnSync('node', [path.join(root, 'scripts/render.js'), f, mp4], { encoding: 'utf8' });
  const log = r.stdout + r.stderr, sheet = (log.match(/^sheet (.+)$/m) || [])[1];
  if (sheet) fs.copyFileSync(sheet, path.join(out, name + '-sheet.jpg'));
  const warns = log.split('\n').filter(l => l.startsWith('WARN'));
  if (voice && !log.includes('voice ' + voice)) warns.push('WARN the voice is not ' + voice);
  let verdict = r.status === 0 && !warns.length ? 'ok' : 'FAIL';
  if (r.status !== 0 && /no built-in voice|is not installed/.test(log)) verdict = 'skip';
  if (verdict === 'FAIL') bad++;
  console.log(`${verdict.padEnd(4)} ${name.padEnd(12)} ${(log.match(/^ok .* ([\d.]+s)$/m) || [])[1] || ''}`);
  if (verdict !== 'ok') console.log('     ' + (warns.join('\n     ') || log.trim().split('\n').slice(-8).join('\n     ')));
}
for (const f of scenes) test(f, path.basename(f, '.js'));
if (process.env.CI && !process.env.KHAN_TTS) {
  const r = spawnSync('node', [path.join(root, 'scripts/narrator.mjs'), '--setup'], { encoding: 'utf8' });
  if (r.status === 0) test(path.join(root, 'examples/ai-agents.js'), 'phonon', 'Phonon Preston');
  else { bad++; console.log('FAIL phonon --setup\n     ' + (r.stdout + r.stderr).trim().split('\n').slice(-12).join('\n     ')); }
}
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
