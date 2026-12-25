'use strict';
// Free pictures and music from Wikimedia Commons. Only works in the public
// domain or under CC0 are offered: nothing that needs a credit or a permission.
// Only the search words leave this Mac.
const API = 'https://commons.wikimedia.org/w/api.php', AGENT = { 'User-Agent': 'JarvisDesktop/0.45 (personal desktop app)' };
const strip = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const { fold } = require('./script');
// Commons is mostly described in English.
const ENGLISH = { estatua: 'statue', estatuas: 'statues', escultura: 'sculpture', pintura: 'painting', pinturas: 'painting', quadro: 'painting', classica: 'classical', classico: 'classical', classicas: 'classical', retrato: 'portrait', montanha: 'mountain', montanhas: 'mountains', neve: 'snow', cidade: 'city', noite: 'night', livro: 'book', livros: 'books', biblioteca: 'library', mar: 'sea', oceano: 'ocean', tempestade: 'storm', guerra: 'war', batalha: 'battle', imperador: 'emperor', rei: 'king', filosofo: 'philosopher', pensador: 'thinker', homem: 'man', mulher: 'woman', ceu: 'sky', estrelas: 'stars', fogo: 'fire', floresta: 'forest', caminho: 'path', estrada: 'road', moedas: 'coins', dinheiro: 'money', relogio: 'clock', leao: 'lion', aguia: 'eagle', cavalo: 'horse', navio: 'ship', ruinas: 'ruins', roma: 'Rome', romano: 'Roman', romana: 'Roman', grecia: 'Greece', grego: 'Greek', grega: 'Greek', alexandre: 'Alexander', cesar: 'Caesar', napoleao: 'Napoleon', agostinho: 'Augustine', maquiavel: 'Machiavelli', platao: 'Plato', aristoteles: 'Aristotle', seneca: 'Seneca', marco: 'Marcus', aurelio: 'Aurelius', santo: 'Saint', sol: 'sun', nascer: 'sunrise', amanhecer: 'sunrise', alpes: 'Alps', escada: 'stairs', igreja: 'church', catedral: 'cathedral', anjo: 'angel', maos: 'hands', carta: 'letter', manuscrito: 'manuscript' };
const SMALL = new Set('a o os as um uma de do da dos das em no na nos nas com e ou por para que the of in on and with imagem imagens foto video cena close plano classico'.split(' '));
const queryFor = text => fold(text).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !SMALL.has(w)).map(w => ENGLISH[w] || w).slice(0, 6).join(' ');
// His own kitchen, training or screen cannot come from a picture library.
const OWN = /\b(?:minha|meu|minhas|meus|jarvis|placar|leo)\b/;
const isOwn = text => OWN.test(fold(text));

function free(meta) {
  const of = k => strip(meta?.[k]?.value), short = of('LicenseShortName').toLowerCase(), code = of('License').toLowerCase();
  if (/personality/.test(of('Restrictions'))) return null; // a living person's image rights
  if (/^cc0|^cc-zero/.test(code) || /^cc0/.test(short)) return 'CC0';
  if (/^pd\b|^pd-/.test(code) || /^public domain/.test(short)) return 'Domínio público';
  return null;
}
function readPages(json, kind) {
  return Object.values(json?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => {
    const i = p.imageinfo?.[0], license = i && free(i.extmetadata);
    if (!license) return null;
    if (kind === 'image' ? !/^image\/(?:jpeg|png|webp)$/.test(i.mime) || Math.min(i.width, i.height) < 700 : !/^(?:audio\/|application\/ogg)/.test(i.mime)) return null;
    return { title: strip(String(p.title).replace(/^File:/, '').replace(/\.\w+$/, '').replace(/_/g, ' ')), name: p.title, license, author: strip(i.extmetadata.Artist?.value).slice(0, 120) || 'autor não informado', page: i.descriptionurl, url: i.url, thumb: i.thumburl || '', mime: i.mime, seconds: i.duration ? Math.round(i.duration) : null };
  }).filter(Boolean);
}
const ours = url => { try { const u = new URL(url); return u.protocol === 'https:' && /(?:^|\.)wikimedia\.org$/.test(u.hostname); } catch { return false; } };
function createLibrary({ fetch: get = fetch, waits = [1500, 4000] } = {}) {
  // A busy search answers 200 with an error inside: wait and ask again, never "nothing found".
  async function ask(params) {
    for (let turn = 0; ; turn++) {
      const r = await get(API + '?' + new URLSearchParams({ action: 'query', format: 'json', ...params }), { headers: AGENT, signal: AbortSignal.timeout(15000) });
      const json = r.ok ? await r.json() : null; if (json && !json.error) return json;
      const why = json ? String(json.error.code) : 'HTTP ' + r.status;
      if (turn >= waits.length || !/busy|HTTP (?:429|50\d)/.test(why)) throw new Error('Wikimedia ' + why);
      await new Promise(done => setTimeout(done, waits[turn]));
    }
  }
  const props = width => ({ prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(width) });
  async function bytes(url, max) {
    if (!ours(url)) throw new Error('address');
    const r = await get(url, { headers: AGENT, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error('Wikimedia HTTP ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error('size'); return b;
  }
  return {
    async search(query, kind = 'image') {
      const q = String(query || '').replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); if (q.length < 2) return [];
      const type = kind === 'image' ? ' filetype:bitmap' : ' filetype:audio', find = async rule => readPages(await ask({ generator: 'search', gsrnamespace: '6', gsrlimit: '50', gsrsearch: q + type + rule, ...props(500) }), kind);
      // First the files Commons itself marks as public domain or CC0, then any whose licence says so.
      const out = await find(' haswbstatement:P6216=Q19652|P275=Q6938433');
      if (out.length < 9) for (const x of await find('').catch(err => { if (out.length) return []; throw err; })) if (!out.some(o => o.name === x.name)) out.push(x);
      return out.slice(0, 9);
    },
    thumb: async item => { const b = await bytes(item.thumb, 3e6); return 'data:' + (b[0] === 0x89 ? 'image/png' : b[0] === 0x52 ? 'image/webp' : 'image/jpeg') + ';base64,' + b.toString('base64'); },
    // Large enough to fill the screen, not the 200-megapixel scan of a museum.
    async download(item, kind = 'image') {
      let url = item.url;
      if (kind === 'image') { const found = readPages(await ask({ titles: item.name, ...props(1920) }), kind)[0]; if (!found) throw new Error('license'); url = found.thumb || found.url; }
      return bytes(url, 60e6);
    }
  };
}
module.exports = { createLibrary, readPages, queryFor, isOwn, free };
