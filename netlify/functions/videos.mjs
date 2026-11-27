// Busca vídeos curtos no YouTube por tema (YouTube Data API v3). A chave fica na variável YOUTUBE_API_KEY (Netlify).
// Cada busca gasta 100 unidades da cota diária gratuita (10.000 por padrão). O app faz poucas buscas por dia e guarda o resultado.
const reply = (body, status, extra) => new Response(JSON.stringify(body), {
  status: status || 200,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...(extra || {}) }
});

export default async (req) => {
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 80);
  if (!q) return reply({ error: 'sem_busca' }, 400);
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return reply({ error: 'sem_chave' }, 503);

  const api = 'https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: q + ' shorts',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    videoDuration: 'short',
    relevanceLanguage: 'pt',
    regionCode: 'BR',
    safeSearch: 'strict',
    maxResults: '20',
    key
  });
  let r;
  try { r = await fetch(api); }
  catch (e) { return reply({ error: 'falha_rede' }, 502); }
  if (!r.ok) return reply({ error: 'youtube_' + r.status }, 502);

  // O YouTube devolve os títulos com entidades HTML (&amp;, &#39;...). Aqui viram texto normal.
  const decode = (s) => String(s || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

  const data = await r.json();
  const items = (data.items || [])
    .filter((v) => v.id && v.id.videoId)
    .map((v) => ({ id: v.id.videoId, title: decode(v.snippet.title), channel: decode(v.snippet.channelTitle) }));

  return reply({ items }, 200, { 'Cache-Control': 'public, max-age=21600' });
};

export const config = { path: '/api/videos' };
