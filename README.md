# PLAYVERSE — 免费开源 JS 小游戏聚合站

把整个互联网好玩的 JS 小游戏装进一个网站：**站内直接玩、玩过即收藏、下次一键回来**。

线上地址：<https://threejsgame.com> · 当前版本 **v1.7**（2026-12-16）

## 当前数据口径（v1.7，与 `data/clean.stats.json` 同步）

| 指标 | 数值 | 说明 |
|---|---|---|
| 全库收录 | **12,464 款** | 原始采集 17,089 款，去重合并 2,475、低质下线 2,150（0 星 1,818 + 非游戏 332）、失效链接转「仅源码」205 |
| 首屏精选（core） | **600 款** | 全部有在线地址，`data/games.js` 同步加载，gzip 实测见验收门禁 |
| 长尾目录（extra） | 11,864 款 | 构建时切成 10 个分片 `data/extra/chunk-01…10.js`，滚动到游戏库底部自动按需加载 |
| 可直接玩 | **9,688 款** | 有可用在线地址 |
| 站内 iframe 可嵌入 | **7,802 / 12,464（62.6%）** | 全目录 8,130 个 host 实测 X-Frame-Options / CSP frame-ancestors；1,339 个 host 因本机网络不可达记 unknown（`embed=-1`），走静态白名单兜底 |
| 分类 | 12 个 | 单类占比均 <21%（休闲街机 2,518 最多，儿童教育 147 最少） |
| 埋点事件 | 19 种 | `assets/app.js` 事件字典，D1 `events` 表 |

## 站点结构

```
freejs-games/
├── index.html                 # 单页门户（Hero / 统计 / 分类 / 热门 / 运营位 / 游戏库 / 关于 / 隐私政策）
├── 404.html                   # 品牌化 404（真实 404 状态码 + noindex，防软 404 污染索引）
├── _headers                   # Cloudflare Pages 响应头（CSP / HSTS / 缓存策略）
├── _redirects                 # C 档旧详情页 301 → 代表条目（保 SEO 权重）
├── assets/
│   ├── style.css              # 深色霓虹主题（含试玩层 / 中转页 / 抽屉 / 广告位 / v1.7 新 UI 样式）
│   ├── 404.css                # 404 页专用样式（v1.7 外链，CSP style-src 'self'）
│   ├── detail.css             # 600 详情页样式（v1.7 外链，由 seo.py 生成）
│   ├── category.css           # 12 分类页样式（v1.7 外链，由 seo.py 生成）
│   ├── app.js                 # 筛选·搜索·排序·详情·收藏·同步码·相似游戏·搜索历史·试玩·埋点
│   ├── fonts/                 # 自托管 latin 字体（Inter / Barlow Condensed，4 个 woff2）
│   ├── pwa/                   # PWA 图标（192/512/apple-touch-icon）
│   └── covers/                # 真实游戏截图封面（无头浏览器自动挑帧）
├── functions/                 # Cloudflare Pages Functions
│   ├── api/collect.js         # 埋点写入 D1（事件白名单 / 64KB / 50 条上限）
│   ├── api/stats.js           # 只读看板 JSON（STATS_TOKEN 保护）
│   └── games/[id].js          # 长尾旧详情 URL 301 → 站内深链 + caches.default 边缘缓存（v1.7）
├── data/
│   ├── games.js               # core 600 款（window.GAMES_DATA + 全库统计常量）
│   ├── games-extra.js         # 长尾目录源（构建时切分为 dist/data/extra/chunk-*.js）
│   ├── game-index.tsv（dist）  # id → 分片号，Function 与分片深链共用
│   ├── ops.json               # 运营位配置（本周精选 / 新上线 / 编辑推荐）
│   ├── ads.json               # 广告位配置（enabled=false 时渲染自家推广位）
│   ├── covers.json            # 游戏 ID → 封面文件映射
│   ├── embed_probe.json       # 8,130 host 的嵌入判定（1/0/-1）
│   ├── clean.stats.json       # 清洗统计（数量 / 分类分布 / 体积）
│   └── games.prefilter.bak.json  # 清洗前原始留档（本地保留，不入库）
├── games/                     # 600 个静态详情页（SEO 抓取用，含差异化 guide 区块）
├── category/                  # 12 个分类静态页
├── tests/
│   ├── e2e.js                 # 65 条浏览器断言（本地或线上，E2E_BASE 切换）
│   └── README.md              # 测试说明与用例清单
├── docs/v1.7-交付/            # 2026-12-16 全栈交付文档（报告汇编 / 功能清单 / PRD / 方案）
└── scripts/
    ├── collect.py             # GitHub 采集（需 gh 登录）
    ├── probe_embed.py         # 全目录 host 嵌入探测（支持 --retry-unknown）
    ├── clean_data.py          # 清洗·去重·分层·封面注入·运营位数据（幂等，可重复跑）
    ├── seo.py                 # 详情页 / 分类页 / sitemap / 结构化数据 / 外链 CSS / 首页索引
    ├── build_dist.sh          # 生成 dist/ 上传载荷 + ?v= 内容哈希
    ├── verify_live.py         # 线上冒烟验收（48 项：头/数据/深链/404/重定向/v1.7 契约）
    ├── traffic_report.py      # 12h 流量复盘报告（边缘 + D1 双源，口径 v4）
    ├── d1_setup.py / report.py / audit_non_game.py / score_covers.py
    └── build.py / refine.py / deploy_cf.py  # 旧链路（保留兼容）
```

## 本地预览

