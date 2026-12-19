(function () {
  "use strict";

  var TILE = 40;
  var COLS = 32;
  var ROWS = 24;
  var WORLD_W = COLS * TILE;
  var WORLD_H = ROWS * TILE;
  var MAX_HP = 6;
  var BEST_KEY = "mist-crown-best";
  var TAU = Math.PI * 2;

  var MAP = [
    "################################",
    "#TTTT~~~~........~~~~.......TTT#",
    "#T.5.~~~~........~~~~....T.....#",
    "#T...~~~~...^4^^.~~~~..........#",
    "#TT~~~~~~...^.H^.....~~~~.^^^^.#",
    "#...........^^^^.........^.H^..#",
    "#TT..............PP......^^^^..#",
    "#................PP............#",
    "#....####.............~~~~~~...#",
    "#....#2.#...~~~~......~~3.~~...#",
    "#.........!.~~~~......~~..~~...#",
    "#....#..#...~~~~......~~~~~~...#",
    "#............~~........!!......#",
    "#..^^^^......~~......~~~~......#",
    "#..^.H^......~~......~~~~......#",
    "#..^^^^......~~................#",
    "#............~~........^^^^....#",
    "#......####............^.H^....#",
    "#......#1.#........PP..^^^^....#",
    "#......#..............PP.......#",
    "#......#..#....................#",
    "#..............A...............#",
    "#...........######.............#",
    "################################"
  ];

  var canvas = document.getElementById("view");
  var ctx = canvas.getContext("2d");
  var hud = document.getElementById("hud");
  var titleEl = document.getElementById("title");
  var pauseEl = document.getElementById("pause");
  var resultEl = document.getElementById("result");
  var touchEl = document.getElementById("touch");
  var bannerEl = document.getElementById("banner");
  var hudSeals = document.getElementById("hudSeals");
  var hudHp = document.getElementById("hudHp");
  var hudMount = document.getElementById("hudMount");
  var hudTime = document.getElementById("hudTime");
  var hpMeter = document.getElementById("hpMeter");
  var goalText = document.getElementById("goalText");
  var bestLine = document.getElementById("bestLine");
  var resultEye = document.getElementById("resultEye");
  var resultTitle = document.getElementById("resultTitle");
  var resultMedal = document.getElementById("resultMedal");
  var resultDetail = document.getElementById("resultDetail");
  var btnMute = document.getElementById("btnMute");
  var movePad = document.getElementById("movePad");
  var moveKnob = document.getElementById("moveKnob");
  var sealPips = document.querySelectorAll(".seal-pip");
  var mountBtns = document.querySelectorAll(".mnt");

  var PAL = {
    sky0: "#1a3038",
    sky1: "#2a4a52",
    grass: "#3d6a52",
    grass2: "#4a7a5c",
    trail: "#6a7a58",
    slope: "#6a5a48",
    slope2: "#7a6854",
    scree: "#8a7060",
    cliff: "#3a4448",
    cliff2: "#2a3236",
    pine: "#16382e",
    pine2: "#0e241e",
    cloud: "#d5e4ea",
    cloud2: "#b7cdd6",
    shrine: "#8a8478",
    shrine2: "#5c584e",
    gold: "#e2c06a",
    mist: "rgba(213,228,234,0.18)",
    ink: "#0c1418",
    cloak: "#2c4a58",
    cloak2: "#1a3038",
    skin: "#e2c8a8",
    deer: "#b56a3a",
    deer2: "#8a4a28",
    antler: "#e8d8b0",
    kite: "#9ad4e8",
    kite2: "#5aa0b8",
    wisp: "#c8e8f0",
    hurt: "#fff4e8"
  };

  var MOUNTS = {
    walk: { id: "walk", zh: "步行", en: "Walk", r: 9 },
    deer: { id: "deer", zh: "岭鹿", en: "Ridge Deer", r: 10 },
    kite: { id: "kite", zh: "云鸢", en: "Cloud Kite", r: 10 }
  };

  var keys = Object.create(null);
  var stick = { active: false, x: 0, y: 0, pid: null };
  var hopQueued = false;
  var actQueued = false;
  var wantTouch = false;
  var muted = false;
  var audioCtx = null;
  var W = 800;
  var H = 600;
  var dpr = 1;
  var zoom = 1;
  var lastTs = 0;
  var cam = { x: 0, y: 0 };
  var mist = [];
  var particles = [];
  var wisps = [];
  var seals = [];
  var shrines = [];
  var startPos = { x: 0, y: 0 };

  var state = {
    mode: "title",
    time: 0,
    hp: MAX_HP,
    seals: 0,
    hits: 0,
    bannerT: 0,
    shake: 0,
    best: readBest(),
    won: false
  };

  var player = resetPlayer();

  function resetPlayer() {
    return {
      x: startPos.x || TILE * 15.5,
      y: startPos.y || TILE * 21.5,
      vx: 0,
      vy: 0,
      face: 1,
      mount: "walk",
      hop: 0,
      hopCd: 0,
      inv: 0,
      checkpoint: { x: 0, y: 0, id: "A" },
      screeT: 0
    };
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash2(x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function fillMeter(el, ratio) {
    var n = clamp(Math.round(ratio * 10), 0, 10);
    el.setAttribute("data-fill", String(n));
  }

  function viewW() {
    return W / zoom;
  }

  function viewH() {
    return H / zoom;
  }

  function updateZoom() {
    zoom = clamp(Math.min(W / 720, H / 480), 1, 2.35);
  }

  function followTarget() {
    var vw = viewW();
    var vh = viewH();
    var tx = vw >= WORLD_W ? (WORLD_W - vw) * 0.5 : clamp(player.x - vw * 0.5, 0, WORLD_W - vw);
    var ty = vh >= WORLD_H ? (WORLD_H - vh) * 0.5 : clamp(player.y - vh * 0.5, 0, WORLD_H - vh);
    return { x: tx, y: ty };
  }

  function followCam(dt, instant) {
    var t = followTarget();
    if (instant) {
      cam.x = t.x;
      cam.y = t.y;
      return;
    }
    cam.x = lerp(cam.x, t.x, 1 - Math.exp(-8 * dt));
    cam.y = lerp(cam.y, t.y, 1 - Math.exp(-8 * dt));
  }

  function readBest() {
    try {
      var v = localStorage.getItem(BEST_KEY);
      return v ? parseFloat(v) : 0;
    } catch (e) {
      return 0;
    }
  }

  function writeBest(t) {
    try {
      localStorage.setItem(BEST_KEY, String(t));
    } catch (e) {}
  }

  function updateBestLine() {
    if (state.best > 0) {
      bestLine.textContent = "最佳 Best " + state.best.toFixed(2) + "s";
    } else {
      bestLine.textContent = "最佳 Best —";
    }
  }

  function tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return "#";
    return MAP[ty].charAt(tx);
  }

  function tileAtPx(x, y) {
    return tileAt((x / TILE) | 0, (y / TILE) | 0);
  }

  function isGap(ch) {
    return ch === "~";
  }

  function isSolidChar(ch, mount) {
    if (ch === "#" || ch === "T" || ch === "P") return true;
    if (ch === "~" && mount !== "kite") return true;
    return false;
  }

  function circleHits(x, y, r, mount) {
    var minx = ((x - r) / TILE) | 0;
    var maxx = ((x + r) / TILE) | 0;
    var miny = ((y - r) / TILE) | 0;
    var maxy = ((y + r) / TILE) | 0;
    var tx;
    var ty;
    for (ty = miny; ty <= maxy; ty++) {
      for (tx = minx; tx <= maxx; tx++) {
        if (!isSolidChar(tileAt(tx, ty), mount)) continue;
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

  function movePlayer(dx, dy) {
    var r = MOUNTS[player.mount].r;
    var nx = player.x + dx;
    if (!circleHits(nx, player.y, r, player.mount)) player.x = nx;
    var ny = player.y + dy;
    if (!circleHits(player.x, ny, r, player.mount)) player.y = ny;
    player.x = clamp(player.x, r + 1, WORLD_W - r - 1);
    player.y = clamp(player.y, r + 1, WORLD_H - r - 1);
  }

  function speedFor(mount, ch) {
    var slope = ch === "^" || ch === "!";
    var gap = ch === "~";
    if (mount === "walk") {
      if (slope) return 76;
      return 154;
    }
    if (mount === "deer") {
      if (slope) return 214;
      if (ch === "!") return 204;
      return 182;
    }
    if (gap) return 224;
    if (slope) return 124;
    return 164;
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
    o.type = type || "sine";
    o.frequency.value = freq;
    g.gain.value = gain || 0.04;
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  }

  function show(el) {
    el.classList.remove("is-hidden");
  }

  function hide(el) {
    el.classList.add("is-hidden");
  }

  function banner(text, t) {
    bannerEl.textContent = text;
    show(bannerEl);
    state.bannerT = t || 1.6;
  }

  function parseWorld() {
    seals = [];
    shrines = [];
    var y;
    var x;
    for (y = 0; y < ROWS; y++) {
      if (MAP[y].length !== COLS) {
        throw new Error("map row " + y + " length " + MAP[y].length);
      }
      for (x = 0; x < COLS; x++) {
        var ch = MAP[y].charAt(x);
        var px = x * TILE + TILE * 0.5;
        var py = y * TILE + TILE * 0.5;
        if (ch >= "1" && ch <= "5") {
          seals.push({ id: ch, x: px, y: py, taken: false, bob: hash2(x, y) * TAU });
        }
        if (ch === "A" || ch === "H") {
          shrines.push({
            id: ch + x + "," + y,
            kind: ch,
            x: px,
            y: py,
            lit: ch === "A"
          });
          if (ch === "A") {
            startPos.x = px;
            startPos.y = py + 10;
          }
        }
      }
    }
  }

  function spawnWisps() {
    wisps = [
      { x: TILE * 10.5, y: TILE * 18.2, ox: TILE * 10.5, oy: TILE * 18.2, ax: 46, ay: 18, sp: 1.1, ph: 0.2, r: 11 },
      { x: TILE * 8.2, y: TILE * 13.4, ox: TILE * 8.2, oy: TILE * 13.4, ax: 22, ay: 40, sp: 0.9, ph: 1.4, r: 11 },
      { x: TILE * 16.4, y: TILE * 8.5, ox: TILE * 16.4, oy: TILE * 8.5, ax: 50, ay: 16, sp: 1.25, ph: 2.1, r: 12 },
      { x: TILE * 22.5, y: TILE * 10.2, ox: TILE * 22.5, oy: TILE * 10.2, ax: 18, ay: 28, sp: 1.05, ph: 0.7, r: 12 },
      { x: TILE * 6.4, y: TILE * 4.6, ox: TILE * 6.4, oy: TILE * 4.6, ax: 20, ay: 26, sp: 0.85, ph: 2.8, r: 11 }
    ];
  }

  function spawnMist() {
    mist = [];
    var i;
    for (i = 0; i < 48; i++) {
      mist.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        r: 18 + Math.random() * 36,
        vx: 8 + Math.random() * 14,
        a: 0.08 + Math.random() * 0.12
      });
    }
  }

  function burst(x, y, color, n) {
    var i;
    for (i = 0; i < n; i++) {
      var a = Math.random() * TAU;
      var s = 30 + Math.random() * 70;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.3,
        r: 1.5 + Math.random() * 2.2,
        color: color
      });
    }
  }

  function nearestShrine(maxDist) {
    var best = null;
    var bestD = maxDist;
    var i;
    for (i = 0; i < shrines.length; i++) {
      var s = shrines[i];
      var dx = s.x - player.x;
      var dy = s.y - player.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  function setCheckpoint(shrine) {
    player.checkpoint.x = shrine.x;
    player.checkpoint.y = shrine.y + 12;
    player.checkpoint.id = shrine.id;
    shrine.lit = true;
  }

  function hurt(amount, kx, ky) {
    if (player.inv > 0 || state.mode !== "play") return;
    state.hp -= amount;
    state.hits += 1;
    player.inv = 1.05;
    state.shake = 0.35;
    player.vx += kx || 0;
    player.vy += ky || 0;
    beep(140, 0.16, "sawtooth", 0.05);
    burst(player.x, player.y, PAL.hurt, 10);
    if (state.hp <= 0) {
      state.hp = 0;
      endRun(false);
    }
  }

  function fallFromGap() {
    state.hp -= 1;
    state.hits += 1;
    player.inv = 1.2;
    player.mount = "walk";
    player.x = player.checkpoint.x;
    player.y = player.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    state.shake = 0.4;
    beep(90, 0.22, "triangle", 0.05);
    banner("坠入云隙，回到石祠 Fell through cloud — shrine recall", 1.8);
    if (state.hp <= 0) {
      state.hp = 0;
      endRun(false);
    }
  }

  function canStand(mount) {
    return !circleHits(player.x, player.y, MOUNTS[mount].r, mount);
  }

  function fitMount(mount) {
    if (canStand(mount)) return true;
    var r = MOUNTS[mount].r;
    var step;
    var i;
    for (step = 2; step <= 14; step += 2) {
      for (i = 0; i < 12; i++) {
        var a = (i / 12) * TAU;
        var nx = player.x + Math.cos(a) * step;
        var ny = player.y + Math.sin(a) * step;
        if (!circleHits(nx, ny, r, mount)) {
          player.x = nx;
          player.y = ny;
          return true;
        }
      }
    }
    return false;
  }

  function setMount(id) {
    if (state.mode !== "play") return;
    if (!MOUNTS[id] || player.mount === id) return;
    var prev = player.mount;
    if (prev === "kite" && id !== "kite" && isGap(tileAtPx(player.x, player.y))) {
      player.mount = id;
      fallFromGap();
      syncMountButtons();
      return;
    }
    if (!fitMount(id)) {
      banner("此处难换骑 Can't switch mount here", 1.2);
      beep(180, 0.08, "square", 0.03);
      return;
    }
    player.mount = id;
    player.hop = 0;
    syncMountButtons();
    if (id === "deer") beep(320, 0.1, "triangle", 0.04);
    else if (id === "kite") beep(520, 0.12, "sine", 0.04);
    else beep(240, 0.08, "sine", 0.03);
    if (id === "deer") banner("岭鹿踏坡 Ridge deer on the slope", 1.1);
    if (id === "kite") banner("云鸢张翼 Cloud kite opens", 1.1);
    if (id === "walk") banner("步行探径 Walking the trail", 1.0);
  }

  function cycleMount(dir) {
    var order = ["walk", "deer", "kite"];
    var i = order.indexOf(player.mount);
    i = (i + dir + 3) % 3;
    setMount(order[i]);
  }

  function syncMountButtons() {
    var i;
    for (i = 0; i < mountBtns.length; i++) {
      var on = mountBtns[i].getAttribute("data-mount") === player.mount;
      mountBtns[i].classList.toggle("is-on", on);
    }
  }

  function collectSeals() {
    var i;
    for (i = 0; i < seals.length; i++) {
      var s = seals[i];
      if (s.taken) continue;
      var dx = s.x - player.x;
      var dy = s.y - player.y;
      if (dx * dx + dy * dy < 46 * 46) {
        s.taken = true;
        state.seals += 1;
        burst(s.x, s.y, PAL.gold, 16);
        beep(660, 0.16, "sine", 0.05);
        banner("岭印 " + s.id + " / 5  Seal " + s.id, 1.4);
        if (state.seals >= 5) {
          banner("五印齐了，返回径口石祠 All seals found — return to the trailhead", 2.2);
        }
      }
    }
  }

  function tryInteract() {
    var shrine = nearestShrine(40);
    if (!shrine) return false;
    if (shrine.kind === "A" && state.seals >= 5) {
      endRun(true);
      return true;
    }
    setCheckpoint(shrine);
    if (state.hp < MAX_HP) state.hp = Math.min(MAX_HP, state.hp + 1);
    beep(440, 0.14, "triangle", 0.04);
    banner(shrine.kind === "A" ? "径口石祠已铭记 Trailhead shrine remembers" : "石祠歇脚 Shrine checkpoint", 1.3);
    burst(shrine.x, shrine.y, PAL.gold, 8);
    return true;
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
    state.time += dt;
    if (player.inv > 0) player.inv -= dt;
    if (player.hopCd > 0) player.hopCd -= dt;
    if (player.hop > 0) player.hop -= dt;
    if (state.shake > 0) state.shake -= dt;
    if (state.bannerT > 0) {
      state.bannerT -= dt;
      if (state.bannerT <= 0) hide(bannerEl);
    }

    var v = inputVec();
    var ch = tileAtPx(player.x, player.y);
    var maxSp = speedFor(player.mount, ch);
    var accel = player.mount === "walk" ? 980 : 1120;
    if (v.x || v.y) {
      player.vx += v.x * accel * dt;
      player.vy += v.y * accel * dt;
      if (v.x) player.face = v.x > 0 ? 1 : -1;
    } else {
      var damp = Math.exp(-10 * dt);
      player.vx *= damp;
      player.vy *= damp;
    }
    var spd = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
    if (spd > maxSp) {
      player.vx = (player.vx / spd) * maxSp;
      player.vy = (player.vy / spd) * maxSp;
    }

    if ((hopQueued || actQueued) && player.hopCd <= 0) {
      if (!tryInteract()) {
        player.hop = 0.28;
        player.hopCd = 0.42;
        player.inv = Math.max(player.inv, 0.18);
        beep(300, 0.07, "sine", 0.03);
      }
    }
    hopQueued = false;
    actQueued = false;

    movePlayer(player.vx * dt, player.vy * dt);

    ch = tileAtPx(player.x, player.y);
    if (player.mount !== "kite" && isGap(ch)) fallFromGap();

    if (ch === "!" && player.mount === "walk" && player.hop <= 0) {
      player.screeT += dt;
      if (player.screeT > 0.7) {
        player.screeT = 0;
        hurt(1, -player.vx * 0.4, -player.vy * 0.4);
        banner("碎石刮伤 Loose scree", 0.9);
      }
    } else {
      player.screeT = 0;
    }

    var i;
    for (i = 0; i < wisps.length; i++) {
      var w = wisps[i];
      w.ph += dt * w.sp;
      w.x = w.ox + Math.cos(w.ph) * w.ax;
      w.y = w.oy + Math.sin(w.ph * 1.3) * w.ay;
      var dx = w.x - player.x;
      var dy = w.y - player.y;
      var rr = w.r + MOUNTS[player.mount].r - 2;
      if (dx * dx + dy * dy < rr * rr) {
        hurt(1, dx === 0 && dy === 0 ? 80 : (dx / (Math.abs(dx) + Math.abs(dy))) * -140, (dy / (Math.abs(dx) + Math.abs(dy) || 1)) * -140);
      }
    }

    collectSeals();

    var shrine = nearestShrine(40);
    if (shrine && shrine.kind === "H") setCheckpoint(shrine);
    if (shrine && shrine.kind === "A" && state.seals >= 5) {
      endRun(true);
    }

    followCam(dt, false);
  }

  function updateFx(dt) {
    var i;
    for (i = 0; i < mist.length; i++) {
      mist[i].x += mist[i].vx * dt;
      if (mist[i].x > WORLD_W + 40) mist[i].x = -40;
    }
    for (i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    updateZoom();
  }

  function drawTile(tx, ty, t) {
    var ch = tileAt(tx, ty);
    var x = tx * TILE - cam.x;
    var y = ty * TILE - cam.y;
    if (x > viewW() + TILE || y > viewH() + TILE || x < -TILE || y < -TILE) return;
    var n = hash2(tx, ty);
    if (ch === "#") {
      ctx.fillStyle = n > 0.5 ? PAL.cliff : PAL.cliff2;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(x + 4, y + 3, TILE - 10, 4);
      return;
    }
    if (ch === "~") {
      var wave = Math.sin(t * 1.4 + tx * 0.4 + ty * 0.3) * 0.5 + 0.5;
      ctx.fillStyle = wave > 0.5 ? PAL.cloud : PAL.cloud2;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.ellipse(x + 14 + wave * 8, y + 18, 12, 6, 0, 0, TAU);
      ctx.fill();
      return;
    }
    if (ch === "^") {
      ctx.fillStyle = n > 0.5 ? PAL.slope : PAL.slope2;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      ctx.strokeStyle = "rgba(40,28,18,0.25)";
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 28);
      ctx.lineTo(x + 20, y + 10);
      ctx.lineTo(x + 36, y + 26);
      ctx.stroke();
      return;
    }
    if (ch === "!") {
      ctx.fillStyle = PAL.scree;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      ctx.fillStyle = "#5a4638";
      ctx.fillRect(x + 8, y + 12, 5, 4);
      ctx.fillRect(x + 22, y + 20, 6, 4);
      ctx.fillRect(x + 14, y + 28, 4, 3);
      return;
    }
    ctx.fillStyle = n > 0.55 ? PAL.grass : PAL.grass2;
    if (ch === "." || ch === "A" || ch === "H" || (ch >= "1" && ch <= "5")) {
      ctx.fillStyle = n > 0.5 ? PAL.trail : PAL.grass;
    }
    ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
    if (ch === "T" || ch === "P") {
      ctx.fillStyle = PAL.pine2;
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 6);
      ctx.lineTo(x + 34, y + 30);
      ctx.lineTo(x + 6, y + 30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PAL.pine;
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 12);
      ctx.lineTo(x + 31, y + 32);
      ctx.lineTo(x + 9, y + 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#3a2a1c";
      ctx.fillRect(x + 18, y + 30, 4, 8);
    }
  }

  function drawShrine(s, t) {
    var x = s.x - cam.x;
    var y = s.y - cam.y;
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 16, 6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PAL.shrine2;
    ctx.fillRect(x - 12, y - 4, 24, 16);
    ctx.fillStyle = PAL.shrine;
    ctx.fillRect(x - 14, y - 10, 28, 8);
    ctx.fillStyle = s.lit ? PAL.gold : "#6a6458";
    ctx.beginPath();
    ctx.arc(x, y - 16, 4 + Math.sin(t * 3 + s.x) * 0.6, 0, TAU);
    ctx.fill();
    if (s.kind === "A") {
      ctx.strokeStyle = state.seals >= 5 ? PAL.gold : "rgba(226,192,106,0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 18, y - 22, 36, 40);
    }
  }

  function drawSeal(s, t) {
    if (s.taken) return;
    var x = s.x - cam.x;
    var y = s.y - cam.y + Math.sin(t * 2.4 + s.bob) * 3;
    ctx.fillStyle = "rgba(226,192,106,0.22)";
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PAL.gold;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
    ctx.fillStyle = "#3a2a10";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(s.id, x, y + 4);
  }

  function drawWisp(w, t) {
    var x = w.x - cam.x;
    var y = w.y - cam.y;
    ctx.globalAlpha = 0.55 + Math.sin(t * 4 + w.ph) * 0.15;
    ctx.fillStyle = PAL.wisp;
    ctx.beginPath();
    ctx.ellipse(x, y, 12, 8, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(x - 8, y + 2, 7, 5, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPlayer(t) {
    var x = player.x - cam.x;
    var hop = player.hop > 0 ? Math.sin((0.28 - player.hop) / 0.28 * Math.PI) * 10 : 0;
    var y = player.y - cam.y - hop;
    var flash = player.inv > 0 && ((t * 16) | 0) % 2 === 0;
    if (flash) ctx.globalAlpha = 0.45;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(x, player.y - cam.y + 10, 12, 5, 0, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(player.face * 1.18, 1.18);

    if (player.mount === "deer") {
      ctx.fillStyle = PAL.deer2;
      ctx.fillRect(-14, 2, 5, 10);
      ctx.fillRect(-4, 3, 5, 10);
      ctx.fillRect(6, 3, 5, 10);
      ctx.fillRect(12, 2, 4, 10);
      ctx.fillStyle = PAL.deer;
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 8, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(14, -6, 6, 5, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = PAL.antler;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, -10);
      ctx.lineTo(10, -20);
      ctx.moveTo(14, -10);
      ctx.lineTo(20, -19);
      ctx.stroke();
      ctx.fillStyle = PAL.cloak;
      ctx.fillRect(-6, -16, 12, 12);
      ctx.fillStyle = PAL.skin;
      ctx.beginPath();
      ctx.arc(0, -20, 5, 0, TAU);
      ctx.fill();
    } else if (player.mount === "kite") {
      ctx.fillStyle = PAL.kite2;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(20, -2);
      ctx.lineTo(0, 12);
      ctx.lineTo(-20, -2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PAL.kite;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#d8c8a0";
      ctx.fillRect(-7, 8, 14, 8);
      ctx.fillStyle = PAL.cloak;
      ctx.fillRect(-5, -6, 10, 12);
      ctx.fillStyle = PAL.skin;
      ctx.beginPath();
      ctx.arc(0, -10, 5, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = PAL.cloak2;
      ctx.fillRect(-7, -4, 14, 16);
      ctx.fillStyle = PAL.cloak;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(0, -16);
      ctx.lineTo(10, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PAL.skin;
      ctx.beginPath();
      ctx.arc(0, -18, 5.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "#c9b48a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, -8);
      ctx.lineTo(12, 10);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawMinimap() {
    var mw = 92;
    var mh = 70;
    var ox = W - mw - 12;
    var oy = H - mh - 12;
    if (wantTouch) oy = H - mh - 150;
    ctx.fillStyle = "rgba(12,20,24,0.72)";
    ctx.fillRect(ox, oy, mw, mh);
    ctx.strokeStyle = "rgba(213,228,234,0.25)";
    ctx.strokeRect(ox, oy, mw, mh);
    var sx = mw / COLS;
    var sy = mh / ROWS;
    var y;
    var x;
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var ch = MAP[y].charAt(x);
        if (ch === "#") ctx.fillStyle = "#2a3236";
        else if (ch === "T" || ch === "P") ctx.fillStyle = "#16382e";
        else if (ch === "~") ctx.fillStyle = "#9bb8c4";
        else if (ch === "^") ctx.fillStyle = "#6a5a48";
        else ctx.fillStyle = "#3d6a52";
        ctx.fillRect(ox + x * sx, oy + y * sy, sx + 0.4, sy + 0.4);
      }
    }
    var i;
    for (i = 0; i < seals.length; i++) {
      if (seals[i].taken) continue;
      ctx.fillStyle = PAL.gold;
      ctx.fillRect(ox + (seals[i].x / TILE) * sx - 1, oy + (seals[i].y / TILE) * sy - 1, 3, 3);
    }
    ctx.fillStyle = "#fff4e0";
    ctx.beginPath();
    ctx.arc(ox + (player.x / TILE) * sx, oy + (player.y / TILE) * sy, 2.4, 0, TAU);
    ctx.fill();
  }

  function drawWorld(t) {
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, PAL.sky0);
    sky.addColorStop(1, PAL.sky1);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.scale(zoom, zoom);

    var vw = viewW();
    var vh = viewH();
    var x0 = Math.max(0, (cam.x / TILE) | 0);
    var y0 = Math.max(0, (cam.y / TILE) | 0);
    var x1 = Math.min(COLS - 1, ((cam.x + vw) / TILE) | 0);
    var y1 = Math.min(ROWS - 1, ((cam.y + vh) / TILE) | 0);
    var y;
    var x;
    for (y = y0; y <= y1; y++) {
      for (x = x0; x <= x1; x++) drawTile(x, y, t);
    }

    var i;
    for (i = 0; i < shrines.length; i++) drawShrine(shrines[i], t);
    for (i = 0; i < seals.length; i++) drawSeal(seals[i], t);
    for (i = 0; i < wisps.length; i++) drawWisp(wisps[i], t);
    if (state.mode !== "title") drawPlayer(t);

    for (i = 0; i < mist.length; i++) {
      var m = mist[i];
      ctx.globalAlpha = m.a;
      ctx.fillStyle = PAL.cloud;
      ctx.beginPath();
      ctx.ellipse(m.x - cam.x, m.y - cam.y, m.r, m.r * 0.45, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (state.mode === "play" || state.mode === "pause") drawMinimap();
  }

  function render(t) {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 8 * state.shake, (Math.random() - 0.5) * 6 * state.shake);
    }
    drawWorld(t);
    ctx.restore();
  }

  function syncHud() {
    hudSeals.textContent = state.seals + " / 5";
    hudHp.textContent = state.hp + " / " + MAX_HP;
    fillMeter(hpMeter, state.hp / MAX_HP);
    var m = MOUNTS[player.mount];
    hudMount.textContent = m.zh + " " + m.en;
    hudTime.textContent = state.time.toFixed(2);
    var i;
    for (i = 0; i < sealPips.length; i++) {
      var id = sealPips[i].getAttribute("data-seal");
      var taken = false;
      var k;
      for (k = 0; k < seals.length; k++) {
        if (seals[k].id === id && seals[k].taken) taken = true;
      }
      sealPips[i].classList.toggle("is-on", taken);
    }
    if (state.seals >= 5) {
      goalText.textContent = "五印已齐。回到径口石祠，雾冠自启。All seals held. Return to the trailhead shrine.";
    } else {
      goalText.textContent = "沿雾径寻回五枚岭印。岭鹿走坡，云鸢渡隙。Find five ridge seals. Deer takes slopes; kite crosses gaps.";
    }
  }

  function startRun() {
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    parseWorld();
    spawnWisps();
    player = resetPlayer();
    player.checkpoint.x = startPos.x;
    player.checkpoint.y = startPos.y;
    player.checkpoint.id = "A";
    state.mode = "play";
    state.time = 0;
    state.hp = MAX_HP;
    state.seals = 0;
    state.hits = 0;
    state.shake = 0;
    state.won = false;
    followCam(0, true);
    hide(titleEl);
    hide(pauseEl);
    hide(resultEl);
    hide(bannerEl);
    show(hud);
    if (wantTouch) show(touchEl);
    else hide(touchEl);
    syncMountButtons();
    canvas.focus();
    banner("雾径开启 The ridge path opens", 1.4);
    beep(380, 0.12, "sine", 0.04);
  }

  function pauseGame() {
    if (state.mode !== "play") return;
    state.mode = "pause";
    show(pauseEl);
    hide(touchEl);
  }

  function resumeGame() {
    if (state.mode !== "pause") return;
    state.mode = "play";
    hide(pauseEl);
    if (wantTouch) show(touchEl);
    canvas.focus();
  }

  function goTitle() {
    state.mode = "title";
    hide(pauseEl);
    hide(resultEl);
    hide(hud);
    hide(touchEl);
    hide(bannerEl);
    show(titleEl);
    updateBestLine();
  }

  function endRun(won) {
    state.mode = "result";
    state.won = won;
    hide(touchEl);
    hide(pauseEl);
    hide(bannerEl);
    show(resultEl);
    if (won) {
      resultEye.textContent = "归祠 Return";
      resultTitle.textContent = "岭印归位 Seals Restored";
      resultMedal.className = "medal finish";
      var rank = "雾行 Mist Walk";
      if (state.time < 90 && state.hits <= 2) rank = "雾冠 Mist Crown";
      else if (state.time < 140) rank = "岭行 Ridge Stride";
      resultMedal.textContent = rank;
      resultDetail.textContent = "用时 Time " + state.time.toFixed(2) + "s · 受伤 Hits " + state.hits;
      if (!state.best || state.time < state.best) {
        state.best = state.time;
        writeBest(state.best);
      }
      beep(620, 0.2, "sine", 0.05);
    } else {
      resultEye.textContent = "雾失 Lost";
      resultTitle.textContent = "心气散尽 Vitality Gone";
      resultMedal.className = "medal fail";
      resultMedal.textContent = "未归 Unreturned";
      resultDetail.textContent = "岭印 Seals " + state.seals + " / 5 · 可从标题再入岭。Retry from the title or restart.";
      beep(110, 0.24, "sawtooth", 0.05);
    }
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    var t = ts / 1000;
    if (state.mode === "play") updatePlay(dt);
    if (state.mode === "title") {
      var vw = viewW();
      var vh = viewH();
      cam.x = vw >= WORLD_W ? (WORLD_W - vw) * 0.5 : (Math.sin(t * 0.07) * 0.5 + 0.5) * (WORLD_W - vw);
      cam.y = vh >= WORLD_H ? (WORLD_H - vh) * 0.5 : (Math.cos(t * 0.05) * 0.5 + 0.5) * (WORLD_H - vh);
    }
    updateFx(dt);
    render(t);
    if (state.mode === "play" || state.mode === "pause") syncHud();
    requestAnimationFrame(frame);
  }

  function updateKnob() {
    var max = 28;
    moveKnob.style.transform = "translate(" + (stick.x * max) + "px," + (stick.y * max) + "px)";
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
    if (state.mode === "play") show(touchEl);
  }

  function onKey(ev, down) {
    keys[ev.code] = down;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(ev.code) >= 0) {
      ev.preventDefault();
    }
    if (!down) return;
    if (ev.code === "KeyP" || ev.code === "Escape") {
      if (state.mode === "play") pauseGame();
      else if (state.mode === "pause") resumeGame();
    }
    if (ev.code === "KeyR") {
      if (state.mode === "play" || state.mode === "pause" || state.mode === "result") startRun();
    }
    if ((ev.code === "Enter" || ev.code === "Space") && state.mode === "title") startRun();
    if (state.mode !== "play") return;
    if (ev.code === "Digit1" || ev.code === "Numpad1") setMount("walk");
    if (ev.code === "Digit2" || ev.code === "Numpad2") setMount("deer");
    if (ev.code === "Digit3" || ev.code === "Numpad3") setMount("kite");
    if (ev.code === "KeyQ") cycleMount(-1);
    if (ev.code === "KeyE") cycleMount(1);
    if (ev.code === "Space") {
      hopQueued = true;
    }
  }

  function boot() {
    parseWorld();
    spawnWisps();
    spawnMist();
    resize();
    updateBestLine();
    player = resetPlayer();

    window.addEventListener("resize", resize);
    window.addEventListener("keydown", function (ev) { onKey(ev, true); });
    window.addEventListener("keyup", function (ev) { onKey(ev, false); });
    window.addEventListener("blur", function () {
      keys = Object.create(null);
      stick.active = false;
      stick.x = 0;
      stick.y = 0;
      updateKnob();
      if (state.mode === "play") pauseGame();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state.mode === "play") pauseGame();
    });

    document.getElementById("btnStart").addEventListener("click", startRun);
    document.getElementById("btnPause").addEventListener("click", pauseGame);
    document.getElementById("btnResume").addEventListener("click", resumeGame);
    document.getElementById("btnRestartPause").addEventListener("click", startRun);
    document.getElementById("btnAgain").addEventListener("click", startRun);
    document.getElementById("btnTitle").addEventListener("click", goTitle);
    btnMute.addEventListener("click", function () {
      muted = !muted;
      btnMute.textContent = muted ? "静音 Muted" : "声音 Sound";
    });

    var i;
    for (i = 0; i < mountBtns.length; i++) {
      mountBtns[i].addEventListener("click", function (ev) {
        enableTouch();
        setMount(ev.currentTarget.getAttribute("data-mount"));
      });
    }
    document.getElementById("btnAct").addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      enableTouch();
      actQueued = true;
    });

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

    canvas.addEventListener("pointerdown", function () { canvas.focus(); });
    canvas.addEventListener("touchstart", function () { enableTouch(); }, { passive: true });
    if (window.matchMedia && (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900)) {
      enableTouch();
    }

    requestAnimationFrame(frame);
  }

  boot();
})();
