// The owner's name, read from the machine-local profile (or the macOS account)
// at runtime. The public source only ever contains the placeholder "User".
(function (global) {
  'use strict';
  let current = '';
  function setName(value) { current = typeof value === 'string' ? value.trim().slice(0, 40) : ''; }
  function name() { return current || 'User'; }
  function you() { return ', ' + name(); }
  // One line for every prompt: the templates say "User" throughout.
  function promptLine(formalPersona) {
    if (!current) return '';
    return 'The person you assist is called ' + current + '. Wherever instructions, labels or notes say "User" or "o User", they mean ' +
      current + '. Never call them "User".' + (formalPersona === false ? ' Address them as ' + current + '.' : '');
  }
  const api = { setName, name, you, promptLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisUser = api;
  try { setName(global.jarvisAPI?.localProfile?.()?.userName); } catch { /* placeholder stays */ }
})(typeof window !== 'undefined' ? window : globalThis);
