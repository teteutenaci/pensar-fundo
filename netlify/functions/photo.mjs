// Busca fotos no Pexels pelo tema do card. A chave fica na variável PEXELS_API_KEY (Netlify), nunca no navegador.
const headers = (extra) => ({ 'Content-Type': 'application/json; charset=utf-8', ...extra });
const reply = (body, status, extra) => new Response(JSON.stringify(body), { status: status || 200, headers: headers(extra) });

export default async (req) => {
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 80);
  if (!q) return reply({ error: 'sem_busca' }, 400);
  const key = process.env.PEXELS_API_KEY;
  if (!key) return reply({ error: 'sem_chave' }, 503);

  const api = 'https://api.pexels.com/v1/search?' + new URLSearchParams({
    query: q, per_page: '8', orientation: 'portrait', size: 'medium', locale: 'en-US'
  });
  let r;
  try { r = await fetch(api, { headers: { Authorization: key } }); }
  catch (e) { return reply({ error: 'falha_rede' }, 502); }
  if (!r.ok) return reply({ error: 'pexels_' + r.status }, 502);

  const data = await r.json();
  const items = (data.photos || []).map((p) => ({
    src: (p.src && (p.src.large2x || p.src.large)) || '',
    credit: p.photographer || '',
    link: p.url || ''
  })).filter((p) => p.src);

  return reply({ items }, 200, { 'Cache-Control': 'public, max-age=86400' });
};

export const config = { path: '/api/photo' };
