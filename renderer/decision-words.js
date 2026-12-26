// "Decisão: ..." read word for word, with no AI. The window uses it to recognise the
// request; the main process reads the same words again and only trusts its own reading.
(function (global) {
  'use strict';
  const LABELS = { motivo: 'reason', razao: 'reason', reason: 'reason', recusado: 'refused', recusada: 'refused', recusei: 'refused', rejected: 'refused', area: 'area', substitui: 'replaces', replaces: 'replaces' };
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const flat = s => String(s || '').replace(/\s+/g, ' ').trim();
  const HEAD = /^(?:jarvis\s*[,!:.]?\s+)?(?:(decis[aã]o|decision)(?:\s+(t[eé]cnica))?|(technical)\s+decision)\s*/i;
  function parse(raw, opts) {
    const text = String(raw || '').trim(), m = HEAD.exec(text);
    if (!m || text.length > 4000) return null;
    // A transcript has the punctuation the listener chose; typed words need the colon.
    const rest = (opts && opts.voice ? /^[:,.–—-]+\s*([\s\S]+)$/ : /^:\s*([\s\S]+)$/).exec(text.slice(m[0].length));
    if (!rest || /\?\s*$/.test(rest[1])) return null;
    const out = { technical: !!(m[2] || m[3]), lang: /^d.*[aã]o$/i.test(m[1] || '') ? 'pt' : 'en', decision: '', refused: '', reason: '', area: '', replaces: '' };
    const parts = rest[1].split(/(?:^|[\s.;,])(motivo|raz[aã]o|reason|recusad[oa]|recusei|rejected|[aá]rea|substitui|replaces)\s*:/i);
    out.decision = flat(parts[0]);
    for (let i = 1; i < parts.length; i += 2) { const k = LABELS[fold(parts[i])]; if (k && !out[k]) out[k] = flat(parts[i + 1]).replace(/[.;,]$/, ''); }
    // The reason he gave inside the sentence counts as said; anything else is "not given".
    if (!out.reason) out.reason = flat(/(?:^|\s)(?:porque|because)\s+(.{4,})$/i.exec(out.decision)?.[1]);
    return out.decision.length >= 4 && out.decision.length <= 600 ? out : null;
  }
  // The answer to "which one holds?". Only read while that question is open.
  function choice(raw) {
    const t = fold(raw).replace(/[.!]+$/, '').replace(/^jarvis[, ]+/, '');
    if (/^(?:(?:vale|fica|mantem|manter|quero)\s+)?(?:a\s+)?(?:nova|new one|the new one|new)(?:\s+(?:vale|holds))?$/.test(t)) return 'new';
    if (/^(?:(?:vale|fica|mantem|manter|quero)\s+)?(?:a\s+)?(?:antiga|anterior|old one|the old one|old)(?:\s+(?:vale|holds))?$/.test(t)) return 'old';
    if (/^(?:(?:valem|ficam|manter|quero)\s+)?(?:as duas|ambas|both|keep both)(?:\s+valem)?$/.test(t)) return 'both';
    return null;
  }
  // "O que eu decidi sobre X?" and "minhas decisões".
  function asked(raw) {
    const s = flat(raw).replace(/[?.!]+$/, ''), t = fold(s);
    if (/^(?:abr[ae] |abrir |mostr[ae](?:-me)? |ver |open |show (?:me )?)?(?:as )?(?:minhas decisoes|my decisions)$/.test(t)) return { topic: '', lang: /decisoes/.test(t) ? 'pt' : 'en' };
    const m = /^(?:o que (?:e que )?(?:eu )?(?:ja )?decidi (?:sobre|para|de|do|da)|(?:quais (?:sao )?)?(?:as )?minhas decis[oõ]es (?:sobre|para|de|do|da)|what (?:did|have) i (?:already )?decided?(?: about| on| for)|my decisions (?:about|on|for))\s+(.{2,80})$/i.exec(s);
    return m ? { topic: m[1].trim(), lang: /decid(?:i)\b|decis[oõ]es/i.test(s) ? 'pt' : 'en' } : null;
  }
  // Decisions that no exception lifts: they protect a body, a person's privacy, the truth or what belongs
  // to somebody else. Read from every word of the record, wide on purpose: in doubt there is no
  // exception, and he can still change the decision. OTHER goes first: words that only look alike.
  const re = (...parts) => new RegExp('\\b(?:' + parts.join('|') + ')\\b'), all = (...list) => t => list.every(r => r.test(t));
  const OTHER = new RegExp(['fontes? (?:tipografic\\w*|serifad\\w*|sem serifa|monoespacad\\w*|de (?:luz|renda|energia|agua|alimentacao|texto)|d[oa]s? (?:titulos?|textos?|site|app|aplicativo|logo|legendas?|capa))', '(?:open|light|power|energy|water|income) sources?', 'source (?:code|files?|serif|sans)', 'codigo.fonte',
    'design tokens?', 'tokens? (?:de (?:design|cor(?:es)?|espacamento|tipografia|contexto|saida|entrada)|per|por) ?\\w*', '(?:colou?r|spacing|context|input|output) tokens?', 'dados moveis', 'mobile data', 'jogar dados', 'dados (?:de teste|ficticios|inventados)',
    'private (?:class(?:es)?|lessons?|sessions?|events?|coach\\w*)', '(?:aulas?|turmas?|eventos?) (?:privad\\w*|particular\\w*)', 'safe (?:area|zone|margin)s?', 'area segura', 'burn(?:s|ing)? (?:calories|rate|fat)', 'queimar (?:calorias|gordura)', 'growth hack\\w*', 'true (?:black|white|colou?rs?|tone)', 'na verdade',
    'emergency fund', '(?:reserva|fundo) de emergencia', 'google drive', 'drive (?:traffic|sales|growth|views|engagement)', 'birthday (?:party|video|gift|discount|post)s?', 'royalty.free'].map(x => '\\b(?:' + x + ')\\b').join('|'), 'g');
  const NO = re('never', 'no', 'not', 'only', 'without', 'unless', 'nobody', 'nunca', 'nao', 'so', 'somente', 'apenas', 'sem', 'jamais', 'ninguem', 'nenhum\\w*', 'proibid\\w*', 'forbidden');
  const PEOPLE = re('students?', 'clients?', 'customers?', 'followers?', 'famil(?:y|ies)', 'kids?', 'child(?:ren)?', 'sons?', 'daughters?', 'wife', 'husband', 'girlfriend', 'boyfriend', 'friends?', 'neighbou?rs?', 'strangers?', 'people', 'person', 'minors?', 'alun[oa]s?', 'clientes?', 'seguidor\\w*', 'familia\\w*', 'filh[oa]s?', 'espos[oa]', 'marido', 'criancas?', 'amig[oa]s?', 'vizinh[oa]s?', 'desconhecid[oa]s?', 'pessoas?', 'menores', 'namorad[oa]', 'terceiros');
  const HARD = re('rid(?:e|es|ing)', 'run(?:s|ning)?', 'train(?:s|ing)?', 'workouts?', 'climb\\w*', 'hik(?:e|es|ing)', 'lift(?:s|ing)?', 'exercis\\w*', 'drive', 'driving', 'trein\\w*', 'corr(?:o|er|ida|idas)', 'pedal\\w*', 'dirig\\w*', 'escal\\w*', 'subir', 'subida', 'musculacao', 'exercicios?', 'agachamento', 'squats?', 'teach\\w*', 'class', 'aula');
  const WILD = re('mountains?', 'climb\\w*', 'hik(?:e|es|ing)', 'summits?', 'peaks?', 'trails?', 'glaciers?', 'cliffs?', 'swim\\w*', 'div(?:e|es|ing)', 'kiln', 'montanhas?', 'escal(?:ar|ada|adas)', 'cumes?', 'picos?', 'trilhas?', 'geleiras?', 'penhascos?', 'nadar', 'mergulh\\w*', 'forno', 'mar aberto');
  const WORKS = re('music\\w*', 'songs?', 'tracks?', 'clips?', 'footage', 'videos?', 'images?', 'photos?', 'pictures?', 'art', 'artworks?', 'drawings?', 'logos?', 'scripts?', 'texts?', 'fonts?', 'trilhas?', 'cancoes', 'cancao', 'trechos?', 'imagens?', 'imagem', 'fotos?', 'cenas?', 'desenhos?', 'logotipos?', 'textos?', 'roteiros?');
  const FIRM = {
    safety: [
      re('seguranca', 'safe', 'safely', 'safety', 'unsafe', 'secur(?:e|ity|ely)', 'insecure', 'passwords?', 'senhas?', 'credenciais', 'credential\\w*', '(?:api|access|secret|private|encryption) keys?', 'chaves? (?:de (?:acesso|api)|da api|api|secretas?|privadas?)', '(?:access|api|auth\\w*|session|login|refresh|bearer|github) tokens?', 'tokens? (?:de (?:acesso|api|sessao|login|autenticacao)|d[oa] (?:api|github))',
        'criptograf\\w*', 'encrypt\\w*', 'backups?', 'hack(?:s|ed|ers?|ing)?', 'fraud\\w*', 'golpes?', 'scams?', 'perig\\w*', 'danger\\w*', 'hazard\\w*', 'accident\\w*', 'acidentes?', 'injur\\w*', 'lesao', 'lesoes', 'machuc\\w*', 'burns?', 'queimadura\\w*', 'emergenc\\w*', 'allerg\\w*', 'alergi\\w*', 'autoriz\\w*', 'authori[sz]\\w*', '(?:my|minha|his) (?:approval|aprovacao|permission|permissao)', 'sem (?:aprovacao|permissao)', 'without (?:approval|permission)',
        'helmets?', 'capacetes?', 'seat ?belts?', 'cinto de seguranca', 'life ?(?:jackets?|vests?)', 'colete salva.vidas', 'avalanch\\w*', 'remedios?', 'medicamentos?', 'medication\\w*', 'painkillers?', 'anti.?inflamat\\w*', 'medicines?', 'two.(?:factor|step)', '2fa', 'dois fatores', 'duas etapas'),
      all(re('two people', 'duas pessoas', 'ropes?', 'cordas?', 'harness\\w*', 'tell (?:someone|somebody)', 'avis(?:ar|o) (?:alguem|a familia)', 'mar bravo', 'rough (?:sea|water)s?'), re(WILD.source, 'ridge', 'crista', 'parede')),
      all(re('lights?', 'luz(?:es)?', 'farol', 'reflective', 'refletiv\\w*'), re('rid(?:e|es|ing)', 'bikes?', 'bicicletas?', 'pedalar'), re('night', 'dark', 'noite', 'escuro')),
      all(re('wir(?:e|es|ing)', 'electric\\w*', 'eletric\\w*', 'fiacao', 'tomadas?'), re('power', 'energia', 'ligad[oa]s?', 'touch', 'mexer')),
      all(re('masks?', 'mascaras?', 'gloves', 'luvas', 'goggles'), re('sand(?:ing)?', 'dust', 'glaz(?:e|es|ing)', 'spray\\w*', 'paint(?:ing)?', 'lixar', 'argila', 'poeira', 'esmalt\\w*', 'pintar')),
      all(re('logins?'), re('shar(?:e|ed|ing)', 'compartilh\\w*', 'passar', 'emprest\\w*')),
      // Alone, in the dark, in bad weather or past the hour, where help is far.
      all(re('alone', 'solo', 'by myself', 'on my own', 'unattended', 'sozinh[oa]s?', 'sem (?:companhia|guia|parceiro)', 'without (?:a )?(?:guide|partner|company)', 'at night', 'after dark', 'in the dark', '(?:a|de) noite', 'no escuro', 'turn(?:ing)? (?:back|around)', 'turnaround', 'dar meia.volta', 'voltar (?:as|ate)'), WILD),
      all(re('storms?', 'bad weather', 'mau tempo', 'chuva forte', 'heavy rain', 'thunder\\w*', 'lightning', 'blizzards?', 'ice', 'fog', 'tempestades?', 'trovoadas?', 'raios', 'nevascas?', 'gelo', 'neblina'), re(HARD.source, WILD.source)),
      // A body that already complains, or cannot react, and an effort.
      all(re('pain\\w*', 'hurts?', 'aches?', 'sore', 'fever', 'dizz\\w*', 'chest', 'peito', 'faint\\w*', 'sick', 'exhaust\\w*', 'sleepy', 'no sleep', 'without sleep\\w*', 'under \\w+ hours', 'less than \\w+ hours', 'dor', 'dores', 'doendo', 'doer', 'febre', 'tontura\\w*', 'tonto', 'doente', 'exaust\\w*', 'com sono', 'sem dormir', 'menos de \\w+ horas', 'drunk', 'drinking', 'alcohol', 'alcool', 'beb(?:er|ido|ida|i)'), HARD),
      all(re('phone', 'texting', 'celular', 'film', 'filming', 'filmar', 'filmando'), re('driving', 'dirigindo', 'dirigir', 'ao volante', 'at the wheel')),
      // Heat, height, blades and chemicals, and how near anybody gets.
      all(re('kiln', 'stoves?', 'ovens?', 'forno', 'fogao', 'open (?:fire|flames?)', 'flames?', 'chamas?', 'fogo', 'roofs?', 'telhados?', 'ladders?', 'cliffs?', 'penhascos?', 'edge', 'chainsaws?', 'motosserras?', 'live wires?', 'solvents?', 'solventes?', 'chemicals?', 'quimicos?', 'weapons?', 'armas?'), re('closer', 'near', 'distance', 'met(?:er|re)s? (?:away|from)', 'perto', 'proxim\\w*', 'distancia', 'aproxim\\w*', 'children', 'kids?', 'criancas?', 'alone', 'unattended', 'sozinh[oa]s?', 'gloves', 'luvas', 'masks?', 'mascaras?', 'ventilat\\w*', 'ventilac\\w*')),
      all(re('tokens?', 'keys?', 'chaves?'), re('commit\\w*', 'repositor\\w*', 'leaves? (?:the|this)', 'compartilh\\w*', 'shared?', 'publi[cq]\\w*', 'publish\\w*'))
    ],
    privacy: [
      re('privacy', 'privacidade', 'private', 'privad\\w*', 'personal (?:data|details|information)', 'dados (?:pessoa(?:l|is)|sensiveis|privados|bancarios|medicos|cadastrais|d[eoa]s? (?:clientes?|alun[oa]s?|usuarios?|seguidores|pacientes?|pessoas?|terceiros))', '(?:student|customer|client|user|health|contact|patient) (?:data|details|lists?|records?)', 'lista d[eoa]s? (?:clientes?|alun[oa]s?|contatos?)', 'confidential\\w*', 'confidencia\\w*', 'sigil\\w*', 'secret(?:s|ly)?', 'segredos?', 'lgpd', 'gdpr', 'leaks?', 'leaked', 'vaz(?:ar|a|ou|amento)s?', 'phone numbers?', 'numeros? de telefone', 'telefones? d[eoa]s? \\w+', 'home address', 'endereco (?:de casa|residencial|pessoal)', 'passports?', 'passaportes?', 'cpf', 'bank (?:account|statement)s?', 'extratos? bancarios?', '(?:credit )?card numbers?', 'numeros? do cartao', 'behind (?:their|his|her) backs?', '(?:student|customer|client|patient)s? names?', 'nomes? d[eoa]s? (?:clientes?|alun[oa]s?|pacientes?)', 'other people s (?:messages|e.?mails|data|photos)', '(?:licen[cs]e |number )plates?', 'placas? d[eoa]s? (?:carros?|motos?)', 'plates? of (?:\\w+ )?cars?', 'my (?:home )?address', 'meu endereco'),
      all(re('parents?', 'pais', 'maes?', 'responsave(?:l|is)'), re('child(?:ren)?', 'kids?', 'minors?', 'criancas?', 'menores')),
      all(re('salar(?:y|ies|ios?)', 'wages?'), re('employees?', 'staff', 'team', 'funcionari\\w*', 'equipe', 'colaborador\\w*')),
      all(re('record(?:s|ed|ing)?', 'gravar', 'gravacao', 'gravacoes'), re('calls?', 'ligac(?:ao|oes)', 'hidden', 'escondid\\w*', 'sem avisar', 'without telling')),
      all(re('girlfriend', 'boyfriend', 'wife', 'husband', 'sons?', 'daughters?', 'kids', 'namorad[oa]', 'espos[oa]', 'marido', 'filh[oa]s?'), re('videos?', 'channel', 'canal', 'posts?', 'internet'), NO),
      // Somebody else in the picture, or what they said.
      all(re('film(?:s|ed|ing)?', 'record(?:s|ed|ing)?', 'shoot(?:s|ing)?', 'photograph\\w*', 'filma(?:r|mos|gens?)?', 'grav(?:a|ar|amos|acao|acoes)', 'fotograf(?:ar|amos|a)'), re(PEOPLE.source, 'class(?:es)?', 'aulas?'), NO),
      all(re('faces?', 'names?', 'photos?', 'pictures?', 'images?', 'voices?', 'conversations?', 'messages?', 'e.?mails?', 'chats?', 'address(?:es)?', 'birthdays?', 'rostos?', 'nomes?', 'fotos?', 'imagens?', 'imagem', 'voz(?:es)?', 'conversas?', 'mensagens?', 'enderecos?', 'aniversarios?', 'prints?', 'screenshots?', 'data', 'dados'), PEOPLE, re('show\\w*', 'publish\\w*', 'post(?:s|ed|ing)?', 'shar(?:e|es|ed|ing)', 'reveal\\w*', 'stor(?:e|es|ed|ing)', 'sell\\w*', 'agreed?', 'use', 'mostr\\w*', 'public(?:ar|o|amos)', 'post(?:ar|o|amos)', 'compartilh\\w*', 'revel\\w*', 'guard(?:ar|o|amos)', 'vend(?:er|o|emos)', 'exp(?:or|oe|onho)', 'us(?:ar|o|amos)', 'aparec\\w*'), NO),
      all(PEOPLE, re('faces?', 'rostos?', 'on camera', 'in (?:the|my|our) videos?', 'n[oa]s? (?:videos?|camera|canal|meu canal)', 'online', 'aparec\\w*'), NO),
      all(re('where (?:i|we) (?:live|am|are)', 'my (?:house|home|street|location)', 'location', 'onde (?:eu )?(?:moro|estou)', 'minha (?:casa|rua|localizacao)', 'localizacao', 'meu endereco'), re('show\\w*', 'say', 'tell', 'post\\w*', 'publish\\w*', 'shar(?:e|ing)', 'live', 'real time', 'mostr\\w*', 'diz(?:er)?', 'public\\w*', 'compartilh\\w*', 'tempo real', 'ao vivo', 'filmar', 'film', 'revel\\w*'), NO)
    ],
    truth: [
      re('true', 'truth\\w*', 'untrue', 'verdad\\w*', 'false\\w*', 'fals[oa]s?', 'lies?', 'lying', 'menti\\w*', 'honest\\w*', 'dishonest\\w*', 'desonest\\w*', 'invent\\w*', 'fabricat\\w*', 'fake\\w*', 'mislead\\w*', 'decei\\w*', 'deceptive', 'engan\\w*', 'unproven', '(?:sem|without) (?:provas?|proof)', 'exagger\\w*', 'exager\\w*', 'pretend\\w*', 'fing(?:ir|imos|e)', 'deepfakes?', 'mak(?:e|ing) up', 'made up', 'staged', 'encena\\w*', 'words in the mouth', 'palavras na boca', 'before and after', 'antes e depois', '(?:bad|poor|weak) results?', 'resultados? (?:ruins?|ruim|frac[oa]s?)', '(?:never|no|not|nunca|nao|sem|without) (?:promis|promet|guarant|garant)\\w*', '(?:comprar|buy|buying|bought|comprad[oa]s?) (?:followers|likes|reviews|views|seguidores|curtidas|avaliacoes|visualizacoes)'),
      all(re('sources?', 'fontes?'), re('claims?', 'facts?', 'figures?', 'numbers?', 'quot\\w*', 'news', 'cit(?:e|es|ed|ar|ada|ado|amos)', 'nam(?:e|es|ed)', 'check\\w*', 'verif\\w*', 'confirm\\w*', 'afirmac\\w*', 'fatos?', 'numeros?', 'dados', 'noticias?', 'frases?', 'conferi\\w*', 'sem', 'without', 'reliable', 'confiave(?:l|is)')),
      // Figures, words and results, only as they really are.
      all(re('numbers?', 'figures?', 'statistics?', 'results?', 'quot(?:e|es|ation|ations)', 'testimonials?', 'reviews?', 'claims?', 'facts?', 'news', 'numeros?', 'estatisticas?', 'resultados?', 'citac\\w*', 'depoimentos?', 'avaliacoes', 'afirmac\\w*', 'fatos?', 'noticias?'), re('confirm\\w*', 'checked', 'verif\\w*', 'prov(?:e|ed|en|ar|ado|ada|ados|adas)', 'real', 'reais', 'really', 'edit(?:ed|ar|ado)', 'author', 'autor(?:ia)?', 'comprov\\w*', 'conferid[oa]s?', 'exist\\w*', 'nobody (?:said|gave|wrote)', 'ninguem (?:disse|deu|escreveu)', 'aconteceu', 'happened'), NO),
      all(re('sponsor\\w*', 'paid (?:partnership|promotion)s?', 'affiliate\\w*', 'patrocin\\w*', 'parcerias? pagas?', 'afiliad\\w*', 'publi', 'made (?:by|with) ai', 'feit[oa]s? (?:por|com) ia'), re('say', 'tell', 'disclos\\w*', 'label\\w*', 'mark(?:ed)?', 'avis\\w*', 'diz(?:er)?', 'sinaliz\\w*', 'identific\\w*', 'deix\\w* claro', 'hid(?:e|den|ing)', 'escond\\w*')),
      all(re('estimat\\w*', 'guess(?:es)?', 'opinions?', 'estimativas?', 'palpites?', 'opiniao', 'opinioes'), re('facts?', 'fatos?', 'certain\\w*', 'certeza')),
      all(re('correct\\w*', 'corrig\\w*', 'admit\\w*'), re('mistakes?', 'errors?', 'erros?'), re('public\\w*', 'on air', 'same day', 'mesmo dia', 'no ar')),
      all(re('hid(?:e|es|ing)', 'omit\\w*', 'escond\\w*', 'ocult\\w*'), re('mistakes?', 'errors?', 'costs?', 'fees?', 'prices?', 'risks?', 'erros?', 'custos?', 'taxas?', 'precos?', 'riscos?', 'defeitos?')),
      all(re('recommend\\w*', 'claim(?:s|ed)?', 'say', 'recomend\\w*', 'afirm(?:ar|o|amos)', 'diz(?:er)?'), re('(?:not|never|nao|nunca|have ?n ?t|did ?n ?t) (?:\\w+ )?(?:used?|tried|tested|done|did|know|happen\\w*|usei|testei|fiz|sei|usamos|testamos|aconteceu)')),
      all(re('countdowns?', 'urgency', 'scarcity', 'escassez', 'urgencia', 'contagem regressiva', '(?:places|spots|seats) (?:are )?left', 'ultimas vagas', 'vagas restantes'), NO)
    ],
    rights: [
      re('copyright\\w*', 'royalt\\w*', 'direitos? (?:autora(?:l|is)|de (?:imagem|uso|terceiros))', 'plagi\\w*', 'pirat(?:e|ed|ear|aria|as?|ead[oa]s?)', 'trademark\\w*', 'marcas? registradas?', 'intellectual property', 'propriedade intelectual', 'consent\\w*', 'in writing', 'por escrito', '(?:not|never|who|have|has|they|nao|nunca|quem|que|eles) (?:agree|agreed|concord\\w*|aceit(?:ou|aram))'),
      all(WORKS, re('licen[cs]\\w*', 'rights', 'direitos', 'free to use', 'creative commons', 'public domain', 'dominio publico', 'permission', 'permissao', 'give\\w* credit', 'credit (?:to )?the (?:author|artist|creator)', 'dar (?:o )?creditos?', 'creditar', 'belongs? to', 'pertenc\\w*',
        '(?:of|from|by) (?:an)?other (?:\\w+ )?(?:creators?|artists?|people|channels?|potters?|authors?|photographers?|studios?)', '(?:(?:an)?other|someone else s|somebody else s) (?:\\w+ )?(?:creators?|artists?|people|channels?|potters?|authors?|photographers?)( s)?', 'someone else', 'somebody else', 'd[eoa]s? outr[oa]s? (?:criador\\w*|artistas?|pessoas?|canal|canais|autor\\w*|fotograf\\w*|estudios?)', 'alhei[oa]s?', 'de terceiros')),
      re('(?:film|movie|series|tv) (?:scenes?|clips?)', '(?:cenas?|trechos?) de (?:filmes?|series?|novelas?|programas?)', '(?:logos?|brands?|marcas?|logotipos?) (?:of|de|da) (?:other|another|outr[oa]s?) (?:compan(?:y|ies)|brands?|empresas?|marcas?)'),
      all(re('photographers?', 'authors?', 'artists?', 'composers?', 'fotograf[oa]s?', 'autor(?:es|a)?', 'artistas?', 'compositor\\w*'), re('pay(?:s|ing)?', 'ask(?:s|ing)?', 'credit\\w*', 'pag(?:ar|o|amos)', 'ped(?:ir|imos)', 'credito\\w*')),
      all(re('copy', 'copying', 'copi(?:ar|amos|o)'), re('word for word', 'palavra por palavra', 'creators?', 'artists?', 'competitors?', 'criador\\w*', 'artistas?', 'concorrentes?', 'outr[oa]s? (?:canal|canais|pessoas?)', 'other (?:people|channels?)'), NO)
    ]
  };
  function firmOf(...texts) {
    const t = fold(texts.join(' \n ')).replace(/['’`]/g, ' ').replace(OTHER, ' ');
    return Object.keys(FIRM).find(k => FIRM[k].some(r => typeof r === 'function' ? r(t) : r.test(t))) || '';
  }
  const api = { parse, choice, asked, fold, flat, firmOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDecisionWords = api;
})(typeof window !== 'undefined' ? window : globalThis);
