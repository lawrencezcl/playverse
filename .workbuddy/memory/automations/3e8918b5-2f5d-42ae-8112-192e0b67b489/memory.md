# playverse 12h 流量复盘与推进 · 执行记录

## 2026-12-14 12:01 CST（第 2 期）

- 取数：`python3 scripts/traffic_report.py --quiet` 正常。首跑产出 `traffic-2026-12-14-1201.md`，发现两处口径问题后改脚本重跑，最终基准为 `traffic-2026-12-14-1206.md`。
- 复盘：`reports/review-2026-12-14-1206.md`（4 段齐全）。
- 改进项：选 **f 数据口径**（给自动化会话打标 + 剔除 + 修不完整日假环比）。未选 a–e，理由：真人样本仅 2 会话 / 11 条事件 / 0 点击。
- 验证：build ok / 本地 E2E 54/54 / verify_live 37/37 / 线上 E2E 54/54，全部通过后发布。
- 入库：commit `ecf2130`，已推 origin/main（443 不通，用 `-c http.version=HTTP/1.1`）。
- 记忆：已 append `/Users/chenglinzhang/WorkBuddy/2026-12-13-16-45-23/.workbuddy/memory/2026-12-14.md`。

### 给下次的提醒
- 打标从本次部署 2026-12-14 04:10 UTC 起生效，**12-15 起才是第一个干净真人基线**；在那之前不要基于 D1 漏斗改 a–e。
- `traffic_history.json` 里 12-14 有 2 条快照（1201 旧口径 / 1206 新口径）。环比时取最后一条，且注意新增的 `partial_day` 字段：为 true 时 `requests_1d` 是当日至今，不可与整日直接比。
- 维持未做的维护待办：`/favicon.ico` 404、`/data/extra/chunk-99.js` 404、`/games/` 404。
- 若下期仍出现 1–3 秒内 110~117 条事件的会话，先查 `?v=` 缓存是否让浏览器跑了旧 `app.js`。

## 2026-12-15 10:16 CST（第 3 期）

- 取数：`traffic_report.py --quiet` 首跑产出 `traffic-2026-12-15-1013.md`（旧口径近24h真人 11）；查实其中 10 个为未打标的短时爆发回放会话，修正脚本后重跑，基准 `traffic-2026-12-15-1016.md`（近24h真人 2，累计真人 2691→629）。中间一次 SQL 语法错误产出的 1015 报告/快照已删除。
- 复盘：`reports/review-2026-12-15-1016.md`（4 段齐全）。12-14 整日边缘 13,065 请求 / 5,525 浏览 / 382 独立访客 / 缓存 4.8%；48h 404 4,532（386 个已下架 /games/g-* 旧 id 占 1,930）。
- 改进项：仍选 **f 数据口径**——BOT_SQL 增加“短时爆发回放”（≥80 曝光 + 无任何非被动交互 + 跨度≤5s 或速率≥10/s）。未选 a–e：修正后真人样本仅 2 会话 / 0 交互。
- 验证：build ok / 本地 E2E 54/54 / 部署成功 / verify_live 37/37 / 线上 E2E 54/54。
- 入库：commit `c3098ca`，已推 origin/main（`-c http.version=HTTP/1.1`）；已 append 12-15 记忆日志。

### 给下次的提醒
- `BOT_SQL` 现为四条：extra.bot / 无头 UA / 单会话曝光 ≥800 / 短时爆发回放。12-15 仍剩 1 个 GB 81曝光/16秒/0交互会话（约 5 次/秒，低于 10 阈值）被保守保留，下期留意其数量。
- 404 大项是 386 个旧 `/games/g-*` id（1,930 次/48h），下个维护窗口可做 301/410；小项 `/favicon.ico` 44、`/data/extra/chunk-99.js` 15、`/games/` 10。
- 12-14 整日缓存命中 4.8% 是 dynamic 占比上升（38.6%→72.5%），非配置回退；12-14 504 687 次待观察。
- 真人样本仍为 2 会话 / 0 交互，继续不要基于 D1 漏斗启动 a–e。

## 2026-12-15 12:01 CST（第 4 期）

