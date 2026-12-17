/**
 * PLAYVERSE E2E quality gate — 41 assertions covering the R-01~R-11 acceptance criteria.
 *
 * Setup (once):
 *   npm i playwright-core          # system Chrome is used via channel:'chrome'
 *
 * Run:
 *   python3 -m http.server 8765 &  # from the repo root
 *   node tests/e2e.js              # exits 1 on any failure
 *
 * Covers: first-paint budget (no 6MB extra bundle), single game_click denominator,
 * handoff 承接 semantics (redirect_go vs external_jump), 8s timeout fallback,
 * favorites/history persistence + LRU, ?g/?s/?play deep links, empty search state,
 * XSS payloads, CSP-friendly cover fallback, 19-event field contract, ops slots,
 * ad fallbacks, and flush mechanics.
 */
const { chromium } = require('playwright-core');

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8765';
const EMBED_ID = 76954504;    // has embed flag -> iframe path
const PLAIN_ID = 17446152;    // no embed flag -> handoff path

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getLog(page) {
  return page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('pv_tracker_log') || '[]'); } catch (e) { return []; }
  });
}
async function getQueue(page) {
  return page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('pv_tracker_q') || '[]'); } catch (e) { return []; }
  });
}
// merged view: flushed log + pending queue
async function getEvents(page) {
  const log = await getLog(page);
  const q = await getQueue(page);
  return log.concat(q);
}
const names = evs => evs.map(e => e.e);

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });

  // Playwright's route() does NOT intercept navigator.sendBeacon (it is a "ping"
  // request), so a live run would write real rows into production D1. Disable
  // the beacon in the page itself: flush() writes the local log BEFORE shipping,
  // so all queue/flush assertions still hold.
  await ctx.addInitScript(() => { navigator.sendBeacon = () => true; });

  // Make every third-party game iframe "load" instantly so play_start is deterministic.
  await ctx.route('**/*', async route => {
    const url = route.request().url();
    // Never let a test run write into the production D1 collector.
    // (E2E_BASE=https://threejsgame.com would otherwise pollute real analytics.)
    if (url.includes('/api/collect')) return route.fulfill({ status: 204, body: '' });
    if (url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    const t = route.request().resourceType();
    if (t === 'document' || t === 'subdocument' || t === 'script' || t === 'stylesheet' || t === 'xhr' || t === 'fetch') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>game</title><body>stub game</body>' });
    }
    return route.abort();
  });

  // ---------- T1: first paint budget + no extra bundle ----------
  {
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', r => reqs.push({ url: r.url(), type: r.resourceType() }));
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(700);
    const firstPaintUrls = reqs.filter(r => r.url.startsWith(BASE)).map(r => r.url.replace(BASE, ''));
    const loadsExtra = firstPaintUrls.some(u => u.includes('games-extra.js'));
    const bytes = reqs.filter(r => r.url.startsWith(BASE)).reduce((a, r) => a, 0);
    const sizes = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(e => e.name.startsWith(location.origin))
      .map(e => ({ u: e.name.replace(location.origin, ''), s: e.transferSize || e.encodedBodySize || 0 })));
    const total = sizes.reduce((a, x) => a + x.s, 0);
    check('P0-01 首屏不含 games-extra.js', !loadsExtra, firstPaintUrls.filter(u => u.includes('data/')).join(', '));
    check('P0-01 首屏传输 < 1MB', total < 1024 * 1024, `${(total / 1024).toFixed(0)} KB`);
    check('P0-01 首屏出现游戏卡片', await page.locator('.game-card').count() > 10,
      `${await page.locator('.game-card').count()} 张卡`);
    await page.close();
  }

  // ---------- T2: game_click denominator + detail view separation ----------
  {
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(400);
    await page.locator('.game-card').first().click();     // open detail
    await sleep(300);
    let evs = await getEvents(page);
    check('P0-03 打开详情只报 game_detail_view', names(evs).includes('game_detail_view') && !names(evs).includes('game_click'),
      names(evs).filter(n => n.startsWith('game_')).join(','));

    // double-click the play button fast -> must produce exactly ONE game_click
    const btn = page.locator('#modalPlay');
    await btn.click();
    await page.locator('#modalPlay').click({ force: true }).catch(() => {});
    await sleep(600);
    evs = await getEvents(page);
    const clicks = evs.filter(e => e.e === 'game_click');
    check('P0-03 快速双击只产生 1 个 game_click', clicks.length === 1, `实际 ${clicks.length}`);
    const c = clicks[0] || {};
    check('P1-06 game_click 字段契约', 'game_id' in c && 'embed' in c && !('g' in c),
      JSON.stringify({ game_id: c.game_id, embed: c.embed }));
    check('P0-03 game_click 带 embed 属性', c.embed === 'allow' || c.embed === 'unknown', String(c.embed));
    // exactly one 承接 event for this click
    const carry = evs.filter(e => ['play_start', 'redirect_go'].includes(e.e));
    check('P0-03 一次点击最多 1 个承接事件', carry.length === 1, names(carry).join(','));
    await page.close();
  }

  // ---------- T3: embed path -> play_start / play_end ----------
  {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?g=${EMBED_ID}`, { waitUntil: 'load' });
    await sleep(500);
    await page.locator('#modalPlay').click();
    await sleep(1200);
    let evs = await getEvents(page);
    const ps = evs.find(e => e.e === 'play_start');
    check('R-01 可嵌入游戏触发 play_start', !!ps, names(evs).filter(n => n.startsWith('play')).join(','));
    if (ps) {
      check('P1-06 play_start 字段契约', 'game_id' in ps && ps.mode === 'iframe' && !('g' in ps) && !('m' in ps),
        JSON.stringify({ game_id: ps.game_id, mode: ps.mode, embed: ps.embed }));
    }
    const iframe = page.locator('#playerStage iframe');
    if (await iframe.count()) {
      const attrs = await iframe.first().evaluate(el => ({
        sandbox: el.getAttribute('sandbox') || '',
        ref: el.getAttribute('referrerpolicy')
      }));
      check('安全 iframe sandbox 无 allow-top-navigation', attrs.sandbox.includes('allow-scripts') && !attrs.sandbox.includes('allow-top-navigation'), attrs.sandbox);
      check('安全 iframe referrerpolicy=no-referrer', attrs.ref === 'no-referrer', String(attrs.ref));
    }
    // exit -> play_end with duration_sec + end_reason
    await page.locator('#playerClose').click();
    await sleep(400);
    evs = await getEvents(page);
    const pe = evs.filter(e => e.e === 'play_end').pop();
    check('P1-07 play_end 有 duration_sec', !!pe && typeof pe.duration_sec === 'number', pe ? String(pe.duration_sec) : 'missing');
    check('P1-07 play_end 有 end_reason 四值', !!pe && ['user_exit', 'route_leave', 'page_hide', 'play_error'].includes(pe.end_reason), pe && pe.end_reason);
    await page.close();
  }

  // ---------- T4: handoff semantics (redirect_go vs external_jump) ----------
  {
    const page = await ctx.newPage();
    const opened = [];
    await page.goto(`${BASE}/?g=${PLAIN_ID}`, { waitUntil: 'load' });
    await sleep(500);
    await page.locator('#modalPlay').click();
    await sleep(700);
    let evs = await getEvents(page);
    check('P0-04 进入中转页报 redirect_go', names(evs).includes('redirect_go'), names(evs).join(','));
    check('P0-04 未点继续前不报 external_jump', !names(evs).includes('external_jump'), '');
    // now click continue -> external_jump
    await page.evaluate(() => { window.__opened = 0; window.open = () => { window.__opened++; return null; }; });
    await page.locator('#handoffGo').click();
    await sleep(400);
    evs = await getEvents(page);
    check('P0-04 点继续前往报 external_jump', names(evs).includes('external_jump'), names(evs).join(','));
    const ej = evs.find(e => e.e === 'external_jump');
    check('P1-06 external_jump 字段契约', !!ej && 'game_id' in ej && 'dwell_sec' in ej && !('g' in ej) && !('d' in ej),
      ej ? JSON.stringify({ game_id: ej.game_id, dwell_sec: ej.dwell_sec }) : 'missing');
    await page.close();
  }

  // ---------- T5: timeout fallback keeps 承接 ----------
  {
    const page = await ctx.newPage();
    // make the game iframe hang forever -> no load event -> 8s timeout
    await page.route(`https://chvin.github.io/**`, async () => { /* never resolve */ });
    await page.goto(`${BASE}/?g=${EMBED_ID}`, { waitUntil: 'load' });
    await page.evaluate(() => { localStorage.removeItem('pv_tracker_log'); localStorage.removeItem('pv_tracker_q'); });
    await sleep(300);
    await page.locator('#modalPlay').click();
    await sleep(9300);
    const evs = await getEvents(page);
    check('R-01 8s 超时降级不报 play_start', !names(evs).includes('play_start'), names(evs).join(','));
    check('R-01 超时降级到中转页报 redirect_go', names(evs).includes('redirect_go'), names(evs).join(','));
    check('R-01 超时记录 error=iframe_timeout', evs.some(e => e.e === 'error' && String(e.type).includes('timeout')),
      JSON.stringify(evs.filter(e => e.e === 'error').map(e => e.type)));
    check('P1-07 无 play_start 时不报 play_end', !names(evs).includes('play_end'), names(evs).join(','));
    await page.close();
  }

  // ---------- T6: favorites / history / search / deeplinks ----------
  {
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(400);
    // favorite via card heart
    await page.locator('.card-fav').first().click();
    await sleep(250);
    const favs = await page.evaluate(() => JSON.parse(localStorage.getItem('pv_favs') || '[]'));
    check('R-02 收藏写入 pv_favs', favs.length === 1, JSON.stringify(favs));
    await page.reload({ waitUntil: 'load' });
    await sleep(400);
    const favs2 = await page.evaluate(() => JSON.parse(localStorage.getItem('pv_favs') || '[]'));
    check('R-02 刷新后收藏保留', JSON.stringify(favs) === JSON.stringify(favs2), JSON.stringify(favs2));

    // history LRU
    await page.goto(`${BASE}/?g=${EMBED_ID}`, { waitUntil: 'load' });
    await sleep(300);
    await page.locator('#modalPlay').click();
    await sleep(1000);
    const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('pv_recent') || '[]'));
    check('R-02 最近游玩写入 pv_recent', hist.length >= 1, JSON.stringify(hist.slice(0, 3)));

    // search empty state
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(300);
    await page.fill('#inlineSearch', 'zzzz-not-a-game-zzzz');
    await sleep(500);
    const emptyTxt = await page.locator('#gameGrid .empty').textContent().catch(() => '');
    check('R-11 搜索空态提示', /没有找到/.test(emptyTxt || ''), emptyTxt.trim().slice(0, 30));
    const searchEv = (await getEvents(page)).find(e => e.e === 'search');
    check('P1-06 search 用 keyword 字段', !searchEv || ('keyword' in searchEv && !('q' in searchEv)),
      searchEv ? JSON.stringify({ keyword: searchEv.keyword }) : 'no search event');

    // deep link ?s=
    await page.goto(`${BASE}/?s=puzzle`, { waitUntil: 'load' });
    await sleep(600);
    const v = await page.inputValue('#heroSearch');
    check('深链 ?s= 预填搜索', v === 'puzzle', v);

    // deep link ?play= -> hash route
    await page.goto(`${BASE}/?play=${EMBED_ID}`, { waitUntil: 'load' });
    await sleep(1000);
    const hash = await page.evaluate(() => location.hash);
    check('深链 ?play= 归一化为 hash 路由', hash === `#/play/${EMBED_ID}`, hash);
    await page.close();
  }

  // ---------- T7: ops slots + ads fallback + game_expose ----------
  {
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(900);
    const opsBlocks = await page.locator('.ops-block').count();
    check('R-09 运营位渲染', opsBlocks >= 1, `${opsBlocks} 个运营位`);
    const fb = await page.locator('.ad-slot .ad-fallback').count();
    check('R-03 广告位 fallback 占位', fb >= 1, `${fb} 处 fallback`);
    const lbl = await page.locator('.ad-slot .ad-label').first().textContent().catch(() => '');
    check('R-03 广告标注「推广/广告」', /推广|广告/.test(lbl || ''), lbl);
    const evs = await getEvents(page);
    const exp = evs.filter(e => e.e === 'game_expose');
    check('P1-05 game_expose 有上报', exp.length > 0, `${exp.length} 次`);
    check('P1-06 game_expose 用 game_id', !exp.length || ('game_id' in exp[0] && !('g' in exp[0])), '');
    await page.close();
  }

  // ---------- T8: XSS + cover fallback + privacy ----------
  {
    const page = await ctx.newPage();
    let alerted = false;
    page.on('dialog', async d => { alerted = true; await d.dismiss(); });
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(300);
    // inject payload through the search box, which re-renders the grid
    await page.fill('#inlineSearch', '"><img src=x onerror=alert(1)>');
    await sleep(700);
    check('安全 XSS payload 未执行', !alerted, alerted ? '弹窗被触发' : 'no dialog');
    const scriptNodes = await page.evaluate(() => document.querySelectorAll('#gameGrid script').length);
    check('安全 无注入 script 节点', scriptNodes === 0, String(scriptNodes));

    // privacy policy reachable
    await page.goto(BASE, { waitUntil: 'load' });
    await page.locator('.footer-link').first().click();
    await sleep(300);
    const legalVisible = await page.locator('#legalOverlay').isVisible();
    check('合规 隐私政策可打开', legalVisible, String(legalVisible));
    // no stale "no ads" claim
    const bodyText = await page.locator('body').innerText();
    check('合规 无「无广告」旧文案', !/无广告/.test(bodyText), '');
    await page.close();
  }

  // ---------- T9: empty queue + flush mechanics ----------
  {
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(300);
    const q0 = await getQueue(page);
    check('R-06 队列初始不超阈值', q0.length < 10, `${q0.length} 条`);
    // trigger 10+ events to force flush
    for (let i = 0; i < 4; i++) {
      await page.locator('.card-fav').nth(i).click();
      await sleep(120);
    }
    await sleep(400);
    const log = await getLog(page);
    check('R-06 达到阈值触发 flush 落地', log.length > 0, `${log.length} 条已落库`);
    const pub = log.concat(await getQueue(page)).every(e => e.uid && e.sid && e.ts);
    check('R-06 公共属性 uid/sid/ts 齐全', pub, '');
    await page.close();
  }

  // ---------- T10: cover lightbox (v1.4) ----------
  {
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(500);

    // ⤢ on a card opens the full-frame viewer without opening the detail dialog
    await page.locator('.card-zoom').first().click();
    await sleep(350);
    const shotVisible = await page.locator('#shotLayer').isVisible();
    const modalHidden = await page.locator('#modalOverlay').isHidden();
    check('看大图 卡片 ⤢ 打开全屏大图', shotVisible && modalHidden, `shot=${shotVisible} modalHidden=${modalHidden}`);

    const src = await page.locator('#shotImg').getAttribute('src');
    check('看大图 大图指向封面原图', /^assets\/covers\/.+\.(jpg|png|webp)$/.test(src || ''), String(src));

    const evs = await getEvents(page);
    const sv = evs.filter(e => e.e === 'shot_view').pop();
    check('看大图 报 shot_view 且带 game_id', !!sv && typeof sv.game_id === 'number', JSON.stringify(sv || {}));

    // double-tap / double-click zooms in
    await page.locator('#shotStage').dblclick({ position: { x: 420, y: 260 } });
    await sleep(300);
    const tf = await page.locator('#shotFrame').evaluate(n => n.style.transform || '');
    check('看大图 双击放大生效', /scale\(2\.6/.test(tf), tf || 'no transform');

    const before = await page.locator('#shotCount').innerText();
    await page.keyboard.press('ArrowRight');
    await sleep(250);
    const after = await page.locator('#shotCount').innerText();
    check('看大图 ←→ 翻页切换下一张', before !== after && /\d+ \/ \d+/.test(after), `${before} -> ${after}`);

    await page.keyboard.press('Escape');
    await sleep(300);
    check('看大图 ESC 关闭', await page.locator('#shotLayer').isHidden(), '');

    // the detail dialog cover is also a zoom target
    await page.locator('.game-card').first().click();
    await sleep(350);
    await page.locator('#modalZoom').click();
    await sleep(300);
    check('看大图 详情封面可放大', await page.locator('#shotLayer').isVisible(), '');
    await page.close();
  }

  // ---------- T11: PWA (manifest + service worker + offline shell) ----------
  {
    const mres = await ctx.request.get(BASE + '/manifest.webmanifest');
    const man = mres.ok() ? await mres.json() : {};
    check('PWA manifest 可取且合法', mres.ok() && !!man.name && !!man.start_url,
      `status=${mres.status()} name=${man.name || ''}`);
    const sizes = (man.icons || []).map(i => i.sizes);
    check('PWA 图标含 192/512', sizes.includes('192x192') && sizes.includes('512x512'), sizes.join(','));
    check('PWA display=standalone', man.display === 'standalone', String(man.display));

    const swres = await ctx.request.get(BASE + '/sw.js');
    const swTxt = swres.ok() ? await swres.text() : '';
    check('PWA sw.js 可取', swres.ok() && /addEventListener\('fetch'/.test(swTxt), `status=${swres.status()}`);

    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(1500);
    const swState = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'unsupported';
      const reg = await navigator.serviceWorker.getRegistration();
      return reg ? (reg.active ? 'active' : 'registered') : 'none';
    });
    check('PWA Service Worker 已注册', swState === 'active' || swState === 'registered', swState);

    // offline: the shell must still render the catalogue
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'load' }).catch(() => {});
    await sleep(1200);
    const offlineCards = await page.locator('.game-card').count();
    const offlineTitle = await page.title().catch(() => '');
    check('PWA 离线仍能渲染目录', offlineCards > 10, `${offlineCards} 张卡片, title="${offlineTitle.slice(0, 24)}"`);
    check('v1.7 离线提示条可见', await page.locator('#offlineBar').isVisible(), '');
    await ctx.setOffline(false);
    await page.close();
  }

  // ---------- T12: v1.7 new features (search history / related / sync code) ----------
  {
    // FEAT-03 search history
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(400);
    await page.fill('#heroSearch', 'puzzle');
    await page.click('#heroSearchBtn');
    await sleep(500);
    const histVisible = await page.locator('#searchHist').isVisible();
    const chip = (await page.locator('#searchHist .hist-chip').first().textContent().catch(() => '')).trim();
    check('v1.7 搜索历史 chips 出现', histVisible && chip === 'puzzle', `visible=${histVisible} chip=${chip}`);
    await page.evaluate(() => { document.getElementById('heroSearch').value = ''; });
    await page.click('#searchHist .hist-chip');
    await sleep(400);
    const val = await page.inputValue('#heroSearch');
    check('v1.7 点搜索历史回填并搜索', val === 'puzzle', val);
    await page.click('#histClear');
    await sleep(250);
    check('v1.7 清空搜索历史', await page.locator('#searchHist').isHidden(), '');

    // FEAT-02 related games in modal
    await page.goto(BASE, { waitUntil: 'load' });
    await sleep(600);
    await page.locator('.game-card').first().click();
    await sleep(400);
    const title1 = await page.locator('#modalTitle').innerText();
    const relCount = await page.locator('#modalRelated .related-item').count();
    check('v1.7 详情弹窗相似游戏 3 款', relCount === 3, `${relCount} 款`);
    await page.locator('#modalRelated .related-item').first().click();
    await sleep(400);
    const title2 = await page.locator('#modalTitle').innerText();
    check('v1.7 相似游戏可点击切换详情', !!title2 && title2 !== title1, `${title1} -> ${title2}`);

    // FEAT-01 sync code: export → wipe → import
    await page.click('#modalFav');
    await sleep(200);
    await page.keyboard.press('Escape');
    await sleep(200);
    await page.click('#favBtn');
    await sleep(350);
    await page.click('#syncExportBtn');
    await sleep(250);
    const code = await page.inputValue('#syncText');
    check('v1.7 导出同步码 PV1-', /^PV1-[A-Za-z0-9_-]{10,}/.test(code), code.slice(0, 24) + '…');
    const favBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('pv_favs') || '[]').length);
    await page.evaluate(() => localStorage.removeItem('pv_favs'));
    await page.reload({ waitUntil: 'load' });
    await sleep(400);
    await page.click('#favBtn');
    await sleep(300);
    await page.click('#syncImportBtn');
    await sleep(250);
    await page.fill('#syncText', 'PV1-not-a-valid-code');
    await page.click('#syncApply');
    await sleep(250);
    const badToast = await page.locator('#toast').innerText();
    check('v1.7 非法同步码被拒绝', /无效/.test(badToast), badToast);
    await page.fill('#syncText', code);
    await page.click('#syncApply');
    await sleep(300);
    const favAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('pv_favs') || '[]').length);
    check('v1.7 同步码导入恢复收藏', favBefore > 0 && favAfter === favBefore, `${favBefore} -> ${favAfter}`);
    await page.close();
  }

  // ---------- T13: v1.7 iOS add-to-home-screen hint ----------
  {
    const iosCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    });
    await iosCtx.addInitScript(() => { navigator.sendBeacon = () => true; });
    await iosCtx.route('**/api/collect**', r => r.fulfill({ status: 204, body: '' }));
    const ip = await iosCtx.newPage();
    await ip.goto(BASE, { waitUntil: 'load' });
    await sleep(500);
    check('v1.7 iOS 首次显示添加到主屏提示', await ip.locator('#a2hsBanner').isVisible(), '');
    await ip.click('#a2hsClose');
    await sleep(200);
    await ip.reload({ waitUntil: 'load' });
    await sleep(400);
    check('v1.7 iOS 关闭后 7 天内不再显示', await ip.locator('#a2hsBanner').isHidden(), '');
    await iosCtx.close();
  }

  // ---------- T14: SEO 覆盖 + 渠道归因 ----------
  {
    // Detail pages used to cover only the top 600 by stars, i.e. 4.8% of a 12k
    // catalogue. The long tail now ships as real, indexable pages; assert on the
    // LAST sitemap entry, which is by construction a long-tail game.
    const sm = await (await ctx.request.get(BASE + '/sitemap.xml')).text();
    const gameLocs = [...sm.matchAll(/<loc>([^<]*\/games\/g-\d+)<\/loc>/g)].map(m => m[1]);
    check('SEO 详情页覆盖 > 600', gameLocs.length > 600, `${gameLocs.length} 个 /games/ URL`);
    const tailId = ((gameLocs[gameLocs.length - 1] || '').match(/g-(\d+)$/) || [])[1];
    const tail = tailId ? await (await ctx.request.get(`${BASE}/games/g-${tailId}.html`)).text() : '';
    check('SEO 长尾详情页可访问', !!tail && tail.includes('<h1>') && tail.includes('rel="canonical"'), `g-${tailId}`);
    check('SEO 长尾页含 JSON-LD VideoGame', /"@type":\s*"VideoGame"/.test(tail), '');
    check('SEO 长尾页含玩法速览 + 同类推荐', tail.includes('玩法速览') && tail.includes('同类推荐'), '');
    check('SEO 长尾页 CTA 走站内', tail.includes('?g=' + tailId), '');

    const page = await ctx.newPage();
    await page.goto(BASE + '/?utm_source=newsletter&utm_medium=email&utm_campaign=launch', { waitUntil: 'load' });
    await sleep(700);
    let evs = await getEvents(page);
    // ctx is shared with T1–T13, so the rolling log already holds untagged
    // page_views from earlier tests: assert on the newest one.
    const pv = evs.filter(e => e.e === 'page_view').pop();
    check('UTM 事件带来源标签',
      !!pv && pv.utm_source === 'newsletter' && pv.utm_medium === 'email' && pv.utm_campaign === 'launch',
      pv ? `${pv.utm_source}/${pv.utm_medium}/${pv.utm_campaign}` : 'no page_view');
    check('UTM 首触点记录', !!pv && pv.first_source === 'newsletter', pv ? String(pv.first_source) : '');

    await sleep(1600);   // page_view is deduped inside a 1.5s window
    await page.goto(BASE + '/?utm_source=twitter&utm_medium=social', { waitUntil: 'load' });
    await sleep(700);
    evs = await getEvents(page);
    const pv2 = evs.filter(e => e.e === 'page_view').pop();
    check('UTM 末触点更新', !!pv2 && pv2.utm_source === 'twitter', pv2 ? String(pv2.utm_source) : '');
    check('UTM 首触点保持', !!pv2 && pv2.first_source === 'newsletter', pv2 ? String(pv2.first_source) : '');
    await page.close();

    const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await fresh.addInitScript(() => { navigator.sendBeacon = () => true; });
    await fresh.route('**/*', async route => {
      const url = route.request().url();
      if (url.includes('/api/collect')) return route.fulfill({ status: 204, body: '' });
      if (url.startsWith(BASE)) return route.continue();
      return route.abort();
    });
    const fp = await fresh.newPage();
    await fp.goto(BASE, { waitUntil: 'load' });
    await sleep(700);
    const fev = (await getEvents(fp)).find(e => e.e === 'page_view');
    check('无 UTM 时不打来源标签',
      !!fev && fev.utm_source === undefined && fev.first_source === undefined,
      fev ? JSON.stringify({ s: fev.utm_source, f: fev.first_source }) : 'no page_view');
    await fresh.close();
  }

  await browser.close();

  const failed = results.filter(r => !r.pass);
  console.log(`\n===== ${results.length - failed.length}/${results.length} PASS =====`);
  if (failed.length) {
    console.log('FAILED:');
    failed.forEach(f => console.log(` - ${f.name}  ${f.detail || ''}`));
    process.exit(1);
  }
})().catch(e => { console.error('RUNNER ERROR', e); process.exit(2); });
