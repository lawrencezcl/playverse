#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build Top 20 Tier A game pages, 8 PK compare pages, zh/index.html,
homepage showcase rails, inline SVG icon fixes, and high-priority sitemap entries."""
import html
import json
import os
import re
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://threejsgame.com"
TODAY = datetime.now().date().isoformat()

TOP20 = [
    {
        "slug": "saltline", "name": "Saltline", "author": "realcodebear",
        "playUrl": "https://realcodebear.github.io/saltline-fable-5.2/",
        "sourceUrl": "https://github.com/realcodebear/saltline-fable-5.2",
        "modelTag": "Claude Fable 5.2", "genre": ["First-person shooter", "Stealth", "Action"],
        "seoTitle": "Saltline — Free 3D Rainy Harbor FPS Built with AI",
        "keywords": "three.js fps game, ai browser fps, saltline game",
        "summary": "雨夜码头潜行 FPS，躲无人机和机械犬切中继站。",
        "summaryEn": "Free 3D rainy harbor stealth FPS built with Claude Fable 5.2. Evade patrol drones and cut relay stations directly in your browser.",
        "coverNote": "暗蓝雨夜码头 + 枪口/警戒红光第一人称实机图 (1200×675)",
        "c1": "#0b1930", "c2": "#103a5c", "accent": "#ff5b6e",
    },
    {
        "slug": "sublevel-07", "name": "SUBLEVEL 07", "author": "wquguru",
        "playUrl": "https://wquguru.github.io/fable52-fps-repro/",
        "sourceUrl": "https://github.com/wquguru/fable52-fps-repro",
        "modelTag": "Claude Fable 5.2", "genre": ["First-person shooter", "Sci-Fi", "Action"],
        "seoTitle": "SUBLEVEL 07 — Play Free Sci-Fi Arena FPS Online",
        "keywords": "browser fps three.js, sci-fi web shooter",
        "summary": "地下变电站拿卡宾枪干翻三波悬浮无人机。",
        "summaryEn": "Underground sci-fi substation arena FPS. Battle three waves of hovering drones with a carbine right in the browser.",
        "coverNote": "地下科幻走廊 + 悬浮无人机瞄准准星特写 (1200×675)",
        "c1": "#11162a", "c2": "#1e324a", "accent": "#00e0c6",
    },
    {
        "slug": "last-return", "name": "Last Return", "author": "StefanKnol",
        "playUrl": "https://last-return.sknol.com/",
        "sourceUrl": "https://github.com/StefanKnol/Last-Return",
        "modelTag": "Claude Fable 5.2", "genre": ["Horror", "Exploration", "WebGL"],
        "seoTitle": "Last Return — Dark Underground Horror Scanner Game",
        "keywords": "browser horror game, webgl indie horror",
        "summary": "漆黑地下泵房手持扫描仪找三卷测绘资料。",
        "summaryEn": "Atmospheric dark underground horror game. Use a handheld scanner to map flooded tunnels and recover three survey reels.",
        "coverNote": "黑暗隧道 + 手持扫描仪绿光/轮廓线对比图 (1200×675)",
        "c1": "#060e0b", "c2": "#0d291e", "accent": "#43f39d",
    },
    {
        "slug": "graveyard-shift", "name": "Graveyard Shift", "author": "ethanplusai",
        "playUrl": "https://zombies.ethanplus.ai",
        "sourceUrl": "https://github.com/ethanplusai/zombies",
        "modelTag": "Claude Fable 5.2", "genre": ["Zombie", "First-person shooter", "Survival"],
        "seoTitle": "Graveyard Shift — Free Browser Zombie Survival FPS",
        "keywords": "zombie browser game, free online zombie shooter",
        "summary": "路边餐馆与加油站搜刮，扛住一波波尸潮。",
        "summaryEn": "Nighttime diner and gas station zombie survival FPS. Scavenge gear and hold off relentless waves in your browser.",
        "coverNote": "霓虹加油站夜景 + 尸潮逼近第一人称图 (1200×675)",
        "c1": "#1a0e1f", "c2": "#38182e", "accent": "#ff7b54",
    },
    {
        "slug": "sf-bay-transit-builder", "name": "Boring Game", "author": "jakozaur",
        "playUrl": "https://jakozaur.github.io/sf_bay_area_transit_fable_5_2_game/",
        "sourceUrl": "https://github.com/jakozaur/sf_bay_area_transit_fable_5_2_game",
        "modelTag": "Claude Fable 5.2", "genre": ["Simulation", "Builder", "3D"],
        "seoTitle": "Boring Game — Build & Drive SF Bay Area Subway in 3D",
        "keywords": "subway builder web game, sf bay transit game",
        "summary": "方块版旧金山湾区铺地铁、挖隧道再亲自开列车。",
        "summaryEn": "Build and drive a voxel SF Bay Area subway network. Lay tracks, bore tunnels, and pilot trains across the bay.",
        "coverNote": "湾区桥海方块地形 + 地铁隧道与列车俯视全景 (1200×675)",
        "c1": "#0c2238", "c2": "#1c4a6b", "accent": "#ffd166",
    },
    {
        "slug": "shutterpine", "name": "SHUTTERPINE", "author": "DQuanBui",
        "playUrl": "https://dquanbui.github.io/shutterpine/",
        "sourceUrl": "https://github.com/DQuanBui/shutterpine",
        "modelTag": "Claude Fable 5.2", "genre": ["Horror", "Mystery", "3D"],
        "seoTitle": "SHUTTERPINE — Forest Photo-Horror Browser Game",
        "keywords": "camera horror web game, shutterpine game",
        "summary": "山林复拍失踪摄影师照片，用闪光灯挡追踪者。",
        "summaryEn": "Forest photo-horror mystery. Recreate a missing photographer's shots and use your camera flash to ward off the stalker.",
        "coverNote": "迷雾松林 + 相机取景框 UI 实机图 (1200×675)",
        "c1": "#0e1a18", "c2": "#1f3530", "accent": "#9be564",
    },
    {
        "slug": "soccer-3d", "name": "Soccer 3D", "author": "ShaunPrice",
        "playUrl": "https://shaunprice.github.io/soccer-3d/",
        "sourceUrl": "https://github.com/ShaunPrice/soccer-3d",
        "modelTag": "Claude Fable 5.2", "genre": ["Sports", "Football", "3D"],
        "seoTitle": "Soccer 3D — Free 7-a-Side Browser Football Game",
        "keywords": "3d soccer browser game, three.js football",
        "summary": "带越位和点球规则的 3D 七人制足球，可调战术。",
        "summaryEn": "Free 7-a-side 3D browser football game featuring offside rules, penalties, and adjustable team tactics.",
        "coverNote": "绿茵球场斜俯视 + 球员带球射门瞬间 (1200×675)",
        "c1": "#0a2a1a", "c2": "#155736", "accent": "#00e0c6",
    },
    {
        "slug": "maple-run", "name": "MAPLE RUN", "author": "nanha0130",
        "playUrl": "https://maple-run-fable.vercel.app",
        "sourceUrl": "https://github.com/nanha0130/maple-run-fable",
        "modelTag": "Claude Fable 5.2", "genre": ["Endless Runner", "Arcade", "3D"],
        "seoTitle": "MAPLE RUN — Autumn Railway Endless Runner in 3D",
        "keywords": "endless runner web game, autumn train runner",
        "summary": "红叶铁轨三线切换，躲火车收金叶，配色极讨喜。",
        "summaryEn": "Vibrant autumn railway endless runner in 3D. Switch lanes, dodge oncoming trains, and collect golden maple leaves.",
        "coverNote": "满屏枫红铁轨 + 迎面列车高速视角 (1200×675)",
        "c1": "#2e1112", "c2": "#6b261d", "accent": "#ffb347",
    },
    {
        "slug": "guangzhou-drift", "name": "广州漂移", "author": "zhgarylu",
        "playUrl": "https://zhgarylu.github.io/everyday-game/gz/",
        "sourceUrl": "https://github.com/zhgarylu/everyday-game",
        "modelTag": "回声游戏厅", "genre": ["Racing", "Arcade", "Comedy"],
        "seoTitle": "广州漂移 — 雨夜骑电驴送外卖漂移赚小费（免费在线玩）",
        "keywords": "广州漂移小游戏, 开源网页游戏, ai写的小游戏",
        "summary": "中文爆梗顶流：雨夜广州骑电瓶车漂移送外卖。",
        "summaryEn": "Drift an e-scooter through rainy neon Guangzhou streets delivering takeout for combo tips.",
        "coverNote": "雨夜霓虹骑电驴侧滑漂移 + 小费连击字样 (1200×675)",
        "c1": "#10132e", "c2": "#2b1647", "accent": "#ff4d94",
    },
    {
        "slug": "leather-jacket-chip-tycoon", "name": "皮衣老黄", "author": "zhgarylu",
        "playUrl": "https://zhgarylu.github.io/everyday-game/chip/",
        "sourceUrl": "https://github.com/zhgarylu/everyday-game",
        "modelTag": "回声游戏厅", "genre": ["Simulation", "Strategy", "Tycoon"],
        "seoTitle": "皮衣老黄 — 12 季度经营芯片公司冲市值第一（在线试玩）",
        "keywords": "皮衣老黄游戏, 芯片公司模拟网页游戏",
        "summary": "科技圈社媒天然转发梗：研发扩产拼市值第一。",
        "summaryEn": "12-quarter semiconductor tycoon simulator. Balance R&D, fab capacity, and AI hype to claim #1 market cap.",
        "coverNote": "游戏主界面 + 市值曲线/季报数值面板 (1200×675)",
        "c1": "#0a1f10", "c2": "#163d1e", "accent": "#76b900",
    },
    {
        "slug": "the-tallow-deep", "name": "The Tallow Deep", "author": "chojondocho",
        "playUrl": "https://chojondocho.github.io/single-html-game-bench/claudecode-opus-5-5-max.html",
        "sourceUrl": "https://github.com/chojondocho/single-html-game-bench/blob/main/claudecode-opus-5-5-max.html",
        "modelTag": "Claude Opus 5.5", "genre": ["Horror", "Dungeon Crawler", "WebGL"],
        "seoTitle": "The Tallow Deep — Single-HTML 10-Floor Horror Dungeon",
        "keywords": "single html horror game, opus 5.5 game",
        "summary": "提灯探十层地牢，单 HTML 文件做出的恐怖质感。",
        "summaryEn": "Explore a 10-floor lantern-lit horror dungeon built inside a single HTML file with Claude Opus 5.5.",
        "coverNote": "昏黄提灯微光 + 幽暗石墙走廊特写 (1200×675)",
        "c1": "#17110a", "c2": "#332214", "accent": "#f5b041",
    },
    {
        "slug": "kurogane-iii", "name": "Kurogane III", "author": "HaroonBadshahAI",
        "playUrl": "https://gemini-4-neon-3d-game-benchmark.vercel.app/",
        "sourceUrl": "https://github.com/HaroonBadshahAI/gemini-4-neon-3d-game-benchmark",
        "modelTag": "Gemini 4 Neon", "genre": ["Fighting", "Action", "3D"],
        "seoTitle": "Kurogane III — Free 3D Arena Fighting Game (Gemini 4 Neon)",
        "keywords": "3d fighting browser game, gemini 4 neon game",
        "summary": "3D 擂台格斗锦标赛，支持打电脑或同机双人。",
        "summaryEn": "3D arena fighting tournament built with Gemini 4 Neon. Play solo against AI or local 2-player versus.",
        "coverNote": "3D 擂台双人对峙 + 血条与招式特效 (1200×675)",
        "c1": "#1e0d16", "c2": "#40182b", "accent": "#ff4f6d",
    },
    {
        "slug": "chamonix-freeride", "name": "Chamonix Freeride", "author": "techkwon",
        "playUrl": "https://techkwon.github.io/neon-webgl-rematch/runs/ski/neon/",
        "sourceUrl": "https://github.com/techkwon/neon-webgl-rematch/blob/main/runs/ski/neon/index.html",
        "modelTag": "Gemini 4 Neon", "genre": ["Sports", "Skiing", "3D"],
        "seoTitle": "Chamonix Freeride — First-Person 3D Ski WebGL Game",
        "keywords": "3d ski browser game, webgl freeride ski",
        "summary": "第一人称勃朗峰速降滑雪，转弯腾空速度感拉满。",
        "summaryEn": "First-person 3D alpine freeride skiing in WebGL. Carve turns and launch jumps down Mont Blanc.",
        "coverNote": "晴空雪山坡道 + 第一人称雪板高速冲刺图 (1200×675)",
        "c1": "#0c2340", "c2": "#2c6496", "accent": "#8ee3ff",
    },
    {
        "slug": "neon-pinball", "name": "NEON PINBALL", "author": "iceplantengineering",
        "playUrl": "https://neon-pinball-263.netlify.app/",
        "sourceUrl": "https://github.com/iceplantengineering/neon-pinball",
        "modelTag": "GLM-5.4", "genre": ["Pinball", "Arcade", "WebGL"],
        "seoTitle": "NEON PINBALL // CYBER ARCADE — Free Browser Pinball",
        "keywords": "cyber pinball online, neon pinball webgl",
        "summary": "赛博霓虹弹珠台，低门槛老少通吃、一秒上手。",
        "summaryEn": "Cyberpunk neon pinball arcade built with GLM-5.4. Instant play, responsive flippers, and bright retro glow.",
        "coverNote": "高饱和紫青霓虹弹珠台俯视全图 (1200×675)",
        "c1": "#140b2e", "c2": "#2f1557", "accent": "#00f0ff",
    },
    {
        "slug": "pelican-bike-3d", "name": "Pelican on a Bicycle 3D", "author": "UNLINEARITY",
        "playUrl": "https://unlinearity.github.io/pelican-bike-3d/",
        "sourceUrl": "https://github.com/UNLINEARITY/pelican-bike-3d",
        "modelTag": "GLM-5.4", "genre": ["Casual", "Comedy", "3D"],
        "seoTitle": "Pelican on a Bicycle 3D — Viral AI Benchmark Game",
        "keywords": "pelican bike 3d, pelican riding bicycle ai",
        "summary": "AI 圈最出圈经典梗「鹈鹕骑单车」真 3D 可玩版！",
        "summaryEn": "The viral AI benchmark meme — a pelican riding a bicycle — turned into a fully playable 3D browser game.",
        "coverNote": "阳光乡间公路 + 3D 鹈鹕踩单车滑稽特写 (1200×675)",
        "c1": "#122b3a", "c2": "#2b6b7a", "accent": "#ffd166",
    },
    {
        "slug": "dead-summer", "name": "DEAD SUMMER", "author": "Tetriss22",
        "playUrl": "https://tetriss22.github.io/dead-summer/",
        "sourceUrl": "https://github.com/Tetriss22/dead-summer",
        "modelTag": "Claude Fable 5.2", "genre": ["Survival", "Open World", "Zombie"],
        "seoTitle": "DEAD SUMMER — Open-World Zombie Survival in Browser",
        "keywords": "open world zombie web game, dead summer game",
        "summary": "末日开放世界搜刮建筑与地铁，躲追来的丧尸。",
        "summaryEn": "Open-world post-apocalyptic zombie survival game in the browser. Loot buildings and subways while evading hordes.",
        "coverNote": "阳光废弃街区/地铁口 + 生存 HUD 实机图 (1200×675)",
        "c1": "#232016", "c2": "#4a3f26", "accent": "#f79d65",
    },
    {
        "slug": "star-cat-skatepark", "name": "Star-Cat Skatepark", "author": "fanhhh1103",
        "playUrl": "https://fanhhh1103.github.io/star-cat-skatepark/",
        "sourceUrl": "https://github.com/fanhhh1103/star-cat-skatepark",
        "modelTag": "Gemini 4 Neon", "genre": ["Sports", "Skateboarding", "3D"],
        "seoTitle": "Star-Cat Skatepark — 3D Rooftop Cat Skating Game",
        "keywords": "cat skateboard game, star cat skatepark",
        "summary": "滑板猫在屋顶公园空翻磨杆连招，截图极可爱。",
        "summaryEn": "Play as a skateboarding cat pulling flips and rail grinds across a sunset rooftop skatepark in 3D.",
        "coverNote": "夕阳屋顶滑板坡道 + 小猫凌空翻转瞬间 (1200×675)",
        "c1": "#26133a", "c2": "#5e2c52", "accent": "#ff9e7d",
    },
    {
        "slug": "wanxiang-tianshu", "name": "万象天枢 · 天枢坠尘", "author": "Nurburgring-Zhang",
        "playUrl": "https://nurburgring-zhang.github.io/an-infinite-world-exploration-and-fighting-game-glm-5.4/",
        "sourceUrl": "https://github.com/Nurburgring-Zhang/an-infinite-world-exploration-and-fighting-game-glm-5.4",
        "modelTag": "GLM-5.4", "genre": ["Action", "RPG", "Open World"],
        "seoTitle": "万象天枢 · 天枢坠尘 — 12 城邦 36 关国产大模型 3D 动作游戏",
        "keywords": "万象天枢游戏, glm 5.4 游戏, 国产ai 3d游戏",
        "summary": "十二城邦 36 关大世界探索 + Boss 战，国产模型代表作。",
        "summaryEn": "3D open-world action RPG spanning 12 citadels and 36 stages with boss battles, built with GLM-5.4.",
        "coverNote": "古风/奇幻城邦远景 + 战斗界面实机图 (1200×675)",
        "c1": "#151a2e", "c2": "#2c3459", "accent": "#f4c95d",
    },
    {
        "slug": "pelican-fm", "name": "Last Call on Pelican FM", "author": "zephyer-zhang",
        "playUrl": "https://zephyer-zhang.github.io/pelican-fm/",
        "sourceUrl": "https://github.com/zephyer-zhang/pelican-fm#how-it-was-made",
        "modelTag": "GPT-6.2 Sol/Astra", "genre": ["Driving", "Chase", "Arcade"],
        "seoTitle": "Last Call on Pelican FM — Drive & Rewind Chase Game",
        "keywords": "pelican fm game, gpt 6.2 browser game",
        "summary": "驾车送磁带 + 6 秒轨迹回放甩开警察。",
        "summaryEn": "Deliver tapes on a late-night highway chase with a 6-second trajectory rewind mechanic to outsmart police.",
        "coverNote": "夜景电台公路追逐 + 回放残影特效 (1200×675)",
        "c1": "#0f1526", "c2": "#2b2147", "accent": "#66e3ff",
    },
    {
        "slug": "tiny-glade-ai", "name": "Tiny Glade (AI Build)", "author": "FireTable",
        "playUrl": "https://cdn.firetable.tech/file/tiny-glade-aaa.html",
        "sourceUrl": "https://github.com/FireTable/tiny-glade#readme",
        "modelTag": "Gemini 4 Carbon", "genre": ["Builder", "Cozy", "3D"],
        "seoTitle": "Tiny Glade (AI WebGL Build) — Cozy Medieval Diorama",
        "keywords": "tiny glade browser, cozy castle builder web",
        "summary": "在浏览器搭中世纪石墙小镇并自由漫步，治愈感极强。",
        "summaryEn": "Cozy medieval diorama builder in WebGL. Raise stone walls, cottages, and towers then roam your village freely.",
        "coverNote": "暖光中世纪石墙小路 + 城堡塔楼全景 (1200×675)",
        "c1": "#1a2417", "c2": "#3b4d2b", "accent": "#f6c978",
    },
]

COMPARES = [
    {
        "slug": "kart-racer-1m-10m-1h",
        "title": "Kart Racer: 1m vs 10m vs 1h (Play Side-by-Side)",
        "h1": "1 Minute vs 10 Minutes vs 1 Hour: AI Kart Racer Showdown",
        "desc": "Compare the exact same kart racing game built by Claude under 1-minute, 10-minute, and 1-hour budgets. Switch tabs or play split-screen in your browser.",
        "badge": "3/3 Embeddable · Tab & Split",
        "quote": "「给同一个 AI 1 分钟、10 分钟、1 小时做卡丁车，差距到底有多大？」",
        "embeddable": True,
        "items": [
            {"label": "1 min · Turbo Critters", "model": "Claude (1m)", "author": "ModelBehaviorYT", "url": "https://modelbehavioryt.github.io/claude-ai-kart-racer/1-minute/", "source": "https://github.com/ModelBehaviorYT/claude-ai-kart-racer", "slug": "kart-1m"},
            {"label": "10 min · Zoomie Dash", "model": "Claude (10m)", "author": "ModelBehaviorYT", "url": "https://modelbehavioryt.github.io/claude-ai-kart-racer/10-minutes/", "source": "https://github.com/ModelBehaviorYT/claude-ai-kart-racer", "slug": "kart-10m"},
            {"label": "1 hour · Turbo Pals", "model": "Claude (1h)", "author": "ModelBehaviorYT", "url": "https://modelbehavioryt.github.io/claude-ai-kart-racer/1-hour/", "source": "https://github.com/ModelBehaviorYT/claude-ai-kart-racer", "slug": "kart-1h"},
        ],
    },
    {
        "slug": "mall-action",
        "title": "Mall Action: Fable vs Opus vs Sonnet (Play Side-by-Side)",
        "h1": "Same Prompt, 3 AI Models: Mall Action Showdown",
        "desc": "Play all 3 AI-generated versions of Mall Action built from the same prompt. Compare load speed, visuals, controls, and open-source code directly in your browser.",
        "badge": "3/3 Embeddable · Tab & Split",
        "quote": "「同一句商场潜入提示词：Fable 5.2 vs Opus 5.5 vs Sonnet」",
        "embeddable": True,
        "items": [
            {"label": "Mall Action (Base)", "model": "Claude Fable 5.2", "author": "rlorca", "url": "https://rlorca.github.io/mall-action/", "source": "https://github.com/rlorca/mall-action", "slug": "mall-action-fable"},
            {"label": "Mall Action (Opus)", "model": "Claude Opus 5.5", "author": "rlorca", "url": "https://rlorca.github.io/mall-action-opus/", "source": "https://github.com/rlorca/mall-action-opus", "slug": "mall-action-opus"},
            {"label": "Mall Action (Sonnet)", "model": "Claude Sonnet", "author": "rlorca", "url": "https://rlorca.github.io/mall-action-sonnet/", "source": "https://github.com/rlorca/mall-action-sonnet", "slug": "mall-action-sonnet"},
        ],
    },
    {
        "slug": "apex-lap",
        "title": "Apex Lap: 4 AI Versions Compared (Play Side-by-Side)",
        "h1": "Same Track, 4 AI Builds: Apex Lap 3D Racing Showdown",
        "desc": "Play 4 versions of Apex Lap built by Claude Fable 5.2, Fable 5.2 + Blender, Gemini 4 Carbon, and Gemini 4 Neon directly in your browser.",
        "badge": "4/4 Embeddable · Tab & Split",
        "quote": "「赛车手视角验模型：4 版 Apex Lap 谁最像真 3A 赛道？」",
        "embeddable": True,
        "items": [
            {"label": "Fable 5.2", "model": "Claude Fable 5.2", "author": "ololo-dev", "url": "https://ololo-dev.github.io/apex-lap-fable-5-2/", "source": "https://github.com/ololo-dev/apex-lap-fable-5-2", "slug": "apex-fable"},
            {"label": "Fable 5.2 + Blender", "model": "Fable 5.2 Blender", "author": "ololo-dev", "url": "https://ololo-dev.github.io/apex-lap-fable-5-2-blender/", "source": "https://github.com/ololo-dev/apex-lap-fable-5-2-blender", "slug": "apex-fable-blender"},
            {"label": "Gemini 4 Carbon", "model": "Gemini 4 Carbon", "author": "ololo-dev", "url": "https://ololo-dev.github.io/apex-lap-gemini-4-carbon-blender/", "source": "https://github.com/ololo-dev/apex-lap-gemini-4-carbon-blender", "slug": "apex-carbon"},
            {"label": "Gemini 4 Neon", "model": "Gemini 4 Neon", "author": "ololo-dev", "url": "https://ololo-dev.github.io/apex-lap-gemini-4-neon-blender/", "source": "https://github.com/ololo-dev/apex-lap-gemini-4-neon-blender", "slug": "apex-neon"},
        ],
    },
    {
        "slug": "nightshift",
        "title": "NIGHTSHIFT: Claude Fable 5.2 vs Gemini 4 Carbon",
        "h1": "NIGHTSHIFT Rainy Highway Racer: Fable 5.2 vs Gemini 4 Carbon",
        "desc": "Play both rainy night highway racers built from one prompt by Claude Fable 5.2 and Gemini 4 Carbon side by side.",
        "badge": "2/2 Embeddable · Tab & Split",
        "quote": "「雨夜飙车氮气漂移：Gemini 4 Carbon 正面硬刚 Claude Fable 5.2」",
        "embeddable": True,
        "items": [
            {"label": "NIGHTSHIFT (Fable 5.2)", "model": "Claude Fable 5.2", "author": "EddizEge", "url": "https://eddizege.github.io/nightshift-fable/", "source": "https://github.com/EddizEge/nightshift-fable", "slug": "nightshift-fable"},
            {"label": "NIGHTSHIFT (Carbon)", "model": "Gemini 4 Carbon", "author": "EddizEge", "url": "https://eddizege.github.io/nightshift/", "source": "https://github.com/EddizEge/nightshift", "slug": "nightshift-carbon"},
        ],
    },
    {
        "slug": "rooftop-run",
        "title": "Rooftop Games: 3 AI Browser Builds Side-by-Side",
        "h1": "Rooftop Action Showdown: 3 Playable AI Browser Builds",
        "desc": "Compare three playable rooftop browser games built with frontier AI models: Rooftop Rush, Claude Opus 5.5 Rooftop Sniper, and Rapier Rooftop Golf.",
        "badge": "3/3 Embeddable · Tab & Split",
        "quote": "「高楼屋顶跑酷/竞技谁更丝滑？三款可玩版本同屏实测」",
        "embeddable": True,
        "items": [
            {"label": "Rooftop Rush", "model": "Alpha Build", "author": "foxnet2000", "url": "https://rooftop-rush-alpha.vercel.app/", "source": "https://rooftop-rush-alpha.vercel.app/", "slug": "rooftop-rush"},
            {"label": "Rooftop Sniper Pack", "model": "Claude Opus 5.5", "author": "PromptEngineer48", "url": "https://promptengineer48.github.io/claude-opus-5.5-games/", "source": "https://github.com/PromptEngineer48/claude-opus-5.5-games", "slug": "rooftop-opus"},
            {"label": "Rapier Rooftop Golf", "model": "Claude Opus 5.6", "author": "emilyduet", "url": "https://emilyduet.github.io/rapier-rooftop-golf/", "source": "https://github.com/emilyduet/rapier-rooftop-golf", "slug": "rooftop-golf"},
        ],
    },
    {
        "slug": "lantern-drift-and-airmail",
        "title": "Lantern Drift & Airmail: Fable 5.2 vs GPT-6.2 Astra",
        "h1": "Lantern Drift & Sunset Airmail: Fable 5.2 vs GPT-6.2 Astra",
        "desc": "Two rounds of cozy same-asset AI game duels between Claude Fable 5.2 and GPT-6.2 Astra. Compare visuals, atmosphere, and controls directly in your browser.",
        "badge": "4/4 Embeddable · Tab & Split",
        "quote": "「同一句中文意境提示词，Fable 5.2 和 GPT-6.2 Astra 谁审美更高级？」",
        "embeddable": True,
        "items": [
            {"label": "Airmail (Fable 5.2)", "model": "Claude Fable 5.2", "author": "jambocoder159", "url": "https://jambocoder159.github.io/ai-game-duel/versions/fable/", "source": "https://github.com/jambocoder159/ai-game-duel", "slug": "airmail-fable"},
            {"label": "Airmail (GPT-6.2 Astra)", "model": "GPT-6.2 Astra", "author": "jambocoder159", "url": "https://jambocoder159.github.io/ai-game-duel/versions/astra/", "source": "https://github.com/jambocoder159/ai-game-duel", "slug": "airmail-astra"},
            {"label": "Lantern Drift (Fable 5.2)", "model": "Claude Fable 5.2", "author": "jambocoder159", "url": "https://jambocoder159.github.io/ai-game-duel/versions/r2-fable/", "source": "https://github.com/jambocoder159/ai-game-duel", "slug": "lantern-fable"},
            {"label": "Lantern Drift (GPT-6.2 Astra)", "model": "GPT-6.2 Astra", "author": "jambocoder159", "url": "https://jambocoder159.github.io/ai-game-duel/versions/r2-astra/", "source": "https://github.com/jambocoder159/ai-game-duel", "slug": "lantern-astra"},
        ],
    },
    {
        "slug": "block-survival-and-gta",
        "title": "Open-World GTA & Block Survival: Multi-Model Showdown",
        "h1": "Open-World GTA & Block Survival: Neon vs Opus vs Fable",
        "desc": "Play Solmara (Gemini 4 Neon), Last Light (Claude Opus), and block-building survival games by Fable 5.2 and Opus 5.5 side by side.",
        "badge": "4/4 Embeddable · Tab & Split",
        "quote": "「让大模型各自做开放世界 GTA 和方块生存，谁的世界最能玩？」",
        "embeddable": True,
        "items": [
            {"label": "GTA · Solmara (Neon)", "model": "Gemini 4 Neon", "author": "kostikoneuro", "url": "https://kostikoneuro.github.io/neon-vs-opus-gta/06-trailer/neon/", "source": "https://github.com/kostikoneuro/neon-vs-opus-gta", "slug": "solmara-neon"},
            {"label": "GTA · Last Light (Opus)", "model": "Claude Opus", "author": "kostikoneuro", "url": "https://kostikoneuro.github.io/neon-vs-opus-gta/06-trailer/opus/", "source": "https://github.com/kostikoneuro/neon-vs-opus-gta", "slug": "last-light-opus"},
            {"label": "Block · Loamlands (Fable)", "model": "Claude Fable 5.2", "author": "ModelBehaviorYT", "url": "https://modelbehavioryt.github.io/fable-vs-opus-block-game/fable/", "source": "https://github.com/ModelBehaviorYT/fable-vs-opus-block-game", "slug": "loamlands-fable"},
            {"label": "Block · Blockhaven (Opus)", "model": "Claude Opus 5.5", "author": "ModelBehaviorYT", "url": "https://modelbehavioryt.github.io/fable-vs-opus-block-game/opus/", "source": "https://github.com/ModelBehaviorYT/fable-vs-opus-block-game", "slug": "blockhaven-opus"},
        ],
    },
    {
        "slug": "uno-com-escada",
        "title": "Uno com Escada: Fable 5.2 vs GPT-6.2 Astra (Official Direct Links)",
        "h1": "Uno com Escada: Fable 5.2 vs GPT-6.2 Astra",
        "desc": "Compare ViktorKav's viral 1996 Fiat Uno with a ladder on the roof built with Claude Fable 5.2 and GPT-6.2 Astra. Opens directly on the author's official site.",
        "badge": "External Only (CSP Blocked)",
        "quote": "「车顶绑梯子的神车竞速：Fable 5.2 vs GPT-6.2 Astra（官方直链对照）」",
        "embeddable": False,
        "items": [
            {"label": "Uno com Escada — Fable 5.2", "model": "Claude Fable 5.2", "author": "ViktorKav", "url": "https://viktorkav.com.br/apoio/uno-com-escada/fable/", "source": "https://github.com/viktorkav/uno-com-escada", "slug": "uno-fable", "note": "603 KB single HTML · WebGPU · procedural car, track, forest & audio"},
            {"label": "Uno com Escada — GPT-6.2 Astra", "model": "GPT-6.2 Astra", "author": "ViktorKav", "url": "https://viktorkav.com.br/apoio/uno-com-escada/astra-6-3/", "source": "https://github.com/viktorkav/uno-com-escada", "slug": "uno-astra", "note": "467 KB single HTML · WebGPU · side-by-side comparison build"},
        ],
    },
]


def esc(s):
    return html.escape(str(s or ""), quote=True)


def write_cover_svg(g):
    out_dir = os.path.join(ROOT, "assets", "ai-covers")
    os.makedirs(out_dir, exist_ok=True)
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="{esc(g['name'])}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="{g['c1']}"/>
      <stop offset="100%" stop-color="{g['c2']}"/>
    </linearGradient>
    <radialGradient id="glow" cx="78%" cy="24%" r="52%">
      <stop offset="0%" stop-color="{g['accent']}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="{g['accent']}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)"/>
  <rect width="1200" height="675" fill="url(#glow)"/>
  <g opacity="0.14" stroke="#ffffff" stroke-width="1">
    <path d="M0 168H1200M0 336H1200M0 504H1200"/>
    <path d="M240 0V675M480 0V675M720 0V675M960 0V675"/>
  </g>
  <rect x="72" y="72" width="260" height="44" rx="22" fill="rgba(0,0,0,0.42)" stroke="{g['accent']}" stroke-width="2"/>
  <text x="202" y="100" text-anchor="middle" fill="{g['accent']}" font-family="Inter,system-ui,sans-serif" font-size="18" font-weight="700">{esc(g['modelTag'])}</text>
  <text x="72" y="340" fill="#ffffff" font-family="Inter,system-ui,'PingFang SC',sans-serif" font-size="68" font-weight="800">{esc(g['name'])}</text>
  <text x="72" y="405" fill="#d8ddf0" font-family="Inter,system-ui,'PingFang SC',sans-serif" font-size="28">{esc(g['summary'][:34])}</text>
  <g transform="translate(72,480)">
    <rect width="230" height="58" rx="14" fill="{g['accent']}"/>
    <polygon points="34,18 54,29 34,40" fill="#0b0d16"/>
    <text x="72" y="36" fill="#0b0d16" font-family="Inter,system-ui,sans-serif" font-size="22" font-weight="800">PLAY NOW</text>
  </g>
  <text x="1128" y="620" text-anchor="end" fill="rgba(255,255,255,0.58)" font-family="Inter,system-ui,sans-serif" font-size="20">threejsgame.com · {esc(g['author'])}</text>
</svg>
"""
    with open(os.path.join(out_dir, f"{g['slug']}.svg"), "w", encoding="utf-8") as f:
        f.write(svg)


