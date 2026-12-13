/* ============ PLAYVERSE — app logic ============ */
(function () {
  'use strict';

  var GAMES = (window.GAMES_DATA || []);
  var PAGE_SIZE = 30;

  var CAT_META = {
    '动作冒险': { icon: '🗡️', color: '#ff4d8d' },
    '解谜益智': { icon: '🧩', color: '#7c5cff' },
    '策略战棋': { icon: '♟️', color: '#ffcb45' },
    '角色扮演': { icon: '🐉', color: '#ff7a45' },
    '射击':     { icon: '🔫', color: '#ef4e4e' },
    '竞速体育': { icon: '🏎️', color: '#00c2ff' },
    '休闲街机': { icon: '🕹️', color: '#00e0c6' },
    '模拟经营': { icon: '🏗️', color: '#8bd450' },
    '3D':       { icon: '🧊', color: '#5b8cff' },
    '多人在线': { icon: '🌐', color: '#c56cff' },
    '儿童教育': { icon: '🎓', color: '#ff9ec4' },
    '其他':     { icon: '🎲', color: '#8b93b5' }
  };

  // cover: prefer a real captured gameplay frame; fall back to a designed gradient cover
  function hashStr(s) {
    var h = 0, i;
    for (i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i); h |= 0; }
    return Math.abs(h);
  }
  var GRADS = [
    ['#7c5cff', '#ff4d8d'], ['#00e0c6', '#0077b6'], ['#ffcb45', '#ff6b35'],
    ['#5b8cff', '#00e0c6'], ['#ff4d8d', '#7c5cff'], ['#8bd450', '#00a86b'],
    ['#ff7a45', '#ffcb45'], ['#c56cff', '#5b8cff']
  ];
  function catColor(cat) { return (CAT_META[cat] || CAT_META['其他']).color; }
  function catIcon(cat) { return (CAT_META[cat] || CAT_META['其他']).icon; }
  function fallbackStyle(g) {
    var p = GRADS[hashStr(g.name) % GRADS.length];
    return 'background:linear-gradient(135deg,' + p[0] + ',' + p[1] + ')';
  }
  function initials(name) {
    var w = name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5 ]/g, ' ').trim().split(/\s+/);
    return (w[0] || name).slice(0, 2).toUpperCase();
  }

  function hasCover(g) { return !!(g.cover); }

  function imgTag(g) {
    if (hasCover(g)) {
      // real captured gameplay frame (covers were auto-selected as the most vibrant)
      return '<img src="assets/covers/' + g.cover + '" alt="' + escapeAttr(g.name) +
        '" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'" />' +
        '<div class="cov-fallback cov-designed" style="' + fallbackStyle(g) + ';display:none">' + designedFace(g) + '</div>';
    }
    // no screenshot: designed cover with category colour, big icon and title
    return '<div class="cov-fallback cov-designed" style="' + fallbackStyle(g) + '">' + designedFace(g) + '</div>';
  }

  function designedFace(g) {
    var color = catColor(g.category);
    return '<div class="cov-design-inner" style="--accent:' + color + '">' +
      '<span class="cov-glyph">' + catIcon(g.category) + '</span>' +
      '<span class="cov-initials">' + escapeAttr(initials(g.name)) + '</span>' +
      '<span class="cov-shine"></span>' +
      '</div>';
  }

  function escapeAttr(s) {
    return String(s || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function stars(n) {
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  // ---- state ----
  var state = {
    cat: '全部',
    engine: '全部',
    sort: 'stars',
    playableOnly: false,
    query: '',
    shown: PAGE_SIZE
  };

  var el = function (id) { return document.getElementById(id); };

  function filtered() {
    var q = state.query.trim().toLowerCase();
    var out = GAMES.filter(function (g) {
      if (state.cat !== '全部' && g.category !== state.cat) return false;
      if (state.engine !== '全部' && g.engine !== state.engine) return false;
      if (state.playableOnly && !g.playUrl) return false;
      if (q) {
        var blob = (g.name + ' ' + g.fullName + ' ' + g.desc + ' ' + g.category + ' ' + g.engine + ' ' + g.topics.join(' ')).toLowerCase();
        if (blob.indexOf(q) === -1) return false;
      }
      return true;
    });
    if (state.sort === 'stars') out.sort(function (a, b) { return b.stars - a.stars; });
    else if (state.sort === 'updated') out.sort(function (a, b) { return (b.updated || '').localeCompare(a.updated || ''); });
    else if (state.sort === 'name') out.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (state.sort === 'random') out.sort(function () { return Math.random() - 0.5; });
    return out;
  }

  function cardHTML(g) {
    var badge = g.playUrl ? '<span class="play-badge">▶ 可玩</span>' : '';
    return '<article class="game-card" data-id="' + g.id + '">' +
      '<div class="card-cover">' + imgTag(g) +
      '<span class="cover-badge">★ ' + stars(g.stars) + '</span>' + badge + '</div>' +
      '<div class="card-body">' +
      '<div class="card-title">' + escapeAttr(g.name) + '</div>' +
      '<div class="card-desc">' + escapeAttr(g.desc || g.fullName) + '</div>' +
      '<div class="card-foot">' +
      '<span class="card-cat">' + escapeAttr(g.category) + '</span>' +
      '<span class="card-stars">⭐ ' + stars(g.stars) + '</span>' +
      '</div></div></article>';
  }

  function renderGrid() {
    var list = filtered();
    var grid = el('gameGrid');
    var slice = list.slice(0, state.shown);
    if (!slice.length) {
      grid.innerHTML = '<div class="empty"><h3>没有找到匹配的游戏</h3><p>换个关键词或筛选条件试试看～</p></div>';
    } else {
      grid.innerHTML = slice.map(cardHTML).join('');
    }
    el('resultCount').textContent = list.length;
    var lbl = [];
    if (state.cat !== '全部') lbl.push(state.cat);
    if (state.engine !== '全部') lbl.push(state.engine);
    if (state.playableOnly) lbl.push('仅可玩');
    el('activeFilterLabel').textContent = lbl.length ? '筛选：' + lbl.join(' · ') : '';
    el('loadMore').style.display = state.shown < list.length ? 'inline-block' : 'none';
    grid.querySelectorAll('.game-card').forEach(function (c) {
      c.addEventListener('click', function () { openModal(+c.dataset.id); });
    });
  }

  // ---- modal ----
  function openModal(id) {
    var g = GAMES.find(function (x) { return x.id === id; });
    if (!g) return;
    el('modalCover').innerHTML = imgTag(g);
    var tags = '<span>' + escapeAttr(g.category) + '</span><span class="eng">' + escapeAttr(g.engine) + '</span>' +
      (g.language ? '<span>' + escapeAttr(g.language) + '</span>' : '') +
      (g.license && g.license !== 'NOASSERTION' ? '<span>' + escapeAttr(g.license) + '</span>' : '');
    el('modalTags').innerHTML = tags;
    el('modalTitle').textContent = g.name;
    el('modalDesc').textContent = g.desc || '这位作者还没有写简介，点开源码看看它在做什么吧。';
    el('modalMeta').innerHTML =
      '<div>★ 星标<b>' + g.stars.toLocaleString() + '</b></div>' +
      '<div>🍴 Fork<b>' + g.forks.toLocaleString() + '</b></div>' +
      '<div>👤 作者<b>' + escapeAttr(g.owner) + '</b></div>' +
      '<div>🗓 更新<b>' + escapeAttr(g.updated || '—') + '</b></div>';
    var play = el('modalPlay');
    if (g.playUrl) {
      play.href = g.playUrl;
      play.textContent = '▶ 开始游戏';
      play.classList.remove('disabled');
    } else {
      play.href = '#';
      play.textContent = '暂无在线地址';
      play.classList.add('disabled');
    }
    el('modalCode').href = g.repoUrl;
    el('modalNote').textContent = g.playUrl
      ? '游戏在新标签页打开，若无法加载可能是作者已下线该地址——可去源码仓库自行运行。'
      : '该作品未提供公开在线地址，前往 GitHub 仓库可按 README 本地运行。';
    el('modalOverlay').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    el('modalOverlay').hidden = true;
    document.body.style.overflow = '';
  }

  function toast(msg) {
    var t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  // ---- init ----
  function init() {
    if (!GAMES.length) {
      el('gameGrid').innerHTML = '<div class="empty"><h3>数据尚未就绪</h3><p>请先运行采集脚本生成 data/games.js</p></div>';
    }

    // stats
    var cats = {}, engines = {}, playable = 0;
    var latest = '';
    GAMES.forEach(function (g) {
      cats[g.category] = (cats[g.category] || 0) + 1;
      engines[g.engine] = 1;
      if (g.playUrl) playable++;
      if (g.updated > latest) latest = g.updated;
    });
    el('statGames').textContent = GAMES.length.toLocaleString();
    el('statCats').textContent = Object.keys(cats).length;
    el('statPlayable').textContent = playable.toLocaleString();
    el('statUpdated').textContent = latest ? latest.slice(0, 7) : '—';

    // engine filter options
    var sortedEngines = Object.keys(engines).sort();
    var engSel = el('engineFilter');
    sortedEngines.forEach(function (e) {
      var o = document.createElement('option'); o.value = e; o.textContent = e; engSel.appendChild(o);
    });

    // category cards
    var catOrder = Object.keys(CAT_META).filter(function (c) { return cats[c]; });
    catOrder.sort(function (a, b) { return cats[b] - cats[a]; });
    el('catGrid').innerHTML = catOrder.map(function (c) {
      var m = CAT_META[c];
      return '<div class="cat-card" style="--c:' + m.color + '" data-cat="' + c + '">' +
        '<div class="cat-ico">' + m.icon + '</div>' +
        '<div><div class="cat-name">' + c + '</div><div class="cat-count">' + cats[c] + ' 款游戏</div></div></div>';
    }).join('');
    el('catGrid').querySelectorAll('.cat-card').forEach(function (c) {
      c.addEventListener('click', function () {
        state.cat = c.dataset.cat;
        state.shown = PAGE_SIZE;
        document.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x.dataset.cat === state.cat); });
        renderGrid();
        document.getElementById('explore').scrollIntoView({ behavior: 'smooth' });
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
        b.classList.add('active');
        renderGrid();
      });
      chipWrap.appendChild(b);
    });

    // trending
    var top = GAMES.slice().sort(function (a, b) { return b.stars - a.stars; }).slice(0, 5);
    el('trendRow').innerHTML = top.map(function (g, i) {
      return '<div class="trend-card" data-id="' + g.id + '">' +
        '<span class="trend-rank">' + (i + 1) + '</span>' + imgTag(g) +
        '<div class="trend-overlay"><h4>' + escapeAttr(g.name) + '</h4>' +
        '<div class="t-meta"><span>★ ' + stars(g.stars) + '</span><span>· ' + escapeAttr(g.category) + '</span></div></div></div>';
    }).join('');
    el('trendRow').querySelectorAll('.trend-card').forEach(function (c) {
      c.addEventListener('click', function () { openModal(+c.dataset.id); });
    });

    renderGrid();

    // events
    el('loadMore').addEventListener('click', function () { state.shown += PAGE_SIZE; renderGrid(); });
    engSel.addEventListener('change', function () { state.engine = engSel.value; state.shown = PAGE_SIZE; renderGrid(); });
    el('sortFilter').addEventListener('change', function () { state.sort = el('sortFilter').value; state.shown = PAGE_SIZE; renderGrid(); });
    el('playableOnly').addEventListener('change', function () { state.playableOnly = el('playableOnly').checked; state.shown = PAGE_SIZE; renderGrid(); });

    function doSearch(v) {
      state.query = v; state.shown = PAGE_SIZE; renderGrid();
      document.getElementById('explore').scrollIntoView({ behavior: 'smooth' });
    }
    el('heroSearchBtn').addEventListener('click', function () { doSearch(el('heroSearch').value); });
    el('heroSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(el('heroSearch').value); });
    var inlineT;
    el('inlineSearch').addEventListener('input', function () {
      clearTimeout(inlineT);
      var v = el('inlineSearch').value;
      inlineT = setTimeout(function () { state.query = v; state.shown = PAGE_SIZE; renderGrid(); }, 180);
    });

    el('randomBtn').addEventListener('click', function () {
      var pool = filtered().length ? filtered() : GAMES;
      var pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) { toast('🎲 手气不错：' + pick.name); openModal(pick.id); }
    });

    el('modalClose') && el('modalClose').addEventListener('click', closeModal);
    document.querySelector('.modal-close').addEventListener('click', closeModal);
    el('modalOverlay').addEventListener('click', function (e) { if (e.target === el('modalOverlay')) closeModal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

    // ---- deep links: ?g=<id> opens a game, ?s=<term> pre-runs a search ----
    try {
      var params = new URLSearchParams(window.location.search);
      var gParam = params.get('g');
      if (gParam) {
        var target = GAMES.find(function (x) { return x.id === +gParam; });
        if (target) openModal(target.id);
      }
      var sParam = params.get('s');
      if (sParam) {
        el('heroSearch').value = sParam;
        el('inlineSearch').value = sParam;
        doSearch(sParam);
      }
    } catch (e) { /* deep link is best-effort */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
