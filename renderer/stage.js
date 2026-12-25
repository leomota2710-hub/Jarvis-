// One way to put something on screen, for voice, typed words and clicks alike.
// app.js registers what each name opens; voice-tools.js, the typed commands and
// the scenes all call go(). Opening a scene never stops speech or touches the
// microphone, and interrupting speech never closes a scene.
(function (global) {
  'use strict';
  function createStage() {
    const scenes = new Map(), listeners = new Set(), trail = [];
    let now = { name: 'home', args: {} }, order = 0;
    const tell = (type, data) => { for (const fn of listeners) { try { fn(type, data); } catch (err) { console.warn('Stage listener failed:', err); } } };
    // run(args, ctx) opens it and returns {ok, ...what JARVIS may say about it}.
    function define(name, run) { scenes.set(name, run); }
    async function go(name, args, ctx) {
      if (name === 'back') { const before = trail.pop(); return go(before ? before.name : 'home', before ? before.args : {}, Object.assign({ returning: true }, ctx)); }
      const run = scenes.get(name);
      if (!run) return { ok: false, error: 'Unknown panel: ' + String(name).slice(0, 40) };
      const mine = ++order, before = now, next = { name, args: args || {} };
      let result;
      try { result = await run(next.args, Object.assign({ by: 'click', latest: () => mine === order }, ctx)); }
      catch (err) { return { ok: false, error: String((err && err.message) || err).slice(0, 300) }; }
      result = result && typeof result === 'object' ? result : { ok: true, opened: name };
      // Something newer was asked for while this one was loading: that one stays.
      if (result.ok && mine === order) {
        if (!(ctx && ctx.returning) && before.name !== 'home' && name !== 'home') { trail.push(before); if (trail.length > 12) trail.shift(); }
        if (name === 'home') trail.length = 0;
        now = next; tell('open', { name, args: next.args });
      }
      return result;
    }
    return {
      define, go, has: name => name === 'back' || scenes.has(name), names: () => [...scenes.keys()],
      canGoBack: () => trail.length > 0,
      current: () => ({ name: now.name, args: now.args }),
      // Closed by hand (Esc, the close button), or another panel took the screen.
      note(name, args) { order++; now = { name, args: args || {} }; if (name === 'home') trail.length = 0; tell('open', { name, args: now.args }); },
      // What JARVIS is saying right now, partial or whole: the scene follows it.
      said(text, role) { const t = String(text == null ? '' : text).trim(); if (t) tell(role === 'user' ? 'heard' : 'said', t); },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
    };
  }

  // "Go back", "close that", "próxima notícia": only while a scene is open, and
  // only the plain command, so ordinary talk still reaches a brain.
  function detect(text) {
    const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:hey|ok|jarvis|please|por favor|agora|now) )+/, '').replace(/(?: (?:jarvis|please|por favor|sir|agora|now))+$/, '');
    if (/^(?:go back|back|back to (?:the )?(?:news|globe|earth|planet)|show (?:me )?the (?:globe|earth|planet)(?: again)?|volta|voltar|volte|volta (?:para|pra|pro) (?:as noticias|o globo|o planeta|a terra)|mostra (?:o globo|o planeta|a terra)(?: de novo)?)$/.test(t)) return 'back';
    if (/^(?:close|close (?:it|that|this|the news|the report)|fecha|feche|fechar|fecha (?:isso|as noticias|o relatorio)|pode fechar)$/.test(t)) return 'close';
    if (/^(?:next (?:story|one|news)|the next one|proxima|proxima noticia|a proxima)$/.test(t)) return 'next';
    if (/^(?:previous (?:story|one)|noticia anterior|a anterior)$/.test(t)) return 'previous';
    return null;
  }
  // "Explain the second one", "analisa a do Japão": which story of the list on
  // screen. Returns the position as digits or the words that name it, else null.
  const ORDER = { first: 1, primeira: 1, second: 2, segunda: 2, third: 3, terceira: 3, fourth: 4, quarta: 4, fifth: 5, quinta: 5, sixth: 6, sexta: 6, last: -1, ultima: -1 };
  const WORDS = { one: 1, um: 1, two: 2, dois: 2, duas: 2, three: 3, tres: 3, four: 4, quatro: 4, five: 5, cinco: 5, six: 6, seis: 6, seven: 7, sete: 7, eight: 8, oito: 8, nine: 9, nove: 9, ten: 10, dez: 10 };
  function pick(text) {
    const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:wait|stop|hold on|espera|para|pera|e|and|ok|hey|jarvis|please|por favor|can you|could you|pode|voce pode|me|now|agora|quero que voce|i want you to) )+/, '').replace(/(?: (?:jarvis|please|por favor|sir|pra mim|para mim|for me))+$/, '');
    if (t.length > 90) return null;
    const m = /^(?:explain|analy[sz]e|open|show me|look into|go into|dig into|tell me(?: more)? about|more (?:on|about)|more details on|explica|explique|explicar|analisa|analise|analisar|abre|abra|mostra|mostre|detalha|detalhe|aprofunda|fala(?: mais)? (?:sobre|d[aeo])|fale(?: mais)? (?:sobre|d[aeo])|conta(?: mais)? (?:sobre|d[aeo])|mais (?:sobre|detalhes d[aeo])|quero (?:saber|ver)(?: mais)?(?: sobre| d[aeo])?|quero a analise d[aeo]) (.+)$/.exec(t);
    if (!m) { // "the second one", "a segunda", "número 2": the choice alone
      const only = /^(?:(?:the|a|number|numero|a numero|the number|headline|noticia|story) )(\w+)(?: (?:one|story|headline|noticia|manchete))?$/.exec(t), w = only && only[1];
      return !w ? null : w in ORDER ? String(ORDER[w]) : /^(?:number|numero|a numero|the number|headline|noticia|story) /.test(t) ? (/^\d{1,2}$/.test(w) ? w : w in WORDS ? String(WORDS[w]) : null) : null;
    }
    const rest = m[1].replace(/^(?:(?:the|a|o|essa|esta|that|this|story|news|headline|noticia|materia|manchete|numero|number|sobre|about|of|on|da|do|de) )+/, '').replace(/ (?:one|story|news|noticia|materia|manchete)$/, '');
    if (/^\d{1,2}$/.test(rest)) return rest;
    if (rest in ORDER) return String(ORDER[rest]);
    if (rest in WORDS) return String(WORDS[rest]);
    if (/^(?:it|that|this|essa|esta|isso|one|story|noticia)$/.test(rest)) return 'this';
    return rest.length > 2 ? rest : null;
  }
  const api = Object.assign(createStage(), { createStage, detect, pick });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisStage = api;
})(typeof window !== 'undefined' ? window : globalThis);
