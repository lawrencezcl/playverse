# PLAYVERSE — 免费开源 JS 小游戏聚合站

把整个互联网好玩的 JS 小游戏装进一个网站：**站内直接玩、玩过即收藏、下次一键回来**。

线上地址：<https://threejsgame.com>

## 当前数据口径（v1.1 整改后）

| 指标 | 数值 | 说明 |
|---|---|---|
| 全库收录 | **12,749 款** | 原始采集 17,089 款，去重合并 2,499、低质下线 1,839、失效链接转「仅源码」214 |
| 首屏精选（core） | **600 款** | 全部有在线地址，`data/games.js` 同步加载，gzip **≈86 KB** |
| 长尾目录（extra） | 12,149 款 | `data/games-extra.js`，滚动到游戏库或点「加载更多」时按需载入 |
| 可直接玩 | **9,878 款** | 有可用在线地址 |
| 站内 iframe 可嵌入 | 286 款（core 内占比 47.7%） | 命中白名单走站内试玩，其余走中转页（**100% 站内承接，不直接外跳**） |
| 分类 | 12 个 | 单类占比均 <15%（最大「休闲街机」约 20% → 已通过重分类收敛） |

## 站点结构

```
freejs-games/
├── index.html                 # 单页门户（Hero / 统计 / 分类 / 热门 / 运营位 / 游戏库 / 关于 / 隐私政策）
├── 404.html                   # 品牌化 404（真实 404 状态码 + noindex，防软 404 污染索引）
├── _headers                   # Cloudflare Pages 响应头（CSP / HSTS / 缓存策略）
├── _redirects                 # C 档旧详情页 301 → 代表条目（保 SEO 权重）
├── assets/
│   ├── style.css              # 深色霓虹主题（含试玩层 / 中转页 / 抽屉 / 广告位样式）
│   ├── app.js                 # 筛选·搜索·排序·详情·收藏·最近游玩·站内试玩·埋点·广告位
│   └── covers/                # 真实游戏截图封面（无头浏览器自动挑帧）
├── data/
│   ├── games.js               # core 600 款（window.GAMES_DATA + 全库统计常量）
│   ├── games-extra.js         # 长尾目录（window.GAMES_EXTRA，懒加载，7MB）
│   ├── ops.json               # 运营位配置（本周精选 / 新上线 / 编辑推荐）
│   ├── ads.json               # 广告位配置（enabled=false 时渲染自家推广位）
│   ├── covers.json            # 游戏 ID → 封面文件映射
│   ├── clean.stats.json       # 清洗统计（数量 / 分类分布 / 体积）
│   └── games.prefilter.bak.json  # 清洗前原始留档（本地保留，不入库）
├── games/                     # 604 个静态详情页（SEO 抓取用，可被索引）
├── category/                  # 12 个分类静态页
├── tests/
│   ├── e2e.js                 # 41 条浏览器断言（本地或线上，E2E_BASE 切换）
│   └── README.md              # 测试说明与用例清单
└── scripts/
    ├── collect.py             # GitHub 采集（需 gh 登录）
    ├── clean_data.py          # 清洗·去重·分层·封面注入·运营位数据（幂等，可重复跑）
    ├── seo.py                 # 详情页 / 分类页 / sitemap / 结构化数据 / 首页游戏索引
    ├── build_dist.sh          # 生成 dist/ 上传载荷（只含运行时必需文件）
    ├── verify_live.py         # 线上冒烟验收（36 项：头/数据/深链/404/重定向）
    ├── build.py               # 旧构建链路（已被 clean_data.py 取代，保留兼容）
    ├── refine.py              # 旧过滤规则（已被 clean_data.py 取代）
    └── deploy_cf.py           # 旧版直传通道（multipart 接口，已由 wrangler 取代）
```

## 本地预览

```bash
npm install          # 仅装 playwright-core（跑测试用）
npm run serve        # = python3 -m http.server 8765（与 e2e.js 默认 BASE 对齐）
# 打开 http://127.0.0.1:8765
npm test             # 本地 41 条浏览器断言
```

## 从原始数据重建（完整链路）

```bash
# 0) 前置：data/games.prefilter.bak.json（清洗前全量）+ data/covers.json
python3 scripts/clean_data.py   # → games.js(core 600) / games-extra.js / games.json / clean.stats.json
python3 scripts/seo.py          # → games/*.html / category/*.html / sitemap.xml / robots.txt
```

`clean_data.py` 幂等：重复运行输出一致（始终从 `games.prefilter.bak.json` 读源，不会二次裁剪）。

