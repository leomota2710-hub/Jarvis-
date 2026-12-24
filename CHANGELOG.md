# Histórico de versões

## v0.35.0 — 24/12/2026

- **Claude no comando:** no painel Agentes, você descreve um objetivo e autoriza uma
  vez. O Claude divide o trabalho, passa as tarefas aos agentes, confere cada entrega,
  pede uma correção quando preciso e escreve o relatório final.
- **Agentes:** a sala de comando passa de 8 para 16 agentes e inclui todos os da barra
  lateral. Cada um tem instruções próprias nas missões. Sete podem pesquisar na web.
- **Limite de gasto:** cada missão tem estimativa e limite. O app só faz uma consulta
  se o custo máximo calculado dela couber no que resta.
- **Atalho:** escrever "Comandante: ..." ou "Commander: ..." abre o painel com o objetivo preenchido.
- Tarefas avulsas, agentes criados por você e a fila do cofre continuam como antes.

## v0.34.0 — 24/12/2026

- **Voz que age:** a voz em tempo real ganhou ferramentas para abrir painéis, ler
  manchetes reais, pesquisar na web, consultar saúde e clima e fazer ações do Mac.
  O resultado volta para a voz antes de ela falar. As confirmações continuam valendo.
- **Notícias:** clicar em uma manchete mostra um resumo e uma explicação. O link da
  matéria vem só no final. Se a matéria não puder ser lida, o app procura outras
  reportagens e avisa em que se baseou. "Show me the news" e "mostre as notícias" abrem o painel.
- **Idioma:** o JARVIS fala e escreve em inglês e só muda para português quando pedido.
  O pedido vale até ele ouvir "volta pro inglês" ou o app ser fechado.
- **Voz feminina:** quatro perfis com sotaque britânico em Settings. A voz atual não muda sozinha.
- **Custos:** a voz em tempo real e a leitura em voz alta entram no medidor. A
  transcrição do microfone ainda não entra.

## v0.33.1 — 24/12/2026

Somente correções. Nenhuma função nova e nenhuma mudança na memória existente.

- **Memória local:** cópia diária verificada do banco SQLite (14 mais recentes) e
  botão para exportar tudo em JSON no painel Memória.
- **Voz clássica:** os modelos `gpt-4o-mini-tts` e `tts-1` saem do ar em
  6 de janeiro de 2027. A leitura das respostas passa a usar `gpt-realtime-2.1-mini`.
- **Cofre Obsidian:** acaba o limite de 200 notas e de 40 diários por pasta. O
  limite de proteção é de 5.000 notas, e o que ficar de fora aparece na tela.
- **Claude:** mais espaço de saída para o raciocínio não consumir a resposta, e
  aviso claro quando o modelo recusa um pedido.
- **Preços:** GPT-6.1 Terra e GPT-6.2 Sol corrigidos. Claude Haiku 4.5
  (US$ 1/US$ 5 por milhão de tokens) dá lugar ao Haiku 5.5 (US$ 0,10/US$ 0,50).
- **Nome:** o app usa o nome do perfil local, ou o da conta do macOS, no lugar de "User".
- **Processo:** testes automáticos no GitHub, `package-lock.json`, e todos os
  arquivos `test/*.test.js` entram em `npm test` (o `cinematic` estava de fora).

## v0.33.0 — 23/12/2026

Unificação das linhas de desenvolvimento. As versões anteriores estão no
histórico do Git e em `renderer/changelog.js`.