def write_top20_page(g):
    out_dir = os.path.join(ROOT, "games")
    os.makedirs(out_dir, exist_ok=True)
    self_url = f"{SITE}/games/{g['slug']}"
    cover_abs = f"{SITE}/assets/ai-covers/{g['slug']}.svg"
    cover_rel = f"/assets/ai-covers/{g['slug']}.svg"
    ld = {
        "@context": "https://schema.org",
        "@type": "VideoGame",
        "name": g["name"],
        "url": self_url,
        "description": g["summaryEn"],
        "image": cover_abs,
        "genre": g["genre"],
        "gamePlatform": ["Web Browser", "PC"],
        "applicationCategory": "Game",
        "operatingSystem": "Any (WebGL)",
        "isAccessibleForFree": True,
        "author": {"@type": "Person", "name": g["author"]},
        "codeRepository": g["sourceUrl"],
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
    }
    bc = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Top 20 AI Games", "item": SITE + "/#top20"},
            {"@type": "ListItem", "position": 3, "name": g["name"], "item": self_url},
        ],
    }
    related = [x for x in TOP20 if x["slug"] != g["slug"]][:6]
    rel_html = "".join(
        f'<a class="mini-card" href="/games/{x["slug"]}">'
        f'<img src="/assets/ai-covers/{x["slug"]}.svg" alt="{esc(x["name"])}" loading="lazy" width="1200" height="675"/>'
        f'<div class="mini-card-body"><span class="mini-card-tag">{esc(x["modelTag"])}</span>'
        f'<span class="mini-card-title">{esc(x["name"])}</span>'
        f'<span class="mini-card-sub">{esc(x["summary"])}</span></div></a>'
        for x in related
    )
    pk_links = "".join(
        f'<li><a href="/compare/{c["slug"]}">{esc(c["h1"])}</a></li>'
        for c in COMPARES[:4]
    )
    genre_pills = "".join(f'<span class="pill">{esc(x)}</span>' for x in g["genre"])
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>{esc(g['seoTitle'])} | PLAYVERSE</title>
<meta name="description" content="{esc(g['summaryEn'])}"/>
<meta name="keywords" content="{esc(g['keywords'])}"/>
<meta name="robots" content="index,follow,max-image-preview:large"/>
<link rel="canonical" href="{self_url}"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="{esc(g['seoTitle'])}"/>
<meta property="og:description" content="{esc(g['summaryEn'])}"/>
<meta property="og:image" content="{cover_abs}"/>
<meta property="og:url" content="{self_url}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="{esc(g['seoTitle'])}"/>
<meta name="twitter:image" content="{cover_abs}"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<link rel="stylesheet" href="/assets/sprint.css?v=20261224"/>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(bc, ensure_ascii=False)}</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-BW79VEHFB8"></script>
<script src="/ga.js" defer></script>
<script src="/assets/img-fallback.js" defer></script>
<script src="/assets/top20-page.js" defer></script>
</head>
<body>
<header class="pv-header"><div class="wrap pv-header-inner">
  <a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a>
  <nav class="pv-nav"><a href="/">Home</a><a href="/#pkArena">PK Arena</a><a href="/#top20">Top 20</a><a href="/zh">中文</a></nav>
