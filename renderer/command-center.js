// Shell presentation helpers; no networking or changes to assistant settings.
(function(global){
  'use strict';
  function routeForTitle(title){
    const t=String(title||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if(/briefing/.test(t))return 'briefing';
    if(/calendario|calendar|agenda|watchtower|torre de vigia|operation view/.test(t))return 'watchtower';
    if(/memoria|memory|second brain|segundo cerebro/.test(t))return 'vault';
    if(/treino|training|health|saude|garmin/.test(t))return 'training';
    if(/project|projeto|channel|canal|legacy|legado/.test(t))return 'channel';
    if(/deliver|entrega/.test(t))return 'deliveries';
    if(/agent|agente|office|escritorio/.test(t))return 'agents';
    if(/news|noticias/.test(t))return 'news';
    return null;
  }
  function homeGreeting(now,lang,formal){
    const h=now.getHours(),pt=lang==='pt';
    const greet=pt?(h<12?'Bom dia':h<19?'Boa tarde':'Boa noite'):(h<12?'Good morning':h<18?'Good afternoon':'Good evening');
    return greet+(formal?(pt?', senhor.':', sir.'):'.');
  }
  function activeRoute(view,panelTitle){return panelTitle?routeForTitle(panelTitle):view==='chat'?'conversation':'chat';}
  const api={routeForTitle,homeGreeting,activeRoute};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.JarvisCommandCenter=api;
})(typeof window!=='undefined'?window:globalThis);