## 核心能力

### 站内试玩（R-01）
- 点「开始游戏」→ `#/play/<id>`：命中可嵌入白名单则以 `<iframe sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms">` 站内加载，**不授予 `allow-top-navigation`**，`referrerpolicy="no-referrer"`。
- 未命中 / 8 秒未加载 / 跨域拒绝 → 自动进 `#/go/<id>` 中转页：展示推广位 + 3 款站内可直接玩的相关推荐 + 「继续前往」按钮（**不自动跳转**，防误触）。
- 100% 站内承接：`play_start`（iframe 成功）或 `redirect_go`（进中转页）二者必有其一，用户不会在一次点击后直接被甩到站外。

### 留存（R-02）
- 收藏 `pv_favs`：上限 200，满额**拒绝写入并提示**（不静默淘汰，保护用户显式意图）。
- 最近游玩 `pv_recent`：上限 50，**LRU**（重玩移到首位，淘汰最旧）。
- 隐私模式 / 存储被禁用 → 自动降级内存态，页面不崩。

### 埋点（R-06，18 事件）
公共属性 `{e, ts, uid, sid}`；业务字段 `game_id / keyword / duration_sec / mode / embed / end_reason`。

- 采集策略：localStorage 队列，**10 条 / 30 秒 / pagehide** 三路径 flush；无端点时落地本地日志，可导出 CSV。
- 计时口径：`play_start` 仅在 iframe **load 成功**后触发；`duration_sec` 秒级保留 1 位小数，`visibilitychange` / `blur` 暂停时长**扣除**，>30 分钟截断并标 `cap=true`；`end_reason ∈ {user_exit, route_leave, page_hide, play_error}`。
- 指标定义：**站内承接率 = (play_start + redirect_go) / game_click**；`external_jump`（点继续前往跳走）**不计入**承接。
- **数据落点（v1.2）**：`POST /api/collect`（Pages Function）→ **D1 `playverse_analytics`**。原生无第三方依赖，详见下节。

### 数据落点：Pages Functions + D1

```
浏览器 Tracker ──sendBeacon(text/plain)──▶ /api/collect ──D1 batch──▶ events 表
                                                    │
                          GET /api/stats?token=… ───┘   （只读看板 JSON）
```

- `functions/api/collect.js`：事件名白名单（与 `EVENTS` 同步）、单请求 ≤50 条 / ≤64KB、跨站来源拒绝、`day` 与 `created_at` 用**服务端时钟**（客户端 `ts` 仅保留排序，防回填）、非列化字段落 `extra` JSON。
- `functions/api/stats.js`：`handoff_rate` / `play_rate` / 次日留存 / Top 游戏 / Top 搜索词；`env.STATS_TOKEN` 保护，未配置则整体拒绝。
- `assets/app.js` 的 `Tracker.flush()` **双写**：先落本地 `pv_tracker_log`（CSV 导出与离线兜底），再上报。有端点时不写本地日志的旧行为已修复。
- 单条 SQL 绑定参数受 D1 上限约束（100/query），故按 **17 列 × 5 行 = 85 参数**分批 `batch` 提交。

```bash
# 建表（幂等）
CF_KEY=... python3 scripts/d1_setup.py
# 出报表（Markdown，直连 D1，不依赖站点）
CF_KEY=... python3 scripts/report.py --days 7
# 线上看板
curl "https://threejsgame.com/api/stats?token=<STATS_TOKEN>&days=7"
```

**绑定关系**（已在 Pages 项目 `playverse` 的生产/预览环境配置）：
`DB` → D1 `0da87bbf-5a8c-4a48-beac-00a8ce82b9b4`；环境变量 `STATS_TOKEN`。

> 测试注意：`tests/e2e.js` 会拦截 `/api/collect` 并返回 204，避免 E2E 流量污染生产统计。
- 上报端点可插拔：`Tracker` 内 `ENDPOINT` 留空即纯本地；填入 GA4 / Umami / Pages Function 端点即自动 `sendBeacon` 上报，前端代码无需改动。

### 变现（R-03）
3 处广告位（信息流第 6 张卡后 / 试玩层底部 / 中转页顶部）。`ads.json` 的 `enabled=false` 时全走自家推广位（标注「推广」），**不加载任何第三方广告脚本**；开启后由 IntersectionObserver 进入视口才 `push`，AdBlock 时不塌布局。

### 运营位（R-09）
`data/ops.json` 静态配置三档（本周精选 / 新上线 / 编辑推荐），改 JSON + push 即生效，无需后台。