</div></header>
<main class="wrap-narrow">
  <div class="crumb"><a href="/">Home</a> / <a href="/#top20">Top 20 Tier A</a> / {esc(g['name'])}</div>
  <div class="hero-box">
    <span class="kicker teal">Tier A · Verified Embeddable · 1200×675 Cover Spec</span>
    <h1 class="page-h1">{esc(g['seoTitle'])}</h1>
    <p class="lead">{esc(g['summary'])} — {esc(g['summaryEn'])}</p>
    <div class="meta-row">
      <span class="pill model">{esc(g['modelTag'])}</span>
      <span class="pill">Author: {esc(g['author'])}</span>
      {genre_pills}
    </div>
  </div>
  <div class="player-shell">
    <div class="player-bar">
      <span><strong>{esc(g['name'])}</strong> · Playable right in browser</span>
      <a class="btn btn-ghost" href="{esc(g['playUrl'])}" target="_blank" rel="noopener noreferrer" data-outbound-slug="{g['slug']}">Open fullscreen ↗</a>
    </div>
    <div class="player-frame-wrap" id="inlinePlayerWrap" data-slug="{g['slug']}" data-model="{esc(g['modelTag'])}" data-src="{esc(g['playUrl'])}">
      <img class="player-poster" src="{cover_rel}" alt="{esc(g['name'])} cover" width="1200" height="675"/>
      <div class="player-overlay" id="playerOverlay">
        <button type="button" class="btn btn-play" id="startInlineGame">Play {esc(g['name'])} Now</button>
      </div>
    </div>
  </div>
  <div class="actions">
    <a class="btn btn-code" href="{esc(g['sourceUrl'])}" target="_blank" rel="noopener noreferrer">View GitHub Source</a>
    <a class="btn btn-ghost" href="{esc(g['playUrl'])}" target="_blank" rel="noopener noreferrer" data-outbound-slug="{g['slug']}">Play on Author Site ↗</a>
    <a class="btn btn-ghost" href="/#pkArena">Compare AI Models →</a>
  </div>
  <section class="panel">
    <h2>About &amp; Attribution</h2>
    <p>Original author: <strong>{esc(g['author'])}</strong> · Model: <strong>{esc(g['modelTag'])}</strong> · Source: <a href="{esc(g['sourceUrl'])}" target="_blank" rel="noopener noreferrer">{esc(g['sourceUrl'])}</a></p>
    <p>Cover spec: <code>1200×675</code> (16:9) — {esc(g['coverNote'])}. All game rights belong to the original creator.</p>
  </section>
  <section class="panel">
    <h2>More Same-Prompt AI Showdowns</h2>
    <ul>{pk_links}</ul>
  </section>
  <section>
    <h2>More Tier A Instant-Play Picks</h2>
    <div class="card-grid">{rel_html}</div>
  </section>
