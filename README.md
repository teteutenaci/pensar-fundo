# Pensar Fundo

Feed vertical pessoal de ideias sobre mente, filosofia e psicologia. Site estático no Netlify, sem build, sem conta, sem chave obrigatória.

## Como o feed funciona
- Alterna um card e um vídeo, sem fim. Cada card tem 3 telas (ideia, na prática, frase) e uma ilustração própria.
- Vídeos tocam dentro do feed (YouTube em iframe; TikTok e Instagram em iframe com botão para interagir).
- Vídeo que não abre (removido ou com incorporação bloqueada) é pulado sozinho e lembrado como ruim naquele aparelho.
- Vídeos novos entram sozinhos: `/api/shorts` pega os Shorts mais recentes dos mesmos canais dos vídeos de `videos.json` (feed público do YouTube, sem chave). Só entram títulos que parecem portugueses e do tema (`topicWords` e `blockWords` no `config.json`).

## Para acrescentar conteúdo
- Cards: `content/cards.json`. Campos: `id` (único e fixo), `c` (categoria), `ic` (nome da ilustração, ver `icons.js`), `t`, `i`, `p`, `f`, `s` (fonte), `img` (busca da foto, em inglês, só usada se `photos` for true). Próximo id novo: `n52`.
- Ilustrações: `icons.js`, um desenho por nome (viewBox 200x200, classes `fs` preenchido suave, `f`, `d` ponto, `gold`). Sem `ic`, o card usa a ilustração padrão da categoria.
- Categorias: `content/config.json` (nome e matiz de cada uma).
- Vídeos fixos: `content/videos.json`, lista de `{ "url": "...", "note": "..." }`. Aceita YouTube, TikTok (com /video/número) e Instagram (/reel/ ou /p/). Quanto mais vídeos bons em português aqui, mais canais o app descobre.
- Canal que você quer garantir: colocar o ID (começa com UC) em `youtubeChannels` no `config.json`.
- Vídeo que não deve aparecer: colocar o id ou `youtube:ID` em `blockedVideos` no `config.json`.

## Opcional (variáveis de ambiente no Netlify, nunca no código)
- `YOUTUBE_API_KEY`: ativa também a busca por tema (`/api/videos`). Gasta 100 unidades da cota gratuita por busca (10.000 por dia); o app faz até 6 por dia.
- `PEXELS_API_KEY` + `"photos": true` no `config.json`: troca as ilustrações por fotos (`/api/photo`).

## Instalar no celular
Abrir o link no navegador e escolher "Adicionar à tela inicial".
