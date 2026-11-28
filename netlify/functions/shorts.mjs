// Descobre Shorts novos SEM chave de API, pelos feeds públicos (RSS) do YouTube.
// Recebe vídeos "semente" (já conhecidos e em português) e/ou IDs de canais, descobre o canal de cada semente
// e devolve os Shorts mais recentes desses canais. Qualquer falha devolve lista vazia: o app segue com videos.json.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const ID11 = /^[\w-]{11}$/;
const CH = /^UC[\w-]{22}$/;

const reply = (body, status, extra) => new Response(JSON.stringify(body), {
  status: status || 200,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...(extra || {}) }
});

const grab = (url, ms) => {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return fetch(url, { headers: HEADERS, signal: c.signal }).finally(() => clearTimeout(t));
};

const decode = (s) => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Memória da função (vale enquanto ela estiver "quente"): evita buscar de novo o canal de uma semente.
const chOfVideo = new Map();
const feedCache = new Map();

async function channelOf(videoId) {
  if (chOfVideo.has(videoId)) return chOfVideo.get(videoId);
  let out = null;
  try {
    const r = await grab('https://www.youtube.com/watch?v=' + videoId, 4000);
    if (r.ok) {
      const html = await r.text();
      const m = html.match(/<meta itemprop="(?:channelId|identifier)" content="(UC[\w-]{22})"/)
        || html.match(/"channelId":"(UC[\w-]{22})"/)
        || html.match(/youtube\.com\/channel\/(UC[\w-]{22})/);
      if (m) out = m[1];
    }
  } catch (e) { out = null; }
  if (out) chOfVideo.set(videoId, out);
  return out;
}

function parseFeed(xml) {
  const items = [];
  const feedAuthor = (xml.match(/<author>\s*<name>([^<]*)<\/name>/) || [])[1] || '';
  const re = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml))) {
    const e = m[1];
    const id = (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
    const title = (e.match(/<title>([^<]*)<\/title>/) || [])[1];
    const author = (e.match(/<author>\s*<name>([^<]*)<\/name>/) || [])[1] || feedAuthor;
    if (id && title) items.push({ id, title: decode(title), channel: decode(author) });
  }
  return items;
}

// "UUSH" + o resto do ID do canal é a lista de Shorts daquele canal.
async function shortsOf(ch) {
  const hit = feedCache.get(ch);
  if (hit && Date.now() - hit.t < 3 * 3600 * 1000) return hit.items;
  let items = [];
  try {
    const r = await grab('https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH' + ch.slice(2), 4500);
    if (r.ok) items = parseFeed(await r.text());
  } catch (e) { items = []; }
  if (items.length) feedCache.set(ch, { t: Date.now(), items });
  return items;
}

export default async (req) => {
  const p = new URL(req.url).searchParams;
  const seeds = (p.get('seeds') || '').split(',').filter((x) => ID11.test(x)).slice(0, 10);
  const known = (p.get('ch') || '').split(',').filter((x) => CH.test(x)).slice(0, 30);
  if (!seeds.length && !known.length) return reply({ error: 'sem_origem' }, 400);

  const found = (await Promise.all(seeds.map(channelOf))).filter(Boolean);
  const channels = [...new Set(known.concat(found))].slice(0, 30);
  const lists = await Promise.all(channels.map(shortsOf));

  const seen = new Set();
  const items = [];
  lists.forEach((l) => l.forEach((x) => { if (!seen.has(x.id)) { seen.add(x.id); items.push(x); } }));

  return reply({ items: items.slice(0, 450), channels }, 200, { 'Cache-Control': 'public, max-age=3600' });
};

export const config = { path: '/api/shorts' };
