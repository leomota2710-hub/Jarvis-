// A second reporter for `npm test`. Node ends well when a test is skipped or left as "todo"; here that is a failure,
// because what did not run was not approved. A run with no test at all fails too.
export default async function* nothingSkipped(source) {
  let ran = 0; const missing = [];
  for await (const { type, data } of source) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    ran++;
    for (const why of ['skip', 'todo']) if (data[why] !== undefined && data[why] !== false) missing.push(`${data.name} (${why}${typeof data[why] === 'string' && data[why] ? ': ' + data[why] : ''})`);
  }
  if (ran && !missing.length) return;
  process.exitCode = 1;
  yield ran ? `\nNot approved: ${missing.length} test(s) did not run.\n${missing.map(m => '  - ' + m).join('\n')}\n` : '\nNot approved: no test ran.\n';
}
