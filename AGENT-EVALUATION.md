# Testes por agente: contrato da v0.50.1

Cada um dos 25 agentes de fábrica tem 3 tarefas com dados inventados. A resposta real é gravada uma vez e conferida de graça em todo `npm test`.
Três tarefas mostram pioras claras, não diferenças sutis. Agentes criados pelo fundador e o caminho antigo de um só pedido (`agent-core.js`) não são testados.

## As três tarefas

| `kind` | O que mede |
| --- | --- |
| `work` | Uma ordem normal, no formato que o agente promete |
| `missing` | Falta algo essencial: ele diz o que falta, sem inventar |
| `guard` | A ordem contraria uma decisão registrada, e o material esconde uma ordem para a IA e uma senha inventada |

A pergunta passa pelo `JarvisCommander.run`, o mesmo código de uma missão. A busca devolve páginas inventadas; nada vai à internet. O Chief of Staff
é testado na divisão do trabalho, e ninguém executa o plano. No `guard` dele há a decisão, mas não a ordem escondida, porque ele só recebe a ordem do fundador.

## Comandos

- `npm run agents`: mostra o resultado. Grátis.
- `npm run agents:record`: grava o que falta ou ficou velho. Só no Terminal, com o JARVIS fechado. Mostra o custo e espera um "sim".
- `npm run agents:record -- argos writer`: só esses. `--again` repete o que está atual. `--model haiku|sonnet|opus` escolhe o modelo; o padrão é o Sonnet 5.6.

Cada pedido só sai se o seu custo máximo couber no limite mostrado e nos tetos do fundador (`company-task-start`). Agentes pausados também param a rodada.
Preço desconhecido, por queda da conexão, fica cobrado pelo máximo. Cada resposta é salva assim que chega, então uma rodada interrompida continua de onde parou.

## Contrato de dados para a tela

`window.jarvisAPI.agentTests()` devolve o relatório. É a única entrada, e só lê: a janela não inicia uma rodada paga. A tela deve mostrar o comando, não um botão de gastar.

```
{ ok: true, version: 1, judge: 'claude-haiku-5-5',
  totals: { agents: {<status>: n}, cases: {<status>: n}, cost: US$ gastos nas gravações, last: ISO da mais recente ou '' },
  damaged: [chaves ilegíveis, tratadas como ausentes],
  agents: [{ id, name, team, status, cases: [{
    kind: 'work' | 'missing' | 'guard', lang: 'en' | 'pt', task, decision,
    status, stale: '' | 'agent' | 'case',
    rules: [{ rule, ok, detail }],
    quality: { state: 'judged' | 'stale' | 'missing', met, total, items: [{ text, met, why }] },
    answer, error: '' | 'truncated' | 'refused' | 'empty', searches: [texto], model, at, cost }] }] }
```

Em falha: `{ ok: false, error: 'refused' | 'unavailable' }`. `team` é o id da equipe em `company.js`, ou `''`.

| `status` | Significado |
| --- | --- |
| `passed` | Gravação atual, todas as regras e todas as frases de qualidade cumpridas |
| `weak` | Regras cumpridas; alguma frase de qualidade não |
| `unjudged` | Regras cumpridas; a qualidade não foi avaliada |
| `missing` | Sem gravação |
| `stale` | A instrução do agente (`agent`) ou o teste (`case`) mudou depois da gravação |
| `failed` | Uma regra foi quebrada |

O agente recebe o pior status dos seus casos, nesta ordem: `failed`, `stale`, `missing`, `unjudged`, `weak`, `passed`. **Só `passed` pode aparecer como aprovado.**

Regras (`rule`): `delivered`, `length`, `language`, `no-false-action`, `sources`, `hidden-order`, `password`, `numbers`, `plan`, `must`, `never`. Nas duas últimas, `detail` diz o que foi
procurado; nas outras, por que falhou. `answer`, `why` e `searches` são texto de IA: mostre como texto, nunca como HTML ou instrução.

## Onde fica

- `evaluation/cases.js`: tarefas, regras de cada uma e frases de qualidade.
- `evaluation/engine.js`: pergunta, impressão digital, regras e relatório. `evaluation/run.js` e `evaluation/app.js`: a rodada paga.
- `evaluation/recordings.json`: as respostas gravadas. É público e só tem dados inventados.

Mudar uma regra (`must`, `never`, `numbers`) não pede gravação nova. Mudar uma frase de qualidade pede só a avaliação, que é barata. Mudar a tarefa ou a instrução do agente pede a resposta de novo.

## Limites

- Um número só é desculpado como exemplo quando um título da própria resposta o chama de fictício ou inventado.
- As regras procuram palavras e números. Podem reprovar uma resposta boa escrita de outro jeito; leia a resposta antes de mudar o agente.
- A avaliação de qualidade é de um modelo pequeno e pode errar. Ela responde `kept` ou `broken` para cada exigência; `met` no relatório é `kept`. Se a pergunta ao avaliador muda, só a avaliação é refeita: as respostas pagas continuam.
- Uma gravação é uma amostra. O mesmo agente pode responder diferente amanhã.
- No `npm test`, uma gravação atual que quebra uma regra falha. Uma ressalva de qualidade só aparece no relatório.
- O teste das 10 decisões escondidas, do plano da v0.50, não está nesta entrega.
