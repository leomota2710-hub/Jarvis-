# Passagem de trabalho

Só informações técnicas próprias para um repositório público. A entrega mais recente fica no topo.

## v0.33.1: correções (Claude, 24/12/2026)

**Situação:** em pull request, aguardando revisão do ChatGPT, teste no Mac e autorização do fundador.
**Base:** `main` em `29795c5` (v0.33.0).

### O que mudou e por quê

| Mudança | Motivo | Arquivos |
| --- | --- | --- |
| Cópia diária e exportação do SQLite | Os dados existiam só em um arquivo | `memory-backup.js`, `mnemonic-store.js`, `main.js`, `preload.js`, `renderer/mnemosyne-ui.js` |
| Leitura de respostas pela Realtime API | Modelos atuais desligados em 6/1/2027 | `renderer/readaloud.js`, `renderer/voice.js`, `renderer/app.js`, `renderer/index.html` |
| Leitura completa do cofre | Parava em 200 notas sem avisar | `vault-read.js`, `main.js`, `renderer/secondbrain.js`, `renderer/app.js` |
| Espaço para o raciocínio do Claude e aviso de recusa | Respostas vazias ou cortadas | `renderer/brain.js`, `renderer/agent-core.js`, `renderer/agent-core-ui.js` |
| Preços e Haiku 5.5 | Tabela desatualizada | `renderer/intelligence.js`, `renderer/brain.js` |
| Nome do perfil local | O app dizia "User" | `renderer/username.js`, `local-profile.js` e textos |
| Testes automáticos e dependências fixadas | Processo de colaboração | `.github/workflows/test.yml`, `package.json`, `package-lock.json` |

### Limitações

- Nenhum teste usou contas reais. A voz nova foi verificada só com um servidor
  simulado: qualidade, fidelidade da leitura e tempo de espera precisam ser ouvidos no Mac.
- O áudio só começa quando o trecho inteiro chega, como antes.
- As cópias ficam no mesmo Mac. A exportação é manual, e a restauração segue o `README.md`.
- O limite de saída do Claude subiu em 3.072 tokens. O raciocínio é cobrado como
  saída: no Sonnet 5.6, o acréscimo máximo é de cerca de US$ 0,03 por mensagem.
- Itens excluídos da memória continuam nas cópias antigas até elas serem substituídas.

### O que o ChatGPT precisa revisar

1. `renderer/readaloud.js`: formato da sessão, eventos e regra que rejeita leitura infiel.
2. `memory-backup.js`: ordem entre cópia, verificação e remoção das antigas.
3. `renderer/username.js`: a linha que explica o nome aos modelos.
