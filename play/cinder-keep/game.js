(function () {
  "use strict";

  var TILE = 16;
  var COLS = 20;
  var ROWS = 15;
  var W = 320;
  var H = 240;
  var TAU = Math.PI * 2;

  var canvas = document.getElementById("view");
  var ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  var hud = document.getElementById("hud");
  var titleEl = document.getElementById("title");
  var pauseEl = document.getElementById("pause");
  var resultEl = document.getElementById("result");
  var touchEl = document.getElementById("touch");
  var hpMeter = document.getElementById("hpMeter");
  var skillMeter = document.getElementById("skillMeter");
  var hpValue = document.getElementById("hpValue");
  var skillValue = document.getElementById("skillValue");
  var shardValue = document.getElementById("shardValue");
  var classValue = document.getElementById("classValue");
  var roomValue = document.getElementById("roomValue");
  var goalText = document.getElementById("goalText");
  var muteBtn = document.getElementById("muteBtn");
  var pauseBtn = document.getElementById("pauseBtn");
  var resumeBtn = document.getElementById("resumeBtn");
  var quitBtn = document.getElementById("quitBtn");
  var restartBtn = document.getElementById("restartBtn");
  var resultTitle = document.getElementById("resultTitle");
  var resultText = document.getElementById("resultText");
  var resultScore = document.getElementById("resultScore");
  var movePad = document.getElementById("movePad");
  var moveKnob = document.getElementById("moveKnob");
  var fireBtn = document.getElementById("fireBtn");
  var skillBtn = document.getElementById("skillBtn");

  var PAL = {
    ink: "#120c0a",
    basalt0: "#1c1412",
    basalt1: "#2a201c",
    basalt2: "#3c2e28",
    basalt3: "#544238",
    ash: "#8a7868",
    pale: "#c4b8a8",
    cream: "#efe4d2",
    ember0: "#6a2410",
    ember1: "#d4541a",
    ember2: "#f0a030",
    ember3: "#ffe08a",
    magma0: "#4a140c",
    magma1: "#8b2e14",
    garden: "#4a5840",
    garden2: "#6a7854",
    cloth: "#7a2c28",
    cloth2: "#a33a28",
    bow: "#3a4a38",
    monk: "#c4a060",
    iron: "#6a7068",
    iron2: "#9aa094",
    hurt: "#fff4e0",
    shadow: "#0a0706"
  };

  var CLASSES = {
    ashblade: {
      id: "ashblade",
      name: "灰刃",
      nameEn: "Ashblade",
      hp: 9,
      speed: 108,
      atkCd: 0.22,
      skillCd: 3.6,
      dmg: 2
    },
    cinderbow: {
      id: "cinderbow",
      name: "烬弓",
      nameEn: "Cinderbow",
      hp: 8,
      speed: 118,
      atkCd: 0.24,
      skillCd: 4.2,
      dmg: 2
    },
    kilnmonk: {
      id: "kilnmonk",
      name: "窑僧",
      nameEn: "Kilnmonk",
      hp: 9,
      speed: 102,
      atkCd: 0.32,
      skillCd: 4.5,
      dmg: 2
    }
  };

  var ROOM_ORDER = ["hub", "basalt", "canal", "garden", "gallery", "approach", "boss"];

  var MAPS = {
    hub: [
      "####################",
      "#.......NNNN.......#",
      "#..................#",
      "#..B............B..#",
      "#..................#",
      "#......GGGG........#",
      "#......G..G........#",
      "#......GGGG........#",
      "#..................#",
      "#..B............B..#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..................#",
      "####################"
    ],
    basalt: [
      "####################",
      "#.......NNNN.......#",
      "#..................#",
      "#..PP..........PP..#",
      "#..................#",
      "#..................#",
      "#......P..P........#",
      "#......P..P........#",
      "#..................#",
      "#..PP..........PP..#",
      "#..................#",
      "#..................#",
      "#.......SSSS.......#",
      "#..................#",
      "####################"
    ],
    canal: [
      "####################",
      "#.......NNNN.......#",
      "#..................#",
      "#..~~~~..##..~~~~..#",
      "#..~~~~......~~~~..#",
      "#..................#",
      "#......~~~~~~......#",
      "#......~....~......#",
      "#......~~~~~~......#",
      "#..................#",
      "#..~~~~......~~~~..#",
      "#..~~~~..##..~~~~..#",
      "#.......SSSS.......#",
      "#..................#",
      "####################"
    ],
    garden: [
      "####################",
      "#.......NNNN.......#",
      "#..GG..........GG..#",
      "#.GGGG........GGGG.#",
      "#..GG..........GG..#",
      "#..................#",
      "#....GG......GG....#",
      "#....GG......GG....#",
      "#..................#",
      "#..GG..........GG..#",
      "#.GGGG........GGGG.#",
      "#..GG..........GG..#",
      "#.......SSSS.......#",
      "#..................#",
      "####################"
    ],
    gallery: [
      "####################",
      "#.......NNNN.......#",
      "#.B..............B.#",
      "#..................#",
      "#......B....B......#",
      "#..................#",
      "#..................#",
      "#...P..........P...#",
      "#..................#",
      "#..................#",
      "#......B....B......#",
      "#.B..............B.#",
      "#.......SSSS.......#",
      "#..................#",
      "####################"
    ],
    approach: [
      "####################",
      "#.......NNNN.......#",
      "#..................#",
      "#..~~..........~~..#",
      "#..~~...PP.....~~..#",
      "#..................#",
      "#......U...........#",
      "#..................#",
      "#....PP......PP....#",
      "#..................#",
      "#..~~..........~~..#",
      "#..................#",
      "#.......SSSS.......#",
      "#..................#",
      "####################"
    ],
    boss: [
      "####################",
      "#..................#",
      "#..~~..........~~..#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..................#",
      "#..~~..........~~..#",
      "#.......SSSS.......#",
      "#..................#",
      "####################"
    ]
  };

  var ROOM_META = {
    hub: { name: "灰厅", nameEn: "Ash Vestibule", next: "basalt", prev: null, theme: "hall" },
    basalt: { name: "玄武岩厅", nameEn: "Basalt Hall", next: "canal", prev: "hub", theme: "hall" },
    canal: { name: "熔渠", nameEn: "Magma Canal", next: "garden", prev: "basalt", theme: "canal" },
    garden: { name: "灰园", nameEn: "Ash Garden", next: "gallery", prev: "canal", theme: "garden" },
    gallery: { name: "余烬廊", nameEn: "Ember Gallery", next: "approach", prev: "garden", theme: "hall" },
    approach: { name: "窑前庭", nameEn: "Kiln Approach", next: "boss", prev: "gallery", theme: "canal" },
    boss: { name: "炉心室", nameEn: "Kiln Chamber", next: null, prev: "approach", theme: "boss" }
  };

  var SPAWNS = {
    hub: [],
    basalt: [
      { t: "hound", x: 72, y: 80 },
      { t: "hound", x: 248, y: 88 },
      { t: "hound", x: 160, y: 64 }
    ],
    canal: [
      { t: "spitter", x: 48, y: 40 },
      { t: "spitter", x: 272, y: 176 },
      { t: "hound", x: 160, y: 120 }
    ],
    garden: [
      { t: "guard", x: 80, y: 96 },
      { t: "guard", x: 240, y: 144 },
      { t: "spitter", x: 160, y: 64 }
    ],
    gallery: [
      { t: "hound", x: 56, y: 72 },
      { t: "hound", x: 264, y: 168 },
      { t: "spitter", x: 80, y: 160 },
      { t: "spitter", x: 240, y: 72 }
    ],
    approach: [
      { t: "guard", x: 160, y: 88 },
      { t: "hound", x: 48, y: 176 },
      { t: "hound", x: 272, y: 176 },
      { t: "spitter", x: 48, y: 40 },
      { t: "spitter", x: 272, y: 40 }
    ],
    boss: [{ t: "warden", x: 160, y: 96 }]
  };

  var keys = {};
  var mouse = { x: 160, y: 120, down: false, clicked: false };
  var stick = { x: 0, y: 0, active: false, pid: null };
  var touchAttack = false;
  var touchSkill = false;
  var wantTouch = false;

  var audioCtx = null;
  var muted = false;

  var state = "title";
  var lastTs = 0;
  var time = 0;
  var shake = 0;
  var toast = { text: "", life: 0 };

  var run = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dist(ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function ang(ax, ay, bx, by) {
    return Math.atan2(by - ay, bx - ax);
  }
  function norm(x, y) {
    var l = Math.sqrt(x * x + y * y) || 1;
    return { x: x / l, y: y / l };
  }
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function irand(a, b) {
    return (a + Math.random() * (b - a + 1)) | 0;
  }
  function fillMeter(el, ratio) {
    var n = clamp(Math.round(ratio * 10), 0, 10);
    el.setAttribute("data-fill", String(n));
  }

  function ensureAudio() {
    if (audioCtx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }
  function beep(freq, dur, type, gain) {
    if (muted || !audioCtx) return;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = type || "square";
    o.frequency.value = freq;
    g.gain.value = gain || 0.04;
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  }

  function tileAt(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return "#";
    return map[ty].charAt(tx);
  }
  function isSolidChar(ch, locked) {
    if (ch === "#" || ch === "P" || ch === "B" || ch === "~") return true;
    if ((ch === "N" || ch === "S") && locked) return true;
    return false;
  }
  function solidAt(map, x, y, locked) {
    return isSolidChar(tileAt(map, (x / TILE) | 0, (y / TILE) | 0), locked);
  }
  function circleHitsWorld(map, x, y, r, locked) {
    var minx = ((x - r) / TILE) | 0;
    var maxx = ((x + r) / TILE) | 0;
    var miny = ((y - r) / TILE) | 0;
    var maxy = ((y + r) / TILE) | 0;
    for (var ty = miny; ty <= maxy; ty++) {
      for (var tx = minx; tx <= maxx; tx++) {
        if (!isSolidChar(tileAt(map, tx, ty), locked)) continue;
        var rx = tx * TILE;
        var ry = ty * TILE;
        var cx = clamp(x, rx, rx + TILE);
        var cy = clamp(y, ry, ry + TILE);
        var dx = x - cx;
        var dy = y - cy;
        if (dx * dx + dy * dy < r * r) return true;
      }
    }
    return false;
  }
  function moveCircle(map, ent, dx, dy, locked) {
    var nx = ent.x + dx;
    if (!circleHitsWorld(map, nx, ent.y, ent.r, locked)) ent.x = nx;
    var ny = ent.y + dy;
    if (!circleHitsWorld(map, ent.x, ny, ent.r, locked)) ent.y = ny;
    ent.x = clamp(ent.x, ent.r + 1, W - ent.r - 1);
    ent.y = clamp(ent.y, ent.r + 1, H - ent.r - 1);
  }
  function unstick(map, ent, locked) {
    if (!circleHitsWorld(map, ent.x, ent.y, ent.r, locked)) return;
    var ox = ent.x;
    var oy = ent.y;
    for (var rad = 1; rad <= 14; rad++) {
      for (var i = 0; i < 12; i++) {
        var a = (i / 12) * TAU;
        var nx = clamp(ox + Math.cos(a) * rad, ent.r + 1, W - ent.r - 1);
        var ny = clamp(oy + Math.sin(a) * rad, ent.r + 1, H - ent.r - 1);
        if (!circleHitsWorld(map, nx, ny, ent.r, locked)) {
          ent.x = nx;
          ent.y = ny;
          return;
        }
      }
    }
  }

  function touchesDoor(map, p, ch) {
    var minx = ((p.x - p.r) / TILE) | 0;
    var maxx = ((p.x + p.r) / TILE) | 0;
    var miny = ((p.y - p.r) / TILE) | 0;
    var maxy = ((p.y + p.r) / TILE) | 0;
    for (var ty = miny; ty <= maxy; ty++) {
      for (var tx = minx; tx <= maxx; tx++) {
        if (tileAt(map, tx, ty) === ch) return true;
      }
    }
    return false;
  }

  function roomLocked(id) {
    if (!run) return false;
    if (id === "hub") return false;
    return !run.cleared[id];
  }

  function makePlayer(cls) {
    return {
      x: 160,
      y: 176,
      r: 5,
      vx: 0,
      vy: 0,
      face: -Math.PI / 2,
      hp: cls.hp,
      maxHp: cls.hp,
      atk: 0,
      skill: 0,
      inv: 0,
      dash: 0,
      dashDx: 0,
      dashDy: 0,
      hurt: 0,
      walk: 0,
      shards: 0,
      bonus: 0,
      relic: false
    };
  }

  function makeEnemy(spec) {
    var e = {
      t: spec.t,
      x: spec.x,
      y: spec.y,
      r: 6,
      hp: 4,
      maxHp: 4,
      speed: 46,
      face: 0,
      state: "idle",
      timer: rand(0.2, 0.8),
      cd: rand(0.4, 1.2),
      vx: 0,
      vy: 0,
      hurt: 0,
      flash: 0,
      walk: 0,
      slamR: 0,
      phase: 1
    };
    if (spec.t === "hound") {
      e.hp = e.maxHp = 7;
      e.speed = 46;
      e.r = 6;
    } else if (spec.t === "spitter") {
      e.hp = e.maxHp = 6;
      e.speed = 34;
      e.r = 6;
    } else if (spec.t === "guard") {
      e.hp = e.maxHp = 16;
      e.speed = 26;
      e.r = 8;
    } else if (spec.t === "warden") {
      e.hp = e.maxHp = 72;
      e.speed = 30;
      e.r = 12;
      e.state = "intro";
      e.timer = 1.1;
    }
    return e;
  }

  function resetRun(classId) {
    var cls = CLASSES[classId];
    run = {
      classId: classId,
      cls: cls,
      player: makePlayer(cls),
      room: "hub",
      cleared: { hub: true },
      enemies: [],
      shots: [],
      loot: [],
      fx: [],
      floats: [],
      spawned: {},
      lootRooms: {},
      upgradeTaken: false,
      kills: 0,
      time: 0,
      doorWait: 0.35
    };
    enterRoom("hub", "start");
    state = "play";
    titleEl.classList.add("hidden");
    resultEl.classList.add("hidden");
    pauseEl.classList.add("hidden");
    hud.classList.remove("hidden");
    if (wantTouch) touchEl.classList.remove("hidden");
    canvas.focus();
    showToast("灰厅安全。北门通往玄武岩厅。");
    beep(220, 0.12, "triangle", 0.05);
  }

  function enterRoom(id, from) {
    if (run.room) run.lootRooms[run.room] = run.loot;
    run.room = id;
    run.shots = [];
    run.fx = [];
    run.loot = run.lootRooms[id] ? run.lootRooms[id] : [];
    run.doorWait = 0.4;
    var p = run.player;
    if (from === "south" || from === "start") {
      p.x = 160;
      p.y = 176;
      p.face = -Math.PI / 2;
    } else if (from === "north") {
      p.x = 160;
      p.y = 48;
      p.face = Math.PI / 2;
    }
    p.inv = 1.0;
    if (!run.spawned[id]) {
      run.enemies = (SPAWNS[id] || []).map(makeEnemy);
      run.spawned[id] = true;
      if (id !== "hub" && id !== "approach") run.cleared[id] = run.enemies.length === 0;
      if (id === "approach") run.cleared[id] = false;
      if (id === "boss") run.cleared[id] = false;
    } else if (!run.cleared[id] && id !== "hub") {
      run.enemies = (SPAWNS[id] || []).map(makeEnemy);
    } else {
      run.enemies = [];
    }
    if (id === "approach" && run.cleared.approach && !run.upgradeTaken) {
      var hasRelic = false;
      for (var ri = 0; ri < run.loot.length; ri++) if (run.loot[ri].kind === "relic") hasRelic = true;
      if (!hasRelic) spawnLoot(160, 112, "relic");
    }
    roomValue.textContent = ROOM_META[id].name;
    if (id === "hub") goalText.textContent = "北门已开。走进玄武岩厅。 North gate is open.";
    else if (id === "boss") goalText.textContent = "击败窑守卫。 Defeat the Kiln Warden.";
    else if (run.cleared[id]) goalText.textContent = "房间已清。铁栅已升起。 Room clear. Gates are up.";
    else goalText.textContent = "清剿房间后铁栅才会升起。 Clear the room to raise the iron gates.";
  }

  function spawnLoot(x, y, kind) {
    run.loot.push({ x: x, y: y, kind: kind, bob: rand(0, TAU), life: kind === "relic" ? 999 : 40 });
  }

  function showToast(text) {
    toast.text = text;
    toast.life = 2.4;
    goalText.textContent = text;
  }

  function addFx(x, y, color, n, spd) {
    for (var i = 0; i < n; i++) {
      var a = rand(0, TAU);
      var s = rand(spd * 0.3, spd);
      run.fx.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.18, 0.42),
        max: 0.42,
        color: color,
        size: irand(1, 2)
      });
    }
  }
  function floatText(x, y, text, color) {
    run.floats.push({ x: x, y: y, text: text, color: color, life: 0.7 });
  }

  function playerDamage() {
    return run.cls.dmg + run.player.bonus + (run.player.relic ? 1 : 0);
  }

  function hurtPlayer(amount, sx, sy) {
    var p = run.player;
    if (p.inv > 0 || p.dash > 0 || state !== "play") return;
    p.hp -= amount;
    p.inv = 0.75;
    p.hurt = 0.18;
    shake = 5;
    var n = norm(p.x - sx, p.y - sy);
    moveCircle(MAPS[run.room], p, n.x * 8, n.y * 8, roomLocked(run.room));
    addFx(p.x, p.y, PAL.ember2, 8, 50);
    floatText(p.x, p.y - 10, "-" + amount, PAL.hurt);
    beep(90, 0.12, "sawtooth", 0.05);
    if (p.hp <= 0) {
      p.hp = 0;
      endRun(false);
    }
  }

  function hurtEnemy(e, amount, sx, sy, knock) {
    if (e.hp <= 0) return;
    e.hp -= amount;
    e.hurt = 0.12;
    e.flash = 0.12;
    var n = norm(e.x - sx, e.y - sy);
    var kb = e.t === "guard" || e.t === "warden" ? knock * 0.25 : knock;
    moveCircle(MAPS[run.room], e, n.x * kb, n.y * kb, roomLocked(run.room));
    addFx(e.x, e.y, PAL.ember3, 6, 40);
    floatText(e.x, e.y - 10, String(amount), PAL.ember3);
    beep(320, 0.06, "square", 0.03);
    if (e.hp <= 0) killEnemy(e);
  }

  function killEnemy(e) {
    e.hp = 0;
    run.kills += 1;
    addFx(e.x, e.y, PAL.ember1, 14, 70);
    beep(140, 0.16, "triangle", 0.05);
    var shards = e.t === "warden" ? 8 : e.t === "guard" ? 3 : irand(1, 2);
    for (var i = 0; i < shards; i++) {
      spawnLoot(e.x + rand(-8, 8), e.y + rand(-8, 8), "shard");
    }
    if (e.t !== "warden" && Math.random() < 0.38) spawnLoot(e.x, e.y + 6, "flask");
    if (e.t === "warden") {
      run.cleared.boss = true;
      endRun(true);
    }
  }

  function livingEnemies() {
    var n = 0;
    for (var i = 0; i < run.enemies.length; i++) if (run.enemies[i].hp > 0) n++;
    return n;
  }

  function checkClear() {
    if (!run || run.room === "hub") return;
    if (run.cleared[run.room]) return;
    if (livingEnemies() > 0) return;
    run.cleared[run.room] = true;
    beep(440, 0.1, "triangle", 0.05);
    beep(660, 0.16, "triangle", 0.04);
    if (run.room === "approach") {
      spawnLoot(160, 112, "relic");
      showToast("窑印出现了。拾取后北门开启。 The Kilnbrand appears.");
    } else if (run.room !== "boss") {
      if (Math.random() < 0.7) spawnLoot(160, 120, "flask");
      showToast("房间已清，铁栅升起。 Room clear.");
    }
  }

  function endRun(win) {
    state = win ? "win" : "lose";
    hud.classList.add("hidden");
    touchEl.classList.add("hidden");
    resultEl.classList.remove("hidden");
    resultTitle.textContent = win ? "炉心熄灭" : "余烬散尽";
    resultText.textContent = win
      ? "窑守卫倒下，烬堡的炉心终于冷却。 The Kiln Warden falls."
      : "你倒在玄武岩上。灰还热着。 You fall on the basalt.";
    resultScore.textContent = String(run.player.shards);
    beep(win ? 520 : 80, 0.3, win ? "triangle" : "sawtooth", 0.06);
  }

  function aimAngle() {
    var p = run.player;
    if (stick.active && (Math.abs(stick.x) > 0.2 || Math.abs(stick.y) > 0.2)) {
      return Math.atan2(stick.y, stick.x);
    }
    return ang(p.x, p.y, mouse.x, mouse.y);
  }

  function tryAttack() {
    var p = run.player;
    if (p.atk > 0 || p.dash > 0) return;
    p.face = aimAngle();
    p.atk = run.cls.atkCd;
    var dmg = playerDamage();
    if (run.classId === "ashblade") {
      slash(p.x, p.y, p.face, 20, 1.15, dmg, 10);
      addFx(p.x + Math.cos(p.face) * 12, p.y + Math.sin(p.face) * 12, PAL.cream, 5, 30);
      beep(260, 0.07, "square", 0.035);
    } else if (run.classId === "cinderbow") {
      run.shots.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(p.face) * 210,
        vy: Math.sin(p.face) * 210,
        r: 2,
        dmg: dmg,
        life: 0.9,
        from: "player",
        kind: "arrow"
      });
      beep(380, 0.06, "triangle", 0.03);
    } else {
      run.shots.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(p.face) * 128,
        vy: Math.sin(p.face) * 128,
        r: 4,
        dmg: dmg,
        life: 0.7,
        from: "player",
        kind: "orb",
        splash: 16
      });
      beep(180, 0.08, "sawtooth", 0.03);
    }
  }

  function trySkill() {
    var p = run.player;
    if (p.skill > 0) return;
    p.face = aimAngle();
    p.skill = run.cls.skillCd;
    var dmg = playerDamage() + 1;
    if (run.classId === "ashblade") {
      p.dash = 0.16;
      p.dashDx = Math.cos(p.face);
      p.dashDy = Math.sin(p.face);
      p.inv = Math.max(p.inv, 0.22);
      slash(p.x, p.y, p.face, 28, 0.9, dmg + 1, 14);
      addFx(p.x, p.y, PAL.ember2, 12, 80);
      beep(200, 0.12, "sawtooth", 0.045);
    } else if (run.classId === "cinderbow") {
      for (var i = -2; i <= 2; i++) {
        var a = p.face + i * 0.18;
        run.shots.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * 220,
          vy: Math.sin(a) * 220,
          r: 2,
          dmg: dmg,
          life: 0.85,
          from: "player",
          kind: "arrow"
        });
      }
      beep(420, 0.1, "triangle", 0.04);
    } else {
      for (var j = 0; j < run.enemies.length; j++) {
        var e = run.enemies[j];
        if (e.hp <= 0) continue;
        if (dist(p.x, p.y, e.x, e.y) < 36 + e.r) hurtEnemy(e, dmg + 2, p.x, p.y, 16);
      }
      addFx(p.x, p.y, PAL.ember3, 22, 90);
      shake = 6;
      run.fx.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.28, max: 0.28, color: PAL.ember2, size: 28, ring: true });
      beep(110, 0.18, "sawtooth", 0.05);
    }
  }

  function slash(x, y, face, range, arc, dmg, knock) {
    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      if (e.hp <= 0) continue;
      var d = dist(x, y, e.x, e.y);
      if (d > range + e.r) continue;
      var a = ang(x, y, e.x, e.y);
      var diff = Math.atan2(Math.sin(a - face), Math.cos(a - face));
      if (Math.abs(diff) <= arc) hurtEnemy(e, dmg, x, y, knock);
    }
  }

  function updatePlayer(dt) {
    var p = run.player;
    var map = MAPS[run.room];
    var locked = roomLocked(run.room);
    p.atk = Math.max(0, p.atk - dt);
    p.skill = Math.max(0, p.skill - dt);
    p.inv = Math.max(0, p.inv - dt);
    p.hurt = Math.max(0, p.hurt - dt);
    run.doorWait = Math.max(0, run.doorWait - dt);

    var ix = 0;
    var iy = 0;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp) iy -= 1;
    if (keys.KeyS || keys.ArrowDown) iy += 1;
    if (stick.active) {
      ix += stick.x;
      iy += stick.y;
    }
    if (ix || iy) {
      var n = norm(ix, iy);
      ix = n.x;
      iy = n.y;
      if (!mouse.down && !wantTouch) p.face = Math.atan2(iy, ix);
      p.walk += dt * 13;
    }

    unstick(map, p, locked);
    if (p.dash > 0) {
      p.dash -= dt;
      moveCircle(map, p, p.dashDx * 300 * dt, p.dashDy * 300 * dt, locked);
      slash(p.x, p.y, Math.atan2(p.dashDy, p.dashDx), 14, 3, playerDamage(), 8);
    } else {
      var spd = run.cls.speed;
      moveCircle(map, p, ix * spd * dt, iy * spd * dt, locked);
    }

    if (mouse.down || keys.KeyJ || keys.KeyK || touchAttack) tryAttack();
    if (keys.Space || keys.ShiftLeft || keys.ShiftRight || touchSkill) trySkill();
    touchSkill = false;

    if (!stick.active) p.face = ang(p.x, p.y, mouse.x, mouse.y);

    if (run.doorWait <= 0) {
      var meta = ROOM_META[run.room];
      if (meta.next && !locked && touchesDoor(map, p, "N")) enterRoom(meta.next, "south");
      else if (meta.prev && !locked && touchesDoor(map, p, "S")) enterRoom(meta.prev, "north");
    }
  }

  function los(map, x0, y0, x1, y1, locked) {
    var d = dist(x0, y0, x1, y1);
    var steps = Math.max(2, (d / 6) | 0);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      if (solidAt(map, lerp(x0, x1, t), lerp(y0, y1, t), locked)) return false;
    }
    return true;
  }

  function updateEnemy(e, dt) {
    if (e.hp <= 0) return;
    var p = run.player;
    var map = MAPS[run.room];
    var locked = roomLocked(run.room);
    e.hurt = Math.max(0, e.hurt - dt);
    e.flash = Math.max(0, e.flash - dt);
    e.cd = Math.max(0, e.cd - dt);
    e.timer -= dt;
    e.walk += dt * 8;
    var d = dist(e.x, e.y, p.x, p.y);
    e.face = ang(e.x, e.y, p.x, p.y);
    unstick(map, e, locked);

    if (e.t === "hound") {
      if (e.state === "idle") {
        if (d < 110) e.state = "chase";
        else {
          e.x += Math.cos(time + e.x) * 8 * dt;
          e.y += Math.sin(time * 0.8 + e.y) * 8 * dt;
        }
      }
      if (e.state === "chase") {
        var n = norm(p.x - e.x, p.y - e.y);
        moveCircle(map, e, n.x * e.speed * dt, n.y * e.speed * dt, locked);
        if (d < 54 && e.cd <= 0) {
          e.state = "wind";
          e.timer = 0.38;
        }
      }
      if (e.state === "wind") {
        e.flash = 0.1;
        if (e.timer <= 0) {
          e.state = "dash";
          e.timer = 0.28;
          var dn = norm(p.x - e.x, p.y - e.y);
          e.vx = dn.x * 170;
          e.vy = dn.y * 170;
        }
      }
      if (e.state === "dash") {
        moveCircle(map, e, e.vx * dt, e.vy * dt, locked);
        if (e.timer <= 0) {
          e.state = "chase";
          e.cd = 1.15;
        }
      }
      if (d < e.r + p.r + 1) hurtPlayer(1, e.x, e.y);
    } else if (e.t === "spitter") {
      var away = d < 70;
      var toward = d > 108;
      var sn = norm(p.x - e.x, p.y - e.y);
      if (away) moveCircle(map, e, -sn.x * e.speed * dt, -sn.y * e.speed * dt, locked);
      else if (toward) moveCircle(map, e, sn.x * e.speed * dt, sn.y * e.speed * dt, locked);
      else moveCircle(map, e, -sn.y * e.speed * 0.7 * dt, sn.x * e.speed * 0.7 * dt, locked);
      if (e.cd <= 0 && d < 150 && los(map, e.x, e.y, p.x, p.y, locked)) {
        e.cd = 1.55;
        run.shots.push({
          x: e.x,
          y: e.y,
          vx: sn.x * 78,
          vy: sn.y * 78,
          r: 3,
          dmg: 1,
          life: 1.6,
          from: "enemy",
          kind: "bolt"
        });
        beep(150, 0.05, "square", 0.02);
      }
      if (d < e.r + p.r) hurtPlayer(1, e.x, e.y);
    } else if (e.t === "guard") {
      if (e.state !== "slam" && e.state !== "wind") {
        var gn = norm(p.x - e.x, p.y - e.y);
        moveCircle(map, e, gn.x * e.speed * dt, gn.y * e.speed * dt, locked);
        if (d < 28 && e.cd <= 0) {
          e.state = "wind";
          e.timer = 0.62;
          e.slamR = 4;
        }
      }
      if (e.state === "wind") {
        e.slamR = 4 + (1 - e.timer / 0.62) * 22;
        e.flash = 0.08;
        if (e.timer <= 0) {
          e.state = "slam";
          e.timer = 0.18;
          if (dist(e.x, e.y, p.x, p.y) < 26 + p.r) hurtPlayer(2, e.x, e.y);
          addFx(e.x, e.y, PAL.ash, 10, 40);
          shake = 4;
          beep(70, 0.12, "square", 0.04);
        }
      }
      if (e.state === "slam" && e.timer <= 0) {
        e.state = "idle";
        e.cd = 1.4;
        e.slamR = 0;
      }
      if (d < e.r + p.r) hurtPlayer(1, e.x, e.y);
    } else if (e.t === "warden") {
      updateWarden(e, dt, map, locked);
    }
  }

  function updateWarden(e, dt, map, locked) {
    var p = run.player;
    var d = dist(e.x, e.y, p.x, p.y);
    if (e.hp < e.maxHp * 0.5) e.phase = 2;
    if (e.state === "intro") {
      if (e.timer <= 0) {
        e.state = "chase";
        e.timer = 0.4;
      }
      return;
    }
    if (e.state === "chase") {
      var n = norm(p.x - e.x, p.y - e.y);
      moveCircle(map, e, n.x * (e.phase === 2 ? 38 : 30) * dt, n.y * (e.phase === 2 ? 38 : 30) * dt, locked);
      if (e.timer <= 0) {
        var roll = Math.random();
        if (roll < 0.34) {
          e.state = "wind";
          e.timer = 0.7;
          e.slamR = 6;
        } else if (roll < 0.68) {
          e.state = "volley";
          e.timer = 0.2;
          e.cd = 3;
        } else {
          e.state = "chargewind";
          e.timer = 0.45;
        }
      }
    }
    if (e.state === "wind") {
      e.slamR = 6 + (1 - e.timer / 0.7) * 28;
      e.flash = 0.1;
      if (e.timer <= 0) {
        e.state = "slam";
        e.timer = 0.2;
        if (dist(e.x, e.y, p.x, p.y) < 34 + p.r) hurtPlayer(2, e.x, e.y);
        addFx(e.x, e.y, PAL.ember1, 16, 60);
        shake = 7;
        if (e.phase === 2) {
          for (var k = 0; k < 8; k++) {
            var a = (k / 8) * TAU;
            run.shots.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 62,
              vy: Math.sin(a) * 62,
              r: 3,
              dmg: 1,
              life: 1.8,
              from: "enemy",
              kind: "bolt"
            });
          }
        }
      }
    }
    if (e.state === "slam" && e.timer <= 0) {
      e.state = "chase";
      e.timer = e.phase === 2 ? 0.7 : 1.05;
      e.slamR = 0;
    }
    if (e.state === "volley") {
      if (e.cd > 2.7) {
        var bn = norm(p.x - e.x, p.y - e.y);
        for (var i = -1; i <= 1; i++) {
          var aa = Math.atan2(bn.y, bn.x) + i * 0.22;
          run.shots.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(aa) * 88,
            vy: Math.sin(aa) * 88,
            r: 3,
            dmg: 1,
            life: 1.7,
            from: "enemy",
            kind: "bolt"
          });
        }
        e.cd = 2.6;
      }
      if (e.timer <= 0 && e.cd < 2.5) {
        e.state = "chase";
        e.timer = 0.8;
      }
    }
    if (e.state === "chargewind") {
      e.flash = 0.1;
      if (e.timer <= 0) {
        e.state = "charge";
        e.timer = 0.42;
        var cn = norm(p.x - e.x, p.y - e.y);
        e.vx = cn.x * 150;
        e.vy = cn.y * 150;
      }
    }
    if (e.state === "charge") {
      moveCircle(map, e, e.vx * dt, e.vy * dt, locked);
      if (d < e.r + p.r + 2) hurtPlayer(2, e.x, e.y);
      if (e.timer <= 0) {
        e.state = "chase";
        e.timer = 0.7;
        if (e.phase === 2 && livingEnemies() < 3) {
          run.enemies.push(makeEnemy({ t: "hound", x: 48, y: 64 }));
          run.enemies.push(makeEnemy({ t: "hound", x: 272, y: 64 }));
          showToast("窑守卫唤来灰犬。 The Warden calls ash hounds.");
        }
      }
    }
    if (d < e.r + p.r) hurtPlayer(1, e.x, e.y);
  }

  function updateShots(dt) {
    var map = MAPS[run.room];
    var locked = roomLocked(run.room);
    var p = run.player;
    for (var i = run.shots.length - 1; i >= 0; i--) {
      var s = run.shots[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      var dead = s.life <= 0 || solidAt(map, s.x, s.y, locked);
      if (!dead && s.from === "player") {
        for (var j = 0; j < run.enemies.length; j++) {
          var e = run.enemies[j];
          if (e.hp <= 0) continue;
          if (dist(s.x, s.y, e.x, e.y) < s.r + e.r) {
            hurtEnemy(e, s.dmg, s.x, s.y, 8);
            if (s.splash) {
              for (var k = 0; k < run.enemies.length; k++) {
                var o = run.enemies[k];
                if (o === e || o.hp <= 0) continue;
                if (dist(s.x, s.y, o.x, o.y) < s.splash + o.r) hurtEnemy(o, Math.max(1, s.dmg - 1), s.x, s.y, 6);
              }
              addFx(s.x, s.y, PAL.ember2, 10, 50);
            }
            dead = true;
            break;
          }
        }
      }
      if (!dead && s.from === "enemy") {
        if (dist(s.x, s.y, p.x, p.y) < s.r + p.r) {
          hurtPlayer(s.dmg, s.x, s.y);
          dead = true;
        }
      }
      if (dead) {
        addFx(s.x, s.y, s.from === "player" ? PAL.ember3 : PAL.ember1, 4, 24);
        run.shots.splice(i, 1);
      }
    }
  }

  function updateLoot(dt) {
    var p = run.player;
    for (var i = run.loot.length - 1; i >= 0; i--) {
      var L = run.loot[i];
      L.bob += dt * 4;
      L.life -= dt;
      if (L.life <= 0) {
        run.loot.splice(i, 1);
        continue;
      }
      if (dist(p.x, p.y, L.x, L.y) < 12) {
        if (L.kind === "shard") {
          p.shards += 1;
          var nextBonus = Math.min(3, (p.shards / 8) | 0);
          if (nextBonus > p.bonus) {
            p.bonus = nextBonus;
            showToast("余烬凝成锋芒。 Ember sharpens your strikes.");
          }
          beep(640, 0.05, "triangle", 0.03);
        } else if (L.kind === "flask") {
          p.hp = Math.min(p.maxHp, p.hp + 3);
          floatText(p.x, p.y - 12, "+3", PAL.ok);
          beep(500, 0.08, "triangle", 0.04);
        } else if (L.kind === "relic") {
          p.relic = true;
          run.upgradeTaken = true;
          p.maxHp += 2;
          p.hp = p.maxHp;
          showToast("窑印入手：生命与伤害提升。 Kilnbrand claimed.");
          beep(300, 0.1, "triangle", 0.05);
          beep(600, 0.16, "triangle", 0.04);
        }
        addFx(L.x, L.y, PAL.ember3, 8, 36);
        run.loot.splice(i, 1);
      }
    }
  }

  function updateFx(dt) {
    for (var i = run.fx.length - 1; i >= 0; i--) {
      var f = run.fx[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.life <= 0) run.fx.splice(i, 1);
    }
    for (var j = run.floats.length - 1; j >= 0; j--) {
      run.floats[j].life -= dt;
      run.floats[j].y -= 16 * dt;
      if (run.floats[j].life <= 0) run.floats.splice(j, 1);
    }
  }

  function updateHud() {
    if (!run) return;
    var p = run.player;
    hpValue.textContent = p.hp + "/" + p.maxHp;
    fillMeter(hpMeter, p.hp / p.maxHp);
    shardValue.textContent = String(p.shards);
    classValue.textContent = run.cls.name;
    var ready = p.skill <= 0;
    skillValue.textContent = ready ? "就绪" : p.skill.toFixed(1) + "s";
    fillMeter(skillMeter, ready ? 1 : 1 - p.skill / run.cls.skillCd);
  }

  function update(dt) {
    time += dt;
    if (toast.life > 0) toast.life -= dt;
    shake = Math.max(0, shake - dt * 18);
    if (state !== "play" || !run) return;
    run.time += dt;
    updatePlayer(dt);
    for (var i = 0; i < run.enemies.length; i++) updateEnemy(run.enemies[i], dt);
    updateShots(dt);
    updateLoot(dt);
    updateFx(dt);
    checkClear();
    updateHud();
  }

  function drawPixel(x, y, c) {
    ctx.fillStyle = c;
    ctx.fillRect(x | 0, y | 0, 1, 1);
  }

  function drawSprite(rows, pal, x, y, flip) {
    var h = rows.length;
    var w = rows[0].length;
    var ox = (x - w / 2) | 0;
    var oy = (y - h / 2) | 0;
    for (var j = 0; j < h; j++) {
      var row = rows[j];
      for (var i = 0; i < w; i++) {
        var ch = row.charAt(flip ? w - 1 - i : i);
        var col = pal[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(ox + i, oy + j, 1, 1);
      }
    }
  }

  var SPR = {
    ashblade: [
      "....kkkk....",
      "...kcccck...",
      "...kceeck...",
      "...kcccck...",
      "....krrk....",
      "...krrrrk...",
      "..krkrrkrk..",
      ".ksk.rr.ksk.",
      "....krrk....",
      "...kr..rk...",
      "...kr..rk...",
      "...kk..kk..."
    ],
    cinderbow: [
      "....kkkk....",
      "...kcccck...",
      "...kceeck...",
      "...kcccck...",
      "....kggk....",
      "...kggggk.b.",
      "..kgkggk.bb.",
      ".kgk.ggk.b..",
      "....kggk....",
      "...kg..gk...",
      "...kg..gk...",
      "...kk..kk..."
    ],
    kilnmonk: [
      "....kkkk....",
      "...kyyyy....",
      "...kyeeyk...",
      "...kyyyyk...",
      "....kyyk....",
      "...kyyyyk...",
      "..kykyykyk..",
      ".kyk.yy.kyk.",
      "....kyyk....",
      "...ky..yk...",
      "...ky..yk...",
      "...kk..kk..."
    ],
    hound: [
      "..kkkkkk..",
      ".krrrrrrk.",
      "krre..errk",
      "krrrrrrrrk",
      ".krrrrrrk.",
      "..kr..rk..",
      "..kk..kk.."
    ],
    spitter: [
      "...kkkk...",
      "..kmmmmmk.",
      ".kmmeemmk.",
      ".kmmmmmmk.",
      "..kmmmmk..",
      "...k..k...",
      "...k..k..."
    ],
    guard: [
      "..kkkkkkkk..",
      ".kssssssssk.",
      "ksse....essk",
      "kssssssssssk",
      ".kssssssssk.",
      "..kssssssk..",
      "..ks....sk..",
      "..kk....kk.."
    ],
    warden: [
      "....kkkkkkkk....",
      "...kffffffffk...",
      "..kffeeeeeeffk..",
      "..kfeek..kkeffk.",
      "..kffffffffffk..",
      ".kffffkkkkffffk.",
      ".kfffk....kfffk.",
      "..kffk....kffk..",
      "..kkk......kkk.."
    ]
  };

  var SPAL = {
    k: PAL.ink,
    c: PAL.pale,
    e: PAL.ember2,
    r: PAL.cloth2,
    s: PAL.iron,
    g: PAL.bow,
    y: PAL.monk,
    b: PAL.ember1,
    m: PAL.magma1,
    f: PAL.ember0
  };

  function drawRoom() {
    var map = MAPS[run ? run.room : "hub"];
    var theme = run ? ROOM_META[run.room].theme : "hall";
    var locked = run ? roomLocked(run.room) : false;
    for (var ty = 0; ty < ROWS; ty++) {
      for (var tx = 0; tx < COLS; tx++) {
        var ch = map[ty].charAt(tx);
        var x = tx * TILE;
        var y = ty * TILE;
        if (ch === "#") {
          ctx.fillStyle = PAL.basalt1;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = PAL.basalt3;
          ctx.fillRect(x, y, TILE, 2);
          ctx.fillStyle = PAL.basalt0;
          ctx.fillRect(x, y + TILE - 2, TILE, 2);
          if ((tx + ty) % 2 === 0) {
            ctx.fillStyle = PAL.basalt2;
            ctx.fillRect(x + 3, y + 6, 4, 2);
          }
        } else {
          var floor = theme === "garden" ? "#2a2820" : theme === "canal" || theme === "boss" ? "#221814" : "#241c18";
          ctx.fillStyle = floor;
          ctx.fillRect(x, y, TILE, TILE);
          if ((tx * 3 + ty * 5) % 7 === 0) {
            ctx.fillStyle = PAL.basalt2;
            ctx.fillRect(x + 4, y + 9, 3, 1);
          }
          if (ch === "~") {
            var pulse = 0.5 + 0.5 * Math.sin(time * 4 + tx + ty);
            ctx.fillStyle = pulse > 0.55 ? PAL.ember1 : PAL.magma1;
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = PAL.ember2;
            ctx.fillRect(x + 3, y + 4 + ((time * 8 + tx) % 6), 3, 2);
            ctx.fillStyle = PAL.magma0;
            ctx.fillRect(x, y, TILE, 1);
          } else if (ch === "G") {
            ctx.fillStyle = PAL.garden;
            ctx.fillRect(x + 2, y + 6, 12, 8);
            ctx.fillStyle = PAL.garden2;
            ctx.fillRect(x + 5, y + 3, 2, 8);
            ctx.fillRect(x + 9, y + 4, 2, 7);
            ctx.fillStyle = PAL.ash;
            ctx.fillRect(x + 4, y + 12, 8, 2);
          } else if (ch === "B") {
            ctx.fillStyle = PAL.basalt2;
            ctx.fillRect(x + 4, y + 8, 8, 7);
            ctx.fillStyle = PAL.iron;
            ctx.fillRect(x + 5, y + 6, 6, 3);
            var flick = Math.sin(time * 10 + tx) > 0;
            ctx.fillStyle = flick ? PAL.ember3 : PAL.ember2;
            ctx.fillRect(x + 6, y + 2, 4, 5);
            ctx.fillStyle = PAL.ember1;
            ctx.fillRect(x + 7, y + 1, 2, 3);
          } else if (ch === "P") {
            ctx.fillStyle = PAL.basalt2;
            ctx.fillRect(x + 3, y + 2, 10, 13);
            ctx.fillStyle = PAL.basalt3;
            ctx.fillRect(x + 3, y + 2, 10, 2);
            ctx.fillStyle = PAL.basalt0;
            ctx.fillRect(x + 4, y + 12, 8, 2);
          } else if (ch === "U") {
            ctx.fillStyle = PAL.basalt3;
            ctx.fillRect(x + 3, y + 10, 10, 4);
          } else if (ch === "N" || ch === "S") {
            ctx.fillStyle = PAL.basalt0;
            ctx.fillRect(x, y, TILE, TILE);
            if (locked) {
              ctx.fillStyle = PAL.iron;
              ctx.fillRect(x + 2, y + 2, 2, 12);
              ctx.fillRect(x + 7, y + 2, 2, 12);
              ctx.fillRect(x + 12, y + 2, 2, 12);
              ctx.fillStyle = PAL.iron2;
              ctx.fillRect(x + 1, y + 6, 14, 2);
            } else {
              ctx.fillStyle = PAL.ember0;
              ctx.fillRect(x + 3, y + 3, 10, 10);
              ctx.fillStyle = PAL.ember1;
              ctx.fillRect(x + 6, y + 5, 4, 6);
            }
          }
        }
      }
    }
  }

  function drawActorShadow(x, y, r) {
    ctx.fillStyle = "rgba(10,7,6,0.45)";
    ctx.fillRect((x - r) | 0, (y + r - 2) | 0, r * 2, 2);
  }

  function drawPlayer() {
    var p = run.player;
    if (p.inv > 0 && ((time * 20) | 0) % 2 === 0) return;
    drawActorShadow(p.x, p.y, 6);
    var flip = Math.cos(p.face) < 0;
    var spr = SPR[run.classId];
    drawSprite(spr, SPAL, p.x, p.y - 1, flip);
    if (p.hurt > 0) {
      ctx.fillStyle = "rgba(255,244,224,0.35)";
      ctx.fillRect((p.x - 6) | 0, (p.y - 8) | 0, 12, 14);
    }
    if (run.classId === "ashblade" && p.atk > run.cls.atkCd - 0.1) {
      ctx.strokeStyle = PAL.cream;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, p.face - 0.9, p.face + 0.9);
      ctx.stroke();
    }
  }

  function drawEnemy(e) {
    if (e.hp <= 0) return;
    drawActorShadow(e.x, e.y, e.r);
    var flip = Math.cos(e.face) < 0;
    if (e.t === "hound") drawSprite(SPR.hound, SPAL, e.x, e.y, flip);
    else if (e.t === "spitter") drawSprite(SPR.spitter, SPAL, e.x, e.y, flip);
    else if (e.t === "guard") drawSprite(SPR.guard, SPAL, e.x, e.y, flip);
    else drawSprite(SPR.warden, SPAL, e.x, e.y, flip);
    if (e.flash > 0 || e.state === "wind" || e.state === "chargewind") {
      ctx.fillStyle = "rgba(255,224,138,0.35)";
      ctx.fillRect((e.x - e.r) | 0, (e.y - e.r) | 0, e.r * 2, e.r * 2);
    }
    if (e.slamR > 0) {
      ctx.strokeStyle = PAL.ember2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.slamR, 0, TAU);
      ctx.stroke();
    }
    if (e.t === "warden" || e.t === "guard") {
      var bw = e.t === "warden" ? 28 : 16;
      ctx.fillStyle = PAL.ink;
      ctx.fillRect((e.x - bw / 2) | 0, (e.y - e.r - 6) | 0, bw, 3);
      ctx.fillStyle = PAL.ember1;
      ctx.fillRect((e.x - bw / 2) | 0, (e.y - e.r - 6) | 0, (bw * e.hp) / e.maxHp, 3);
    }
  }

  function drawShots() {
    for (var i = 0; i < run.shots.length; i++) {
      var s = run.shots[i];
      if (s.kind === "arrow") {
        ctx.fillStyle = PAL.cream;
        ctx.fillRect((s.x - 2) | 0, (s.y - 1) | 0, 4, 2);
        ctx.fillStyle = PAL.ember2;
        ctx.fillRect((s.x + (s.vx > 0 ? 1 : -2)) | 0, (s.y - 1) | 0, 2, 2);
      } else if (s.kind === "orb") {
        ctx.fillStyle = PAL.ember1;
        ctx.fillRect((s.x - 3) | 0, (s.y - 3) | 0, 6, 6);
        ctx.fillStyle = PAL.ember3;
        ctx.fillRect((s.x - 1) | 0, (s.y - 1) | 0, 2, 2);
      } else {
        ctx.fillStyle = PAL.ember1;
        ctx.fillRect((s.x - 2) | 0, (s.y - 2) | 0, 4, 4);
        ctx.fillStyle = PAL.ember3;
        ctx.fillRect(s.x | 0, s.y | 0, 1, 1);
      }
    }
  }

  function drawLoot() {
    for (var i = 0; i < run.loot.length; i++) {
      var L = run.loot[i];
      var y = L.y + Math.sin(L.bob) * 1.5;
      if (L.kind === "shard") {
        ctx.fillStyle = PAL.ember2;
        ctx.fillRect((L.x - 1) | 0, (y - 2) | 0, 3, 4);
        ctx.fillStyle = PAL.ember3;
        ctx.fillRect(L.x | 0, (y - 1) | 0, 1, 1);
      } else if (L.kind === "flask") {
        ctx.fillStyle = PAL.cloth2;
        ctx.fillRect((L.x - 2) | 0, (y - 3) | 0, 5, 6);
        ctx.fillStyle = PAL.ember3;
        ctx.fillRect((L.x - 1) | 0, (y - 4) | 0, 3, 2);
      } else {
        ctx.fillStyle = PAL.ember0;
        ctx.fillRect((L.x - 4) | 0, (y - 4) | 0, 8, 8);
        ctx.fillStyle = PAL.ember3;
        ctx.fillRect((L.x - 2) | 0, (y - 2) | 0, 4, 4);
      }
    }
  }

  function drawFx() {
    for (var i = 0; i < run.fx.length; i++) {
      var f = run.fx[i];
      ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
      if (f.ring) {
        ctx.strokeStyle = f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size * (1 - f.life / f.max) + 8, 0, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = f.color;
        ctx.fillRect(f.x | 0, f.y | 0, f.size, f.size);
      }
      ctx.globalAlpha = 1;
    }
    ctx.font = "8px monospace";
    for (var j = 0; j < run.floats.length; j++) {
      var t = run.floats[j];
      ctx.globalAlpha = clamp(t.life / 0.7, 0, 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x - 4, t.y);
      ctx.globalAlpha = 1;
    }
  }

  function drawTitleScene() {
    run = run || null;
    var fake = {
      room: "hub",
      cleared: { hub: true }
    };
    var prev = run;
    run = fake;
    drawRoom();
    run = prev;
    ctx.fillStyle = "rgba(18,12,10,0.28)";
    ctx.fillRect(0, 0, W, H);
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    var sx = shake ? rand(-shake, shake) : 0;
    var sy = shake ? rand(-shake, shake) : 0;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(sx, sy);
    if (state === "title" || !run || !run.player) {
      drawTitleScene();
    } else {
      drawRoom();
      drawLoot();
      for (var i = 0; i < run.enemies.length; i++) drawEnemy(run.enemies[i]);
      drawPlayer();
      drawShots();
      drawFx();
      if (run.room === "hub") {
        ctx.fillStyle = PAL.pale;
        ctx.font = "8px monospace";
        ctx.fillText("CINDER KEEP", 118, 92);
      }
      if (run.room === "boss" && run.enemies[0] && run.enemies[0].t === "warden" && run.enemies[0].hp > 0) {
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(70, 8, 180, 6);
        ctx.fillStyle = PAL.ember1;
        ctx.fillRect(70, 8, (180 * run.enemies[0].hp) / run.enemies[0].maxHp, 6);
        ctx.fillStyle = PAL.cream;
        ctx.font = "8px monospace";
        ctx.fillText("KILN WARDEN", 128, 22);
      }
    }
    ctx.restore();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = clamp((ts - lastTs) / 1000, 0, 0.05);
    lastTs = ts;
    update(dt);
    render();
    mouse.clicked = false;
    requestAnimationFrame(loop);
  }

  function canvasPoint(ev) {
    var rect = canvas.getBoundingClientRect();
    var x = ((ev.clientX - rect.left) / rect.width) * W;
    var y = ((ev.clientY - rect.top) / rect.height) * H;
    return { x: x, y: y };
  }

  function clearInput() {
    keys = {};
    mouse.down = false;
    touchAttack = false;
    touchSkill = false;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    stick.pid = null;
    updateKnob();
  }

  function setPaused(on) {
    if (on && state === "play") {
      state = "pause";
      clearInput();
      pauseEl.classList.remove("hidden");
      touchEl.classList.add("hidden");
    } else if (!on && state === "pause") {
      state = "play";
      clearInput();
      pauseEl.classList.add("hidden");
      if (wantTouch) touchEl.classList.remove("hidden");
      canvas.focus();
    }
  }

  function goTitle() {
    state = "title";
    run = null;
    pauseEl.classList.add("hidden");
    resultEl.classList.add("hidden");
    hud.classList.add("hidden");
    touchEl.classList.add("hidden");
    titleEl.classList.remove("hidden");
  }

  function bindClassButtons() {
    var cards = document.querySelectorAll(".class-card");
    for (var i = 0; i < cards.length; i++) {
      cards[i].addEventListener("click", function (ev) {
        ensureAudio();
        if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
        resetRun(ev.currentTarget.getAttribute("data-class"));
      });
    }
  }

  function updateKnob() {
    moveKnob.className = "knob";
    if (!stick.active) return;
    var ax = stick.x;
    var ay = stick.y;
    var ns = ay < -0.4 ? "n" : ay > 0.4 ? "s" : "";
    var ew = ax < -0.4 ? "w" : ax > 0.4 ? "e" : "";
    if (ns || ew) moveKnob.classList.add("k-" + ns + ew);
  }

  function onPad(ev, down) {
    var rect = movePad.getBoundingClientRect();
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
    updateKnob();
  }

  function enableTouch() {
    if (wantTouch) return;
    wantTouch = true;
    if (state === "play") touchEl.classList.remove("hidden");
  }

  window.addEventListener("keydown", function (ev) {
    keys[ev.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(ev.code) >= 0) ev.preventDefault();
    if (ev.code === "Escape" || ev.code === "KeyP") {
      if (state === "play") setPaused(true);
      else if (state === "pause") setPaused(false);
    }
    if ((state === "win" || state === "lose") && (ev.code === "Enter" || ev.code === "KeyR")) goTitle();
  });
  window.addEventListener("keyup", function (ev) {
    keys[ev.code] = false;
  });
  window.addEventListener("blur", function () {
    clearInput();
    if (state === "play") setPaused(true);
  });

  canvas.addEventListener("mousemove", function (ev) {
    var p = canvasPoint(ev);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener("mousedown", function (ev) {
    ensureAudio();
    canvas.focus();
    var p = canvasPoint(ev);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
  });
  window.addEventListener("mouseup", function () {
    mouse.down = false;
  });
  canvas.addEventListener("touchstart", function () {
    enableTouch();
  }, { passive: true });

  muteBtn.addEventListener("click", function () {
    muted = !muted;
    muteBtn.textContent = muted ? "静音 Muted" : "声音 Sound";
  });
  pauseBtn.addEventListener("click", function () {
    setPaused(true);
  });
  resumeBtn.addEventListener("click", function () {
    setPaused(false);
  });
  quitBtn.addEventListener("click", goTitle);
  restartBtn.addEventListener("click", goTitle);

  movePad.addEventListener("pointerdown", function (ev) {
    enableTouch();
    stick.pid = ev.pointerId;
    movePad.setPointerCapture(ev.pointerId);
    onPad(ev, true);
  });
  movePad.addEventListener("pointermove", function (ev) {
    if (stick.active && ev.pointerId === stick.pid) onPad(ev, true);
  });
  function endPad(ev) {
    if (ev.pointerId !== stick.pid) return;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    stick.pid = null;
    updateKnob();
  }
  movePad.addEventListener("pointerup", endPad);
  movePad.addEventListener("pointercancel", endPad);

  fireBtn.addEventListener("pointerdown", function (ev) {
    ev.preventDefault();
    touchAttack = true;
  });
  fireBtn.addEventListener("pointerup", function () {
    touchAttack = false;
  });
  fireBtn.addEventListener("pointercancel", function () {
    touchAttack = false;
  });
  skillBtn.addEventListener("pointerdown", function (ev) {
    ev.preventDefault();
    touchSkill = true;
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) enableTouch();

  bindClassButtons();
  canvas.focus();
  requestAnimationFrame(loop);
})();