```bash
npm install          # 仅装 playwright-core（跑测试用）
npm run serve        # = python3 -m http.server 8765（与 e2e.js 默认 BASE 对齐）
# 打开 http://127.0.0.1:8765
npm test             # 本地 65 条浏览器断言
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

### 埋点（R-06，19 事件）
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

### v1.7 新增（2026-12-16）
- **收藏同步码**：抽屉底部「导出同步码 / 导入同步码」，`PV1-` 前缀 Base64url 字符串，纯前端生成与解析，不上传服务器；导入去重合并收藏（上限 200）与最近游玩（上限 50），非法码有明确提示。
- **相似游戏**：详情弹窗底部展示 3 款同分类推荐（可嵌入优先、星标次之），点击直接切换详情，补强站内分发闭环。
- **搜索历史**：`pv_searches` 记录最近 5 个搜索词（去重置顶），Hero 搜索框下方 chips 可一键回填搜索 / 清空。
- **详情页内容差异化（R-10）**：`seo.py` 为 600 个详情页生成「玩法速览 / 适合谁玩 / 怎么玩 / 同类推荐」区块，内容由该条目自身数据组合（分类、引擎、许可、作者、星标、更新、嵌入判定、同类邻接），并附 3 条同类内链，避免模板化薄页。
- **PWA 引导增强**：iOS Safari 首次访问提示「分享 → 添加到主屏幕」（关闭后 7 天内不再出现）；离线时顶部常驻离线条。
- **首屏细节**：首屏 quick rail 前 4 张封面 `loading="eager" fetchpriority="high"`，封面图补 `width/height/decoding=async` 防 CLS。

### 安全
- `_headers` 下发 CSP（v1.7 已收敛）：`default-src 'self'`、`style-src 'self'`（无 `'unsafe-inline'`）、`object-src 'none'`、`base-uri 'none'`、`frame-ancestors 'self'`。卡片渐变 / 分类色已迁到 CSS 类（`.cov-fallback.g0…g7`、`.cat-card.ci-0…ci-11`），404 / 分类 / 详情页样式外链到 `assets/404.css`、`assets/category.css`、`assets/detail.css`。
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
python3 scripts/verify_live.py                        # 线上 48 项冒烟（头/数据/深链/404/301/v1.7 契约）
E2E_BASE=https://threejsgame.com node tests/e2e.js    # 线上浏览器 65 条断言
```

### 回滚
1. **止血（1–3 分钟）**：Dashboard → Pages → `playverse` → Deployments → 上一个 Success → Rollback。
2. **根治**：修正后重新 `npm run deploy`（Direct Upload 项目没有"下次 push 自动重部署坏版本"问题，但 `dist/` 是构建产物、不入库，务必先修源码再重建）。

### 质量门禁（当前实测，2026-12-13 线上）

| 项 | 门槛 | 实测 |
|---|---|---|
| `data/games.js` gzip | ≤ 102,400 B | **92,945 B** ✅ |
| 首屏传输（线上） | < 1 MB | **约 200 KB** ✅ |
| 首屏请求不含 `games-extra.js` | 必须 | ✅ 仅懒加载 |
| CSP `style-src` | `'self'`（无 unsafe-inline） | ✅ v1.7 已收敛 |
| P0 缺陷 | 0 | **0** ✅ |
| E2E 断言（本地 + 线上 chrome） | 全通过 | **65/65** ✅ |
| 线上冒烟（`verify_live.py`） | 全通过 | **48/48** ✅ |
| 未知路径 | 真 404 + noindex | ✅ `404.html` + 外链 404.css |
| C 档旧详情页 301 | 覆盖 100% | 4/4 ✅ |
| 长尾旧详情 301 | 覆盖 100% | `/games/g-<id>` 在册长尾 → `/?g=&c=` ✅ |
| 详情页结构化数据 | VideoGame + BreadcrumbList | 600/600 ✅ |
| 死链率 | < 5% | 失效链接已转「仅源码」，205 条不计入可玩 ✅ |

## 已知技术债（v1.7 更新）
- ~~`style.css` 中卡片封面渐变依赖内联 `style`，因此 CSP 必须保留 `style-src 'unsafe-inline'`~~ → **v1.7 已解决**：CSS 类 + 样式外链，CSP 收敛为 `style-src 'self'`。
- `app.js` 为单文件 IIFE（约 1,260 行），模块未物理拆分（Favorites / Tracker / Player / Handoff / AdSlots / Ops / DataLoader / SyncCode / SearchHist 已逻辑分离）。
- `embed` 判定中 1,339 个 host 为 `embed=-1`（本机网络无法到达 `*.vercel.app` / `*.itch.io` 等）；换网络执行 `python3 scripts/probe_embed.py --retry-unknown` 可只重探这批，随后重跑 `clean_data.py` + `seo.py`。判定仍属静态探测（非运行时），实际被拒时由 8 秒超时降级到中转页兜底。
- 全站 504（Pages 源站超时）中 98.9% 为 `nginx-ssl early hints` 探测，与站点无关；由 `traffic_report.py` 的 `cf_504_attr` 持续归因，需 Cloudflare 侧日志进一步定位。
- ~~埋点无服务端聚合~~ → **v1.2 已解决**（Functions + D1 + `scripts/report.py`）。
- 事件表无 TTL：D1 免费额度 5GB，当前 8,088 行长期够用；若日事件量破百万再按日归档 R2。
- `/assets/*` 缓存仍以固定文件名 + `?v=` 内容哈希兜底；若要 immutable 缓存需文件名哈希化。
- 详情页 guide 由数据组合生成（非人工撰写），降低模板雷同度但不等同于原创评测。

## 采集（可选）
```bash
gh auth login
python3 scripts/collect.py    # GitHub Search API，全量约 15 分钟
python3 scripts/clean_data.py
python3 scripts/seo.py
```
