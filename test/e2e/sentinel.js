'use strict';
// The Sentinel inside the real app, with an invented calendar. The network, the
// keychain and the Mac notice are stand-ins: nothing leaves and nothing is shown.
//   electron test/e2e/sentinel.js <new empty folder>
const electron = require('electron'), Module = require('node:module');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { app, BrowserWindow } = electron;
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('sentinel.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: sentinel.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
const shown = [], asked = [], secret = 'https://calendar.google.com/calendar/ical/invented%40example.com/private-0123456789abcdef/basic.ics';
class Notice { constructor(o) { this.o = o; } on() {} show() { shown.push(this.o.body); } static isSupported() { return true; } }
const flip = b => Buffer.from(b).map(x => x ^ 90);
const safeStorage = { isEncryptionAvailable: () => true, encryptString: s => flip(Buffer.from(s)), decryptString: b => flip(b).toString() };
const stand = new Proxy(electron, { get: (t, k) => k === 'Notification' ? Notice : k === 'safeStorage' ? safeStorage : t[k] });
const load = Module._load; Module._load = function (name, ...rest) { return name === 'electron' ? stand : load.call(this, name, ...rest); };
const stamp = min => new Date(Date.now() + min * 60000).toISOString().replace(/[-:]|\.\d+/g, '');
let answer = null;
globalThis.fetch = async url => { asked.push(String(url)); if (String(url) === secret && answer) return new Response(answer); throw TypeError('no network in this test'); };
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 90000).unref?.();
const problems = [];
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', a => { if (a.level === 'error' && !/net::ERR|Failed to load resource/i.test(a.message)) problems.push(a.message); }));
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  await page(`speak=async()=>{};lastLang='pt';window.confirm=()=>true;0`);
  const text = () => page(`document.querySelector('#panelBody').innerText`);
  // Notices must not depend on the hour this test runs.
  assert.ok(await page(`sentinelCall('prefs',{quietFrom:0,quietTo:0}).then(r=>r.ok)`));

  answer = '<html>'; let r = await page(`jarvisAPI.googleCalendar('connect','https://evil.test/private-0123456789/basic.ics')`); assert.equal(r.error, 'invalid');
  r = await page(`jarvisAPI.googleCalendar('connect',${JSON.stringify(secret)})`); assert.equal(r.error, 'format');
  r = await page(`jarvisAPI.googleCalendar('status')`); assert.equal(r.connected, false); console.log('ok: a wrong address is refused and not kept');

  // Keep both invented events on one local day, and the first inside the 15-minute notice, even across midnight.
  const left = Math.floor((new Date(new Date().setHours(24, 0, 0, 0)) - Date.now()) / 60000);
  const first = left > 14 ? 12 : Math.max(1, left > 1 ? left - 1 : 1), second = first + 2;
  const eventDay = new Date(Date.now() + first * 60000), dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  answer = 'BEGIN:VCALENDAR\r\n' + [['a', 'Consulta inventada', first, 60], ['b', 'Ligacao inventada', second, 60]].map(([id, title, at, len]) => `BEGIN:VEVENT\r\nUID:${id}\r\nDTSTART:${stamp(at)}\r\nDTEND:${stamp(at + len)}\r\nSUMMARY:${title}\r\nEND:VEVENT\r\n`).join('') + 'END:VCALENDAR\r\n';
  await page(`$('#gcalAddress').value=${JSON.stringify(secret)};$('#gcalConnect').click();0`); await new Promise(r => setTimeout(r, 800));
  assert.match(await page(`$('#gcalStatus').textContent`), /Connected.*2 events/); assert.equal(await page(`$('#gcalAddress').value`), '');
  const disk = fs.readFileSync(path.join(base, 'data', 'credentials.v1.enc')); assert.ok(!disk.includes('private-0123')); assert.ok(!JSON.stringify(await page('jarvisAPI.loadCredentials()')).includes('private-0123')); console.log('ok: connected in Settings; the address is encrypted and never returns to the window');

  await page(`ask('o que precisa de mim?')`); let t = await text();
  assert.match(t, /Consulta inventada/); assert.match(t, /mesmo horário/); assert.match(t, /Gmail\s+desligado/); assert.match(t, /Lembretes\s+em dia/);
  const chat = await page(`[...document.querySelectorAll('.msg.jarvis')].at(-1).innerText`); assert.match(chat, /coisas precisam de você/); assert.ok(!/inventada/.test(chat)); console.log('ok: the list is on screen; the chat carries only a number');
  if (process.env.SHOT) await new Promise(r => setTimeout(r, 2500)), fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG());

  await page(`[...document.querySelectorAll('.sentinelSignal button')].find(b=>b.textContent==='Dispensar').click();0`); await new Promise(r => setTimeout(r, 400));
  assert.match(await text(), /Dispensados · 1/); await page(`[...document.querySelectorAll('.sentinelSignal button')].find(b=>b.textContent==='Trazer de volta').click();0`); await new Promise(r => setTimeout(r, 400)); assert.ok(!/Dispensados/.test(await text())); console.log('ok: dismiss and bring back');

  await page(`renderCalendarPanel('pt')`);
  if (dayKey(eventDay) !== dayKey(new Date())) { await page(`document.querySelector('.calendarDay[aria-label="${dayKey(eventDay)}"]').click();0`); await new Promise(r => setTimeout(r, 200)); }
  assert.match(await text(), /Consulta inventada[\s\S]*Google Calendar/); console.log('ok: Google events in the calendar screen');
  const day = await page(`buildDay('pt',false).then(b=>b.day.sections.find(s=>s.id==='agenda').lines.join())`);
  if (dayKey(eventDay) === dayKey(new Date())) assert.match(day, /Consulta inventada/); else assert.doesNotMatch(day, /Consulta inventada/);
  console.log('ok: and in the agenda of the briefing');

  // The clock runs by itself once a minute.
  while (!shown.length) await new Promise(r => setTimeout(r, 500));
  assert.ok(shown.some(s => /Consulta inventada/.test(s)), shown.join()); const before = shown.length; await page(`jarvisAPI.sentinel.do('refresh')`); assert.equal(shown.length, before); console.log('ok: one Mac notice, by the reminder clock');

  await page(`showcaseState.active=true;renderSentinelPanel('pt')`); assert.ok(!/inventada/.test(await text())); await page(`showcaseState.active=false;0`); console.log('ok: hidden while recording');
  r = await page(`jarvisAPI.googleCalendar('disconnect')`); assert.ok(r.ok); assert.equal((await page(`sentinelCall('events')`)).rows, null); console.log('ok: disconnected and forgotten');
  assert.ok(asked.filter(u => u.includes('google.com/calendar')).every(u => u === secret)); assert.deepEqual(problems, []);
  console.log('SENTINEL OK'); app.exit(0);
}).catch(e => { console.error('SENTINEL FAILED', e && e.stack || e, problems); app.exit(1); });
