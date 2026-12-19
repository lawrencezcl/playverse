(function () {
  "use strict";

  var canvas = document.getElementById("view");
  var ctx = canvas.getContext("2d");
  var hud = document.getElementById("hud");
  var titleEl = document.getElementById("title");
  var pauseEl = document.getElementById("pause");
  var resultEl = document.getElementById("result");
  var touchEl = document.getElementById("touch");
  var bannerEl = document.getElementById("banner");
  var goalText = document.getElementById("goalText");
  var hudTime = document.getElementById("hudTime");
  var hudSeals = document.getElementById("hudSeals");
  var hudFalls = document.getElementById("hudFalls");
  var hudBest = document.getElementById("hudBest");
  var hudCp = document.getElementById("hudCp");
  var progressEl = document.querySelector(".progress");
  var bestLine = document.getElementById("bestLine");
  var resultEye = document.getElementById("resultEye");
  var resultTitle = document.getElementById("resultTitle");
  var resultMedal = document.getElementById("resultMedal");
  var resultDetail = document.getElementById("resultDetail");
  var btnMute = document.getElementById("btnMute");
  var movePad = document.getElementById("movePad");
  var moveKnob = document.getElementById("moveKnob");
  var btnJump = document.getElementById("btnJump");

  var BEST_KEY = "keyridge-dash-best";
  var SEAL_COUNT = 8;
  var HW = 0.30;
  var PH = 1.22;
  var GRAV = 34;
  var JUMP_V = 12.6;
  var MAX_SPD = 10.8;
  var ACCEL = 78;
  var AIR_ACCEL = 48;
  var FRICTION = 46;
  var COYOTE = 0.13;
  var BUFFER = 0.13;
  var STEP = 0.56;

  var CP_LABEL = [
    "山门 Gate",
    "中庭 Court",
    "杉台 Terrace"
  ];

  var PLATS = [
    { x: 0.0, z: 0.0, w: 5.6, d: 4.8, y: 0.00, kind: "court", cp: 0, glyph: "岭" },
    { x: 6.4, z: 0.35, w: 2.8, d: 2.6, y: 0.42, kind: "stone", glyph: "径" },
    { x: 9.8, z: -0.45, w: 2.7, d: 2.5, y: 0.88, kind: "stone", glyph: "雾", seal: 0 },
    { x: 13.2, z: 0.55, w: 2.6, d: 2.4, y: 1.22, kind: "stone", glyph: "苔" },
    { x: 16.7, z: -0.30, w: 3.1, d: 2.8, y: 1.52, kind: "stone", glyph: "杉" },
    { x: 20.6, z: 0.65, w: 2.6, d: 2.4, y: 1.96, kind: "stone", glyph: "灯", seal: 1 },
    { x: 24.0, z: -0.50, w: 2.6, d: 2.4, y: 2.32, kind: "stone", glyph: "石" },
    { x: 27.6, z: 0.15, w: 3.6, d: 3.2, y: 2.52, kind: "court", cp: 1, glyph: "庭" },
    { x: 27.7, z: 3.55, w: 2.4, d: 2.2, y: 2.68, kind: "stone", glyph: "印", seal: 2 },
    { x: 31.7, z: -0.20, w: 2.6, d: 2.4, y: 2.82, kind: "stone", glyph: "夜" },
    { x: 35.2, z: 0.35, w: 2.8, d: 2.5, y: 3.04, kind: "drift", glyph: "流", move: { axis: "z", amp: 0.85, spd: 1.15, ph: 0.4 } },
    { x: 39.0, z: -0.30, w: 2.6, d: 2.4, y: 3.28, kind: "stone", glyph: "月", seal: 3 },
    { x: 42.5, z: 0.55, w: 2.6, d: 2.4, y: 3.54, kind: "stone", glyph: "风" },
    { x: 46.0, z: -0.25, w: 2.9, d: 2.6, y: 3.78, kind: "stone", glyph: "纸", seal: 4 },
    { x: 49.9, z: 0.10, w: 3.7, d: 3.2, y: 4.00, kind: "court", cp: 2, glyph: "台" },
    { x: 54.0, z: 0.60, w: 2.6, d: 2.4, y: 4.24, kind: "stone", glyph: "阶" },
    { x: 57.4, z: -0.35, w: 2.5, d: 2.3, y: 4.68, kind: "stone", glyph: "峰", seal: 5 },
    { x: 60.8, z: 0.50, w: 2.6, d: 2.4, y: 4.44, kind: "stone", glyph: "泉" },
    { x: 64.4, z: -0.30, w: 2.7, d: 2.4, y: 4.62, kind: "drift", glyph: "渡", move: { axis: "x", amp: 0.75, spd: 1.05, ph: 1.2 } },
    { x: 68.4, z: 0.40, w: 2.6, d: 2.4, y: 4.86, kind: "stone", glyph: "灯", seal: 6 },
    { x: 72.0, z: -0.35, w: 2.7, d: 2.4, y: 5.06, kind: "stone", glyph: "守" },
    { x: 75.6, z: 0.45, w: 2.6, d: 2.4, y: 5.26, kind: "stone", glyph: "印", seal: 7 },
    { x: 79.6, z: 0.10, w: 5.2, d: 4.4, y: 5.42, kind: "gate", glyph: "门" }
  ];

  var keys = Object.create(null);
  var stick = { x: 0, y: 0, active: false, pid: null };
  var jumpHeld = false;
  var jumpQueued = false;
  var wantTouch = false;
  var muted = false;
  var audioCtx = null;

  var W = 800;
  var H = 600;
  var dpr = 1;
  var lastTs = 0;
  var worldT = 0;

  var cam = { x: -1.4, y: 1.2, z: 0 };
  var stars = [];
  var motes = [];
  var particles = [];
  var lanterns = [];
  var posts = [];

  var state = {
    mode: "title",
    time: 0,
    seals: 0,
    falls: 0,
    cp: 0,
    bannerT: 0,
    shake: 0,
    best: readBest(),
    fade: 0
  };

  var player = resetPlayer();
  var seals = [];

  function resetPlayer() {
    return {
      x: -0.6,
      y: 0,
      z: 0.1,
      vx: 0,
      vy: 0,
      vz: 0,
      face: 1,
      onGround: true,
      coyote: 0,
      buffer: 0,
      stand: 0,
      squash: 0,
      carryX: 0,
      carryZ: 0
    };
  }

  function readBest() {
    try {
      var v = localStorage.getItem(BEST_KEY);
      if (!v) return null;
      var n = parseFloat(v);
      return isFinite(n) ? n : null;
    } catch (err) {
      return null;
    }
  }

  function writeBest(t) {
    try {
      localStorage.setItem(BEST_KEY, String(t));
    } catch (err) {}
  }

  function formatTime(t) {
    if (t == null) return "—";
    return t.toFixed(2);
  }

  function platLive(p) {
    var x = p.x;
    var z = p.z;
    if (p.move) {
      var o = Math.sin(worldT * p.move.spd + p.move.ph) * p.move.amp;
      if (p.move.axis === "x") x += o;
      else z += o;
    }
    return { x: x, z: z, y: p.y, w: p.w, d: p.d };
  }

  function boundsOf(p) {
    var live = platLive(p);
    return {
      x0: live.x - live.w * 0.5,
      x1: live.x + live.w * 0.5,
      z0: live.z - live.d * 0.5,
      z1: live.z + live.d * 0.5,
      y: live.y,
      thick: p.kind === "court" || p.kind === "gate" ? 0.95 : 0.72,
      live: live,
      ref: p
    };
  }

  function overlapXZ(b, pad) {
    pad = pad || 0;
    return player.x + HW > b.x0 + pad &&
      player.x - HW < b.x1 - pad &&
      player.z + HW > b.z0 + pad &&
      player.z - HW < b.z1 - pad;
  }

  function feetOn(b) {
    return player.x >= b.x0 + 0.02 &&
      player.x <= b.x1 - 0.02 &&
      player.z >= b.z0 + 0.02 &&
      player.z <= b.z1 - 0.02;
  }

  function buildDecor() {
    var i;
    lanterns = [];
    posts = [];
    seals = [];
    for (i = 0; i < PLATS.length; i++) {
      var p = PLATS[i];
      if (p.seal != null) {
        seals.push({
          id: p.seal,
          plat: i,
          ox: 0,
          oy: 1.55,
          oz: 0,
          taken: false,
          bob: i * 0.7
        });
      }
      if (p.kind === "court" || p.kind === "gate" || i % 3 === 0) {
        posts.push({ plat: i, ox: -p.w * 0.38, oz: p.d * 0.32, h: 2.4 + (i % 3) * 0.2 });
        posts.push({ plat: i, ox: p.w * 0.36, oz: -p.d * 0.30, h: 2.1 + (i % 2) * 0.25 });
      }
      if (i % 2 === 0) {
        lanterns.push({ plat: i, ox: p.w * 0.18, oz: p.d * 0.22, h: 2.05, hue: i % 3 });
      }
    }
    lanterns.push({ plat: 0, ox: -1.6, oz: -1.4, h: 2.3, hue: 1 });
    lanterns.push({ plat: 22, ox: -1.8, oz: 1.3, h: 2.5, hue: 0 });
    lanterns.push({ plat: 22, ox: 1.8, oz: -1.2, h: 2.5, hue: 2 });
  }

  function spawnStars() {
    var i;
    stars = [];
    for (i = 0; i < 70; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random() * 0.52,
        r: 0.6 + Math.random() * 1.3,
        a: 0.25 + Math.random() * 0.7
      });
    }
    motes = [];
    for (i = 0; i < 28; i++) {
      motes.push({
        x: Math.random(),
        y: Math.random(),
        s: 0.4 + Math.random() * 0.8,
        v: 8 + Math.random() * 16
      });
    }
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function viewU() {
    return Math.min(W, H) / 17.6;
  }

  function project(x, y, z) {
    var u = viewU();
    var dx = x - cam.x;
    var dy = y - cam.y;
    var dz = z - cam.z;
    return {
      x: W * 0.47 + (dx - dz * 0.60) * u,
      y: H * 0.68 + (-dy * 1.06 + dz * 0.33 - dx * 0.03) * u,
      u: u
    };
  }

  function ensureAudio() {
    if (audioCtx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }

  function tone(freq, dur, type, gain) {
    if (!audioCtx || muted) return;
    var t0 = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain || 0.05, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function burst(x, y, z, color, n) {
    var i;
    for (i = 0; i < n; i++) {
      particles.push({
        x: x,
        y: y,
        z: z,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 1.2 + Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 3.2,
        life: 0.35 + Math.random() * 0.3,
        color: color,
        r: 1.4 + Math.random() * 2.2
      });
    }
  }

  function showBanner(text) {
    bannerEl.textContent = text;
    bannerEl.classList.remove("is-hidden");
    state.bannerT = 1.35;
  }

  function hideBanner() {
    bannerEl.classList.add("is-hidden");
    state.bannerT = 0;
  }

  function spawnAtCheckpoint() {
    var i;
    var plat = PLATS[0];
    for (i = 0; i < PLATS.length; i++) {
      if (PLATS[i].cp === state.cp) plat = PLATS[i];
    }
    var live = platLive(plat);
    player.x = live.x - live.w * 0.18;
    player.z = live.z;
    player.y = live.y;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.onGround = true;
    player.coyote = COYOTE;
    player.buffer = 0;
    player.stand = iStandIndex(plat);
    player.carryX = 0;
    player.carryZ = 0;
    cam.x = player.x - 1.5;
    cam.z = player.z;
    cam.y = player.y * 0.35 + 1.15;
  }

  function iStandIndex(plat) {
    var i;
    for (i = 0; i < PLATS.length; i++) {
      if (PLATS[i] === plat) return i;
    }
    return 0;
  }

  function startRun() {
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    worldT = 0;
    state.mode = "play";
    state.time = 0;
    state.seals = 0;
    state.falls = 0;
    state.cp = 0;
    state.shake = 0;
    state.fade = 0;
    var i;
    for (i = 0; i < seals.length; i++) seals[i].taken = false;
    spawnAtCheckpoint();
    titleEl.classList.add("is-hidden");
    pauseEl.classList.add("is-hidden");
    resultEl.classList.add("is-hidden");
    hud.classList.remove("is-hidden");
    if (wantTouch) touchEl.classList.remove("is-hidden");
    hideBanner();
    goalText.textContent = "收集八枚灯印，再穿过神社门。Gather eight lantern seals, then pass the shrine gate.";
    canvas.focus();
    tone(420, 0.08, "triangle", 0.04);
  }

  function pauseGame() {
    if (state.mode !== "play") return;
    state.mode = "pause";
    pauseEl.classList.remove("is-hidden");
    touchEl.classList.add("is-hidden");
  }

  function resumeGame() {
    if (state.mode !== "pause") return;
    state.mode = "play";
    pauseEl.classList.add("is-hidden");
    if (wantTouch) touchEl.classList.remove("is-hidden");
    canvas.focus();
  }

  function goTitle() {
    state.mode = "title";
    titleEl.classList.remove("is-hidden");
    pauseEl.classList.add("is-hidden");
    resultEl.classList.add("is-hidden");
    hud.classList.add("is-hidden");
    touchEl.classList.add("is-hidden");
    hideBanner();
    updateBestLine();
  }

  function finishRun() {
    state.mode = "result";
    var t = state.time;
    var isBest = state.best == null || t < state.best;
    if (isBest) {
      state.best = t;
      writeBest(t);
    }
    resultEye.textContent = isBest ? "新纪录 New best" : "神社门 Shrine gate";
    resultTitle.textContent = "抵达山门 · Gate reached";
    var medal = "完赛 Finish";
    var cls = "finish";
    if (t <= 34) {
      medal = "金牌 Gold · 疾走如灯";
      cls = "";
    } else if (t <= 46) {
      medal = "银牌 Silver · 夜岭稳踏";
      cls = "silver";
    } else if (t <= 64) {
      medal = "铜牌 Bronze · 纸灯引路";
      cls = "bronze";
    }
    resultMedal.textContent = medal;
    resultMedal.className = "medal " + cls;
    resultDetail.textContent = "用时 Time " + t.toFixed(2) + "s · 坠落 Falls " + state.falls +
      " · 最佳 Best " + formatTime(state.best);
    resultEl.classList.remove("is-hidden");
    hud.classList.add("is-hidden");
    touchEl.classList.add("is-hidden");
    updateBestLine();
    tone(520, 0.12, "triangle", 0.05);
    tone(740, 0.18, "sine", 0.04);
  }

  function updateBestLine() {
    var label = "最佳 Best " + formatTime(state.best);
    bestLine.textContent = label;
    hudBest.textContent = formatTime(state.best);
  }

  function inputAxis() {
    var x = 0;
    var z = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) z -= 1;
    if (keys.KeyS || keys.ArrowDown) z += 1;
    x += stick.x;
    z += stick.y;
    var m = Math.sqrt(x * x + z * z);
    if (m > 1) {
      x /= m;
      z /= m;
    }
    return { x: x, z: z };
  }

  function tryJump() {
    if (player.onGround || player.coyote > 0) {
      player.vy = JUMP_V;
      player.onGround = false;
      player.coyote = 0;
      player.buffer = 0;
      player.stand = -1;
      player.squash = 0.18;
      burst(player.x, player.y + 0.05, player.z, "rgba(243,230,204,0.7)", 6);
      tone(280, 0.07, "square", 0.03);
      return true;
    }
    player.buffer = BUFFER;
    return false;
  }

  function findGround(prevY) {
    var i;
    var best = null;
    var bestY = -999;
    for (i = 0; i < PLATS.length; i++) {
      var b = boundsOf(PLATS[i]);
      if (!feetOn(b)) continue;
      if (player.vy > 0.4) continue;
      if (prevY + 0.08 >= b.y - 0.02 && player.y <= b.y + 0.16) {
        if (b.y > bestY) {
          bestY = b.y;
          best = { b: b, i: i };
        }
      }
    }
    return best;
  }

  function supportIndex() {
    var i;
    var best = -1;
    var bestY = -999;
    for (i = 0; i < PLATS.length; i++) {
      var b = boundsOf(PLATS[i]);
      if (!feetOn(b)) continue;
      if (Math.abs(player.y - b.y) <= 0.08 && b.y > bestY) {
        bestY = b.y;
        best = i;
      }
    }
    return best;
  }

  function resolveAxis(axis) {
    var i;
    for (i = 0; i < PLATS.length; i++) {
      var b = boundsOf(PLATS[i]);
      if (!overlapXZ(b, 0)) continue;
      var feet = player.y;
      var head = player.y + PH;
      if (head <= b.y - b.thick + 0.04) continue;
      if (feet >= b.y - STEP) continue;
      if (axis === "x") {
        if (player.x > (b.x0 + b.x1) * 0.5) player.x = b.x1 + HW;
        else player.x = b.x0 - HW;
        player.vx = 0;
      } else {
        if (player.z > (b.z0 + b.z1) * 0.5) player.z = b.z1 + HW;
        else player.z = b.z0 - HW;
        player.vz = 0;
      }
    }
  }

  function stepUp() {
    if (!player.onGround) return;
    var i;
    for (i = 0; i < PLATS.length; i++) {
      var b = boundsOf(PLATS[i]);
      if (!feetOn(b) && !overlapXZ(b, 0.08)) continue;
      var rise = b.y - player.y;
      if (rise > 0.04 && rise <= STEP && overlapXZ(b, 0.12)) {
        player.y = b.y;
        player.stand = i;
      }
    }
  }

  function fallReset() {
    state.falls += 1;
    state.shake = 0.35;
    state.fade = 0.28;
    burst(player.x, player.y, player.z, "rgba(255,177,74,0.8)", 10);
    tone(140, 0.16, "sawtooth", 0.03);
    spawnAtCheckpoint();
    showBanner("坠落回驿 · Back to checkpoint");
  }

  function collectSeals() {
    var i;
    for (i = 0; i < seals.length; i++) {
      var s = seals[i];
      if (s.taken) continue;
      var live = platLive(PLATS[s.plat]);
      var sx = live.x + s.ox;
      var sy = live.y + s.oy + Math.sin(worldT * 2.4 + s.bob) * 0.12;
      var sz = live.z + s.oz;
      var dx = player.x - sx;
      var dy = player.y + 0.7 - sy;
      var dz = player.z - sz;
      if (dx * dx + dy * dy + dz * dz < 1.05) {
        s.taken = true;
        state.seals += 1;
        burst(sx, sy, sz, "rgba(255,177,74,0.95)", 12);
        tone(640 + state.seals * 30, 0.1, "triangle", 0.045);
        showBanner("灯印 " + state.seals + " / 8 · Seal collected");
        if (state.seals >= SEAL_COUNT) {
          goalText.textContent = "灯印已齐，前往神社门。All seals gathered — reach the shrine gate.";
        }
      }
    }
  }

  function checkCheckpoint() {
    var i;
    for (i = 0; i < PLATS.length; i++) {
      var p = PLATS[i];
      if (p.cp == null || p.cp <= state.cp) continue;
      var b = boundsOf(p);
      if (player.onGround && feetOn(b) && Math.abs(player.y - b.y) < 0.1) {
        state.cp = p.cp;
        showBanner("驿站 Checkpoint · " + CP_LABEL[state.cp]);
        tone(360, 0.1, "sine", 0.04);
      }
    }
  }

  function checkGate() {
    var gate = PLATS[PLATS.length - 1];
    var b = boundsOf(gate);
    if (!player.onGround || !feetOn(b)) return;
    if (player.x < b.x0 + 1.6) return;
    if (state.seals < SEAL_COUNT) {
      if (state.bannerT <= 0) {
        showBanner("还需灯印 " + (SEAL_COUNT - state.seals) + " · Seals still missing");
      }
      return;
    }
    finishRun();
  }

  function updatePlay(dt) {
    state.time += dt;
    var standPrev = player.stand >= 0 ? platLive(PLATS[player.stand]) : null;
    worldT += dt;
    var axis = inputAxis();
    var accel = player.onGround ? ACCEL : AIR_ACCEL;
    if (axis.x !== 0 || axis.z !== 0) {
      player.vx += axis.x * accel * dt;
      player.vz += axis.z * accel * dt;
      if (Math.abs(axis.x) > 0.2) player.face = axis.x > 0 ? 1 : -1;
    } else if (player.onGround) {
      var sp = Math.sqrt(player.vx * player.vx + player.vz * player.vz);
      if (sp > 0.001) {
        var drop = Math.min(sp, FRICTION * dt);
        player.vx -= player.vx / sp * drop;
        player.vz -= player.vz / sp * drop;
      }
    } else {
      player.vx *= Math.max(0, 1 - 1.6 * dt);
      player.vz *= Math.max(0, 1 - 1.6 * dt);
    }
    var spd = Math.sqrt(player.vx * player.vx + player.vz * player.vz);
    if (spd > MAX_SPD) {
      player.vx = player.vx / spd * MAX_SPD;
      player.vz = player.vz / spd * MAX_SPD;
    }

    if (jumpQueued) {
      tryJump();
      jumpQueued = false;
    }
    if (!jumpHeld && player.vy > 3.2) player.vy *= 0.55;

    if (player.onGround) player.coyote = COYOTE;
    else player.coyote = Math.max(0, player.coyote - dt);
    player.buffer = Math.max(0, player.buffer - dt);

    player.x += player.vx * dt;
    resolveAxis("x");
    player.z += player.vz * dt;
    resolveAxis("z");
    stepUp();

    var prevY = player.y;
    if (!player.onGround) player.vy -= GRAV * dt;
    player.y += player.vy * dt;

    var landed = findGround(prevY);
    if (landed && player.vy <= 0.2) {
      if (!player.onGround && player.vy < -4) {
        player.squash = 0.16;
        burst(player.x, landed.b.y, player.z, "rgba(139,145,136,0.7)", 5);
        tone(180, 0.05, "triangle", 0.025);
      }
      player.y = landed.b.y;
      player.vy = 0;
      player.onGround = true;
      player.stand = landed.i;
      if (player.buffer > 0) tryJump();
    } else {
      var still = supportIndex();
      if (still >= 0 && player.vy <= 0.2) {
        player.stand = still;
        player.y = boundsOf(PLATS[still]).y;
        player.vy = 0;
        player.onGround = true;
      } else {
        player.onGround = false;
        player.stand = -1;
      }
    }

    if (player.onGround && player.stand >= 0 && standPrev && PLATS[player.stand].move) {
      var nowLive = platLive(PLATS[player.stand]);
      player.x += nowLive.x - standPrev.x;
      player.z += nowLive.z - standPrev.z;
      player.y = nowLive.y;
    }

    if (player.y < -8 || player.y < cam.y - 14) fallReset();

    collectSeals();
    checkCheckpoint();
    if (state.mode === "play") checkGate();

    player.squash = Math.max(0, player.squash - dt);
    cam.x += (player.x - 1.55 - cam.x) * Math.min(1, dt * 6.2);
    cam.z += (player.z - cam.z) * Math.min(1, dt * 5.4);
    cam.y += (player.y * 0.38 + 1.2 - cam.y) * Math.min(1, dt * 4.2);

    if (state.bannerT > 0) {
      state.bannerT -= dt;
      if (state.bannerT <= 0) hideBanner();
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.fade > 0) state.fade = Math.max(0, state.fade - dt);
  }

  function updateFx(dt) {
    var i;
    if (state.mode === "title") worldT += dt;
    for (i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 6 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (i = 0; i < motes.length; i++) {
      motes[i].y += motes[i].v * dt * 0.004;
      if (motes[i].y > 1.05) {
        motes[i].y = -0.05;
        motes[i].x = Math.random();
      }
    }
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#070b14");
    g.addColorStop(0.45, "#152033");
    g.addColorStop(1, "#1c2430");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#f3e6cc";
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.16, Math.min(W, H) * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(7,11,20,0.28)";
    ctx.beginPath();
    ctx.arc(W * 0.835, H * 0.15, Math.min(W, H) * 0.038, 0, Math.PI * 2);
    ctx.fill();

    var i;
    for (i = 0; i < stars.length; i++) {
      var s = stars[i];
      ctx.globalAlpha = s.a;
      ctx.fillStyle = "#f3e6cc";
      ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    drawMountains(0.18, "#15202c", 0.42);
    drawMountains(0.10, "#1b2836", 0.50);
    drawMountains(0.04, "#243140", 0.58);
  }

  function drawMountains(shift, color, base) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    var x;
    for (x = 0; x <= W; x += 18) {
      var n = Math.sin((x + cam.x * 18) * 0.012 + shift * 12) * 28 +
        Math.sin((x + cam.z * 10) * 0.02) * 16;
      ctx.lineTo(x, H * base - n);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  function roundTop(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawKeycap(p) {
    var b = boundsOf(p);
    var live = b.live;
    var y0 = live.y;
    var y1 = live.y - b.thick;
    var x0 = b.x0;
    var x1 = b.x1;
    var z0 = b.z0;
    var z1 = b.z1;
    var top = [
      project(x0, y0, z0),
      project(x1, y0, z0),
      project(x1, y0, z1),
      project(x0, y0, z1)
    ];
    var front = [
      project(x0, y0, z1),
      project(x1, y0, z1),
      project(x1, y1, z1),
      project(x0, y1, z1)
    ];
    var side = [
      project(x1, y0, z0),
      project(x1, y0, z1),
      project(x1, y1, z1),
      project(x1, y1, z0)
    ];

    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    var sh = project(live.x, y1 - 0.2, live.z + 0.3);
    ctx.ellipse(sh.x, sh.y, live.w * viewU() * 0.42, live.d * viewU() * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    fillPoly(side, p.kind === "gate" ? "#4d4338" : "#5a564c");
    fillPoly(front, p.kind === "court" ? "#4a463e" : "#514c44");
    fillPoly(top, p.kind === "drift" ? "#9aa090" : p.kind === "gate" ? "#b7b09a" : "#8f9488");

    ctx.strokeStyle = "rgba(243,230,204,0.18)";
    ctx.lineWidth = 1.2;
    strokePoly(top);

    var mossA = project(x0 + 0.18, y0 + 0.01, z1 - 0.16);
    ctx.fillStyle = "rgba(93,122,88,0.55)";
    ctx.beginPath();
    ctx.ellipse(mossA.x, mossA.y, 7, 3.2, -0.4, 0, Math.PI * 2);
    ctx.fill();

    var c = project(live.x, y0 + 0.02, live.z);
    ctx.fillStyle = "rgba(42,36,28,0.55)";
    ctx.font = Math.max(11, viewU() * 0.42) + "px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.glyph, c.x, c.y);

    if (p.cp != null) {
      var mark = project(live.x, y0 + 0.9, live.z - live.d * 0.42);
      ctx.fillStyle = "#c45a3a";
      ctx.fillRect(mark.x - 2, mark.y - 18, 4, 18);
      ctx.fillStyle = "#ffb14a";
      ctx.beginPath();
      ctx.arc(mark.x, mark.y - 20, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function fillPoly(pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    var i;
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  }

  function strokePoly(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    var i;
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.stroke();
  }

  function drawPost(post) {
    var live = platLive(PLATS[post.plat]);
    var x = live.x + post.ox;
    var z = live.z + post.oz;
    var base = project(x, live.y, z);
    var top = project(x, live.y + post.h, z);
    ctx.strokeStyle = "#6a4330";
    ctx.lineWidth = Math.max(3, viewU() * 0.12);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    ctx.strokeStyle = "#8a5a3c";
    ctx.lineWidth = Math.max(1.4, viewU() * 0.05);
    ctx.beginPath();
    ctx.moveTo(base.x - 2, base.y);
    ctx.lineTo(top.x - 2, top.y);
    ctx.stroke();
  }

  function drawLantern(L) {
    var live = platLive(PLATS[L.plat]);
    var x = live.x + L.ox;
    var z = live.z + L.oz;
    var hang = project(x, live.y + L.h, z);
    var sway = Math.sin(worldT * 1.6 + L.ox) * 3;
    ctx.strokeStyle = "rgba(243,230,204,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hang.x, hang.y - 16);
    ctx.lineTo(hang.x + sway, hang.y);
    ctx.stroke();
    var glow = ctx.createRadialGradient(hang.x + sway, hang.y + 8, 2, hang.x + sway, hang.y + 8, 22);
    glow.addColorStop(0, "rgba(255,177,74,0.55)");
    glow.addColorStop(1, "rgba(255,177,74,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(hang.x + sway, hang.y + 8, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = L.hue === 1 ? "#e8c27a" : "#f0b15a";
    roundTop(hang.x + sway - 6, hang.y, 12, 16, 3);
    ctx.fill();
    ctx.fillStyle = "#c45a3a";
    ctx.fillRect(hang.x + sway - 5, hang.y + 6, 10, 2);
  }

  function drawSeal(s) {
    if (s.taken) return;
    var live = platLive(PLATS[s.plat]);
    var y = live.y + s.oy + Math.sin(worldT * 2.4 + s.bob) * 0.12;
    var p = project(live.x + s.ox, y, live.z + s.oz);
    var glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 18);
    glow.addColorStop(0, "rgba(255,210,120,0.7)");
    glow.addColorStop(1, "rgba(255,177,74,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f3e6cc";
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(0.2);
    ctx.fillRect(-7, -9, 14, 18);
    ctx.restore();
    ctx.fillStyle = "#c45a3a";
    ctx.font = "10px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("印", p.x, p.y);
  }

  function drawGate() {
    var live = platLive(PLATS[PLATS.length - 1]);
    var left = project(live.x + 0.9, live.y, live.z - 1.15);
    var right = project(live.x + 0.9, live.y, live.z + 1.15);
    var topL = project(live.x + 0.9, live.y + 3.1, live.z - 1.15);
    var topR = project(live.x + 0.9, live.y + 3.1, live.z + 1.15);
    ctx.strokeStyle = "#7a2e24";
    ctx.lineWidth = Math.max(5, viewU() * 0.18);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(topL.x, topL.y);
    ctx.moveTo(right.x, right.y);
    ctx.lineTo(topR.x, topR.y);
    ctx.stroke();
    ctx.lineWidth = Math.max(6, viewU() * 0.2);
    ctx.beginPath();
    ctx.moveTo(topL.x - 10, topL.y);
    ctx.lineTo(topR.x + 10, topR.y);
    ctx.stroke();
    ctx.strokeStyle = "#c45a3a";
    ctx.lineWidth = Math.max(3, viewU() * 0.1);
    ctx.beginPath();
    ctx.moveTo(topL.x - 6, topL.y + 10);
    ctx.lineTo(topR.x + 6, topR.y + 10);
    ctx.stroke();
    var sign = project(live.x + 0.9, live.y + 2.55, live.z);
    ctx.fillStyle = state.seals >= SEAL_COUNT ? "#ffb14a" : "#d8cbb4";
    ctx.font = "13px serif";
    ctx.textAlign = "center";
    ctx.fillText(state.seals >= SEAL_COUNT ? "开门 Open" : "封印 Sealed", sign.x, sign.y);
  }

  function drawPlayer() {
    var shadow = project(player.x, player.y + 0.02, player.z);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    var squash = player.squash > 0 ? 0.86 : 1;
    var body = project(player.x, player.y + 0.55 * squash, player.z);
    var u = viewU();
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.scale(player.face, 1);

    ctx.fillStyle = "#243044";
    ctx.fillRect(-9, -4, 18, 22 * squash);
    ctx.fillStyle = "#c45a3a";
    ctx.fillRect(-9, 5, 18, 4);
    ctx.fillStyle = "#f3e6cc";
    ctx.beginPath();
    ctx.arc(0, -14 * squash, 8.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a2030";
    ctx.fillRect(-7, -17 * squash, 14, 4);
    ctx.fillStyle = "#ffb14a";
    ctx.beginPath();
    ctx.arc(12, 2, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d8cbb4";
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-9, 2);
    ctx.lineTo(-16, 13);
    ctx.moveTo(9, 2);
    ctx.lineTo(16, 12);
    ctx.stroke();
    ctx.restore();

    if (state.mode === "play" && Math.abs(player.vx) + Math.abs(player.vz) > 3.4 && player.onGround) {
      ctx.strokeStyle = "rgba(243,230,204,0.18)";
      ctx.beginPath();
      ctx.moveTo(body.x - 10 * player.face, body.y + 10);
      ctx.lineTo(body.x - 18 * player.face, body.y + 14);
      ctx.stroke();
    }
    void u;
  }

  function drawWorld() {
    var list = [];
    var i;
    for (i = 0; i < PLATS.length; i++) {
      var live = platLive(PLATS[i]);
      list.push({ d: live.x + live.z * 0.62, type: "plat", ref: PLATS[i] });
    }
    for (i = 0; i < posts.length; i++) {
      var pl = platLive(PLATS[posts[i].plat]);
      list.push({ d: pl.x + posts[i].ox + (pl.z + posts[i].oz) * 0.62, type: "post", ref: posts[i] });
    }
    for (i = 0; i < lanterns.length; i++) {
      var ll = platLive(PLATS[lanterns[i].plat]);
      list.push({ d: ll.x + lanterns[i].ox + (ll.z + lanterns[i].oz) * 0.62 + 0.2, type: "lantern", ref: lanterns[i] });
    }
    for (i = 0; i < seals.length; i++) {
      var sl = platLive(PLATS[seals[i].plat]);
      list.push({ d: sl.x + sl.z * 0.62 + 0.15, type: "seal", ref: seals[i] });
    }
    list.push({ d: PLATS[PLATS.length - 1].x + 0.9, type: "gate" });
    list.push({ d: player.x + player.z * 0.62 + 0.05, type: "player" });
    list.sort(function (a, b) { return b.d - a.d; });

    for (i = 0; i < list.length; i++) {
      var it = list[i];
      if (it.type === "plat") drawKeycap(it.ref);
      else if (it.type === "post") drawPost(it.ref);
      else if (it.type === "lantern") drawLantern(it.ref);
      else if (it.type === "seal") drawSeal(it.ref);
      else if (it.type === "gate") drawGate();
      else drawPlayer();
    }
  }

  function drawFx() {
    var i;
    for (i = 0; i < motes.length; i++) {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = "#ffb14a";
      ctx.beginPath();
      ctx.arc(motes[i].x * W, motes[i].y * H, motes[i].s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < particles.length; i++) {
      var p = particles[i];
      var pr = project(p.x, p.y, p.z);
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.fade > 0) {
      ctx.fillStyle = "rgba(11,16,24," + (state.fade * 1.6) + ")";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawTitleBackdrop() {
    cam.x = 10 + Math.sin(performance.now() * 0.00012) * 8;
    cam.z = Math.sin(performance.now() * 0.00018) * 1.2;
    cam.y = 2.4;
    player.x = 16.8;
    player.y = 1.52;
    player.z = -0.3;
    player.face = 1;
    drawSky();
    drawWorld();
    drawFx();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * state.shake, (Math.random() - 0.5) * 8 * state.shake);
    }
    if (state.mode === "title") drawTitleBackdrop();
    else {
      drawSky();
      drawWorld();
      drawFx();
    }
    ctx.restore();
  }

  function syncHud() {
    hudTime.textContent = state.time.toFixed(2);
    hudSeals.textContent = state.seals + " / 8";
    hudFalls.textContent = String(state.falls);
    hudBest.textContent = formatTime(state.best);
    hudCp.textContent = CP_LABEL[state.cp];
    progressEl.setAttribute("data-seals", String(state.seals));
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    if (state.mode === "play") updatePlay(dt);
    if (state.mode !== "pause") updateFx(dt);
    render();
    if (state.mode === "play" || state.mode === "pause") syncHud();
    requestAnimationFrame(frame);
  }

  function updateKnob() {
    moveKnob.className = "knob";
    if (!stick.active) return;
    var ax = stick.x;
    var ay = stick.y;
    var ns = ay < -0.35 ? "n" : ay > 0.35 ? "s" : "";
    var ew = ax < -0.35 ? "w" : ax > 0.35 ? "e" : "";
    if (ns || ew) moveKnob.classList.add("k-" + ns + ew);
  }

  function onPad(ev) {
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
    stick.active = true;
    updateKnob();
  }

  function enableTouch() {
    if (wantTouch) return;
    wantTouch = true;
    if (state.mode === "play") touchEl.classList.remove("is-hidden");
  }

  function onKey(ev, down) {
    keys[ev.code] = down;
    if (ev.key) keys[ev.key] = down;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(ev.code) >= 0) {
      ev.preventDefault();
    }
    if (!down) {
      if (ev.code === "Space") jumpHeld = false;
      return;
    }
    if (ev.code === "Space") {
      jumpHeld = true;
      if (state.mode === "play") jumpQueued = true;
      if (state.mode === "title") startRun();
    }
    if (ev.code === "KeyP" || ev.code === "Escape") {
      if (state.mode === "play") pauseGame();
      else if (state.mode === "pause") resumeGame();
    }
    if (ev.code === "KeyR") {
      if (state.mode === "play" || state.mode === "pause" || state.mode === "result") startRun();
    }
    if (ev.code === "Enter" && (state.mode === "title" || state.mode === "result")) startRun();
  }

  function boot() {
    resize();
    spawnStars();
    buildDecor();
    updateBestLine();
    spawnAtCheckpoint();

    window.addEventListener("resize", resize);
    window.addEventListener("keydown", function (ev) { onKey(ev, true); });
    window.addEventListener("keyup", function (ev) { onKey(ev, false); });
    window.addEventListener("blur", function () {
      keys = Object.create(null);
      jumpHeld = false;
      if (state.mode === "play") pauseGame();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state.mode === "play") pauseGame();
    });

    document.getElementById("btnStart").addEventListener("click", startRun);
    document.getElementById("btnPause").addEventListener("click", pauseGame);
    document.getElementById("btnResume").addEventListener("click", resumeGame);
    document.getElementById("btnRestartPause").addEventListener("click", startRun);
    document.getElementById("btnTitlePause").addEventListener("click", goTitle);
    document.getElementById("btnAgain").addEventListener("click", startRun);
    document.getElementById("btnTitle").addEventListener("click", goTitle);
    btnMute.addEventListener("click", function () {
      muted = !muted;
      btnMute.textContent = muted ? "静音 Muted" : "声音 Sound";
    });

    canvas.addEventListener("pointerdown", function () {
      canvas.focus();
    });
    canvas.addEventListener("touchstart", function () {
      enableTouch();
    }, { passive: true });

    movePad.addEventListener("pointerdown", function (ev) {
      enableTouch();
      stick.pid = ev.pointerId;
      movePad.setPointerCapture(ev.pointerId);
      onPad(ev);
    });
    movePad.addEventListener("pointermove", function (ev) {
      if (stick.active && ev.pointerId === stick.pid) onPad(ev);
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

    btnJump.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      enableTouch();
      jumpHeld = true;
      jumpQueued = true;
      btnJump.classList.add("is-held");
    });
    function endJump() {
      jumpHeld = false;
      btnJump.classList.remove("is-held");
    }
    btnJump.addEventListener("pointerup", endJump);
    btnJump.addEventListener("pointercancel", endJump);

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) enableTouch();
    requestAnimationFrame(frame);
  }

  boot();
})();