</main>
<footer class="footer"><div class="wrap">© threejsgame.com · <a href="/">PLAYVERSE</a> · Open-source browser game directory · DMCA via <a href="https://github.com/lawrencezcl/playverse/issues" target="_blank" rel="noopener noreferrer">GitHub Issues</a></div></footer>
</body>
</html>
"""
    with open(os.path.join(out_dir, f"{g['slug']}.html"), "w", encoding="utf-8") as f:
        f.write(doc)


def write_compare_page(c):
    out_dir = os.path.join(ROOT, "compare")
    os.makedirs(out_dir, exist_ok=True)
    self_url = f"{SITE}/compare/{c['slug']}"
    bc = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Model PK", "item": SITE + "/#pkArena"},
            {"@type": "ListItem", "position": 3, "name": c["h1"], "item": self_url},
        ],
    }
    if c["embeddable"]:
        tabs_html = "".join(
            f'<button type="button" class="tab-btn{" active" if i == 0 else ""}" data-index="{i}" data-model="{esc(it["model"])}">{esc(it["label"])}</button>'
            for i, it in enumerate(c["items"])
        )
        panes_html = "".join(
            f'<div class="compare-pane{" is-hidden" if i > 0 else ""}" data-slug="{esc(it["slug"])}" data-model="{esc(it["model"])}">'
            f'<div class="pane-head"><strong>{esc(it["label"])} ({esc(it["model"])})</strong>'
            f'<a href="{esc(it["url"])}" target="_blank" rel="noopener noreferrer" data-outbound-slug="{esc(it["slug"])}">Open ↗</a></div>'
            f'<iframe class="pane-frame" data-src="{esc(it["url"])}" title="{esc(it["label"])}" '
            f'sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms" referrerpolicy="no-referrer" '
            f'allow="fullscreen; autoplay; gamepad"></iframe></div>'
            for i, it in enumerate(c["items"])
        )
        arena_html = f"""<div class="player-shell">
  <div class="player-bar">
    <div class="tab-bar">{tabs_html}</div>
    <button type="button" class="split-toggle" id="splitToggle">Split Screen</button>
  </div>
  <div class="compare-grid" id="compareGrid" data-compare-group="{c['slug']}">{panes_html}</div>
