(function () {
  "use strict";

  var WORLD_W = 1480;
  var WORLD_H = 1040;
  var DAY_SECONDS = 90;
  var FESTIVAL_DAY = 3;
  var FESTIVAL_HOUR = 19;
  var MOOD_WIN = 55;
  var MOOD_FAIL = 14;
  var VILLAGER_COUNT = 32;
  var WALK_SPEED = 64;
  var BLESS_CD = 13;
  var BREW_CD = 8;
  var MARKET_CD = 22;
  var BLESS_BOOST = 10;
  var MARKET_DURATION = 8;

  var canvas = document.getElementById("world");
  var ctx = canvas.getContext("2d");

  var ui = {
    hud: document.getElementById("hud"),
    title: document.getElementById("title"),
    help: document.getElementById("help"),
    pause: document.getElementById("pause"),
    result: document.getElementById("result"),
    tea: document.getElementById("teaValue"),
    coins: document.getElementById("coinValue"),
    mood: document.getElementById("moodValue"),
    moodMeter: document.getElementById("moodMeter"),
    clock: document.getElementById("clockValue"),
    weather: document.getElementById("weatherValue"),
    goal: document.getElementById("goalText"),
    logList: document.getElementById("logList"),
    inspect: document.getElementById("inspect"),
    inspectName: document.getElementById("inspectName"),
    inspectJob: document.getElementById("inspectJob"),
    inspectMood: document.getElementById("inspectMood"),
    inspectAct: document.getElementById("inspectAct"),
    resultTitle: document.getElementById("resultTitle"),
    resultText: document.getElementById("resultText"),
    resultStats: document.getElementById("resultStats"),
    blessBtn: document.getElementById("blessBtn"),
    brewBtn: document.getElementById("brewBtn"),
    marketBtn: document.getElementById("marketBtn"),
    pauseBtn: document.getElementById("pauseBtn")
  };

  var NAMES = [
    ["林阿茶", "Lin Acha"], ["陈青芽", "Chen Qingya"], ["周焙香", "Zhou Beixiang"],
    ["吴担山", "Wu Danshan"], ["郑溪声", "Zheng Xisheng"], ["黄雾岚", "Huang Wulan"],
    ["赵石径", "Zhao Shijing"], ["孙晒春", "Sun Shaichun"], ["李灶火", "Li Zaohuo"],
    ["王岭风", "Wang Lingfeng"], ["冯芽尖", "Feng Yajian"], ["蒋竹篮", "Jiang Zhulan"],
    ["沈露白", "Shen Lubai"], ["韩垄上", "Han Longshang"], ["杨茶烟", "Yang Chayan"],
    ["朱石阶", "Zhu Shijie"], ["秦焙笼", "Qin Beilong"], ["许溪石", "Xu Xishi"],
    ["何晚香", "He Wanxiang"], ["吕山岚", "Lv Shanlan"], ["施青瓦", "Shi Qingwa"],
    ["张灯芯", "Zhang Dengxin"], ["曹晒匾", "Cao Shaibian"], ["严茶寮", "Yan Chaliao"],
    ["金采露", "Jin Cailu"], ["魏担青", "Wei Danqing"], ["陶溪月", "Tao Xiyue"],
    ["姜焙火", "Jiang Beihuo"], ["谢垄雨", "Xie Longyu"], ["邹石泉", "Zou Shiquan"],
    ["柏茶姑", "Bai Chagu"], ["水守岭", "Shui Shouling"]
  ];

  var JOBS = {
    picker: { zh: "采茶人", en: "Picker", color: "#3f8f58" },
    carrier: { zh: "挑夫", en: "Carrier", color: "#c4843a" },
    dryer: { zh: "晒茶人", en: "Dryer", color: "#d2b15a" },
    cook: { zh: "灶娘", en: "Cook", color: "#c45a3a" },
    keeper: { zh: "茶寮主人", en: "Keeper", color: "#6a8fbf" }
  };

  var JOB_CYCLE = [
    "picker", "picker", "picker", "picker", "picker", "picker",
    "picker", "picker", "picker", "picker", "picker", "picker",
    "carrier", "carrier", "carrier", "carrier", "carrier", "carrier", "carrier", "carrier",
    "dryer", "dryer", "dryer", "dryer", "dryer",
    "cook", "cook", "cook", "cook",
    "keeper", "keeper", "keeper"
  ];

  var PLACES = {
    teahouse: { x: 760, y: 455 },
    kitchen: { x: 792, y: 478 },
    racks: { x: 930, y: 500 },
    market: { x: 690, y: 545 },
    creek: { x: 430, y: 820 },
    square: { x: 710, y: 560 }
  };

  var HOMES = [
    { x: 560, y: 500 }, { x: 610, y: 530 }, { x: 860, y: 430 },
    { x: 980, y: 470 }, { x: 520, y: 620 }, { x: 640, y: 640 },
    { x: 800, y: 620 }, { x: 900, y: 600 }
  ];

  var PLOTS = [];
  var PATHS = [];
  var BUSHES = [];
  var LANTERNS = [];

  var state = null;
  var view = { w: 800, h: 450, dpr: 1 };
  var cam = { x: 740, y: 500, zoom: 0.92 };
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
    PLOTS = [];
    BUSHES = [];
    PATHS = [];
    LANTERNS = [];
    var bands = [
      { y: 168, h: 62, x0: 210, x1: 1260 },
      { y: 236, h: 68, x0: 170, x1: 1300 },
      { y: 310, h: 72, x0: 140, x1: 1330 },
      { y: 390, h: 76, x0: 120, x1: 1180 },
      { y: 474, h: 78, x0: 150, x1: 1120 },
      { y: 560, h: 80, x0: 190, x1: 1080 }
    ];
    var i, j, band, px, py;
    for (i = 0; i < bands.length; i++) {
      band = bands[i];
      for (j = 0; j < 7; j++) {
        px = lerp(band.x0 + 40, band.x1 - 40, (j + 0.5) / 7);
        py = band.y + band.h * 0.55;
        PLOTS.push({ x: px, y: py, band: i });
        var k;
        for (k = 0; k < 8; k++) {
          BUSHES.push({
            x: px + rand(-28, 28),
            y: py + rand(-12, 14),
            s: rand(3.2, 5.4),
            shade: rand(0, 1)
          });
        }
      }
    }
    PATHS = [
      [{ x: 430, y: 820 }, { x: 500, y: 740 }, { x: 560, y: 660 }, { x: 640, y: 600 }, { x: 710, y: 560 }],
      [{ x: 710, y: 560 }, { x: 760, y: 500 }, { x: 760, y: 455 }],
      [{ x: 760, y: 455 }, { x: 860, y: 470 }, { x: 930, y: 500 }],
      [{ x: 710, y: 560 }, { x: 640, y: 640 }, { x: 520, y: 620 }],
      [{ x: 710, y: 560 }, { x: 800, y: 620 }, { x: 900, y: 600 }],
      [{ x: 560, y: 500 }, { x: 610, y: 530 }, { x: 690, y: 545 }],
      [{ x: 250, y: 200 }, { x: 420, y: 250 }, { x: 560, y: 330 }, { x: 700, y: 400 }, { x: 760, y: 455 }],
      [{ x: 1180, y: 210 }, { x: 1080, y: 280 }, { x: 980, y: 360 }, { x: 860, y: 430 }]
    ];
    var lanternSpots = [
      [710, 548], [748, 500], [790, 468], [900, 492], [640, 620],
      [800, 608], [560, 612], [500, 730], [430, 808], [980, 458],
      [610, 518], [860, 418], [690, 400], [1080, 300], [300, 250]
    ];
    for (i = 0; i < lanternSpots.length; i++) {
      LANTERNS.push({ x: lanternSpots[i][0], y: lanternSpots[i][1], phase: rand(0, 6) });
    }
  }

  function hourOf(s) {
    return (s.time / DAY_SECONDS) * 24;
  }

  function dayOf(s) {
    return Math.floor(s.time / DAY_SECONDS) + 1;
  }

  function clockParts(s) {
    var day = dayOf(s);
    var h = hourOf(s) % 24;
    var hh = Math.floor(h);
    var mm = Math.floor((h - hh) * 60);
    return { day: day, hh: hh, mm: mm, hour: h };
  }

  function skyPhase(hour) {
    if (hour < 5 || hour >= 20) return "night";
    if (hour < 7) return "dawn";
    if (hour < 17) return "day";
    if (hour < 19) return "dusk";
    return "night";
  }

  function weatherLabel(s) {
    var phase = skyPhase(clockParts(s).hour);
    if (s.festival) return "灯节 Festival";
    if (s.weather === "mist") return phase === "night" ? "夜雾 Night mist" : "山雾 Mist";
    if (s.weather === "rain") return "细雨 Rain";
    if (phase === "dusk") return "黄昏 Dusk";
    if (phase === "night") return "夜色 Night";
    if (phase === "dawn") return "清晨 Dawn";
    return "晴日 Clear";
  }

  function logEvent(s, zh, en) {
    s.log.unshift({ zh: zh, en: en });
    if (s.log.length > 10) s.log.pop();
    renderLog(s);
  }

  function renderLog(s) {
    var html = "";
    var i;
    for (i = 0; i < s.log.length; i++) {
      html += "<li>" + s.log[i].zh + " · " + s.log[i].en + "</li>";
    }
    ui.logList.innerHTML = html;
  }

  function makeVillagers() {
    var list = [];
    var i, home, plot;
    for (i = 0; i < VILLAGER_COUNT; i++) {
      home = HOMES[i % HOMES.length];
      plot = PLOTS[i % PLOTS.length];
      list.push({
        id: i,
        nameZh: NAMES[i][0],
        nameEn: NAMES[i][1],
        job: JOB_CYCLE[i],
        x: home.x + rand(-18, 18),
        y: home.y + rand(-12, 12),
        tx: plot.x,
        ty: plot.y,
        state: "walk",
        actZh: "走在石径上",
        actEn: "Walking the stone path",
        timer: rand(0.25, 1),
        mood: rand(52, 72),
        basket: 0,
        bob: rand(0, 6),
        home: home,
        selected: false
      });
    }
    return list;
  }

  function freshState() {
    return {
      time: 6 / 24 * DAY_SECONDS,
      tea: 18,
      coins: 30,
      mood: 58,
      weather: "mist",
      weatherTimer: 11,
      blessCd: 0,
      brewCd: 0,
      marketCd: 0,
      blessBoost: 0,
      marketUntil: 0,
      paused: false,
      speed: 1,
      running: false,
      over: false,
      won: false,
      festival: false,
      festivalT: 0,
      failHold: 0,
      villagers: makeVillagers(),
      selected: -1,
      log: [],
      lastHour: 6,
      lastDay: 1,
      particles: []
    };
  }

  function pickTarget(v, s) {
    var hour = clockParts(s).hour;
    var night = hour >= 20 || hour < 5.5;
    var plot = PLOTS[(v.id * 3 + Math.floor(s.time * 0.2)) % PLOTS.length];
    if (s.festival || s.marketUntil > s.time) {
      v.tx = PLACES.square.x + rand(-36, 36);
      v.ty = PLACES.square.y + rand(-22, 22);
      v.actZh = s.festival ? "去灯节场" : "去市集";
      v.actEn = s.festival ? "Going to the lantern fair" : "Going to market";
      return;
    }
    if (night) {
      v.tx = v.home.x + rand(-10, 10);
      v.ty = v.home.y + rand(-8, 8);
      v.actZh = "回屋歇息";
      v.actEn = "Heading home to rest";
      return;
    }
    if (v.job === "picker") {
      v.tx = plot.x + rand(-10, 10);
      v.ty = plot.y + rand(-8, 8);
      v.actZh = "去茶垄采青";
      v.actEn = "Going to pick tea";
    } else if (v.job === "carrier") {
      if (v.basket > 0) {
        if (rng() < 0.55) {
          v.tx = PLACES.racks.x + rand(-16, 16);
          v.ty = PLACES.racks.y + rand(-10, 10);
          v.actZh = "挑篮去晒架";
          v.actEn = "Carrying baskets to the racks";
        } else {
          v.tx = PLACES.teahouse.x + rand(-12, 12);
          v.ty = PLACES.teahouse.y + rand(-8, 8);
          v.actZh = "挑篮去茶寮";
          v.actEn = "Carrying baskets to the tea house";
        }
      } else {
        v.tx = plot.x;
        v.ty = plot.y;
        v.actZh = "去垄上收篮";
        v.actEn = "Fetching baskets from the terrace";
      }
    } else if (v.job === "dryer") {
      v.tx = PLACES.racks.x + rand(-22, 22);
      v.ty = PLACES.racks.y + rand(-12, 12);
      v.actZh = "去翻晒青叶";
      v.actEn = "Going to turn the drying leaves";
    } else if (v.job === "cook") {
      v.tx = PLACES.kitchen.x + rand(-10, 10);
      v.ty = PLACES.kitchen.y + rand(-8, 8);
      v.actZh = "去灶间煮茶";
      v.actEn = "Going to the kitchen";
    } else {
      if (rng() < 0.35) {
        v.tx = PLACES.creek.x + rand(-20, 20);
        v.ty = PLACES.creek.y + rand(-10, 10);
        v.actZh = "去溪边汲水";
        v.actEn = "Going to the creek";
      } else {
        v.tx = PLACES.teahouse.x + rand(-18, 18);
        v.ty = PLACES.teahouse.y + rand(-10, 10);
        v.actZh = "照看茶寮";
        v.actEn = "Tending the tea house";
      }
    }
  }

  function arriveWork(v, s) {
    var hour = clockParts(s).hour;
    var night = hour >= 20 || hour < 5.5;
    var boost = s.blessBoost > 0 ? 1.45 : 1;
    if (s.weather === "rain") boost *= 0.75;
    v.state = "work";
    if (s.festival || s.marketUntil > s.time) {
      v.timer = rand(1.3, 2.5);
      v.actZh = s.festival ? "看灯闲话" : "赶集说笑";
      v.actEn = s.festival ? "Watching lanterns" : "Chatting at market";
      v.mood = clamp(v.mood + 1.2, 8, 100);
      return;
    }
    if (night) {
      v.state = "rest";
      v.timer = rand(1.8, 3.6);
      v.actZh = "歇息";
      v.actEn = "Resting";
      v.mood = clamp(v.mood + 0.8, 8, 100);
      return;
    }
    if (v.job === "picker") {
      v.timer = rand(1.4, 2.5) / boost;
      v.actZh = "采茶";
      v.actEn = "Picking tea";
      s.tea += 0.55 * boost;
      v.mood = clamp(v.mood + 0.3, 8, 100);
    } else if (v.job === "carrier") {
      v.timer = rand(0.7, 1.3);
      if (v.basket > 0) {
        s.tea += 0.35;
        s.coins += 0.15;
        v.basket = 0;
        v.actZh = "卸下茶篮";
        v.actEn = "Unloading baskets";
      } else {
        v.basket = 1;
        v.actZh = "装篮";
        v.actEn = "Loading a basket";
      }
    } else if (v.job === "dryer") {
      v.timer = rand(1.6, 2.6);
      v.actZh = "翻晒茶叶";
      v.actEn = "Drying tea";
      s.coins += 0.2;
    } else if (v.job === "cook") {
      v.timer = rand(1.7, 2.8);
      v.actZh = "煮茶";
      v.actEn = "Brewing";
      if (s.tea >= 0.4) {
        s.tea -= 0.25;
        s.mood = clamp(s.mood + 0.18, 0, 100);
        s.coins += 0.25;
      }
    } else {
      v.timer = rand(1.3, 2.4);
      v.actZh = "守寮待客";
      v.actEn = "Keeping the tea house";
      s.mood = clamp(s.mood + 0.08, 0, 100);
    }
  }

  function updateVillagers(s, dt) {
    var i, v, d, step;
    for (i = 0; i < s.villagers.length; i++) {
      v = s.villagers[i];
      v.bob += dt * 12;
      if (v.state === "walk") {
        d = dist(v.x, v.y, v.tx, v.ty);
        step = WALK_SPEED * dt;
        if (d <= step || d < 2) {
          v.x = v.tx;
          v.y = v.ty;
          arriveWork(v, s);
        } else {
          v.x += ((v.tx - v.x) / d) * step;
          v.y += ((v.ty - v.y) / d) * step;
        }
      } else {
        v.timer -= dt;
        if (v.timer <= 0) {
          v.state = "walk";
          pickTarget(v, s);
        }
      }
    }
  }

  function updateWeather(s, dt) {
    s.weatherTimer -= dt;
    if (s.weatherTimer <= 0) {
      var roll = rng();
      if (roll < 0.45) s.weather = "mist";
      else if (roll < 0.7) s.weather = "clear";
      else s.weather = "rain";
      s.weatherTimer = rand(8, 16);
      if (s.weather === "mist") logEvent(s, "雾从溪谷爬上茶垄", "Mist climbs from the creek to the terraces");
      if (s.weather === "rain") logEvent(s, "细雨打在晒架上", "Light rain taps the drying racks");
      if (s.weather === "clear") logEvent(s, "云开了，垄上发亮", "The clouds part and the terraces brighten");
    }
  }

  function maybeFestival(s) {
    var c = clockParts(s);
    if (s.festival || s.over) return;
    if (c.day > FESTIVAL_DAY || (c.day === FESTIVAL_DAY && c.hour >= FESTIVAL_HOUR)) {
      if (s.mood <= MOOD_FAIL) {
        endGame(s, false);
        return;
      }
      s.festival = true;
      s.festivalT = 0;
      logEvent(s, "灯节到了，石径挂起纸灯", "Lantern night: paper lights along the stone paths");
      var i;
      for (i = 0; i < s.villagers.length; i++) {
        s.villagers[i].state = "walk";
        pickTarget(s.villagers[i], s);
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
      if (s.mood >= MOOD_WIN) {
        ui.resultTitle.textContent = "灯节大盛 · Grand Festival";
        ui.resultText.textContent = "纸灯沿石径亮起，茶岭心气仍旺。Lanterns fill the paths and Tea Ridge is in high spirits.";
      } else {
        ui.resultTitle.textContent = "灯节如约 · Lantern Night";
        ui.resultText.textContent = "三日已过，灯还是亮了。The third night came, and the lanterns were lit.";
      }
    } else {
      ui.resultTitle.textContent = "心气散了 · Mood Collapsed";
      ui.resultText.textContent = "茶烟冷了，村子静下来。The tea smoke cooled and the village went quiet.";
    }
    ui.resultStats.textContent = "茶叶 Tea " + Math.floor(s.tea) + " · 铜钱 Coins " + Math.floor(s.coins) + " · 心气 Mood " + Math.floor(s.mood);
  }

  function updateSim(s, dt) {
    if (!s.running || s.paused || s.over) return;
    var scaled = dt * s.speed;
    s.time += scaled;
    s.blessCd = Math.max(0, s.blessCd - scaled);
    s.brewCd = Math.max(0, s.brewCd - scaled);
    s.marketCd = Math.max(0, s.marketCd - scaled);
    s.blessBoost = Math.max(0, s.blessBoost - scaled);
    updateWeather(s, scaled);
    updateVillagers(s, scaled);

    var c = clockParts(s);
    var hour = c.hour;
    var night = hour >= 20 || hour < 5.5;
    if (night) s.mood = clamp(s.mood + 0.37 * scaled, 0, 100);
    else s.mood = clamp(s.mood - 0.43 * scaled, 0, 100);
    if (s.tea < 8) s.mood = clamp(s.mood - 0.53 * scaled, 0, 100);
    if (s.weather === "rain") s.mood = clamp(s.mood - 0.13 * scaled, 0, 100);
    if (s.marketUntil > s.time) s.mood = clamp(s.mood + 0.67 * scaled, 0, 100);

    s.tea = Math.max(0, s.tea);
    s.coins += 0.07 * scaled;

    if (c.hour >= 6 && s.lastHour < 6) {
      logEvent(s, "第" + c.day + "日天亮了", "Day " + c.day + " begins");
    }
    if (c.hour >= 18 && s.lastHour < 18) {
      logEvent(s, "黄昏灯起", "Dusk lanterns are lit");
    }
    s.lastHour = c.hour;
    s.lastDay = c.day;

    if (s.mood <= MOOD_FAIL) {
      s.failHold += scaled;
      if (s.failHold > 1.9) endGame(s, false);
    } else {
      s.failHold = 0;
    }

    maybeFestival(s);
    if (s.festival) {
      s.festivalT += scaled;
      if (rng() < 0.25) {
        s.particles.push({
          x: rand(480, 980),
          y: rand(500, 620),
          vy: rand(-18, -8),
          life: rand(2.4, 4.2),
          hue: rng()
        });
      }
      if (s.festivalT > 10 && !s.over) endGame(s, true);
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

  function skyColors(hour, festival) {
    if (festival) return { top: "#1a1630", bot: "#3a2418", sun: "#f0b45a" };
    if (hour < 5 || hour >= 20) return { top: "#0c1424", bot: "#1a2430", sun: "#d8c48a" };
    if (hour < 7) return { top: "#3a4a68", bot: "#d7a06a", sun: "#f0c27a" };
    if (hour < 17) return { top: "#6aa8c4", bot: "#e4efd0", sun: "#f7e7b0" };
    if (hour < 19) return { top: "#3d3a62", bot: "#d4844a", sun: "#f0a24a" };
    return { top: "#1a2238", bot: "#2a2430", sun: "#e8c070" };
  }

  function drawSky(s) {
    var c = clockParts(s);
    var col = skyColors(c.hour, s.festival);
    var g = ctx.createLinearGradient(0, 0, 0, view.h);
    g.addColorStop(0, col.top);
    g.addColorStop(1, col.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);

    var sunHour = c.hour;
    var ang = ((sunHour - 6) / 12) * Math.PI;
    var sx = view.w * 0.5 + Math.cos(ang) * view.w * 0.32;
    var sy = view.h * 0.22 - Math.sin(Math.max(0, Math.min(Math.PI, ang))) * view.h * 0.12;
    ctx.beginPath();
    ctx.fillStyle = col.sun;
    ctx.globalAlpha = skyPhase(c.hour) === "night" && !s.festival ? 0.7 : 0.95;
    ctx.arc(sx, sy, skyPhase(c.hour) === "night" ? 10 : 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawMountains() {
    var i, y;
    ctx.fillStyle = "#3d6a52";
    ctx.beginPath();
    ctx.moveTo(0, view.h);
    ctx.lineTo(0, view.h * 0.22);
    for (i = 0; i <= 16; i++) {
      y = view.h * 0.16 + Math.sin(i * 0.85) * 18 + Math.sin(i * 0.31) * 10;
      ctx.lineTo((i / 16) * view.w, y);
    }
    ctx.lineTo(view.w, view.h);
    ctx.fill();
    ctx.fillStyle = "#2b5340";
    ctx.beginPath();
    ctx.moveTo(0, view.h);
    ctx.lineTo(0, view.h * 0.28);
    for (i = 0; i <= 18; i++) {
      y = view.h * 0.22 + Math.sin(i * 1.05 + 1.2) * 16;
      ctx.lineTo((i / 18) * view.w, y);
    }
    ctx.lineTo(view.w, view.h);
    ctx.fill();
  }

  function terraceColor(band, hour, festival) {
    var night = skyPhase(hour) === "night" || festival;
    var dusk = skyPhase(hour) === "dusk";
    var greens = night
      ? ["#1a3326", "#21402c", "#274a32", "#2c5438", "#315c3c", "#366442"]
      : dusk
        ? ["#2a4a30", "#345838", "#3d6640", "#467448", "#4f8050", "#588c58"]
        : ["#2f7a46", "#3a8a50", "#45985a", "#50a464", "#5bb06e", "#68bc78"];
    return greens[band] || greens[0];
  }

  function drawTerraces(s) {
    var hour = clockParts(s).hour;
    var bands = [
      { y: 150, h: 78, x0: 190, x1: 1280 },
      { y: 220, h: 84, x0: 150, x1: 1320 },
      { y: 294, h: 88, x0: 120, x1: 1350 },
      { y: 372, h: 92, x0: 100, x1: 1200 },
      { y: 456, h: 94, x0: 130, x1: 1140 },
      { y: 542, h: 96, x0: 170, x1: 1100 }
    ];
    var i, b, p0, p1, p2, p3, ridge;
    ridge = worldToScreen(740, 156);
    ctx.fillStyle = "#3a5a38";
    if (ridge.y < view.h) {
      ctx.fillRect(0, Math.max(0, ridge.y), view.w, view.h - Math.max(0, ridge.y));
    }

    for (i = 0; i < bands.length; i++) {
      b = bands[i];
      p0 = worldToScreen(b.x0, b.y);
      p1 = worldToScreen(b.x1, b.y + 8);
      p2 = worldToScreen(b.x1 - 18, b.y + b.h);
      p3 = worldToScreen(b.x0 + 16, b.y + b.h - 6);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fillStyle = terraceColor(i, hour, s.festival);
      ctx.fill();
      ctx.strokeStyle = "rgba(70, 62, 48, 0.55)";
      ctx.lineWidth = Math.max(1, 2 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(p3.x, p3.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }

  function drawBushes() {
    var i, b, p;
    for (i = 0; i < BUSHES.length; i++) {
      b = BUSHES[i];
      p = worldToScreen(b.x, b.y);
      ctx.fillStyle = b.shade > 0.5 ? "#1f5a34" : "#2a7040";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, b.s * cam.zoom, b.s * 0.7 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCreek(t) {
    var pts = [];
    var i, x, y, p;
    for (i = 0; i <= 24; i++) {
      x = 80 + i * 52;
      y = 860 + Math.sin(i * 0.55 + t * 0.6) * 18 + Math.sin(i * 0.2) * 10;
      pts.push(worldToScreen(x, y));
    }
    ctx.strokeStyle = "#3d6d78";
    ctx.lineWidth = 16 * cam.zoom;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(190, 220, 220, 0.45)";
    ctx.lineWidth = 3 * cam.zoom;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y - 2);
    for (i = 1; i < pts.length; i++) {
      p = pts[i];
      ctx.lineTo(p.x, p.y + Math.sin(t * 2 + i) * 1.5);
    }
    ctx.stroke();
  }

  function drawPaths() {
    var i, j, path, p;
    ctx.strokeStyle = "#9a9286";
    ctx.lineWidth = 7 * cam.zoom;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (i = 0; i < PATHS.length; i++) {
      path = PATHS[i];
      ctx.beginPath();
      p = worldToScreen(path[0].x, path[0].y);
      ctx.moveTo(p.x, p.y);
      for (j = 1; j < path.length; j++) {
        p = worldToScreen(path[j].x, path[j].y);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(60, 54, 46, 0.25)";
    ctx.lineWidth = 1.5 * cam.zoom;
    for (i = 0; i < PATHS.length; i++) {
      path = PATHS[i];
      ctx.beginPath();
      p = worldToScreen(path[0].x, path[0].y);
      ctx.moveTo(p.x, p.y);
      for (j = 1; j < path.length; j++) {
        p = worldToScreen(path[j].x, path[j].y);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }

  function drawHouse(x, y, w, h, roof, wall, glow) {
    var p = worldToScreen(x, y);
    var zw = w * cam.zoom * 1.15;
    var zh = h * cam.zoom * 1.15;
    ctx.fillStyle = wall;
    ctx.fillRect(p.x - zw * 0.5, p.y - zh * 0.35, zw, zh * 0.7);
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(p.x - zw * 0.62, p.y - zh * 0.28);
    ctx.lineTo(p.x, p.y - zh * 0.85);
    ctx.lineTo(p.x + zw * 0.62, p.y - zh * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = glow ? "#f0c36a" : "#2a241c";
    ctx.fillRect(p.x - zw * 0.18, p.y - zh * 0.12, zw * 0.16, zh * 0.2);
    ctx.fillRect(p.x + zw * 0.04, p.y - zh * 0.12, zw * 0.16, zh * 0.2);
    if (glow) {
      ctx.fillStyle = "rgba(240, 180, 70, 0.18)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, zw * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTeaHouse(glow) {
    var p = worldToScreen(PLACES.teahouse.x, PLACES.teahouse.y);
    var z = cam.zoom * 1.2;
    ctx.fillStyle = "#6b5344";
    ctx.fillRect(p.x - 46 * z, p.y - 18 * z, 92 * z, 40 * z);
    ctx.fillStyle = "#3a2a22";
    ctx.beginPath();
    ctx.moveTo(p.x - 58 * z, p.y - 16 * z);
    ctx.quadraticCurveTo(p.x - 50 * z, p.y - 48 * z, p.x, p.y - 58 * z);
    ctx.quadraticCurveTo(p.x + 50 * z, p.y - 48 * z, p.x + 58 * z, p.y - 16 * z);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = glow ? "#f2c56a" : "#241c16";
    ctx.fillRect(p.x - 28 * z, p.y - 8 * z, 14 * z, 16 * z);
    ctx.fillRect(p.x + 12 * z, p.y - 8 * z, 14 * z, 16 * z);
    ctx.fillStyle = "#e8d7a8";
    ctx.font = Math.max(11, 13 * z) + "px serif";
    ctx.textAlign = "center";
    ctx.fillText("茶寮", p.x, p.y - 22 * z);
    if (glow) {
      ctx.fillStyle = "rgba(240, 180, 70, 0.16)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 50 * z, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRacks() {
    var p = worldToScreen(PLACES.racks.x, PLACES.racks.y);
    var z = cam.zoom;
    var i;
    ctx.strokeStyle = "#6a4a30";
    ctx.lineWidth = 2 * z;
    for (i = 0; i < 3; i++) {
      ctx.strokeRect(p.x - 34 * z + i * 24 * z, p.y - 22 * z, 20 * z, 28 * z);
      ctx.fillStyle = i === 1 ? "#6a8a3a" : "#4f7a38";
      ctx.fillRect(p.x - 32 * z + i * 24 * z, p.y - 16 * z, 16 * z, 4 * z);
      ctx.fillRect(p.x - 32 * z + i * 24 * z, p.y - 8 * z, 16 * z, 4 * z);
      ctx.fillRect(p.x - 32 * z + i * 24 * z, p.y, 16 * z, 4 * z);
    }
  }

  function drawHomes(glow) {
    var i;
    for (i = 0; i < HOMES.length; i++) {
      drawHouse(HOMES[i].x, HOMES[i].y, 34, 28, "#3d2c24", "#7a624c", glow);
    }
  }

  function drawLanterns(s, t) {
    var hour = clockParts(s).hour;
    var lit = s.festival || hour >= 17.5 || hour < 6.2;
    var i, L, p, flicker;
    for (i = 0; i < LANTERNS.length; i++) {
      L = LANTERNS[i];
      p = worldToScreen(L.x, L.y);
      flicker = 0.75 + Math.sin(t * 4 + L.phase) * 0.25;
      ctx.strokeStyle = "#4a3828";
      ctx.lineWidth = 1.5 * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 16 * cam.zoom);
      ctx.lineTo(p.x, p.y - 6 * cam.zoom);
      ctx.stroke();
      ctx.fillStyle = lit ? "#e39a3a" : "#8a5a30";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 4.2 * cam.zoom, 5.4 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = "rgba(240, 170, 60," + (0.16 * flicker) + ")";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawVillager(v, selected) {
    var p = worldToScreen(v.x, v.y);
    var z = Math.max(0.9, cam.zoom * 1.85);
    var job = JOBS[v.job];
    var bob = Math.sin(v.bob) * (v.state === "walk" ? 1.4 : 0.4) * z;
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 5 * z, 5 * z, 2 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = job.color;
    ctx.fillRect(p.x - 2.4 * z, p.y - 6 * z + bob, 4.8 * z, 7 * z);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(p.x, p.y - 8.2 * z + bob, 2.5 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2218";
    ctx.fillRect(p.x - 2.6 * z, p.y - 10.4 * z + bob, 5.2 * z, 1.6 * z);
    if (v.basket) {
      ctx.fillStyle = "#c9a15a";
      ctx.fillRect(p.x + 2.6 * z, p.y - 5 * z + bob, 3.4 * z, 3.2 * z);
    }
    if (selected) {
      ctx.strokeStyle = "#f3ead4";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 4 * z, 10 * z, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawMist(s, t) {
    if (s.weather !== "mist" && !s.festival) return;
    var i, x, y, p;
    ctx.fillStyle = "rgba(220, 230, 226, 0.13)";
    for (i = 0; i < 9; i++) {
      x = 180 + i * 140 + Math.sin(t * 0.2 + i) * 30;
      y = 240 + (i % 3) * 140 + Math.cos(t * 0.15 + i) * 16;
      p = worldToScreen(x, y);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 90 * cam.zoom, 28 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawNightWash(s) {
    var hour = clockParts(s).hour;
    var phase = skyPhase(hour);
    if (s.festival) {
      ctx.fillStyle = "rgba(20, 12, 28, 0.18)";
      ctx.fillRect(0, 0, view.w, view.h);
      return;
    }
    if (phase === "night") {
      ctx.fillStyle = "rgba(8, 12, 28, 0.38)";
      ctx.fillRect(0, 0, view.w, view.h);
    } else if (phase === "dusk") {
      ctx.fillStyle = "rgba(80, 30, 16, 0.16)";
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function drawParticles(s) {
    var i, p, sp;
    for (i = 0; i < s.particles.length; i++) {
      p = s.particles[i];
      sp = worldToScreen(p.x, p.y);
      ctx.fillStyle = p.hue > 0.5 ? "#f0c36a" : "#e07040";
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 3.2 * cam.zoom, 4.4 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWorld(s, t) {
    var hour = clockParts(s).hour;
    var glow = s.festival || hour >= 17.2 || hour < 6.4;
    var i;
    drawSky(s);
    drawMountains();
    drawTerraces(s);
    drawBushes();
    drawCreek(t);
    drawPaths();
    drawHomes(glow);
    drawTeaHouse(glow);
    drawRacks();
    var order = s.villagers.slice().sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < order.length; i++) {
      drawVillager(order[i], s.selected === order[i].id);
    }
    drawLanterns(s, t);
    drawMist(s, t);
    drawNightWash(s);
    drawParticles(s);
  }

  function hudSync(s) {
    var c = clockParts(s);
    var hh = (c.hh < 10 ? "0" : "") + c.hh;
    var mm = (c.mm < 10 ? "0" : "") + c.mm;
    ui.tea.textContent = String(Math.floor(s.tea));
    ui.coins.textContent = String(Math.floor(s.coins));
    ui.mood.textContent = String(Math.floor(s.mood));
    ui.moodMeter.setAttribute("data-level", String(clamp(Math.round(s.mood / 5), 0, 20)));
    ui.clock.textContent = "第" + c.day + "日 " + hh + ":" + mm;
    ui.weather.textContent = weatherLabel(s);
    ui.blessBtn.disabled = s.blessCd > 0 || s.coins < 6 || s.over;
    ui.brewBtn.disabled = s.brewCd > 0 || s.tea < 10 || s.over;
    ui.marketBtn.disabled = s.marketCd > 0 || s.tea < 16 || s.over;
    ui.pauseBtn.textContent = s.paused && !s.over ? "继续 Resume" : "暂停 Pause";
    if (s.selected >= 0) {
      var v = s.villagers[s.selected];
      var job = JOBS[v.job];
      ui.inspectName.textContent = v.nameZh + " · " + v.nameEn;
      ui.inspectJob.textContent = job.zh + " · " + job.en;
      ui.inspectMood.textContent = "心气 Mood " + Math.floor(v.mood);
      ui.inspectAct.textContent = v.actZh + " · " + v.actEn;
      show(ui.inspect);
    }
  }

  function fitZoom() {
    return clamp(Math.min(view.w / 1320, view.h / 980) * 0.96, 0.46, 1.55);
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
    cam.zoom = clamp(cam.zoom, 0.45, 2.2);
    cam.x = clamp(cam.x, 280, WORLD_W - 280);
    cam.y = clamp(cam.y, 180, WORLD_H - 180);
  }

  function hitVillager(sx, sy) {
    var s = state;
    var i, v, p, best = -1, bestD = 28;
    for (i = 0; i < s.villagers.length; i++) {
      v = s.villagers[i];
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
    state = freshState();
    state.running = true;
    cam.x = 740;
    cam.y = 500;
    cam.zoom = fitZoom();
    hide(ui.title);
    hide(ui.help);
    hide(ui.result);
    hide(ui.pause);
    show(ui.hud);
    logEvent(state, "守村人入岭。茶垄自己醒了。", "The steward arrives. The terraces wake on their own.");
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

  function bless() {
    if (state.blessCd > 0 || state.coins < 6 || state.over) return;
    state.coins -= 6;
    state.blessCd = BLESS_CD;
    state.blessBoost = BLESS_BOOST;
    state.mood = clamp(state.mood + 5, 0, 100);
    logEvent(state, "守村人祈丰，茶垄加快吐芽。", "Harvest blessed: the terraces flush with new leaf.");
  }

  function brew() {
    if (state.brewCd > 0 || state.tea < 10 || state.over) return;
    state.tea -= 10;
    state.brewCd = BREW_CD;
    state.mood = clamp(state.mood + 8, 0, 100);
    state.coins += 3;
    logEvent(state, "茶寮起烟，一盏热茶暖了心气。", "The tea house steams; a hot cup lifts the mood.");
  }

  function market() {
    if (state.marketCd > 0 || state.tea < 16 || state.over) return;
    state.tea -= 16;
    state.coins += 18;
    state.marketCd = MARKET_CD;
    state.marketUntil = state.time + MARKET_DURATION;
    state.mood = clamp(state.mood + 7, 0, 100);
    logEvent(state, "石坪开市，挑夫与村人聚拢。", "Market opens on the stone square.");
    var i;
    for (i = 0; i < state.villagers.length; i++) {
      state.villagers[i].state = "walk";
      pickTarget(state.villagers[i], state);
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
      var id = hitVillager(ev.clientX - rect.left, ev.clientY - rect.top);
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
    ui.blessBtn.addEventListener("click", bless);
    ui.brewBtn.addEventListener("click", brew);
    ui.marketBtn.addEventListener("click", market);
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
      else if (ev.key === "4") setSpeed(12);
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
      state.time += dt * 2.2;
      updateVillagers(state, dt * 1.4);
      cam.zoom = fitZoom();
      cam.x = 740 + Math.sin(ts / 8000) * 40;
      cam.y = 500 + Math.cos(ts / 9000) * 20;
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