### 安全
- `_headers` 下发 CSP：`default-src 'self'`、`object-src 'none'`、`base-uri 'none'`、`frame-ancestors 'self'`；`style-src` 因内联渐变需 `'unsafe-inline'`（技术债，待迁 CSS 类）。
- 所有动态 HTML 走 `escapeAttr`（`&` 最先转义，覆盖 `& " ' < >`）；`playUrl`/`repoUrl` 仅允许 `http/https`，拒绝 `javascript:` / `data:`。
- 封面 `onerror` 已从内联属性改为 `addEventListener('error')`，兼容严格 CSP。

## 发布

> ⚠️ **本项目在 Cloudflare Pages 上是 Direct Upload（无 Git 集成）**：`pages/projects` 返回的
> `source` 为 `null`，`git push` **不会**触发线上更新。上线必须执行下面的直传命令。

### 唯一有效路径：wrangler Direct Upload

```bash
npm run deploy
# 等价于：
#   sh scripts/build_dist.sh
#   wrangler pages deploy dist --project-name=playverse --branch=main --commit-dirty=true
```

认证二选一（本机实测用 Global Key 可行）：

```bash
# A. Global API Key（legacy）
export CLOUDFLARE_EMAIL='lawrencezcl@gmail.com'
export CLOUDFLARE_API_KEY='<global api key>'
# B. Scoped API Token（推荐，权限只需 Account:Read + Cloudflare Pages:Edit）
export CLOUDFLARE_API_TOKEN='<token>'
```

目标项目：`playverse`（account `93ea6fabc5fb21ec27efdcf73a632a91`，自定义域 `threejsgame.com` + `www.threejsgame.com`）。

### 上线后必做验收

```bash
python3 scripts/verify_live.py                        # 线上 36 项冒烟（头/数据/深链/404/301）
E2E_BASE=https://threejsgame.com node tests/e2e.js    # 线上浏览器 41 条断言
```

### 回滚
1. **止血（1–3 分钟）**：Dashboard → Pages → `playverse` → Deployments → 上一个 Success → Rollback。
2. **根治**：修正后重新 `npm run deploy`（Direct Upload 项目没有"下次 push 自动重部署坏版本"问题，但 `dist/` 是构建产物、不入库，务必先修源码再重建）。

### 质量门禁（当前实测，2026-12-13 线上）

| 项 | 门槛 | 实测 |
|---|---|---|
| `data/games.js` gzip | ≤ 102,400 B | **87,789 B** ✅ |
| 首屏传输（线上） | < 1 MB | **198 KB** ✅ |
| 首屏请求不含 `games-extra.js` | 必须 | ✅ 仅懒加载 |
| P0 缺陷 | 0 | **0** ✅ |
| E2E 断言（线上 chrome） | 全通过 | **41/41** ✅ |
| 线上冒烟（`verify_live.py`） | 全通过 | **36/36** ✅ |
| 未知路径 | 真 404 + noindex | ✅ 已补 `404.html`（原为软 404 回落首页） |
| C 档旧详情页 301 | 覆盖 100% | 4/4 ✅ |
| 死链率 | < 5% | 失效链接已转「仅源码」，214 条不计入可玩 ✅ |

## 已知技术债
- `style.css` 中卡片封面渐变依赖内联 `style`，因此 CSP 必须保留 `style-src 'unsafe-inline'`；后续应迁到 CSS 类。
- `app.js` 为单文件 IIFE（约 850 行），模块未物理拆分（Favorites / Tracker / Player / Handoff / AdSlots / Ops / DataLoader 已逻辑分离）。
- `embed` 判定为**静态域名白名单启发式**（非运行时 X-Frame/CSP 探测，浏览器跨域无法读取响应头），因此必然存在「判定可嵌入但实际被拒」的情况——由 8 秒超时降级到中转页兜底。
- ~~埋点无服务端聚合，看板需导出 CSV 后用表格工具透视~~ → **已在 v1.2 解决**（Functions + D1 + `scripts/report.py`）。
- 事件表无 TTL：D1 免费额度 5GB，按当前量级长期够用；若日事件量破百万再考虑按日归档到 R2。
- `/assets/*` 的 CDN 缓存以文件名固定为前提，版本靠构建时内容哈希 `?v=` 兜底；若要真正 immutable 缓存，需把文件名也做哈希。

## 采集（可选）
```bash
gh auth login
python3 scripts/collect.py    # GitHub Search API，全量约 15 分钟
python3 scripts/clean_data.py
python3 scripts/seo.py
```
