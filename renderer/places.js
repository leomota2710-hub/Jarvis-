// The places a headline names, for the lights on the holographic Earth. Only
// what the text itself says counts: a story that names no place gets no light.
(function (global) {
  'use strict';
  // [name in world-grid.js or '', English, Portuguese, lat, lon, what to look for]
  // The words are matched without accents and in lower case, whole words only.
  const PLACES = [
    ['United States of America', 'United States', 'Estados Unidos', 39, -98, 'united states|usa|u\\.s\\.a?|estados unidos|eua|americans?|washington|white house|casa branca|pentagon|new york|nova york|california|los angeles|san francisco|texas|florida|chicago|boston|hawaii|alaska|wall street|silicon valley'],
    ['Canada', 'Canada', 'Canadá', 57, -106, 'canada|canadians?|canadenses?|toronto|ottawa|montreal|vancouver|quebec|alberta'],
    ['Mexico', 'Mexico', 'México', 23.9, -102.2, 'mexico|mexicans?|mexicano?s?|mexicanas?'],
    ['Greenland', 'Greenland', 'Groenlândia', 72, -41.8, 'greenland|greenlanders?|groenlandia'],
    ['Cuba', 'Cuba', 'Cuba', 21.6, -79, 'cuba|cubans?|cubanos?|havana'],
    ['Haiti', 'Haiti', 'Haiti', 18.9, -72.7, 'haiti|haitians?|haitianos?|port-au-prince'],
    ['Jamaica', 'Jamaica', 'Jamaica', 18.2, -77.3, 'jamaica|jamaicans?'],
    ['Panama', 'Panama', 'Panamá', 8.5, -80.1, 'panama'],
    ['Guatemala', 'Guatemala', 'Guatemala', 15.7, -90.4, 'guatemala'],
    ['Honduras', 'Honduras', 'Honduras', 14.8, -86.6, 'honduras'],
    ['El Salvador', 'El Salvador', 'El Salvador', 13.7, -88.9, 'el salvador'],
    ['Venezuela', 'Venezuela', 'Venezuela', 7.1, -66.2, 'venezuela|venezuelans?|venezuelanos?|caracas'],
    ['Colombia', 'Colombia', 'Colômbia', 3.9, -73.1, 'colombia|colombians?|colombianos?|bogota'],
    ['Ecuador', 'Ecuador', 'Equador', -1.4, -78.7, 'ecuador|equador'],
    ['Peru', 'Peru', 'Peru', -9.1, -74.4, 'peru|peruvians?|peruanos?'],
    ['Bolivia', 'Bolivia', 'Bolívia', -16.7, -64.7, 'bolivia|bolivians?|bolivianos?'],
    ['Chile', 'Chile', 'Chile', -33.5, -70.7, 'chile|chileans?|chilenos?'],
    ['Argentina', 'Argentina', 'Argentina', -34.7, -64.8, 'argentina|argentines?|argentinos?|buenos aires'],
    ['Uruguay', 'Uruguay', 'Uruguai', -32.8, -56, 'uruguay|uruguai'],
    ['Paraguay', 'Paraguay', 'Paraguai', -23.2, -58.4, 'paraguay|paraguai'],
    ['Brazil', 'Brazil', 'Brasil', -12, -52, 'brazil|brazilians?|brasil|brasileir[oa]s?|brasilia|sao paulo|rio de janeiro|minas gerais|belo horizonte|porto alegre|rio grande do sul|curitiba|recife|fortaleza|manaus|amazonia'],
    ['United Kingdom', 'United Kingdom', 'Reino Unido', 53.5, -1.8, 'uk|u\\.k\\.|united kingdom|reino unido|britain|british|britanic[oa]s?|england|english channel|inglaterra|london|londres|scotland|escocia|wales|northern ireland|downing street|westminster|manchester|birmingham'],
    ['Ireland', 'Ireland', 'Irlanda', 53.2, -8.1, '(?<!northern )ireland|irish|irlanda|irlandes(?:es)?|dublin'],
    ['France', 'France', 'França', 46.6, 2.4, 'france|french|franca|franceses|francesa|paris|marseille'],
    ['Spain', 'Spain', 'Espanha', 40.2, -3.7, 'spain|spanish|spaniards?|espanha|espanhois|espanhola?|madrid|barcelona|canary islands'],
    ['Portugal', 'Portugal', 'Portugal', 39.6, -8.2, 'portugal|lisbon|lisboa'],
    ['Italy', 'Italy', 'Itália', 42.7, 12.6, 'italy|italians?|italia|italian[oa]s?|rome|roma|milan|milao|venice|sicily'],
    ['Vatican', 'Vatican', 'Vaticano', 41.9, 12.45, 'vatican|vaticano|pope|papa'],
    ['Germany', 'Germany', 'Alemanha', 51.1, 10.4, 'germany|germans?|alemanha|alemaes|berlin|berlim|munich|frankfurt|hamburg'],
    ['Belgium', 'Belgium', 'Bélgica', 50.8, 4.4, 'belgium|belgians?|belgica|brussels|bruxelas'],
    ['Netherlands', 'Netherlands', 'Países Baixos', 52.2, 5.3, 'netherlands|dutch|paises baixos|holanda|holandes(?:es)?|amsterdam|the hague'],
    ['Switzerland', 'Switzerland', 'Suíça', 46.8, 8.2, 'switzerland|swiss|suica|suicos?|geneva|genebra|zurich|davos'],
    ['Austria', 'Austria', 'Áustria', 47.6, 14.1, 'austria|austrians?|austriacos?|vienna|viena'],
    ['Denmark', 'Denmark', 'Dinamarca', 56, 9.5, 'denmark|danish|dinamarca|dinamarques|copenhagen'],
    ['Norway', 'Norway', 'Noruega', 61.5, 9.5, 'norway|norwegians?|noruega|noruegues|oslo'],
    ['Sweden', 'Sweden', 'Suécia', 62, 15.5, 'sweden|swedish|swedes?|suecia|suecos?|stockholm|estocolmo'],
    ['Finland', 'Finland', 'Finlândia', 63.5, 26.2, 'finland|finnish|finlandia|helsinki'],
    ['Iceland', 'Iceland', 'Islândia', 65, -18.6, 'iceland|icelandic|islandia|reykjavik'],
    ['Poland', 'Poland', 'Polônia', 52.1, 19.4, 'poland|polonia|poloneses|warsaw|varsovia'],
    ['Czechia', 'Czechia', 'Tchéquia', 49.7, 15.3, 'czechia|czech|tcheca|tchequia|prague|praga'],
    ['Slovakia', 'Slovakia', 'Eslováquia', 48.7, 19.5, 'slovakia|slovak|eslovaquia'],
    ['Hungary', 'Hungary', 'Hungria', 47.2, 19.4, 'hungary|hungarians?|hungria|hungaros?|budapest'],
    ['Romania', 'Romania', 'Romênia', 45.8, 25, 'romania|romanians?|romenia|bucharest'],
    ['Bulgaria', 'Bulgaria', 'Bulgária', 42.8, 25.2, 'bulgaria|bulgarians?'],
    ['Serbia', 'Serbia', 'Sérvia', 44.2, 20.8, 'serbia|serbians?|servia|servios?|belgrade'],
    ['Greece', 'Greece', 'Grécia', 39, 22.5, 'greece|greeks?|grecia|gregos?|athens'],
    ['Ukraine', 'Ukraine', 'Ucrânia', 49.2, 31.3, 'ukraine|ukrainians?|ucrania|ucranian[oa]s?|kyiv|kiev|kharkiv|odesa|donetsk'],
    ['Russia', 'Russia', 'Rússia', 58, 50, 'russia|russians?|russos?|russas?|moscow|moscou|kremlin|st petersburg'],
    ['Belarus', 'Belarus', 'Belarus', 53.5, 28, 'belarus|minsk'],
    ['Turkey', 'Turkey', 'Turquia', 39.1, 35.2, 'turkiye|turkish|turquia|turcos?|istanbul|ankara'],
    ['Syria', 'Syria', 'Síria', 35, 38.5, 'syria|syrians?|siria|sirios?|damascus|damasco|aleppo'],
    ['Lebanon', 'Lebanon', 'Líbano', 33.9, 35.9, 'lebanon|lebanese|libano|libaneses?|beirut|beirute|hezbollah'],
    ['Israel', 'Israel', 'Israel', 31.5, 35, 'israel|israelis?|israelenses?|jerusalem|tel aviv'],
    ['', 'Gaza', 'Gaza', 31.4, 34.4, 'gaza|gazans?'],
    ['Palestine', 'West Bank', 'Cisjordânia', 31.95, 35.25, 'west bank|cisjordania|ramallah'],
    ['Jordan', 'Jordan', 'Jordânia', 31.2, 36.8, 'jordanians?|jordania|amman'],
    ['Iraq', 'Iraq', 'Iraque', 33, 43.8, 'iraq|iraqis?|iraque|iraquianos?|baghdad|bagda'],
    ['Iran', 'Iran', 'Irã', 32.5, 54.4, 'iran|iranians?|iranianos?|tehran|teera'],
    ['Saudi Arabia', 'Saudi Arabia', 'Arábia Saudita', 24.1, 44.7, 'saudi|saudis|arabia saudita|sauditas?|riyadh|riad'],
    ['United Arab Emirates', 'Emirates', 'Emirados Árabes', 24.2, 54.5, 'uae|emirates|emirati|emirados|dubai|abu dhabi'],
    ['Qatar', 'Qatar', 'Catar', 25.3, 51.2, 'qatar|qataris?|catar|doha'],
    ['Kuwait', 'Kuwait', 'Kuwait', 29.3, 47.6, 'kuwait'],
    ['Yemen', 'Yemen', 'Iêmen', 15.9, 47.6, 'yemen|yemenis?|iemen|houthis?|sanaa'],
    ['Afghanistan', 'Afghanistan', 'Afeganistão', 33.8, 65.9, 'afghanistan|afghans?|afeganistao|afegaos?|kabul|cabul|taliban|taliba'],
    ['Pakistan', 'Pakistan', 'Paquistão', 29.9, 69.2, 'pakistan|pakistanis?|paquistao|paquistaneses?|islamabad|karachi|lahore'],
    ['India', 'India', 'Índia', 22.8, 79.6, 'india|indians?|indianos?|delhi|mumbai|kolkata|bengaluru|kashmir'],
    ['Bangladesh', 'Bangladesh', 'Bangladesh', 23.9, 90.2, 'bangladesh|bangladeshis?|dhaka'],
    ['Sri Lanka', 'Sri Lanka', 'Sri Lanka', 7.6, 80.7, 'sri lankans?|sri lanka|colombo'],
    ['Nepal', 'Nepal', 'Nepal', 28.3, 83.9, 'nepal|nepalese|nepali|kathmandu|everest'],
    ['Kazakhstan', 'Kazakhstan', 'Cazaquistão', 48.4, 67.2, 'kazakhstan|cazaquistao'],
    ['Armenia', 'Armenia', 'Armênia', 40.3, 44.9, 'armenia|armenians?'],
    ['Azerbaijan', 'Azerbaijan', 'Azerbaijão', 40.3, 47.5, 'azerbaijan|azerbaijao|baku'],
    ['China', 'China', 'China', 35, 105, 'china|chinese|chines|chineses|chinesas?|beijing|pequim|shanghai|xangai|shenzhen|wuhan'],
    ['Hong Kong', 'Hong Kong', 'Hong Kong', 22.35, 114.15, 'hong kong'],
    ['Taiwan', 'Taiwan', 'Taiwan', 23.7, 121, 'taiwan|taiwanese|taipei'],
    ['Japan', 'Japan', 'Japão', 36.5, 138.3, 'japan|japanese|japao|japones(?:es)?|japonesas?|tokyo|toquio|osaka'],
    ['South Korea', 'South Korea', 'Coreia do Sul', 36.4, 127.8, 'south koreans?|south korea|coreia do sul|sul-coreanos?|seoul|seul'],
    ['North Korea', 'North Korea', 'Coreia do Norte', 40.1, 127.2, 'north koreans?|north korea|coreia do norte|norte-coreanos?|pyongyang'],
    ['Mongolia', 'Mongolia', 'Mongólia', 47, 103.1, 'mongolia'],
    ['Thailand', 'Thailand', 'Tailândia', 15.1, 101, 'thailand|thai|tailandia|bangkok'],
    ['Myanmar', 'Myanmar', 'Mianmar', 21.1, 96.5, 'myanmar|mianmar|burmese|yangon'],
    ['Vietnam', 'Vietnam', 'Vietnã', 16, 107.5, 'vietnam|vietnamese|vietna|hanoi'],
    ['Cambodia', 'Cambodia', 'Camboja', 12.7, 104.9, 'cambodia|cambodians?|camboja|phnom penh'],
    ['Malaysia', 'Malaysia', 'Malásia', 3.9, 102.3, 'malaysia|malaysians?|malasia|kuala lumpur'],
    ['Singapore', 'Singapore', 'Singapura', 1.35, 103.8, 'singapore|singapura'],
    ['Indonesia', 'Indonesia', 'Indonésia', -2.3, 117.2, 'indonesia|indonesians?|jakarta|bali|sumatra|java island'],
    ['Philippines', 'Philippines', 'Filipinas', 11.7, 122.9, 'philippines|filipinos?|filipinas|manila'],
    ['Australia', 'Australia', 'Austrália', -25.8, 134.3, 'australia|australians?|australianos?|sydney|melbourne|canberra|brisbane|perth|bondi'],
    ['New Zealand', 'New Zealand', 'Nova Zelândia', -41.7, 172.9, 'new zealand|nova zelandia|auckland|wellington|christchurch'],
    ['Papua New Guinea', 'Papua New Guinea', 'Papua-Nova Guiné', -6.5, 145.2, 'papua new guinea|papua-nova guine'],
    ['Egypt', 'Egypt', 'Egito', 26.5, 29.9, 'egypt|egyptians?|egito|egipcios?|cairo'],
    ['Libya', 'Libya', 'Líbia', 27, 18.1, 'libya|libyans?|libia|tripoli'],
    ['Tunisia', 'Tunisia', 'Tunísia', 34.1, 9.6, 'tunisia|tunisians?'],
    ['Algeria', 'Algeria', 'Argélia', 28.1, 2.6, 'algeria|algerians?|argelia|algiers'],
    ['Morocco', 'Morocco', 'Marrocos', 31.8, -6.8, 'morocco|moroccans?|marrocos|marroquinos?|rabat|casablanca'],
    ['Sudan', 'Sudan', 'Sudão', 16, 29.9, '(?<!south )sudan|(?<!south )sudanese|sudao(?! do sul)|khartoum|darfur'],
    ['S. Sudan', 'South Sudan', 'Sudão do Sul', 7.3, 30.3, 'south sudan|sudao do sul|juba'],
    ['Ethiopia', 'Ethiopia', 'Etiópia', 8.6, 39.6, 'ethiopia|ethiopians?|etiopia|addis ababa|tigray'],
    ['Somalia', 'Somalia', 'Somália', 4.7, 45.7, 'somalia|somalis?|mogadishu'],
    ['Kenya', 'Kenya', 'Quênia', 0.6, 37.8, 'kenya|kenyans?|quenia|quenianos?|nairobi'],
    ['Uganda', 'Uganda', 'Uganda', 1.3, 32.4, 'uganda|ugandans?|kampala'],
    ['Rwanda', 'Rwanda', 'Ruanda', -2, 29.9, 'rwanda|rwandans?|ruanda|kigali'],
    ['Tanzania', 'Tanzania', 'Tanzânia', -6.3, 34.8, 'tanzania|tanzanians?|zanzibar'],
    ['Dem. Rep. Congo', 'DR Congo', 'RD Congo', -2.9, 23.6, 'dr congo|d\\.r\\. congo|democratic republic of congo|rd congo|republica democratica do congo|kinshasa|goma'],
    ['Nigeria', 'Nigeria', 'Nigéria', 9.6, 8.1, 'nigeria|nigerians?|nigerianos?|lagos|abuja|boko haram'],
    ['Ghana', 'Ghana', 'Gana', 7.9, -1.2, 'ghana|ghanaians?|accra'],
    ['Senegal', 'Senegal', 'Senegal', 14.4, -14.5, 'senegal|dakar'],
    ['Mali', 'Mali', 'Mali', 17.3, -3.6, 'mali|malians?|bamako'],
    ['Niger', 'Niger', 'Níger', 17.4, 9.3, 'niger|niamey'],
    ['Burkina Faso', 'Burkina Faso', 'Burkina Faso', 12.3, -1.8, 'burkina faso'],
    ['Cameroon', 'Cameroon', 'Camarões', 5.7, 12.7, 'cameroon|camaroes'],
    ['Angola', 'Angola', 'Angola', -12.3, 17.5, 'angola|angolanos?|luanda'],
    ['Mozambique', 'Mozambique', 'Moçambique', -17.2, 35.6, 'mozambique|mocambique|maputo'],
    ['Zimbabwe', 'Zimbabwe', 'Zimbábue', -19, 29.9, 'zimbabwe|zimbabue|harare'],
    ['South Africa', 'South Africa', 'África do Sul', -29, 25.2, 'south africans?|south africa|africa do sul|sul-africanos?|johannesburg|cape town|pretoria'],
    ['Madagascar', 'Madagascar', 'Madagascar', -19.3, 46.7, 'madagascar'],
    ['Antarctica', 'Antarctica', 'Antártida', -82, 0, 'antarctica|antarctic|antartida']
  ].map(([grid, en, pt, lat, lon, words]) => ({ id: en, grid, en, pt, lat, lon, re: new RegExp('(?<![a-z0-9])(?:' + words + ')(?![a-z0-9])', 'g') }));

  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Words that only mean a country when written in capitals ("US", "us"; "Turkey", "turkey").
  const CAPITALS = [[/(?<![A-Za-z0-9])US(?![A-Za-z0-9])/, 'United States'], [/(?<![A-Za-z0-9])Turkey(?!s?\s+(?:dinner|price|farm|sandwich|recipe|leftover))/, 'Turkey'], [/(?<![A-Za-z0-9])Irã(?![a-zà-ü])/, 'Iran']];

  // Places in the order the text names them.
  function inText(text) {
    const raw = String(text == null ? '' : text), t = fold(raw).toLowerCase(), found = [];
    for (const p of PLACES) {
      p.re.lastIndex = 0;
      const m = p.re.exec(t), c = CAPITALS.find(x => x[1] === p.id), cm = c && c[0].exec(raw);
      const at = Math.min(m ? m.index : Infinity, cm ? cm.index : Infinity);
      if (at < Infinity) found.push({ at, p });
    }
    return found.sort((a, b) => a.at - b.at).map(x => x.p);
  }
  // The headline first; the source's own description only when it names none.
  function ofStory(item) {
    const title = inText(item && item.title);
    return (title.length ? title : inText(item && item.description)).slice(0, 3);
  }
  // [{place, stories: [index, ...]}], one entry for each place that is named.
  function group(items) {
    const by = new Map();
    (items || []).forEach((item, i) => {
      for (const p of ofStory(item)) { if (!by.has(p.id)) by.set(p.id, { place: p, stories: [] }); by.get(p.id).stories.push(i); }
    });
    return [...by.values()];
  }
  const label = (p, lang) => lang === 'pt' ? p.pt : p.en;
  const api = { PLACES, inText, ofStory, group, label, fold };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisPlaces = api;
})(typeof window !== 'undefined' ? window : globalThis);
