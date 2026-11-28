(function () {
  'use strict';

  /* ---------- Utilidades ---------- */
  var feed = document.getElementById('feed');
  var smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function jsonGet(k, fallback) { try { var v = JSON.parse(lsGet(k) || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0; var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function getJSON(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); });
  }
  function qs(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
  function indexOf(el) { return Array.prototype.indexOf.call(feed.children, el); }

  var cfg = { categories: {}, photos: false, youtubeChannels: [], topicWords: [], blockWords: [], youtubeQueries: [], youtubeQueriesPerDay: 6, blockedVideos: [] };
  var cards = [], videos = [];
  var cardBag = [], vidBag = [], lastCat = null, lastVid = null, seq = 0;
  var soundOn = false;

  /* ---------- Vídeos: links, lista, descoberta e vídeos que não abrem ---------- */
  var ID11 = /^[\w-]{11}$/;
  var bad = {};
  jsonGet('pf:bad', []).forEach(function (k) { bad[k] = 1; });

  function yt(id, extra) {
    if (!ID11.test(id)) return null;
    var v = { p: 'youtube', id: id, key: 'youtube:' + id, title: '', channel: '', note: '' };
    if (extra) for (var k in extra) v[k] = extra[k];
    return v;
  }
  function parseVideo(url, extra) {
    var u, m;
    try { u = new URL(url); } catch (e) { return null; }
    var h = u.hostname.replace(/^www\.|^m\./, '');
    if (h === 'youtu.be') return yt(u.pathname.slice(1, 12), extra);
    if (h === 'youtube.com' || h === 'youtube-nocookie.com' || h === 'music.youtube.com') {
      m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/);
      if (m) return yt(m[1], extra);
      var q = u.searchParams.get('v');
      return q ? yt(q, extra) : null;
    }
    var out = null;
    if (/(^|\.)tiktok\.com$/.test(h)) {
      m = u.pathname.match(/\/video\/(\d+)/);
      if (m) out = { p: 'tiktok', id: m[1], key: 'tiktok:' + m[1], title: '', channel: '', note: '' };
    } else if (h === 'instagram.com') {
      m = u.pathname.match(/\/(reel|reels|p)\/([\w-]+)/);
      if (m) out = { p: 'instagram', id: m[2], kind: m[1] === 'p' ? 'p' : 'reel', key: 'instagram:' + m[2], title: '', channel: '', note: '' };
    }
    if (out && extra) for (var k in extra) out[k] = extra[k];
    return out;
  }
  function isBlocked(v) {
    return cfg.blockedVideos.indexOf(v.id) >= 0 || cfg.blockedVideos.indexOf(v.key) >= 0 || !!bad[v.key];
  }
  function addVideos(list) {
    var have = {};
    videos.forEach(function (v) { have[v.key] = 1; });
    var added = 0;
    list.forEach(function (v) {
      if (!v || have[v.key] || isBlocked(v)) return;
      have[v.key] = 1; videos.push(v); added++;
    });
    if (added) vidBag = [];
  }
  function fromYt(x) { return x && x.id ? yt(x.id, { title: String(x.title || ''), channel: String(x.channel || '') }) : null; }
  function markBad(v) {
    bad[v.key] = 1;
    lsSet('pf:bad', JSON.stringify(Object.keys(bad).slice(-400)));
    videos = videos.filter(function (x) { return x.key !== v.key; });
    vidBag = vidBag.filter(function (x) { return x.key !== v.key; });
  }

  /* Vídeos achados na internet só entram se o título parecer português e do tema (palavras em config.json). */
  function okTitle(t) {
    var n = norm(t);
    if (/[ñ¿¡]/.test(t) || /\b(the|your|you|and|with|why|how|los|las|una|del|tu|usted)\b/.test(n)) return false;
    var bw = cfg.blockWords || [], tw = cfg.topicWords || [], i;
    for (i = 0; i < bw.length; i++) if (n.indexOf(norm(bw[i])) >= 0) return false;
    if (!tw.length) return true;
    for (i = 0; i < tw.length; i++) if (n.indexOf(norm(tw[i])) >= 0) return true;
    return false;
  }

  function discover() {
    var cache = jsonGet('pf:yt', null);
    var today = new Date().toISOString().slice(0, 10);
    var old = (cache && cache.items) || [];
    if (old.length) addVideos(old.map(fromYt));
    if (cache && cache.d === today) return;

    var fresh = [];
    var seeds = shuffle(videos.filter(function (v) { return v.seed; })).slice(0, 10).map(function (v) { return v.id; });
    var known = (cfg.youtubeChannels || []).concat(jsonGet('pf:ch', []));
    known = known.filter(function (c, i) { return known.indexOf(c) === i; }).slice(0, 30);

    /* 1) Shorts dos mesmos canais dos vídeos da lista (sem chave, via feed público do YouTube) */
    function viaFeeds() {
      if (!seeds.length && !known.length) return Promise.resolve();
      return fetch('/api/shorts?' + qs({ seeds: seeds.join(','), ch: known.join(',') })).then(function (r) {
        if (!r.ok) throw 0;
        return r.json();
      }).then(function (d) {
        (d.items || []).forEach(function (x) { if (x && x.id && okTitle(x.title)) fresh.push(x); });
        if (d.channels && d.channels.length) lsSet('pf:ch', JSON.stringify(d.channels.slice(0, 40)));
      }).catch(function () {});
    }
    /* 2) Busca por tema (só funciona se existir YOUTUBE_API_KEY no Netlify; sem ela, para em silêncio) */
    function viaSearch() {
      if (ssGet('pf:ytoff') || !cfg.youtubeQueries.length) return Promise.resolve();
      var queries = shuffle(cfg.youtubeQueries.slice()).slice(0, cfg.youtubeQueriesPerDay || 6);
      return queries.reduce(function (p, q) {
        return p.then(function () {
          if (ssGet('pf:ytoff')) return null;
          return fetch('/api/videos?' + qs({ q: q })).then(function (r) {
            if (r.status === 503 || r.status === 404) { ssSet('pf:ytoff', '1'); return null; }
            return r.ok ? r.json() : null;
          }).then(function (d) {
            if (d && d.items) d.items.forEach(function (x) { fresh.push(x); });
          }).catch(function () {});
        });
      }, Promise.resolve());
    }

    viaFeeds().then(viaSearch).then(function () {
      if (!fresh.length) return;
      var seen = {}, all = [];
      fresh.concat(old).forEach(function (x) {
        if (x && x.id && !seen[x.id]) { seen[x.id] = 1; all.push({ id: x.id, title: x.title, channel: x.channel }); }
      });
      lsSet('pf:yt', JSON.stringify({ d: today, items: all.slice(0, 400) }));
      addVideos(fresh.map(fromYt));
    });
  }

  /* ---------- Sorteio sem repetir categoria nem vídeo em seguida ---------- */
  function takeCard() {
    if (!cardBag.length) cardBag = shuffle(cards.slice());
    var idx = 0;
    if (lastCat) for (var j = 0; j < cardBag.length; j++) if (cardBag[j].c !== lastCat) { idx = j; break; }
    var c = cardBag.splice(idx, 1)[0];
    lastCat = c.c;
    return c;
  }
  function takeVideo() {
    if (!vidBag.length) vidBag = shuffle(videos.slice());
    var idx = 0;
    if (lastVid && vidBag.length > 1 && vidBag[0].key === lastVid) idx = 1;
    var v = vidBag.splice(idx, 1)[0];
    lastVid = v.key;
    return v;
  }

  /* ---------- Ilustração de cada card (biblioteca em icons.js) ---------- */
  var ICONS = window.PF_ICONS || {};
  var CAT_ICON = { est: 'mountain', sol: 'moon', psi: 'eye', tra: 'shield', mod: 'bulb', vie: 'qmark', rel: 'chat', exi: 'lighthouse', emo: 'pulse', hab: 'steps', ate: 'bullseye' };
  function illo(c, cls) {
    var d = ICONS[c.ic] || ICONS[CAT_ICON[c.c]] || ICONS.circle || '';
    return '<svg class="' + cls + '" viewBox="0 0 200 200" aria-hidden="true" focusable="false">' + d + '</svg>';
  }

  /* ---------- Fotos por card (opcional: só com "photos": true no config e PEXELS_API_KEY no Netlify) ---------- */
  var photoCache = {}, photosOff = false;
  function getPhotos(q) {
    if (photoCache[q]) return photoCache[q];
    var k = 'pf:ph:' + q, cached = lsGet(k);
    if (cached) {
      try { var l = JSON.parse(cached); if (l && l.length) return (photoCache[q] = Promise.resolve(l)); } catch (e) {}
    }
    if (photosOff) return Promise.resolve(null);
    return (photoCache[q] = fetch('/api/photo?' + qs({ q: q })).then(function (r) {
      if (!r.ok) { if (r.status === 503 || r.status === 404) photosOff = true; return null; }
      return r.json();
    }).then(function (d) {
      var list = d && d.items;
      if (list && list.length) { lsSet(k, JSON.stringify(list.slice(0, 8))); return list; }
      delete photoCache[q];
      return null;
    }).catch(function () { delete photoCache[q]; return null; }));
  }
  function loadPhoto(el) {
    if (!cfg.photos || el._photoReq) return;
    el._photoReq = true;
    var c = el._card;
    if (!c.img) return;
    getPhotos(c.img).then(function (list) {
      if (!list || !list.length) return;
      var p = list[hash(c.id) % list.length];
      if (!p || !/^https:\/\/images\.pexels\.com\//.test(p.src || '')) return;
      var im = new Image();
      im.onload = function () {
        el.style.setProperty('--photo', 'url("' + p.src + '")');
        el.classList.add('has-photo');
        if (p.credit && /^https:\/\/www\.pexels\.com\//.test(p.link || '')) {
          var a = document.createElement('a');
          a.className = 'credit'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.href = p.link;
          a.textContent = 'Foto: ' + p.credit + ' / Pexels';
          el.querySelector('.s1').appendChild(a);
        }
      };
      im.src = p.src;
    });
  }

  /* ---------- Item: card ---------- */
  function go(el) { feed.scrollTo({ top: (indexOf(el) + 1) * feed.clientHeight, behavior: smooth }); }

  function cardEl(c) {
    var cat = cfg.categories[c.c] || { n: '', h: 235 };
    var el = document.createElement('section');
    el.className = 'item card pre'; el.dataset.type = 'card'; el._card = c;
    el.style.setProperty('--h', cat.h);
    el.innerHTML =
      '<div class="rail">' +
        '<article class="slide s1"><div class="photo" aria-hidden="true"></div>' +
          '<div class="art" aria-hidden="true"><div class="art-in">' + illo(c, 'ill') + '</div></div>' +
          '<div class="txt"><p class="chip"><i></i>' + esc(cat.n) + '</p><h2>' + esc(c.t) + '</h2><p class="lead">' + esc(c.i) + '</p></div></article>' +
        '<article class="slide s2"><div class="wm" aria-hidden="true">' + illo(c, 'ill') + '</div>' +
          '<div class="txt"><p class="lab"><span class="bd" aria-hidden="true">' + illo(c, 'ill') + '</span>Na prática</p><p class="prac">' + esc(c.p) + '</p></div></article>' +
        '<article class="slide s3"><div class="wm" aria-hidden="true">' + illo(c, 'ill') + '</div>' +
          '<div class="txt"><p class="lab"><span class="bd" aria-hidden="true">' + illo(c, 'ill') + '</span>Pra levar</p><p class="quote">' + esc(c.f) + '</p>' + (c.s ? '<p class="src">' + esc(c.s) + '</p>' : '') + '</div></article>' +
      '</div>' +
      '<nav class="nav"><span class="dots" aria-hidden="true"><b class="on"></b><b></b><b></b></span><button class="next" type="button">Na prática <span aria-hidden="true">›</span></button></nav>';
    var rail = el.querySelector('.rail'), dots = el.querySelectorAll('.dots b'), btn = el.querySelector('.next');
    var labels = ['Na prática <span aria-hidden="true">›</span>', 'Pra levar <span aria-hidden="true">›</span>', 'Próximo <span aria-hidden="true">↓</span>'], cur = 0, raf = 0;
    function upd() {
      raf = 0;
      var i = Math.max(0, Math.min(2, Math.round(rail.scrollLeft / (rail.clientWidth || 1))));
      if (i === cur) return;
      cur = i;
      for (var n = 0; n < dots.length; n++) dots[n].classList.toggle('on', n === i);
      btn.innerHTML = labels[i];
    }
    rail.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    btn.addEventListener('click', function () {
      if (cur < 2) rail.scrollBy({ left: rail.clientWidth, behavior: smooth }); else go(el);
    });
    return el;
  }

  /* ---------- Item: vídeo ---------- */
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  var ICON_SOUND =
    '<svg class="off-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>' +
    '<svg class="on-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';

  function embedUrl(v) {
    if (v.p === 'youtube') {
      var o = { autoplay: 1, mute: 1, loop: 1, playlist: v.id, controls: 0, playsinline: 1, rel: 0, modestbranding: 1, fs: 0, iv_load_policy: 3, disablekb: 1, enablejsapi: 1, hl: 'pt-BR', cc_lang_pref: 'pt' };
      if (/^https?:/.test(location.origin)) o.origin = location.origin;
      return 'https://www.youtube-nocookie.com/embed/' + v.id + '?' + qs(o);
    }
    if (v.p === 'tiktok') return 'https://www.tiktok.com/embed/v2/' + v.id + '?lang=pt-BR';
    return 'https://www.instagram.com/' + v.kind + '/' + v.id + '/embed/';
  }
  var PLAT = { youtube: 'YouTube Shorts', tiktok: 'TikTok', instagram: 'Instagram' };

  function videoEl(v) {
    var el = document.createElement('section');
    el.className = 'item video'; el.dataset.type = 'video'; el._video = v; el._state = -1;
    var isYT = v.p === 'youtube';
    el.innerHTML =
      '<div class="poster"><span class="spin"></span></div><div class="stage"></div>' +
      '<button class="shield" type="button" aria-label="' + (isYT ? 'Tocar ou pausar o vídeo' : 'Interagir com o vídeo') + '"></button>' +
      '<div class="pp" aria-hidden="true"></div>' +
      '<div class="verr" hidden><p class="t">Esse vídeo não abre aqui.</p><p class="s">Passando pro próximo…</p></div>' +
      '<div class="vmeta"><p class="vtitle"></p><p class="vsub"><span class="tag"></span><span class="by"></span></p></div>' +
      (isYT ? '<button class="vbtn" type="button" aria-pressed="false" aria-label="Ligar ou desligar o som">' + ICON_SOUND + '</button>'
            : '<button class="vscroll" type="button" hidden>Voltar a rolar</button>') +
      '<div class="bar" aria-hidden="true"><i></i></div>';
    el.querySelector('.vtitle').textContent = v.title || v.note || '';
    el.querySelector('.tag').textContent = PLAT[v.p];
    el.querySelector('.by').textContent = v.channel || '';
    el._bar = el.querySelector('.bar i');
    var shield = el.querySelector('.shield');
    if (isYT) {
      shield.addEventListener('click', function () {
        if (!el._frame) return;
        if (el._state === 1) { cmd(el, 'pauseVideo'); flash(el, ICON_PAUSE); }
        else { cmd(el, 'playVideo'); flash(el, ICON_PLAY); }
      });
      el.querySelector('.vbtn').addEventListener('click', function () {
        soundOn = !soundOn;
        syncSound();
        if (el._frame) { cmd(el, soundOn ? 'unMute' : 'mute'); if (soundOn) cmd(el, 'setVolume', [100]); }
      });
    } else {
      var back = el.querySelector('.vscroll');
      shield.addEventListener('click', function () { shield.classList.add('off'); back.hidden = false; });
      back.addEventListener('click', function () { shield.classList.remove('off'); back.hidden = true; });
    }
    return el;
  }
  function syncSound() {
    var bs = feed.querySelectorAll('.vbtn');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  }
  function flash(el, icon) {
    var pp = el.querySelector('.pp');
    pp.innerHTML = icon; pp.classList.add('show');
    clearTimeout(el._ppT);
    el._ppT = setTimeout(function () { pp.classList.remove('show'); }, 600);
  }
  function cmd(el, func, args) {
    try { el._frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) {}
  }
  function hidePoster(el) { el.classList.add('ready'); }

  function mount(el) {
    if (el._frame || el.classList.contains('failed')) return;
    var v = el._video, f = document.createElement('iframe');
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    f.setAttribute('title', 'Vídeo: ' + (v.title || v.note || PLAT[v.p]));
    f.addEventListener('load', function () {
      if (v.p === 'youtube') {
        var hs = function () { try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (e) {} };
        hs(); setTimeout(hs, 600); setTimeout(hs, 1800);
        el._posterT = setTimeout(function () { hidePoster(el); }, 2500);
      } else {
        hidePoster(el);
      }
    });
    f.src = embedUrl(v);
    el._frame = f;
    el.classList.add('mounted');
    el.querySelector('.stage').appendChild(f);
  }
  function unmount(el) {
    if (!el._frame) return;
    clearTimeout(el._posterT);
    el._frame.remove(); el._frame = null; el._state = -1; el._dur = 0;
    el.classList.remove('ready', 'mounted');
    if (el._bar) el._bar.style.transform = '';
  }
  function failed(el, code) {
    var v = el._video;
    if (code === 100 || code === 101 || code === 150 || code === 2) markBad(v);
    unmount(el);
    el.classList.add('failed');
    el.querySelector('.verr').hidden = false;
    clearTimeout(el._skipT);
    if (el._act) el._skipT = setTimeout(function () { if (el._act) go(el); }, 1600);
  }
  function frameOwner(win) {
    var vs = feed.querySelectorAll('.video');
    for (var i = 0; i < vs.length; i++) if (vs[i]._frame && vs[i]._frame.contentWindow === win) return vs[i];
    return null;
  }
  window.addEventListener('message', function (e) {
    if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
    var d = e.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (x) { return; } }
    if (!d || typeof d !== 'object') return;
    var el = frameOwner(e.source);
    if (!el) return;
    if (d.event === 'onError') { failed(el, Number(d.info)); return; }
    var st = null, info = d.info;
    if (d.event === 'onStateChange') st = info;
    else if ((d.event === 'infoDelivery' || d.event === 'initialDelivery') && info && typeof info === 'object') {
      if (typeof info.playerState === 'number') st = info.playerState;
      if (typeof info.duration === 'number' && info.duration > 0) el._dur = info.duration;
      if (typeof info.currentTime === 'number' && el._dur && el._bar) el._bar.style.transform = 'scaleX(' + Math.min(1, info.currentTime / el._dur).toFixed(4) + ')';
    }
    if (typeof st !== 'number') return;
    el._state = st;
    if (st === 1) {
      hidePoster(el);
      if (soundOn && !el._unmuted) { el._unmuted = true; cmd(el, 'unMute'); cmd(el, 'setVolume', [100]); }
    }
  });

  /* ---------- Observadores: carregar perto, tocar só o que está na tela ---------- */
  var ioNear = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting && en.target.dataset.type === 'card') loadPhoto(en.target);
    });
  }, { root: feed, rootMargin: '150% 0px', threshold: 0 });

  var ioActive = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var el = en.target, r = en.intersectionRatio;
      if (el.dataset.type === 'card') {
        if (r >= 0.6) el.classList.remove('pre');
        else if (r < 0.2) el.classList.add('pre');
        return;
      }
      el._act = r >= 0.6;
      if (r >= 0.6) mount(el);
      else if (r < 0.2) unmount(el);
    });
  }, { root: feed, threshold: [0, 0.2, 0.6] });

  function watch(el) { ioNear.observe(el); ioActive.observe(el); }

  /* ---------- Feed sem fim: um card, um vídeo, um card... ---------- */
  function appendItems(n) {
    var frag = document.createDocumentFragment();
    for (var k = 0; k < n; k++) {
      var wantVideo = (seq % 2 === 1) && videos.length > 0;
      seq++;
      var el = wantVideo ? videoEl(takeVideo()) : cardEl(takeCard());
      frag.appendChild(el);
      watch(el);
    }
    feed.appendChild(frag);
    syncSound();
  }
  function prune(k) {
    var h = feed.clientHeight, target = feed.scrollTop - k * h;
    feed.style.scrollSnapType = 'none';
    for (var i = 0; i < k; i++) {
      var el = feed.firstElementChild;
      if (!el) break;
      ioNear.unobserve(el); ioActive.unobserve(el);
      if (el._frame) unmount(el);
      feed.removeChild(el);
    }
    feed.scrollTop = Math.max(0, target);
    requestAnimationFrame(function () { feed.style.scrollSnapType = ''; });
  }
  var ticking = false, pruneT = 0;
  feed.addEventListener('scroll', function () {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var h = feed.clientHeight || 1, idx = Math.round(feed.scrollTop / h), n = feed.children.length;
        if (idx >= n - 6) appendItems(10);
      });
    }
    clearTimeout(pruneT);
    pruneT = setTimeout(function () {
      var h = feed.clientHeight || 1, idx = Math.round(feed.scrollTop / h);
      if (feed.children.length > 90 && idx > 45) prune(30);
    }, 220);
  }, { passive: true });

  /* ---------- Dica de primeira vez (some na primeira rolagem) ---------- */
  function showHint() {
    if (lsGet('pf:hint') === '1') return;
    var h = document.createElement('div');
    h.className = 'hint'; h.setAttribute('aria-hidden', 'true');
    h.innerHTML = '<span>role pra cima</span><svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg>';
    document.body.appendChild(h);
    function done(saw) {
      feed.removeEventListener('scroll', onScroll);
      h.classList.add('gone');
      setTimeout(function () { h.remove(); }, 500);
      if (saw) lsSet('pf:hint', '1');
    }
    function onScroll() { if (feed.scrollTop > 40) done(true); }
    feed.addEventListener('scroll', onScroll, { passive: true });
    setTimeout(function () { done(false); }, 9000);
  }

  /* ---------- Teclado e aba em segundo plano ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var h = feed.clientHeight, i = Math.round(feed.scrollTop / h), it = feed.children[i], k = e.key;
    if (k === 'ArrowDown' || k === 'PageDown') { e.preventDefault(); feed.scrollTo({ top: (i + 1) * h, behavior: smooth }); }
    else if (k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); feed.scrollTo({ top: Math.max(0, (i - 1) * h), behavior: smooth }); }
    else if ((k === 'ArrowRight' || k === 'ArrowLeft') && it) {
      var r = it.querySelector('.rail');
      if (r) { e.preventDefault(); r.scrollBy({ left: (k === 'ArrowRight' ? 1 : -1) * r.clientWidth, behavior: smooth }); }
    }
  });
  document.addEventListener('visibilitychange', function () {
    var vs = feed.querySelectorAll('.video');
    for (var i = 0; i < vs.length; i++) {
      if (document.hidden) unmount(vs[i]);
      else {
        var r = vs[i].getBoundingClientRect(), vh = feed.clientHeight;
        if (r.top > -vh * 0.4 && r.top < vh * 0.4) mount(vs[i]);
      }
    }
  });

  /* ---------- Início ---------- */
  Promise.all([
    getJSON('content/config.json'),
    getJSON('content/cards.json'),
    getJSON('content/videos.json').catch(function () { return []; })
  ]).then(function (r) {
    for (var k in r[0]) cfg[k] = r[0][k];
    cfg.blockedVideos = cfg.blockedVideos || [];
    cards = r[1].filter(function (c) { return c && c.id && c.t && c.i && c.p && c.f; });
    if (!cards.length) throw new Error('sem cards');
    addVideos((r[2] || []).map(function (e) { return e && e.url ? parseVideo(e.url, { note: String(e.note || ''), seed: true }) : null; }));
    feed.textContent = '';
    appendItems(12);
    showHint();
    discover();
  }).catch(function () {
    var b = document.getElementById('boot');
    if (b) b.textContent = 'Não consegui carregar o conteúdo. Confira a internet e abra de novo.';
  });
})();