</div>"""
    else:
        cards_html = "".join(
            f'<div class="ext-card">'
            f'<span class="kicker warn">{esc(it["model"])} · External Official Build</span>'
            f'<h3>{esc(it["label"])}</h3>'
            f'<p>{esc(it.get("note", "Official author-hosted interactive build."))}</p>'
            f'<div class="actions">'
            f'<a class="btn btn-play" href="{esc(it["url"])}" target="_blank" rel="noopener noreferrer" data-outbound-slug="{esc(it["slug"])}">Open in New Tab ↗</a>'
            f'<a class="btn btn-ghost" href="{esc(it["source"])}" target="_blank" rel="noopener noreferrer">GitHub Source</a>'
            f'</div></div>'
            for it in c["items"]
        )
        arena_html = (
            '<div class="ext-notice">Notice: The author site sets <code>CSP frame-ancestors \'self\'</code> and <code>X-Frame-Options: SAMEORIGIN</code>, '
            'so no broken/blank iframe is rendered here. Launch each official build side by side in new tabs.</div>'
            f'<div class="ext-grid">{cards_html}</div>'
        )

    th_cols = "".join(f'<th>{esc(it["model"])}</th>' for it in c["items"])
    def row(label, criteria, val):
        return f'<tr><td><strong>{label}</strong></td><td>{criteria}</td>' + "".join(f'<td>{val}</td>' for _ in c["items"]) + '</tr>'
    rubric_rows = "".join([
        row("First-frame load", "Seconds until playable scene appears", "Test live"),
        row("Visual craft", "Lighting, materials & framing (1–5)", "1–5"),
        row("Controls & feel", "Responsiveness, collision & camera (1–5)", "1–5"),
        row("Completeness", "Clear goal, retry loop & audio (1–5)", "1–5"),
        row("Visible bugs", "Clipping / freezes in 3 min playtest", "Count"),
    ])
    src_html = "".join(
        f'<li><strong>{esc(it["label"])}</strong> ({esc(it["model"])}) by {esc(it["author"])} — '
        f'<a href="{esc(it["source"])}" target="_blank" rel="noopener noreferrer">{esc(it["source"])}</a> · '
        f'<a href="{esc(it["url"])}" target="_blank" rel="noopener noreferrer" data-outbound-slug="{esc(it["slug"])}">Play direct ↗</a></li>'
        for it in c["items"]
    )
    other_pk = "".join(
        f'<a class="pk-card" href="/compare/{o["slug"]}">'
        f'<span class="pk-badge{" ext" if not o["embeddable"] else ""}">{esc(o["badge"])}</span>'
        f'<h3>{esc(o["h1"])}</h3><p>{esc(o["quote"])}</p></a>'
        for o in COMPARES if o["slug"] != c["slug"]
    )
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>{esc(c['title'])} | PLAYVERSE</title>
<meta name="description" content="{esc(c['desc'])}"/>
<meta name="robots" content="index,follow,max-image-preview:large"/>
<link rel="canonical" href="{self_url}"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="{esc(c['title'])}"/>
<meta property="og:description" content="{esc(c['desc'])}"/>
<meta property="og:image" content="{SITE}/assets/og-cover.png"/>
<meta property="og:url" content="{self_url}"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<link rel="stylesheet" href="/assets/sprint.css?v=20261224"/>
<script type="application/ld+json">{json.dumps(bc, ensure_ascii=False)}</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-BW79VEHFB8"></script>
<script src="/ga.js" defer></script>
<script src="/assets/compare.js" defer></script>
</head>
<body>
<header class="pv-header"><div class="wrap pv-header-inner">
  <a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a>
  <nav class="pv-nav"><a href="/">Home</a><a href="/#pkArena">PK Arena</a><a href="/#top20">Top 20</a><a href="/zh">中文</a></nav>
</div></header>
<main class="wrap">
  <div class="crumb"><a href="/">Home</a> / <a href="/#pkArena">AI Model PK</a> / {esc(c['slug'])}</div>
  <div class="hero-box">
    <span class="kicker{" warn" if not c["embeddable"] else ""}">{esc(c['badge'])}</span>
    <h1 class="page-h1">{esc(c['h1'])}</h1>
    <p class="lead">{esc(c['desc'])}</p>
    <p class="pill">{esc(c['quote'])}</p>
  </div>
  {arena_html}
  <section class="rubric-wrap">
    <h2>Comparison Rubric</h2>
    <table class="rubric">
      <thead><tr><th>Dimension</th><th>Criteria</th>{th_cols}</tr></thead>
      <tbody>{rubric_rows}</tbody>
    </table>
  </section>
  <section class="panel">
    <h2>Source Code &amp; Author Credits</h2>
    <ul>{src_html}</ul>
    <div class="share-bar">
      <span>Like this showdown? Share this page URL with friends.</span>
      <button type="button" class="btn btn-ghost" id="copyCompareLink">Copy compare link</button>
    </div>
  </section>
  <section>
    <h2>More Same-Prompt AI Showdowns</h2>
    <div class="card-grid">{other_pk}</div>
  </section>
</main>
<footer class="footer"><div class="wrap">© threejsgame.com · <a href="/">PLAYVERSE</a> · Open-source browser game directory · DMCA via <a href="https://github.com/lawrencezcl/playverse/issues" target="_blank" rel="noopener noreferrer">GitHub Issues</a></div></footer>
</body>
</html>
"""
    with open(os.path.join(out_dir, f"{c['slug']}.html"), "w", encoding="utf-8") as f:
        f.write(doc)


