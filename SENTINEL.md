# Sentinel

Diz o que precisa do usuário agora, por regras fixas. Não usa IA, não gasta e só lê: não há aqui função que envie, marque, compre ou mude algo.

## Contrato para as telas

`window.jarvisAPI.sentinel.do('snapshot', 'pt' | 'en')` devolve a mesma imagem para a tela inicial (sugestão: três itens), o painel e, se o fundador
aprovar, o briefing:

```
{ ok, enabled, at, lang, prefs, signals: [...], sources: [...] }
signal: { id, kind, source, freshness: { state, at }, status: 'new' | 'noticed', title, why, priority: 1 | 2 | 3,
          due: ms | null, destination: 'calendar' | 'reminders' | 'goals' | 'deliveries' | 'health' | 'news' | null, dismissed, useful }
source: { id, state: 'ok' | 'stale' | 'off' | 'unavailable' | 'unknown', at, error, skipped }
```

Os sinais já vêm em ordem. Só `ok` e `stale` trazem dados; os outros estados precisam aparecer como são, nunca como zero. No modo de gravação a
tela não pede nem mostra a imagem. `sentinel.onChange(fn)` avisa quando houve leitura nova.

Outras chamadas: `refresh`; `answer` com `{ id, action: 'dismiss' | 'useful' | 'restore' | 'mute' }`; `prefs`; `events` (eventos do Google).

## Regras

| Sinal | Quando aparece | Aviso do Mac |
| --- | --- | --- |
| Compromisso | Nas próximas 2 horas | Em até 15 minutos |
| Conflito | Dois compromissos ocupados ao mesmo tempo, nas próximas 48 horas | Nas próximas 24 horas |
| Lembrete | Esperando resposta, ou nas próximas 2 horas | Não: ele já toca sozinho |
| Meta | Vencida, etapa vencida, prazo em 3 dias, impedimento, 7 dias sem progresso | Vencida ou para hoje |
| Entrega | Esperando revisão | Não |
| E-mail | Não lido que o Gmail marcou como importante | Não |
| Garmin | Menos de 6 horas de sono registradas hoje | Não |
| Notícia | O título contém um assunto escolhido em Settings; até duas | Não |

Avisos: até 6 por dia (0 a 20), nenhum entre 22h e 7h, nunca o mesmo duas vezes. Lock In e gravação seguram; na saída, o que ainda importa vira um
só aviso. Se o limite do dia acabar, um compromisso próximo aparece na lista, mas não avisa.

## Dados

- O endereço do calendário é uma chave: fica em `credentials.v1.enc` e nunca vai para a janela. Só `calendar.google.com`, sem redirecionamento.
- Do evento ficam só título, início, fim e se ocupa o horário, na memória do processo. Descrição, local e convidados são descartados.
- `sentinel-v1.sqlite` guarda preferências, assuntos escolhidos e impressões digitais dos sinais por 30 dias. Nenhum título, e-mail ou dado de saúde. A memória não é tocada.
- Nada disso vai para um cofre ou para uma IA pelo Sentinel. Os títulos de hoje entram na agenda do briefing; lido em voz, o briefing vai para a OpenAI, como antes.

## Limites

- Só funciona com o JARVIS aberto. Um calendário do Google. Convites recusados saem, se o endereço for do calendário principal.
- Repetições com regras raras (`BYSETPOS`, `RDATE`) ficam de fora e são contadas em `skipped`.
- Um compromisso salvo no JARVIS não tem fim, então só gera conflito se começar dentro de outro.
- Na conversa ao vivo por voz não há ferramenta para o Sentinel: o comando funciona por texto e pela voz clássica.


### Limites da v0.49.4

- O parser do calendário sinaliza leitura parcial ao atingir 50.000 eventos de origem, 1.000 linhas (ficam as mais próximas de agora), 400.000 dias percorridos ou 20.000 horários calculados (v0.49.5). Um evento ilegível que já acabou antes da janela não conta. Regras não suportadas e fusos inválidos não são adivinhados.
- A lista é limitada a 300 sinais, 100 conflitos, com indicação de truncamento. Fontes antigas não geram avisos de compromisso ou conflito; por isso, sem rede, o Google é consultado de novo a cada minuto. A leitura de cada fonte tem prazo independente; falha não se transforma em zero.
- O Calendário e o briefing apresentam a leitura parcial/antiga/indisponível. Somente a janela entre 31 dias atrás e 92 dias adiante da última consulta é coberta pelo Google. O painel indica o estado de cada fonte, não modifica permissões.
