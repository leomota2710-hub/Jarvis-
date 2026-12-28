// How long JARVIS takes to answer by voice, and what his interruptions turned out to
// be. Numbers only: never what was said. Kept on this Mac, in the last LIMIT entries.
(function (global) {
  'use strict';
  const LIMIT = 300, KEY = 'voiceTimes', STEPS = ['hear', 'think', 'voice', 'total'], HEARD = ['request', 'stop', 'continue', 'echo', 'unsure', 'empty'];
  const ms = v => Number.isFinite(v) && v >= 0 && v < 600000 ? Math.round(v) : null;
  function clean(e) {
    if (!e || typeof e !== 'object') return null;
    const out = { at: 0, mode: e.mode === 'live' ? 'live' : 'classic' };
    if (Number.isFinite(e.at)) out.at = e.at;
    if (HEARD.includes(e.heard)) { out.heard = e.heard; out.after = ms(e.after); return out; }
    for (const s of STEPS) out[s] = ms(e[s]);
    if (out.total === null) return null;
    if (e.mac === true) out.mac = true;
    if (typeof e.net === 'string' && /^[a-z0-9-]{1,10}$/.test(e.net)) out.net = e.net;
    return out;
  }
  const middle = list => { const s = [...list].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2)) : null; };
  // The slow end: the 95th percentile, which in a small sample is the worst one.
  const tail = list => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)] : null; };
  function summary(entries) {
    const list = (Array.isArray(entries) ? entries : []).map(clean).filter(Boolean), out = {};
    for (const mode of ['classic', 'live']) {
      const mine = list.filter(e => e.mode === mode), timed = mine.filter(e => !e.heard), part = {};
      for (const s of STEPS) { const v = timed.map(e => e[s]).filter(x => x !== null); part[s] = { median: middle(v), tail: tail(v), n: v.length }; }
      const heard = Object.fromEntries(HEARD.map(h => [h, mine.filter(e => e.heard === h).length]));
      out[mode] = { n: timed.length, mac: timed.filter(e => e.mac).length, ...part, heard, nets: [...new Set(timed.map(e => e.net).filter(Boolean))] };
    }
    return out;
  }
  function report(entries, pt) {
    const s = summary(entries), sec = v => v === null ? '—' : (v / 1000).toFixed(1).replace('.', pt ? ',' : '.') + ' s', lines = [];
    for (const mode of ['classic', 'live']) {
      const m = s[mode], h = m.heard, cuts = HEARD.reduce((n, k) => n + h[k], 0);
      if (!m.n && !cuts) continue;
      lines.push(pt ? (mode === 'live' ? 'Voz ao vivo' : 'Voz clássica') : (mode === 'live' ? 'Live voice' : 'Classic voice'));
      if (m.n) {
        lines.push((pt ? `Do fim da sua frase até eu começar a falar: metade em até ${sec(m.total.median)}, quase todas em até ${sec(m.total.tail)} (${m.n} ${m.n === 1 ? 'resposta' : 'respostas'}).`
          : `From the end of your sentence to my first word: half within ${sec(m.total.median)}, nearly all within ${sec(m.total.tail)} (${m.n} ${m.n === 1 ? 'reply' : 'replies'}).`));
        if (mode === 'classic') lines.push(pt ? `Ouvir ${sec(m.hear.median)}, pensar ${sec(m.think.median)}, preparar a voz ${sec(m.voice.median)}.` : `Hearing ${sec(m.hear.median)}, thinking ${sec(m.think.median)}, preparing the voice ${sec(m.voice.median)}.`);
        else lines.push(pt ? 'Contado de quando a OpenAI percebe o fim da frase: a espera antes disso não aparece aqui.' : 'Counted from when OpenAI notices the end of your sentence: the wait before that is not in it.');
        if (m.mac) lines.push(pt ? `Em ${m.mac}, a voz foi a do Mac: o tempo é uma estimativa, contada até eu pedir a leitura.` : `In ${m.mac} the Mac voice was used: the time is an estimate, up to when I asked for the reading.`);
        if (m.nets.length) lines.push((pt ? 'Rede: ' : 'Network: ') + m.nets.join(', ') + '.');
      }
      if (cuts) lines.push(pt ? `Interrupções: ${cuts}. Pedidos ${h.request}, parar ${h.stop}, "aham" ${h.continue}, minha própria voz ${h.echo}, sem certeza ${h.unsure}, ruído ${h.empty}.`
        : `Interruptions: ${cuts}. Requests ${h.request}, stop ${h.stop}, "uh-huh" ${h.continue}, my own voice ${h.echo}, not sure ${h.unsure}, noise ${h.empty}.`);
    }
    return lines.length ? lines.join('\n') : (pt ? 'Ainda não medi nenhuma conversa por voz.' : 'I have not measured any voice conversation yet.');
  }
  const asked = text => /^(?:jarvis,?\s+)?(?:(?:mostra(?:r)?|me mostra|quais (?:são|sao)|show(?: me)?)\s+)?(?:(?:os|the)\s+)?(?:tempos (?:da|de) voz|voice times)[\s.!?]*$/i.test(String(text || '').trim());
  function add(store, entry) {
    const one = clean({ ...entry, at: Date.now() }); if (!one) return;
    const all = store.get(KEY, []); store.set(KEY, [...(Array.isArray(all) ? all : []), one].slice(-LIMIT));
  }
  const api = { KEY, LIMIT, clean, summary, report, asked, add };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisVoiceTimes = api;
})(typeof window !== 'undefined' ? window : globalThis);
