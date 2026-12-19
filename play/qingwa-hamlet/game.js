(function () {
  "use strict";

  var WORLD_W = 1680;
  var WORLD_H = 1120;
  var DUSK_SECONDS = 165;
  var SPEED = 214;
  var PLAYER_R = 14;
  var INTERACT_R = 112;
  var GATE_R = 100;
  var BEST_KEY = "qingwa-hamlet-best";
  var GATE_X = 180;
  var GATE_Y = 148;
  var WELL_X = 640;
  var WELL_Y = 498;
  var LAMP_X = 672;
  var LAMP_Y = 472;

  var canvas = document.getElementById("world");
  var ctx = canvas.getContext("2d");

  var ui = {
    hud: document.getElementById("hud"),
    title: document.getElementById("title"),
    help: document.getElementById("help"),
    pause: document.getElementById("pause"),
    result: document.getElementById("result"),
    touch: document.getElementById("touch"),
    letters: document.getElementById("letterValue"),
    greets: document.getElementById("greetValue"),
    lantern: document.getElementById("lanternValue"),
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

  var PATHS = [
    { x: 48, y: 56, w: 270, h: 230 },
    { x: 170, y: 148, w: 790, h: 128 },
    { x: 48, y: 248, w: 196, h: 370 },
    { x: 168, y: 392, w: 230, h: 140 },
    { x: 170, y: 518, w: 250, h: 118 },
    { x: 372, y: 248, w: 568, h: 438 },
    { x: 850, y: 268, w: 120, h: 150 },
    { x: 910, y: 488, w: 240, h: 108 },
    { x: 1104, y: 196, w: 512, h: 620 },
    { x: 1104, y: 700, w: 512, h: 190 },
    { x: 48, y: 790, w: 1570, h: 186 },
    { x: 48, y: 580, w: 200, h: 240 },
    { x: 410, y: 640, w: 220, h: 180 }
  ];

  var HOUSES = [
    { x: 392, y: 38, w: 152, h: 102, kind: "tile", win: 2 },
    { x: 590, y: 34, w: 164, h: 108, kind: "tile", win: 3 },
    { x: 792, y: 46, w: 138, h: 96, kind: "shop", win: 2 },
    { x: 1472, y: 214, w: 158, h: 138, kind: "mill", win: 2 },
    { x: 1348, y: 668, w: 168, h: 108, kind: "lamp", win: 3 },
    { x: 248, y: 688, w: 142, h: 96, kind: "tile", win: 2 },
    { x: 760, y: 688, w: 156, h: 98, kind: "tile", win: 2 }
  ];

  var TREES = [
    { x: 96, y: 300, s: 1.05 },
    { x: 210, y: 360, s: 0.92 },
    { x: 88, y: 470, s: 1.12 },
    { x: 250, y: 490, s: 0.86 },
    { x: 118, y: 560, s: 0.98 },
    { x: 330, y: 90, s: 0.8 },
    { x: 980, y: 90, s: 0.74 },
    { x: 1560, y: 180, s: 0.88 },
    { x: 1548, y: 760, s: 0.9 },
    { x: 1180, y: 980, s: 0.7 }
  ];

  var NPCS = [
    {
      id: "men", x: 236, y: 178, zh: "门叔", en: "Uncle Men",
      jobZh: "守里门", jobEn: "Gate keeper", letter: false,
      greetZh: "阿柚回来了。里门还开着，暮色别走太晚。",
      greetEn: "A-You is home. The gate is still open; do not linger past dusk.",
      doneZh: "门叔点头。", doneEn: "Uncle Men nods.",
      color: "#6a5340", cloth: "#3e5c60"
    },
    {
      id: "shi", x: 142, y: 428, zh: "柿秋", en: "Shi-Qiu",
      jobZh: "守柿园", jobEn: "Orchard keeper", letter: true,
      greetZh: "这封是给柿园的。柿子刚熟，信纸也香。",
      greetEn: "This letter belongs to the orchard. The persimmons just ripened, and the paper smells sweet.",
      doneZh: "柿秋把信贴在篮沿。", doneEn: "Shi-Qiu tucks the letter by the basket.",
      color: "#c46a32", cloth: "#8a4030"
    },
    {
      id: "nian", x: 1316, y: 428, zh: "碾伯", en: "Nian-Bo",
      jobZh: "守纸坊", jobEn: "Paper miller", letter: true,
      greetZh: "纸坊的信到了。溪水还在转轮，纸页正晾着。",
      greetEn: "The mill letter is here. The creek still turns the wheel, and the sheets are drying.",
      doneZh: "碾伯把信压在石碾边。", doneEn: "Nian-Bo weights the letter by the stone roller.",
      color: "#d8c8a8", cloth: "#4a5a58"
    },
    {
      id: "popo", x: 712, y: 546, zh: "石阿婆", en: "Granny Shi",
      jobZh: "守石井", jobEn: "Well keeper", letter: true,
      greetZh: "井边这封我收下。井绳还潮，灯却该亮了。",
      greetEn: "I will take the well-side letter. The rope is damp, and the lantern ought to wake.",
      doneZh: "石阿婆把信纳入袖中。", doneEn: "Granny Shi slips the letter into her sleeve.",
      color: "#c8b090", cloth: "#5a4a58"
    },
    {
      id: "chuang", x: 1268, y: 868, zh: "窗婶", en: "Aunt Chuang",
      jobZh: "点窗灯", jobEn: "Window-lamp keeper", letter: true,
      greetZh: "窗灯的信来了。暮色一深，我就把窗一扇扇点亮。",
      greetEn: "The window-lamp letter arrived. When dusk deepens I light each pane.",
      doneZh: "窗婶把信靠在暖窗边。", doneEn: "Aunt Chuang rests the letter by a warm window.",
      color: "#e0b070", cloth: "#6a3a38"
    },
    {
      id: "xi", x: 868, y: 538, zh: "溪童", en: "Creek Tong",
      jobZh: "溪边玩耍", jobEn: "Creek child", letter: false,
      greetZh: "阿柚！纸船漂到桥洞了，你看见没有？",
      greetEn: "A-You! My paper boat drifted under the bridge. Did you see it?",
      doneZh: "溪童挥了挥手。", doneEn: "Creek Tong waves.",
      color: "#f0d0a0", cloth: "#3a6a68"
    },
    {
      id: "du", x: 508, y: 884, zh: "渡娘", en: "Ferry Niang",
      jobZh: "守河埠", jobEn: "Landing keeper", letter: false,
      greetZh: "河面静了。你把信送到，今晚就算回家。",
      greetEn: "The river is quiet. Deliver the letters, and tonight you are home.",
      doneZh: "渡娘望着河灯。", doneEn: "Ferry Niang watches the river lamps.",
      color: "#c8a888", cloth: "#2f4e58"
    }
  ];

  var keys = Object.create(null);
  var stick = { x: 0, y: 0, active: false, pid: null };
  var view = { w: 800, h: 450, dpr: 1 };
  var cam = { x: 280, y: 220, zoom: 1 };
  var state = null;
  var lastTs = 0;
  var attract = true;
  var wantTouch = false;
  var bubble = { t: 0, zh: "", en: "" };
  var interactLatch = false;
  var fireflies = [];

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

  function onBridge(x, y) {
    return x >= 918 && x <= 1142 && y >= 492 && y <= 590;
  }

  function inCreek(x, y) {
    return x >= 978 && x <= 1088 && y >= 70 && y <= 1008 && !onBridge(x, y);
  }

  function inRiver(x, y) {
    return y >= 992;
  }

  function onPath(x, y, r) {
    var i, p;
    for (i = 0; i < PATHS.length; i++) {
      p = PATHS[i];
      if (x >= p.x + r && x <= p.x + p.w - r && y >= p.y + r && y <= p.y + p.h - r) {
        return true;
      }
    }
    return false;
  }

  function walkable(x, y, r) {
    var i, h;
    r = r || PLAYER_R;
    if (x < 40 + r || y < 44 + r || x > WORLD_W - 40 - r || y > WORLD_H - 36 - r) return false;
    if (!onPath(x, y, r)) return false;
    if (inCreek(x, y) || inRiver(x, y)) return false;
    if (dist(x, y, WELL_X, WELL_Y) < 30 + r) return false;
    for (i = 0; i < HOUSES.length; i++) {
      h = HOUSES[i];
      if (inRect(x, y, r, h.x, h.y, h.w, h.h)) return false;
    }
    return true;
  }

  function unstuck(p) {
    var i, ang, rad, nx, ny;
    if (walkable(p.x, p.y, PLAYER_R)) return;
    for (rad = 4; rad <= 48; rad += 4) {
      for (i = 0; i < 16; i++) {
        ang = (Math.PI * 2 * i) / 16;
        nx = p.x + Math.cos(ang) * rad;
        ny = p.y + Math.sin(ang) * rad;
        if (walkable(nx, ny, PLAYER_R)) {
          p.x = nx;
          p.y = ny;
          return;
        }
      }
    }
  }

  function tryMove(p, nx, ny) {
    unstuck(p);
    if (walkable(nx, ny, PLAYER_R)) {
      p.x = nx;
      p.y = ny;
      return;
    }
    if (walkable(nx, p.y, PLAYER_R)) p.x = nx;
    else if (walkable(p.x, ny, PLAYER_R)) p.y = ny;
  }

  function seedFlies() {
    var i;
    fireflies = [];
    for (i = 0; i < 28; i++) {
      fireflies.push({
        x: 80 + Math.random() * 1520,
        y: 80 + Math.random() * 860,
        p: Math.random() * 6.2,
        s: 0.4 + Math.random() * 0.8
      });
    }
  }

  function freshState() {
    return {
      running: false,
      paused: false,
      over: false,
      time: 0,
      dusk: DUSK_SECONDS,
      score: 0,
      letters: 0,
      greets: 0,
      lantern: false,
      lampsOn: false,
      returned: false,
      leftGate: false,
      player: { x: 180, y: 168, vx: 0, vy: 0, face: 1, bob: 0 },
      npcs: NPCS.map(function (n) {
        return {
          id: n.id, x: n.x, y: n.y, zh: n.zh, en: n.en,
          jobZh: n.jobZh, jobEn: n.jobEn, letter: n.letter,
          greetZh: n.greetZh, greetEn: n.greetEn,
          doneZh: n.doneZh, doneEn: n.doneEn,
          color: n.color, cloth: n.cloth,
          greeted: false, delivered: false,
          bob: Math.random() * 6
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
    var i;
    ui.logList.textContent = "";
    if (!state) return;
    for (i = 0; i < state.log.length; i++) {
      var li = document.createElement("li");
      li.textContent = state.log[i].zh + " · " + state.log[i].en;
      ui.logList.appendChild(li);
    }
  }

  function speak(zh, en) {
    bubble.t = 3.4;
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

  function duskAmount() {
    if (!state) return 0.35;
    return clamp(1 - state.dusk / DUSK_SECONDS, 0, 1);
  }

  function allLettersDone() {
    return state.letters >= 4;
  }

  function addScore(n) {
    state.score += n;
  }

  function considerTarget(best, cand) {
    if (!cand) return best;
    if (!best) return cand;
    if (cand.pri < best.pri) return cand;
    if (cand.pri === best.pri && cand.d < best.d) return cand;
    return best;
  }

  function nearestTarget() {
    var p = state.player;
    var i, d, npc, pri, best = null;
    for (i = 0; i < state.npcs.length; i++) {
      npc = state.npcs[i];
      d = dist(p.x, p.y, npc.x, npc.y);
      if (d >= INTERACT_R) continue;
      if (npc.letter && !npc.delivered) pri = 0;
      else if (!npc.greeted) pri = 1;
      else pri = 3;
      best = considerTarget(best, { kind: "npc", item: npc, d: d, pri: pri });
    }
    d = dist(p.x, p.y, LAMP_X, LAMP_Y);
    if (d < INTERACT_R) {
      best = considerTarget(best, { kind: "lamp", d: d, pri: state.lantern ? 3 : 0 });
    }
    d = dist(p.x, p.y, GATE_X, GATE_Y);
    if (state.leftGate && d < GATE_R) {
      best = considerTarget(best, { kind: "gate", d: d, pri: allLettersDone() ? 1 : 2 });
    }
    return best;
  }

  function hintFor(target) {
    if (!target) return "";
    if (target.kind === "npc") {
      if (target.item.letter && !target.item.delivered) {
        return "送信给" + target.item.zh + " · Deliver to " + target.item.en;
      }
      if (!target.item.greeted) {
        return "向" + target.item.zh + "问好 · Greet " + target.item.en;
      }
      return target.item.zh + " · " + target.item.en;
    }
    if (target.kind === "lamp") {
      return state.lantern ? "井灯已亮 · Well lantern lit" : "点亮井灯 · Light the well lantern";
    }
    if (target.kind === "gate") {
      return "回到里门 · Return to the gate";
    }
    return "";
  }

  function greetNpc(item) {
    if (item.greeted) return false;
    item.greeted = true;
    state.greets += 1;
    addScore(10);
    logEvent("向" + item.zh + "问好", "Greeted " + item.en);
    return true;
  }

  function doInteract(target) {
    var item;
    if (!state.running || state.paused || state.over || attract) return;
    target = target || nearestTarget();
    if (!target) {
      speak("石径上还没有要办的事。", "Nothing on this stretch of path asks for you yet.");
      return;
    }
    if (target.kind === "npc") {
      item = target.item;
      if (item.letter && !item.delivered) {
        item.delivered = true;
        state.letters += 1;
        addScore(42);
        greetNpc(item);
        speak(item.greetZh, item.greetEn);
        logEvent("把信交给" + item.zh, "Delivered a letter to " + item.en);
        if (allLettersDone()) {
          addScore(36);
          logEvent("四封信都送到了。", "All four letters delivered.");
          speak("四封信齐了。去点井灯，再回里门。", "The four letters are home. Light the well lantern, then return to the gate.");
        }
        return;
      }
      if (!item.greeted) {
        greetNpc(item);
        speak(item.greetZh, item.greetEn);
        return;
      }
      speak(item.doneZh, item.doneEn);
    } else if (target.kind === "lamp") {
      if (state.lantern) {
        speak("井灯已经亮着，水面有一小圈金。", "The well lantern already burns, a small gold ring on the water.");
        return;
      }
      state.lantern = true;
      addScore(28);
      speak("井灯亮了。石圈里映出一盏暖。", "The well lantern wakes. A warm circle sits in the stone ring.");
      logEvent("点亮井灯", "Lit the well lantern");
    } else if (target.kind === "gate") {
      finishRun("gate");
    }
  }

  function clickWorld(wx, wy) {
    var i, d, best = null, bestD = 64;
    if (!state.running || state.paused || state.over) return;
    for (i = 0; i < state.npcs.length; i++) {
      d = dist(wx, wy, state.npcs[i].x, state.npcs[i].y);
      if (d < bestD) {
        bestD = d;
        best = { kind: "npc", item: state.npcs[i] };
      }
    }
    if (dist(wx, wy, LAMP_X, LAMP_Y) < 56) best = { kind: "lamp" };
    if (state.leftGate && dist(wx, wy, GATE_X, GATE_Y) < 58) best = { kind: "gate" };
    if (!best) {
      doInteract(nearestTarget());
      return;
    }
    if (best.kind === "gate") {
      if (!state.leftGate) {
        speak("先沿石径走走。走近村人可以送信或问好。", "Walk the paths first. Nearby villagers can take a letter or a greeting.");
        return;
      }
      if (dist(state.player.x, state.player.y, GATE_X, GATE_Y) < GATE_R) doInteract(best);
      else speak("再走近里门一些。", "Step a little closer to the hamlet gate.");
      return;
    }
    if (best.kind === "lamp") {
      if (dist(state.player.x, state.player.y, LAMP_X, LAMP_Y) <= INTERACT_R) doInteract(best);
      else speak("走近井灯再点。", "Move closer to the well lantern.");
      return;
    }
    if (dist(state.player.x, state.player.y, best.item.x, best.item.y) <= INTERACT_R) {
      doInteract(best);
    } else {
      speak("走近一点再互动。", "Move closer to interact.");
    }
  }

  function finishRun(reason) {
    var full, duskEnd, timeBonus, titleZh, titleEn, eye, text;
    if (!state || state.over) return;
    state.over = true;
    state.running = false;
    state.lampsOn = true;
    hide(ui.touch);
    hide(ui.pause);
    hide(ui.hud);
    duskEnd = reason === "dusk";
    full = allLettersDone();
    timeBonus = Math.round(Math.max(0, state.dusk) * 0.18);
    keys = Object.create(null);
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    if (reason === "gate") {
      state.returned = true;
      addScore(22);
      if (allLettersDone() && state.lantern) addScore(40);
    }
    if (duskEnd) {
      addScore(8);
      logEvent("暮色尽了，窗灯自己亮起。", "Dusk ended; the window lamps came on.");
    }
    addScore(timeBonus);
    if (full && state.lantern && state.returned && !duskEnd) addScore(24);
    saveBest(state.score);

    if (full && state.lantern && state.returned) {
      eye = "圆满归里 Home complete";
      titleZh = "青瓦入夜";
      titleEn = "A-You brought every letter home, lit the well, and closed the gate on a warm hamlet.";
    } else if (full) {
      eye = "书信已达 Letters home";
      titleZh = duskEnd ? "灯起记晚" : "信到里中";
      titleEn = duskEnd
        ? "All four letters arrived. Dusk recorded the evening even if the last steps home were unfinished."
        : "All four letters are delivered. The hamlet keeps the rest of the dusk for later walks.";
    } else if (duskEnd) {
      eye = "暮色入里 Dusk falls";
      titleZh = "窗灯自亮";
      titleEn = "The evening is recorded. Some letters still wait in the satchel.";
    } else {
      eye = "暂回里门 Gate return";
      titleZh = "先歇一歇";
      titleEn = "You returned to the gate before every errand was done.";
    }

    ui.resultEye.textContent = eye;
    ui.resultTitle.textContent = titleZh;
    ui.resultText.textContent = titleEn;
    ui.resultStats.textContent =
      "暖意 Cozy " + state.score +
      " · 书信 Letters " + state.letters + "/4" +
      " · 问好 Greets " + state.greets + "/7" +
      " · 井灯 Lamp " + (state.lantern ? "亮 lit" : "未点 unlit");
    show(ui.result);
  }

  function hudSync() {
    var target, hint;
    if (!state) return;
    ui.letters.textContent = state.letters + " / 4";
    ui.greets.textContent = state.greets + " / 7";
    ui.lantern.textContent = state.lantern ? "已亮 Lit" : "未点 Unlit";
    ui.score.textContent = String(state.score);
    ui.dusk.textContent = formatTime(state.dusk);
    ui.duskMeter.setAttribute("data-level", String(duskLevel(state.dusk)));
    if (allLettersDone() && state.lantern) {
      ui.goal.textContent = "书信与井灯已齐。回到里门。Letters and the well lantern are done. Return to the gate.";
    } else if (allLettersDone()) {
      ui.goal.textContent = "四封信已送到。点亮井灯，再回里门。Four letters delivered. Light the well lantern, then return to the gate.";
    } else {
      ui.goal.textContent = "送信四封，点亮井灯，暮色加深前回到里门。Deliver four letters, light the well lantern, return before dusk deepens.";
    }
    target = nearestTarget();
    hint = hintFor(target);
    if (hint && state.running && !state.paused && !state.over) {
      ui.hint.textContent = hint + " · E / 点击";
      show(ui.hint);
    } else {
      hide(ui.hint);
    }
  }

  function startGame() {
    state = freshState();
    state.running = true;
    attract = false;
    bubble.t = 0;
    hide(ui.title);
    hide(ui.help);
    hide(ui.pause);
    hide(ui.result);
    show(ui.hud);
    renderLog();
    logEvent("阿柚回到青瓦里。", "A-You returns to Qingwa Hamlet.");
    speak("四封信在囊里。先沿石径走走。", "Four letters in the satchel. Walk the stone paths first.");
    canvas.focus();
    setTouchVisible(true);
    hudSync();
  }

  function goTitle() {
    attract = true;
    state = freshState();
    hide(ui.hud);
    hide(ui.pause);
    hide(ui.result);
    hide(ui.help);
    hide(ui.touch);
    show(ui.title);
    loadBest();
  }

  function togglePause() {
    if (!state || !state.running || state.over || attract) return;
    if (!ui.help.classList.contains("is-hidden")) {
      hide(ui.help);
      return;
    }
    state.paused = !state.paused;
    if (state.paused) {
      show(ui.pause);
      hide(ui.touch);
    } else {
      hide(ui.pause);
      setTouchVisible(true);
    }
  }

  function setTouchVisible(on) {
    if (on && wantTouch && state && state.running && !state.paused && !state.over) show(ui.touch);
    else hide(ui.touch);
  }

  function resize() {
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    view.w = window.innerWidth;
    view.h = window.innerHeight;
    canvas.width = Math.floor(view.w * view.dpr);
    canvas.height = Math.floor(view.h * view.dpr);
    cam.zoom = clamp(Math.min(view.w / 780, view.h / 540), 0.72, 1.28);
  }

  function screenToWorld(sx, sy) {
    return {
      x: cam.x + (sx - view.w / 2) / cam.zoom,
      y: cam.y + (sy - view.h / 2) / cam.zoom
    };
  }

  function updateCamera(dt) {
    var tx, ty, k;
    if (attract) {
      tx = 840 + Math.sin(performance.now() / 9000) * 220;
      ty = 520 + Math.cos(performance.now() / 11000) * 80;
    } else {
      tx = state.player.x;
      ty = state.player.y;
    }
    k = 1 - Math.pow(0.001, dt);
    cam.x = lerp(cam.x, tx, k);
    cam.y = lerp(cam.y, ty, k);
    cam.x = clamp(cam.x, view.w / (2 * cam.zoom), WORLD_W - view.w / (2 * cam.zoom));
    cam.y = clamp(cam.y, view.h / (2 * cam.zoom), WORLD_H - view.h / (2 * cam.zoom));
    if (WORLD_W * cam.zoom < view.w) cam.x = WORLD_W / 2;
    if (WORLD_H * cam.zoom < view.h) cam.y = WORLD_H / 2;
  }

  function readMove() {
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
    var len = Math.sqrt(x * x + y * y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x: x, y: y };
  }

  function updatePlay(dt) {
    var mv, nx, ny;
    if (!state || !state.running || state.paused || state.over) {
      updateCamera(dt);
      if (bubble.t > 0) bubble.t -= dt;
      return;
    }
    state.time += dt;
    state.dusk -= dt;
    mv = readMove();
    if (mv.x || mv.y) {
      state.player.face = mv.x < 0 ? -1 : mv.x > 0 ? 1 : state.player.face;
      state.player.bob += dt * 10;
      nx = state.player.x + mv.x * SPEED * dt;
      ny = state.player.y + mv.y * SPEED * dt;
      tryMove(state.player, nx, ny);
    } else {
      state.player.bob += dt * 2.2;
    }
    unstuck(state.player);
    if (!state.leftGate && dist(state.player.x, state.player.y, GATE_X, GATE_Y) > GATE_R + 18) {
      state.leftGate = true;
      logEvent("阿柚离开里门，沿石径送信。", "A-You leaves the gate and follows the stone paths.");
    }
    if (bubble.t > 0) bubble.t -= dt;
    updateCamera(dt);
    if (state.dusk <= 0) {
      state.dusk = 0;
      state.lampsOn = true;
      finishRun("dusk");
    }
  }

  function updateAttract(dt) {
    updateCamera(dt);
    if (bubble.t > 0) bubble.t -= dt;
  }

  function drawSky(dusk) {
    var g = ctx.createLinearGradient(0, 0, 0, view.h);
    g.addColorStop(0, dusk > 0.55 ? "#1c2c40" : "#4a6280");
    g.addColorStop(0.45, dusk > 0.55 ? "#6a4450" : "#d4926a");
    g.addColorStop(1, "#3a4c48");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  function drawHills() {
    ctx.fillStyle = "#2c4448";
    ctx.beginPath();
    ctx.moveTo(-40, 210);
    ctx.quadraticCurveTo(220, 90, 480, 180);
    ctx.quadraticCurveTo(760, 70, 1040, 170);
    ctx.quadraticCurveTo(1320, 80, 1720, 200);
    ctx.lineTo(1720, 280);
    ctx.lineTo(-40, 280);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#24383c";
    ctx.beginPath();
    ctx.moveTo(-20, 250);
    ctx.quadraticCurveTo(300, 150, 640, 240);
    ctx.quadraticCurveTo(980, 140, 1400, 250);
    ctx.lineTo(1700, 300);
    ctx.lineTo(-20, 300);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround() {
    var i;
    ctx.fillStyle = "#5d7158";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = "#6a7d58";
    ctx.fillRect(250, 300, 120, 200);
    ctx.fillRect(640, 690, 110, 100);
    ctx.fillRect(980, 300, 110, 170);
    ctx.fillRect(1340, 760, 90, 40);
    ctx.fillStyle = "#51664c";
    for (i = 0; i < 80; i++) {
      ctx.fillRect((i * 97) % WORLD_W, 40 + (i * 53) % 900, 18, 8);
    }
  }

  function drawRiver(t, dusk) {
    var y, x;
    ctx.fillStyle = dusk > 0.6 ? "#163840" : "#1f5560";
    ctx.fillRect(0, 986, WORLD_W, WORLD_H - 986);
    ctx.strokeStyle = "rgba(180, 220, 214, 0.28)";
    ctx.lineWidth = 1.4;
    for (y = 1004; y < WORLD_H; y += 16) {
      ctx.beginPath();
      for (x = 0; x <= WORLD_W; x += 18) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + t * 1.4 + y) * 2.4);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(240, 195, 106, " + (0.08 + dusk * 0.18) + ")";
    ctx.fillRect(0, 986, WORLD_W, 10);
  }

  function drawCreek(t) {
    var y;
    ctx.fillStyle = "#245860";
    ctx.fillRect(982, 72, 102, 930);
    ctx.strokeStyle = "rgba(190, 224, 216, 0.35)";
    ctx.lineWidth = 1.2;
    for (y = 90; y < 990; y += 22) {
      ctx.beginPath();
      ctx.moveTo(990, y + Math.sin(t * 2 + y * 0.05) * 3);
      ctx.lineTo(1076, y + 10 + Math.cos(t * 1.6 + y * 0.04) * 3);
      ctx.stroke();
    }
    ctx.fillStyle = "#6a746c";
    ctx.fillRect(972, 72, 12, 930);
    ctx.fillRect(1082, 72, 12, 930);
  }

  function drawPaths() {
    var i, p;
    ctx.fillStyle = "#7d7568";
    for (i = 0; i < PATHS.length; i++) {
      p = PATHS[i];
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
    ctx.fillStyle = "#b0a48e";
    for (i = 0; i < PATHS.length; i++) {
      p = PATHS[i];
      ctx.fillRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10);
    }
    ctx.strokeStyle = "rgba(90, 82, 68, 0.28)";
    ctx.lineWidth = 1;
    for (i = 0; i < PATHS.length; i++) {
      p = PATHS[i];
      ctx.strokeRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10);
    }
    ctx.fillStyle = "rgba(70, 64, 54, 0.28)";
    for (i = 0; i < 140; i++) {
      ctx.beginPath();
      ctx.arc(60 + (i * 73) % 1560, 70 + (i * 47) % 900, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBridge() {
    ctx.fillStyle = "#7a7366";
    ctx.fillRect(918, 492, 224, 98);
    ctx.fillStyle = "#8d8678";
    ctx.fillRect(926, 500, 208, 82);
    ctx.strokeStyle = "#5a564c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(922, 498);
    ctx.lineTo(1138, 498);
    ctx.moveTo(922, 584);
    ctx.lineTo(1138, 584);
    ctx.stroke();
  }

  function drawRoof(x, y, w, h) {
    var row, col, tx, ty;
    ctx.fillStyle = "#3e5c60";
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 18);
    ctx.lineTo(x + w / 2, y - 18);
    ctx.lineTo(x + w + 10, y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#6d8b8e";
    for (row = 0; row < 4; row++) {
      ty = y + 2 + row * 7;
      for (col = 0; col < Math.floor(w / 12); col++) {
        tx = x + 4 + col * 12 + (row % 2) * 5;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 6, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#8aa4a4";
    ctx.fillRect(x + w / 2 - 8, y - 22, 16, 8);
  }

  function drawHouse(h, dusk, lampsOn) {
    var glow = lampsOn ? 0.85 : 0.28 + dusk * 0.5;
    var i, wx;
    ctx.fillStyle = "#cfc3ae";
    ctx.fillRect(h.x, h.y + 16, h.w, h.h - 16);
    ctx.fillStyle = "#b7ab96";
    ctx.fillRect(h.x, h.y + h.h - 10, h.w, 10);
    drawRoof(h.x, h.y, h.w, h.h);
    for (i = 0; i < h.win; i++) {
      wx = h.x + 18 + i * 36;
      ctx.fillStyle = "rgba(240, 195, 106, " + glow + ")";
      ctx.fillRect(wx, h.y + 40, 18, 16);
      ctx.strokeStyle = "#5a4a38";
      ctx.strokeRect(wx, h.y + 40, 18, 16);
    }
    ctx.fillStyle = "#5a4638";
    ctx.fillRect(h.x + h.w / 2 - 10, h.y + h.h - 34, 20, 28);
  }

  function drawTree(tr, t) {
    var sway = Math.sin(t * 0.8 + tr.x * 0.01) * 2;
    ctx.fillStyle = "#5a4030";
    ctx.fillRect(tr.x - 5, tr.y, 9, 42 * tr.s);
    ctx.fillStyle = "#35543c";
    ctx.beginPath();
    ctx.ellipse(tr.x + sway, tr.y - 10, 30 * tr.s, 24 * tr.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2c4834";
    ctx.beginPath();
    ctx.ellipse(tr.x - 12 * tr.s + sway, tr.y - 2, 16 * tr.s, 14 * tr.s, 0, 0, Math.PI * 2);
    ctx.ellipse(tr.x + 14 * tr.s + sway, tr.y - 4, 15 * tr.s, 13 * tr.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e08a3c";
    ctx.beginPath();
    ctx.arc(tr.x - 10 * tr.s, tr.y - 6, 5 * tr.s, 0, Math.PI * 2);
    ctx.arc(tr.x + 9 * tr.s, tr.y - 14, 4.6 * tr.s, 0, Math.PI * 2);
    ctx.arc(tr.x + 1, tr.y + 2, 4.8 * tr.s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c46a28";
    ctx.beginPath();
    ctx.arc(tr.x - 8 * tr.s, tr.y - 5, 1.6 * tr.s, 0, Math.PI * 2);
    ctx.arc(tr.x + 10 * tr.s, tr.y - 13, 1.5 * tr.s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWell(lit, t) {
    ctx.fillStyle = "#6a6660";
    ctx.beginPath();
    ctx.ellipse(WELL_X, WELL_Y + 8, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a4a4c";
    ctx.beginPath();
    ctx.ellipse(WELL_X, WELL_Y, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a8478";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(WELL_X, WELL_Y + 2, 30, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#5a4638";
    ctx.fillRect(WELL_X - 22, WELL_Y - 46, 6, 40);
    ctx.fillRect(WELL_X + 16, WELL_Y - 46, 6, 40);
    ctx.fillRect(WELL_X - 24, WELL_Y - 50, 48, 6);
    ctx.strokeStyle = "#c8b898";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(WELL_X, WELL_Y - 46);
    ctx.lineTo(WELL_X, WELL_Y - 8);
    ctx.stroke();
    drawHangingLamp(LAMP_X, LAMP_Y, lit, t);
  }

  function drawHangingLamp(x, y, lit, t) {
    var glow = lit ? 1 : 0.15;
    ctx.strokeStyle = "#6a5848";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 18);
    ctx.lineTo(x, y - 4);
    ctx.stroke();
    ctx.fillStyle = lit ? "#f0c36a" : "#8a7a58";
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 9, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = "rgba(240, 195, 106, " + (0.18 + Math.sin(t * 3) * 0.04) + ")";
      ctx.beginPath();
      ctx.arc(x, y + 4, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.35 + glow * 0.4;
    ctx.fillStyle = "#f0c36a";
    ctx.beginPath();
    ctx.arc(x, y + 2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawMill(t) {
    var a = t * 1.4;
    ctx.fillStyle = "#d8ccb4";
    ctx.fillRect(1128, 250, 150, 110);
    drawRoof(1128, 236, 150, 80);
    ctx.fillStyle = "#efe6d2";
    ctx.fillRect(1150, 286, 28, 36);
    ctx.fillRect(1190, 286, 28, 36);
    ctx.fillRect(1230, 286, 28, 36);
    ctx.save();
    ctx.translate(1100, 548);
    ctx.rotate(a);
    ctx.strokeStyle = "#6a5340";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-28, 0);
    ctx.lineTo(28, 0);
    ctx.moveTo(0, -28);
    ctx.lineTo(0, 28);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#c8b898";
    ctx.fillRect(1140, 390, 8, 70);
    ctx.fillRect(1200, 390, 8, 70);
    ctx.fillRect(1260, 390, 8, 70);
    ctx.strokeStyle = "#b8a888";
    ctx.beginPath();
    ctx.moveTo(1140, 396);
    ctx.lineTo(1268, 396);
    ctx.stroke();
    ctx.fillStyle = "rgba(244, 236, 220, 0.9)";
    ctx.fillRect(1152, 400, 22, 30);
    ctx.fillRect(1212, 404, 22, 28);
  }

  function drawGate(t) {
    ctx.fillStyle = "#5a4638";
    ctx.fillRect(118, 78, 14, 92);
    ctx.fillRect(228, 78, 14, 92);
    ctx.fillStyle = "#3e5c60";
    ctx.beginPath();
    ctx.moveTo(104, 86);
    ctx.lineTo(180, 48);
    ctx.lineTo(256, 86);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#6d8b8e";
    ctx.fillRect(130, 92, 100, 10);
    ctx.fillStyle = "#cfc3ae";
    ctx.font = "16px Songti SC, serif";
    ctx.textAlign = "center";
    ctx.fillText("青瓦里", 180, 84);
    ctx.fillStyle = "rgba(240, 195, 106, " + (0.35 + Math.sin(t * 2) * 0.08) + ")";
    ctx.beginPath();
    ctx.arc(132, 118, 6, 0, Math.PI * 2);
    ctx.arc(228, 118, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLanding() {
    ctx.fillStyle = "#7a7366";
    ctx.fillRect(470, 948, 90, 46);
    ctx.fillStyle = "#4a4038";
    ctx.fillRect(548, 968, 70, 16);
    ctx.fillStyle = "#2f4e58";
    ctx.beginPath();
    ctx.moveTo(560, 972);
    ctx.lineTo(640, 980);
    ctx.lineTo(628, 996);
    ctx.lineTo(552, 990);
    ctx.closePath();
    ctx.fill();
  }

  function drawPerson(x, y, face, cloth, skin, bob, satchel) {
    var by = Math.sin(bob) * 1.6;
    ctx.fillStyle = "rgba(20, 24, 22, 0.28)";
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cloth;
    ctx.fillRect(x - 8, y - 10 + by, 16, 18);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x, y - 16 + by, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2420";
    ctx.fillRect(x - 7, y - 23 + by, 14, 5);
    ctx.fillStyle = cloth;
    ctx.fillRect(x - 9, y + 6 + by, 6, 10);
    ctx.fillRect(x + 3, y + 6 + by, 6, 10);
    if (satchel) {
      ctx.fillStyle = "#8a4030";
      ctx.fillRect(x + face * 7, y - 5 + by, 10, 12);
      ctx.fillStyle = "#f3ead8";
      ctx.fillRect(x + face * 8, y - 3 + by, 7, 5);
    }
  }

  function drawNpc(n, t) {
    var bob = t * 2 + n.bob;
    drawPerson(n.x, n.y, 1, n.cloth, n.color, bob, false);
    if (n.letter && !n.delivered) {
      ctx.fillStyle = "#f3ead8";
      ctx.fillRect(n.x + 12, n.y - 28, 10, 8);
      ctx.strokeStyle = "#8a4030";
      ctx.strokeRect(n.x + 12, n.y - 28, 10, 8);
    }
    ctx.fillStyle = "rgba(243, 234, 216, 0.92)";
    ctx.font = "12px Songti SC, serif";
    ctx.textAlign = "center";
    ctx.fillText(n.zh, n.x, n.y - 32);
  }

  function drawPlayer(t) {
    var p = state.player;
    drawPerson(p.x, p.y, p.face, "#3e5c60", "#e0c0a0", p.bob, true);
    ctx.fillStyle = "#e08a3c";
    ctx.fillRect(p.x - 5, p.y - 22 + Math.sin(p.bob) * 1.6, 10, 3);
  }

  function drawHalo(x, y, t) {
    ctx.strokeStyle = "rgba(240, 195, 106, " + (0.45 + Math.sin(t * 4) * 0.15) + ")";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 22 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawBubble() {
    var x, y, w;
    if (!state || bubble.t <= 0) return;
    x = view.w / 2;
    y = Math.max(168, view.h - 168);
    ctx.font = "14px Songti SC, serif";
    w = Math.min(view.w - 40, Math.max(ctx.measureText(bubble.zh).width, ctx.measureText(bubble.en).width) + 28);
    ctx.fillStyle = "rgba(18, 32, 36, 0.92)";
    ctx.fillRect(x - w / 2, y - 28, w, 46);
    ctx.strokeStyle = "rgba(240, 195, 106, 0.5)";
    ctx.strokeRect(x - w / 2, y - 28, w, 46);
    ctx.fillStyle = "#f6f0e4";
    ctx.textAlign = "center";
    ctx.fillText(bubble.zh, x, y - 8);
    ctx.fillStyle = "#c9b89a";
    ctx.font = "12px Palatino, serif";
    ctx.fillText(bubble.en, x, y + 10);
  }

  function drawFlies(t, dusk) {
    var i, f, a;
    a = 0.15 + dusk * 0.55;
    for (i = 0; i < fireflies.length; i++) {
      f = fireflies[i];
      ctx.fillStyle = "rgba(240, 220, 140, " + (a * (0.4 + Math.sin(t * f.s + f.p) * 0.4)) + ")";
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(t * f.s + f.p) * 10, f.y + Math.cos(t * 0.7 + f.p) * 8, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWorld(t) {
    var dusk = attract ? 0.32 : duskAmount();
    var lampsOn = (state && state.lampsOn) || dusk > 0.72;
    var i, target, lit;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    drawSky(dusk);
    ctx.save();
    ctx.translate(view.w / 2, view.h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    drawHills();
    drawGround();
    drawRiver(t, dusk);
    drawCreek(t);
    drawPaths();
    drawBridge();
    drawLanding();
    for (i = 0; i < HOUSES.length; i++) drawHouse(HOUSES[i], dusk, lampsOn);
    drawMill(t);
    for (i = 0; i < TREES.length; i++) drawTree(TREES[i], t);
    drawGate(t);
    lit = (state && state.lantern) || lampsOn;
    drawWell(lit, t);
    drawFlies(t, dusk);

    if (state) {
      for (i = 0; i < state.npcs.length; i++) drawNpc(state.npcs[i], t);
      if (!attract) {
        target = nearestTarget();
        if (target) {
          if (target.kind === "npc") drawHalo(target.item.x, target.item.y, t);
          if (target.kind === "lamp") drawHalo(LAMP_X, LAMP_Y, t);
          if (target.kind === "gate") drawHalo(GATE_X, GATE_Y, t);
        }
        drawPlayer(t);
      }
    }

    ctx.restore();
    if (!attract) drawBubble();
    if (dusk > 0.2) {
      ctx.fillStyle = "rgba(28, 22, 32, " + (dusk * 0.18) + ")";
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function updateKnob() {
    var cls = "knob";
    var ax = stick.x;
    var ay = stick.y;
    if (ax < -0.35 && ay < -0.35) cls += " k-nw";
    else if (ax > 0.35 && ay < -0.35) cls += " k-ne";
    else if (ax < -0.35 && ay > 0.35) cls += " k-sw";
    else if (ax > 0.35 && ay > 0.35) cls += " k-se";
    else if (ay < -0.35) cls += " k-n";
    else if (ay > 0.35) cls += " k-s";
    else if (ax < -0.35) cls += " k-w";
    else if (ax > 0.35) cls += " k-e";
    ui.moveKnob.className = cls;
  }

  function onPad(ev, down) {
    var rect = ui.movePad.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var dx = ev.clientX - cx;
    var dy = ev.clientY - cy;
    var max = rect.width * 0.38;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    if (len > max) {
      dx = dx / len * max;
      dy = dy / len * max;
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
      } else if (ev.code === "KeyR" && state && state.over) {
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
    if (attract) updateAttract(dt);
    else {
      updatePlay(dt);
      hudSync();
    }
    drawWorld(ts / 1000);
    requestAnimationFrame(loop);
  }

  seedFlies();
  state = freshState();
  resize();
  loadBest();
  bind();
  requestAnimationFrame(loop);
})();
