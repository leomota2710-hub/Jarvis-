'use strict';
// For scripts that test something behind the permissions and the budget: both are in
// place before the app opens, inside the script's own throwaway folder.
const fs = require('node:fs'), path = require('node:path');
const { CATEGORIES, purposesFor } = require('../../guard/privacy');
function shareAll(dir) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'sharing-permissions.json'), JSON.stringify({ grants: Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, purposesFor(c)])) }));
}
function yesToMoney(dialog) {
  const other = dialog.showMessageBox;
  dialog.showMessageBox = async (...a) => /Raise the AI spending limit|Resume the paid agents/.test(a.at(-1)?.message || '') ? { response: 1 } : other.apply(dialog, a);
}
module.exports = { shareAll, yesToMoney };
// Before the app loads: lines that count as having come from the main process, as a reply would.
function knownLines(...lines) {
  const mod = require('../../guard/egress'), real = mod.createEgress;
  mod.createEgress = o => { const g = real(o); for (const [text, cats] of lines) g.delivered(text, cats || []); return g; };
}
module.exports.knownLines = knownLines;
