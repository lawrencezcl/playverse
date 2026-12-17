/* ============ PLAYVERSE — app logic (v2, R-01~R-11) ============ */
(function () {
  'use strict';

  var GAMES = (window.GAMES_DATA || []);   // CORE: premium playable (first paint)
  var ALL = GAMES.slice();                 // working set, grows as tail chunks load
  var PAGE_SIZE = 30;

  // ---- event dictionary (R-06): 19 events (v1.4 adds shot_view). Keys are stable contract.
  // Field contract: game_id / keyword / duration_sec / mode / embed / end_reason.
  // Metrics: 承接率 = (play_start + redirect_go) / game_click  (redirect_go fires on
  // entering the handoff page = still on-site; external_jump = actually leaving).
  var EVENTS = {
    page_view: '页面加载完成', game_expose: '卡片进入视口', game_click: '点击开始游戏/试玩按钮',
    search: '搜索提交', filter_change: '筛选/排序变更', game_detail_view: '打开详情弹窗',
    shot_view: '打开封面大图',
    play_start: '站内 iframe 试玩开始', play_end: '试玩结束',
    redirect_go: '进入中转页(站内承接)', external_jump: '中转页点继续前往(跳走)',
    favorite_add: '收藏', favorite_remove: '取消收藏', recent_play: '写入最近游玩',
    ad_expose: '广告位进入视口', ad_click: '广告点击', outbound_click: '外链点击',
    game_report_dead: '用户标记打不开', error: 'JS错误/iframe超时'
  };
  // events must never be time-deduped: they represent real user intents / metric denominators
  var NO_DEDUP = { game_click: 1, play_start: 1, redirect_go: 1, external_jump: 1, game_expose: 1 };

  // ci = index into the .cat-card.ci-N CSS rules (v1.7 FIX-01: no inline style)
  var CAT_META = {
    '动作冒险': { icon: '🗡️', color: '#ff4d8d', ci: 0 },
    '解谜益智': { icon: '🧩', color: '#7c5cff', ci: 1 },
    '策略战棋': { icon: '♟️', color: '#ffcb45', ci: 2 },
    '角色扮演': { icon: '🐉', color: '#ff7a45', ci: 3 },
    '射击':     { icon: '🔫', color: '#ef4e4e', ci: 4 },
    '竞速体育': { icon: '🏎️', color: '#00c2ff', ci: 5 },
    '休闲街机': { icon: '🕹️', color: '#00e0c6', ci: 6 },
    '模拟经营': { icon: '🏗️', color: '#8bd450', ci: 7 },
    '3D':       { icon: '🧊', color: '#5b8cff', ci: 8 },
    '多人在线': { icon: '🌐', color: '#c56cff', ci: 9 },
    '儿童教育': { icon: '🎓', color: '#ff9ec4', ci: 10 },
    '其他':     { icon: '🎲', color: '#8b93b5', ci: 11 }
  };

  // ============ Storage (R-02 / R-06): namespace pv_favs / pv_recent, memory fallback ============
  var Storage = (function () {
    var mem = {};           // in-memory fallback for private mode / quota errors
    var available = true;
    try {
      var k = '__pv_test__';
      localStorage.setItem(k, '1'); localStorage.removeItem(k);
    } catch (e) { available = false; }
    return {
      available: function () { return available; },
      get: function (key, fallback) {
        try {
          var raw = available ? localStorage.getItem(key) : mem[key];
          if (raw == null) return fallback;
          var v = JSON.parse(raw);
          return v == null ? fallback : v;
        } catch (e) { return fallback; }
      },
      set: function (key, val) {
        var raw = JSON.stringify(val);
        try {
          if (available) localStorage.setItem(key, raw);
          else mem[key] = raw;
        } catch (e) {
          // quota exceeded -> drop oldest is handled by caller; fall back to memory
          available = false; mem[key] = raw;
        }
      }
    };
  })();

  // ============ Tracker (R-06): 16 events, queue, flush @10 / 30s / pagehide ============
  var Tracker = (function () {
    var Q_KEY = 'pv_tracker_q';
    var queue = Storage.get(Q_KEY, []);
    var uid = Storage.get('pv_uid', '');
    if (!uid) { uid = 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); Storage.set('pv_uid', uid); }
    var sid = 's-' + Date.now().toString(36);
    var ENDPOINT = '/api/collect'; // Pages Function -> D1 (functions/api/collect.js); '' => localStorage only
    var lastDedup = {};
    var flushedOnce = {};

    // Automatic-session tag (口径). E2E, screenshot scripts and crawlers drive a
    // real browser and DO write rows into D1 — they are not blocked by the
    // beacon stub in tests/e2e.js once a live run or an ad-hoc Playwright script
    // is pointed at the domain. Measured 2026-12-14: one scripted session alone
    // logged 3,544 game_expose rows, 63% of the whole events table, which turns
    // "visitors" into a number that describes the operator's own tooling.
    // navigator.webdriver is the primary check on purpose: modern headless Chrome
    // sends a normal Chrome UA, so a UA test alone would miss exactly the runs
    // that matter. Any doubt resolves to "human" — never drop real data on a guess.
    var BOT = (function () {
      try {
        if (navigator.webdriver) return 'webdriver';
        if (/HeadlessChrome|Playwright|Puppeteer|Lighthouse|PhantomJS/i.test(navigator.userAgent || '')) return 'headless';
        if (/[?&]src=(?:e2e|selftest)(?:&|$)/.test(location.search)) return 'selftest';
      } catch (e) { /* no navigator / locked-down browser -> treat as human */ }
      return '';
    })();

    // Acquisition attribution. The collector already stores the Referer header,
    // but a referer says nothing about a shared link, a QR code or a social post
    // — and "where do visitors come from" is the one question the funnel cannot
    // answer without campaign tags. First touch is kept for the life of the
    // device so a returning visitor can still be credited to the channel that
    // brought them in; last touch is overwritten on every tagged visit.
    var ATTRIB = (function () {
      var KEYS = ['utm_source', 'utm_medium', 'utm_campaign'];
      function read() {
        var out = {};
        try {
          var q = new URLSearchParams(location.search);
          KEYS.forEach(function (k) { var v = q.get(k); if (v) out[k] = String(v).slice(0, 48); });
        } catch (e) { return null; }
        return Object.keys(out).length ? out : null;
      }
      var cur = read();
      var first = Storage.get('pv_first_touch', null);
      if (cur) {
        if (!first) Storage.set('pv_first_touch', cur);
        Storage.set('pv_last_touch', cur);
      }
      return { first: first || cur, last: cur };
    })();

    function push(name, props) {
      if (!EVENTS[name]) return;
      var now = Date.now();
      // Time-window dedup only for noisy repeat events (view/expose spam).
      // Metric-defining events (game_click / play_start / redirect_go /
      // external_jump) must NOT be deduped: two separate plays = two clicks.
      if (!NO_DEDUP[name]) {
        var dedupKey = name + '|' + ((props && (props.game_id || props.g)) || '') + '|' + ((props && (props.keyword || props.q)) || '');
        if (now - (lastDedup[dedupKey] || 0) < 1500) return;
        lastDedup[dedupKey] = now;
      }
      var ev = { e: name, ts: now, uid: uid, sid: sid };
      if (BOT) ev.bot = BOT;   // lands in D1 `extra` via collect.js (not a promoted column)
      if (ATTRIB.last) {
        ev.utm_source = ATTRIB.last.utm_source || '';
        ev.utm_medium = ATTRIB.last.utm_medium || '';
        ev.utm_campaign = ATTRIB.last.utm_campaign || '';
      }
      if (ATTRIB.first && ATTRIB.first.utm_source) ev.first_source = ATTRIB.first.utm_source;
      if (props) for (var k in props) if (props.hasOwnProperty(k)) ev[k] = props[k];
      queue.push(ev);
      if (queue.length > 200) queue = queue.slice(-200);
      Storage.set(Q_KEY, queue);
      if (queue.length >= 10) flush();
    }
    function flush() {
      if (!queue.length) return;
      var batch = queue.slice(); queue = []; Storage.set(Q_KEY, queue);
      // Always keep the rolling local log first: exportCSV() reads it, and it is
      // the fallback when the collector is unreachable (offline / blocker / 5xx).
      var log = Storage.get('pv_tracker_log', []);
      log = log.concat(batch); if (log.length > 1000) log = log.slice(-1000);
      Storage.set('pv_tracker_log', log);
      if (!ENDPOINT) return;
      try {
        var payload = JSON.stringify({
          events: batch,
          ctx: { path: location.pathname + location.hash }
        });
        if (navigator.sendBeacon) {
          // string body goes out as text/plain — same-origin, so no preflight
          if (navigator.sendBeacon(ENDPOINT, payload)) return;
        }
        fetch(ENDPOINT, { method: 'POST', body: payload, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(function () {});
      } catch (e) { /* local log already persisted above */ }
    }
    function exportCSV() {
      var log = Storage.get('pv_tracker_log', []);
      if (!log.length) return '';
      var keys = ['e', 'ts', 'uid', 'sid', 'game_id', 'keyword', 'duration_sec', 'mode',
                  'embed', 'end_reason', 'slot', 'entry', 'category', 'result_count',
                  'target', 'reason', 'type', 'message',
                  'utm_source', 'utm_medium', 'utm_campaign', 'first_source'];
      var lines = [keys.join(',')];
      log.forEach(function (ev) {
        lines.push(keys.map(function (k) {
          var v = ev[k] == null ? '' : String(ev[k]);
          return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        }).join(','));
      });
      return lines.join('\n');
    }
    setInterval(function () { if (queue.length) flush(); }, 30000);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
    return { push: push, flush: flush, exportCSV: exportCSV, events: EVENTS };
  })();
  // Debug handle: lets QA force a flush and inspect the queue / collector endpoint.
  window.__pvTracker = Tracker;

  // ============ Favorites + History (R-02): pv_favs / pv_recent ============
  // pv_favs: hard cap 200 -> REJECT new writes + toast (protects explicit intent)
  // pv_recent: cap 50 -> LRU (re-visited game moves to front, oldest dropped)
  var FavHist = (function () {
    var FAV_KEY = 'pv_favs', HIST_KEY = 'pv_recent';
    var FAV_MAX = 200, HIST_MAX = 50;
    function favs() { return Storage.get(FAV_KEY, []); }
    function hist() { return Storage.get(HIST_KEY, []); }
    function hasFav(id) { return favs().indexOf(id) !== -1; }
    function isFull() { return favs().length >= FAV_MAX; }
    function toggleFav(id) {
      var list = favs(), i = list.indexOf(id), added;
      if (i !== -1) { list.splice(i, 1); added = false; }
      else {
        if (list.length >= FAV_MAX) return 'full';   // reject, do not evict
        list.push(id); added = true;
      }
      Storage.set(FAV_KEY, list);
      Tracker.push(added ? 'favorite_add' : 'favorite_remove', { game_id: id });
      return added;
    }
    function addHistory(id) {
      // LRU: drop existing then unshift to front
      var list = hist().filter(function (x) { return x.id !== id; });
      list.unshift({ id: id, at: Date.now() });
      if (list.length > HIST_MAX) list = list.slice(0, HIST_MAX);
      Storage.set(HIST_KEY, list);
      Tracker.push('recent_play', { game_id: id });
    }
    function clearHistory() { Storage.set(HIST_KEY, []); }
    function byId(id) { return ALL.find(function (g) { return g.id === id; }); }
    return { favs: favs, hist: hist, hasFav: hasFav, isFull: isFull, toggleFav: toggleFav,
             addHistory: addHistory, clearHistory: clearHistory, byId: byId };
  })();

  // ============ helpers ============
  function hashStr(s) { var h = 0, i; for (i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i); h |= 0; } return Math.abs(h); }
  var GRADS = [
    ['#7c5cff', '#ff4d8d'], ['#00e0c6', '#0077b6'], ['#ffcb45', '#ff6b35'],
    ['#5b8cff', '#00e0c6'], ['#ff4d8d', '#7c5cff'], ['#8bd450', '#00a86b'],
    ['#ff7a45', '#ffcb45'], ['#c56cff', '#5b8cff']
  ];
  function catColor(cat) { return (CAT_META[cat] || CAT_META['其他']).color; }
  function catIcon(cat) { return (CAT_META[cat] || CAT_META['其他']).icon; }
  // v1.7 FIX-01: colours live in CSS classes (.cov-fallback.g0…g7 /
  // .cat-card.ci-0…ci-11) instead of inline style="" — the old markup forced
  // CSP style-src 'unsafe-inline' for the whole site.
  function fallbackClass(g) { return 'g' + (hashStr(g.name) % GRADS.length); }
  function catClass(cat) { return 'ci-' + (CAT_META[cat] || CAT_META['其他']).ci; }
  function initials(name) { var w = name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5 ]/g, ' ').trim().split(/\s+/); return (w[0] || name).slice(0, 2).toUpperCase(); }
  function hasCover(g) { return !!g.cover; }

  // XSS-safe: escape & first, then the rest (R-11 / security)
  function escapeAttr(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  // URL protocol whitelist: only http/https (security)
  function safeUrl(u) {
    try { var p = new URL(u, location.href); return (p.protocol === 'http:' || p.protocol === 'https:') ? p.href : ''; }
    catch (e) { return ''; }
  }
  function stars(n) { if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'; return String(n || 0); }

  function designedFace(g) {
    return '<div class="cov-design-inner">' +
      '<span class="cov-glyph">' + catIcon(g.category) + '</span>' +
      '<span class="cov-initials">' + escapeAttr(initials(g.name)) + '</span>' +
      '<span class="cov-shine"></span></div>';
  }
  // eager=true (FEAT-06): above-the-fold quick-rail covers should not be lazy —
  // they are the LCP candidates on a phone. Default stays lazy.
  function imgTag(g, eager) {
    var load = eager
      ? 'loading="eager" fetchpriority="high" decoding="async"'
      : 'loading="lazy" decoding="async"';
    if (hasCover(g)) {
      return '<img src="assets/covers/' + escapeAttr(g.cover) + '" alt="' + escapeAttr(g.name) + '" ' + load +
        ' width="480" height="270" data-cover="1" />' +
        '<div class="cov-fallback cov-designed ' + fallbackClass(g) + ' is-hidden">' + designedFace(g) + '</div>';
    }
    return '<div class="cov-fallback cov-designed ' + fallbackClass(g) + '">' + designedFace(g) + '</div>';
  }
  // bind img error handlers (CSP-friendly, no inline onerror, no inline style)
  function bindCoverErrors(root) {
    root && root.querySelectorAll('img[data-cover]').forEach(function (img) {
      if (img.__bound) return; img.__bound = true;
      img.addEventListener('error', function () {
        this.classList.add('is-gone');
        if (this.nextElementSibling) this.nextElementSibling.classList.remove('is-hidden');
      });
    });
  }

  // ---- state ----
  var state = { cat: '全部', engine: '全部', sort: 'stars', playableOnly: false, query: '', shown: PAGE_SIZE };
  var el = function (id) { return document.getElementById(id); };

  function filtered() {
    var q = state.query.trim().toLowerCase();
    var out = ALL.filter(function (g) {
      if (state.cat !== '全部' && g.category !== state.cat) return false;
      if (state.engine !== '全部' && g.engine !== state.engine) return false;
      if (state.playableOnly && !g.playUrl) return false;
      if (q) {
        var blob = (g.name + ' ' + g.fullName + ' ' + (g.desc || '') + ' ' + g.category + ' ' + g.engine + ' ' + (g.topics || []).join(' ')).toLowerCase();
        if (blob.indexOf(q) === -1) return false;
      }
      return true;
    });
    if (state.sort === 'stars') out.sort(function (a, b) { return (b.stars || 0) - (a.stars || 0); });
    else if (state.sort === 'updated') out.sort(function (a, b) { return (b.updated || '').localeCompare(a.updated || ''); });
    else if (state.sort === 'name') out.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (state.sort === 'random') out.sort(function () { return Math.random() - 0.5; });
    return out;
  }

  function favHeart(g) {
    var on = FavHist.hasFav(g.id);
    return '<button class="card-fav' + (on ? ' on' : '') + '" data-fav="' + g.id + '" title="' + (on ? '取消收藏' : '收藏') + '">' + (on ? '❤️' : '🤍') + '</button>';
  }

  function cardHTML(g) {
    var badge = g.playUrl ? '<span class="play-badge">▶ 可玩</span>' : '';
    // NOTE: the old card printed `curated_desc`, which is template-assembled from
    // GitHub topics ("《X》是一款围绕「a、b、c」主题...") -- credible in bulk, but on a
    // shop card it reads like machine output and eats a third of the artwork.
    // Cards now carry name + taxonomy only; the long copy lives in the modal.
    var eng = g.engine ? '<span class="card-eng">' + escapeAttr(g.engine) + '</span>' : '';
    // ⤢ opens the full-frame screenshot. Covers are 16:9 real gameplay captures
    // that the card crops to 1.5:1, so most of the frame is invisible in the grid.
    var zoom = hasCover(g) ? '<button class="card-zoom" data-zoom="' + g.id + '" title="看大图" aria-label="看大图">⤢</button>' : '';
    return '<article class="game-card" data-id="' + g.id + '">' +
      '<div class="card-cover">' + imgTag(g) +
      '<span class="cover-badge">★ ' + stars(g.stars) + '</span>' + badge + favHeart(g) + zoom + '</div>' +
      '<div class="card-body">' +
      '<div class="card-title">' + escapeAttr(g.name) + '</div>' +
      '<div class="card-foot"><span class="card-cat">' + escapeAttr(g.category) + '</span>' + eng + '</div>' +
      '</div></article>';
  }

  function renderGrid() {
    var list = filtered(), grid = el('gameGrid'), slice = list.slice(0, state.shown);
    if (!slice.length) {
      grid.innerHTML = '<div class="empty"><h3>没有找到匹配的游戏</h3><p>换个关键词或筛选条件试试看～</p></div>';
    } else {
      var html = slice.map(cardHTML);
      // R-03: insert feed ad slot after 6th card
      if (html.length > 6) html.splice(6, 0, '<div class="ad-slot ad-slot-feed" data-slot="feed"></div>');
      grid.innerHTML = html.join('');
    }
    bindCoverErrors(grid);
    // Unfiltered view states the real catalogue size up front (the rest streams in
    // as you scroll); a filtered view states exactly what matched.
    var unfiltered = state.cat === '全部' && state.engine === '全部' && !state.query.trim() && !state.playableOnly;
    el('resultCount').textContent = (unfiltered ? (window.__TOTAL__ || list.length) : list.length).toLocaleString();
    var lbl = [];
    if (state.cat !== '全部') lbl.push(state.cat);
    if (state.engine !== '全部') lbl.push(state.engine);
    if (state.playableOnly) lbl.push('仅可玩');
    el('activeFilterLabel').textContent = lbl.length ? '筛选：' + lbl.join(' · ') : '';
    el('loadMore').style.display = state.shown < list.length ? 'inline-block' : 'none';
    grid.querySelectorAll('.game-card').forEach(function (c) {
      c.addEventListener('click', function (e) {
        if (e.target.closest('.card-fav') || e.target.closest('.card-zoom')) return;
        openModal(+c.dataset.id);
      });
    });
    grid.querySelectorAll('.card-zoom').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        Shot.open(+b.dataset.zoom);
      });
    });
    grid.querySelectorAll('.card-fav').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var added = FavHist.toggleFav(+b.dataset.fav);
        if (added === 'full') { toast('收藏夹已满（200 款），先清理一些再收藏吧'); return; }
        b.classList.toggle('on', added); b.textContent = added ? '❤️' : '🤍';
        toast(added ? '❤️ 已收藏' : '已取消收藏');
        updateFavCount();
      });
    });
    exposeCards(grid);
    AdSlots.renderFeed();
  }

  // R-06: game_expose — funnel entry. Fires once per card when it scrolls into view.
  var exposeIO = null;
  function exposeCards(root) {
    var cards = root.querySelectorAll('.game-card:not([data-exposed])');
    if (!cards.length) return;
    if (!('IntersectionObserver' in window)) {
      cards.forEach(function (c) { c.dataset.exposed = '1'; });
      return;
    }
    if (!exposeIO) {
      exposeIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var c = en.target; exposeIO.unobserve(c);
          if (c.dataset.exposed) return;
          c.dataset.exposed = '1';
          var g = FavHist.byId(+c.dataset.id);
          Tracker.push('game_expose', { game_id: +c.dataset.id, category: g ? g.category : '', list_type: 'grid' });
        });
      }, { threshold: 0.01, rootMargin: '120px 0px' });
    }
    cards.forEach(function (c) { exposeIO.observe(c); });
  }

  // ============ AdSlots (R-03): fallback when disabled, IntersectionObserver push once ============
  var AdSlots = (function () {
    var cfg = null;
    var observed = new WeakSet();
    function load(cb) {
      fetch('data/ads.json').then(function (r) { return r.json(); }).then(function (j) { cfg = j; cb && cb(); }).catch(function () { cfg = null; cb && cb(); });
    }
    function fallbackHTML(slot) {
      var f = (cfg && cfg.slots && cfg.slots[slot] && cfg.slots[slot].fallback) || {};
      return '<a class="ad-fallback" href="' + (f.link || '#explore') + '">' +
        '<span class="ad-label">推广</span><b>' + escapeAttr(f.title || '发现好游戏') + '</b>' +
        '<span>' + escapeAttr(f.subtitle || '点开看看') + '</span></a>';
    }
    function fill(node) {
      if (!node || node.dataset.filled) return;
      node.dataset.filled = '1';
      if (cfg && cfg.enabled && cfg.publisherId) {
        var ins = document.createElement('ins');
        ins.className = 'adsbygoogle'; ins.style.display = 'block';
        ins.setAttribute('data-ad-client', cfg.publisherId);
        ins.setAttribute('data-ad-slot', (cfg.slots[node.dataset.slot] || {}).adSlot || '');
        node.innerHTML = ''; node.appendChild(ins);
        if (observed.has(node)) return;
        observed.add(node);
        observeOnce(node, function () { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); Tracker.push('ad_expose', { slot: node.dataset.slot }); } catch (e) {} });
      } else {
        node.innerHTML = fallbackHTML(node.dataset.slot);
      }
      if (!node.__adClickBound) {
        node.__adClickBound = true;
        node.addEventListener('click', function () {
          Tracker.push('ad_click', { slot: node.dataset.slot });
        });
      }
    }
    function observeOnce(node, cb) {
      if (!('IntersectionObserver' in window)) { cb(); return; }
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { cb(); io.disconnect(); } });
      }, { threshold: 0.01, rootMargin: '120px 0px' });
      io.observe(node);
    }
    function renderAll() { document.querySelectorAll('.ad-slot').forEach(fill); }
    function renderFeed() { document.querySelectorAll('.ad-slot-feed').forEach(fill); }
    return { load: load, renderAll: renderAll, renderFeed: renderFeed };
  })();

  // ============ Ops (R-09): editorial slots from ops.json ============
  var Ops = (function () {
    function slotHTML(slot) {
      var ids = (slot.ids || []).slice(0, 8);
      var cards = ids.map(function (id) { return FavHist.byId(id); }).filter(Boolean);
      if (!cards.length) return '';
      return '<div class="ops-block"><div class="ops-head"><h3>' + escapeAttr(slot.title || '精选') + '</h3>' +
        (slot.note ? '<span>' + escapeAttr(slot.note) + '</span>' : '') + '</div>' +
        '<div class="ops-row">' + cards.map(function (g) {
          return '<div class="ops-item" data-id="' + g.id + '">' + imgTag(g) +
            '<div class="ops-name">' + escapeAttr(g.name) + '</div>' +
            '<div class="ops-sub">★ ' + stars(g.stars) + ' · ' + escapeAttr(g.category) + '</div></div>';
        }).join('') + '</div></div>';
    }
    function load() {
      fetch('data/ops.json').then(function (r) { return r.json(); }).then(function (cfg) {
        var wrap = el('opsSlots'); if (!wrap || !cfg.slots) return;
        var html = '';
        ['weeklyPick', 'newArrival', 'editorPick'].forEach(function (key) {
          if (cfg.slots[key]) html += slotHTML(cfg.slots[key]);
        });
        wrap.innerHTML = html;
        bindCoverErrors(wrap);
        wrap.querySelectorAll('.ops-item').forEach(function (it) {
          it.addEventListener('click', function () { openModal(+it.dataset.id); });
        });
      }).catch(function () { /* ops optional */ });
    }
    return { load: load };
  })();

  // ============ Modal (detail) ============
  var currentGame = null;
  function openModal(id) {
    var g = FavHist.byId(id); if (!g) return;
    currentGame = g;
    // NOTE: opening the detail card is NOT a game_click. game_click is reserved for
    // the "start/play" button so that 承接率 = (play_start+redirect_go)/game_click stays <= 100%.
    Tracker.push('game_detail_view', { game_id: g.id });
    el('modalCover').innerHTML = imgTag(g) +
      (hasCover(g) ? '<button class="cover-zoom" id="modalZoom" type="button">⤢ 看大图</button>' : '');
    bindCoverErrors(el('modalCover'));
    // the cover itself is a button: tapping a screenshot should enlarge it,
    // not do nothing (it used to be inert dead space in the dialog)
    el('modalCover').classList.toggle('zoomy', hasCover(g));
    el('modalCover').onclick = hasCover(g) ? function () { Shot.open(g.id); } : null;
    var mz = el('modalZoom');
    if (mz) mz.addEventListener('click', function (e) { e.stopPropagation(); Shot.open(g.id); });
    var tags = '<span>' + escapeAttr(g.category) + '</span><span class="eng">' + escapeAttr(g.engine) + '</span>' +
      (g.language ? '<span>' + escapeAttr(g.language) + '</span>' : '') +
      (g.license && g.license !== 'NOASSERTION' ? '<span>' + escapeAttr(g.license) + '</span>' : '');
    el('modalTags').innerHTML = tags;
    el('modalTitle').textContent = g.name;
    // R-10: curated_desc for top games, fallback otherwise
    el('modalDesc').textContent = g.curated_desc || g.desc || '这位作者还没有写简介，点开源码看看它在做什么吧。';
    el('modalMeta').innerHTML =
      '<div>★ 星标<b>' + (g.stars || 0).toLocaleString() + '</b></div>' +
      '<div>🍴 Fork<b>' + (g.forks || 0).toLocaleString() + '</b></div>' +
      '<div>👤 作者<b>' + escapeAttr(g.owner) + '</b></div>' +
      '<div>🗓 更新<b>' + escapeAttr(g.updated || '—') + '</b></div>';
    var play = el('modalPlay');
    if (g.playUrl && safeUrl(g.playUrl)) {
      play.classList.remove('disabled'); play.disabled = false;
    } else { play.classList.add('disabled'); play.disabled = true; }
    syncModalFav();
    var code = el('modalCode');
    var repo = safeUrl(g.repoUrl);
    if (repo) { code.href = repo; code.style.display = ''; } else { code.style.display = 'none'; }
    el('modalNote').textContent = g.playUrl
      ? (g.embed ? '可直接在站内试玩；若加载失败会提供「新标签打开」。' : '该站不支持站内嵌入，将进入中转页后前往作者网站。')
      : '该作品未提供公开在线地址，前往 GitHub 仓库可按 README 本地运行。';
    renderRelated(g); // v1.7 FEAT-02: same-category recommendations (in-site distribution)
    el('modalOverlay').hidden = false; document.body.style.overflow = 'hidden';
    AdSlots.renderAll();
  }
  // v1.7 FEAT-02: 3 same-category neighbours, embeddable first then by stars.
  function renderRelated(g) {
    var box = el('modalRelated'); if (!box) return;
    var pool = ALL.filter(function (x) { return x.id !== g.id && x.category === g.category; });
    pool.sort(function (a, b) {
      return ((b.embed ? 1 : 0) - (a.embed ? 1 : 0)) || ((b.stars || 0) - (a.stars || 0));
    });
    var rel = pool.slice(0, 3);
    if (!rel.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<div class="related-title">相似游戏 · 同分类</div><div class="related-row">' +
      rel.map(function (x) {
        return '<button type="button" class="related-item" data-id="' + x.id + '">' +
          '<span class="related-name">' + escapeAttr(x.name) + '</span>' +
          '<span class="related-meta">★ ' + stars(x.stars) + (x.embed ? ' · 站内可玩' : '') + '</span></button>';
      }).join('') + '</div>';
    box.querySelectorAll('.related-item').forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); openModal(+b.dataset.id); });
    });
  }
  function syncModalFav() {
    if (!currentGame) return;
    var on = FavHist.hasFav(currentGame.id);
    el('modalFav').classList.toggle('on', on);
    el('modalFavLabel').textContent = on ? '已收藏' : '收藏';
  }
  function closeModal() { el('modalOverlay').hidden = true; document.body.style.overflow = ''; }

  // ============ Shot (v1.4): full-frame cover viewer ============
  // Covers are 480x270 captures of the *actual running game*, but the grid crops
  // them to 1.5:1 and shrinks them to a ~180px tile on a phone -- which throws
  // away exactly what makes someone tap: the picture. ⤢ (or the modal cover)
  // opens the full frame with double-tap / pinch zoom and ←/→ paging.
  var Shot = (function () {
    var pool = [], at = 0, scale = 1, tx = 0, ty = 0;
    var pts = {}, pinchDist = 0, pinchScale = 1;
    var lastTapAt = 0, tapMoved = false, downX = 0, downY = 0, backToModal = false;
    var MAX_SCALE = 4;

    function L() { return el('shotLayer'); }
    function F() { return el('shotFrame'); }
    function S() { return el('shotStage'); }

    function clampPan() {
      var f = F(); if (!f) return;
      var r = f.getBoundingClientRect();
      if (!r.width) return;
      var w = r.width / scale, h = r.height / scale;     // untransformed size
      var mx = (w * scale - w) / 2, my = (h * scale - h) / 2;
      tx = Math.min(mx, Math.max(-mx, tx));
      ty = Math.min(my, Math.max(-my, ty));
      if (scale <= 1.02) { tx = 0; ty = 0; }
    }
    function apply() {
      clampPan();
      var f = F(); if (!f) return;
      f.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';
      L().classList.toggle('zoomed', scale > 1.02);
    }
    function reset() { scale = 1; tx = 0; ty = 0; F() && F().style.removeProperty('transform'); L().classList.remove('zoomed'); }

    function render() {
      var g = pool[at]; if (!g) return;
      el('shotName').textContent = g.name;
      el('shotMeta').textContent = g.category + ' · ★ ' + stars(g.stars) + (g.engine ? ' · ' + g.engine : '');
      var img = el('shotImg');
      img.alt = g.name + ' 游戏画面';
      img.src = 'assets/covers/' + g.cover;
      el('shotCount').textContent = (at + 1) + ' / ' + pool.length;
      el('shotPrev').disabled = at <= 0;
      el('shotNext').disabled = at >= pool.length - 1;
      reset();
      Tracker.push('shot_view', { game_id: g.id, mode: 'lightbox' });
    }

    function open(id) {
      var g = FavHist.byId(id);
      if (!g) return;
      if (!g.cover) { toast('这款游戏还没有截图'); return; }
      // Page through the list the visitor is actually looking at (same order as the grid).
      var list = filtered().filter(hasCover), i = -1;
      for (var k = 0; k < list.length; k++) if (list[k].id === id) { i = k; break; }
      if (i === -1) { pool = [g]; at = 0; } else { pool = list; at = i; }
      backToModal = !el('modalOverlay').hidden;
      L().hidden = false;
      document.body.style.overflow = 'hidden';
      render();
      el('shotClose').focus();
    }
    function close() {
      if (L().hidden) return;
      L().hidden = true;
      reset();
      el('shotImg').removeAttribute('src');
      document.body.style.overflow = backToModal ? 'hidden' : '';
    }
    function go(d) {
      var n = at + d;
      if (n < 0 || n >= pool.length) { return; }
      at = n; render();
    }
    function zoomAt(cx, cy, next) {
      next = Math.min(MAX_SCALE, Math.max(1, next));
      var f = F(), r = f.getBoundingClientRect();
      if (!r.width) { scale = next; apply(); return; }
      var ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
      if (scale <= 1.02 && next > 1.02) { tx = ox * (1 - next); ty = oy * (1 - next); }
      else { var k = next / scale; tx *= k; ty *= k; }
      scale = next;
      if (scale <= 1.02) { tx = 0; ty = 0; }
      apply();
    }
    function toggleZoom(cx, cy) {
      if (scale > 1.02) { scale = 1; tx = 0; ty = 0; apply(); }
      else { zoomAt(cx, cy, 2.6); }
    }

    function two() { var a = [], k; for (k in pts) if (pts.hasOwnProperty(k)) a.push(pts[k]); return a; }
    function dist2() { var a = two(); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }

    function onDown(e) {
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (two().length === 2) { pinchDist = dist2(); pinchScale = scale; }
      tapMoved = false; downX = e.clientX; downY = e.clientY;
      try { S().setPointerCapture(e.pointerId); } catch (err) {}
    }
    function onMove(e) {
      var p = pts[e.pointerId]; if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(e.clientX - downX) > 8 || Math.abs(e.clientY - downY) > 8) tapMoved = true;
      p.x = e.clientX; p.y = e.clientY;
      if (two().length >= 2) {
        if (pinchDist > 0) { scale = Math.min(MAX_SCALE, Math.max(1, pinchScale * (dist2() / pinchDist))); apply(); }
        return;
      }
      if (scale > 1.02) { tx += dx; ty += dy; apply(); }
    }
    function onUp(e) {
      var had = !!pts[e.pointerId];
      var panning = scale > 1.02;
      delete pts[e.pointerId];
      if (two().length < 2) pinchDist = 0;
      if (!had) return;
      if (panning) return;
      var dx = e.clientX - downX, dy = e.clientY - downY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) { go(dx < 0 ? 1 : -1); return; }
      if (tapMoved) return;
      var now = Date.now();
      if (now - lastTapAt < 320) { lastTapAt = 0; toggleZoom(e.clientX, e.clientY); }
      else lastTapAt = now;
    }
    function onWheel(e) {
      if (L().hidden) return;
      e.preventDefault();
      var next = scale * (e.deltaY < 0 ? 1.18 : 1 / 1.18);
      var r = F().getBoundingClientRect();
      zoomAt(r.left + r.width / 2, r.top + r.height / 2, next);
    }

    function bind() {
      var st = S();
      st.addEventListener('pointerdown', onDown);
      st.addEventListener('pointermove', onMove);
      st.addEventListener('pointerup', onUp);
      st.addEventListener('pointercancel', onUp);
      st.addEventListener('wheel', onWheel, { passive: false });
      el('shotClose').addEventListener('click', close);
      el('shotPrev').addEventListener('click', function () { go(-1); });
      el('shotNext').addEventListener('click', function () { go(1); });
      el('shotPlay').addEventListener('click', function () {
        var g = pool[at]; if (!g) return;
        close(); playGame(g.id);
      });
      // Only the empty backdrop closes. The stage itself must NOT close: a
      // double-tap on it emits `click` too, which would dismiss the viewer
      // instead of zooming into the screenshot.
      L().addEventListener('click', function (e) { if (e.target === L()) close(); });
      document.addEventListener('keydown', function (e) {
        if (L().hidden) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        else if (e.key === '+' || e.key === '=') zoomAt(innerWidth / 2, innerHeight / 2, scale * 1.3);
        else if (e.key === '-') zoomAt(innerWidth / 2, innerHeight / 2, scale / 1.3);
      });
    }
    return { open: open, close: close, bind: bind, isOpen: function () { return !L().hidden; } };
  })();


  // ============ Embed / Player (R-01): #/play/<id>, iframe with sandbox + timeout fallback ============
  var Player = (function () {
    var timer = null, playStart = 0, activeGame = null, frame = null;
    var pausedAt = 0, pausedTotal = 0;      // visibility/blur pause accounting
    var CAP_SEC = 30 * 60;                  // 30min hard cap -> cap=true
    var started = false;                    // true only after the iframe really loaded

    function pause() { if (playStart && !pausedAt) pausedAt = Date.now(); }
    function resume() { if (pausedAt) { pausedTotal += Date.now() - pausedAt; pausedAt = 0; } }
    function onVisibility() { if (!activeGame) return; if (document.visibilityState === 'hidden') pause(); else resume(); }
    function onBlur() { if (activeGame) pause(); }
    function onFocus() { if (activeGame) resume(); }

    function open(g) {
      activeGame = g; playStart = 0; pausedAt = 0; pausedTotal = 0; started = false;
      el('playerTitle').textContent = g.name;
      el('playerLayer').hidden = false; document.body.style.overflow = 'hidden';
      el('playerStage').innerHTML = '<div class="player-loading" id="playerLoading">🎮 正在加载游戏…</div>';
      el('playerFav').textContent = FavHist.hasFav(g.id) ? '❤️' : '🤍';
      var url = safeUrl(g.playUrl);
      // CSP frame-src is https: — on an https page an http:// iframe is blocked
      // (mixed content) yet still fires load, producing a blank player + fake
      // play_start. Upgrade first; if still not https, go straight to handoff.
      if (url && location.protocol === 'https:' && /^http:\/\//i.test(url)) url = 'https://' + url.slice(7);
      if (!url) { fallback(g, 'no_url'); return; }
      if (location.protocol === 'https:' && !/^https:\/\//i.test(url)) { fallback(g, 'insecure'); return; }
      frame = document.createElement('iframe');
      frame.src = url;
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-forms');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.setAttribute('allow', 'fullscreen; autoplay; gamepad');
      frame.setAttribute('title', g.name);
      frame.className = 'player-iframe';
      var loaded = false;
      frame.addEventListener('load', function () {
        if (loaded) return; loaded = true; clearTimeout(timer);
        var loading = el('playerLoading'); if (loading) loading.style.display = 'none';
        // play_start fires only after a successful iframe load; embed reflects the real data state
        Tracker.push('play_start', { game_id: g.id, mode: 'iframe', embed: g.embed ? 'allow' : 'unknown' });
        playStart = Date.now(); pausedAt = 0; pausedTotal = 0; started = true;
        FavHist.addHistory(g.id);
      });
      el('playerStage').appendChild(frame);
      clearTimeout(timer);
      timer = setTimeout(function () { if (!loaded) fallback(g, 'timeout'); }, 8000);
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('blur', onBlur);
      window.addEventListener('focus', onFocus);
      AdSlots.renderAll();
    }
    function fallback(g, reason) {
      clearTimeout(timer); if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
      Tracker.push('error', { type: 'iframe_' + reason, game_id: g.id, message: reason });
      // route to handoff page; Handoff.open reports redirect_go => still counts as in-site 承接
      location.hash = '#/go/' + g.id;
    }
    function end(reason) {
      if (activeGame && started && playStart) {
        var ms = Date.now() - playStart - pausedTotal - (pausedAt ? Date.now() - pausedAt : 0);
        var sec = Math.max(0, ms / 1000), capped = sec > CAP_SEC;
        if (capped) sec = CAP_SEC;
        Tracker.push('play_end', {
          game_id: activeGame.id, duration_sec: Math.round(sec * 10) / 10,
          mode: 'iframe', end_reason: reason || 'user_exit', cap: capped || undefined
        });
      }
      clearTimeout(timer); activeGame = null; playStart = 0; frame = null; pausedAt = 0; pausedTotal = 0; started = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      el('playerLayer').hidden = true; document.body.style.overflow = '';
      el('playerStage').innerHTML = '';
    }
    function newTab() {
      if (activeGame) { Tracker.push('outbound_click', { game_id: activeGame.id, target: 'new_tab' }); window.open(safeUrl(activeGame.playUrl), '_blank', 'noopener'); }
    }
    function reportDead() {
      if (!activeGame) return;
      Tracker.push('game_report_dead', { game_id: activeGame.id, reason: 'user_report' });
      toast('已收到反馈，我们会尽快下架失效游戏');
    }
    return { open: open, end: end, newTab: newTab, reportDead: reportDead, get active() { return activeGame; } };
  })();

  // ============ Handoff (R-01): #/go/<id> ============
  var Handoff = (function () {
    var activeGame = null, entered = 0;
    function open(g) {
      activeGame = g; entered = Date.now();
      // PM REV-02 ruling A: entering the handoff page IS in-site 承接 (user stayed on
      // our domain: PV + ad slot + recommendations). external_jump is what leaves.
      Tracker.push('redirect_go', { game_id: g.id, embed: g.embed ? 'allow' : 'unknown' });
      el('handoffTitle').textContent = g.name;
      el('handoffDesc').textContent = '这款游戏来自 ' + (g.owner || '开源作者') + '，本站无法直接嵌入。你可以继续前往作者网站游玩，或换一款在站内直接玩。';
      // 3 related recommendations (embeddable first)
      var pool = ALL.filter(function (x) { return x.id !== g.id && x.embed && x.playUrl; }).slice(0, 3);
      if (pool.length < 3) pool = ALL.filter(function (x) { return x.id !== g.id && x.playUrl; }).slice(0, 3);
      el('handoffRelated').innerHTML = pool.length
        ? '<div class="handoff-rel-title">先在站内玩这些 👇</div><div class="handoff-rel-row">' + pool.map(function (x) {
            return '<button class="handoff-rel" data-id="' + x.id + '">' + escapeAttr(x.name) + '</button>';
          }).join('') + '</div>'
        : '';
      el('handoffRelated').querySelectorAll('.handoff-rel').forEach(function (b) {
        b.addEventListener('click', function () { location.hash = '#/play/' + b.dataset.id; });
      });
      el('handoffLayer').hidden = false; document.body.style.overflow = 'hidden';
      AdSlots.renderAll();
    }
    function go() {
      if (!activeGame) return;
      Tracker.push('external_jump', { game_id: activeGame.id, dwell_sec: Math.round((Date.now() - entered) / 1000) });
      Tracker.push('outbound_click', { game_id: activeGame.id, target: 'handoff' });
      window.open(safeUrl(activeGame.playUrl), '_blank', 'noopener');
    }
    function close() { activeGame = null; el('handoffLayer').hidden = true; document.body.style.overflow = ''; }
    return { open: open, go: go, close: close };
  })();

  // ============ SyncCode (v1.7 FEAT-01): cross-device favourites via a copyable code ============
  // Pure client-side: encodes {favs, recent} into a Base64url string (PV1-…).
  // Nothing is uploaded; the code is parsed locally on the other device.
  var SyncCode = (function () {
    var PREFIX = 'PV1-';
    function b64e(s) {
      return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function b64d(s) {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      return decodeURIComponent(escape(atob(s)));
    }
    function isId(x) { return typeof x === 'number' && isFinite(x); }
    function exportCode() {
      var f = FavHist.favs().filter(isId).slice(0, 200);
      var h = FavHist.hist().filter(function (x) { return x && isId(x.id); }).slice(0, 50)
        .map(function (x) { return [x.id, x.at || 0]; });
      return PREFIX + b64e(JSON.stringify({ v: 1, f: f, h: h }));
    }
    function decode(code) {
      code = String(code || '').trim();
      if (code.indexOf(PREFIX) !== 0) throw new Error('bad prefix');
      var o = JSON.parse(b64d(code.slice(PREFIX.length)));
      if (!o || o.v !== 1 || !Array.isArray(o.f)) throw new Error('bad payload');
      var f = o.f.filter(isId).slice(0, 500);
      var h = (Array.isArray(o.h) ? o.h : []).filter(function (p) { return Array.isArray(p) && isId(p[0]); }).slice(0, 200);
      return { f: f, h: h };
    }
    function importCode(code) {
      var o = decode(code);
      var cur = FavHist.favs().slice(), added = 0;
      o.f.forEach(function (id) {
        if (cur.indexOf(id) === -1 && cur.length < 200) { cur.push(id); added++; }
      });
      Storage.set('pv_favs', cur);
      var seen = {};
      FavHist.hist().forEach(function (x) { if (x && isId(x.id)) seen[x.id] = x; });
      o.h.forEach(function (p) {
        var at = (typeof p[1] === 'number' && isFinite(p[1])) ? p[1] : 0;
        if (!seen[p[0]] || at > (seen[p[0]].at || 0)) seen[p[0]] = { id: p[0], at: at };
      });
      var merged = Object.keys(seen).map(function (k) { return seen[k]; })
        .sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).slice(0, 50);
      Storage.set('pv_recent', merged);
      return { added: added, total: cur.length };
    }
    return { export: exportCode, importCode: importCode, decode: decode };
  })();

  // ============ Drawer (favorites / history) ============
  var Drawer = (function () {
    function renderFoot(label) {
      el('drawerFoot').innerHTML = '<span class="drawer-count">' + escapeAttr(label) + '</span>' +
        '<span class="drawer-sync">' +
        '<button type="button" class="sync-link" id="syncExportBtn">导出同步码</button>' +
        '<button type="button" class="sync-link" id="syncImportBtn">导入同步码</button></span>';
      el('syncExportBtn').addEventListener('click', function () {
        el('syncTip').textContent = '已生成同步码（' + FavHist.favs().length + ' 款收藏 · ' +
          FavHist.hist().length + ' 条最近游玩）。复制这串码，在另一台设备点「导入同步码」粘贴即可合并；同步码只在本机生成，不会上传。';
        el('syncText').value = SyncCode.export();
        el('syncPanel').hidden = false;
        el('syncText').focus(); el('syncText').select();
        toast('同步码已生成，复制去另一台设备导入');
      });
      el('syncImportBtn').addEventListener('click', function () {
        el('syncTip').textContent = '把另一台设备的同步码粘贴到下面，再点「导入并合并」。同步码只在本机解析，不会上传。';
        el('syncText').value = '';
        el('syncPanel').hidden = false;
        el('syncText').focus();
      });
    }
    function render() {
      var body = el('drawerBody'), list = tab === 'fav' ? FavHist.favs() : FavHist.hist().map(function (h) { return h.id; });
      if (!list.length) {
        body.innerHTML = '<div class="drawer-empty"><div>🎮</div><p>' +
          (tab === 'fav' ? '还没有收藏，去逛逛点个 ❤️ 吧' : '还没有游玩记录，去玩一局吧') + '</p>' +
          '<button class="drawer-go-explore">去探索游戏 →</button></div>';
        body.querySelector('.drawer-go-explore').addEventListener('click', function () { close(); el('explore').scrollIntoView({ behavior: 'smooth' }); });
        renderFoot(''); return;
      }
      var cards = list.map(function (id) { return FavHist.byId(id); }).filter(Boolean);
      body.innerHTML = cards.map(function (g) {
        return '<div class="drawer-item" data-id="' + g.id + '">' + imgTag(g) +
          '<div class="drawer-item-info"><b>' + escapeAttr(g.name) + '</b><span>★ ' + stars(g.stars) + ' · ' + escapeAttr(g.category) + '</span></div>' +
          '<button class="drawer-item-play" data-play="' + g.id + '">▶</button></div>';
      }).join('');
      bindCoverErrors(body);
      body.querySelectorAll('.drawer-item').forEach(function (it) {
        it.addEventListener('click', function (e) {
          if (e.target.closest('.drawer-item-play')) return;
          close(); openModal(+it.dataset.id);
        });
      });
      body.querySelectorAll('.drawer-item-play').forEach(function (b) {
        b.addEventListener('click', function (e) { e.stopPropagation(); close(); playGame(+b.dataset.play); });
      });
      renderFoot(tab === 'hist' ? '仅显示最近 ' + cards.length + ' 款' : '已收藏 ' + cards.length + ' 款');
    }
    function open(which) { tab = which || 'fav'; el('drawerOverlay').hidden = false; document.body.style.overflow = 'hidden';
      el('drawerOverlay').querySelectorAll('.drawer-tab').forEach(function (t) { t.classList.toggle('active', t.dataset.tab === tab); }); render(); }
    function close() { el('drawerOverlay').hidden = true; el('syncPanel').hidden = true; document.body.style.overflow = ''; }
    return { open: open, close: close, refresh: function () { if (!el('drawerOverlay').hidden) render(); } };
  })();

  // ============ Router / game entry ============
  // Single source of game_click (the "play" intent = 承接率 denominator).
  // Guard is per action-chain (route transition), not a time window, so playing the
  // same game twice still yields two clicks (PM ruling: no 1.5s dedup here).
  var clickInFlight = false;
  function playGame(id) {
    var g = FavHist.byId(id); if (!g || !g.playUrl) { toast('这款游戏暂无在线地址'); return; }
    if (clickInFlight) return;
    clickInFlight = true;
    setTimeout(function () { clickInFlight = false; }, 600);  // covers the route flip only
    Tracker.push('game_click', { game_id: g.id, entry: 'play', embed: g.embed ? 'allow' : 'unknown', category: g.category });
    if (!navigator.onLine) toast('现在没有网络：目录能看，游戏本体要联网才能开');
    if (g.embed) { location.hash = '#/play/' + g.id; }
    else { location.hash = '#/go/' + g.id; }
  }
  function route() {
    var h = location.hash || '';
    var m;
    if ((m = h.match(/^#\/play\/(\d+)$/))) { closeModal(); Handoff.close(); Player.openById && Player.openById(+m[1]); return; }
    if ((m = h.match(/^#\/go\/(\d+)$/))) { Player.end(); closeModal(); var g = FavHist.byId(+m[1]); if (g) Handoff.open(g); return; }
    // no game route: close layers if open
    if (!el('playerLayer').hidden) Player.end();
    if (!el('handoffLayer').hidden) Handoff.close();
  }
  // expose a resolver for Player.open via id (wired after init)
  Player.openById = function (id) { var g = FavHist.byId(id); if (g) Player.open(g); else { location.hash = ''; } };

  function toast(msg) {
    var t = el('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function updateFavCount() {
    var n = FavHist.favs().length, b = el('favCount');
    if (b) b.textContent = n ? (n > 99 ? '99+' : n) : '';
  }

  // ============ DataLoader (R-07): lazy-load extra catalogue in chunks ============
  // Was one 6.3 MB games-extra.js fetched only when the user clicked "load more",
  // which meant the site advertised 12,749 games but a visitor could realistically
  // browse 600. Now the tail is split into ~2000-game chunks (see build_dist.sh)
  // and pulled in as the user scrolls, so the whole catalogue is reachable.
  var DataLoader = (function () {
    var loaded = 0, loading = false, exhausted = false;
    // Chunks are fixed filenames too, and the zone's Browser Cache TTL (4h)
    // beats whatever _headers asks for -- so a stale chunk could be paired with
    // fresh JS. Reuse the ?v= build_dist.sh stamped on this very script tag.
    var ASSET_V = (function () {
      var tag = document.querySelector('script[src*="assets/app.js"]');
      var m = tag && (tag.getAttribute('src') || '').match(/[?&]v=([^&]+)/);
      return m ? m[1] : '';
    })();
    function loadNext(cb) {
      if (loading || exhausted) { cb && cb(); return; }
      loading = true;
      var n = loaded + 1;
      var name = 'data/extra/chunk-' + (n < 10 ? '0' + n : n) + '.js' + (ASSET_V ? '?v=' + ASSET_V : '');
      var s = document.createElement('script');
      s.src = name;
      s.onload = function () {
        var chunk = window.__EXTRA_CHUNK__ || {};
        if (chunk.i === n && chunk.games && chunk.games.length) {
          var ids = {}; ALL.forEach(function (g) { ids[g.id] = 1; });
          chunk.games.forEach(function (g) { if (!ids[g.id]) ALL.push(g); });
          loaded = n;
        } else {
          exhausted = true;
        }
        loading = false; cb && cb();
      };
      s.onerror = function () { loading = false; exhausted = true; cb && cb(); };
      document.head.appendChild(s);
    }
    function hasMore() { return !exhausted; }
    // Load ONE specific chunk on demand — used by legacy /games/g-<id> links
    // that 301 to /?g=<id>&c=<chunk>: opening a tail game must not require
    // replaying chunks 1..(c-1). Merge is id-deduped like loadNext.
    function loadChunk(n, cb, retried) {
      if (!(n >= 1)) { cb && cb(); return; }
      var file = 'data/extra/chunk-' + (n < 10 ? '0' + n : n) + '.js' + (ASSET_V ? '?v=' + ASSET_V : '');
      var s = document.createElement('script');
      s.src = file;
      s.onload = function () {
        var chunk = window.__EXTRA_CHUNK__ || {};
        if (chunk.i === n && chunk.games && chunk.games.length) {
          var ids = {}; ALL.forEach(function (g) { ids[g.id] = 1; });
          chunk.games.forEach(function (g) { if (!ids[g.id]) ALL.push(g); });
          cb && cb();
        } else if (!retried) {
          // another script tag overwrote the global mid-flight; one retry
          setTimeout(function () { loadChunk(n, cb, true); }, 120);
        } else { cb && cb(); }
      };
      s.onerror = function () { cb && cb(); };
      document.head.appendChild(s);
    }
    return { loadNext: loadNext, loadChunk: loadChunk, hasMore: hasMore, loaded: function () { return loaded; } };
  })();

  // ============ Search history (v1.7 FEAT-03): pv_searches, max 5, dedup ============
  var SearchHist = (function () {
    var KEY = 'pv_searches', MAX = 5;
    function list() {
      var v = Storage.get(KEY, []);
      return (Array.isArray(v) ? v : []).filter(function (x) { return typeof x === 'string' && x.trim(); });
    }
    function apply(q) {
      el('heroSearch').value = q; el('inlineSearch').value = q;
      state.query = q; state.shown = PAGE_SIZE; renderGrid();
      el('explore').scrollIntoView({ behavior: 'smooth' });
      Tracker.push('search', { keyword: q, result_count: filtered().length });
    }
    function render() {
      var box = el('searchHist'); if (!box) return;
      var items = list();
      if (!items.length) { box.hidden = true; box.innerHTML = ''; return; }
      box.hidden = false;
      box.innerHTML = '<span class="hist-label">最近搜索</span>' +
        items.map(function (q) {
          return '<button type="button" class="hist-chip" data-q="' + escapeAttr(q) + '">' + escapeAttr(q) + '</button>';
        }).join('') +
        '<button type="button" class="hist-clear" id="histClear">清空</button>';
      box.querySelectorAll('.hist-chip').forEach(function (b) {
        b.addEventListener('click', function () { apply(b.dataset.q); });
      });
      el('histClear').addEventListener('click', function () { Storage.set(KEY, []); render(); });
    }
    function push(q) {
      q = String(q == null ? '' : q).trim(); if (!q) return;
      var out = [q].concat(list().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, MAX);
      Storage.set(KEY, out); render();
    }
    return { push: push, list: list, render: render };
  })();

  // ============ init ============
  function init() {
    if (!GAMES.length) el('gameGrid').innerHTML = '<div class="empty"><h3>数据尚未就绪</h3><p>请先运行数据脚本生成 data/games.js</p></div>';

    // stats (real numbers, R-11)
    var cats = {}, engines = {}, playable = 0, latest = '';
    GAMES.forEach(function (g) {
      cats[g.category] = (cats[g.category] || 0) + 1; if (g.engine) engines[g.engine] = 1;
      if (g.playUrl) playable++; if (g.updated > latest) latest = g.updated;
    });
    el('statGames').textContent = (window.__TOTAL__ || GAMES.length).toLocaleString();
    var allPlayable = window.__PLAYABLE__ || playable;
    el('statCats').textContent = Object.keys(cats).length;
    el('statPlayable').textContent = allPlayable.toLocaleString();
    el('statUpdated').textContent = latest ? latest.slice(0, 7) : '—';
    if (el('heroCount')) el('heroCount').textContent = (window.__TOTAL__ || GAMES.length).toLocaleString();

    // engine filter options
    var engSel = el('engineFilter');
    Object.keys(engines).sort().forEach(function (e) {
      var o = document.createElement('option'); o.value = e; o.textContent = e; engSel.appendChild(o);
    });

    // category cards — counts come from the WHOLE catalogue, not the 600-entry
    // first-paint slice, otherwise the tiles contradict the headline total
    var catCountsAll = window.__CAT_COUNTS__ || null;
    var catOrder = Object.keys(CAT_META).filter(function (c) { return cats[c]; });
    catOrder.sort(function (a, b) { return (catCountsAll ? (catCountsAll[b] || 0) - (catCountsAll[a] || 0) : cats[b] - cats[a]); });
    el('catGrid').innerHTML = catOrder.map(function (c) {
      var m = CAT_META[c];
      var n = catCountsAll ? (catCountsAll[c] || 0) : cats[c];
      return '<div class="cat-card ' + catClass(c) + '" data-cat="' + c + '">' +
        '<div class="cat-ico">' + m.icon + '</div><div><div class="cat-name">' + c + '</div>' +
        '<div class="cat-count">' + n.toLocaleString() + ' 款游戏</div></div></div>';
    }).join('');
    el('catGrid').querySelectorAll('.cat-card').forEach(function (c) {
      c.addEventListener('click', function () {
        state.cat = c.dataset.cat; state.shown = PAGE_SIZE;
        document.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x.dataset.cat === state.cat); });
        renderGrid(); el('explore').scrollIntoView({ behavior: 'smooth' });
        Tracker.push('filter_change', { filter_type: 'cat', value: state.cat });
      });
    });

    // filter chips
    var chipWrap = document.querySelector('.filter-left');
    catOrder.slice(0, 9).forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'chip'; b.dataset.cat = c; b.textContent = c;
      b.addEventListener('click', function () {
        state.cat = c; state.shown = PAGE_SIZE;
        document.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); renderGrid();
        Tracker.push('filter_change', { filter_type: 'cat', value: c });
      });
      chipWrap.appendChild(b);
    });

    // trending
    var top = GAMES.slice().sort(function (a, b) { return (b.stars || 0) - (a.stars || 0); }).slice(0, 5);
    el('trendRow').innerHTML = top.map(function (g, i) {
      return '<div class="trend-card" data-id="' + g.id + '"><span class="trend-rank">' + (i + 1) + '</span>' + imgTag(g) +
        '<div class="trend-overlay"><h4>' + escapeAttr(g.name) + '</h4>' +
        '<div class="t-meta"><span>★ ' + stars(g.stars) + '</span><span>· ' + escapeAttr(g.category) + '</span></div></div></div>';
    }).join('');
    bindCoverErrors(el('trendRow'));
    el('trendRow').querySelectorAll('.trend-card').forEach(function (c) {
      c.addEventListener('click', function () { openModal(+c.dataset.id); });
    });

    // ---- quick play rail: games visible right below the hero (mobile above-the-fold) ----
    // Ordered by cover "pop" score (scripts/score_covers.py) blended with stars,
    // not by stars alone -- a famous game whose board is a flat beige grid should
    // not occupy the first slot on a phone.
    (function quickRail() {
      var wrap = el('quickRailInner'); if (!wrap) return;
      var CFS = window.__COVER_SCORES__ || {};
      var maxStars = 1;
      GAMES.forEach(function (g) { if ((g.stars || 0) > maxStars) maxStars = g.stars; });
      function pop(g) {
        var s = CFS[String(g.id)];
        var visual = (typeof s === 'number') ? s / 100 : 0.42;   // median fallback
        var fame = Math.min((g.stars || 0) / maxStars, 1);
        return visual * 0.72 + fame * 0.28;
      }
      var pool = GAMES.filter(function (g) { return g.playUrl && g.embed === 1 && g.cover; })
        .sort(function (a, b) { return pop(b) - pop(a); });
      if (pool.length < 6) pool = GAMES.filter(function (g) { return g.playUrl; })
        .sort(function (a, b) { return pop(b) - pop(a); });
      // one per category first (variety), then backfill by score
      var seen = {}, pick = [];
      pool.forEach(function (g) {
        if (pick.length >= 14) return;
        if (seen[g.category]) return;
        seen[g.category] = 1; pick.push(g);
      });
      pool.forEach(function (g) {
        if (pick.length >= 14) return;
        if (pick.indexOf(g) === -1) pick.push(g);
      });
      wrap.innerHTML = pick.slice(0, 14).map(function (g, i) {
        return '<article class="quick-card" data-id="' + g.id + '">' +
          '<div class="quick-cover">' + imgTag(g, i < 4) +
          '<span class="quick-badge">▶ 即点即玩</span>' +
          '</div>' +
          '<div class="quick-meta"><div class="quick-name">' + escapeAttr(g.name) + '</div>' +
          '<div class="quick-sub">' + escapeAttr(g.category) + ' · ★ ' + stars(g.stars) + '</div></div>' +
          '</article>';
      }).join('');
      bindCoverErrors(wrap);
      wrap.querySelectorAll('.quick-card').forEach(function (c) {
        c.addEventListener('click', function () { openModal(+c.dataset.id); });
      });
    })();

    renderGrid();
    Ops.load();
    AdSlots.load(function () { AdSlots.renderAll(); });
    updateFavCount();

    // events
    el('loadMore').addEventListener('click', function () {
      state.shown += PAGE_SIZE;
      DataLoader.loadNext(function () { renderGrid(); });
      renderGrid();
    });
    // pull the next chunk automatically as the end of the grid approaches
    if ('IntersectionObserver' in window) {
      var moreIO = new IntersectionObserver(function (ents) {
        ents.forEach(function (e) {
          if (!e.isIntersecting) return;
          if (state.shown >= filtered().length) return;   // nothing left to reveal
          el('loadMore').click();
        });
      }, { rootMargin: '700px 0px' });
      moreIO.observe(el('loadMore'));
    }
    engSel.addEventListener('change', function () { state.engine = engSel.value; state.shown = PAGE_SIZE; renderGrid(); Tracker.push('filter_change', { filter_type: 'engine', value: state.engine }); });
    el('sortFilter').addEventListener('change', function () { state.sort = el('sortFilter').value; state.shown = PAGE_SIZE; renderGrid(); Tracker.push('filter_change', { filter_type: 'sort', value: state.sort }); });
    el('playableOnly').addEventListener('change', function () { state.playableOnly = el('playableOnly').checked; state.shown = PAGE_SIZE; renderGrid(); });

    function doSearch(v) {
      state.query = v; state.shown = PAGE_SIZE; renderGrid();
      el('explore').scrollIntoView({ behavior: 'smooth' });
      Tracker.push('search', { keyword: v, result_count: filtered().length });
      SearchHist.push(v);
    }
    SearchHist.render();
    el('heroSearchBtn').addEventListener('click', function () { doSearch(el('heroSearch').value); });
    el('heroSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(el('heroSearch').value); });
    var inlineT;
    el('inlineSearch').addEventListener('input', function () {
      clearTimeout(inlineT); var v = el('inlineSearch').value;
      inlineT = setTimeout(function () { state.query = v; state.shown = PAGE_SIZE; renderGrid(); }, 180);
    });

    el('randomBtn').addEventListener('click', function () { rollDice(); });

    // ---- PWA: home-screen install + offline shell -------------------------
    // Honest scope: the catalogue and every cover you opened survive offline,
    // the games themselves do not (they live on the authors' servers).
    function rollDice() {
      var pool = filtered().length ? filtered() : ALL;
      var pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) { toast('🎲 手气不错：' + pick.name); openModal(pick.id); }
    }
    var deferredInstall = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstall = e;
      el('installBtn').hidden = false;
    });
    el('installBtn').addEventListener('click', function () {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function (res) {
        if (res && res.outcome === 'accepted') { toast('已安装，主屏见 🎮'); el('installBtn').hidden = true; }
        deferredInstall = null;
      });
    });
    window.addEventListener('appinstalled', function () { el('installBtn').hidden = true; });

    var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if ('serviceWorker' in navigator && secure) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
    }
    // A phone that opened the app from the home screen with no signal should be
    // told why the game will not start, instead of staring at a blank iframe.
    window.addEventListener('offline', function () { toast('已离线：目录还能看，游戏需要联网'); });

    // ---- v1.7 FEAT-05: persistent offline bar + iOS add-to-home-screen hint ----
    (function pwaHints() {
      var bar = el('offlineBar');
      if (bar) {
        var syncNet = function () { bar.hidden = navigator.onLine !== false; };
        window.addEventListener('offline', syncNet);
        window.addEventListener('online', syncNet);
        syncNet();
      }
      var banner = el('a2hsBanner'); if (!banner) return;
      var ua = navigator.userAgent || '';
      var ios = /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
      var standalone = (navigator.standalone === true) ||
        !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      var lastDismiss = +(Storage.get('pv_a2hs_dismiss', 0) || 0);
      if (ios && !standalone && (Date.now() - lastDismiss) > 7 * 86400000) banner.hidden = false;
      el('a2hsClose').addEventListener('click', function () {
        Storage.set('pv_a2hs_dismiss', Date.now());
        banner.hidden = true;
      });
    })();

    // modal events
    el('modalClose') && el('modalClose').addEventListener('click', closeModal);
    document.querySelector('.modal-close').addEventListener('click', closeModal);
    el('modalOverlay').addEventListener('click', function (e) { if (e.target === el('modalOverlay')) closeModal(); });
    el('modalPlay').addEventListener('click', function () { if (currentGame && !this.disabled) playGame(currentGame.id); });
    el('modalFav').addEventListener('click', function () {
      if (!currentGame) return;
      var added = FavHist.toggleFav(currentGame.id);
      if (added === 'full') { toast('收藏夹已满（200 款），先清理一些再收藏吧'); return; }
      syncModalFav(); updateFavCount(); toast(added ? '❤️ 已收藏' : '已取消收藏');
    });

    Shot.bind();

    // player events
    el('playerBack').addEventListener('click', function () { history.length > 1 ? history.back() : (location.hash = '', route()); });    el('playerClose').addEventListener('click', function () { location.hash = ''; route(); });
    el('playerNewTab').addEventListener('click', Player.newTab);
    el('playerFav').addEventListener('click', function () {
      if (!Player.active) return;
      var added = FavHist.toggleFav(Player.active.id);
      if (added === 'full') { toast('收藏夹已满（200 款），先清理一些再收藏吧'); return; }
      this.textContent = added ? '❤️' : '🤍'; updateFavCount(); toast(added ? '❤️ 已收藏' : '已取消收藏');
    });
    el('playerHelp').addEventListener('click', function () { if (Player.active) { var g = Player.active; Player.end(); location.hash = '#/go/' + g.id; } });
    var deadBtn = el('playerDead');
    if (deadBtn) deadBtn.addEventListener('click', Player.reportDead);

    // handoff events
    el('handoffGo').addEventListener('click', Handoff.go);
    el('handoffBack').addEventListener('click', function () { location.hash = ''; route(); el('explore').scrollIntoView({ behavior: 'smooth' }); });

    // drawer events
    el('favBtn').addEventListener('click', function () { Drawer.open('fav'); });
    el('historyBtn').addEventListener('click', function () { Drawer.open('hist'); });
    el('drawerClose').addEventListener('click', Drawer.close);
    el('drawerOverlay').addEventListener('click', function (e) { if (e.target === el('drawerOverlay')) Drawer.close(); });
    // v1.7 FEAT-01: sync code panel actions
    el('syncClose').addEventListener('click', function () { el('syncPanel').hidden = true; });
    el('syncApply').addEventListener('click', function () {
      try {
        var merged = SyncCode.importCode(el('syncText').value);
        updateFavCount(); Drawer.refresh();
        el('syncPanel').hidden = true;
        toast(merged.added > 0
          ? ('已合并：新增 ' + merged.added + ' 款收藏（共 ' + merged.total + ' 款）')
          : ('已合并：没有新增收藏（共 ' + merged.total + ' 款）'));
      } catch (err) {
        toast('同步码无效，请检查是否完整复制');
      }
    });
    el('drawerOverlay').querySelectorAll('.drawer-tab').forEach(function (t) {
      t.addEventListener('click', function () {
        tab = t.dataset.tab;
        el('drawerOverlay').querySelectorAll('.drawer-tab').forEach(function (x) { x.classList.toggle('active', x === t); });
        // use closure variable
        Drawer.open(tab);
      });
    });

    // legal (privacy policy) — footer link injected
    var legalLink = document.createElement('a');
    legalLink.href = '#'; legalLink.textContent = '隐私政策'; legalLink.className = 'footer-link';
    legalLink.addEventListener('click', function (e) { e.preventDefault(); el('legalOverlay').hidden = false; document.body.style.overflow = 'hidden'; });
    var footerMeta = document.querySelector('.footer-meta');
    if (footerMeta) { footerMeta.appendChild(document.createTextNode(' · ')); footerMeta.appendChild(legalLink); }
    el('legalClose').addEventListener('click', function () { el('legalOverlay').hidden = true; document.body.style.overflow = ''; });
    el('legalOverlay').addEventListener('click', function (e) { if (e.target === el('legalOverlay')) { el('legalOverlay').hidden = true; document.body.style.overflow = ''; } });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (Shot.isOpen()) { Shot.close(); return; }
      closeModal(); Drawer.close();
      if (!el('playerLayer').hidden) { location.hash = ''; route(); }
      if (!el('handoffLayer').hidden) { location.hash = ''; route(); }
      if (!el('legalOverlay').hidden) el('legalOverlay').hidden = true;
    });

    // deep links (legacy ?g / ?s, plus ?play) + hash route
    try {
      var params = new URLSearchParams(window.location.search);
      var gParam = params.get('g');
      if (gParam) {
        var gid = +gParam;
        var target = FavHist.byId(gid);
        if (target) openModal(target.id);
        else {
          // long-tail deep link: the redirect tells us which chunk holds it
          var cParam = +(params.get('c') || 0);
          if (cParam > 0) DataLoader.loadChunk(cParam, function () {
            var t = FavHist.byId(gid); if (t) openModal(t.id);
          });
        }
      }
      var sParam = params.get('s');
      if (sParam) { el('heroSearch').value = sParam; el('inlineSearch').value = sParam; doSearch(sParam); }
      var playParam = params.get('play');
      if (playParam && !location.hash) location.hash = '#/play/' + (+playParam || 0);
      // PWA shortcut / share target: /?random=1 rolls the dice on launch
      if (params.get('random')) setTimeout(rollDice, 400);
    } catch (e) { /* best-effort */ }
    window.addEventListener('hashchange', route);
    route();

    Tracker.push('page_view', { source: location.hash ? 'deeplink' : (new URLSearchParams(location.search).get('src') === 'pwa' ? 'pwa' : 'direct') });
  }

  // drawer tab variable (shared with Drawer.open)
  var tab = 'fav';

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
