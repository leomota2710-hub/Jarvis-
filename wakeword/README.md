# O detector do nome "Jarvis"

Escuta o nome **neste Mac**, sem enviar som a lugar nenhum. É JavaScript puro, sem dependências, num processo separado.

## Como funciona

1. `renderer/wakeword.js` abre o microfone e só passa adiante trechos com som acima do ruído da sala. Em silêncio, quase nada é calculado.
2. `host.js` entrega esses trechos, em memória, ao processo `process.js`.
3. `net.js` transforma o som em 96 números a cada 80 ms (rede do Google) e um classificador pequeno, treinado para este projeto, dá uma nota de 0 a 1 ao último segundo.
4. Duas notas seguidas acima do limite contam como o nome.

Nada é gravado em disco. Só depois do nome a frase seguinte vai para a transcrição da OpenAI.

## Origem dos arquivos

| Arquivo | O que é | Origem e licença |
| --- | --- | --- |
| `speech-embedding.bin` | pesos da rede de voz e do filtro mel | modelo *speech_embedding* do Google, Apache 2.0, convertido dos arquivos ONNX publicados pelo openWakeWord v0.5.1 |
| `jarvis.json` | classificador do nome | treinado para este projeto |

Dados usados no treino (nenhum deles está neste repositório):

- "Jarvis" e palavras parecidas ditas por vozes sintéticas do Piper: LibriTTS-R e VCTK (CC BY 4.0), `cadu`, `jeff` e `tugao` (CC0) e `es_MX-claude` (Apache 2.0), com pronúncia inglesa e brasileira.
- Fala real sem o nome: FLEURS, português do Brasil e inglês (CC BY 4.0).
- Ruído de fundo: Google Speech Commands (CC BY 4.0).

Nenhuma gravação do usuário foi usada.

## Medições (25/12/2026)

Só com vozes sintéticas e fala gravada de terceiros. **A voz do usuário, o microfone do Mac e uma sala real
não foram medidos.** O modelo e os limites foram escolhidos olhando estes mesmos testes, então espere um
pouco menos na prática.

| Teste | Baixa | Normal | Alta |
| --- | --- | --- | --- |
| Limite da nota | 0,92 | 0,80 | 0,55 |
| Frases em português com o nome, duas vozes fora do treino | 68 de 96 | 79 de 96 | 84 de 96 |
| Frases em inglês com o nome (8 das 9 vozes vêm de um corpus usado no treino) | 36 de 44 | 38 de 44 | 38 de 44 |
| Frases sem o nome, com sons parecidos ("já vi", "serviço"), português | 2 de 48 | 3 de 48 | 4 de 48 |
| Frases sem o nome, inglês | 0 de 55 | 0 de 55 | 0 de 55 |

- **Alarmes falsos:** nenhum em 1,5 hora de fala lida (FLEURS, frases fora do treino) no nível normal. É
  pouco tempo para prometer uma taxa. No nível alto, conte com alguns por hora de conversa por perto.
- **Segunda conferência:** se a transcrição não traz nada parecido com o nome e a nota não foi muito alta,
  o app fecha em silêncio.
- **Processador:** 12% de um núcleo enquanto há som, medido em Linux; quase nada em silêncio. O Mac Intel não foi medido.

## Refazer o classificador

Entradas: 12 vetores seguidos de 96 números, normalizados por `mean` e `scale`; camadas densas com ReLU e uma saída sigmoide. Exemplos positivos terminam até 0,3 s depois do fim do nome. O arquivo guarda os pesos em base64 (float32).