- 取数：`traffic_report.py --quiet` 正常，产出 `traffic-2026-12-15-1201.md`；4.0h 部分日 960 请求 / 101 浏览 / 71 独立访客 / 缓存 48.6%；D1 近24h 真人仍 2 会话 / 0 交互，两小时内无新增行；48h 404 4,539。
- 复盘：`reports/review-2026-12-15-1201.md`（4 段齐全）。全量拆解 48h 404：/games/g-* 3,196 次 / 1,035 id，其中 922 个（3,070 次）是仍在收录但无静态页的长尾条目（纠正上期"已下架"结论）。
- 改进项：维护性工作（数据无 a–e 指向）——长尾旧详情 404 治理 + 收录数文案修正。新增 `functions/games/[id].js`（在册长尾 301→`/?g=id&c=chunk`，静态 600 页与 _redirects 透传，未在册保持 404）；build 生成 game-index.tsv；app.js 支持按分片加载长尾 ?g= 深链；seo.py 收录数改读 clean.stats.json（17000+→12,464，修中文字体）；_redirects 加 /favicon.ico→favicon.svg。
- 验证：build（?v=74faa14a，1,594 文件）/ 本地 E2E 54/54 / 本地 wrangler pages dev 路由实测 / 部署成功（上传 607 文件 + Functions bundle）/ verify_live 37/37 / 线上 E2E 54/54。
- 入库：见下方 commit；外部记忆已 append 12-15 文件。
- 下期注意：看 48h 404 是否明显回落（预期去掉约 3,070 次/48h）；/games/* 现走 Function 透传（核心详情 cf-cache-status DYNAMIC）观察缓存与调用量；真人样本仍 2 会话 0 交互，继续不要启动 a–e。

## 2026-12-15 12:37 CST（用户追加：复盘建议深度落地）
- 深度分析：`reports/deepdive-2026-12-15-1237.md`。核实 404 从 4,539/48h 降至近 1h 10 次（全为保留路径）；504 为全站 Pages 超时非 Function 回归；/games/* 为 DYNAMIC。
- 实现：TD-9 全目录嵌入探测（8,130 host；embed 6,870→7,790；网络错误 -1 unknown）；字体自托管去 Google Fonts + defer + CSP 收敛；详情页 LCP 属性 + BreadcrumbList；apple-touch-icon 301。未做 a/d/f（无样本/无数据指向）。
- 验证发布：build v=4dedc1f4 / 本地 E2E 54/54 / 部署成功 / verify_live 37/37 / 线上 E2E 54/54。
- 下期：504 全站待查；unknown 1,566 host 换网重跑；真人样本仍不足。报告 `reports/deepdive-2026-12-15-1237.md`。

## 2026-12-16 11:03 CST（第 5 期）

- 取数：`traffic_report.py --quiet` 首跑 `traffic-2026-12-16-1055.md`；发现 D1 又漏 2 个低曝光回放会话，改口径后重跑，最终基准 `traffic-2026-12-16-1103.md`（中途括号错误的 11:02 快照已清理）。今日部分日 3.0h：4,001 请求 / 2,168 浏览 / 157 独立访客 / 缓存 2.1%；今日浏览器类仅 5.8%，已验证爬虫 50.2%，`nginx-ssl early hints` 504 探测 43.5%；12-16 404 仅 3 次（长尾 301 生效）。
- 复盘：`reports/review-2026-12-16-1103.md`（4 段齐全）。真人样本仍不足，24h 仅 1 访客 / 1 page_view / 0 交互。
- 改进项：f 数据口径 v3——`BOT_SQL` 爆发回放阈值收紧（≥20 次快爆发 ≤5s 或 ≥10/s；≥60 次且 ≤20s），修正外层括号；报告新增 48h/今日爬虫拆解与 504 归因。D1 未删行，累计真人 714→362。
- 验证：build `?v=4dedc1f4`（站点未改）/ 本地 E2E 54/54 / 部署成功 / verify_live 37/37 / 线上 E2E 54/54。
- 入库与记忆：已提交并推送；已 append 工作区与外部 12-16 记忆。

### 给下次的提醒
- 报告顶部已有「爬虫与自动化流量拆解」，边缘请求/缓存/504 先看浏览器类占比再看环比；`nginx-ssl early hints` 的 504 与站点无关但量大。
- D1 新阈值：≥20 次快爆发 / ≥60 次慢爆发；12-13 一个 30 次/21 秒无交互会话仍保守保留。若下期再出现新的漏网形态再评估，不轻易再降。
- 404 已近零（12-16 仅 3 次），长尾 301 被 Meta 爬虫大量跟随（48h 301 1,192）。Watch 缓存/504 不受爬虫波误导。
- TD-9 unknown 1,566 host 待换网重跑；真人样本仍 1 会话/24h，继续不要启动 a–e。

## 2026-12-16 12:06 CST（第 6 期，距上期 1.05h）

- 取数：`traffic_report.py --quiet` 首跑 `traffic-2026-12-16-1202.md`；新增自测归因后重跑，最终基准 `traffic-2026-12-16-1206.md`（同数据，多 `selftest_smoke_48h=65`）。
- 复盘：`reports/review-2026-12-16-1206.md`（4 段齐全）。12-16 部分日 4.1h：4,856 请求 / 2,224 浏览 / 175 独立访客 / 缓存 13.1%；较 03:03 快照 +855 请求(+21.4%)，增量集中在 03:00 UTC 小时 853 请求/54 浏览，源为 CN ChromeHeadless 自测波（上轮部署 verify_live + 线上 E2E）。D1 无变化：8,088 / 自动化 7,726 / 真人 362；近24h 1 访客/1 page_view/0 交互。
- 改进：f 口径——`scripts/traffic_report.py` 新增 `cf_selftest()` 自测/验证流量归因（UA `playverse-smoke/1.1`，点名 3 条故意 404 探针路径），摘要新增 `selftest_smoke_48h`。a–e 未做（真人样本不足；TD-9 1,566 未知 host 本机复测仍 URLError；SEO/封面/文案核对无异常）。
- 验证：build 1,598 文件 `?v=4dedc1f4`（站点未变）/ 本地 E2E 54/54 / 部署成功 / verify_live 37/37 / 线上 E2E 54/54。
- 入库：commit `6c2bb62`，已推 origin/main；已 append 工作区与外部 12-16 记忆。

### 给下次的提醒
- 12-16 有 04:01 首跑与 04:06 最终两条同源快照，下期环比取最后一条 `04:06:18`（含 `selftest_smoke_48h`）。
- 部署验证时段会有固定自测波（CN ChromeHeadless + `playverse-smoke/1.1` + 3 条 404 探针），先看报告「自测/验证流量」行再判读请求/缓存变化。
- 真人样本仍 1 page_view/24h、0 交互，继续不要启动 a–e；TD-9 unknown 1,566 host 需换网重跑；404 48h 4,094 是 12-14 尾 + 自测/扫描，非坏链。

## 2026-12-17 00:01 CST（第 7 期，距上期 5.0h）

- 取数：`traffic_report.py --quiet` 正常，产出 `traffic-2026-12-17-0001.md`。12-16 部分日 16.0h：8,746 请求 / 3,248 浏览 / 329 独立访客 / 缓存 21.6%；较 12-16 19:00 快照（11.0h）+671 请求 / +142 浏览 / +72 访客 / 缓存 -0.7pp；48h 404 1,283→545（12-14 旧噪声滚出窗口），504 3,373（99.4% nginx-ssl），selftest 86 持平；D1 累计 8,566 / 自动化 8,226 / 真人 340（+2），近24h 3 访客 / 3 page_view / 1 详情 / 1 点击 / 0 play_start / 2 跳出。
- 复盘：`reports/review-2026-12-17-0001.md`（4 段齐全）。关键样本 06:26 UTC SG Firefox 从 ?g=13899796 → game_click → error iframe_timeout → 中转页 7s 后跳源站；根因是 micropolisJS https URL 301 经 http:// 被 CSP frame-src https:/混合内容拦截。
- 改进项：a（详情→站内开玩漏斗漏点）——`clean_data.py` 将 embed=1 的 http:// playUrl 升 https + 13899796 固定到探测 final https；`app.js` Player.open 升级/拦截非 https 兜底。审计发现 268 个 embed=1 http 必被拦且被拦 iframe 仍触发 load=假 play_start（线上复现 48744267）；修 269 个（核心54+长尾215），embed=1 http=0，收录 12,464 / embed 7,802 不变；`?v=8ebd98d9`。
- 验证：build 1,601 文件 / 本地 E2E 65/65 / 部署成功（14 新文件）/ verify_live 48/48 / 线上 E2E 65/65（任务文本 54/37 是 v1.7 前基线，仓库现为 65/48，全过）。commit `58f14c2` 已推 origin/main。
- 下期注意：观察 error:iframe_timeout 是否复现（按 game_id 归因）；部署后自测波先剔除；真人样本仍仅 3 会话，继续不要改首屏布局/横滑条；https 升级后极少数不支持 https 的主机会 8s 超时落中转页，留意按 host 汇总。

## 2026-12-17 12:10 CST（第 8 期，距上期 12.0h）

- 取数：`traffic_report.py --quiet` 正常，产出 `traffic-2026-12-17-1203.md`。12-17 部分日 4.0h：1,462 请求 / 506 浏览 / 353 独立访客 / 缓存 5.6%；48h 状态 200 11,933 / 504 3,377 / 301 1,736 / 404 1,246；D1 累计 9,020 / 自动化 8,680 / 真人 340（无新增），漏斗 3→1→0→2 与上期一致。
- 复盘：`reports/review-2026-12-17-1203.md`（4 段齐全）。48h 404 +701 经近12h抽样确认是 /wp-admin、/.env 等扫描器流量非坏链；凌晨访客峰对应 4 个 0 交互回放会话（454 条，已被 BOT_SQL 剔除）；覆盖检查无异常。
- 改动：b TD-9（网络恢复）——`probe_embed.py` 补新 host + `--retry-unknown` 重探 1,338；host unknown 1,339→90、embed=1 5,631→6,398；长尾 game 新增可嵌 114 / 纠偏降级 373，全站 embed=1 7,802→7,543、收录 12,464 / playable 9,688 不变；`build_dist.sh` 哈希纳入 games-extra 防分片旧缓存，版本 `?v=a80913be`。
- 验证：build 1,601 文件 / 本地 E2E 65/65 / 部署成功（25 新文件） / verify_live 48/48 / 线上 E2E 65/65。
- 下期：先剔除部署后自测波；TD-9 余 90 个 -1 可换网重探；真人样本仍仅 3 会话，继续不要启动 a/d/e。

## 2026-12-18 00:01 CST（第 9 期，距上期 12.0h）

- 取数：`traffic_report.py --quiet` 正常，产出 `traffic-2026-12-18-0001.md`。12-17 部分日 16.0h：14,437 请求 / 5,564 浏览 / 2,088 独立访客 / 缓存 28.1%；较 4h 快照小时率 +146.6%，今日 UA 头部 AhrefsBot 5,158 + HeadlessChrome/159 4,308（自测 E2E）为主；48h 404 1,906(+660)/504 3,948 经抽样为扫描器与 early-hints 噪声；D1 累计 10,453 / 自动化 9,304 / 真人 1,149（+809），近24h 7 访客 / 9 会话，漏斗 7→2→1→2。
- 复盘：`reports/review-2026-12-18-0001.md`（4 段齐全）。真实会话：GB Mac 660s 逛 183 卡、站内开玩 125806847 24.5s；CN Android deeplink 786549193 iframe_timeout→中转页 6s 外跳（本机实测 1.5s 可嵌，属网络超时）；GB lang_switch en→zh。
- 改动：f 数据口径——`assets/app.js` 曝光上报加会话级 `exposedSeen` 去重（renderGrid 重写 innerHTML 会重建卡片并重置 data-exposed，真人长会话 787 曝光/183 卡=4.3×，距 SCROLL_BOT 800 误杀线仅 13 条）；新版 A/B 未去重 126/71 → 去重 71/71；不改 D1 历史行与 BOT 阈值。
- 基线修复：取数后同步 `origin/main 983dbe8`（含 v1.8 双语/7,832 详情页/`/embed`）后在其上叠加改动重新构建 `?v=cd5c000d`（11,491 文件/115M）部署；首次 16:09Z 曾误部署旧基线，已 16:2x 重部署覆盖（最终生产为 983dbe8+fix）。
- 验证：build ok / 本地 E2E 114/114 / 部署成功 / verify_live 76/76 / 线上 E2E 114/114；commit 742e8580 经 `push_via_api.py` 推为 origin ea6ad4fc98。
- 下期：先剔除部署自测波（E2E 用 HeadlessChrome UA，`cf_selftest` 只识别 playverse-smoke）；看 expose 去重后同卡是否零重复；TD-9 余 90 unknown；worldguessr CN 超时按 host;留意 `/embed` 与 `/zh/` 新页请求；本地做前先同步远端主线避免旧基线覆盖。

## 2026-12-18 12:03 CST（第 10 期，距上期 12.0h）

- 取数：`traffic_report.py --quiet` 正常，产出 `traffic-2026-12-18-1203.md`。12-18 部分日 4.0h：500 请求 / 68 浏览 / 56 独立访客 / 缓存 19.2%；小时率 124 vs 昨日 916（-86.5%），同钟点 4h 1,462→500；48h 404 2,000(+94) / 504 1,059(-73.2%，early-hints 滚出)；D1 累计 10,637 / 自动化 9,487 / 真人 1,150（+1），近24h 7 访客/10 会话，漏斗 7→2→1→2 不变。
- 曝光去重验证：生效后 4 个外部回放会话曝光==不同 game_id（46/46、39/39、46/46、48/48），修复前 121/48 等 2.4–2.5×；尚无真人长会话样本。
- 复盘：`reports/review-2026-12-18-1203.md`（4 段齐全）。12h 内真人仅 1 条回访 page_view（s-mxsdbdcs，同 uid u-mxm11gsf，/#categories，02:27Z）。
- 改进：维护（未选 a–e）——`index.html` title/meta/og/twitter `12,000+` 与 `manifest.webmanifest` `12000+ 款` 统一为 `12,464`（clean.stats.json output 一致）。审计：sitemap 8,457 全落地、封面 2,995 全有效、无坏链、分类页计数一致。
- 验证：build `?v=cd5c000d`（11,491 文件）/ 本地 E2E 114/114 / 部署 `be155a83` / verify_live 76/76 / 线上 E2E 114/114。commit `2da76c01` 经 API 推为 origin `8e5835ae03`。

### 给下次的提醒
- 本机 `npx --no-install wrangler` 找不到包，需用缓存 `~/.npm/_npx/32026684e21afda6/node_modules/.bin/wrangler`（4.175.0）；`git push` 443 仍失败，用 `push_via_api.py`。
- 观察真人长会话的 `game_expose` 去重是否保持 1:1；外部回放机器人持续出现（本期 4 个，0.4–3.5s / 39–48 卡），由 BOT_SQL 短时爆发兜住。
- 线上 E2E 用 HeadlessChrome UA，仍未进 `cf_selftest()`（只识别 playverse-smoke/1.1），下期判读无头占比时注意。
- 真人样本仍 7 访客/10 会话/24h，继续不要基于单样本启动 a/d/e；TD-9 余 90 unknown 需换网重探。

## 2026-12-19 00:01 CST（第 11 期，距上期 12.0h）

- 取数：`python3 scripts/traffic_report.py --quiet` 正常，产出 `reports/traffic-2026-12-19-0001.md`。12-18 部分日 16h：19,602 请求 / 15,224 浏览 / 246 访客 / 缓存 6.7%（小时率 1,224 vs 上期 124，+887%）；今日已验证爬虫 85.6% / 浏览器 5.5%；48h 404 2,027（+27）、504 1,001（-58）、301 963（-491）；D1 累计 10,842 / 自动化 9,672 / 真人 1,170（+20），近24h 1 访客 / 2 会话 / 2 page_view / 19 曝光 / 0 交互，漏斗 1→0→0→0。
- 归因：GraphQL 按 UA 定位 GPTBot/1.4 12-18 00:00–16:01Z 采样 16,839 次（200 16,767 / 301 69 / 404 3），其中 7,431 次落 `/`；全站 8,432 详情页（EN 7,832 + zh 600）各含 1 个 `/?g=<id>` Play 链接（200 同壳 canonical `/`），数量与 `/` 命中约 1:1 → 爬虫预算泄漏。
- 改动：c SEO——`scripts/seo.py` 详情页 Play 链接加 `rel="nofollow"`，robots 五组加 `Disallow: /*?g=`（含注释），重生成 7,832 EN + 600 zh 详情页、robots.txt、sitemap.xml（8,457 URL）；未动 app.js/data/Functions/D1/收录数 12,464，`?g=` 深链对真人仍 200。
- 验证发布：build 11,491 文件 / 115M `?v=cd5c000d`；本地 E2E 114/114（先清理上轮遗留占用 8765 的旧服务）；部署 `d2bf08de.playverse-9ta.pages.dev`；verify_live 76/76；线上 E2E 114/114（首次瞬时 ERR_CONNECTION_CLOSED，重试通过）；线上 robots 五组含 Disallow、EN/zh 详情页带 rel=nofollow、`?g=17446152` 仍 200。
- 入库：本地重挂到 origin/main `e11c8534` 后提交 `caecba37`，`git -c http.version=HTTP/1.1 push origin main` 成功（push_via_api 中途 SSL EOF 未用成）；已写外部与工作区 12-19 记忆。
- 下期注意：观察 GPTBot `/` 命中是否从 7,431 明显回落、详情页占比是否上升；`clientRequestPath` 不含 query，用 `/` 总量验证 robots 效果；`s-mxslxorf` 19 连发曝光是阈值 20 以下的老 uid 首屏正常批量，若反复出现 19–20 边缘形态再评估；真人样本仍 1 uid/0 交互，继续不启动 a/d/e；TD-9 待探 1 host。

## 2026-12-19 12:06 CST（第 12 期，距上期 12.0h）

- 取数：`traffic_report.py --quiet` 首跑 `traffic-2026-12-19-1202.md`；改自测口径后重跑，最终基线 `traffic-2026-12-19-1206.md`（12-19 部分日 4.1h：331 请求 / 141 浏览 / 105 访客 / 缓存 13.0%；12-18 整日收口 21,270 / 15,399 / 320 / 11.4%；48h 404 1,197（-830）、504 1,043、无头 21.8%；今日浏览器类 43.1%、已验证 14.3%、未知 40.9%）。
- 归因：GPTBot 16,839 采样集中在 12-18 09–11Z，16:00Z 后 Top UA 消失（robots/nofollow 约 16:1xZ 上线，无法区分因果）；12-18 16:00Z 部署小时 1,322 采样为 ChromeHeadless Mac 自测波；今日 02:00Z AI Crawler 采样落 `/zh/games/g-*` 详情页；D1 累计 10,932 / 自动化 9,761 / 真人 1,171（+1），近 24h 2 访客/2 会话/2 page_view/19 曝光/0 交互，漏斗 2→0→0→0。
- 复盘：`reports/review-2026-12-19-1206.md`（4 段齐全）。
- 改进项：**f 数据口径**——`tests/e2e.js` 7 个 context UA 追加 `playverse-e2e/1.0`；`scripts/traffic_report.py` `cf_selftest()` 分列 smoke/e2e，自测行与摘要新增 `selftest_e2e_48h`。未选 a–e：真人 2 访客 0 交互；TD-9 余 90 unknown 无批量；c 上轮已修且本轮无新缺陷；PWA 0 事件；无性能 RUM 样本。
- 验证：build 11,491 文件 `?v=cd5c000d` / 本地 E2E 114/114 / 部署 `3b43621f.playverse-9ta.pages.dev`（0 文件变更、Functions 重传）/ verify_live 76/76 / 线上 E2E 114/114；线上实测打标 UA 被 CF 归 `Unknown`，48h `cf_selftest` smoke 491 / e2e 4,079（含 3 次线上 E2E 调试）。
- 入库：主改动 commit `d9addaee`；随后 `6d04145c` 收记忆与既有 v1.8 方案文档；待推送。

### 给下次的提醒
- 12-19 有 12:02（旧口径）/12:06（最终）两条快照，环比取最后一条 `2026-12-19T04:06:01+00:00`。
- 打标后的线上 E2E 在 CF `userAgentBrowser` 为 `Unknown`（计入“未知 UA/协议”桶），用 `selftest_e2e_48h` 扣除；12-19 因调 UA 连跑 3 次线上 E2E，该值约 4k 偏高，下期单次部署后会回落并随 48h 窗口滚出。
- GPTBot 已 12h 未复现；继续看 `/` 占比随窗口滚出是否回落、AI Crawler 是否持续抓详情页。
- 真人样本仍 2 访客 / 2 会话 / 0 交互，继续不启动 a/d/e；TD-9 余 90 unknown host 待换网重探。
