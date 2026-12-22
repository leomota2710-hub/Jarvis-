// v0.22 safe hands: local intent parser, allowlists, tiers.
// The brain is never in this path; these tests pin exactly what
// Leo's own phrasing can and cannot make Jarvis do.
const assert = require('assert');
const I = require('../renderer/intents');
const P = (s) => I.parseIntent(s);

// --- open app (allowlist only, EN + PT) ---
assert.deepStrictEqual(P('open Spotify'), { type: 'open-app', app: 'Spotify', lang: 'en' });
assert.strictEqual(P('abre o Spotify').app, 'Spotify');
assert.strictEqual(P('Jarvis, open Notes please').app, 'Notes');
assert.strictEqual(P('abre as notas').app, 'Notes');
assert.strictEqual(P('open chrome').app, 'Google Chrome');
assert.strictEqual(P('open Terminal').type, 'denied');
assert.strictEqual(P('open Terminal').reason, 'shell');
assert.strictEqual(P('open Photoshop').reason, 'open-unknown');
assert.strictEqual(P('open System Settings').reason, 'open-unknown');

// --- open website (https only) ---
assert.strictEqual(P('open youtube.com').url, 'https://youtube.com/');
assert.strictEqual(P('abre o site youtube.com').url, 'https://youtube.com/');
assert.strictEqual(P('open https://example.com/x?y=1').type, 'open-url');
assert.strictEqual(P('open javascript:alert(1)').reason, 'scheme');
assert.strictEqual(P('open file:///etc/passwd').reason, 'scheme');
assert.strictEqual(P('open spotify:track:123').reason, 'scheme');
assert.strictEqual(P('open https://user:pass@example.com').reason, 'url');
assert.strictEqual(P('open 192.168.1.1').reason, 'url');
assert.strictEqual(I.validateUrl('http://example.com'), null);
assert.strictEqual(I.validateUrl('https://localhost/admin'), null);
assert.strictEqual(I.validateUrl('https://10.0.0.5/'), null);
assert.strictEqual(I.validateUrl('https://example.com/a b'), null);
assert.ok(I.validateUrl('https://connect.garmin.com/app'));

// --- open folder / vault note (panel names stay panels) ---
assert.deepStrictEqual(P('open downloads'),
  { type: 'open-path', scope: 'home', rel: 'Downloads', label: 'Downloads', lang: 'en' });
assert.strictEqual(P('abre a pasta documentos').rel, 'Documents');
assert.strictEqual(P('open the briefing note').rel, 'Memory/briefing.md');
assert.strictEqual(P('abre a nota de treino').rel, 'Memory/training.md');
assert.strictEqual(P('open Memory/training.md').rel, 'Memory/training.md');
assert.strictEqual(P('open briefing'), null, 'panel name, not a file');
assert.strictEqual(P('open training'), null, 'panel name, not a file');
assert.strictEqual(P('open projects'), null);
assert.strictEqual(P('open ../../etc/passwd').reason, 'path');
assert.strictEqual(P('open /etc/passwd').reason, 'path');
assert.strictEqual(P('open ~/Documents/secret.md').reason, 'path');

// --- search + music ---
assert.deepStrictEqual(P('search for Mont Blanc weather'),
  { type: 'search', query: 'Mont Blanc weather', lang: 'en' });
assert.strictEqual(P('pesquisa por treino z2').query, 'treino z2');
assert.strictEqual(P('play Ludovico Einaudi on spotify').query, 'Ludovico Einaudi');
assert.strictEqual(P('toca música de Ludovico').query, 'Ludovico');
assert.strictEqual(P('play music').query, '');
assert.strictEqual(P('play chess with me'), null, 'ordinary chat, not music');

// --- note (confirm tier) ---
assert.strictEqual(P('note: buy oats').text, 'buy oats');
assert.strictEqual(P('anota comprar aveia').text, 'comprar aveia');
assert.strictEqual(I.tierFor(P('note: x y')), 'confirm');
assert.ok(I.requiresConfirmation(P('anota isto')));

