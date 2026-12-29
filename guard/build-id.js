'use strict';
// Which commit is running. The official version number stays as it is.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const sha = v => /^[0-9a-f]{40}$/.test(v) ? v : null;
function headOf(root) {
  try {
    let git = path.join(root, '.git');
    if (fs.statSync(git).isFile()) git = path.resolve(root, /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(git, 'utf8'))[1].trim());
    const head = fs.readFileSync(path.join(git, 'HEAD'), 'utf8').trim();
    if (sha(head)) return head;
    const ref = /^ref:\s*(refs\/[\w./-]+)$/.exec(head)?.[1];
    if (!ref || ref.includes('..')) return null;
    let shared = git; try { shared = path.resolve(git, fs.readFileSync(path.join(git, 'commondir'), 'utf8').trim()); } catch {}
    for (const d of [git, shared]) try { const v = sha(fs.readFileSync(path.join(d, ref), 'utf8').trim()); if (v) return v; } catch {}
    for (const line of fs.readFileSync(path.join(shared, 'packed-refs'), 'utf8').split('\n')) { const [v, r] = line.split(' '); if (r === ref) return sha(v); }
  } catch {}
  return null;
}
// A fingerprint of the running code, also when there is no Git folder or a file was edited.
function digest(root) {
  const h = crypto.createHash('sha256');
  const walk = rel => {
    let list; try { list = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of list.sort((a, b) => a.name < b.name ? -1 : 1)) {
      if (e.name.startsWith('.') || ['node_modules', 'test', 'docs', 'notas', 'dist'].includes(e.name)) continue;
      const f = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(f);
      else if (e.isFile() && /\.(js|html)$/.test(e.name)) { h.update(f + '\0'); h.update(fs.readFileSync(path.join(root, f))); }
    }
  };
  walk(''); return h.digest('hex').slice(0, 12);
}
function buildId(root = path.join(__dirname, '..')) {
  const commit = headOf(root), code = digest(root);
  return { commit, code, label: (commit ? 'commit ' + commit.slice(0, 12) : 'commit unknown') + ' · code ' + code };
}
module.exports = { buildId, headOf };
