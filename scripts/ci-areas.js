'use strict';
// Which tests on the Intel Mac does a change need? By what changed, never by the version number alone.
//   node scripts/ci-areas.js <before> <after>     two commits; writes engine= and video= for GitHub
// A file that no rule knows counts as high risk and calls both.
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), { isDeepStrictEqual: same } = require('node:util'), { compare, versionOf } = require('./version');

const RULES = [
  { area: 'documentos', needs: [], files: /\.md$/ },
  { area: 'testes e workflows', needs: ['engine', 'video'], files: /^(test|scripts|\.github)\// },
  { area: 'vídeo', needs: ['video'], files: /^video\// },
  { area: 'voz e Realtime', needs: ['engine'], real: true, files: /^(wakeword\/|(system-voice|voice[\w-]*)\.js$|renderer\/(realtime|voice[\w-]*|bargein|readaloud|calling|wake[\w-]*|localvoice|loudness)\.js$)/ },
  { area: 'Cortex, memória, cofres e backups', needs: ['engine'], files: /^((cortex|executive|notes|sentinel)\/|(credentials|memory-[\w-]+|[\w-]+-store|vault[\w-]*|sync)\.js$)/ },
  // main.js also carries the channels and the process of the video editor.
  { area: 'permissões, IPC, processos e build', needs: ['engine', 'video'], real: true, files: /^(build\/|(main|preload|hands|single-instance)\.js$)/ }
];
const UNKNOWN = { area: 'desconhecido, risco alto', needs: ['engine', 'video'], real: true };

const LIST = 'renderer/changelog.js';
// The places that scripts/version.js writes, without what it writes there.
const parsed = strip => text => { const data = JSON.parse(text); strip(data); return data; };
const VERSION_ONLY = {
  'package.json': parsed(d => { delete d.version; }),
  'package-lock.json': parsed(d => { delete d.version; if (d.packages?.['']) delete d.packages[''].version; }),
  'renderer/index.html': t => t.replace(/(class="buildVersion">)v[\d.]+</, '$1<'),
  'renderer/panels.js': t => t.replace(/(detail: ')v\d+(\.\d+){2,3}: (?:[^'\\\n]|\\.)*'/, "$1'")
};

// The list may only win a newer entry at the top, or have the text of its first one rewritten. The rest stays as it was.
const ENTRY = /^    \{ date: '[\d-]+', title: '(?:[^'\\\n]|\\.)*' \},?\n/gm;
function firstEntryOnly(before, after) {
  const [a, b] = [before, after].map(t => t.match(ENTRY) || []), [x, y] = [a, b].map(l => versionOf(l[0] || ''));
  if (!x || !y || before.replace(ENTRY, '') !== after.replace(ENTRY, '')) return false;
  return x === y ? same(a.slice(1), b.slice(1)) : compare(y, x) > 0 && same(a, b.slice(1));
}

function onlyVersion(file, before, after) {
  if (file === LIST && before != null && after != null) return firstEntryOnly(before, after);
  const strip = Object.hasOwn(VERSION_ONLY, file) && VERSION_ONLY[file];
  if (!strip || before == null || after == null) return false;
  try { return same(strip(before), strip(after)); } catch { return false; }
}

// files: [{ file, before, after }], with the whole text of both sides when the file is one of VERSION_ONLY
function classify(files) {
  const found = files.map(({ file, before, after }) => ({ file, ...(onlyVersion(file, before, after) ? { area: 'só a versão', needs: [] } : RULES.find(r => r.files.test(file)) || UNKNOWN) }));
  const needs = n => found.some(f => f.needs.includes(n));
  return { engine: needs('engine'), video: needs('video'), real: found.some(f => f.real), found };
}

function changed(before, after) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 }), show = (c, f) => { try { return execFileSync('git', ['show', `${c}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };
  return git('diff', '--name-only', '--no-renames', '-z', before, after).split('\0').filter(Boolean).map(file => file === LIST || Object.hasOwn(VERSION_ONLY, file) ? { file, before: show(before, file), after: show(after, file) } : { file });
}

module.exports = { classify, onlyVersion, RULES };
if (require.main === module) {
  const r = classify(changed(process.argv[2], process.argv[3]));
  for (const f of r.found) console.log(`${f.file}: ${f.area}`);
  console.log(`\nMotor no Mac: ${r.engine ? 'sim' : 'não'}. Vídeo no Mac: ${r.video ? 'sim' : 'não'}.${r.real ? ' Esta mudança pede também um teste real no Mac do Leonardo, registrado na nota.' : ''}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `engine=${r.engine}\nvideo=${r.video}\n`);
}
