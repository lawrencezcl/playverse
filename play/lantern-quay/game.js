(function () {
  "use strict";

  var WORLD_W = 1680;
  var WORLD_H = 1120;
  var DUSK_SECONDS = 160;
  var SPEED = 292;
  var PLAYER_R = 15;
  var INTERACT_R = 112;
  var HOME_R = 96;
  var BEST_KEY = "lantern-quay-cozy";

  var canvas = document.getElementById("world");
  var ctx = canvas.getContext("2d");

  var ui = {
    hud: document.getElementById("hud"),
    title: document.getElementById("title"),
    help: document.getElementById("help"),
    pause: document.getElementById("pause"),
    result: document.getElementById("result"),
    touch: document.getElementById("touch"),
    scent: document.getElementById("scentValue"),
    greet: document.getElementById("greetValue"),
    score: document.getElementById("scoreValue"),
    dusk: document.getElementById("duskValue"),
    duskMeter: document.getElementById("duskMeter"),
    goal: document.getElementById("goalText"),
    hint: document.getElementById("hintText"),
    logList: document.getElementById("logList"),
    best: document.getElementById("bestLine"),
    resultEye: document.getElementById("resultEye"),
    resultTitle: document.getElementById("resultTitle"),
    resultText: document.getElementById("resultText"),
    resultStats: document.getElementById("resultStats"),
    movePad: document.getElementById("movePad"),
    moveKnob: document.getElementById("moveKnob")
  };

  var SCENTS = [
    { id: "tea", x: 248, y: 248, zh: "茶烟", en: "Tea steam", noteZh: "铜壶刚揭盖，桂花茶的热气扑到鼻尖。", noteEn: "The kettle lid lifts; osmanthus tea steam finds your nose." },
    { id: "rope", x: 560, y: 338, zh: "湿缆", en: "Wet hawser", noteZh: "缆绳还滴着河水，带着麻与盐。", noteEn: "The hawser still drips canal water, hemp and salt." },
    { id: "fish", x: 1048, y: 262, zh: "鱼篓", en: "Fish creel", noteZh: "竹篓里的晚市鱼腥，新鲜得发亮。", noteEn: "The evening creel smells bright and freshly caught." },
    { id: "lotus", x: 1328, y: 742, zh: "夜荷", en: "Night lotus", noteZh: "埠边夜荷半开，清苦里有一点甜。", noteEn: "Night lotus by the quay, bitter-green with a little sweet." },
    { id: "bun", x: 468, y: 868, zh: "炊饼", en: "Steamed bun", noteZh: "南埠蒸笼一掀，麦香滚出来。", noteEn: "A steamer lid lifts on the south quay; wheat warmth rolls out." },
    { id: "osman", x: 868, y: 918, zh: "桂花", en: "Osmanthus", noteZh: "石缝里落着桂花，香得像一小盏灯。", noteEn: "Osmanthus in the stone cracks, fragrant as a small lamp." }
  ];

  var NPCS = [
    { id: "cha", x: 198, y: 214, zh: "茶姨", en: "Aunt Cha", jobZh: "守茶摊", jobEn: "Tea keeper", lineZh: "柚糕来了。晚茶还温，埠上风正好。", lineEn: "You-Gao is here. The evening tea is warm, and the quay wind is kind.", color: "#c45a3a" },
    { id: "lu", x: 1124, y: 328, zh: "橹伯", en: "Uncle Lu", jobZh: "摇橹人", jobEn: "Boatman", lineZh: "船还没歇。你闻闻，今夜水是静的。", lineEn: "The boat is not in yet. Smell that? The water is quiet tonight.", color: "#3d6d7a" },
    { id: "mei", x: 792, y: 838, zh: "灯妹", en: "Lantern Mei", jobZh: "挂灯人", jobEn: "Lantern hanger", lineZh: "纸灯一盏盏亮。你的尾巴也像一抹橘。", lineEn: "The paper lamps wake one by one. Your tail is a streak of orange.", color: "#d4843a" }
  ];

  var BUILDINGS = [
    { x: 78, y: 78, w: 196, h: 108, kind: "tea" },
    { x: 690, y: 72, w: 168, h: 92, kind: "house" },
    { x: 1368, y: 78, w: 188, h: 102, kind: "shop" },
    { x: 96, y: 900, w: 168, h: 118, kind: "shed" },
    { x: 392, y: 930, w: 128, h: 78, kind: "steam" },
    { x: 1420, y: 888, w: 156, h: 112, kind: "house" }
  ];

  var BOATS = [
    { x: 420, y: 470, w: 118, h: 42, hue: "#6a3a28" },
    { x: 760, y: 560, w: 132, h: 46, hue: "#4a3048" },
    { x: 1088, y: 488, w: 124, h: 40, hue: "#5a4030" },
    { x: 620, y: 620, w: 108, h: 38, hue: "#3a4a40" }
  ];

  var LANTERNS = [];
  var POSTS = [];

  var keys = Object.create(null);
  var stick = { x: 0, y: 0, active: false, pid: null };
  var view = { w: 800, h: 450, dpr: 1 };
  var cam = { x: 300, y: 240, zoom: 1 };
  var state = null;
  var lastTs = 0;
  var attract = true;
  var wantTouch = false;
  var bubble = { t: 0, zh: "", en: "" };
  var interactLatch = false;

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

  function inRect(x, y, r, rx, ry, rw, rh) {
    var nx = clamp(x, rx, rx + rw);
    var ny = clamp(y, ry, ry + rh);
    return dist(x, y, nx, ny) < r;
  }

  function onNorthQuay(x, y) {
    return x >= 54 && x <= 1626 && y >= 72 && y <= 392;
  }

  function onSouthQuay(x, y) {
    return x >= 54 && x <= 1626 && y >= 728 && y <= 1048;
  }

  function onWestBridge(x, y) {
    return x >= 188 && x <= 312 && y >= 360 && y <= 760;
  }

  function onEastBridge(x, y) {
    return x >= 1248 && x <= 1388 && y >= 360 && y <= 760;
  }

  function onPier(x, y) {
    if (x >= 500 && x <= 572 && y >= 360 && y <= 448) return true;
    if (x >= 980 && x <= 1056 && y >= 672 && y <= 760) return true;
    return false;
  }

  function walkable(x, y, r) {
    var i, b;
    r = r || PLAYER_R;
    if (x < 48 + r || y < 56 + r || x > WORLD_W - 48 - r || y > WORLD_H - 52 - r) return false;
    if (!(onNorthQuay(x, y) || onSouthQuay(x, y) || onWestBridge(x, y) || onEastBridge(x, y) || onPier(x, y))) {
      return false;
    }
    for (i = 0; i < BUILDINGS.length; i++) {
      b = BUILDINGS[i];
      if (inRect(x, y, r, b.x, b.y, b.w, b.h)) return false;
    }
    return true;
  }

  function tryMove(p, nx, ny) {
    if (walkable(nx, ny, PLAYER_R)) {
      p.x = nx;
      p.y = ny;
      return;
    }
    if (walkable(nx, p.y, PLAYER_R)) p.x = nx;
    else if (walkable(p.x, ny, PLAYER_R)) p.y = ny;
  }

  function buildDecor() {
    var i, x;
    LANTERNS = [];
    POSTS = [];
    for (i = 0; i < 11; i++) {
      x = 120 + i * 140;
      LANTERNS.push({ x: x, y: 86, sway: i * 0.7, north: true });
      POSTS.push({ x: x, y: 92 });
      LANTERNS.push({ x: x + 40, y: 1028, sway: i * 0.9 + 1, north: false });
    }
    LANTERNS.push({ x: 250, y: 430, sway: 0.4, north: true });
    LANTERNS.push({ x: 250, y: 690, sway: 1.2, north: false });
    LANTERNS.push({ x: 1318, y: 430, sway: 0.8, north: true });
    LANTERNS.push({ x: 1318, y: 690, sway: 1.6, north: false });
  }

  function freshState() {
    return {
      running: false,
      paused: false,
      over: false,
      time: 0,
      dusk: DUSK_SECONDS,
      score: 0,
      sniffs: 0,
      greets: 0,
      loopDone: false,
      homeDone: false,
      player: { x: 312, y: 248, vx: 0, vy: 0, face: 1, bob: 0 },
      scents: SCENTS.map(function (s) {
        return { id: s.id, x: s.x, y: s.y, zh: s.zh, en: s.en, noteZh: s.noteZh, noteEn: s.noteEn, done: false };
      }),
      npcs: NPCS.map(function (n) {
        return {
          id: n.id, x: n.x, y: n.y, zh: n.zh, en: n.en,
          jobZh: n.jobZh, jobEn: n.jobEn, lineZh: n.lineZh, lineEn: n.lineEn,
          color: n.color, done: false, bob: Math.random() * 6
        };
      }),
      log: []
    };
  }

  function loadBest() {
    var n = 0;
    try { n = Number(localStorage.getItem(BEST_KEY) || 0); } catch (e) { n = 0; }
    if (!n) ui.best.textContent = "最佳暖意 Best cozy —";
    else ui.best.textContent = "最佳暖意 Best cozy " + n;
  }

  function saveBest(score) {
    var n = 0;
    try { n = Number(localStorage.getItem(BEST_KEY) || 0); } catch (e) { n = 0; }
    if (score > n) {
      try { localStorage.setItem(BEST_KEY, String(score)); } catch (e) {}
    }
    loadBest();
  }

  function logEvent(zh, en) {
    state.log.unshift({ zh: zh, en: en });
    if (state.log.length > 8) state.log.pop();
    renderLog();
  }

  function renderLog() {
    var html = "";
    var i;
    if (!state) {
      ui.logList.textContent = "";
      return;
    }
    for (i = 0; i < state.log.length; i++) {
      html += "<li>" + state.log[i].zh + " · " + state.log[i].en + "</li>";
    }
    ui.logList.innerHTML = html;
  }

  function speak(zh, en) {
    bubble.t = 3.2;
    bubble.zh = zh;
    bubble.en = en;
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function duskLevel(sec) {
    return clamp(Math.round((sec / DUSK_SECONDS) * 20), 0, 20);
  }

  function nearestTarget() {
    var p = state.player;
    var i, d, best = null, bestD = INTERACT_R;
    for (i = 0; i < state.scents.length; i++) {
      if (state.scents[i].done) continue;
      d = dist(p.x, p.y, state.scents[i].x, state.scents[i].y);
      if (d < bestD) {
        bestD = d;
        best = { kind: "scent", item: state.scents[i] };
      }
    }
    for (i = 0; i < state.npcs.length; i++) {
      if (state.npcs[i].done) continue;
      d = dist(p.x, p.y, state.npcs[i].x, state.npcs[i].y);
      if (d < bestD) {
        bestD = d;
        best = { kind: "npc", item: state.npcs[i] };
      }
    }
    if (dist(p.x, p.y, 210, 230) < HOME_R && (state.loopDone || state.sniffs === 6)) {
      if (!best || dist(p.x, p.y, 210, 230) < bestD) {
        best = { kind: "home" };
      }
    }
    return best;
  }

  function scentLoopDone() {
    return state.sniffs >= 6;
  }

  function fullQuestDone() {
    return state.sniffs >= 6 && state.greets >= 3;
  }

  function addScore(n) {
    state.score += n;
  }

  function doInteract(target) {
    var item;
    if (!state.running || state.paused || state.over || attract) return;
    target = target || nearestTarget();
    if (!target) {
      speak("风里没有新味道。", "No new scent on this breeze.");
      return;
    }
    if (target.kind === "scent") {
      item = target.item;
      if (item.done) {
        speak(item.zh + "已经闻过。", item.en + " already sniffed.");
        return;
      }
      item.done = true;
      state.sniffs += 1;
      addScore(14);
      speak(item.noteZh, item.noteEn);
      logEvent("嗅到" + item.zh, "Sniffed " + item.en);
      if (scentLoopDone()) {
        state.loopDone = true;
        addScore(28);
        logEvent("香迹一圈走完。", "Scent loop complete.");
        speak("六处香都齐了。可以回茶摊，也可以再去问好。", "The scent loop is done. Return to the stall, or greet the quay folk.");
      }
    } else if (target.kind === "npc") {
      item = target.item;
      if (item.done) {
        speak(item.zh + "笑着点头。", item.en + " nods with a smile.");
        return;
      }
      item.done = true;
      state.greets += 1;
      addScore(18);
      speak(item.lineZh, item.lineEn);
      logEvent("向" + item.zh + "问好", "Greeted " + item.en);
    } else if (target.kind === "home") {
      finishRun("home");
    }
  }

  function clickWorld(wx, wy) {
    var i, d, best = null, bestD = 56;
    if (!state.running || state.paused || state.over) return;
    for (i = 0; i < state.scents.length; i++) {
      d = dist(wx, wy, state.scents[i].x, state.scents[i].y);
      if (d < bestD) {
        bestD = d;
        best = { kind: "scent", item: state.scents[i] };
      }
    }
    for (i = 0; i < state.npcs.length; i++) {
      d = dist(wx, wy, state.npcs[i].x, state.npcs[i].y);
      if (d < bestD) {
        bestD = d;
        best = { kind: "npc", item: state.npcs[i] };
      }
    }
    if (dist(wx, wy, 210, 230) < 48) best = { kind: "home" };
    if (!best) {
      doInteract(nearestTarget());
      return;
    }
    if (best.kind === "home") {
      if (dist(state.player.x, state.player.y, 210, 230) < HOME_R) doInteract(best);
      else speak("再走近茶摊一些。", "Step a little closer to the tea stall.");
      return;
    }
    if (dist(state.player.x, state.player.y, best.item.x, best.item.y) <= INTERACT_R + 8) {
      doInteract(best);
    } else {
      speak("走近一点再互动。", "Move closer to interact.");
    }
  }

  function finishRun(reason) {
    var duskBonus, titleZh, titleEn, bodyZh, bodyEn, eye;
    if (state.over) return;
    state.over = true;
    state.running = false;
    duskBonus = Math.round(Math.max(0, state.dusk) * 0.15);
    addScore(duskBonus);
    if (reason === "home") {
      addScore(24);
      state.homeDone = true;
    }
    if (fullQuestDone() && reason === "home") {
      eye = "满埠灯起 · Full lanterns";
      titleZh = "茶烟迎柚糕";
      titleEn = "Tea steam welcomes You-Gao home.";
      bodyZh = "六处香迹、三位埠上人，都在这一晚记下了。茶摊还亮着。";
      bodyEn = "Six scents and three neighbors fit into one dusk. The tea stall is still lit.";
    } else if (state.loopDone) {
      eye = "香圈完成 · Scent loop";
      titleZh = "香迹走完了";
      titleEn = "The scent loop is complete.";
      bodyZh = "运河把味道串成一圈。问好或回摊，都还来得及写进暖意。";
      bodyEn = "The canal strung the scents into a loop. Greets and a homecoming still warm the score.";
    } else {
      eye = "灯起 · Lanterns on";
      titleZh = "暮色把灯点亮";
      titleEn = "Dusk lights the paper lanterns.";
      bodyZh = "没有催促。柚糕把没走完的路留给下一晚，埠上仍是温柔的。";
      bodyEn = "No scolding. You-Gao leaves the rest of the quay for another evening.";
    }
    saveBest(state.score);
    ui.resultEye.textContent = eye;
    ui.resultTitle.textContent = titleZh;
    ui.resultText.textContent = titleEn + " " + bodyZh + " " + bodyEn;
    ui.resultStats.textContent = "香迹 Scents " + state.sniffs + "/6 · 问好 Greets " + state.greets + "/3 · 暖意 Cozy " + state.score;
    hide(ui.pause);
    hide(ui.help);
    hide(ui.touch);
    hide(ui.hint);
    show(ui.result);
    hudSync();
  }

  function hudSync() {
    var target, goal;
    if (!state) return;
    ui.scent.textContent = state.sniffs + " / 6";
    ui.greet.textContent = state.greets + " / 3";
    ui.score.textContent = String(state.score);
    ui.dusk.textContent = formatTime(state.dusk);
    ui.duskMeter.setAttribute("data-level", String(duskLevel(state.dusk)));
    if (state.loopDone && state.greets < 3) {
      goal = "香圈已成。可回茶摊，或继续问好三位埠上人。Scent loop done. Return to the stall or greet the three neighbors.";
    } else if (fullQuestDone()) {
      goal = "回到茶摊收一晚，或等灯自己亮起。Return to the tea stall, or let the lanterns close the dusk.";
    } else {
      goal = "沿石埠走：嗅六处香迹，向茶姨、橹伯、灯妹问好。Walk the quay, sniff six scents, greet Aunt Cha, Uncle Lu, and Lantern Mei.";
    }
    ui.goal.textContent = goal;
    target = nearestTarget();
    if (target && state.running && !state.paused && !state.over) {
      if (target.kind === "scent") ui.hint.textContent = "E / 点击 嗅 " + target.item.zh + " · Sniff " + target.item.en;
      else if (target.kind === "npc") ui.hint.textContent = "E / 点击 向" + target.item.zh + "问好 · Greet " + target.item.en;
      else ui.hint.textContent = "E / 点击 回茶摊 · Return to the tea stall";
      show(ui.hint);
    } else {
      hide(ui.hint);
    }
  }

  function inputVec() {
    var x = 0;
    var y = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    if (stick.active) {
      x += stick.x;
      y += stick.y;
    }
    var m = Math.sqrt(x * x + y * y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    return { x: x, y: y };
  }

  function updatePlay(dt) {
    var p = state.player;
    var v, i, n;
    if (state.paused || state.over || !state.running) return;
    if (!ui.help.classList.contains("is-hidden")) return;
    state.time += dt;
    state.dusk -= dt;
    v = inputVec();
    p.vx = v.x * SPEED;
    p.vy = v.y * SPEED;
    if (v.x || v.y) {
      p.bob += dt * 14;
      if (v.x) p.face = v.x > 0 ? 1 : -1;
      tryMove(p, p.x + p.vx * dt, p.y + p.vy * dt);
    } else {
      p.bob += dt * 3;
    }
    for (i = 0; i < state.npcs.length; i++) {
      n = state.npcs[i];
      n.bob += dt * 2.2;
    }
    if (bubble.t > 0) bubble.t -= dt;
    if (state.dusk <= 0) {
      state.dusk = 0;
      if (state.loopDone) finishRun("loop");
      else finishRun("dusk");
    }
    cam.x = lerp(cam.x, p.x, 1 - Math.pow(0.001, dt));
    cam.y = lerp(cam.y, p.y, 1 - Math.pow(0.001, dt));
    clampCam();
  }

  function updateAttract(dt, ts) {
    var i;
    state.time += dt;
    for (i = 0; i < state.npcs.length; i++) state.npcs[i].bob += dt * 2;
    cam.zoom = fitZoom() * 0.92;
    cam.x = 780 + Math.sin(ts / 7000) * 180;
    cam.y = 520 + Math.cos(ts / 9000) * 80;
    clampCam();
  }

  function worldToScreen(x, y) {
    return {
      x: (x - cam.x) * cam.zoom + view.w / 2,
      y: (y - cam.y) * cam.zoom + view.h / 2
    };
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - view.w / 2) / cam.zoom + cam.x,
      y: (sy - view.h / 2) / cam.zoom + cam.y
    };
  }

  function fitZoom() {
    return clamp(Math.min(view.w / 980, view.h / 680), 0.62, 1.35);
  }

  function clampCam() {
    var hw = view.w / (2 * cam.zoom);
    var hh = view.h / (2 * cam.zoom);
    if (hw * 2 >= WORLD_W) cam.x = WORLD_W / 2;
    else cam.x = clamp(cam.x, hw - 40, WORLD_W - hw + 40);
    if (hh * 2 >= WORLD_H) cam.y = WORLD_H / 2;
    else cam.y = clamp(cam.y, hh - 40, WORLD_H - hh + 40);
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, view.h);
    var t = state ? 1 - state.dusk / DUSK_SECONDS : 0.2;
    g.addColorStop(0, lerpColor("#3a2a58", "#121428", t));
    g.addColorStop(0.45, lerpColor("#c46a48", "#3a2a58", t));
    g.addColorStop(1, lerpColor("#2a4a52", "#142430", t));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  function lerpColor(a, b, t) {
    var pa = hex(a);
    var pb = hex(b);
    t = clamp(t, 0, 1);
    return "rgb(" + Math.round(lerp(pa[0], pb[0], t)) + "," + Math.round(lerp(pa[1], pb[1], t)) + "," + Math.round(lerp(pa[2], pb[2], t)) + ")";
  }

  function hex(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }

  function fillWorldRect(x, y, w, h, color) {
    var p = worldToScreen(x, y);
    ctx.fillStyle = color;
    ctx.fillRect(p.x, p.y, w * cam.zoom, h * cam.zoom);
  }

  function drawCanal(t) {
    var y, x, p, wave;
    fillWorldRect(0, 392, WORLD_W, 336, "#1a4654");
    fillWorldRect(0, 430, WORLD_W, 250, "#163c4c");
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = "#8ec8c4";
    ctx.lineWidth = 1.2 * cam.zoom;
    for (y = 420; y < 710; y += 18) {
      ctx.beginPath();
      for (x = 0; x <= WORLD_W; x += 16) {
        wave = Math.sin(x * 0.03 + t * 1.6 + y * 0.04) * 3;
        p = worldToScreen(x, y + wave);
        if (x === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawQuayBand(y0, y1) {
    var x, y, p, shade;
    fillWorldRect(0, y0, WORLD_W, y1 - y0, "#7d7164");
    for (y = y0; y < y1; y += 28) {
      for (x = ((y / 28) % 2) * 18; x < WORLD_W; x += 36) {
        shade = ((x + y) % 72 === 0) ? "#8d8172" : "#74685c";
        fillWorldRect(x, y, 34, 26, shade);
      }
    }
    fillWorldRect(0, y0, WORLD_W, 8, "#5c5348");
    fillWorldRect(0, y1 - 8, WORLD_W, 8, "#5a5148");
    p = worldToScreen(0, y0);
  }

  function drawBridge(x, w) {
    var i;
    fillWorldRect(x, 368, w, 384, "#6e6256");
    fillWorldRect(x + 8, 376, w - 16, 368, "#8a7b6c");
    for (i = 0; i < 8; i++) {
      fillWorldRect(x + 10, 392 + i * 44, w - 20, 6, "#5c5146");
    }
    fillWorldRect(x - 6, 368, 10, 384, "#4a4038");
    fillWorldRect(x + w - 4, 368, 10, 384, "#4a4038");
  }

  function drawPier(x, y, w, h) {
    fillWorldRect(x, y, w, h, "#6a4a32");
    fillWorldRect(x + 4, y + 4, w - 8, h - 8, "#8a6240");
  }

  function drawBuilding(b) {
    var p = worldToScreen(b.x, b.y);
    var z = cam.zoom;
    ctx.fillStyle = "rgba(12,10,18,0.28)";
    ctx.fillRect(p.x + 8 * z, p.y + 10 * z, b.w * z, b.h * z);
    if (b.kind === "tea") {
      ctx.fillStyle = "#6a3a28";
      ctx.fillRect(p.x, p.y, b.w * z, b.h * z);
      ctx.fillStyle = "#8a4a30";
      ctx.fillRect(p.x, p.y + b.h * z * 0.55, b.w * z, b.h * z * 0.45);
      ctx.fillStyle = "#e39a3a";
      ctx.fillRect(p.x + 16 * z, p.y + 18 * z, 48 * z, 28 * z);
      ctx.fillStyle = "#f4e6cc";
      ctx.font = Math.max(10, 13 * z) + "px serif";
      ctx.fillText("茶", p.x + 28 * z, p.y + 38 * z);
      ctx.fillStyle = "#c44a32";
      ctx.beginPath();
      ctx.moveTo(p.x - 8 * z, p.y + 8 * z);
      ctx.lineTo(p.x + b.w * z * 0.5, p.y - 22 * z);
      ctx.lineTo(p.x + b.w * z + 8 * z, p.y + 8 * z);
      ctx.fill();
    } else if (b.kind === "steam") {
      ctx.fillStyle = "#5a4030";
      ctx.fillRect(p.x, p.y, b.w * z, b.h * z);
      ctx.fillStyle = "#d8c7a6";
      ctx.fillRect(p.x + 18 * z, p.y + 16 * z, 36 * z, 28 * z);
      ctx.fillStyle = "rgba(244,230,204,0.45)";
      ctx.beginPath();
      ctx.ellipse(p.x + 36 * z, p.y + 8 * z, 10 * z, 16 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = b.kind === "shop" ? "#4a3858" : "#3e4a46";
      ctx.fillRect(p.x, p.y, b.w * z, b.h * z);
      ctx.fillStyle = b.kind === "shed" ? "#2e3834" : "#2c2438";
      ctx.fillRect(p.x, p.y + b.h * z * 0.62, b.w * z, b.h * z * 0.38);
      ctx.fillStyle = "#e39a3a";
      ctx.fillRect(p.x + 18 * z, p.y + 22 * z, 22 * z, 18 * z);
      ctx.fillRect(p.x + 52 * z, p.y + 22 * z, 22 * z, 18 * z);
    }
  }

  function drawBoat(b, t) {
    var bob = Math.sin(t * 1.4 + b.x * 0.01) * 3;
    var p = worldToScreen(b.x, b.y + bob);
    var z = cam.zoom;
    ctx.fillStyle = "rgba(8,16,20,0.3)";
    ctx.beginPath();
    ctx.ellipse(p.x + b.w * z * 0.5, p.y + b.h * z * 0.7, b.w * z * 0.48, 8 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.hue;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + b.h * z * 0.45);
    ctx.lineTo(p.x + 16 * z, p.y);
    ctx.lineTo(p.x + (b.w - 16) * z, p.y);
    ctx.lineTo(p.x + b.w * z, p.y + b.h * z * 0.45);
    ctx.lineTo(p.x + (b.w - 18) * z, p.y + b.h * z);
    ctx.lineTo(p.x + 18 * z, p.y + b.h * z);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d8c7a6";
    ctx.fillRect(p.x + b.w * z * 0.38, p.y - 18 * z, 5 * z, 22 * z);
    ctx.fillStyle = "#c44a32";
    ctx.beginPath();
    ctx.moveTo(p.x + b.w * z * 0.4, p.y - 18 * z);
    ctx.lineTo(p.x + b.w * z * 0.62, p.y - 4 * z);
    ctx.lineTo(p.x + b.w * z * 0.4, p.y + 4 * z);
    ctx.fill();
  }

  function drawLantern(L, t, duskT) {
    var sway = Math.sin(t * 1.7 + L.sway) * 5;
    var p = worldToScreen(L.x + sway, L.y);
    var z = cam.zoom;
    var glow = 10 + duskT * 16;
    ctx.strokeStyle = "#3a2a22";
    ctx.lineWidth = 1.4 * z;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 16 * z);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = "rgba(227,154,58," + (0.18 + duskT * 0.28) + ")";
    ctx.beginPath();
    ctx.arc(p.x, p.y + 10 * z, glow * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c44a32";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10 * z, 8 * z, 11 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e39a3a";
    ctx.fillRect(p.x - 5 * z, p.y + 2 * z, 10 * z, 3 * z);
    ctx.fillStyle = "#f4e6cc";
    ctx.fillRect(p.x - 1.2 * z, p.y + 18 * z, 2.4 * z, 6 * z);
  }

  function drawScent(s, t) {
    var p = worldToScreen(s.x, s.y);
    var z = cam.zoom;
    var pulse = 1 + Math.sin(t * 3 + s.x) * 0.08;
    ctx.save();
    if (!s.done) {
      ctx.fillStyle = "rgba(227,154,58,0.22)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22 * z * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    if (s.id === "tea") {
      ctx.fillStyle = "#8a4a30";
      ctx.fillRect(p.x - 8 * z, p.y - 4 * z, 16 * z, 12 * z);
      ctx.fillStyle = "rgba(244,230,204,0.7)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 12 * z, 5 * z, 8 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.id === "rope") {
      ctx.strokeStyle = "#cbb89a";
      ctx.lineWidth = 3 * z;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 * z, 0.2, Math.PI * 1.6);
      ctx.stroke();
    } else if (s.id === "fish") {
      ctx.fillStyle = "#8a6240";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 14 * z, 9 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6aa0a0";
      ctx.beginPath();
      ctx.ellipse(p.x - 2 * z, p.y, 7 * z, 3 * z, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.id === "lotus") {
      ctx.fillStyle = "#3f6b58";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4 * z, 14 * z, 6 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8b0c0";
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2 * z, 6 * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.id === "bun") {
      ctx.fillStyle = "#d8c7a6";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9 * z, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#e39a3a";
      ctx.beginPath();
      ctx.arc(p.x - 4 * z, p.y, 4 * z, 0, Math.PI * 2);
      ctx.arc(p.x + 4 * z, p.y + 2 * z, 3.5 * z, 0, Math.PI * 2);
      ctx.fill();
    }
    if (s.done) {
      ctx.fillStyle = "rgba(63,107,88,0.9)";
      ctx.beginPath();
      ctx.arc(p.x + 10 * z, p.y - 10 * z, 5 * z, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPerson(n) {
    var p = worldToScreen(n.x, n.y + Math.sin(n.bob) * 1.5);
    var z = cam.zoom;
    ctx.fillStyle = "rgba(10,8,16,0.28)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 16 * z, 12 * z, 5 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = n.color;
    ctx.fillRect(p.x - 8 * z, p.y - 2 * z, 16 * z, 18 * z);
    ctx.fillStyle = "#f0d2b0";
    ctx.beginPath();
    ctx.arc(p.x, p.y - 10 * z, 8 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2018";
    ctx.fillRect(p.x - 8 * z, p.y - 16 * z, 16 * z, 6 * z);
    if (n.done) {
      ctx.fillStyle = "#e39a3a";
      ctx.beginPath();
      ctx.arc(p.x + 10 * z, p.y - 16 * z, 4 * z, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#f4e6cc";
    ctx.font = Math.max(10, 11 * z) + "px serif";
    ctx.textAlign = "center";
    ctx.fillText(n.zh, p.x, p.y - 24 * z);
    ctx.textAlign = "left";
  }

  function drawCat(p, t, idle) {
    var bob = Math.sin(p.bob) * (idle ? 1.2 : 2.4);
    var s = worldToScreen(p.x, p.y + bob);
    var z = cam.zoom;
    var face = p.face || 1;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(face, 1);
    ctx.fillStyle = "rgba(10,8,16,0.3)";
    ctx.beginPath();
    ctx.ellipse(0, 14 * z, 16 * z, 6 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c46a28";
    ctx.lineWidth = 5 * z;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-12 * z, 2 * z);
    ctx.quadraticCurveTo(-26 * z, -8 * z + Math.sin(t * 4) * 4 * z, -18 * z, -18 * z);
    ctx.stroke();
    ctx.fillStyle = "#e0893a";
    ctx.beginPath();
    ctx.ellipse(0, 2 * z, 16 * z, 11 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f0d2a8";
    ctx.beginPath();
    ctx.ellipse(2 * z, 6 * z, 8 * z, 6 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b45a22";
    ctx.lineWidth = 1.6 * z;
    ctx.beginPath();
    ctx.moveTo(-8 * z, -2 * z);
    ctx.lineTo(-2 * z, 4 * z);
    ctx.moveTo(-4 * z, -4 * z);
    ctx.lineTo(2 * z, 3 * z);
    ctx.moveTo(2 * z, -3 * z);
    ctx.lineTo(7 * z, 3 * z);
    ctx.stroke();
    ctx.fillStyle = "#e0893a";
    ctx.beginPath();
    ctx.arc(10 * z, -6 * z, 10 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e0893a";
    ctx.beginPath();
    ctx.moveTo(4 * z, -12 * z);
    ctx.lineTo(7 * z, -24 * z);
    ctx.lineTo(12 * z, -12 * z);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12 * z, -13 * z);
    ctx.lineTo(18 * z, -23 * z);
    ctx.lineTo(20 * z, -10 * z);
    ctx.fill();
    ctx.fillStyle = "#f0d2a8";
    ctx.beginPath();
    ctx.moveTo(6 * z, -13 * z);
    ctx.lineTo(8 * z, -20 * z);
    ctx.lineTo(11 * z, -13 * z);
    ctx.fill();
    ctx.fillStyle = "#2a2018";
    ctx.beginPath();
    ctx.arc(8 * z, -7 * z, 1.6 * z, 0, Math.PI * 2);
    ctx.arc(14 * z, -7 * z, 1.6 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c45a3a";
    ctx.beginPath();
    ctx.arc(12 * z, -3 * z, 1.5 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBubble() {
    var p, z, w;
    if (!bubble.t || !state) return;
    p = worldToScreen(state.player.x, state.player.y - 42);
    z = cam.zoom;
    ctx.font = Math.max(12, 13 * z) + "px serif";
    w = Math.max(ctx.measureText(bubble.zh).width, ctx.measureText(bubble.en).width) + 18;
    p.x = clamp(p.x, w / 2 + 8, view.w - w / 2 - 8);
    p.y = clamp(p.y, 52, view.h - 12);
    ctx.fillStyle = "rgba(22,16,36,0.9)";
    ctx.strokeStyle = "rgba(227,154,58,0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(p.x - w / 2, p.y - 34, w, 40);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f4e6cc";
    ctx.textAlign = "center";
    ctx.fillText(bubble.zh, p.x, p.y - 18);
    ctx.fillStyle = "#d8c7a6";
    ctx.font = Math.max(10, 11 * z) + "px serif";
    ctx.fillText(bubble.en, p.x, p.y - 4);
    ctx.textAlign = "left";
  }

  function drawHomeMark() {
    var p = worldToScreen(210, 230);
    var z = cam.zoom;
    if (!state || (!state.loopDone && state.sniffs < 6)) return;
    ctx.strokeStyle = "rgba(227,154,58,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 28 * z, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawWorld(t) {
    var duskT = state ? 1 - state.dusk / DUSK_SECONDS : 0.25;
    var i;
    drawSky();
    ctx.save();
    drawCanal(t);
    drawQuayBand(64, 392);
    drawQuayBand(728, 1064);
    drawBridge(188, 124);
    drawBridge(1248, 140);
    drawPier(500, 360, 72, 88);
    drawPier(980, 672, 76, 88);
    for (i = 0; i < BOATS.length; i++) drawBoat(BOATS[i], t);
    for (i = 0; i < BUILDINGS.length; i++) drawBuilding(BUILDINGS[i]);
    if (state) {
      for (i = 0; i < state.scents.length; i++) drawScent(state.scents[i], t);
      for (i = 0; i < state.npcs.length; i++) drawPerson(state.npcs[i]);
      drawHomeMark();
      drawCat(state.player, t, attract || !(state.player.vx || state.player.vy));
      drawBubble();
    }
    for (i = 0; i < LANTERNS.length; i++) drawLantern(LANTERNS[i], t, duskT);
    ctx.restore();
    ctx.fillStyle = "rgba(18,14,40," + (0.06 + duskT * 0.28) + ")";
    ctx.fillRect(0, 0, view.w, view.h);
  }

  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = canvas.clientWidth || window.innerWidth;
    view.h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(view.w * view.dpr);
    canvas.height = Math.floor(view.h * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    cam.zoom = attract ? fitZoom() * 0.92 : fitZoom();
    clampCam();
  }

  function setTouchVisible(on) {
    if (on && wantTouch) show(ui.touch);
    else hide(ui.touch);
  }

  function startGame() {
    attract = false;
    state = freshState();
    state.running = true;
    bubble.t = 0;
    cam.zoom = fitZoom();
    cam.x = state.player.x;
    cam.y = state.player.y;
    hide(ui.title);
    hide(ui.help);
    hide(ui.result);
    hide(ui.pause);
    show(ui.hud);
    setTouchVisible(true);
    logEvent("柚糕踏上灯码头。", "You-Gao steps onto Lantern Quay.");
    speak("先闻闻茶烟吧。", "Start with the tea steam.");
    hudSync();
    canvas.focus();
  }

  function goTitle() {
    attract = true;
    state = freshState();
    hide(ui.hud);
    hide(ui.pause);
    hide(ui.result);
    hide(ui.help);
    hide(ui.touch);
    hide(ui.hint);
    show(ui.title);
    loadBest();
  }

  function togglePause() {
    if (!state || !state.running || state.over || attract) return;
    state.paused = !state.paused;
    if (state.paused) {
      show(ui.pause);
      hide(ui.touch);
    } else {
      hide(ui.pause);
      setTouchVisible(true);
      canvas.focus();
    }
  }

  function updateKnob() {
    var ax = stick.x;
    var ay = stick.y;
    var ns = ay < -0.4 ? "n" : ay > 0.4 ? "s" : "";
    var ew = ax < -0.4 ? "w" : ax > 0.4 ? "e" : "";
    ui.moveKnob.className = "knob";
    if (!stick.active) return;
    if (ns || ew) ui.moveKnob.classList.add("k-" + ns + ew);
  }

  function onPad(ev, down) {
    var rect = ui.movePad.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var dx = ev.clientX - cx;
    var dy = ev.clientY - cy;
    var m = Math.sqrt(dx * dx + dy * dy) || 1;
    var max = rect.width * 0.38;
    if (m > max) {
      dx = (dx / m) * max;
      dy = (dy / m) * max;
    }
    stick.x = dx / max;
    stick.y = dy / max;
    stick.active = down;
    if (!down) {
      stick.x = 0;
      stick.y = 0;
      stick.pid = null;
    }
    updateKnob();
  }

  function enableTouch() {
    if (wantTouch) return;
    wantTouch = true;
    if (state && state.running && !state.paused && !state.over) show(ui.touch);
  }

  function bind() {
    document.getElementById("startBtn").addEventListener("click", startGame);
    document.getElementById("helpBtn").addEventListener("click", function () {
      show(ui.help);
      hide(ui.touch);
    });
    document.getElementById("helpCloseBtn").addEventListener("click", function () {
      hide(ui.help);
      if (state && state.running && !state.paused && !state.over) setTouchVisible(true);
    });
    document.getElementById("resumeBtn").addEventListener("click", function () {
      if (state) state.paused = false;
      hide(ui.pause);
      setTouchVisible(true);
    });
    document.getElementById("quitBtn").addEventListener("click", goTitle);
    document.getElementById("restartBtn").addEventListener("click", startGame);
    document.getElementById("hudRestartBtn").addEventListener("click", startGame);
    document.getElementById("pauseBtn").addEventListener("click", togglePause);
    document.getElementById("interactBtn").addEventListener("click", function () { doInteract(); });
    document.getElementById("touchActBtn").addEventListener("click", function () { doInteract(); });

    canvas.addEventListener("pointerdown", function (ev) {
      var rect, w;
      if (attract || !state || !state.running || state.paused || state.over) return;
      if (ev.pointerType === "touch") enableTouch();
      rect = canvas.getBoundingClientRect();
      w = screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top);
      clickWorld(w.x, w.y);
    });

    ui.movePad.addEventListener("pointerdown", function (ev) {
      enableTouch();
      stick.pid = ev.pointerId;
      ui.movePad.setPointerCapture(ev.pointerId);
      onPad(ev, true);
    });
    ui.movePad.addEventListener("pointermove", function (ev) {
      if (!stick.active || ev.pointerId !== stick.pid) return;
      onPad(ev, true);
    });
    ui.movePad.addEventListener("pointerup", function (ev) {
      if (ev.pointerId !== stick.pid) return;
      onPad(ev, false);
    });
    ui.movePad.addEventListener("pointercancel", function (ev) {
      if (ev.pointerId !== stick.pid) return;
      onPad(ev, false);
    });

    window.addEventListener("resize", resize);
    window.addEventListener("keydown", function (ev) {
      keys[ev.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(ev.code) >= 0) ev.preventDefault();
      if (ev.code === "KeyP" || ev.code === "Escape") {
        if (!ui.help.classList.contains("is-hidden")) hide(ui.help);
        else togglePause();
      } else if (ev.code === "KeyE" || ev.code === "Enter") {
        if (!interactLatch) {
          interactLatch = true;
          doInteract();
        }
      } else if ((ev.code === "KeyR") && state && state.over) {
        startGame();
      }
    });
    window.addEventListener("keyup", function (ev) {
      keys[ev.code] = false;
      if (ev.code === "KeyE" || ev.code === "Enter") interactLatch = false;
    });
    window.addEventListener("blur", function () {
      keys = Object.create(null);
      stick.active = false;
      stick.x = 0;
      stick.y = 0;
      updateKnob();
      if (state && state.running && !state.over) {
        state.paused = true;
        show(ui.pause);
        hide(ui.touch);
      }
    });
    window.addEventListener("touchstart", enableTouch, { passive: true });
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) enableTouch();
  }

  function loop(ts) {
    var dt;
    if (!lastTs) lastTs = ts;
    dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (attract) updateAttract(dt, ts);
    else {
      updatePlay(dt);
      hudSync();
    }
    drawWorld(ts / 1000);
    requestAnimationFrame(loop);
  }

  buildDecor();
  state = freshState();
  resize();
  loadBest();
  bind();
  requestAnimationFrame(loop);
})();