// --- timers (auto tier: on-screen overlay) ---
assert.deepStrictEqual(P('set a timer for 10 minutes'),
  { type: 'timer', seconds: 600, label: '', lang: 'en' });
assert.strictEqual(P('set a timer for pasta 10 minutes').label, 'pasta');
assert.strictEqual(P('põe um timer de 10 minutos para a massa').seconds, 600);
assert.strictEqual(P('põe um timer de 10 minutos para a massa').label, 'massa');
assert.strictEqual(P('temporizador de meia hora').seconds, 1800);
assert.strictEqual(P('timer 90 seconds').seconds, 90);
assert.strictEqual(P('remind me in 20 minutes to stretch').label, 'stretch');
assert.strictEqual(P('lembra-me em 5 minutos de beber água').seconds, 300);
assert.strictEqual(P('set a timer').reason, 'timer-duration');
assert.strictEqual(I.tierFor(P('set a timer for 5 minutes')), 'auto');
assert.strictEqual(P('list timers').type, 'list-timers');
assert.strictEqual(P('cancel my timers').type, 'cancel-timers');
assert.strictEqual(I.tierFor(P('cancel my timers')), 'confirm');

// --- duration parsing EN/PT ---
assert.strictEqual(I.parseDuration('10 minutes'), 600);
assert.strictEqual(I.parseDuration('1 hour 30 minutes'), 5400);
assert.strictEqual(I.parseDuration('1h30'), 5400);
assert.strictEqual(I.parseDuration('dez minutos'), 600);
assert.strictEqual(I.parseDuration('uma hora'), 3600);
assert.strictEqual(I.parseDuration('meia hora'), 1800);
assert.strictEqual(I.parseDuration('45 segundos'), 45);
assert.strictEqual(I.parseDuration('2 horas'), 7200);
assert.strictEqual(I.parseDuration('tomorrow'), null);
assert.strictEqual(I.parseDuration('3 seconds'), null, 'below 5s floor');
assert.strictEqual(I.parseDuration('20 hours'), null, 'above 12h cap');

// --- volume (confirm) / brightness (honestly refused) ---
assert.deepStrictEqual(P('set volume to 40'), { type: 'volume', level: 40, lang: 'en' });
assert.strictEqual(P('volume para 30').level, 30);
assert.strictEqual(P('mute').level, 0);
assert.strictEqual(P('volume up').delta, 10);
assert.strictEqual(P('set volume to 140').reason, 'volume-range');
assert.strictEqual(I.tierFor(P('set volume to 40')), 'confirm');
assert.strictEqual(P('set brightness to 50').reason, 'brightness');
assert.strictEqual(P('brilho para 50').reason, 'brightness');

// --- refused capabilities are explicit, never silent ---
assert.strictEqual(P('delete my documents').reason, 'delete');
assert.strictEqual(P('send an email to William').reason, 'send');
assert.strictEqual(P('take a screenshot').type, 'screen-look'); // v0.24 gated eyes
assert.strictEqual(P('run a shell command').reason, 'shell');
assert.ok(/Trash/.test(I.deniedLine(P('delete my documents'))));
assert.strictEqual(I.tierFor(P('take a screenshot')), 'confirm');

// --- ordinary chat is not hijacked ---
for (const s of ['what is the weather today', 'how do I open a bank account',
  'should I buy a new Mac', 'tell me about the Mont Blanc route',
  'I opened Spotify earlier and it was slow', ''])
  assert.strictEqual(P(s), null, JSON.stringify(s));

// --- confirm replies (only consulted while a card is pending) ---
assert.strictEqual(I.parseConfirmReply('confirm'), 'confirm');
assert.strictEqual(I.parseConfirmReply('sim'), 'confirm');
assert.strictEqual(I.parseConfirmReply('cancel'), 'cancel');
assert.strictEqual(I.parseConfirmReply('não'), 'cancel');
assert.strictEqual(I.parseConfirmReply('maybe later'), null);
assert.strictEqual(I.parseConfirmReply('yes but first tell me'), null);

// --- descriptions name the exact action for the card ---
assert.ok(/vault Inbox/.test(I.describeIntent(P('note: buy oats'))));
assert.ok(/40%/.test(I.describeIntent(P('set volume to 40'))));
assert.ok(!I.APP_NAMES.includes('Terminal'));

