'use strict';
// What he gets first from any agent: at most five lines and half a minute aloud, checked like the
// work it stands for, made for him, and without one more request. Invented data only.
const { test } = require('node:test'), assert = require('node:assert/strict');
const C = require('../renderer/commander'), Core = require('../renderer/agent-core'), Company = require('../renderer/company'), { createGate } = require('../cortex/gate'), { createIdentity } = require('../cortex/identity');
const words = s => s.split(/\s+/).filter(Boolean).length;
const LONG = '# Tênis\n\n| Modelo | Preço |\n|---|---|\n| A | 1 |\n\n' + Array.from({ length: 60 }, (_, i) => `- **Modelo ${i}**: custa R$ 1.299,90 e pesa 250 g, segundo a [loja](https://loja.example/${i}). Serve para treinos longos no asfalto.`).join('\n');
const BLOCK = '<brief>\n<screen>\n- **Modelo Alfa** é a escolha\n- Cabe na sua meta de maratona\n</screen>\n<voice>\nEu ficaria com o Modelo Alfa, porque ele combina com os seus treinos longos. O próximo passo é provar o número na loja.\n</voice>\n</brief>';
const reply = (t, stop = 'end_turn') => ({ stop_reason: stop, content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t) }] });
const OK = { approved: true, feedback: 'Good.', blocked: 'none', asks: 'none' };
const kindOf = b => { const f = b.output_config.format?.schema.required; return !f ? b.messages[0].content.includes('Write the final report') ? 'report' : 'agent' : f.includes('parts') ? 'plan' : f.includes('tasks') ? 'team' : f.includes('approved') ? 'review' : 'check'; };
async function go(to, script = {}, extra = {}) {
  const seen = [], n = {}, base = { agent: () => reply(LONG + '\n\n' + BLOCK), review: () => reply(OK), report: () => reply(LONG + '\n\n' + BLOCK), check: () => reply({ why: 'Sound.', blocked: 'none' }),
    plan: () => reply({ approach: '', objection: '', better_goal: '', parts: ['scout', 'analyst'].map(x => ({ to: x, brief: 'Do it', done_when: '', needs: [] })) }), team: b => reply({ approach: '', objection: '', better_goal: '', tasks: b.output_config.format.schema.properties.tasks.items.properties.agent.enum.slice(0, 2).map(agent => ({ agent, task: 'Do it', done_when: '', needs: [] })) }) };
  const m = await C.run({ agents: Core.DEFAULTS, wait: async () => {}, now: () => 'now', brief: true, save: async () => ({ ok: true }), search: async q => { seen.push({ kind: 'search', q }); return []; },
    mission: { id: 'm', goal: 'Pesquisar tênis de corrida', lang: 'pt', model: C.MODELS[0], budget: 2, status: 'running', to, force: false, teams: [], tasks: [], report: '', spent: 0, held: 0, inFlight: 0, commandCost: 0, error: '', created: '', finished: '', ...(to === 'argos' ? { reference: { kind: 'text', url: '', text: 'x', parts: [] } } : {}) },
    request: async b => { const k = kindOf(b); n[k] = (n[k] || 0) + 1; seen.push({ kind: k, text: b.messages.map(x => typeof x.content === 'string' ? x.content : JSON.stringify(x.content)).join('\n'), system: b.system }); return { data: (script[k] || base[k])(b, n[k]), costUsd: 0.01 }; }, ...extra });
  return { m, seen, kinds: seen.map(s => s.kind).join(' ') };
}
const isShort = b => { assert.ok(b.screen.length >= 1 && b.screen.length <= 5, 'lines ' + b.screen.length); assert.ok(b.screen.every(l => l.length <= 161 && !/[*#|]|https?:/.test(l)), b.screen.join('\n')); assert.ok(words(b.voice) <= 60 && b.voice, 'words ' + words(b.voice)); assert.ok(!/[*#|<>]|https?:/.test(b.voice), b.voice); };

test('every agent and every team: five lines, half a minute, the whole report apart, no extra request', async () => {
  const names = Core.DEFAULTS.filter(a => a.id !== 'chief' && !C.needsReference(a)).map(a => a.id); assert.ok(names.length >= 23);
  for (const to of [...names, ...C.directors(Core.DEFAULTS).map(t => 'team:' + t.id), '']) {
    const { m, kinds } = await go(to), b = C.shortVersion(m); isShort(b);
    assert.equal(b.screen[0], 'Modelo Alfa é a escolha', to); assert.match(b.voice, /^Eu ficaria com o Modelo Alfa/);
    assert.ok(m.report.includes('Modelo 59') && !/<brief>|<voice>/.test(m.report), to + ': the report is whole and clean'); assert.ok(m.tasks.every(t => !/<brief>/.test(t.result)));
    const before = await go(to, {}, { brief: false }); assert.equal(kinds, before.kinds, to + ': the same requests'); assert.ok(before.seen.every(s => !/end with this block|<saved>|<short_version>/.test(s.text || '')));
  }
});
test('without a block, or with a broken one, it is still short and uses only the words of the work', async () => {
  for (const tail of ['', '\n<brief>', '\n<brief><screen>x</screen></brief>', '\n<brief>nada</brief>']) {
    const { m } = await go('scout', { agent: () => reply(LONG + tail) }), b = C.shortVersion(m); isShort(b); assert.equal(m.brief, undefined); assert.match(b.screen[0], /^Modelo 0: custa R\$ 1\.299,90/); assert.ok(!m.report.includes('<brief>'));
  }
  const { m } = await go('scout', { agent: () => reply(LONG + BLOCK.replace(/O próximo passo/, 'palavra '.repeat(300) + '. O próximo passo')) }); isShort(C.shortVersion(m));
  assert.equal((await go('scout', { agent: () => reply(BLOCK) })).m.status, 'failed', 'a block without work is not a delivery');
  assert.equal(C.shortVersion({ report: 'uma frase sem fim '.repeat(400), checkedChars: 7200 }).voice, '');
});
test('a report from an older version is shown short too', () => { isShort(C.shortVersion({ report: LONG, tasks: [] })); });
test('the reviewer and the last check read the short version, and a refused one is never used', async () => {
  let r = await go('scout'); assert.match(r.seen.find(s => s.kind === 'review').text, /<short_version>\nModelo Alfa é a escolha/);
  r = await go(''); assert.match(r.seen.find(s => s.kind === 'check').text, /Eu ficaria com o Modelo Alfa/); assert.ok(r.m.brief);
  r = await go('', { check: () => reply({ why: 'Invented.', blocked: 'safety' }) }); assert.equal(r.m.brief, undefined); assert.ok(r.m.reportHeld); isShort(C.shortVersion(r.m));
  r = await go('scout', { review: () => reply('?') }); assert.equal(r.m.brief, undefined, 'nobody could check it'); assert.equal(C.shortVersion(r.m).voice, '', 'and no word of it is read');
  r = await go('scout', { review: () => reply({ ...OK, approved: false, blocked: 'safety' }) }); assert.equal(r.m.brief, undefined);
});
test('raw local context is not inserted into a mission, even if a caller supplies it', async () => {
  const marker='PRIVATE_SYNTHETIC_123';
  const r=await go('scout',{}, {known:[{text:marker}]});
  assert.ok(r.seen.every(s=>!JSON.stringify(s).includes(marker)));
  assert.match(r.seen.find(s=>s.kind==='agent').text,/choose for this owner/);
});
test('mission gets scoped decisions but never calls the raw local memory reader',async()=>{
  const mission={id:'m',to:'scout',status:'running',goal:'pesquisar tênis de corrida'};
  let recording=false,asked;
  const g=createGate({readPersonal:async()=>{throw Error('no note is read');},local:()=>{throw Error('no raw memory read');},recording:()=>recording,
    decisions:{relevant:async o=>{asked=o;return [{kind:'decision',text:'Fictitious approved decision'}];}},
    identify:createIdentity({core:()=>({missions:[mission],agents:Core.DEFAULTS})})});
  const r=await g.context({reader:'mission',mission:'m',query:'outra coisa'});
  assert.equal(asked.query,mission.goal);assert.equal(asked.sensitive,false);
  assert.deepEqual(r.notes.map(n=>n.text),['Fictitious approved decision']);
  recording=true;assert.deepEqual((await g.context({reader:'mission',mission:'m'})).notes,[]);
});
test('whole delivery stays within 60 words, and never cuts an important qualification',()=>{
  const long='Scout terminou. '+'palavra '.repeat(60)+'não compre.';
  assert.equal(C.spoken(long),'');assert.match(C.deliverySpeech(long,'pt'),/Abra o relatório/);
  const short='Scout terminou. Não compre sem testar.';
  assert.equal(C.deliverySpeech(short,'pt'),short);
  assert.ok(words(C.deliverySpeech(long,'pt'))<=60);
});
