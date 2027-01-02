'use strict';
// Loaded by test/e2e/run.js before each script: electron harness.js <script> <folder>.
// No native box may reach the screen. macOS holds the whole main process, timers
// included, until a person clicks, and the script stands still without a word.
const path = require('node:path');

function install({ app, dialog }, say = console.log) {
  const started = Date.now(), note = what => say(`harness: ${((Date.now() - started) / 1000).toFixed(1)} s ${what}`);
  // With the machine busy the first page takes more than 20 s and the app offers to wait.
  // Here the answer is always "wait", and the script's own dialog never hears the question.
  const slow = require('../../slow-start'), watch = slow.watch;
  slow.watch = (win, _ask, options) => watch(win, async () => { note('slow start: still loading after 20 s'); return { response: 0 }; }, options);
  // Any other box that the script does not answer itself is a failure, said out loud.
  const unanswered = (...a) => { note('unanswered dialog: ' + (a.at(-1)?.message || '')); app.exit(4); };
  dialog.showMessageBox = async (...a) => { unanswered(...a); return { response: a.at(-1)?.cancelId ?? 0 }; };
  dialog.showMessageBoxSync = (...a) => { unanswered(...a); return a.at(-1)?.cancelId ?? 0; };
  // Where a script stopped, when it stops.
  app.on('web-contents-created', (_e, wc) => { for (const name of ['dom-ready', 'did-finish-load', 'did-fail-load', 'render-process-gone', 'unresponsive']) wc.on(name, () => note(name)); });
  note('started');
}

module.exports = { install };
if (process.versions.electron) {
  install(require('electron'));
  require(process.argv[process.argv.findIndex(a => path.resolve(a) === __filename) + 1]);
}