assert.strictEqual(P('open the app Spotify').app, 'Spotify');
assert.strictEqual(I.validateUrl('https://127.0.0.1.nip.io/'), null);
console.log('intents tests passed');

// --- v0.22.1 Leo live-test phrases (2026-12-22 01:44 GMT) ---
assert.strictEqual(P('set timer').pending, 'timer');
assert.strictEqual(P('set the timer for 10 minutes').seconds, 600);
assert.strictEqual(P('can you set a timer for 5 minutes please').seconds, 300);
assert.strictEqual(P('set timer 10').seconds, 600);
assert.strictEqual(P('set a timer for pasta').label, 'pasta');
assert.strictEqual(P('search on Google').pending, 'search');
assert.strictEqual(P('search on Google for flights').query, 'flights');
assert.strictEqual(P('search Google for flights').query, 'flights');
assert.strictEqual(P('search flights on Google').query, 'flights');
assert.strictEqual(P('Google flights').query, 'flights');
assert.deepStrictEqual(P('open Google'),
  { type: 'open-url', url: 'https://www.google.com/', lang: 'en' });
assert.strictEqual(P('pesquisa no Google por voos').query, 'voos');
assert.strictEqual(P('timer de 10 minutos').label, '');
assert.strictEqual(I.parsePendingReply('10 minutes',
  { kind: 'timer', label: 'pasta', lang: 'en' }).seconds, 600);
assert.strictEqual(I.parsePendingReply('10',
  { kind: 'timer', label: '', lang: 'en' }).seconds, 600);
assert.strictEqual(I.parsePendingReply('flights',
  { kind: 'search', lang: 'en' }).query, 'flights');
assert.strictEqual(I.parsePendingReply('cancel',
  { kind: 'timer', label: '', lang: 'en' }), null);
const mainSrc = require('fs').readFileSync(
  require('path').join(__dirname, '..', 'main.js'), 'utf8');
assert.ok(mainSrc.includes('https://www.google.com/search?q='),
  'default search is Google');
// v0.24: DuckDuckGo HTML is a research source fetcher only;
// the default web search Leo sees is still Google.
assert.ok(mainSrc.includes('https://html.duckduckgo.com/html/?q='), 'research fetcher present');
console.log('intents v0.22.1 phrases ok');

// --- compound search + open first result (Leo 2026-12-22) ---
assert.deepStrictEqual(P('search Mont Blanc weather and open first link'),
  { type: 'search-open-first', query: 'Mont Blanc weather', lang: 'en' });
assert.strictEqual(P('search for flights then open the first result').query, 'flights');
assert.strictEqual(P('open google search flights and click first link').query, 'flights');
assert.strictEqual(P('open Google and search for flights then open the first result').query, 'flights');
assert.strictEqual(P('google flights and open first result').type, 'search-open-first');
assert.strictEqual(P('search flights on Google and open first link').query, 'flights');
assert.strictEqual(P('Jarvis, search X and click on the first link please').query, 'X');
assert.strictEqual(P('search fish and chips and open first link').query, 'fish and chips');
assert.deepStrictEqual(P('pesquisa voos e abre o primeiro resultado'),
  { type: 'search-open-first', query: 'voos', lang: 'pt' });
assert.strictEqual(P('pesquisa por voos baratos e clica no primeiro link').query, 'voos baratos');
assert.strictEqual(P('procura treino z2 depois clica no primeiro resultado').query, 'treino z2');
assert.strictEqual(P('abre o google e pesquisa voos e abre o primeiro resultado').query, 'voos');
assert.strictEqual(I.tierFor(P('search x and open first link')), 'auto');
// no query yet: ask, and the pending reply keeps the compound
assert.strictEqual(P('search and open first link').pending, 'search-open-first');
assert.deepStrictEqual(
  I.parsePendingReply('flights', { kind: 'search-open-first', lang: 'en' }),
  { type: 'search-open-first', query: 'flights', lang: 'en' });
