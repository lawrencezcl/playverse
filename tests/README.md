# 测试与质量门禁

## E2E 门禁（41 条断言）

```bash
npm i playwright-core                    # 仅首次；复用系统 Chrome
python3 -m http.server 8765 &            # 仓库根目录起本地服务
node tests/e2e.js                        # 任一断言失败即 exit 1

# 对线上跑同一套断言（发布后回归）
E2E_BASE=https://threejsgame.com node tests/e2e.js
```

覆盖范围：

| 分组 | 断言 |
|---|---|
| 首屏预算 | 首屏请求不含 `games-extra.js`、传输 < 1MB、卡片正常渲染 |
| game_click 分母 | 打开详情只报 `game_detail_view`、快速双击仅 1 个 `game_click`、一次点击最多 1 个承接事件 |
| 站内试玩 | `play_start` 仅在 iframe load 后触发、sandbox 无 `allow-top-navigation`、`referrerpolicy=no-referrer` |
| 承接语义 | 进中转页报 `redirect_go`、点继续前往报 `external_jump` |
| 超时降级 | 8s 未加载 → 不报 `play_start`、报 `redirect_go`、记 `error=iframe_timeout`、且不报 `play_end` |
| 留存 | 收藏写入/刷新保留、最近游玩写入 |
| 深链与空态 | `?g=`、`?s=`、`?play=` 归一化、搜索空态文案 |
| 运营与变现 | 运营位渲染、广告位 fallback、标注「推广/广告」、`game_expose` 上报 |
| 安全与合规 | XSS payload 不执行、无注入 script 节点、隐私政策可打开、无「无广告」旧文案 |
| 埋点机制 | 队列阈值 flush 落地、公共属性 `uid/sid/ts` 齐全、字段名契约（无 `g/q/d/m` 旧名） |

## 体积门禁

```bash
gzip -9 -c data/games.js | wc -c    # 必须 ≤ 102400
```

## 静态部署配置校验

```bash
grep -c 301 _redirects              # C 档旧详情页 301 条数
grep -c "Content-Security-Policy" _headers
```
