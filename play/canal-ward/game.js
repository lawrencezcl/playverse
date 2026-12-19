(function () {
  "use strict";

  var WORLD_W = 1080;
  var WORLD_H = 720;
  var RUN_SECONDS = 112;
  var START_HOUR = 18;
  var HOURS = 6;
  var CHEER_WIN = 55;
  var CHEER_FAIL = 16;
  var RESIDENT_COUNT = 24;
  var WALK_SPEED = 102;
  var LAMP_CD = 8;
  var MARKET_CD = 16;
  var BELL_CD = 14;
  var LAMP_COST = 2;
  var MARKET_COST = 7;
  var MARKET_DURATION = 14;
  var BELL_DURATION = 9;
  var LAMP_FUEL = 30;

  var canvas = document.getElementById("world");
  var ctx = canvas.getContext("2d");

  var ui = {
    hud: document.getElementById("hud"),
    title: document.getElementById("title"),
    help: document.getElementById("help"),
    pause: document.getElementById("pause"),
    result: document.getElementById("result"),
    oil: document.getElementById("oilValue"),
    coins: document.getElementById("coinValue"),
    cheer: document.getElementById("cheerValue"),
    cheerMeter: document.getElementById("cheerMeter"),
    clock: document.getElementById("clockValue"),
    sky: document.getElementById("skyValue"),
    ferry: document.getElementById("ferryValue"),
    goal: document.getElementById("goalText"),
    logList: document.getElementById("logList"),
    inspect: document.getElementById("inspect"),
    inspectName: document.getElementById("inspectName"),
    inspectJob: document.getElementById("inspectJob"),
    inspectNeed: document.getElementById("inspectNeed"),
    inspectMood: document.getElementById("inspectMood"),
    inspectAct: document.getElementById("inspectAct"),
    resultTitle: document.getElementById("resultTitle"),
    resultText: document.getElementById("resultText"),
    resultStats: document.getElementById("resultStats"),
    lampBtn: document.getElementById("lampBtn"),
    marketBtn: document.getElementById("marketBtn"),
    bellBtn: document.getElementById("bellBtn"),
    pauseBtn: document.getElementById("pauseBtn")
  };

  var NAMES = [
    ["沈桥灯", "Shen Qiaodeng"], ["顾瓦楞", "Gu Waleng"], ["梁货埠", "Liang Huobu"],
    ["唐橹声", "Tang Lusheng"], ["宋夜摊", "Song Yetan"], ["许灶烟", "Xu Zaoyan"],
    ["韩缆绳", "Han Lansheng"], ["蒋石拱", "Jiang Shigong"], ["曹织席", "Cao Zhixi"],
    ["邓渡牌", "Deng Dupai"], ["冯墨铺", "Feng Mopu"], ["陆鱼篓", "Lu Yulou"],
    ["姚灯芯", "Yao Dengxin"], ["潘埠头", "Pan Butou"], ["程瓦当", "Cheng Wadang"],
    ["袁货箱", "Yuan Huoxiang"], ["倪夜馄饨", "Ni Yehuntun"], ["魏缆桩", "Wei Lanzhuang"],
    ["苏桥影", "Su Qiaoying"], ["贺织梭", "He Zhisuo"], ["尹渡铃", "Yin Duling"],
    ["钱墨香", "Qian Moxiang"], ["闵鱼汛", "Min Yuxun"], ["戚守埠", "Qi Shoubu"]
  ];

  var JOBS = {
    stall: { zh: "摊主", en: "Stallkeeper", color: "#d4783a" },
    porter: { zh: "脚夫", en: "Porter", color: "#c4a05a" },
    boat: { zh: "船工", en: "Boatman", color: "#4a8aa0" },
    cook: { zh: "灶娘", en: "Cook", color: "#c45a48" },
    lamp: { zh: "灯役", en: "Lamplighter", color: "#e0b056" },
    weaver: { zh: "织户", en: "Weaver", color: "#6a8f78" },
    scribe: { zh: "书铺", en: "Scribe", color: "#7a86b8" },
    ferry: { zh: "渡工", en: "Ferryman", color: "#5a7090" }
  };

  var JOB_CYCLE = [
    "stall", "stall", "stall", "stall",
    "porter", "porter", "porter", "porter",
    "boat", "boat", "boat",
    "cook", "cook", "cook",
    "lamp", "lamp",
    "weaver", "weaver", "weaver",
    "scribe", "scribe",
    "ferry", "ferry",
    "stall"
  ];

  var PLACES = {
    westBridge: { x: 292, y: 348 },
    eastBridge: { x: 708, y: 348 },
    northMarket: { x: 470, y: 248 },
    southMarket: { x: 530, y: 468 },
    cookHouse: { x: 390, y: 228 },
    warehouse: { x: 820, y: 478 },
    fishDock: { x: 180, y: 430 },
    ferryPier: { x: 930, y: 448 },
    bellTower: { x: 896, y: 404 },
    weaveHall: { x: 160, y: 228 },
    scribeShop: { x: 640, y: 228 },
    northWalk: { x: 500, y: 268 },
    southWalk: { x: 500, y: 448 }
  };

  var HOMES = [
    { x: 120, y: 214 }, { x: 210, y: 208 }, { x: 340, y: 206 },
    { x: 520, y: 204 }, { x: 700, y: 208 }, { x: 860, y: 214 },
    { x: 140, y: 498 }, { x: 280, y: 512 }, { x: 430, y: 518 },
    { x: 620, y: 514 }, { x: 780, y: 506 }, { x: 910, y: 492 }
  ];

  var BUILDINGS = [];
  var STALLS = [];
  var LAMPS = [];
  var state = null;
  var view = { w: 800, h: 450, dpr: 1 };
  var cam = { x: 540, y: 348, zoom: 0.95 };
  var pointer = {
    down: false, dragging: false, id: null,
    x: 0, y: 0, lx: 0, ly: 0, sx: 0, sy: 0
  };
  var pinch = { active: false, dist: 0 };
  var lastTs = 0;
  var attract = true;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var rng = mulberry32(20261219);

  function resetRng() {
    rng = mulberry32(20261219);
  }

  function rand(a, b) {
    return a + rng() * (b - a);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist(ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function show(el) { el.classList.remove("is-hidden"); }
  function hide(el) { el.classList.add("is-hidden"); }

  function buildWorld() {
    BUILDINGS = [
      { x: 118, y: 196, w: 52, h: 36, roof: "#7a342c", wall: "#6a5348", sign: "织" },
      { x: 214, y: 188, w: 48, h: 38, roof: "#8a3c30", wall: "#735848", sign: "" },
      { x: 348, y: 184, w: 58, h: 40, roof: "#6e3028", wall: "#6c4e42", sign: "灶" },
      { x: 468, y: 180, w: 54, h: 42, roof: "#8c4032", wall: "#705244", sign: "铺" },
      { x: 548, y: 186, w: 46, h: 36, roof: "#74342c", wall: "#684e44", sign: "" },
      { x: 642, y: 182, w: 56, h: 40, roof: "#82382e", wall: "#6e5246", sign: "墨" },
      { x: 760, y: 190, w: 50, h: 36, roof: "#6c3028", wall: "#665044", sign: "" },
      { x: 868, y: 198, w: 54, h: 38, roof: "#7e3830", wall: "#6a5046", sign: "" },
      { x: 132, y: 512, w: 50, h: 34, roof: "#743028", wall: "#6a5248", sign: "" },
      { x: 268, y: 524, w: 56, h: 36, roof: "#863830", wall: "#705448", sign: "" },
      { x: 418, y: 530, w: 52, h: 34, roof: "#6e322a", wall: "#684e44", sign: "" },
      { x: 608, y: 526, w: 58, h: 36, roof: "#80362e", wall: "#6c5046", sign: "" },
      { x: 768, y: 516, w: 62, h: 40, roof: "#5c3830", wall: "#5e4a42", sign: "仓" },
      { x: 900, y: 500, w: 48, h: 34, roof: "#74342c", wall: "#665046", sign: "" }
    ];
    STALLS = [
      { x: 430, y: 250, hue: 0 },
      { x: 486, y: 246, hue: 1 },
      { x: 542, y: 252, hue: 2 },
      { x: 498, y: 470, hue: 3 },
      { x: 556, y: 466, hue: 0 },
      { x: 612, y: 472, hue: 1 }
    ];
    LAMPS = [];
    var spots = [
      [168, 256], [250, 262], [330, 258], [410, 254], [500, 258],
      [590, 256], [670, 260], [760, 258], [850, 264],
      [150, 448], [240, 454], [330, 450], [430, 456], [530, 452],
      [630, 456], [720, 450], [820, 454], [910, 446],
      [292, 318], [292, 378], [708, 318], [708, 378],
      [180, 412], [930, 430], [896, 392]
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      LAMPS.push({
        x: spots[i][0],
        y: spots[i][1],
        lit: i % 4 !== 3,
        fuel: i % 4 !== 3 ? rand(12, 22) : 0,
        phase: rand(0, 6)
      });
    }
  }

  function hourOf(s) {
    return START_HOUR + (s.time / RUN_SECONDS) * HOURS;
  }

  function clockParts(s) {
    var h = hourOf(s);
    var hh = Math.floor(h) % 24;
    var mm = Math.floor((h - Math.floor(h)) * 60);
    return { hh: hh, mm: mm, hour: h };
  }

  function skyPhase(hour) {
    if (hour < 19.2) return "dusk";
    if (hour < 21.2) return "eve";
    return "night";
  }

  function skyLabel(s) {
    if (s.ferryIn) return "末渡 Ferry in";
    var phase = skyPhase(clockParts(s).hour);
    if (s.marketUntil > s.time) return "夜市 Night market";
    if (phase === "dusk") return "暮色 Dusk";
    if (phase === "eve") return "上灯 Eve";
    return "夜埠 Night";
  }

  function ferryLabel(s) {
    if (s.ferryIn) return "靠岸 Docked";
    var left = Math.max(0, RUN_SECONDS - s.time);
    if (left < 22) return "将近 Approaching";
    return "候渡 Waiting";
  }

  function logEvent(s, zh, en) {
    s.log.unshift({ zh: zh, en: en });
    if (s.log.length > 10) s.log.pop();
    renderLog(s);
  }

  function renderLog(s) {
    var i, li;
    while (ui.logList.firstChild) ui.logList.removeChild(ui.logList.firstChild);
    for (i = 0; i < s.log.length; i++) {
      li = document.createElement("li");
      li.textContent = s.log[i].zh + " · " + s.log[i].en;
      ui.logList.appendChild(li);
    }
  }

  function needLabel(v) {
    if (v.hunger > 58) return { zh: "想吃口热的", en: "Wants a hot bite" };
    if (v.cold > 58) return { zh: "想靠近灯火", en: "Wants lamp light" };
    if (v.trade > 60) return { zh: "想做一笔买卖", en: "Wants a sale" };
    if (v.rest < 38) return { zh: "想歇一歇", en: "Needs rest" };
    return { zh: "还算安稳", en: "Mostly settled" };
  }

  function makeResidents() {
    var list = [];
    var i, home;
    for (i = 0; i < RESIDENT_COUNT; i++) {
      home = HOMES[i % HOMES.length];
      list.push({
        id: i,
        nameZh: NAMES[i][0],
        nameEn: NAMES[i][1],
        job: JOB_CYCLE[i],
        x: home.x + rand(-16, 16),
        y: home.y + rand(-10, 10),
        tx: home.x,
        ty: home.y,
        state: "walk",
        actZh: "走在埠街上",
        actEn: "Walking the quay",
        timer: rand(0.2, 0.9),
        mood: rand(54, 74),
        hunger: rand(22, 40),
        cold: rand(18, 34),
        trade: rand(28, 48),
        rest: rand(56, 78),
        cargo: 0,
        bob: rand(0, 6),
        home: home,
        path: [],
        selected: false
      });
    }
    return list;
  }

  function makeBoats() {
    return [
      { x: 80, y: 332, dir: 1, speed: 28, kind: "cargo", cabin: "#6a4030", lamp: 1 },
      { x: 260, y: 356, dir: -1, speed: 22, kind: "skiff", cabin: "#3a4a58", lamp: 1 },
      { x: 480, y: 328, dir: 1, speed: 18, kind: "cargo", cabin: "#5a3840", lamp: 0 },
      { x: 700, y: 360, dir: -1, speed: 26, kind: "ferry", cabin: "#4a3850", lamp: 1 },
      { x: 860, y: 340, dir: 1, speed: 20, kind: "skiff", cabin: "#405060", lamp: 1 },
      { x: 140, y: 348, dir: -1, speed: 16, kind: "cargo", cabin: "#503828", lamp: 0 }
    ];
  }

  function freshState() {
    return {
      time: 0,
      oil: 10,
      coins: 18,
      cheer: 62,
      lampCd: 0,
      marketCd: 0,
      bellCd: 0,
      marketUntil: 0,
      bellUntil: 0,
      paused: false,
      speed: 1,
      running: false,
      over: false,
      won: false,
      ferryIn: false,
      ferryT: 0,
      failHold: 0,
      residents: makeResidents(),
      boats: makeBoats(),
      selected: -1,
      log: [],
      lastPhase: "dusk",
      lastLampWarn: 0,
      particles: [],
      lamps: LAMPS.map(function (L) {
        return { x: L.x, y: L.y, lit: L.lit, fuel: L.fuel, phase: L.phase };
      })
    };
  }

  function nearestLitLamp(s, x, y) {
    var i, L, d, best = 9999;
    for (i = 0; i < s.lamps.length; i++) {
      L = s.lamps[i];
      if (!L.lit) continue;
      d = dist(x, y, L.x, L.y);
      if (d < best) best = d;
    }
    return best;
  }

  function unlitLamp(s) {
    var i;
    for (i = 0; i < s.lamps.length; i++) {
      if (!s.lamps[i].lit) return s.lamps[i];
    }
    return null;
  }

  function pickTarget(v, s) {
    var hour = clockParts(s).hour;
    var late = hour >= 23.2;
    if (s.ferryIn) {
      v.tx = PLACES.ferryPier.x + rand(-28, 22);
      v.ty = PLACES.ferryPier.y + rand(-16, 18);
      v.actZh = "去迎末渡";
      v.actEn = "Going to the midnight ferry";
      return;
    }
    if (v.hunger > 58) {
      if (s.marketUntil > s.time) {
        var bite = STALLS[v.id % STALLS.length];
        v.tx = bite.x + rand(-8, 8);
        v.ty = bite.y + rand(-6, 8);
        v.actZh = "去夜市觅食";
        v.actEn = "Seeking food at the night market";
      } else {
        v.tx = PLACES.cookHouse.x + rand(-14, 14);
        v.ty = PLACES.cookHouse.y + rand(-10, 10);
        v.actZh = "去灶边讨食";
        v.actEn = "Going to the cook stall";
      }
      return;
    }
    if (s.bellUntil > s.time && v.job !== "lamp") {
      v.tx = PLACES.ferryPier.x + rand(-28, 22);
      v.ty = PLACES.ferryPier.y + rand(-16, 18);
      v.actZh = "去听渡钟";
      v.actEn = "Going to the ferry bell";
      return;
    }
    if (s.marketUntil > s.time && v.job !== "lamp") {
      if (rng() < 0.5) {
        v.tx = PLACES.northMarket.x + rand(-40, 40);
        v.ty = PLACES.northMarket.y + rand(-12, 14);
      } else {
        v.tx = PLACES.southMarket.x + rand(-40, 40);
        v.ty = PLACES.southMarket.y + rand(-12, 14);
      }
      v.actZh = "去夜市";
      v.actEn = "Going to the night market";
      return;
    }
    if (v.cold > 60) {
      var lamp = nearestLitSpot(s);
      if (lamp) {
        v.tx = lamp.x + rand(-8, 8);
        v.ty = lamp.y + rand(-8, 8);
        v.actZh = "去灯下取暖";
        v.actEn = "Seeking a lit lamp";
        return;
      }
    }
    if (late && v.rest < 50 && rng() < 0.45) {
      v.tx = v.home.x + rand(-10, 10);
      v.ty = v.home.y + rand(-8, 8);
      v.actZh = "回屋歇脚";
      v.actEn = "Heading home to rest";
      return;
    }
    if (v.job === "stall") {
      var stall = STALLS[v.id % STALLS.length];
      v.tx = stall.x + rand(-10, 10);
      v.ty = stall.y + rand(-8, 8);
      v.actZh = "去守摊";
      v.actEn = "Going to the stall";
    } else if (v.job === "porter") {
      if (v.cargo > 0) {
        v.tx = PLACES.warehouse.x + rand(-16, 16);
        v.ty = PLACES.warehouse.y + rand(-10, 10);
        v.actZh = "扛货去仓";
        v.actEn = "Carrying goods to the warehouse";
      } else {
        v.tx = PLACES.fishDock.x + rand(-18, 18);
        v.ty = PLACES.fishDock.y + rand(-10, 10);
        v.actZh = "去码头接货";
        v.actEn = "Fetching cargo at the dock";
      }
    } else if (v.job === "boat") {
      v.tx = (rng() < 0.5 ? PLACES.westBridge.x : PLACES.eastBridge.x) + rand(-18, 18);
      v.ty = 430 + rand(-10, 12);
      v.actZh = "去看船";
      v.actEn = "Going to tend a boat";
    } else if (v.job === "cook") {
      v.tx = PLACES.cookHouse.x + rand(-12, 12);
      v.ty = PLACES.cookHouse.y + rand(-8, 10);
      v.actZh = "去灶间";
      v.actEn = "Going to the kitchen";
    } else if (v.job === "lamp") {
      var dark = unlitLamp(s);
      if (dark) {
        v.tx = dark.x;
        v.ty = dark.y + 8;
        v.actZh = "去补灯";
        v.actEn = "Going to refill a lamp";
      } else {
        v.tx = PLACES.northWalk.x + rand(-80, 80);
        v.ty = PLACES.northWalk.y;
        v.actZh = "巡灯";
        v.actEn = "Walking the lamp line";
      }
    } else if (v.job === "weaver") {
      v.tx = PLACES.weaveHall.x + rand(-14, 14);
      v.ty = PLACES.weaveHall.y + rand(-8, 10);
      v.actZh = "去织席";
      v.actEn = "Going to the weave hall";
    } else if (v.job === "scribe") {
      v.tx = PLACES.scribeShop.x + rand(-12, 12);
      v.ty = PLACES.scribeShop.y + rand(-8, 10);
      v.actZh = "去书铺";
      v.actEn = "Going to the scribe shop";
    } else {
      v.tx = PLACES.ferryPier.x + rand(-16, 16);
      v.ty = PLACES.ferryPier.y + rand(-10, 10);
      v.actZh = "去守渡口";
      v.actEn = "Going to the ferry pier";
    }
  }

  function nearestLitSpot(s) {
    var i, L, best = null, bestFuel = -1;
    for (i = 0; i < s.lamps.length; i++) {
      L = s.lamps[i];
      if (L.lit && L.fuel > bestFuel) {
        bestFuel = L.fuel;
        best = L;
      }
    }
    return best;
  }

  function bankOf(y) {
    return y < 348 ? "n" : "s";
  }

  function inCanal(y) {
    return y > 304 && y < 396;
  }

  function bridgeFor(x, x2) {
    var westCost = Math.abs(x - PLACES.westBridge.x) + Math.abs(x2 - PLACES.westBridge.x);
    var eastCost = Math.abs(x - PLACES.eastBridge.x) + Math.abs(x2 - PLACES.eastBridge.x);
    return westCost <= eastCost ? PLACES.westBridge.x : PLACES.eastBridge.x;
  }

  function routeTo(x1, y1, x2, y2) {
    var path = [];
    var destBridge = inCanal(y2);
    var srcBridge = inCanal(y1);
    if (!destBridge && !srcBridge && bankOf(y1) === bankOf(y2)) {
      path.push({ x: x2, y: y2 });
      return path;
    }
    var bx = destBridge
      ? (Math.abs(x2 - PLACES.westBridge.x) <= Math.abs(x2 - PLACES.eastBridge.x) ? PLACES.westBridge.x : PLACES.eastBridge.x)
      : bridgeFor(x1, x2);
    if (!srcBridge) path.push({ x: bx, y: bankOf(y1) === "n" ? 286 : 412 });
    path.push({ x: bx, y: destBridge ? y2 : 348 });
    if (!destBridge && bankOf(y1) !== bankOf(y2)) {
      path.push({ x: bx, y: bankOf(y2) === "n" ? 286 : 412 });
    }
    if (!(destBridge && Math.abs(x2 - bx) < 2 && Math.abs(y2 - (path[path.length - 1].y)) < 2)) {
      path.push({ x: x2, y: y2 });
    }
    return path;
  }

  function setPath(v) {
    v.path = routeTo(v.x, v.y, v.tx, v.ty);
    if (v.path.length) {
      v.tx = v.path[0].x;
      v.ty = v.path[0].y;
    }
  }

  function arriveWork(v, s) {
    v.state = "work";
    if (s.ferryIn || s.bellUntil > s.time) {
      v.timer = rand(1.1, 2.2);
      v.actZh = s.ferryIn ? "候末渡" : "听钟聚埠";
      v.actEn = s.ferryIn ? "Waiting for the ferry" : "Gathering at the bell";
      v.mood = clamp(v.mood + 1.4, 8, 100);
      v.trade = clamp(v.trade - 4, 0, 100);
      return;
    }
    if (v.hunger > 52 && dist(v.x, v.y, PLACES.cookHouse.x, PLACES.cookHouse.y) < 36) {
      v.timer = rand(1.3, 2.2);
      v.actZh = "吃热食";
      v.actEn = "Eating a hot meal";
      v.hunger = clamp(v.hunger - 28, 0, 100);
      v.mood = clamp(v.mood + 1.2, 8, 100);
      return;
    }
    if (s.marketUntil > s.time) {
      v.timer = rand(1.2, 2.4);
      v.actZh = "夜市闲逛";
      v.actEn = "Browsing the night market";
      v.mood = clamp(v.mood + 1.6, 8, 100);
      v.hunger = clamp(v.hunger - 20, 0, 100);
      v.cold = clamp(v.cold - 8, 0, 100);
      v.trade = clamp(v.trade - 10, 0, 100);
      return;
    }
    if (v.job === "stall") {
      v.timer = rand(1.5, 2.6);
      v.actZh = "守摊叫卖";
      v.actEn = "Hawking at the stall";
      s.coins += 0.05;
      v.trade = clamp(v.trade - 6, 0, 100);
      v.mood = clamp(v.mood + 0.3, 8, 100);
    } else if (v.job === "porter") {
      v.timer = rand(0.7, 1.3);
      if (v.cargo > 0) {
        s.coins += 0.06;
        v.cargo = 0;
        v.actZh = "卸货";
        v.actEn = "Unloading cargo";
      } else {
        v.cargo = 1;
        v.actZh = "扛起货箱";
        v.actEn = "Shouldering a crate";
      }
    } else if (v.job === "boat") {
      v.timer = rand(1.4, 2.4);
      v.actZh = "理缆看水";
      v.actEn = "Tending lines and water";
      s.coins += 0.03;
    } else if (v.job === "cook") {
      v.timer = rand(1.5, 2.5);
      v.actZh = "煮夜食";
      v.actEn = "Cooking night food";
      s.coins += 0.04;
      v.hunger = clamp(v.hunger - 8, 0, 100);
      var hi;
      for (hi = 0; hi < s.residents.length; hi++) {
        if (dist(s.residents[hi].x, s.residents[hi].y, v.x, v.y) < 42) {
          s.residents[hi].hunger = clamp(s.residents[hi].hunger - 3.5, 0, 100);
        }
      }
    } else if (v.job === "lamp") {
      v.timer = rand(1.1, 2.0);
      var dark = unlitLamp(s);
      if (dark && dist(v.x, v.y, dark.x, dark.y) < 22 && s.oil >= 0.25) {
        dark.lit = true;
        dark.fuel = LAMP_FUEL * 0.62;
        s.oil = Math.max(0, s.oil - 0.2);
        v.actZh = "点亮一盏灯";
        v.actEn = "Lighting a lamp";
      } else {
        v.actZh = "巡看灯火";
        v.actEn = "Checking the lamps";
        s.oil += 0.04;
      }
    } else if (v.job === "weaver") {
      v.timer = rand(1.6, 2.6);
      v.actZh = "织席";
      v.actEn = "Weaving mats";
      s.coins += 0.04;
    } else if (v.job === "scribe") {
      v.timer = rand(1.5, 2.5);
      v.actZh = "抄货单";
      v.actEn = "Copying cargo lists";
      s.coins += 0.03;
    } else {
      v.timer = rand(1.3, 2.3);
      v.actZh = "守渡待船";
      v.actEn = "Keeping the ferry pier";
      s.coins += 0.03;
    }
    v.rest = clamp(v.rest - 2, 0, 100);
  }

  function updateResidents(s, dt) {
    var i, v, d, step, near;
    for (i = 0; i < s.residents.length; i++) {
      v = s.residents[i];
      v.bob += dt * 11;
      v.hunger = clamp(v.hunger + 0.92 * dt, 0, 100);
      v.trade = clamp(v.trade + 0.95 * dt, 0, 100);
      v.rest = clamp(v.rest - 0.35 * dt, 0, 100);
      near = nearestLitLamp(s, v.x, v.y);
      if (near > 44) v.cold = clamp(v.cold + 1.28 * dt, 0, 100);
      else v.cold = clamp(v.cold - 1.7 * dt, 0, 100);
      if (v.hunger > 66 || v.cold > 62) v.mood = clamp(v.mood - 1.12 * dt, 6, 100);
      else v.mood = clamp(v.mood + 0.1 * dt, 6, 100);

      if (v.state === "walk") {
        if (!v.path || !v.path.length) setPath(v);
        d = dist(v.x, v.y, v.tx, v.ty);
        step = WALK_SPEED * dt;
        if (d <= step || d < 2) {
          v.x = v.tx;
          v.y = v.ty;
          if (v.path && v.path.length) v.path.shift();
          if (v.path && v.path.length) {
            v.tx = v.path[0].x;
            v.ty = v.path[0].y;
          } else {
            arriveWork(v, s);
          }
        } else {
          v.x += ((v.tx - v.x) / d) * step;
          v.y += ((v.ty - v.y) / d) * step;
        }
      } else {
        v.timer -= dt;
        if (v.timer <= 0) {
          v.state = "walk";
          pickTarget(v, s);
          v.path = [];
        }
      }
    }
  }

  function updateBoats(s, dt) {
    var i, b, pull;
    for (i = 0; i < s.boats.length; i++) {
      b = s.boats[i];
      pull = 0;
      if (s.bellUntil > s.time || s.ferryIn) {
        pull = (PLACES.ferryPier.x - 40 - b.x) * 0.35;
        b.x += clamp(pull, -36, 36) * dt;
        b.y = lerp(b.y, 368, 0.8 * dt);
      } else {
        b.x += b.dir * b.speed * dt;
        if (b.x > WORLD_W - 40) {
          b.x = WORLD_W - 40;
          b.dir = -1;
        } else if (b.x < 36) {
          b.x = 36;
          b.dir = 1;
        }
        b.y = 328 + (i % 3) * 14 + Math.sin(s.time * 1.4 + i) * 3;
      }
    }
  }

  function updateLamps(s, dt) {
    var i, L, dark = 0;
    for (i = 0; i < s.lamps.length; i++) {
      L = s.lamps[i];
      if (!L.lit) {
        dark += 1;
        continue;
      }
      L.fuel -= dt;
      if (L.fuel <= 0) {
        L.lit = false;
        L.fuel = 0;
      }
    }
    if (dark >= 8 && s.time - s.lastLampWarn > 12) {
      s.lastLampWarn = s.time;
      logEvent(s, "好几盏灯灭了，埠上发暗。", "Several lamps have gone out; the quay is dim.");
    }
  }

  function townCheer(s) {
    var i, sum = 0, v;
    for (i = 0; i < s.residents.length; i++) {
      v = s.residents[i];
      sum += v.mood - v.hunger * 0.08 - v.cold * 0.1 - Math.max(0, v.trade - 55) * 0.06;
    }
    return clamp(sum / s.residents.length, 0, 100);
  }

  function maybeFerry(s) {
    if (s.ferryIn || s.over) return;
    if (s.time >= RUN_SECONDS) {
      s.ferryIn = true;
      s.ferryT = 0;
      logEvent(s, "子时末渡靠岸，铜铃还在响。", "The midnight ferry docks; the bell still rings.");
      var i;
      for (i = 0; i < s.residents.length; i++) {
        s.residents[i].state = "walk";
        pickTarget(s.residents[i], s);
        s.residents[i].path = [];
      }
    }
  }

  function endGame(s, won) {
    s.over = true;
    s.won = won;
    s.paused = true;
    hide(ui.pause);
    show(ui.result);
    if (won) {
      if (s.cheer >= 68) {
        ui.resultTitle.textContent = "埠上大亮 · Ward Ablaze";
        ui.resultText.textContent = "末渡靠岸，两岸灯火与夜市都还热着。The ferry docks to a ward still warm with lamps and market talk.";
      } else {
        ui.resultTitle.textContent = "末渡如约 · Ferry Kept";
        ui.resultText.textContent = "子时到了，市气还撑在线上。Midnight came, and cheer held the line.";
      }
    } else if (s.cheer <= CHEER_FAIL + 2) {
      ui.resultTitle.textContent = "市气散了 · Cheer Collapsed";
      ui.resultText.textContent = "灯灭了几排，河埠静下来。Rows of lamps died and the canal ward went quiet.";
    } else {
      ui.resultTitle.textContent = "末渡冷清 · Thin Welcome";
      ui.resultText.textContent = "船到了，市气却没过线。The ferry arrived, but cheer missed the threshold.";
    }
    ui.resultStats.textContent = "灯油 Oil " + Math.floor(s.oil) + " · 铜钱 Coins " + Math.floor(s.coins) + " · 市气 Cheer " + Math.floor(s.cheer);
  }

  function updateSim(s, dt) {
    if (!s.running || s.paused || s.over) return;
    var scaled = dt * s.speed;
    s.time += scaled;
    s.lampCd = Math.max(0, s.lampCd - scaled);
    s.marketCd = Math.max(0, s.marketCd - scaled);
    s.bellCd = Math.max(0, s.bellCd - scaled);
    updateLamps(s, scaled);
    updateResidents(s, scaled);
    updateBoats(s, scaled);

    var avg = townCheer(s);
    s.cheer = clamp(lerp(s.cheer, avg, 0.2 * scaled), 0, 100);
    s.cheer = clamp(s.cheer - 0.34 * scaled, 0, 100);
    if (s.marketUntil > s.time) s.cheer = clamp(s.cheer + 0.78 * scaled, 0, 100);
    if (s.bellUntil > s.time) s.cheer = clamp(s.cheer + 0.38 * scaled, 0, 100);
    s.coins += 0.035 * scaled;
    s.oil += 0.03 * scaled;

    var phase = skyPhase(clockParts(s).hour);
    if (phase !== s.lastPhase) {
      if (phase === "eve") logEvent(s, "天色沉了，该上灯。", "The sky sinks; lamps should be lit.");
      if (phase === "night") logEvent(s, "夜埠更深，船影贴着拱桥。", "Night deepens; boat shadows hug the arches.");
      s.lastPhase = phase;
    }

    if (s.cheer <= CHEER_FAIL) {
      s.failHold += scaled;
      if (s.failHold > 1.8) endGame(s, false);
    } else {
      s.failHold = 0;
    }

    maybeFerry(s);
    if (s.ferryIn) {
      s.ferryT += scaled;
      if (rng() < 0.22) {
        s.particles.push({
          x: rand(860, 980),
          y: rand(400, 470),
          vy: rand(-16, -6),
          life: rand(1.8, 3.4),
          hue: rng()
        });
      }
      if (s.ferryT > 8 && !s.over) {
        endGame(s, s.cheer >= CHEER_WIN);
      }
    }

    var p, i;
    for (i = s.particles.length - 1; i >= 0; i--) {
      p = s.particles[i];
      p.y += p.vy * scaled;
      p.life -= scaled;
      if (p.life <= 0) s.particles.splice(i, 1);
    }
  }

  function worldToScreen(x, y) {
    return {
      x: (x - cam.x) * cam.zoom + view.w * 0.5,
      y: (y - cam.y) * cam.zoom + view.h * 0.5
    };
  }

  function screenToWorld(x, y) {
    return {
      x: (x - view.w * 0.5) / cam.zoom + cam.x,
      y: (y - view.h * 0.5) / cam.zoom + cam.y
    };
  }

  function skyColors(hour, ferry) {
    if (ferry) return { top: "#141028", bot: "#3a2430", sun: "#e8c070" };
    if (hour < 19.2) return { top: "#2a2450", bot: "#d47848", sun: "#f0a050" };
    if (hour < 21.2) return { top: "#1a1838", bot: "#6a3840", sun: "#e8b868" };
    return { top: "#0c1020", bot: "#1a2030", sun: "#d8c48a" };
  }

  function px(n) {
    return Math.round(n);
  }

  function drawSky(s) {
    var c = clockParts(s);
    var col = skyColors(c.hour, s.ferryIn);
    var g = ctx.createLinearGradient(0, 0, 0, view.h);
    g.addColorStop(0, col.top);
    g.addColorStop(1, col.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);

    var t = (c.hour - 18) / 6;
    var sx = view.w * (0.78 - t * 0.5);
    var sy = view.h * (0.18 + t * 0.08);
    ctx.beginPath();
    ctx.fillStyle = col.sun;
    ctx.globalAlpha = c.hour < 19.4 ? 0.95 : 0.55;
    ctx.arc(sx, sy, c.hour < 19.4 ? 16 : 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    var i, star;
    if (c.hour > 20) {
      ctx.fillStyle = "rgba(240, 230, 200, 0.7)";
      for (i = 0; i < 28; i++) {
        star = ((i * 97) % 100) / 100;
        ctx.fillRect(px((i * 73) % view.w), px(12 + star * view.h * 0.28), 2, 2);
      }
    }
  }

  function drawFarRoofs() {
    var i, x, h, p;
    ctx.fillStyle = "#241828";
    for (i = 0; i < 14; i++) {
      x = 30 + i * 76;
      h = 22 + (i % 3) * 10;
      p = worldToScreen(x, 132);
      ctx.fillRect(p.x, p.y - h * cam.zoom, 54 * cam.zoom, (h + 28) * cam.zoom);
      ctx.fillStyle = "#3a2434";
      ctx.beginPath();
      ctx.moveTo(p.x - 6 * cam.zoom, p.y - h * cam.zoom);
      ctx.lineTo(p.x + 27 * cam.zoom, p.y - (h + 14) * cam.zoom);
      ctx.lineTo(p.x + 60 * cam.zoom, p.y - h * cam.zoom);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#241828";
    }
  }

  function drawBanks() {
    var n0 = worldToScreen(0, 150);
    var n1 = worldToScreen(WORLD_W, 300);
    var s0 = worldToScreen(0, 400);
    var s1 = worldToScreen(WORLD_W, WORLD_H);
    ctx.fillStyle = "#4a3c38";
    ctx.fillRect(n0.x, n0.y, n1.x - n0.x, n1.y - n0.y);
    ctx.fillStyle = "#433632";
    ctx.fillRect(s0.x, s0.y, s1.x - s0.x, s1.y - s0.y);
    ctx.fillStyle = "#5a4a40";
    var q0 = worldToScreen(0, 286);
    var q1 = worldToScreen(WORLD_W, 304);
    ctx.fillRect(q0.x, q0.y, q1.x - q0.x, q1.y - q0.y);
    var r0 = worldToScreen(0, 396);
    var r1 = worldToScreen(WORLD_W, 414);
    ctx.fillRect(r0.x, r0.y, r1.x - r0.x, r1.y - r0.y);
  }

  function drawCanal(t) {
    var a = worldToScreen(0, 304);
    var b = worldToScreen(WORLD_W, 396);
    var g = ctx.createLinearGradient(0, a.y, 0, b.y);
    g.addColorStop(0, "#163844");
    g.addColorStop(0.5, "#1f5564");
    g.addColorStop(1, "#14323c");
    ctx.fillStyle = g;
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    var i, x, p;
    ctx.fillStyle = "rgba(180, 210, 210, 0.18)";
    for (i = 0; i < 22; i++) {
      x = 20 + i * 50 + Math.sin(t * 1.3 + i) * 8;
      p = worldToScreen(x, 340 + Math.sin(t + i * 0.4) * 10);
      ctx.fillRect(p.x, p.y, 10 * cam.zoom, 2 * cam.zoom);
    }
  }

  function drawBridge(x) {
    var p = worldToScreen(x, 348);
    var z = cam.zoom;
    ctx.fillStyle = "#6e665c";
    ctx.fillRect(p.x - 38 * z, p.y - 20 * z, 76 * z, 42 * z);
    ctx.fillStyle = "#163844";
    ctx.beginPath();
    ctx.moveTo(p.x - 22 * z, p.y + 22 * z);
    ctx.quadraticCurveTo(p.x, p.y - 10 * z, p.x + 22 * z, p.y + 22 * z);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#9a9084";
    ctx.fillRect(p.x - 42 * z, p.y - 24 * z, 84 * z, 8 * z);
    ctx.fillStyle = "#5a5248";
    ctx.fillRect(p.x - 40 * z, p.y - 32 * z, 5 * z, 12 * z);
    ctx.fillRect(p.x + 35 * z, p.y - 32 * z, 5 * z, 12 * z);
  }

  function drawBuilding(b, glow) {
    var p = worldToScreen(b.x, b.y);
    var z = cam.zoom;
    var w = b.w * z * 1.18;
    var h = b.h * z * 1.18;
    ctx.fillStyle = b.wall;
    ctx.fillRect(px(p.x - w * 0.5), px(p.y - h * 0.2), px(w), px(h * 0.85));
    ctx.fillStyle = b.roof;
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.62, p.y - h * 0.12);
    ctx.lineTo(p.x, p.y - h * 0.78);
    ctx.lineTo(p.x + w * 0.62, p.y - h * 0.12);
    ctx.closePath();
    ctx.fill();
    var i, tx;
    ctx.fillStyle = "rgba(40, 16, 16, 0.28)";
    for (i = 0; i < 4; i++) {
      tx = p.x - w * 0.4 + i * w * 0.22;
      ctx.fillRect(tx, p.y - h * 0.42, 2 * z, h * 0.28);
    }
    ctx.fillStyle = glow ? "#f0c36a" : "#241c18";
    ctx.fillRect(p.x - w * 0.22, p.y + h * 0.08, w * 0.16, h * 0.22);
    ctx.fillRect(p.x + w * 0.06, p.y + h * 0.08, w * 0.16, h * 0.22);
    if (b.sign) {
      ctx.fillStyle = "#e8d2a0";
      ctx.font = Math.max(10, 11 * z) + "px serif";
      ctx.textAlign = "center";
      ctx.fillText(b.sign, p.x, p.y - h * 0.18);
    }
    if (glow) {
      ctx.fillStyle = "rgba(240, 180, 70, 0.12)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, w * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStall(st, open, t) {
    var p = worldToScreen(st.x, st.y);
    var z = cam.zoom;
    var cloth = ["#b84a38", "#c48a38", "#3a7a78", "#8a4a68"][st.hue];
    ctx.fillStyle = "#5a4030";
    ctx.fillRect(p.x - 14 * z, p.y - 4 * z, 28 * z, 10 * z);
    ctx.fillStyle = open ? cloth : "#4a3a34";
    ctx.beginPath();
    ctx.moveTo(p.x - 16 * z, p.y - 4 * z);
    ctx.lineTo(p.x, p.y - 18 * z - (open ? Math.sin(t * 3 + st.x) * z : 0));
    ctx.lineTo(p.x + 16 * z, p.y - 4 * z);
    ctx.closePath();
    ctx.fill();
    if (open) {
      ctx.fillStyle = "#e8c070";
      ctx.fillRect(p.x - 8 * z, p.y - 2 * z, 5 * z, 4 * z);
      ctx.fillRect(p.x + 3 * z, p.y - 2 * z, 5 * z, 4 * z);
    }
  }

  function drawBellTower(ringing) {
    var p = worldToScreen(PLACES.bellTower.x, PLACES.bellTower.y);
    var z = cam.zoom;
    ctx.fillStyle = "#5a4a44";
    ctx.fillRect(p.x - 10 * z, p.y - 28 * z, 20 * z, 36 * z);
    ctx.fillStyle = "#7a3830";
    ctx.beginPath();
    ctx.moveTo(p.x - 16 * z, p.y - 28 * z);
    ctx.lineTo(p.x, p.y - 46 * z);
    ctx.lineTo(p.x + 16 * z, p.y - 28 * z);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = ringing ? "#f0c36a" : "#c4a05a";
    ctx.beginPath();
    ctx.arc(p.x, p.y - 18 * z, 5 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8d7a8";
    ctx.font = Math.max(10, 11 * z) + "px serif";
    ctx.textAlign = "center";
    ctx.fillText("渡", p.x, p.y + 2 * z);
  }

  function drawPier() {
    var p = worldToScreen(PLACES.ferryPier.x, PLACES.ferryPier.y);
    var z = cam.zoom;
    ctx.fillStyle = "#6a5848";
    ctx.fillRect(p.x - 36 * z, p.y - 8 * z, 72 * z, 16 * z);
    ctx.fillStyle = "#4a3c32";
    ctx.fillRect(p.x - 30 * z, p.y + 6 * z, 6 * z, 14 * z);
    ctx.fillRect(p.x + 24 * z, p.y + 6 * z, 6 * z, 14 * z);
  }

  function drawBoat(b, t) {
    var p = worldToScreen(b.x, b.y);
    var z = cam.zoom;
    var len = b.kind === "ferry" ? 34 : b.kind === "cargo" ? 28 : 20;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 6 * z, len * 0.55 * z, 4 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.kind === "ferry" ? "#6a4038" : "#5a3c2c";
    ctx.beginPath();
    ctx.moveTo(p.x - len * 0.5 * z, p.y);
    ctx.lineTo(p.x - len * 0.38 * z, p.y + 7 * z);
    ctx.lineTo(p.x + len * 0.38 * z, p.y + 7 * z);
    ctx.lineTo(p.x + len * 0.5 * z, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = b.cabin;
    ctx.fillRect(p.x - 7 * z, p.y - 8 * z, 14 * z, 8 * z);
    ctx.fillStyle = "#8a4030";
    ctx.fillRect(p.x - 8 * z, p.y - 11 * z, 16 * z, 3 * z);
    if (b.lamp) {
      ctx.fillStyle = "#f0c36a";
      ctx.fillRect(p.x + 8 * z, p.y - 6 * z, 3 * z, 3 * z);
    }
    ctx.strokeStyle = "rgba(200, 220, 220, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - b.dir * len * 0.4 * z, p.y + 8 * z);
    ctx.lineTo(p.x - b.dir * (len * 0.4 + 10) * z, p.y + 10 * z + Math.sin(t * 4) * z);
    ctx.stroke();
  }

  function drawLamps(s, t) {
    var i, L, p, flicker;
    for (i = 0; i < s.lamps.length; i++) {
      L = s.lamps[i];
      p = worldToScreen(L.x, L.y);
      flicker = 0.72 + Math.sin(t * 5 + L.phase) * 0.28;
      ctx.strokeStyle = "#3a2c24";
      ctx.lineWidth = 1.6 * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 14 * cam.zoom);
      ctx.lineTo(p.x, p.y - 4 * cam.zoom);
      ctx.stroke();
      ctx.fillStyle = L.lit ? "#e8a24a" : "#6a4a30";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 3.6 * cam.zoom, 4.8 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      if (L.lit) {
        ctx.fillStyle = "rgba(240, 170, 60," + (0.15 * flicker) + ")";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 18 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawResident(v, selected) {
    var p = worldToScreen(v.x, v.y);
    var z = Math.max(1.2, cam.zoom * 2.45);
    var job = JOBS[v.job];
    var bob = Math.sin(v.bob) * (v.state === "walk" ? 1.3 : 0.35) * z;
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 5 * z, 5 * z, 2 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = job.color;
    ctx.fillRect(px(p.x - 2.4 * z), px(p.y - 6 * z + bob), px(4.8 * z), px(7 * z));
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(p.x, p.y - 8.2 * z + bob, 2.5 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2218";
    ctx.fillRect(p.x - 2.6 * z, p.y - 10.4 * z + bob, 5.2 * z, 1.6 * z);
    if (v.cargo) {
      ctx.fillStyle = "#c4a05a";
      ctx.fillRect(p.x + 2.5 * z, p.y - 8 * z + bob, 4 * z, 4 * z);
    }
    if (selected) {
      ctx.strokeStyle = "#f4ead6";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 4 * z, 10 * z, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawNightWash(s) {
    var hour = clockParts(s).hour;
    var phase = skyPhase(hour);
    if (s.ferryIn) {
      ctx.fillStyle = "rgba(16, 10, 28, 0.2)";
      ctx.fillRect(0, 0, view.w, view.h);
      return;
    }
    if (phase === "night") {
      ctx.fillStyle = "rgba(6, 8, 22, 0.36)";
      ctx.fillRect(0, 0, view.w, view.h);
    } else if (phase === "eve") {
      ctx.fillStyle = "rgba(40, 16, 28, 0.18)";
      ctx.fillRect(0, 0, view.w, view.h);
    } else {
      ctx.fillStyle = "rgba(80, 30, 16, 0.12)";
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function drawParticles(s) {
    var i, p, sp;
    for (i = 0; i < s.particles.length; i++) {
      p = s.particles[i];
      sp = worldToScreen(p.x, p.y);
      ctx.fillStyle = p.hue > 0.5 ? "#f0c36a" : "#e07050";
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 3 * cam.zoom, 4.2 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWorld(s, t) {
    var hour = clockParts(s).hour;
    var glow = hour >= 18.4 || s.ferryIn;
    var open = s.marketUntil > s.time || s.ferryIn;
    var i, order;
    drawSky(s);
    drawFarRoofs();
    drawBanks();
    drawCanal(t);
    drawBridge(PLACES.westBridge.x);
    drawBridge(PLACES.eastBridge.x);
    drawPier();
    for (i = 0; i < BUILDINGS.length; i++) drawBuilding(BUILDINGS[i], glow);
    for (i = 0; i < STALLS.length; i++) drawStall(STALLS[i], open, t);
    drawBellTower(s.bellUntil > s.time || s.ferryIn);
    for (i = 0; i < s.boats.length; i++) drawBoat(s.boats[i], t);
    order = s.residents.slice().sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < order.length; i++) {
      drawResident(order[i], s.selected === order[i].id);
    }
    drawNightWash(s);
    drawLamps(s, t);
    drawParticles(s);
  }

  function hudSync(s) {
    var c = clockParts(s);
    var hh = (c.hh < 10 ? "0" : "") + c.hh;
    var mm = (c.mm < 10 ? "0" : "") + c.mm;
    var label = c.hour < 19.2 ? "黄昏 " : c.hour < 23 ? "入夜 " : "子夜 ";
    ui.oil.textContent = String(Math.floor(s.oil));
    ui.coins.textContent = String(Math.floor(s.coins));
    ui.cheer.textContent = String(Math.floor(s.cheer));
    ui.cheerMeter.setAttribute("data-level", String(clamp(Math.round(s.cheer / 5), 0, 20)));
    ui.clock.textContent = label + hh + ":" + mm;
    ui.sky.textContent = skyLabel(s);
    ui.ferry.textContent = ferryLabel(s);
    ui.lampBtn.disabled = s.lampCd > 0 || s.oil < LAMP_COST || s.over;
    ui.marketBtn.disabled = s.marketCd > 0 || s.coins < MARKET_COST || s.over;
    ui.bellBtn.disabled = s.bellCd > 0 || s.over;
    ui.pauseBtn.textContent = s.paused && !s.over ? "继续 Resume" : "暂停 Pause";
    if (s.selected >= 0) {
      var v = s.residents[s.selected];
      var job = JOBS[v.job];
      var need = needLabel(v);
      ui.inspectName.textContent = v.nameZh + " · " + v.nameEn;
      ui.inspectJob.textContent = job.zh + " · " + job.en;
      ui.inspectNeed.textContent = "所需 Need · " + need.zh + " / " + need.en;
      ui.inspectMood.textContent = "市气 Cheer " + Math.floor(v.mood);
      ui.inspectAct.textContent = v.actZh + " · " + v.actEn;
      show(ui.inspect);
    }
  }

  function fitZoom() {
    return clamp(Math.min(view.w / 900, view.h / 620) * 1.04, 0.52, 1.7);
  }

  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = canvas.clientWidth || window.innerWidth;
    view.h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(view.w * view.dpr);
    canvas.height = Math.floor(view.h * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  }

  function clampCam() {
    cam.zoom = clamp(cam.zoom, 0.46, 2.3);
    cam.x = clamp(cam.x, 220, WORLD_W - 220);
    cam.y = clamp(cam.y, 160, WORLD_H - 160);
  }

  function hitResident(sx, sy) {
    var s = state;
    var i, v, p, best = -1, bestD = 30;
    for (i = 0; i < s.residents.length; i++) {
      v = s.residents[i];
      p = worldToScreen(v.x, v.y);
      var d = dist(sx, sy, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = v.id;
      }
    }
    return best;
  }

  function setSpeed(n) {
    state.speed = n;
    var buttons = document.querySelectorAll(".btn.speed[data-speed]");
    var i;
    for (i = 0; i < buttons.length; i++) {
      if (Number(buttons[i].getAttribute("data-speed")) === n) buttons[i].classList.add("is-on");
      else buttons[i].classList.remove("is-on");
    }
  }

  function startGame() {
    attract = false;
    resetRng();
    buildWorld();
    state = freshState();
    state.running = true;
    cam.x = 540;
    cam.y = 348;
    cam.zoom = fitZoom();
    hide(ui.title);
    hide(ui.help);
    hide(ui.result);
    hide(ui.pause);
    show(ui.hud);
    logEvent(state, "守市人入埠。瓦市自己上了灯。", "The steward arrives. Canal Ward lights itself.");
    hudSync(state);
  }

  function restartGame() {
    startGame();
  }

  function togglePause() {
    if (!state.running || state.over) return;
    state.paused = !state.paused;
    if (state.paused) show(ui.pause);
    else hide(ui.pause);
  }

  function lightLamps() {
    if (state.lampCd > 0 || state.oil < LAMP_COST || state.over) return;
    state.oil -= LAMP_COST;
    state.lampCd = LAMP_CD;
    var i;
    for (i = 0; i < state.lamps.length; i++) {
      state.lamps[i].lit = true;
      state.lamps[i].fuel = LAMP_FUEL;
    }
    state.cheer = clamp(state.cheer + 6, 0, 100);
    logEvent(state, "两岸灯火齐亮，埠上暖了一层。", "Both banks light up; the quay warms a little.");
  }

  function openMarket() {
    if (state.marketCd > 0 || state.coins < MARKET_COST || state.over) return;
    state.coins -= MARKET_COST;
    state.marketCd = MARKET_CD;
    state.marketUntil = state.time + MARKET_DURATION;
    state.cheer = clamp(state.cheer + 7, 0, 100);
    logEvent(state, "夜市开张，摊布在风里响。", "The night market opens; stall cloth snaps in the wind.");
    var i;
    for (i = 0; i < state.residents.length; i++) {
      if (state.residents[i].job === "lamp") continue;
      state.residents[i].state = "walk";
      pickTarget(state.residents[i], state);
      state.residents[i].path = [];
    }
  }

  function ringBell() {
    if (state.bellCd > 0 || state.over) return;
    state.bellCd = BELL_CD;
    state.bellUntil = state.time + BELL_DURATION;
    state.cheer = clamp(state.cheer + 5, 0, 100);
    logEvent(state, "渡钟一响，货船向埠头靠。", "The ferry bell rings; boats lean toward the pier.");
    var i;
    for (i = 0; i < state.residents.length; i++) {
      if (state.residents[i].job === "lamp") continue;
      state.residents[i].state = "walk";
      pickTarget(state.residents[i], state);
      state.residents[i].path = [];
    }
  }

  function onPointerDown(ev) {
    canvas.setPointerCapture(ev.pointerId);
    pointer.down = true;
    pointer.dragging = false;
    pointer.id = ev.pointerId;
    pointer.x = pointer.lx = pointer.sx = ev.clientX;
    pointer.y = pointer.ly = pointer.sy = ev.clientY;
  }

  function onPointerMove(ev) {
    if (!pointer.down) return;
    var dx = ev.clientX - pointer.lx;
    var dy = ev.clientY - pointer.ly;
    pointer.lx = ev.clientX;
    pointer.ly = ev.clientY;
    if (Math.abs(ev.clientX - pointer.sx) + Math.abs(ev.clientY - pointer.sy) > 12) {
      pointer.dragging = true;
      canvas.classList.add("is-dragging");
    }
    if (pointer.dragging) {
      cam.x -= dx / cam.zoom;
      cam.y -= dy / cam.zoom;
      clampCam();
    }
  }

  function onPointerUp(ev) {
    if (!pointer.down) return;
    pointer.down = false;
    canvas.classList.remove("is-dragging");
    if (!pointer.dragging && state.running && !attract) {
      var rect = canvas.getBoundingClientRect();
      var id = hitResident(ev.clientX - rect.left, ev.clientY - rect.top);
      state.selected = id;
      if (id < 0) hide(ui.inspect);
    }
    pointer.dragging = false;
  }

  function onWheel(ev) {
    ev.preventDefault();
    var rect = canvas.getBoundingClientRect();
    var mx = ev.clientX - rect.left;
    var my = ev.clientY - rect.top;
    var before = screenToWorld(mx, my);
    cam.zoom *= ev.deltaY < 0 ? 1.08 : 0.92;
    clampCam();
    var after = screenToWorld(mx, my);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
    clampCam();
  }

  function onTouchStart(ev) {
    if (ev.touches.length === 2) {
      pinch.active = true;
      pinch.dist = dist(ev.touches[0].clientX, ev.touches[0].clientY, ev.touches[1].clientX, ev.touches[1].clientY);
    }
  }

  function onTouchMove(ev) {
    if (ev.touches.length === 2 && pinch.active) {
      ev.preventDefault();
      var d = dist(ev.touches[0].clientX, ev.touches[0].clientY, ev.touches[1].clientX, ev.touches[1].clientY);
      if (pinch.dist > 0) {
        cam.zoom *= d / pinch.dist;
        clampCam();
      }
      pinch.dist = d;
    }
  }

  function onTouchEnd(ev) {
    if (ev.touches.length < 2) pinch.active = false;
  }

  function bind() {
    document.getElementById("startBtn").addEventListener("click", startGame);
    document.getElementById("helpBtn").addEventListener("click", function () { show(ui.help); });
    document.getElementById("helpCloseBtn").addEventListener("click", function () { hide(ui.help); });
    document.getElementById("resumeBtn").addEventListener("click", function () {
      state.paused = false;
      hide(ui.pause);
    });
    document.getElementById("restartBtn").addEventListener("click", restartGame);
    document.getElementById("hudRestartBtn").addEventListener("click", restartGame);
    document.getElementById("inspectClose").addEventListener("click", function () {
      state.selected = -1;
      hide(ui.inspect);
    });
    ui.lampBtn.addEventListener("click", lightLamps);
    ui.marketBtn.addEventListener("click", openMarket);
    ui.bellBtn.addEventListener("click", ringBell);
    ui.pauseBtn.addEventListener("click", togglePause);

    var speedBtns = document.querySelectorAll(".btn.speed[data-speed]");
    var i;
    for (i = 0; i < speedBtns.length; i++) {
      speedBtns[i].addEventListener("click", function (ev) {
        setSpeed(Number(ev.currentTarget.getAttribute("data-speed")));
      });
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("touchstart", onTouchStart, { passive: true });
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    canvas.addEventListener("touchend", onTouchEnd);
    canvas.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });

    window.addEventListener("resize", resize);
    window.addEventListener("keydown", function (ev) {
      if (ev.code === "Space") {
        ev.preventDefault();
        togglePause();
      } else if (ev.key === "1") setSpeed(1);
      else if (ev.key === "2") setSpeed(2);
      else if (ev.key === "3") setSpeed(4);
      else if (ev.key === "4") setSpeed(8);
      else if (ev.key === "h" || ev.key === "H") show(ui.help);
      else if (ev.key === "Escape") {
        hide(ui.help);
        if (state) {
          state.selected = -1;
          hide(ui.inspect);
        }
      }
    });
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (attract) {
      state.time += dt * 2.4;
      if (state.time > RUN_SECONDS * 0.7) state.time = 0;
      updateResidents(state, dt * 1.35);
      updateBoats(state, dt * 1.2);
      cam.zoom = fitZoom();
      cam.x = 540 + Math.sin(ts / 8000) * 36;
      cam.y = 348 + Math.cos(ts / 9000) * 16;
    } else {
      updateSim(state, dt);
      hudSync(state);
    }
    drawWorld(state, ts / 1000);
    requestAnimationFrame(loop);
  }

  buildWorld();
  state = freshState();
  resize();
  cam.zoom = fitZoom();
  bind();
  requestAnimationFrame(loop);
})();
