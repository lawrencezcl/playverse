/* ============ PLAYVERSE — app logic (v2, R-01~R-11) ============ */
(function () {
  'use strict';

  var GAMES = (window.GAMES_DATA || []);   // CORE: premium playable (first paint)
  var ALL = GAMES.slice();                 // working set, grows as tail chunks load
  // AI-made games (GPT-6.3 Astra collection) are merged into the working set so
  // search / genre filters / detail deep-links find them, while still getting a
  // dedicated high-weight shelf above the fold. Dedup by id against the core set.
  var AI_GAMES = (window.AI_GAMES_DATA || []);
  (function mergeAI() {
    var ids = {}; ALL.forEach(function (g) { ids[g.id] = 1; });
    var added = 0;
    AI_GAMES.forEach(function (g) { if (!ids[g.id]) { ALL.push(g); ids[g.id] = 1; added++; } });
    // keep the headline catalogue stats honest: AI picks are part of the library now.
    if (added && window.__TOTAL__) window.__TOTAL__ += added;
    if (added && window.__PLAYABLE__) {
      window.__PLAYABLE__ += AI_GAMES.filter(function (g) { return g.playUrl; }).length;
    }
  })();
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
    game_report_dead: '用户标记打不开', error: 'JS错误/iframe超时',
    share_click: '点击分享(系统分享或复制链接)', embed_copy: '复制站内嵌入代码',
    lang_switch: '切换中英文界面'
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

  // Genre keys ARE the Chinese literals stored in data/games.js — they are data, not
  // copy. Never rename them: filters, recommendations and 600+ generated SEO pages
  // match on them. Localization happens at display time through CAT_EN.
  var CAT_EN = {
    '动作冒险': 'Action & Adventure', '解谜益智': 'Puzzle', '策略战棋': 'Strategy',
    '角色扮演': 'RPG', '射击': 'Shooter', '竞速体育': 'Racing & Sports',
    '休闲街机': 'Casual & Arcade', '模拟经营': 'Simulation', '3D': '3D',
    '多人在线': 'Multiplayer', '儿童教育': 'Kids & Learning', '其他': 'More'
  };

  // Every URL the shell loads is root-absolute on purpose: index.html is also served at
  // /embed/g-<id>, and a relative "data/games.js" would resolve to /embed/data/games.js there.

  // ============ i18n (v1.8): served HTML is English, Chinese is applied at runtime ============
  var STR = {
    en: {
      'nav.explore': 'Explore', 'nav.categories': 'Genres', 'nav.trending': 'Trending', 'nav.about': 'About',
      'hdr.fav': 'My favorites', 'hdr.hist': 'Recently played', 'hdr.random': 'Surprise me',
      'hdr.install': 'Install to your home screen — works offline',
      'topbar.tag': '🎮 Curated open-source web games',
      'topbar.right': 'Free forever · Open source · Click and play',
      'hero.title': 'The whole internet’s<br /><em>best browser games</em><br />in one arcade',
      'hero.sub.pre': 'From GitHub open-source projects to indie makers — ', 'hero.sub.mid': ' free browser games, sorted by genre. Play them right here, read the source whenever you want. Looking for three.js games? This is the shelf.',
      'hero.search.ph': 'Search a game, a genre, a tech stack…', 'hero.search.btn': 'Search',
      'stat.games': 'Games indexed', 'stat.cats': 'Genres', 'stat.playable': 'Playable now', 'stat.updated': 'Last updated',
      'quick.title': 'Play right now', 'quick.desc': 'No download, no sign-up — click and you are in',
      'quick.all': 'All games →', 'quick.badge': '▶ Click & play',
      'ai.title': 'AI-made games', 'ai.desc': 'Fresh games built with AI — play them right in your browser', 'ai.all': 'Explore more →', 'ai.badge': '✦ AI pick',
      'fresh.badge': '✦ New',
      'fresh.title': 'Fresh on the shelf', 'fresh.desc': 'Newly indexed and playable right now',
      'fresh.all': 'Browse everything →',
      'cats.title': 'Browse by genre', 'cats.desc': 'Pick the mood you are in',
      'cat.count': '{n} games',
      'trend.title': 'Trending picks', 'trend.desc': 'The community’s most-starred work', 'trend.all': 'See all →',
      'playable.tag': ' · playable here',
      'explore.title': 'The whole library', 'explore.desc': 'games, take your time',
      'filter.all': 'All', 'filter.engineAll': 'All engines', 'filter.playable': 'Playable only',
      'filter.playableTip': 'Show only games you can play in the browser',
      'filter.engineAria': 'Filter by engine', 'filter.sortAria': 'Sort order',
      'sort.stars': '★ Most popular', 'sort.updated': 'Recently updated', 'sort.name': 'Name A–Z', 'sort.random': 'Shuffle',
      'inline.ph': 'Search within these results…', 'loadmore': 'Load more games',
      'active.filter': 'Filtered: ',
      'about.title': 'About PLAYVERSE',
      'about.p1': 'PLAYVERSE is a <strong>free, open-source</strong> arcade of browser games. We collect JavaScript / HTML5 games that are already published and actually playable, sort them into genres, and put them behind one front door.',
      'about.p2': 'Every entry keeps its original source and open-source licence. “Play” opens the game in-site; if the author’s site refuses embedding we hand you off through an interstitial. “View source” goes straight to the GitHub repo — backing the original author is how open source is supposed to work. A small amount of on-page advertising funds the site.',
      'about.b1': '⚖️ Open-source licences respected', 'about.b2': '🔓 Free forever',
      'about.b3': '🌐 Click and play', 'about.b4': '❤️ Favouriting works offline',
      'about.cardTop': 'Data comes from', 'about.cardP': 'Every entry starts from public search and GitHub open-source repositories, then gets de-duplicated, classified and curated.',
      'footer.p': 'A curated shelf of the internet’s best open-source JS games · directory only, every game belongs to its author',
      'footer.meta': 'Built for players & makers. 🧡', 'footer.privacy': 'Privacy policy',
      'seo.index': 'Three.js games index', 'seo.aria': 'Game index',
      'modal.aria': 'Game details', 'modal.close': 'Close', 'modal.play': 'Start game',
      'modal.fav': 'Save', 'modal.faved': 'Saved', 'modal.favTip': 'Save this game',
      'modal.code': '‹/› View source', 'modal.zoom': '⤢ Full screenshot',
      'modal.descEmpty': 'The author has not written a description yet — open the source and see what it does.',
      'modal.star': '★ Stars', 'modal.fork': '🍴 Forks', 'modal.author': '👤 Author', 'modal.updated': '🗓 Updated',
      'modal.noteEmbed': 'Plays right here. If loading ever fails you can open it in a new tab.',
      'modal.noteNoEmbed': 'That site refuses embedding, so we route you through an interstitial to the author’s page.',
      'modal.noteNoUrl': 'No public play URL for this one — open the GitHub repo and run it from the README.',
      'modal.related': 'Similar games · same genre',
      'card.playable': '▶ Playable', 'card.zoom': 'View full screenshot', 'card.fav': 'Save', 'card.unfav': 'Remove from favorites',
      'empty.title': 'No games match', 'empty.desc': 'Try another keyword or loosen the filters.',
      'empty.data': 'Catalogue not ready', 'empty.dataDesc': 'Run the data scripts to generate data/games.js.',
      'shot.play': '▶ Play', 'shot.close': 'Close screenshot', 'shot.prev': 'Previous', 'shot.next': 'Next',
      'shot.hint': 'Double-tap to zoom · pinch · drag to look around · ← → to page',
      'shot.alt': ' gameplay screenshot',
      'player.back': '← Back to library', 'player.backTip': 'Go back', 'player.loading': '🎮 Loading the game…',
      'player.favTip': 'Save', 'player.newtab': '↗ New tab', 'player.newtabTip': 'Open in a new tab',
      'player.help': 'Won’t load?', 'player.helpTip': 'Switch to the interstitial page instead',
      'player.dead': 'Report broken', 'player.deadTip': 'Tell us this game no longer works', 'player.close': 'Close',
      'handoff.kicker': 'Leaving for the author’s site',
      'handoff.desc': 'This game is made by {owner}. We cannot embed it here, so you can either continue to the author’s site or pick something playable in-site instead.',
      'handoff.descUnknown': 'This game is made by an open-source author. We cannot embed it here, so you can either continue to the author’s site or pick something playable in-site instead.',
      'handoff.go': 'Continue to the game →', 'handoff.back': 'Stay, pick another',
      'handoff.note': 'All rights belong to the original authors; PLAYVERSE only points at them.',
      'handoff.relTitle': 'Play these right here first 👇',
      'drawer.aria': 'My games', 'drawer.fav': '❤️ My favorites', 'drawer.hist': '🕑 Recently played', 'drawer.close': 'Close',
      'drawer.emptyFav': 'Nothing saved yet — go find something worth a ❤️',
      'drawer.emptyHist': 'No plays yet — go start a round',
      'drawer.go': 'Explore games →', 'drawer.footHist': 'Showing the last {n}', 'drawer.footFav': '{n} saved',
      'hist.label': 'Recent searches', 'hist.clear': 'Clear',
      'sync.export': 'Export sync code', 'sync.import': 'Import sync code',
      'sync.ph': 'Tap “Export sync code” to generate one, or paste a code from another device here and tap “Import & merge”',
      'sync.apply': 'Import & merge', 'sync.collapse': 'Collapse',
      'sync.tipDefault': 'A sync code contains your favorites and recent plays. It is generated and parsed on this device only — it never touches a server. Paste the same code on another device to merge them.',
      'sync.tipExported': 'Sync code ready ({fav} favorites · {hist} recent plays). Copy it, then tap “Import sync code” on your other device and paste. Nothing is uploaded.',
      'sync.tipImport': 'Paste the code from your other device below, then tap “Import & merge”. It is parsed on this device only — nothing is uploaded.',
      'toast.favFull': 'Favorites are full (200) — clear a few before saving more',
      'toast.faved': '❤️ Saved', 'toast.unfaved': 'Removed from favorites',
      'toast.noUrl': 'This one has no public play URL yet',
      'toast.offline': 'You are offline: the catalogue still works, games need a connection',
      'toast.offlineEnter': 'Offline — the catalogue is still browsable, games need a connection',
      'toast.synced': 'Sync code generated — copy it to your other device',
      'toast.mergedNew': 'Merged: {added} new favorites ({total} total)',
      'toast.mergedNone': 'Merged: nothing new to add ({total} total)',
      'toast.syncBad': 'That sync code is not valid — check you copied it completely',
      'toast.installed': 'Installed — see you on the home screen 🎮',
      'toast.dead': 'Thanks — we will pull broken listings',
      'toast.random': '🎲 Surprise: ', 'toast.noCover': 'No screenshot for this game yet',
      'ad.label': 'Sponsored', 'ad.favTitle': 'Found one you like?', 'ad.favSub': 'Save it and pick up where you left off',
      'ops.fallback': 'Curated',
      'offline.bar': '📡 You are offline: the catalogue and screenshots you already saw still load, games need a connection',
      'a2hs.text': '📲 Add PLAYVERSE to your home screen: tap “Share” in Safari → “Add to Home Screen”. Next time it opens instantly and the catalogue works offline.',
      'a2hs.close': 'Dismiss install hint',
      'share.btn': '↗ Share', 'share.tip': 'Copy a link to this game', 'share.copied': 'Link copied — paste it anywhere',
      'share.failed': 'Could not copy the link', 'share.title': 'Play {name} free in your browser on PLAYVERSE',
      'embed.btn': '⟨⟩ Embed on your site', 'embed.tip': 'Get the iframe snippet',
      'share.head': 'Share “{name}”', 'share.copy': '⧉ Copy link', 'share.native': '⤴ System share…',
      'share.note': 'The link goes to this game’s own page, where the author is credited — sharing it is how a small arcade like this gets found.',
      'embed.head': 'Put this game on your own page', 'embed.label': 'Paste this into your HTML',
      'embed.copy': '⧉ Copy embed code',
      'embed.note': 'The player keeps the game name, the author credit and one link back to PLAYVERSE — please leave all three in.',
      'embed.hide': 'Show the embed code', 'embed.nf': 'This game is no longer on the PLAYVERSE shelf.',
      'lang.tip': 'Language',
      'legal.title': 'Privacy policy',
      'legal.intro': 'PLAYVERSE is a free, open-source directory of browser games. We take your privacy seriously, so this page says exactly what the site collects and what it never touches.',
      'legal.h1': '1. Local storage',
      'legal.p1': 'Your favorites, recent plays, search history and interface settings are kept in your browser (localStorage) and are never uploaded to our servers. Clearing your browser data removes them instantly. There is no account system, so we do not collect names, e-mail addresses or other personal identifiers. A “sync code” is your favorites and recent plays encoded on this device; importing parses it locally too, so it never leaves the device or passes through a server.',
      'legal.h2': '2. Usage statistics',
      'legal.p2': 'To improve the site we record anonymous interaction events — game clicks, play sessions, search keywords and language switches. Each event carries a random anonymous id used only to measure how well in-site play works and which games people enjoy. No cross-site tracking cookies are set. If a third-party analytics tool (GA4, Umami…) is ever enabled, this policy is updated first.',
      'legal.h3': '3. Advertising',
      'legal.p3': 'Advertising may appear on the site to fund its operation, and every placement is labelled. Today the slots show our own recommendations and load no third-party ad scripts. If an ad network is connected, its name, its use of cookies and the opt-out links it provides will be described here before a single ad is served.',
      'legal.h4': '4. External links and embedded content',
      'legal.p4': '“Start game” may load the author’s site inside an iframe here, or route you through an interstitial to a third-party page. Those sites have their own privacy policies, which we neither control nor accept responsibility for. The games and their artwork belong to their authors.',
      'legal.h5': '5. Children',
      'legal.p5': 'The site is aimed at a general audience. Children should browse it with a guardian’s guidance and keep playing time reasonable.',
      'legal.h6': '6. Contact',
      'legal.p6': 'Questions about this policy? Open an issue on GitHub: <a href="https://github.com/lawrencezcl/playverse" target="_blank" rel="noopener">lawrencezcl/playverse</a>.',
      'legal.updated': 'Last updated: 2026-12-16'
    },
    zh: {
      'nav.explore': '探索游戏', 'nav.categories': '分类', 'nav.trending': '热门榜', 'nav.about': '关于',
      'hdr.fav': '我的收藏', 'hdr.hist': '最近游玩', 'hdr.random': '手气不错',
      'hdr.install': '安装到主屏，离线也能打开',
      'topbar.tag': '🎮 全网开源小游戏精选', 'topbar.right': '完全免费 · 开源收集 · 即点即玩',
      'hero.title': '把整个互联网<br /><em>好玩的 JS 小游戏</em><br />装进一个网站',
      'hero.sub.pre': '从 GitHub 开源项目到独立开发者作品，精选 ', 'hero.sub.mid': ' 款免费浏览器小游戏。按类型整理，点开就能在站内玩，源码随便看。',
      'hero.search.ph': '搜索游戏名、类型、技术栈…', 'hero.search.btn': '搜索',
      'stat.games': '收录游戏', 'stat.cats': '游戏分类', 'stat.playable': '可直接玩', 'stat.updated': '最近更新',
      'quick.title': '现在就能玩', 'quick.desc': '不用下载、不用注册，点开直接开一局',
      'quick.all': '全部游戏 →', 'quick.badge': '▶ 即点即玩',
      'ai.title': 'AI 生成游戏精选', 'ai.desc': '用 AI 制作的新鲜游戏，浏览器里直接开玩', 'ai.all': '探索更多 →', 'ai.badge': '✦ AI 精选',
      'fresh.badge': '✦ 新上架',
      'fresh.title': '新鲜上架', 'fresh.desc': '刚收录、现在就能玩',
      'fresh.all': '逛全部游戏 →',
      'cats.title': '按类型探索', 'cats.desc': '挑一个你今天的心情', 'cat.count': '{n} 款游戏',
      'trend.title': '热门精选', 'trend.desc': '社区星标最高的作品', 'trend.all': '查看全部 →',
      'playable.tag': ' · 站内可玩',
      'explore.title': '全部游戏库', 'explore.desc': ' 款游戏，慢慢挑',
      'filter.all': '全部', 'filter.engineAll': '全部引擎', 'filter.playable': '仅可玩',
      'filter.playableTip': '只显示可直接在线玩的游戏',
      'filter.engineAria': '按技术筛选', 'filter.sortAria': '排序方式',
      'sort.stars': '★ 最热门', 'sort.updated': '最近更新', 'sort.name': '名称 A–Z', 'sort.random': '随机打乱',
      'inline.ph': '在当前结果中搜索…', 'loadmore': '加载更多游戏', 'active.filter': '筛选：',
      'about.title': '关于 PLAYVERSE',
      'about.p1': '这是一个<strong>免费、开源</strong>的浏览器小游戏聚合站。我们从公开网络与 GitHub 上收集已经发布、可玩、有趣的 JavaScript / HTML5 游戏项目，按类型整理成一个统一入口，精选后可在站内直接试玩。',
      'about.p2': '每款游戏都保留原始出处与开源许可信息。点「开始游戏」优先在站内试玩，若作者站禁止嵌入则进入中转页前往；点「查看源码」直达 GitHub 仓库——支持原作者，才是开源生态的正确打开方式。少量展示广告用于支持站点运营。',
      'about.b1': '⚖️ 尊重开源许可', 'about.b2': '🔓 完全免费', 'about.b3': '🌐 即点即玩', 'about.b4': '❤️ 收藏回访',
      'about.cardTop': '数据来自', 'about.cardP': '全部条目源于公开搜索与 GitHub 开源仓库，经去重、分类与整理生成。',
      'footer.p': '收录全网好玩的开源 JS 小游戏 · 数据仅供导航展示，游戏版权归各自作者所有',
      'footer.meta': 'Built for players & makers. 🧡', 'footer.privacy': '隐私政策',
      'seo.index': 'Three.js 小游戏索引', 'seo.aria': '游戏索引',
      'modal.aria': '游戏详情', 'modal.close': '关闭', 'modal.play': '开始游戏',
      'modal.fav': '收藏', 'modal.faved': '已收藏', 'modal.favTip': '收藏这款游戏', 'modal.code': '‹/› 查看源码',
      'modal.zoom': '⤢ 看大图',
      'modal.descEmpty': '这位作者还没有写简介，点开源码看看它在做什么吧。',
      'modal.star': '★ 星标', 'modal.fork': '🍴 Fork', 'modal.author': '👤 作者', 'modal.updated': '🗓 更新',
      'modal.noteEmbed': '可直接在站内试玩；若加载失败会提供「新标签打开」。',
      'modal.noteNoEmbed': '该站不支持站内嵌入，将进入中转页后前往作者网站。',
      'modal.noteNoUrl': '该作品未提供公开在线地址，前往 GitHub 仓库可按 README 本地运行。',
      'modal.related': '相似游戏 · 同分类',
      'card.playable': '▶ 可玩', 'card.zoom': '看大图', 'card.fav': '收藏', 'card.unfav': '取消收藏',
      'empty.title': '没有找到匹配的游戏', 'empty.desc': '换个关键词或筛选条件试试看～',
      'empty.data': '数据尚未就绪', 'empty.dataDesc': '请先运行数据脚本生成 data/games.js',
      'shot.play': '▶ 开一局', 'shot.close': '关闭大图', 'shot.prev': '上一张', 'shot.next': '下一张',
      'shot.hint': '双击放大 · 双指缩放 · 拖动看细节 · ← → 换一张', 'shot.alt': ' 游戏画面',
      'player.back': '← 返回游戏库', 'player.backTip': '返回', 'player.loading': '🎮 正在加载游戏…',
      'player.favTip': '收藏', 'player.newtab': '↗ 新标签', 'player.newtabTip': '在新标签打开',
      'player.help': '打不开？', 'player.helpTip': '改用中转页继续', 'player.dead': '反馈失效',
      'player.deadTip': '反馈游戏已失效', 'player.close': '关闭',
      'handoff.kicker': '即将前往作者网站',
      'handoff.desc': '这款游戏来自 {owner}，本站无法直接嵌入。你可以继续前往作者网站游玩，或换一款在站内直接玩。',
      'handoff.descUnknown': '这款游戏来自开源作者，本站无法直接嵌入。你可以继续前往作者网站游玩，或换一款在站内直接玩。',
      'handoff.go': '继续前往游戏 →', 'handoff.back': '返回，换一款',
      'handoff.note': '游戏版权归原作者所有，本站仅提供导航服务',
      'handoff.relTitle': '先在站内玩这些 👇',
      'drawer.aria': '我的游戏', 'drawer.fav': '❤️ 我的收藏', 'drawer.hist': '🕑 最近游玩', 'drawer.close': '关闭',
      'drawer.emptyFav': '还没有收藏，去逛逛点个 ❤️ 吧', 'drawer.emptyHist': '还没有游玩记录，去玩一局吧',
      'drawer.go': '去探索游戏 →', 'drawer.footHist': '仅显示最近 {n} 款', 'drawer.footFav': '已收藏 {n} 款',
      'hist.label': '最近搜索', 'hist.clear': '清空',
      'sync.export': '导出同步码', 'sync.import': '导入同步码',
      'sync.ph': '点「导出同步码」生成，或把另一台设备的同步码粘贴到这里再点「导入并合并」',
      'sync.apply': '导入并合并', 'sync.collapse': '收起',
      'sync.tipDefault': '同步码包含你的收藏与最近游玩记录，只在本机生成与解析，不会上传服务器。在另一台设备粘贴同一串同步码即可合并。',
      'sync.tipExported': '已生成同步码（{fav} 款收藏 · {hist} 条最近游玩）。复制这串码，在另一台设备点「导入同步码」粘贴即可合并；同步码只在本机生成，不会上传。',
      'sync.tipImport': '把另一台设备的同步码粘贴到下面，再点「导入并合并」。同步码只在本机解析，不会上传。',
      'toast.favFull': '收藏夹已满（200 款），先清理一些再收藏吧',
      'toast.faved': '❤️ 已收藏', 'toast.unfaved': '已取消收藏', 'toast.noUrl': '这款游戏暂无在线地址',
      'toast.offline': '现在没有网络：目录能看，游戏本体要联网才能开',
      'toast.offlineEnter': '已离线：目录还能看，游戏需要联网',
      'toast.synced': '同步码已生成，复制去另一台设备导入',
      'toast.mergedNew': '已合并：新增 {added} 款收藏（共 {total} 款）',
      'toast.mergedNone': '已合并：没有新增收藏（共 {total} 款）',
      'toast.syncBad': '同步码无效，请检查是否完整复制',
      'toast.installed': '已安装，主屏见 🎮', 'toast.dead': '已收到反馈，我们会尽快下架失效游戏',
      'toast.random': '🎲 手气不错：', 'toast.noCover': '这款游戏还没有截图',
      'ad.label': '推广', 'ad.favTitle': '喜欢这款游戏？', 'ad.favSub': '收藏它，下次接着玩',
      'ops.fallback': '精选',
      'offline.bar': '📡 当前离线：目录和已看过的封面还能看，游戏本体需要联网才能打开',
      'a2hs.text': '📲 把 PLAYVERSE 加到主屏：点 Safari 底部「分享」→「添加到主屏幕」，下次点开即玩、离线也能翻目录。',
      'a2hs.close': '关闭安装提示',
      'share.btn': '↗ 分享', 'share.tip': '复制这款游戏链接', 'share.copied': '链接已复制，可直接粘贴',
      'share.failed': '复制失败', 'share.title': '在 PLAYVERSE 免费试玩《{name}》',
      'embed.btn': '⟨⟩ 在站点内嵌', 'embed.tip': '获取 iframe 嵌入代码',
      'share.head': '分享《{name}》', 'share.copy': '⧉ 复制链接', 'share.native': '⤴ 系统分享…',
      'share.note': '链接指向这款游戏的独立页面，页面上有完整作者署名——分享它，就是这个小站被更多人找到的方式。',
      'embed.head': '把这款游戏放到你自己的页面', 'embed.label': '把这段贴进你的 HTML',
      'embed.copy': '⧉ 复制嵌入代码',
      'embed.note': '播放器会保留游戏名、作者署名和一条回链 PLAYVERSE，请三条都留下。',
      'embed.hide': '显示嵌入代码', 'embed.nf': '这款游戏已不在 PLAYVERSE 目录中。',
      'lang.tip': '语言',
      'legal.title': '隐私政策',
      'legal.intro': 'PLAYVERSE 是一个免费的开源小游戏导航站。我们重视你的隐私，本政策说明本站如何收集与使用信息。',
      'legal.h1': '1. 本地存储',
      'legal.p1': '你的收藏、最近游玩记录、搜索历史与界面设置保存在浏览器本地（localStorage），不会上传到本站服务器。你可以随时清除浏览器数据删除这些信息。本站不设账号系统，不收集姓名、邮箱等个人身份信息；「收藏同步码」仅在本机由收藏与最近游玩记录编码生成，导入时也只在本机解析，不会上传或经过任何服务器。',
      'legal.h2': '2. 使用统计',
      'legal.p2': '为优化站点，我们记录匿名交互事件（如游戏点击、试玩开始、搜索词、语言切换），这些事件带随机匿名标识，仅用于统计站内承接率与热点内容，不写入跨站跟踪 Cookie。未来若启用第三方分析（如 GA4 / Umami），将遵循其隐私政策，并先在此更新说明。',
      'legal.h3': '3. 广告',
      'legal.p3': '本站可能展示广告以支持运营，每个广告位都会明确标注。当前广告位使用自家推荐占位，不加载第三方广告脚本。若接入广告平台，我们会在放出第一条广告之前，在此说明其名称、Cookie 使用情况与退出方式。',
      'legal.h4': '4. 外部链接与嵌入内容',
      'legal.p4': '点「开始游戏」可能在站内 iframe 中加载作者网站，或经中转页前往第三方网站。这些网站的隐私政策由其各自所有，本站不对其内容负责。游戏及其素材版权归原作者所有。',
      'legal.h5': '5. 未成年人',
      'legal.p5': '本站面向一般受众，建议未成年人在监护人指导下使用，注意合理安排游戏时间。',
      'legal.h6': '6. 联系我们',
      'legal.p6': '如对本政策有疑问，可通过 GitHub 仓库 <a href="https://github.com/lawrencezcl/playverse" target="_blank" rel="noopener">lawrencezcl/playverse</a> 提出 issue。',
      'legal.updated': '更新日期：2026-12-16'
    }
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

  var I18N = (function () {
    var saved = null;
    try { saved = Storage.get('pv_lang', null); } catch (e) {}
    // /?lang=zh|en wins over everything: the Chinese SEO pages under /zh/ link into the
    // app with it, so a crawler-friendly Chinese entry point still lands on a Chinese UI.
    var param = null;
    try { param = new URLSearchParams(location.search).get('lang'); } catch (e) {}
    var guess = (navigator.language || '').toLowerCase();
    var lang = (param === 'zh' || param === 'en') ? param
      : ((saved === 'zh' || saved === 'en') ? saved : (guess.indexOf('zh') === 0 ? 'zh' : 'en'));
    function t(key, vars) {
      var s = (STR[lang] && STR[lang][key]) || STR.en[key] || key;
      if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; });
      return s;
    }
    function applyStatic() {
      document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
      document.documentElement.setAttribute('data-lang', lang);
      var i, nodes;
      nodes = document.querySelectorAll('[data-i18n]');
      for (i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
      nodes = document.querySelectorAll('[data-i18n-html]');
      for (i = 0; i < nodes.length; i++) nodes[i].innerHTML = t(nodes[i].getAttribute('data-i18n-html'));
      nodes = document.querySelectorAll('[data-i18n-ph]');
      for (i = 0; i < nodes.length; i++) nodes[i].setAttribute('placeholder', t(nodes[i].getAttribute('data-i18n-ph')));
      nodes = document.querySelectorAll('[data-i18n-title]');
      for (i = 0; i < nodes.length; i++) {
        nodes[i].setAttribute('title', t(nodes[i].getAttribute('data-i18n-title')));
        nodes[i].setAttribute('aria-label', t(nodes[i].getAttribute('data-i18n-title')));
      }
      // dialogs and <select>s want the accessible name without a hover tooltip
      nodes = document.querySelectorAll('[data-i18n-aria]');
      for (i = 0; i < nodes.length; i++) nodes[i].setAttribute('aria-label', t(nodes[i].getAttribute('data-i18n-aria')));
      var sel = document.getElementById('langBtn');
      if (sel) sel.textContent = lang === 'zh' ? 'EN' : '中文';
    }
    return {
      get: function () { return lang; },
      t: t,
      applyStatic: applyStatic,
      isZh: function () { return lang === 'zh'; },
      // Data files carry one string per copy slot (ops.json titles, ads.json fallbacks).
      // Prefer the field for the active language, fall back to the other one.
      pick: function (en, zh) { return lang === 'zh' ? (zh || en || '') : (en || zh || ''); },
      label: function (cat) { return lang === 'zh' ? cat : (CAT_EN[cat] || cat); },
      set: function (next) {
        if (next !== 'zh' && next !== 'en') return lang;
        lang = next;
        try { Storage.set('pv_lang', lang); } catch (e) {}
        return lang;
      },
      remember: function () { try { Storage.set('pv_lang', lang); } catch (e) {} },
      toggle: function () { return I18N.set(lang === 'zh' ? 'en' : 'zh'); }
    };
  })();
  function t(k, v) { return I18N.t(k, v); }
  function catLabel(c) { return I18N.label(c); }

  // Genre keys are Chinese in the data, so an English visitor typing "racing" would
  // otherwise match nothing. Search reads this instead of the raw category.
  function catWords(g) { return g.category + ' ' + (CAT_EN[g.category] || '') + ' ' + (CAT_EN[g.category] || '').toLowerCase(); }

  // "原生 JS" is the only Chinese value in the engine taxonomy. The option VALUE stays the
  // data string (filtering compares g.engine directly); only what the visitor reads changes.
  var ENGINE_EN = { '原生 JS': 'Vanilla JS' };
  function engLabel(e) { return (!I18N.isZh() && ENGINE_EN[e]) ? ENGINE_EN[e] : (e || ''); }

  // Catalogue titles stay in their source language. English chrome must not paint
  // CJK names: the homepage test walks every visible text node on lang=en.
  function displayName(g) {
    if (!g) return '';
    if (!I18N.isZh() && g.nameEn) return g.nameEn;
    var n = g.name || '';
    if (!I18N.isZh() && /[\u4e00-\u9fff]/.test(n)) {
      var latin = n.replace(/[\u3400-\u9fff\u3040-\u30ff]+/g, ' ').replace(/[／·]/g, ' ').replace(/\s+/g, ' ').trim();
      if (latin.length >= 2) return latin;
      var host = String(g.fullName || '').split('/')[0].trim();
      if (host) return host;
    }
    return n;
  }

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
      '<span class="cov-initials">' + escapeAttr(initials(displayName(g))) + '</span>' +
      '<span class="cov-shine"></span></div>';
  }
  // eager=true (FEAT-06): above-the-fold quick-rail covers should not be lazy —
  // they are the LCP candidates on a phone. Default stays lazy.
  function imgTag(g, eager) {
    var load = eager
      ? 'loading="eager" fetchpriority="high" decoding="async"'
      : 'loading="lazy" decoding="async"';
    if (hasCover(g)) {
      return '<img src="/assets/covers/' + escapeAttr(g.cover) + '" alt="' + escapeAttr(displayName(g)) + '" ' + load +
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
        var tags = (g.tags || g.topics || []).join(' ');
        var blob = (g.name + ' ' + (g.nameEn || '') + ' ' + (g.slug || '') + ' ' + (g.owner || '') + ' ' +
          (g.fullName || '') + ' ' + (g.summary || '') + ' ' + (g.desc || '') + ' ' + (g.model || g.modelTag || '') + ' ' +
          catWords(g) + ' ' + (g.engine || '') + ' ' + tags).toLowerCase();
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
    return '<button class="card-fav' + (on ? ' on' : '') + '" data-fav="' + g.id + '" title="' + t(on ? 'card.unfav' : 'card.fav') + '">' + (on ? '❤️' : '🤍') + '</button>';
  }

  function cardHTML(g) {
    var badge = g.playUrl ? '<span class="play-badge">' + t('card.playable') + '</span>' : '';
    // NOTE: the old card printed `curated_desc`, which is template-assembled from
    // GitHub topics ("《X》是一款围绕「a、b、c」主题...") -- credible in bulk, but on a
    // shop card it reads like machine output and eats a third of the artwork.
    // Cards now carry name + taxonomy only; the long copy lives in the modal.
    var eng = g.engine ? '<span class="card-eng">' + escapeAttr(engLabel(g.engine)) + '</span>' : '';
    // ⤢ opens the full-frame screenshot. Covers are 16:9 real gameplay captures
    // that the card crops to 1.5:1, so most of the frame is invisible in the grid.
    var zoom = hasCover(g) ? '<button class="card-zoom" data-zoom="' + g.id + '" title="' + t('card.zoom') + '" aria-label="' + t('card.zoom') + '">⤢</button>' : '';
    return '<article class="game-card" data-id="' + g.id + '">' +
      '<div class="card-cover">' + imgTag(g) +
      '<span class="cover-badge">★ ' + stars(g.stars) + '</span>' + badge + favHeart(g) + zoom + '</div>' +
      '<div class="card-body">' +
      '<div class="card-title">' + escapeAttr(displayName(g)) + '</div>' +
      '<div class="card-foot"><span class="card-cat">' + escapeAttr(catLabel(g.category)) + '</span>' + eng + '</div>' +
      '</div></article>';
  }

  function renderGrid() {
    var list = filtered(), grid = el('gameGrid'), slice = list.slice(0, state.shown);
    if (!slice.length) {
      grid.innerHTML = '<div class="empty"><h3>' + escapeAttr(t('empty.title')) + '</h3><p>' + escapeAttr(t('empty.desc')) + '</p></div>';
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
    if (state.cat !== '全部') lbl.push(catLabel(state.cat));
    if (state.engine !== '全部') lbl.push(engLabel(state.engine));
    if (state.playableOnly) lbl.push(t('filter.playable'));
    el('activeFilterLabel').textContent = lbl.length ? t('active.filter') + lbl.join(' · ') : '';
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
        if (added === 'full') { toast(t('toast.favFull')); return; }
        b.classList.toggle('on', added); b.textContent = added ? '❤️' : '🤍';
        toast(added ? t('toast.faved') : t('toast.unfaved'));
        updateFavCount();
      });
    });
    exposeCards(grid);
    AdSlots.renderFeed();
  }

  // R-06: game_expose — funnel entry. Fires once per card when it scrolls into view.
  var exposeIO = null;
  // Session-level dedupe: renderGrid() replaces grid.innerHTML on every load-more /
  // filter, recreating card nodes (data-exposed resets) and re-observing cards that
  // were already counted. Measured 2026-12-17: the one real human session reported
  // 787 exposes for 183 distinct cards (4.3x), 13 short of the 800 SCROLL_BOT cutoff.
  var exposedSeen = Object.create(null);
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
          if (exposedSeen[c.dataset.id]) return;
          exposedSeen[c.dataset.id] = 1;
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
      fetch('/data/ads.json').then(function (r) { return r.json(); }).then(function (j) { cfg = j; cb && cb(); }).catch(function () { cfg = null; cb && cb(); });
    }
    function fallbackHTML(slot) {
      var f = (cfg && cfg.slots && cfg.slots[slot] && cfg.slots[slot].fallback) || {};
      return '<a class="ad-fallback" href="' + (f.link || '#explore') + '">' +
        '<span class="ad-label">' + escapeAttr(t('ad.label')) + '</span><b>' +
        escapeAttr(I18N.pick(f.title_en, f.title) || t('ad.favTitle')) + '</b>' +
        '<span>' + escapeAttr(I18N.pick(f.subtitle_en, f.subtitle) || t('ad.favSub')) + '</span></a>';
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
    // Slots are filled once and left alone: a real AdSense <ins> must not be torn out and
    // re-pushed on every redraw. Fallback cards are our own copy though, so a language
    // switch has to invalidate exactly those.
    function refresh() {
      if (cfg && cfg.enabled && cfg.publisherId) { renderAll(); return; }
      document.querySelectorAll('.ad-slot').forEach(function (n) { n.dataset.filled = ''; });
      renderAll();
    }
    return { load: load, renderAll: renderAll, renderFeed: renderFeed, refresh: refresh };
  })();

  // ============ Ops (R-09): editorial slots from ops.json ============
  var Ops = (function () {
    function slotHTML(slot) {
      var ids = (slot.ids || []).slice(0, 8);
      var cards = ids.map(function (id) { return FavHist.byId(id); }).filter(Boolean);
      if (!cards.length) return '';
      return '<div class="ops-block"><div class="ops-head"><h3>' + escapeAttr(I18N.pick(slot.title_en, slot.title) || t('ops.fallback')) + '</h3>' +
        (I18N.pick(slot.note_en, slot.note) ? '<span>' + escapeAttr(I18N.pick(slot.note_en, slot.note)) + '</span>' : '') + '</div>' +
        '<div class="ops-row">' + cards.map(function (g) {
          return '<div class="ops-item" data-id="' + g.id + '">' + imgTag(g) +
            '<div class="ops-name">' + escapeAttr(displayName(g)) + '</div>' +
            '<div class="ops-sub">★ ' + stars(g.stars) + ' · ' + escapeAttr(catLabel(g.category)) + '</div></div>';
        }).join('') + '</div></div>';
    }
    function load() {
      fetch('/data/ops.json').then(function (r) { return r.json(); }).then(function (cfg) {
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
  function openModal(id, quiet) {
    var g = FavHist.byId(id); if (!g) return;
    currentGame = g;
    // NOTE: opening the detail card is NOT a game_click. game_click is reserved for
    // the "start/play" button so that 承接率 = (play_start+redirect_go)/game_click stays <= 100%.
    // quiet = a redraw of an already-counted view (language switch), never a new view.
    if (!quiet) Tracker.push('game_detail_view', { game_id: g.id });
    el('modalCover').innerHTML = imgTag(g) +
      (hasCover(g) ? '<button class="cover-zoom" id="modalZoom" type="button">' + t('modal.zoom') + '</button>' : '');
    bindCoverErrors(el('modalCover'));
    // the cover itself is a button: tapping a screenshot should enlarge it,
    // not do nothing (it used to be inert dead space in the dialog)
    el('modalCover').classList.toggle('zoomy', hasCover(g));
    el('modalCover').onclick = hasCover(g) ? function () { Shot.open(g.id); } : null;
    var mz = el('modalZoom');
    if (mz) mz.addEventListener('click', function (e) { e.stopPropagation(); Shot.open(g.id); });
    var tags = '<span>' + escapeAttr(catLabel(g.category)) + '</span><span class="eng">' + escapeAttr(engLabel(g.engine)) + '</span>' +
      (g.language ? '<span>' + escapeAttr(g.language) + '</span>' : '') +
      (g.license && g.license !== 'NOASSERTION' ? '<span>' + escapeAttr(g.license) + '</span>' : '');
    el('modalTags').innerHTML = tags;
    el('modalTitle').textContent = displayName(g);
    // R-10: curated_desc for top games, fallback otherwise
    // desc is the upstream GitHub blurb (mostly English), curated_desc is our own
    // Chinese write-up — showing either one in the other language reads as noise.
    el('modalDesc').textContent = I18N.isZh()
      ? (g.curated_desc || g.desc || t('modal.descEmpty'))
      : (g.desc || t('modal.descEmpty'));
    el('modalMeta').innerHTML =
      '<div>' + escapeAttr(t('modal.star')) + '<b>' + (g.stars || 0).toLocaleString() + '</b></div>' +
      '<div>' + escapeAttr(t('modal.fork')) + '<b>' + (g.forks || 0).toLocaleString() + '</b></div>' +
      '<div>' + escapeAttr(t('modal.author')) + '<b>' + escapeAttr(g.owner) + '</b></div>' +
      '<div>' + escapeAttr(t('modal.updated')) + '<b>' + escapeAttr(g.updated || '—') + '</b></div>';
    var play = el('modalPlay');
    if (g.playUrl && safeUrl(g.playUrl)) {
      play.classList.remove('disabled'); play.disabled = false;
    } else { play.classList.add('disabled'); play.disabled = true; }
    syncModalFav();
    // an embed snippet for a game that refuses framing would hand the visitor a blank
    // box, so the button only appears for games we know we can frame
    var embBtn = el('modalEmbed');
    if (embBtn) embBtn.hidden = !canEmbed(g);
    var code = el('modalCode');
    var repo = safeUrl(g.repoUrl);
    if (repo) { code.href = repo; code.style.display = ''; } else { code.style.display = 'none'; }
    el('modalNote').textContent = g.playUrl
      ? (canEmbed(g) ? t('modal.noteEmbed') : t('modal.noteNoEmbed'))
      : t('modal.noteNoUrl');
    renderRelated(g); // v1.7 FEAT-02: same-category recommendations (in-site distribution)
    el('modalOverlay').hidden = false; document.body.style.overflow = 'hidden';
    AdSlots.renderAll();
  }
  // v1.7 FEAT-02: 3 same-category neighbours, embeddable first then by stars.
  function renderRelated(g) {
    var box = el('modalRelated'); if (!box) return;
    var same = ALL.filter(function (x) { return x.id !== g.id && x.category === g.category; });
    // Never point a "play this next" slot at a Telegram channel or a store page.
    var clean = same.filter(playableHere);
    var pool = clean.length >= 3 ? clean : same;
    pool.sort(function (a, b) {
      return ((canEmbed(b) ? 1 : 0) - (canEmbed(a) ? 1 : 0)) || ((b.stars || 0) - (a.stars || 0));
    });
    var rel = pool.slice(0, 3);
    if (!rel.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<div class="related-title">' + escapeAttr(t('modal.related')) + '</div><div class="related-row">' +
      rel.map(function (x) {
        return '<button type="button" class="related-item" data-id="' + x.id + '">' +
          '<span class="related-name">' + escapeAttr(displayName(x)) + '</span>' +
          '<span class="related-meta">★ ' + stars(x.stars) + (canEmbed(x) ? escapeAttr(t('playable.tag')) : '') + '</span></button>';
      }).join('') + '</div>';
    box.querySelectorAll('.related-item').forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); openModal(+b.dataset.id); });
    });
  }
  function syncModalFav() {
    if (!currentGame) return;
    var on = FavHist.hasFav(currentGame.id);
    el('modalFav').classList.toggle('on', on);
    el('modalFavLabel').textContent = on ? t('modal.faved') : t('modal.fav');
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

    function render(quiet) {
      var g = pool[at]; if (!g) return;
      el('shotName').textContent = displayName(g);
      el('shotMeta').textContent = catLabel(g.category) + ' · ★ ' + stars(g.stars) + (g.engine ? ' · ' + engLabel(g.engine) : '');
      var img = el('shotImg');
      img.alt = displayName(g) + t('shot.alt');
      img.src = '/assets/covers/' + g.cover;
      el('shotCount').textContent = (at + 1) + ' / ' + pool.length;
      el('shotPrev').disabled = at <= 0;
      el('shotNext').disabled = at >= pool.length - 1;
      reset();
      if (!quiet) Tracker.push('shot_view', { game_id: g.id, mode: 'lightbox' });
    }

    function open(id) {
      var g = FavHist.byId(id);
      if (!g) return;
      if (!g.cover) { toast(t('toast.noCover')); return; }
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
    return { open: open, close: close, bind: bind, isOpen: function () { return !L().hidden; },
      refresh: function () { if (!L().hidden) render(true); } };
  })();


  // ============ Embed / Player (R-01): #/play/<id>, iframe with sandbox + timeout fallback ============
  var Player = (function () {
    var timer = null, play60Timer = null, play60Sent = false, playStart = 0, activeGame = null, frame = null;
    var pausedAt = 0, pausedTotal = 0;      // visibility/blur pause accounting
    var CAP_SEC = 30 * 60;                  // 30min hard cap -> cap=true
    var started = false;                    // true only after the iframe really loaded

    function gaSlug(g) { return (g && (g.slug || ('g-' + g.id))) || ''; }
    function gaTier(g) { return (g && g.tier) || (g && g.aiPick ? 'A' : (canEmbed(g) ? 'A' : 'B')); }
    function gaModel(g) { return (g && (g.modelTag || g.model || '')) || ''; }
    function gaHost(url) { try { return new URL(url).hostname; } catch (e) { return ''; } }
    function tjg(ev, params) { if (typeof window.tjgTrack === 'function') window.tjgTrack(ev, params); }

    function clearPlay60() { if (play60Timer) { clearInterval(play60Timer); play60Timer = null; } }
    function startPlay60(g) {
      clearPlay60(); play60Sent = false;
      play60Timer = setInterval(function () {
        if (!activeGame || !started || !playStart || play60Sent) return;
        if (document.visibilityState === 'hidden') return;
        var ms = Date.now() - playStart - pausedTotal - (pausedAt ? Date.now() - pausedAt : 0);
        if (ms >= 60000) {
          play60Sent = true;
          clearPlay60();
          tjg('play_60s', { game_slug: gaSlug(g), tier: gaTier(g) });
        }
      }, 2000);
    }

    function pause() { if (playStart && !pausedAt) pausedAt = Date.now(); }
    function resume() { if (pausedAt) { pausedTotal += Date.now() - pausedAt; pausedAt = 0; } }
    function onVisibility() { if (!activeGame) return; if (document.visibilityState === 'hidden') pause(); else resume(); }
    function onBlur() { if (activeGame) pause(); }
    function onFocus() { if (activeGame) resume(); }

    function open(g) {
      activeGame = g; playStart = 0; pausedAt = 0; pausedTotal = 0; started = false; clearPlay60(); play60Sent = false;
      el('playerTitle').textContent = displayName(g);
      // credit bar: in embed mode this is the only thing that ties the frame back to us
      var brand = el('playerBrand');
      if (brand) { brand.href = Share.pageUrl(g); brand.title = displayName(g); }
      el('playerLayer').hidden = false; document.body.style.overflow = 'hidden';
      el('playerStage').innerHTML = '<div class="player-loading" id="playerLoading">' + escapeAttr(t('player.loading')) + '</div>';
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
      frame.setAttribute('title', displayName(g));
      frame.className = 'player-iframe';
      var loaded = false;
      frame.addEventListener('load', function () {
        if (loaded) return; loaded = true; clearTimeout(timer);
        var loading = el('playerLoading'); if (loading) loading.style.display = 'none';
        // play_start fires only after a successful iframe load; embed reflects the real data state
        Tracker.push('play_start', { game_id: g.id, mode: 'iframe', embed: canEmbed(g) ? 'allow' : 'unknown' });
        tjg('game_start', { game_slug: gaSlug(g), tier: gaTier(g), model_tag: gaModel(g) });
        playStart = Date.now(); pausedAt = 0; pausedTotal = 0; started = true;
        startPlay60(g);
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
      clearTimeout(timer); clearPlay60(); if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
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
      clearTimeout(timer); clearPlay60(); activeGame = null; playStart = 0; frame = null; pausedAt = 0; pausedTotal = 0; started = false; play60Sent = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      el('playerLayer').hidden = true; document.body.style.overflow = '';
      el('playerStage').innerHTML = '';
    }
    function newTab() {
      if (activeGame) {
        var u = safeUrl(activeGame.playUrl);
        Tracker.push('outbound_click', { game_id: activeGame.id, target: 'new_tab' });
        tjg('outbound_play', { game_slug: gaSlug(activeGame), host: gaHost(u) });
        window.open(u, '_blank', 'noopener,noreferrer');
      }
    }
    function reportDead() {
      if (!activeGame) return;
      Tracker.push('game_report_dead', { game_id: activeGame.id, reason: 'user_report' });
      toast(t('toast.dead'));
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
      Tracker.push('redirect_go', { game_id: g.id, embed: canEmbed(g) ? 'allow' : 'unknown' });
      el('handoffTitle').textContent = displayName(g);
      el('handoffDesc').textContent = g.owner ? t('handoff.desc', { owner: g.owner }) : t('handoff.descUnknown');
      // 3 related recommendations (embeddable first)
      var pool = ALL.filter(function (x) { return x.id !== g.id && canEmbed(x) && playableHere(x); }).slice(0, 3);
      if (pool.length < 3) pool = ALL.filter(function (x) { return x.id !== g.id && playableHere(x); }).slice(0, 3);
      el('handoffRelated').innerHTML = pool.length
        ? '<div class="handoff-rel-title">' + escapeAttr(t('handoff.relTitle')) + '</div><div class="handoff-rel-row">' + pool.map(function (x) {
            return '<button class="handoff-rel" data-id="' + x.id + '">' + escapeAttr(displayName(x)) + '</button>';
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
      var u = safeUrl(activeGame.playUrl);
      Tracker.push('external_jump', { game_id: activeGame.id, dwell_sec: Math.round((Date.now() - entered) / 1000) });
      Tracker.push('outbound_click', { game_id: activeGame.id, target: 'handoff' });
      if (typeof window.tjgTrack === 'function') {
        var host = ''; try { host = new URL(u).hostname; } catch (e) {}
        window.tjgTrack('outbound_play', { game_slug: activeGame.slug || ('g-' + activeGame.id), host: host });
      }
      window.open(u, '_blank', 'noopener,noreferrer');
    }
    function close() { activeGame = null; el('handoffLayer').hidden = true; document.body.style.overflow = ''; }
    return { open: open, go: go, close: close, get active() { return activeGame; } };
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

  // ============ Share / Embed (v1.8 P0) ============
  // The site had no share affordance at all: a visitor who liked a game had no way to
  // tell anyone. Sharing is the only referral channel a portal with zero traffic can
  // generate by itself, so it is worth more than any new rail.
  // Links point at /games/g-<id>, the indexable page with the real OG card, so every
  // share is also a backlink that search engines can see.
  var Share = (function () {
    var game = null;
    function pageUrl(g) { return location.origin + '/games/g-' + g.id; }
    function snippet(g) {
      // /embed/g-<id> is a dedicated document: Pages skips _headers for Functions
      // responses, so that route can carry frame-ancestors * while the rest of the
      // site keeps frame-ancestors 'self'. A query on the homepage could not.
      return '<iframe src="' + location.origin + '/embed/g-' + g.id + '" ' +
        'width="960" height="540" style="border:0;width:100%;max-width:960px" ' +
        'loading="lazy" allow="fullscreen; autoplay; gamepad" referrerpolicy="no-referrer" ' +
        'title="' + displayName(g) + '"></iframe>\n' +
        '<p>&ldquo;' + displayName(g) + '&rdquo; by ' + g.owner + ' &mdash; ' +
        '<a href="' + pageUrl(g) + '">play free on PLAYVERSE</a></p>';
    }
    function hardCopy(text) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1200px';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      return ok;
    }
    function copy(text, mode) {
      var gid = game ? game.id : null;
      function done(ok) {
        toast(ok ? t('share.copied') : t('share.failed'));
        if (ok) Tracker.push(mode === 'embed' ? 'embed_copy' : 'share_click', { game_id: gid, mode: mode });
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(hardCopy(text)); });
      } else { done(hardCopy(text)); }
    }
    function open(g, wantEmbed) {
      if (!g) return;
      game = g;
      var url = pageUrl(g), text = t('share.title', { name: displayName(g) }), enc = encodeURIComponent;
      el('shareHead').textContent = t('share.head', { name: displayName(g) });
      el('shareUrl').value = url;
      el('shareNativeBtn').hidden = !navigator.share;
      el('shareTw').href = 'https://twitter.com/intent/tweet?text=' + enc(text) + '&url=' + enc(url);
      el('shareRd').href = 'https://www.reddit.com/submit?type=LINK&title=' + enc(text) + '&url=' + enc(url);
      el('shareHn').href = 'https://news.ycombinator.com/submitlink?u=' + enc(url) + '&t=' + enc(text);
      el('shareWb').href = 'https://service.weibo.com/share/share.php?title=' + enc(text + ' ' + url);
      el('shareTg').href = 'https://t.me/share/url?url=' + enc(url) + '&text=' + enc(text);
      // Only games we have verified can be framed get an embed snippet: handing someone
      // an iframe that shows a blank box is worse than not offering the button.
      var can = canEmbed(g) && playableHere(g);
      el('embedRow').hidden = !can;
      if (can) el('embedCode').value = snippet(g);
      el('embedBox').hidden = !can || !wantEmbed;
      el('embedToggle').hidden = !can || !!wantEmbed;
      el('shareOverlay').hidden = false;
      document.body.style.overflow = 'hidden';
      el('shareClose').focus();
    }
    function close() { el('shareOverlay').hidden = true; document.body.style.overflow = ''; }
    function native() {
      if (!game) return;
      if (!navigator.share) { copy(pageUrl(game), 'link'); return; }
      navigator.share({ title: 'PLAYVERSE', text: t('share.title', { name: game.name }), url: pageUrl(game) })
        .then(function () { Tracker.push('share_click', { game_id: game.id, mode: 'native' }); })
        .catch(function () { /* the visitor closed the sheet */ });
    }
    function bind() {
      el('shareClose').addEventListener('click', close);
      el('shareOverlay').addEventListener('click', function (e) { if (e.target === el('shareOverlay')) close(); });
      el('shareCopyBtn').addEventListener('click', function () { copy(pageUrl(game), 'link'); });
      el('shareUrl').addEventListener('focus', function () { this.select(); });
      el('shareNativeBtn').addEventListener('click', native);
      el('embedToggle').addEventListener('click', function () {
        el('embedBox').hidden = false; this.hidden = true;
        Tracker.push('share_click', { game_id: game ? game.id : null, mode: 'embed_open' });
      });
      el('embedCopyBtn').addEventListener('click', function () { copy(el('embedCode').value, 'embed'); });
      document.querySelectorAll('#shareNets a[data-net]').forEach(function (a) {
        a.addEventListener('click', function () {
          Tracker.push('share_click', { game_id: game ? game.id : null, mode: a.dataset.net });
        });
      });
    }
    return { open: open, close: close, bind: bind, pageUrl: pageUrl,
      refresh: function () { if (game && !el('shareOverlay').hidden) open(game, !el('embedBox').hidden); } };
  })();

  // ============ Drawer (favorites / history) ============
  var Drawer = (function () {
    function renderFoot(label) {
      el('drawerFoot').innerHTML = '<span class="drawer-count">' + escapeAttr(label) + '</span>' +
        '<span class="drawer-sync">' +
        '<button type="button" class="sync-link" id="syncExportBtn">' + escapeAttr(t('sync.export')) + '</button>' +
        '<button type="button" class="sync-link" id="syncImportBtn">' + escapeAttr(t('sync.import')) + '</button></span>';
      el('syncExportBtn').addEventListener('click', function () {
        el('syncTip').textContent = t('sync.tipExported', {
          fav: FavHist.favs().length, hist: FavHist.hist().length });
        el('syncText').value = SyncCode.export();
        el('syncPanel').hidden = false;
        el('syncText').focus(); el('syncText').select();
        toast(t('toast.synced'));
      });
      el('syncImportBtn').addEventListener('click', function () {
        el('syncTip').textContent = t('sync.tipImport');
        el('syncText').value = '';
        el('syncPanel').hidden = false;
        el('syncText').focus();
      });
    }
    function render() {
      var body = el('drawerBody'), list = tab === 'fav' ? FavHist.favs() : FavHist.hist().map(function (h) { return h.id; });
      if (!list.length) {
        body.innerHTML = '<div class="drawer-empty"><div>🎮</div><p>' +
          escapeAttr(tab === 'fav' ? t('drawer.emptyFav') : t('drawer.emptyHist')) + '</p>' +
          '<button class="drawer-go-explore">' + escapeAttr(t('drawer.go')) + '</button></div>';
        body.querySelector('.drawer-go-explore').addEventListener('click', function () { close(); el('explore').scrollIntoView({ behavior: 'smooth' }); });
        renderFoot(''); return;
      }
      var cards = list.map(function (id) { return FavHist.byId(id); }).filter(Boolean);
      body.innerHTML = cards.map(function (g) {
        return '<div class="drawer-item" data-id="' + g.id + '">' + imgTag(g) +
          '<div class="drawer-item-info"><b>' + escapeAttr(displayName(g)) + '</b><span>★ ' + stars(g.stars) + ' · ' + escapeAttr(catLabel(g.category)) + '</span></div>' +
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
      renderFoot(tab === 'hist' ? t('drawer.footHist', { n: cards.length }) : t('drawer.footFav', { n: cards.length }));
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
    var g = FavHist.byId(id); if (!g || !g.playUrl) { toast(t('toast.noUrl')); return; }
    if (clickInFlight) return;
    clickInFlight = true;
    setTimeout(function () { clickInFlight = false; }, 600);  // covers the route flip only
    Tracker.push('game_click', { game_id: g.id, entry: 'play', embed: canEmbed(g) ? 'allow' : 'unknown', category: g.category });
    if (!navigator.onLine) toast(t('toast.offline'));
    if (canEmbed(g)) { location.hash = '#/play/' + g.id; }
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
      var name = '/data/extra/chunk-' + (n < 10 ? '0' + n : n) + '.js' + (ASSET_V ? '?v=' + ASSET_V : '');
      var s = document.createElement('script');
      s.src = name;
      s.onload = function () {
        var chunk = window.__EXTRA_CHUNK__ || {};
        if (chunk.i === n && chunk.games && chunk.games.length) {
          var ids = {}; ALL.forEach(function (g) { ids[g.id] = 1; });
          chunk.games.forEach(function (g) { if (!ids[g.id]) ALL.push(g); });
          loaded = n;
          if (chunk.total && loaded >= chunk.total) exhausted = true;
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
      var file = '/data/extra/chunk-' + (n < 10 ? '0' + n : n) + '.js' + (ASSET_V ? '?v=' + ASSET_V : '');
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
      box.innerHTML = '<span class="hist-label">' + escapeAttr(t('hist.label')) + '</span>' +
        items.map(function (q) {
          return '<button type="button" class="hist-chip" data-q="' + escapeAttr(q) + '">' + escapeAttr(q) + '</button>';
        }).join('') +
        '<button type="button" class="hist-clear" id="histClear">' + escapeAttr(t('hist.clear')) + '</button>';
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

  // ============ Catalogue hygiene (v1.8 P0) ============
  // Not every entry that has a playUrl is something you can play: some point at a
  // Telegram channel, a Steam store page or a Chrome-web-store listing. They stay in the
  // searchable catalogue (it is a directory too), but they must never occupy the arcade
  // rails or a "play this next" slot, where the promise is literally click-and-play.
  var BAD_PLAY_HOST = /^(t\.me|telegram\.me|store\.steampowered\.com|chrome\.google\.com|chromewebstore\.google\.com|discord\.gg|patreon\.com|ko-?fi\.com|medium\.com|twitter\.com|x\.com)$/i;
  function playHost(g) {
    var m = /^https?:\/\/([^\/]+)/i.exec((g && g.playUrl) || "");
    return m ? m[1].toLowerCase() : "";
  }
  function playableHere(g) {
    if (!g || !g.playUrl || g.deadLink) return false;
    var h = playHost(g);
    return !BAD_PLAY_HOST.test(h) && !/(^|\.)discord\.com$/i.test(h) && !/(^|\.)medium\.com$/i.test(h);
  }
  // First-party /play/* builds live on this origin, so they can always open in the
  // in-site iframe even when the catalogue row has no embed probe flag.
  function hostedHere(g) {
    var url = safeUrl(g && g.playUrl);
    if (!url) return false;
    try { return new URL(url).origin === location.origin; } catch (e) { return false; }
  }
  function canEmbed(g) { return !!(g && (g.embed || hostedHere(g))); }

  // ============ Home rails (v1.8 P0: an arcade, not a directory) ============
  // Each block is a re-runnable function instead of inline init code: switching language
  // rebuilds the copy in place, so the front door never needs a reload to change tongue.
  var _stats = null;
  function catalogueStats() {
    if (_stats) return _stats;
    var cats = {}, engines = {}, playable = 0, latest = "";
    GAMES.forEach(function (g) {
      cats[g.category] = (cats[g.category] || 0) + 1;
      if (g.engine) engines[g.engine] = 1;
      if (g.playUrl) playable++;
      if (g.updated > latest) latest = g.updated;
    });
    _stats = { cats: cats, engines: engines, playable: playable, latest: latest };
    return _stats;
  }
  var _genres = null;
  function genreOrder() {
    if (_genres) return _genres;
    var st = catalogueStats(), all = window.__CAT_COUNTS__ || null;
    _genres = Object.keys(CAT_META).filter(function (c) { return st.cats[c]; });
    // counts from the WHOLE catalogue, not the 600-entry first-paint slice, or the tiles
    // contradict the headline total
    _genres.sort(function (a, b) {
      return (all ? (all[b] || 0) - (all[a] || 0) : st.cats[b] - st.cats[a]);
    });
    return _genres;
  }

  function renderStats() {
    var st = catalogueStats();
    el('statGames').textContent = (window.__TOTAL__ || GAMES.length).toLocaleString();
    el('statCats').textContent = Object.keys(st.cats).length;
    el('statPlayable').textContent = (window.__PLAYABLE__ || st.playable).toLocaleString();
    el('statUpdated').textContent = st.latest ? st.latest.slice(0, 7) : '—';
    if (el('heroCount')) el('heroCount').textContent = (window.__TOTAL__ || GAMES.length).toLocaleString();
  }

  function renderCatGrid() {
    var st = catalogueStats(), all = window.__CAT_COUNTS__ || null;
    el('catGrid').innerHTML = genreOrder().map(function (c) {
      var m = CAT_META[c];
      var n = all ? (all[c] || 0) : st.cats[c];
      return '<div class="cat-card ' + catClass(c) + '" data-cat="' + c + '">' +
        '<div class="cat-ico">' + m.icon + '</div><div><div class="cat-name">' + escapeAttr(catLabel(c)) + '</div>' +
        '<div class="cat-count">' + escapeAttr(t('cat.count', { n: n.toLocaleString() })) + '</div></div></div>';
    }).join('');
    el('catGrid').querySelectorAll('.cat-card').forEach(function (c) {
      c.addEventListener('click', function () {
        setGenre(c.dataset.cat);
        el('explore').scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  function setGenre(cat) {
    state.cat = cat; state.shown = PAGE_SIZE;
    document.querySelectorAll('.chip').forEach(function (x) {
      x.classList.toggle('active', x.dataset.cat === cat);
    });
    renderGrid();
    Tracker.push('filter_change', { filter_type: 'cat', value: cat });
  }

  function renderChips() {
    var wrap = document.querySelector('.filter-left'); if (!wrap) return;
    wrap.querySelectorAll('.chip[data-cat]:not(#chipAll)').forEach(function (n) { n.remove(); });
    // The static "All" chip used to have no handler at all, so the only way back to the
    // unfiltered grid after picking a genre was to reload.
    var all = el('chipAll');
    if (all && !all.__bound) {
      all.__bound = 1;
      all.addEventListener('click', function () {
        state.cat = '全部'; state.shown = PAGE_SIZE; renderGrid();
        wrap.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('active'); });
        all.classList.add('active');
        Tracker.push('filter_change', { filter_type: 'cat', value: '全部' });
      });
    }
    if (all) all.classList.toggle('active', state.cat === '全部');
    genreOrder().slice(0, 9).forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'chip' + (state.cat === c ? ' active' : '');
      b.dataset.cat = c; b.textContent = catLabel(c);
      b.addEventListener('click', function () {
        state.cat = c; state.shown = PAGE_SIZE;
        wrap.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); renderGrid();
        Tracker.push('filter_change', { filter_type: 'cat', value: c });
      });
      wrap.appendChild(b);
    });
    var all = el('chipAll');
    if (all) all.classList.toggle('active', state.cat === '全部');
  }

  function renderTrending() {
    var top = GAMES.filter(function (g) { return playableHere(g) && g.cover; })
      .sort(function (a, b) { return (b.stars || 0) - (a.stars || 0); }).slice(0, 5);
    el('trendRow').innerHTML = top.map(function (g, i) {
      return '<div class="trend-card" data-id="' + g.id + '"><span class="trend-rank">' + (i + 1) + '</span>' + imgTag(g) +
        '<div class="trend-overlay"><h4>' + escapeAttr(displayName(g)) + '</h4>' +
        '<div class="t-meta"><span>★ ' + stars(g.stars) + '</span><span>· ' + escapeAttr(catLabel(g.category)) + '</span></div></div></div>';
    }).join('');
    bindCoverErrors(el('trendRow'));
    el('trendRow').querySelectorAll('.trend-card').forEach(function (c) {
      c.addEventListener('click', function () { openModal(+c.dataset.id); });
    });
  }

  // ---- shared rail card markup (quick play + fresh picks use the same tile) ----
  function railCards(wrapId, games, eager, badgeKey) {
    var wrap = el(wrapId); if (!wrap || !games.length) return;
    wrap.innerHTML = games.map(function (g, i) {
      return '<article class="quick-card" data-id="' + g.id + '">' +
        '<div class="quick-cover">' + imgTag(g, i < (eager || 4)) +
        '<span class="quick-badge">' + escapeAttr(t(badgeKey || 'quick.badge')) + '</span>' +
        '</div>' +
        '<div class="quick-meta"><div class="quick-name">' + escapeAttr(displayName(g)) + '</div>' +
        '<div class="quick-sub">' + escapeAttr(catLabel(g.category)) + ' · ★ ' + stars(g.stars) + '</div></div>' +
        '</article>';
    }).join('');
    bindCoverErrors(wrap);
    wrap.querySelectorAll('.quick-card').forEach(function (c) {
      c.addEventListener('click', function () { openModal(+c.dataset.id); });
    });
  }

  // ---- quick play rail: the games above the fold on a phone ----
  // Ordered by cover "pop" score (scripts/score_covers.py) blended with stars, not by
  // stars alone -- a famous game whose board is a flat beige grid should not take the
  // first slot on a phone.
  function renderQuickRail() {
    var CFS = window.__COVER_SCORES__ || {};
    var maxStars = 1;
    GAMES.forEach(function (g) { if ((g.stars || 0) > maxStars) maxStars = g.stars; });
    function pop(g) {
      var s = CFS[String(g.id)];
      var visual = (typeof s === 'number') ? s / 100 : 0.42;   // median fallback
      var fame = Math.min((g.stars || 0) / maxStars, 1);
      return visual * 0.72 + fame * 0.28;
    }
    var pool = GAMES.filter(function (g) { return playableHere(g) && g.embed === 1 && g.cover; })
      .sort(function (a, b) { return pop(b) - pop(a); });
    if (pool.length < 6) pool = GAMES.filter(playableHere).sort(function (a, b) { return pop(b) - pop(a); });
    // one per genre first (variety), then backfill by score
    var seen = {}, pick = [];
    pool.forEach(function (g) {
      if (pick.length >= 14 || seen[g.category]) return;
      seen[g.category] = 1; pick.push(g);
    });
    pool.forEach(function (g) { if (pick.length < 14 && pick.indexOf(g) === -1) pick.push(g); });
    railCards('quickRailInner', pick.slice(0, 14));
  }

  // ---- fresh picks: the reason to come back ----
  // A directory has no reason to revisit; a shelf that visibly moves does. `updated` is
  // real metadata from the collector, so this rail stays honest without an ops workflow.
  function renderFreshRail() {
    var wrap = el('freshRailInner'); if (!wrap) return;
    var pool = GAMES.filter(function (g) { return playableHere(g) && g.updated; })
      .sort(function (a, b) { return (b.updated || '').localeCompare(a.updated || ''); });
    var seen = {}, pick = [];
    for (var i = 0; i < pool.length && pick.length < 14; i++) {
      var g = pool[i];
      if (seen[g.category] && pick.length < 8) continue;   // spread the first 8 across genres
      seen[g.category] = (seen[g.category] || 0) + 1; pick.push(g);
    }
    railCards('freshRailInner', pick, 4, 'fresh.badge');
  }

  // ---- AI 精选 rail: GPT-6.3 Astra games, high weight above the fold ----
  // Featured first, then confirmed-playable, then by AI rank. Games with a real
  // screenshot cover lead; the rail is a curated showcase, not a star ranking.
  function renderAIRail() {
    var wrap = el('aiRailInner'); if (!wrap || !AI_GAMES.length) return;
    var games = AI_GAMES.slice().sort(function (a, b) {
      // score = featured*100000 + hasCover*10000 - aiRank ; descending.
      // aiRank is smaller for the editor's real picks, so subtract b's from a's.
      var fa = (a.featured || 0) * 100000;
      var fb = (b.featured || 0) * 100000;
      var pa = (a.cover ? 1 : 0) * 10000;
      var pb = (b.cover ? 1 : 0) * 10000;
      return (fb + pb - (b.aiRank || 0)) - (fa + pa - (a.aiRank || 0));
    });
    railCards('aiRailInner', games.slice(0, 14), 6, 'ai.badge');
    // AI cards get a distinct badge treatment
    wrap.querySelectorAll('.quick-card').forEach(function (c) {
      var g = AI_GAMES.filter(function (x) { return String(x.id) === c.dataset.id; })[0];
      if (g && g.featured) { c.classList.add('ai-featured'); }
    });
  }

  // the engine <select> is built once from the data, so a language pass has to relabel it
  function refreshEngineLabels() {
    var sel = el('engineFilter');
    if (!sel) return;
    for (var i = 0; i < sel.options.length; i++) {
      var o = sel.options[i];
      if (o.value !== '全部') o.textContent = engLabel(o.value);
    }
  }

  function renderHome() {
    renderStats(); renderCatGrid(); renderChips(); renderTrending(); refreshEngineLabels();
    renderAIRail(); renderQuickRail(); renderFreshRail(); renderGrid(); Ops.load(); AdSlots.refresh();
  }

  function applyLang() {
    I18N.applyStatic();
    renderHome();
    SearchHist.render();
    Drawer.refresh();
    Share.refresh();
    AdSlots.refresh();
    if (currentGame && !el('modalOverlay').hidden) openModal(currentGame.id, true);
    if (Handoff.active) Handoff.open(Handoff.active, true);
    Shot.refresh();
    var loading = el('playerLoading');
    if (loading) loading.textContent = t('player.loading');
  }

  // ============ embed document (/embed/g-<id>) ============
  // See functions/embed/[id].js for why this is a route and not a query. The id may sit
  // in a lazy catalogue chunk, and only data/game-index.tsv says which one, so a long-tail
  // embed costs one small cached fetch before the player can start.
  function openEmbed(id) {
    if (FavHist.byId(id)) { location.hash = '#/play/' + id; return; }
    fetch('/data/game-index.tsv').then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
      var chunk = 0;
      txt.split('\n').forEach(function (line) {
        var sp = line.indexOf(' ');
        if (sp > 0 && line.slice(0, sp) === String(id)) chunk = Number(line.slice(sp + 1)) || 0;
      });
      if (!chunk) { embedMissing(); return; }
      DataLoader.loadChunk(chunk, function () {
        if (FavHist.byId(id)) location.hash = '#/play/' + id; else embedMissing();
      });
    }).catch(function () { embedMissing(); });
  }
  function embedMissing() {
    el('playerLayer').hidden = false;
    el('playerStage').innerHTML = '<div class="player-loading">' + escapeAttr(t('embed.nf')) + '</div>';
  }

  // ============ init ============
  function init() {
    I18N.applyStatic();
    // ?embed=1 serves the player as a standalone document so third-party sites can
    // iframe it. Same origin, same telemetry, no site chrome — and no way to hide the
    // credit bar, which is the condition on which the snippet may be reused at all.
    var bootParams = null;
    try { bootParams = new URLSearchParams(window.location.search); } catch (e) {}
    var embedId = (/^\/embed\/g-(\d+)$/.exec(location.pathname) || [])[1] || '';
    if (embedId || (bootParams && bootParams.get('embed'))) document.body.classList.add('embed-mode');
    if (!GAMES.length) el('gameGrid').innerHTML = '<div class="empty"><h3>' + escapeAttr(t('empty.data')) + '</h3><p>' + escapeAttr(t('empty.dataDesc')) + '</p></div>';

    var engSel = el('engineFilter');
    Object.keys(catalogueStats().engines).sort().forEach(function (e) {
      var o = document.createElement('option'); o.value = e; o.textContent = engLabel(e); engSel.appendChild(o);
    });
    renderHome();   // stats / genre tiles / chips / rails / grid

    AdSlots.load(function () { AdSlots.refresh(); });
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

    var searchingAll = false;
    function ensureSearchPool(cb) {
      if (!DataLoader.hasMore() || searchingAll) { cb && cb(); return; }
      searchingAll = true;
      function step() {
        if (!DataLoader.hasMore()) { searchingAll = false; cb && cb(); return; }
        DataLoader.loadNext(function () {
          renderGrid();
          setTimeout(step, 0);
        });
      }
      step();
    }
    function doSearch(v) {
      state.query = v; state.shown = PAGE_SIZE; renderGrid();
      el('explore').scrollIntoView({ behavior: 'smooth' });
      var q = (v || '').trim();
      if (q && DataLoader.hasMore()) {
        ensureSearchPool(function () {
          renderGrid();
          Tracker.push('search', { keyword: v, result_count: filtered().length });
        });
      } else {
        Tracker.push('search', { keyword: v, result_count: filtered().length });
      }
      SearchHist.push(v);
    }
    SearchHist.render();
    el('heroSearchBtn').addEventListener('click', function () { doSearch(el('heroSearch').value); });
    el('heroSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(el('heroSearch').value); });
    var inlineT;
    el('inlineSearch').addEventListener('input', function () {
      clearTimeout(inlineT); var v = el('inlineSearch').value;
      inlineT = setTimeout(function () {
        state.query = v; state.shown = PAGE_SIZE; renderGrid();
        if ((v || '').trim() && filtered().length === 0 && DataLoader.hasMore()) {
          ensureSearchPool(function () { renderGrid(); });
        }
      }, 180);
    });

    el('randomBtn').addEventListener('click', function () { rollDice(); });

    // ---- PWA: home-screen install + offline shell -------------------------
    // Honest scope: the catalogue and every cover you opened survive offline,
    // the games themselves do not (they live on the authors' servers).
    function rollDice() {
      var pool = filtered().length ? filtered() : ALL;
      var pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) { toast(t('toast.random') + pick.name); openModal(pick.id); }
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
        if (res && res.outcome === 'accepted') { toast(t('toast.installed')); el('installBtn').hidden = true; }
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
    window.addEventListener('offline', function () { toast(t('toast.offlineEnter')); });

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
      if (added === 'full') { toast(t('toast.favFull')); return; }
      syncModalFav(); updateFavCount(); toast(added ? t('toast.faved') : t('toast.unfaved'));
    });

    Shot.bind();

    // ---- v1.8 P0: share, embed, language switch ----
    Share.bind();
    el('modalShare').addEventListener('click', function () { if (currentGame) Share.open(currentGame, false); });
    el('modalEmbed').addEventListener('click', function () { if (currentGame) Share.open(currentGame, true); });
    var pShare = el('playerShare');
    if (pShare) pShare.addEventListener('click', function () { if (Player.active) Share.open(Player.active, false); });
    el('langBtn').addEventListener('click', function () {
      var next = I18N.toggle();
      applyLang();
      Tracker.push('lang_switch', { lang: next });
    });

    // player events
    el('playerBack').addEventListener('click', function () { history.length > 1 ? history.back() : (location.hash = '', route()); });    el('playerClose').addEventListener('click', function () { location.hash = ''; route(); });
    el('playerNewTab').addEventListener('click', Player.newTab);
    el('playerFav').addEventListener('click', function () {
      if (!Player.active) return;
      var added = FavHist.toggleFav(Player.active.id);
      if (added === 'full') { toast(t('toast.favFull')); return; }
      this.textContent = added ? '❤️' : '🤍'; updateFavCount(); toast(added ? t('toast.faved') : t('toast.unfaved'));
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
          ? t('toast.mergedNew', { added: merged.added, total: merged.total })
          : t('toast.mergedNone', { total: merged.total }));
      } catch (err) {
        toast(t('toast.syncBad'));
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

    // legal (privacy policy) — the link lives in the HTML so a language pass can relabel it
    var privacyLink = el('privacyLink');
    if (privacyLink) {
      privacyLink.addEventListener('click', function (e) {
        e.preventDefault(); el('legalOverlay').hidden = false; document.body.style.overflow = 'hidden';
      });
    }
    el('legalClose').addEventListener('click', function () { el('legalOverlay').hidden = true; document.body.style.overflow = ''; });
    el('legalOverlay').addEventListener('click', function (e) { if (e.target === el('legalOverlay')) { el('legalOverlay').hidden = true; document.body.style.overflow = ''; } });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!el('shareOverlay').hidden) { Share.close(); return; }
      if (Shot.isOpen()) { Shot.close(); return; }
      closeModal(); Drawer.close();
      if (!el('playerLayer').hidden) { location.hash = ''; route(); }
      if (!el('handoffLayer').hidden) { location.hash = ''; route(); }
      if (!el('legalOverlay').hidden) el('legalOverlay').hidden = true;
    });

    // deep links (legacy ?g / ?s, plus ?play) + hash route
    try {
      var params = new URLSearchParams(window.location.search);
      var legacyId = params.get('g');
      if (legacyId && /^\d+$/.test(legacyId)) {
        var gid = +legacyId;
        var target = FavHist.byId(gid);
        location.hash = '#/play/' + legacyId;
        if (!target) {
          var cParam = +(params.get('c') || 0);
          if (cParam > 0) DataLoader.loadChunk(cParam, function () {
            var t = FavHist.byId(gid); if (t) Player.open(t);
          });
        }
      }
      var sParam = params.get('s');
      if (sParam) { el('heroSearch').value = sParam; el('inlineSearch').value = sParam; doSearch(sParam); }
      var playParam = params.get('play');
      if (embedId) openEmbed(+embedId);
      else if (playParam && !location.hash) location.hash = '#/play/' + (+playParam || 0);
      // PWA shortcut / share target: /?random=1 rolls the dice on launch
      if (params.get('random')) setTimeout(rollDice, 400);
    } catch (e) { /* best-effort */ }
    window.addEventListener('hashchange', route);
    route();

    Tracker.push('page_view', { source: embedId ? 'embed'
      : location.hash ? 'deeplink' : (new URLSearchParams(location.search).get('src') === 'pwa' ? 'pwa' : 'direct') });
  }

  // drawer tab variable (shared with Drawer.open)
  var tab = 'fav';

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
