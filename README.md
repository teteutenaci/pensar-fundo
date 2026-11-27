# Pensar Fundo

Feed vertical pessoal de ideias sobre mente, filosofia e psicologia. Site estático no Netlify, sem build.

## Como o feed funciona
- Alterna um card e um vídeo, sem fim. Cada card tem 3 telas (ideia, na prática, frase).
- Vídeos tocam dentro do feed (YouTube em iframe; TikTok e Instagram em iframe com botão para interagir).

## Para acrescentar conteúdo
- Cards: `content/cards.json`. Campos: `id` (único e fixo), `c` (categoria), `t`, `i`, `p`, `f`, `s` (fonte), `img` (busca da foto, em inglês). Próximo id novo: `n27`.
- Categorias: `content/config.json` (nome e matiz de cada uma).
- Vídeos fixos: `content/videos.json`, uma lista de `{ "url": "...", "note": "..." }`. Aceita links de YouTube, TikTok (com /video/número) e Instagram (/reel/ ou /p/).
- Vídeo que não deve aparecer: colocar o id ou `youtube:ID` em `blockedVideos` no `config.json`.

## Variáveis de ambiente no Netlify (nunca no código)
- `PEXELS_API_KEY`: fotos por card (função `/api/photo`). Sem a chave, os cards aparecem sem foto.
- `YOUTUBE_API_KEY`: descoberta diária de vídeos por tema (função `/api/videos`). Sem a chave, só aparecem os vídeos de `videos.json`. Cada busca gasta 100 unidades da cota gratuita (10.000 por dia); o app faz até 6 por dia.

## Instalar no celular
Abrir o link no navegador e escolher "Adicionar à tela inicial".