def write_zh_index():
    os.makedirs(os.path.join(ROOT, "zh"), exist_ok=True)
    pk_html = "".join(
        f'<a class="pk-card" href="/compare/{c["slug"]}">'
        f'<span class="pk-badge{" ext" if not c["embeddable"] else ""}">{esc(c["badge"])}</span>'
        f'<h3>{esc(c["h1"])}</h3><p>{esc(c["quote"])}</p></a>'
        for c in COMPARES
    )
    top_html = "".join(
        f'<a class="mini-card" href="/games/{g["slug"]}">'
        f'<img src="/assets/ai-covers/{g["slug"]}.svg" alt="{esc(g["name"])}" loading="lazy" width="1200" height="675"/>'
        f'<div class="mini-card-body"><span class="mini-card-tag">{esc(g["modelTag"])}</span>'
        f'<span class="mini-card-title">{esc(g["name"])}</span>'
        f'<span class="mini-card-sub">{esc(g["summary"])}</span></div></a>'
        for g in TOP20
    )
    cats = [
        ("action", "动作冒险"), ("puzzle", "解谜益智"), ("strategy", "策略战棋"), ("rpg", "角色扮演"),
        ("shooter", "射击"), ("racing", "竞速体育"), ("casual", "休闲街机"), ("simulation", "模拟经营"),
        ("3d", "3D 游戏"), ("multiplayer", "多人在线"), ("education", "儿童教育"), ("others", "其他"),
    ]
    cat_html = "".join(f'<a class="pill" href="/zh/category/{slug}">{name}</a>' for slug, name in cats)
    doc = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>PLAYVERSE 中文站 — 开源 Three.js / AI 网页游戏即点即玩</title>