// not compound: no conjunction, or a different second action
assert.deepStrictEqual(P('search how to open first link'),
  { type: 'search', query: 'how to open first link', lang: 'en' });
assert.strictEqual(P('search fish and chips').type, 'search');

// --- bare open first result (parent resolves via last search) ---
assert.deepStrictEqual(P('open first link'), { type: 'open-first-result', lang: 'en' });
assert.deepStrictEqual(P('click the first result'), { type: 'open-first-result', lang: 'en' });
assert.deepStrictEqual(P('open the first one'), { type: 'open-first-result', lang: 'en' });
assert.deepStrictEqual(P('abre o primeiro resultado'), { type: 'open-first-result', lang: 'pt' });
assert.deepStrictEqual(P('clica no primeiro link'), { type: 'open-first-result', lang: 'pt' });
assert.strictEqual(I.tierFor(P('open first link')), 'auto');
assert.ok(/first result/.test(I.describeIntent(P('search x and open first link'))));
assert.ok(/última pesquisa/.test(I.describeIntent(P('abre o primeiro link'))));
assert.ok(/no earlier search/.test(I.deniedLine(
  { type: 'denied', reason: 'no-last-search', lang: 'en' })));

// --- luckyUrl: btnI top-result redirect, bounded like query ---
assert.strictEqual(I.luckyUrl('mont blanc'),
  "https://www.google.com/search?q=mont%20blanc&btnI=I%27m%20Feeling%20Lucky");
assert.strictEqual(I.luckyUrl(''), null);
assert.strictEqual(I.luckyUrl('x'.repeat(201)), null);
assert.strictEqual(I.luckyUrl(null), null);
console.log('intents compound search-open-first ok');

// --- v0.24 eyes/research/files/tasks/control ---
assert.strictEqual(P("what's on my screen").type, 'screen-look');
assert.strictEqual(P('o que está no meu ecrã').type, 'screen-look');
assert.strictEqual(P('research Mont Blanc routes').type, 'research');
assert.strictEqual(P('research: Mont Blanc routes').query, 'Mont Blanc routes');
assert.strictEqual(P('research shows coffee is good'), null);
assert.strictEqual(P('find my payslip file').query, 'payslip');
assert.strictEqual(P('open file 2').index, 2);
assert.strictEqual(P('remember to call William tomorrow').type, 'remember-task');
assert.strictEqual(P('remind me tomorrow to train').type, 'remember-task');
assert.strictEqual(P('remind me in 20 minutes to stretch').type, 'timer');
assert.strictEqual(P('pause music').action, 'play-pause');
assert.strictEqual(P('next song').action, 'next');
assert.strictEqual(P('lock screen').type, 'lock-screen');
assert.strictEqual(P('summarise my clipboard').type, 'clipboard-summarise');
assert.strictEqual(P('summarise https://example.com/a').type, 'read-page');
assert.strictEqual(P('read this page').reason, 'page-url');
for (const t of ['screen-look','clipboard-summarise','remember-task','media-control','lock-screen','read-page'])
  assert.strictEqual(I.tierFor({ type: t }), 'confirm', t + ' confirms');

// --- Senior Dev v0.24 regressions: SSRF validation ---
for (const u of [
  'https://localhost./admin', 'https://example.local./',
  'https://foo.internal./', 'https://sub.localhost/',
  'https://100.64.0.1/', 'https://198.18.0.1/',
  'https://192.0.2.1/', 'https://224.0.0.1/',
  'https://example.com:22/', 'https://example.com:8443/',
  'https://0177.0.0.1.nip.io/', 'https://2130706433.example.com/',
  'https://under_score.example.com/'
]) assert.strictEqual(I.validateUrl(u), null, 'refused: ' + u);
assert.ok(I.validateUrl('https://example.com:443/a'));
assert.ok(I.validateUrl('https://8.8.8.8/'));
// Screen question survives; remind text has no stray "to".
assert.strictEqual(
  P('look at my screen and tell me the error').question,
  'tell me the error');
assert.strictEqual(P('remind me tomorrow to train').text, 'train');
console.log('intents senior-dev regressions PASS');
