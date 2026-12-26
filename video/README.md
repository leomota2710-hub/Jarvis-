# Editor de vídeo

Transforma a gravação do celular e um roteiro pronto em um Reel 1080x1920. Tudo roda no computador do
usuário. Só saem dele as palavras de uma busca de imagem ou música, quando ele clica em buscar.

| Arquivo | Papel |
| --- | --- |
| `script.js` | Lê o roteiro (título, falas, `[B-ROLL]`, `[TEXTO NA TELA]`, citações) e casa o texto com a fala |
| `plan.js` | Decide cortes, repetições, hesitações, enquadramentos e onde entra cada marca. Lógica pura |
| `captions.js` | Título, legendas palavra por palavra, textos na tela e capa, em ASS |
| `render.js` | Chama o ffmpeg. A gravação original só aparece como entrada |
| `speech.js` | Processo separado que reconhece a fala |
| `images.js` | Imagens e música do Wikimedia Commons, só domínio público e CC0 |
| `tools.js` | Baixa ffmpeg e modelo de fala uma vez, com SHA-256 fixo |
| `editor.js` | Projeto em edição, conferência final, exportação e arquivos entregues |

## Componentes de terceiros

| Componente | Licença | Como chega |
| --- | --- | --- |
| ffmpeg 6.1.1 (`ffmpeg-static` b6.1.1) | GPL v3 | baixado no primeiro uso, executado como programa separado |
| `sherpa-onnx-node` 2.0.4 e ONNX Runtime | Apache 2.0 e MIT | npm |
| Modelo `stt_pt_fastconformer_hybrid_large_pc`, da NVIDIA | CC BY 4.0 | baixado no primeiro uso |
| Silero VAD | MIT | baixado no primeiro uso |
| `fonts/jarvis-captions.ttf`, derivada da Mona Sans | OFL 1.1 (`fonts/OFL.txt`) | neste repositório |

O modelo de português errou 8,4% das palavras em 100 frases lidas do FLEURS (pt-BR). O roteiro corrige
nomes e grafia. O modelo multilíngue Parakeet v3 errou 5,1%, mas pesa cinco vezes mais no download e usa
mais que o dobro da memória.

`test/e2e/video-mac.js` faz uma edição inteira num Mac, com as ferramentas reais.