<meta name="description" content="精选 8 组同提示词多模型 AI 游戏 PK 专题与 Top 20 免下载秒玩 3D 网页游戏，保留原作者署名与 GitHub 源码。"/>
<meta name="robots" content="index,follow,max-image-preview:large"/>
<link rel="canonical" href="{SITE}/zh"/>
<link rel="alternate" hreflang="en" href="{SITE}/"/>
<link rel="alternate" hreflang="zh-CN" href="{SITE}/zh"/>
<link rel="alternate" hreflang="x-default" href="{SITE}/"/>
<meta property="og:type" content="website"/>
<meta property="og:locale" content="zh_CN"/>
<meta property="og:title" content="PLAYVERSE 中文站 — 开源 Three.js / AI 网页游戏"/>
<meta property="og:image" content="{SITE}/assets/og-cover-zh.png"/>
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"/>
<link rel="stylesheet" href="/assets/sprint.css?v=20261224"/>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-BW79VEHFB8"></script>
<script src="/ga.js" defer></script>
<script src="/assets/img-fallback.js" defer></script>
</head>
<body>
<header class="pv-header"><div class="wrap pv-header-inner">
  <a class="brand" href="/">PLAY<b>VERSE</b><small>threejsgame.com</small></a>
  <nav class="pv-nav"><a href="/">English Home</a><a href="#pk">多模型 PK</a><a href="#top20">Top 20 精选</a><a href="/zh/category/3d">3D 分类</a></nav>
