// Loaded before each test file by `npm test`. Node counts a file as one passed test even when it holds nothing but a
// comment. Here a file that ends without a single assertion fails, so an emptied file cannot stay green.
import assert from 'node:assert';
import Module from 'node:module';
if (process.env.NODE_TEST_CONTEXT?.startsWith('child')) {
  let checked = 0;
  for (const kind of new Set([assert, assert.strict])) for (const [name, check] of Object.entries(kind)) {
    if (typeof check !== 'function' || name === 'strict' || name === 'AssertionError' || name === 'Assert') continue;
    kind[name] = function (...args) { checked++; return Reflect.apply(check, this, args); };
  }
  // assert(x) itself, called as a function, by whoever requires the module.
  const counted = new Map([assert, assert.strict].map(kind => [kind, new Proxy(kind, { apply(f, self, args) { checked++; return Reflect.apply(f, self, args); } })]));
  const load = Module._load;
  Module._load = function (...args) { const found = Reflect.apply(load, this, args); return counted.get(found) || found; };
  process.on('exit', () => { if (!checked) { console.error(`Not approved: ${process.argv[1]} checked nothing.`); process.exitCode = 1; } });
}
