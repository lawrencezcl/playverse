# PLAYVERSE — 免费开源 JS 小游戏聚合站

收录全网 **17,089 款**免费、开源、好玩的 JavaScript / HTML5 浏览器小游戏，按类型整理，即点即玩。

## 站点结构

```
freejs-games/
├── index.html              # 单页门户（Hero / 分类 / 热门榜 / 游戏库 / 关于）
├── assets/
│   ├── style.css           # 深色霓虹大屏风格样式
│   ├── app.js              # 筛选、搜索、排序、详情弹窗、随机玩法
│   └── covers/             # 真实游戏截图封面（自动挑选最精彩一帧，WebP/JPEG）
├── data/
│   ├── games.js            # 站点直接加载的数据（含 cover 字段，window.GAMES_DATA）
│   ├── games.json          # 结构化数据源（清洗后）
│   ├── games.full.json     # 采集原始全量备份
│   ├── covers.json         # 游戏ID -> 封面文件 映射
│   └── summary.json        # 统计摘要
└── scripts/
    ├── collect.py          # GitHub 开源游戏采集（需 gh 登录）
    ├── refine.py           # 过滤引擎/教程/工具，保留真游戏
    ├── screenshot_games.py # 无头浏览器批量截图 + 精彩帧挑选 + 裁切压缩
    ├── build.py            # 生成 games.js（内嵌封面映射）与统计
    └── deploy_cf.py        # Cloudflare Pages 部署（备用）
```

## 封面图机制

- **有在线地址的游戏**：用无头浏览器真实打开，模拟点击/按键进入游戏状态，连截多帧，
  以「色彩丰富度 + 非空白占比」自动打分挑出最精彩的一帧，裁成 16:9 并压缩成小图，
  存到 `assets/covers/{id}.jpg`，通过 `games.js` 里的 `cover` 字段引用。
- **无在线地址 / 截图失败的游戏**：用「分类主题色 + 大图标 + 名称缩写」生成的设计感封面兜底，
  不依赖任何外部图床。
- 重新截图：`python3 scripts/screenshot_games.py --limit 1200 --concurrency 8`（需 Python Playwright + Chrome），
  之后 `python3 scripts/build.py` 重新生成数据。
```

## 本地预览

```bash
cd freejs-games
python3 -m http.server 8899
# 浏览器打开 http://localhost:8899
```

## 数据字段（每款游戏）

`name` 名称 · `category` 分类 · `engine` 引擎 · `desc` 简介 · `owner` 作者 ·
`playUrl` 在线试玩地址 · `repoUrl` GitHub 源码 · `stars`/`forks` 热度 ·
`license` 开源许可 · `topics` 技术标签 · `updated` 更新时间

## 发布到 Cloudflare Pages（推荐）

站点是纯静态文件，无需构建步骤：

1. 把 `freejs-games` 整个目录推到你的 GitHub 仓库
2. 登录 Cloudflare → Workers & Pages → Create → Pages → Connect to Git
3. 选中该仓库，构建设置：
   - **Framework preset**: None
   - **Build command**: 留空
   - **Build output directory**: `/`（根目录，因为 index.html 在根）
4. 点击 Save and Deploy，几十秒后即可用 `xxx.pages.dev` 访问
5. 绑定自定义域名：项目 → Custom domains → 添加你的域名（需在域名商处把 NS 改到 Cloudflare 或加 CNAME）

> 提示：`data/games.js` 约 9.7MB，逐条懒加载渲染，属正常体量；如需更快首屏，可在 build.py 里拆分数据或启用 gzip（Cloudflare 默认开启）。

## 重新采集数据（可选）

```bash
gh auth login                # 需有 repo 权限的 GitHub 账号
python3 scripts/collect.py   # 重新从 GitHub 抓取
python3 scripts/refine.py    # 清洗
python3 scripts/build.py     # 重新生成 games.js
```

采集使用 GitHub Search API（认证后约 30 次/分钟），全量约需 15 分钟。