</div></header>
<main class="wrap">
  <div class="hero-box">
    <span class="kicker teal">免下载 · 免登录 · 浏览器即点即玩</span>
    <h1 class="page-h1">8 组同提示词多模型 PK &amp; Top 20 秒玩 AI 网页游戏</h1>
    <p class="lead">所有直链均标注原作者与 GitHub 开源仓库。禁嵌入作品采用官方直链新窗口对照，绝不留空白报错 iframe。</p>
    <div class="meta-row">{cat_html}</div>
  </div>
  <section id="pk">
    <h2>🔥 同提示词多模型 PK（8 组）</h2>
    <div class="card-grid">{pk_html}</div>
  </section>
  <section id="top20">
    <h2>⚡ Top 20 免下载秒玩精选（Tier A）</h2>
    <div class="card-grid">{top_html}</div>
  </section>
</main>
<footer class="footer"><div class="wrap">© threejsgame.com · <a href="/">PLAYVERSE</a> · 开源网页游戏导航站</div></footer>
</body>
</html>
"""
    with open(os.path.join(ROOT, "zh", "index.html"), "w", encoding="utf-8") as f:
        f.write(doc)


def update_homepage():
    p = os.path.join(ROOT, "index.html")
    s = open(p, encoding="utf-8").read()

    # 1. Add hreflang tags right after canonical
    if 'hreflang="zh-CN"' not in s:
        s = s.replace(
            '<link rel="canonical" href="https://threejsgame.com/" />',
            '<link rel="canonical" href="https://threejsgame.com/" />\n'
            '<link rel="alternate" hreflang="en" href="https://threejsgame.com/" />\n'
            '<link rel="alternate" hreflang="zh-CN" href="https://threejsgame.com/zh" />\n'
            '<link rel="alternate" hreflang="x-default" href="https://threejsgame.com/" />',
            1,
        )

    # 2. Load sprint.css for the new PK & Top 20 homepage showcase rails
    if "/assets/sprint.css" not in s:
        s = s.replace(
            '</head>',
            '<link rel="stylesheet" href="/assets/sprint.css?v=20261224" />\n</head>',
            1,
        )

    # 3. Replace tofu-prone unicode icons with crisp inline SVGs
    svg_search = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>'
    svg_close = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
    svg_install = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M5 20h14"/></svg>'
    svg_prev = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>'
    svg_next = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>'
    svg_copy = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
    s = s.replace('<span class="search-icon">⌕</span>', f'<span class="search-icon">{svg_search}</span>')
    s = s.replace('<span>⌕</span>', f'<span class="search-icon">{svg_search}</span>')
    s = s.replace('>⤓</button>', f'>{svg_install}</button>')
    s = s.replace('>✕</button>', f'>{svg_close}</button>')
    s = s.replace('>‹</button>', f'>{svg_prev}</button>')
    s = s.replace('>›</button>', f'>{svg_next}</button>')
    s = s.replace('⧉ Copy link', f'{svg_copy} Copy link')
    s = s.replace('⧉ Copy embed code', f'{svg_copy} Copy embed code')
    s = s.replace('⟨⟩ Embed on your site', '&lt;/&gt; Embed on your site')

    # 4. Inject 8 PK cards + Top 20 showcase right after Hero section (above the fold)
    if 'id="pkArena"' not in s:
        pk_cards = "".join(
            f'<a class="pk-card" href="/compare/{c["slug"]}">'
            f'<span class="pk-badge{" ext" if not c["embeddable"] else ""}">{esc(c["badge"])}</span>'
            f'<h3>{esc(c["h1"])}</h3><p>{esc(c["quote"])}</p></a>'
            for c in COMPARES
        )
        top_cards = "".join(
            f'<a class="mini-card" href="/games/{g["slug"]}">'
            f'<img src="/assets/ai-covers/{g["slug"]}.svg" alt="{esc(g["name"])}" loading="lazy" width="1200" height="675"/>'
            f'<div class="mini-card-body"><span class="mini-card-tag">{esc(g["modelTag"])}</span>'
            f'<span class="mini-card-title">{esc(g["name"])}</span>'
            f'<span class="mini-card-sub">{esc(g["summary"])}</span></div></a>'
            for g in TOP20
        )
        block = (
            '\n<!-- ===== PK Arena: 8 same-prompt multi-model showdowns ===== -->\n'
            '<section class="quick-section" id="pkArena">\n'
            '  <div class="wrap">\n'
            '    <div class="section-head"><div><h2 class="section-title">Same-Prompt AI Model PK (8 Showdowns)</h2>'
            '<p class="section-desc">Compare Claude Fable 5.2, Opus 5.5, GPT-6.2 Astra &amp; Gemini 4 side by side</p></div>'
            '<a href="/zh" class="see-all">中文入口 →</a></div>\n'
            f'    <div class="card-grid">{pk_cards}</div>\n'
            '  </div>\n'
            '</section>\n'
            '<!-- ===== Top 20 Tier A Instant-Play Picks ===== -->\n'
            '<section class="quick-section" id="top20">\n'
            '  <div class="wrap">\n'
            '    <div class="section-head"><div><h2 class="section-title">Top 20 Tier A Instant-Play Picks</h2>'
            '<p class="section-desc">Verified HTTP 200 &amp; embeddable browser games with GitHub source links</p></div>'
            '<a href="#explore" class="see-all">All games →</a></div>\n'
            f'    <div class="card-grid">{top_cards}</div>\n'
            '  </div>\n'
            '</section>\n'
        )
        marker = '<!-- ===== AI 精选 rail:'
        if marker in s:
            s = s.replace(marker, block + '\n' + marker, 1)
        else:
            s = s.replace('</section>', '</section>\n' + block, 1)

    with open(p, "w", encoding="utf-8") as f:
        f.write(s)
    print("Updated index.html with hreflang, SVG icons, 8 PK cards, and Top 20 showcase")


def update_sitemap():
    p = os.path.join(ROOT, "sitemap.xml")
    s = open(p, encoding="utf-8").read()
    new_entries = []
    # 8 PK compare pages (priority 1.0)
    for c in COMPARES:
        url = f"{SITE}/compare/{c['slug']}"
        if f"<loc>{url}</loc>" not in s:
            new_entries.append(f"<url><loc>{url}</loc><lastmod>{TODAY}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>")
    # 20 Top Tier A games (priority 0.9)
    for g in TOP20:
        url = f"{SITE}/games/{g['slug']}"
        if f"<loc>{url}</loc>" not in s:
            new_entries.append(f"<url><loc>{url}</loc><lastmod>{TODAY}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>")
    # /zh landing page (priority 0.9)
    zh_url = f"{SITE}/zh"
    if f"<loc>{zh_url}</loc>" not in s:
        new_entries.append(f"<url><loc>{zh_url}</loc><lastmod>{TODAY}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>")
    if new_entries:
        insert = "\n".join(new_entries) + "\n</urlset>"
        s = s.replace("</urlset>", insert, 1)
        with open(p, "w", encoding="utf-8") as f:
            f.write(s)
    print(f"Added {len(new_entries)} high-priority URLs to sitemap.xml")


def main():
    with open(os.path.join(ROOT, "data", "ai-games-top20.json"), "w", encoding="utf-8") as f:
        json.dump(TOP20, f, ensure_ascii=False, indent=2)
    for g in TOP20:
        write_cover_svg(g)
        write_top20_page(g)
    for c in COMPARES:
        write_compare_page(c)
    write_zh_index()
    update_homepage()
    update_sitemap()
    print(f"Done: {len(TOP20)} Top 20 pages, {len(COMPARES)} compare pages, zh/index.html, index.html, sitemap.xml")


if __name__ == "__main__":
    main()
