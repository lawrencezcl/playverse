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
  var hudSpeed = document.getElementById("hudSpeed");
  var hudTime = document.getElementById("hudTime");
  var hudGates = document.getElementById("hudGates");
  var hudFalls = document.getElementById("hudFalls");
  var hudSeg = document.getElementById("hudSeg");
  var hudMiss = document.getElementById("hudMiss");
  var progressFill = document.getElementById("progressFill");
  var bestLine = document.getElementById("bestLine");
  var resultEye = document.getElementById("resultEye");
  var resultTitle = document.getElementById("resultTitle");
  var resultMedal = document.getElementById("resultMedal");
  var resultDetail = document.getElementById("resultDetail");

  var COURSE_LEN = 1740;
  var FINISH_Z = 1698;
  var MAX_FALLS = 3;
  var MAX_MISSES = 4;
  var CAM_BACK = 6.2;
  var CAM_HEIGHT = 2.35;
  var CAM_DEPTH = 1.05;
  var PROJ_X = 0.31;
  var PROJ_Y = 0.98;
  var BEST_KEY = "bamboo-drop-best";
  var STEP = 9;
  var BERMS = [
    { z0: 520, z1: 610, dir: -1 },
    { z0: 640, z1: 735, dir: 1 },
    { z0: 860, z1: 955, dir: -1 },
    { z0: 1140, z1: 1235, dir: 1 }
  ];

  var keys = Object.create(null);
  var touch = { left: false, right: false, brake: false, hop: false };
  var hopQueued = false;
  var W = 800;
  var H = 600;
  var dpr = 1;
  var lastTs = 0;
  var audioCtx = null;
  var rollNode = null;
  var rollGain = null;
  var attractZ = 18;

  var state = {
    mode: "title",
    time: 0,
    gatesPassed: 0,
    misses: 0,
    falls: 0,
    countdown: 0,
    bannerT: 0,
    shake: 0,
    best: readBest()
  };

  var player = resetPlayer();
  var course = buildCourse();
  var motes = [];
  var particles = [];

  function resetPlayer() {
    return {
      x: 0,
      z: 10,
      y: 0,
      vx: 0,
      vz: 16,
      vy: 0,
      lean: 0,
      cadence: 0,
      grounded: true,
      crashT: 0,
      wobbleT: 0,
      invuln: 0,
      hopLoad: 0,
      brake: false,
      lastHitZ: -99
    };
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function centerAt(z) {
    var c = Math.sin(z * 0.0048) * 5.4 + Math.sin(z * 0.011 + 0.7) * 2.2;
    var berm = bermAt(z);
    if (berm) c += berm.dir * 1.15;
    return c;
  }

  function halfWidthAt(z) {
    if (onSteps(z)) return 5.4 + Math.sin(z * 0.04) * 0.25;
    if (onCreek(z)) return 6.6;
    if (bermAt(z)) return 6.1;
    if (z > 1500) return 6.8;
    return 5.8 + Math.sin(z * 0.007) * 0.35;
  }

  function onSteps(z) {
    return (z > 18 && z < 210) || (z > 980 && z < 1125) || (z > 1510 && z < 1610);
  }

  function onCreek(z) {
    return (z > 430 && z < 505) || (z > 1288 && z < 1368);
  }

  function onBambooAlley(z) {
    return (z > 210 && z < 430) || (z > 700 && z < 860) || (z > 1368 && z < 1505);
  }

  function bermAt(z) {
    var i;
    for (i = 0; i < BERMS.length; i++) {
      if (z >= BERMS[i].z0 && z <= BERMS[i].z1) return BERMS[i];
    }
    return null;
  }

  function groundY(z) {
    var y = -z * 0.021 + Math.sin(z * 0.028) * 0.22;
    if (onSteps(z)) y += Math.sin(z * 0.55) * 0.08;
    if (onCreek(z)) y -= 0.18;
    return y;
  }

  function bankAt(z, x) {
    var berm = bermAt(z);
    if (!berm) return 0;
    var cx = centerAt(z);
    var side = x - cx;
    return berm.dir * 0.22 - side * berm.dir * 0.035;
  }

  function segName(z) {
    if (z >= FINISH_Z - 40) return "茶亭 Pavilion";
    if (onCreek(z)) return "溪石 Creek";
    if (bermAt(z)) return "压弯 Berm";
    if (onSteps(z)) return "石阶 Steps";
    if (z > 1125 && z < 1288) return "茶垄 Terraces";
    if (onBambooAlley(z)) return "竹巷 Bamboo";
    return "岭道 Ridge";
  }

  function buildCourse() {
    var rng = mulberry32(581903);
    var gates = [];
    var roots = [];
    var rocks = [];
    var lips = [];
    var stones = [];
    var bamboo = [];
    var flags = [];
    var z;
    var i;
    var cx;
    var hw;
    var side;

    for (z = 95; z < FINISH_Z - 70; z += 86 + rng() * 18) {
      cx = centerAt(z);
      hw = halfWidthAt(z);
      side = gates.length % 2 === 0 ? -1 : 1;
      var early = gates.length < 2;
      var offset = early ? side * 0.7 : side * (1.05 + rng() * Math.min(1.7, hw * 0.28));
      var gap = early ? 4.6 : onCreek(z) ? 4.4 : 4.15;
      gates.push({
        z: z,
        x: cx + offset,
        gap: gap,
        passed: false,
        missed: false
      });
      flags.push({
        z: z - 8,
        x: cx + offset - gap * 0.5 - 0.35,
        hue: gates.length % 2
      });
    }

    for (z = 230; z < FINISH_Z - 90; z += 28 + rng() * 22) {
      if (onCreek(z) || nearGate(gates, z, 11) || z < 200) continue;
      if (!onBambooAlley(z) && rng() > 0.42 && z < 1100) continue;
      cx = centerAt(z);
      hw = halfWidthAt(z);
      roots.push({
        z: z,
        x: cx + (rng() - 0.5) * hw * 1.15,
        w: 2.4 + rng() * 1.8,
        hit: false
      });
    }

    var lipZs = [188, 355, 612, 748, 1048, 1196, 1410, 1572];
    for (i = 0; i < lipZs.length; i++) {
      z = lipZs[i];
      cx = centerAt(z);
      lips.push({
        z: z,
        x: cx + (i % 2 === 0 ? -0.6 : 0.8),
        w: 3.4,
        hit: false
      });
    }

    for (i = 0; i < 22; i++) {
      z = 250 + rng() * (FINISH_Z - 320);
      if (nearGate(gates, z, 10) || onCreek(z)) continue;
      cx = centerAt(z);
      hw = halfWidthAt(z);
      var rx = cx + (rng() > 0.5 ? 1 : -1) * (1.6 + rng() * (hw - 1.4));
      rocks.push({
        z: z,
        x: rx,
        s: 0.55 + rng() * 0.4,
        hit: false
      });
    }

    var creekBands = [
      { z0: 438, z1: 498 },
      { z0: 1296, z1: 1360 }
    ];
    for (i = 0; i < creekBands.length; i++) {
      for (z = creekBands[i].z0 + 8; z < creekBands[i].z1 - 6; z += 11 + rng() * 4) {
        cx = centerAt(z);
        stones.push({
          z: z,
          x: cx + (rng() - 0.5) * 2.4,
          w: 1.5 + rng() * 0.5
        });
      }
    }

    for (z = 12; z < COURSE_LEN; z += 7.5 + rng() * 4) {
      cx = centerAt(z);
      hw = halfWidthAt(z);
      var dens = onBambooAlley(z) ? 1.15 : 2.05;
      bamboo.push({
        z: z,
        x: cx - hw - dens - rng() * 3.4,
        h: 7.5 + rng() * 5.5,
        lean: (rng() - 0.5) * 0.18,
        thick: 0.16 + rng() * 0.1
      });
      bamboo.push({
        z: z + 3.2,
        x: cx + hw + dens + rng() * 3.6,
        h: 7.2 + rng() * 5.8,
        lean: (rng() - 0.5) * 0.18,
        thick: 0.15 + rng() * 0.11
      });
      if (onBambooAlley(z) && rng() > 0.45) {
        bamboo.push({
          z: z + 1.4,
          x: cx - hw - 0.55,
          h: 8.4 + rng() * 3,
          lean: -0.08,
          thick: 0.18
        });
        bamboo.push({
          z: z + 2.1,
          x: cx + hw + 0.55,
          h: 8.2 + rng() * 3,
          lean: 0.08,
          thick: 0.18
        });
      }
    }

    bamboo.sort(function (a, b) { return a.z - b.z; });
    return {
      gates: gates,
      roots: roots,
      rocks: rocks,
      lips: lips,
      stones: stones,
      bamboo: bamboo,
      flags: flags
    };
  }

  function nearGate(gates, z, dist) {
    var i;
    for (i = 0; i < gates.length; i++) {
      if (Math.abs(gates[i].z - z) < dist) return true;
    }
    return false;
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

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function camState() {
    if (state.mode === "title" || state.mode === "result") {
      return { x: centerAt(attractZ), z: attractZ, y: 0, lean: 0 };
    }
    return player;
  }

  function project(x, y, z) {
    var cam = camState();
    var camZ = cam.z - CAM_BACK;
    var camX = cam.x * 0.88 + centerAt(cam.z) * 0.12;
    var camY = groundY(cam.z) + CAM_HEIGHT + cam.y * 0.35;
    var dz = z - camZ;
    if (dz < 0.55) return null;
    var scale = CAM_DEPTH / dz;
    var horizon = H * 0.34;
    var roll = cam.lean * 18;
    var sx = W * 0.5 + (x - camX) * scale * W * PROJ_X;
    var sy = horizon + (camY - y) * scale * H * PROJ_Y;
    return {
      x: sx + (sy - H * 0.62) * roll * 0.004,
      y: sy,
      s: scale,
      dz: dz
    };
  }

  function pix(worldSize, proj) {
    return worldSize * proj.s * H * PROJ_Y;
  }

  function ensureAudio() {
    if (audioCtx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    var buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.55;
    rollNode = audioCtx.createBufferSource();
    rollNode.buffer = buffer;
    rollNode.loop = true;
    var filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    rollGain = audioCtx.createGain();
    rollGain.gain.value = 0;
    rollNode.connect(filter);
    filter.connect(rollGain);
    rollGain.connect(audioCtx.destination);
    rollNode.start();
  }

  function beep(freq, dur, type, vol) {
    if (!audioCtx) return;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = type || "sine";
    o.frequency.value = freq;
    g.gain.value = vol || 0.05;
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  }

  function setRoll(speed, playing) {
    if (!rollGain || !audioCtx) return;
    var v = playing ? Math.min(0.055, 0.008 + speed * 0.0014) : 0;
    rollGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.08);
  }

  function showBanner(text, t) {
    bannerEl.textContent = text;
    bannerEl.classList.remove("is-hidden");
    state.bannerT = t || 1.1;
  }

  function hideBanner() {
    bannerEl.classList.add("is-hidden");
  }

  function setHudVisible(on) {
    hud.classList.toggle("is-hidden", !on);
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    var narrow = W < 900;
    touchEl.classList.toggle("is-hidden", !(on && (coarse || narrow)));
  }

  function updateBestLine() {
    if (state.best > 0) {
      bestLine.textContent = "最佳 Best  " + state.best.toFixed(2) + "s";
    } else {
      bestLine.textContent = "最佳 Best —";
    }
  }

  function resetHits() {
    var bags = [course.roots, course.rocks, course.lips];
    var b;
    var i;
    for (b = 0; b < bags.length; b++) {
      for (i = 0; i < bags[b].length; i++) bags[b][i].hit = false;
    }
  }

  function resetRun() {
    player = resetPlayer();
    player.x = centerAt(10);
    course = buildCourse();
    resetHits();
    state.time = 0;
    state.gatesPassed = 0;
    state.misses = 0;
    state.falls = 0;
    state.countdown = 0.95;
    state.shake = 0;
    particles = [];
    hideBanner();
    spawnMotes();
    syncHud();
  }

  function startRun() {
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    resetRun();
    state.mode = "play";
    titleEl.classList.add("is-hidden");
    pauseEl.classList.add("is-hidden");
    resultEl.classList.add("is-hidden");
    setHudVisible(true);
    canvas.focus();
    showBanner("预备 Ready", 0.55);
  }

  function goTitle() {
    state.mode = "title";
    titleEl.classList.remove("is-hidden");
    pauseEl.classList.add("is-hidden");
    resultEl.classList.add("is-hidden");
    setHudVisible(false);
    hideBanner();
    setRoll(0, false);
    updateBestLine();
    attractZ = 18;
  }

  function pauseGame() {
    if (state.mode !== "play") return;
    state.mode = "pause";
    pauseEl.classList.remove("is-hidden");
    setRoll(0, false);
  }

  function resumeGame() {
    if (state.mode !== "pause") return;
    state.mode = "play";
    pauseEl.classList.add("is-hidden");
    canvas.focus();
  }

  function medalForWin() {
    var misses = state.misses;
    var falls = state.falls;
    var t = state.time;
    if (t <= 68 && misses === 0 && falls === 0) return { label: "金牌 Gold", cls: "" };
    if (t <= 84 && misses <= 1 && falls <= 1) return { label: "银牌 Silver", cls: "silver" };
    if (t <= 108 && misses <= 2) return { label: "铜牌 Bronze", cls: "bronze" };
    return { label: "完赛 Finish", cls: "finish" };
  }

  function finishRun(ok, reason) {
    state.mode = "result";
    setHudVisible(false);
    resultEl.classList.remove("is-hidden");
    setRoll(0, false);
    resultMedal.className = "medal";
    if (!ok) {
      resultEye.textContent = "未完赛 Did not finish";
      resultTitle.textContent = "速降中止 Run ended";
      resultMedal.textContent = "失败 Fail";
      resultMedal.classList.add("fail");
      resultDetail.textContent = reason + "  时间 Time " + state.time.toFixed(2) + "s";
      beep(120, 0.32, "sawtooth", 0.06);
      return;
    }
    var medal = medalForWin();
    resultEye.textContent = "茶亭 Finish · 竹岭";
    resultTitle.textContent = "抵达茶亭 Pavilion reached";
    resultMedal.textContent = medal.label;
    if (medal.cls) resultMedal.classList.add(medal.cls);
    var bestNote = "";
    if (!state.best || state.time < state.best) {
      state.best = state.time;
      writeBest(state.time);
      updateBestLine();
      bestNote = "  新纪录 New best!";
    }
    resultDetail.textContent =
      "时间 Time " + state.time.toFixed(2) + "s · 旗门 Gates " +
      state.gatesPassed + "/" + course.gates.length +
      " · 漏门 Misses " + state.misses +
      " · 摔倒 Falls " + state.falls + bestNote;
    beep(620, 0.16, "triangle", 0.055);
    beep(840, 0.26, "triangle", 0.045);
  }

  function spawnMotes() {
    motes = [];
    var i;
    for (i = 0; i < 70; i++) {
      motes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        z: 0.25 + Math.random() * 1.3,
        r: 0.7 + Math.random() * 1.6,
        drift: Math.random() * Math.PI * 2
      });
    }
  }

  function burst(x, y, color, n) {
    var i;
    for (i = 0; i < n; i++) {
      particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 160,
        vy: -30 - Math.random() * 110,
        life: 0.32 + Math.random() * 0.34,
        color: color,
        r: 1.4 + Math.random() * 2.1
      });
    }
  }

  function steerInput() {
    var s = 0;
    if (keys.ArrowLeft || keys.a || keys.A || touch.left) s -= 1;
    if (keys.ArrowRight || keys.d || keys.D || touch.right) s += 1;
    return s;
  }

  function brakeInput() {
    return !!(keys.ArrowDown || keys.s || keys.S || touch.brake);
  }

  function crash(kind) {
    if (player.invuln > 0 || player.crashT > 0) return;
    player.crashT = 1.35;
    player.invuln = 1.9;
    player.wobbleT = 0;
    player.vz *= 0.28;
    player.vx *= 0.15;
    player.vy = 0;
    player.y = 0;
    player.grounded = true;
    player.lean *= 0.2;
    state.falls += 1;
    state.shake = 0.5;
    var p = project(player.x, groundY(player.z) + 0.8, player.z);
    if (p) burst(p.x, p.y, "#d8c4a0", 16);
    beep(80, 0.24, "sawtooth", 0.07);
    showBanner(kind === "edge" ? "出径 Off trail" : "摔倒 Crash", 0.9);
    if (state.falls >= MAX_FALLS) {
      finishRun(false, "摔倒次数用尽 Too many crashes.");
    }
  }

  function wobble(kind) {
    if (player.invuln > 0 || player.crashT > 0) return;
    if (player.wobbleT > 0.35) {
      crash(kind);
      return;
    }
    player.wobbleT = 0.95;
    player.vz *= 0.74;
    player.vx += (Math.random() - 0.5) * 6.5;
    state.shake = 0.32;
    var p = project(player.x, groundY(player.z) + 0.7, player.z);
    if (p) burst(p.x, p.y, "#c4b08a", 10);
    beep(160, 0.12, "square", 0.04);
    showBanner(kind === "rock" ? "磕石 Rock" : "颠簸 Wobble", 0.65);
  }

  function updatePlay(dt) {
    if (state.countdown > 0) {
      var prev = Math.ceil(state.countdown);
      state.countdown -= dt;
      var now = Math.ceil(state.countdown);
      if (now !== prev && now > 0) showBanner(String(now), 0.65);
      if (state.countdown <= 0) showBanner("出发 GO", 0.7);
      player.vz = 15;
      return;
    }

    state.time += dt;
    var steer = steerInput();
    player.brake = brakeInput() && player.crashT <= 0;

    if (player.crashT > 0) {
      player.crashT -= dt;
      player.vz += (14 - player.vz) * Math.min(1, dt * 2.2);
      player.z += player.vz * dt;
      player.x += (centerAt(player.z) - player.x) * Math.min(1, dt * 1.6);
      player.lean *= 0.88;
      checkCourseEvents();
      if (player.z >= FINISH_Z) finishRun(true);
      return;
    }

    var steps = onSteps(player.z);
    var creek = onCreek(player.z);
    var berm = bermAt(player.z);
    var maxSp = 31.5;
    var minSp = player.brake ? 8.5 : 13.5;
    var accel = 16.8;
    if (steps) accel -= 2.4;
    if (creek && player.y < 0.35) accel -= 4.2;
    if (player.brake) accel -= 26;
    if (!player.grounded) accel -= 1.1;
    if (player.wobbleT > 0) accel -= 4;
    player.vz += accel * dt;
    var drag = player.brake ? 1.55 : 0.38;
    if (steps) drag += 0.12;
    if (creek && player.grounded) drag += 0.55;
    player.vz -= player.vz * drag * dt;
    if (player.vz > maxSp) player.vz = maxSp;
    if (player.vz < minSp) player.vz += (minSp - player.vz) * Math.min(1, dt * 2.6);

    var turn = player.brake ? 26 : 21;
    if (!player.grounded) turn *= 0.48;
    if (player.wobbleT > 0) turn *= 0.55;
    if (berm) turn *= 1.12;
    player.vx += steer * turn * dt;
    var grip = player.brake ? 5.4 : 3.7;
    if (berm) {
      var into = steer === berm.dir || (steer === 0 && Math.abs(player.lean + berm.dir * 0.4) < 0.55);
      grip = into ? 5.1 : 2.5;
      if (!into && player.vz > 22 && player.grounded) {
        player.vx += berm.dir * -1 * 7 * dt;
      }
    }
    player.vx -= player.vx * grip * dt;
    player.x += player.vx * dt;

    var targetLean = -steer * 0.62;
    if (berm) targetLean += -berm.dir * 0.28;
    player.lean += (targetLean - player.lean) * Math.min(1, dt * 7.2);
    if (player.wobbleT > 0) {
      player.wobbleT -= dt;
      player.lean += Math.sin(state.time * 28) * 0.08;
    }

    if (player.grounded && Math.abs(steer) > 0 && player.vz > 27 && !player.brake && !berm) {
      player.wobbleT = Math.max(player.wobbleT, 0.22);
    }

    var hopPress = keys[" "] || hopQueued || touch.hop;
    if (hopPress && player.grounded && player.crashT <= 0) {
      player.hopLoad = Math.min(0.12, player.hopLoad + dt);
      if (player.hopLoad >= 0.05 || hopQueued || touch.hop) {
        player.vy = 6.15 + player.vz * 0.035;
        player.grounded = false;
        player.y = 0.04;
        player.hopLoad = 0;
        hopQueued = false;
        touch.hop = false;
        beep(310, 0.07, "triangle", 0.035);
        var hp = project(player.x, groundY(player.z) + 0.2, player.z);
        if (hp) burst(hp.x, hp.y + 8, "#b7a07a", 6);
      }
    } else {
      player.hopLoad = 0;
      hopQueued = false;
      if (!hopPress) touch.hop = false;
    }

    if (!player.grounded) {
      player.vy -= 24.5 * dt;
      player.y += player.vy * dt;
      if (player.y <= 0) {
        player.y = 0;
        if (player.vy < -9.8) wobble("land");
        player.vy = 0;
        player.grounded = true;
        beep(140, 0.05, "sine", 0.025);
      }
    }

    player.cadence += player.vz * dt * (player.brake ? 0.4 : 1.15);
    player.z += player.vz * dt;
    if (player.invuln > 0) player.invuln -= dt;

    var cx = centerAt(player.z);
    var hw = halfWidthAt(player.z);
    var edge = Math.abs(player.x - cx) - hw;
    if (edge > 0.25) {
      player.vz *= 1 - Math.min(0.5, edge * 0.1) * dt * 7;
      player.x += (cx - player.x) * Math.min(1, dt * 1.1);
      if (edge > 2.15) crash("edge");
    }

    collideTrail(dt);
    checkCourseEvents();

    if (player.z >= FINISH_Z) finishRun(true);
    if (state.time > 130) finishRun(false, "超时 Time expired.");
  }

  function collideTrail() {
    if (player.crashT > 0 || player.invuln > 0) return;
    var i;
    var z = player.z;
    var x = player.x;

    for (i = 0; i < course.roots.length; i++) {
      var r = course.roots[i];
      if (r.hit || Math.abs(r.z - z) > 1.95) continue;
      if (Math.abs(x - r.x) > r.w * 0.55) continue;
      r.hit = true;
      if (!player.grounded && player.y > 0.48) {
        beep(480, 0.06, "triangle", 0.03);
        continue;
      }
      if (player.vz < 16.5 || player.brake) {
        player.vz *= 0.9;
        player.wobbleT = Math.max(player.wobbleT, 0.28);
        showBanner("压根 Root", 0.4);
      } else if (player.vz < 23.5) {
        wobble("root");
      } else {
        crash("root");
      }
    }

    for (i = 0; i < course.lips.length; i++) {
      var lip = course.lips[i];
      if (lip.hit || Math.abs(lip.z - z) > 2.05) continue;
      if (Math.abs(x - lip.x) > lip.w * 0.55) continue;
      lip.hit = true;
      if (!player.grounded && player.y > 0.62) {
        if (player.grounded === false) {
          player.vy = Math.max(player.vy, 2.4);
        }
        continue;
      }
      if (player.vz < 15 || player.brake) {
        player.vz *= 0.86;
        showBanner("岩唇 Lip", 0.4);
      } else if (player.vz < 22.8) {
        wobble("rock");
      } else {
        crash("rock");
      }
    }

    for (i = 0; i < course.rocks.length; i++) {
      var rock = course.rocks[i];
      if (rock.hit) continue;
      var dx = x - rock.x;
      var dz = z - rock.z;
      var rad = 0.72 * rock.s;
      if (dx * dx + dz * dz < rad * rad) {
        rock.hit = true;
        if (!player.grounded && player.y > 0.7) continue;
        if (player.vz < 18 || player.brake) wobble("rock");
        else crash("rock");
      }
    }

    if (onCreek(z) && player.grounded) {
      var onStone = false;
      for (i = 0; i < course.stones.length; i++) {
        var st = course.stones[i];
        if (Math.abs(st.z - z) < 1.3 && Math.abs(x - st.x) < st.w * 0.7) {
          onStone = true;
          break;
        }
      }
      if (!onStone && player.vz > 21 && player.lastHitZ < z - 6) {
        player.lastHitZ = z;
        wobble("creek");
      }
    }

    if (onSteps(z) && player.grounded && player.vz > 26.5 && !player.brake) {
      if (Math.floor(z * 0.55) !== Math.floor((z - player.vz * 0.016) * 0.55)) {
        player.vz *= 0.97;
        state.shake = Math.max(state.shake, 0.08);
      }
    }
  }

  function checkCourseEvents() {
    var i;
    for (i = 0; i < course.gates.length; i++) {
      var g = course.gates[i];
      if (g.passed || g.missed) continue;
      if (player.z < g.z) continue;
      var half = g.gap * 0.5;
      if (Math.abs(player.x - g.x) <= half + 0.45) {
        g.passed = true;
        state.gatesPassed += 1;
        var p = project(g.x, groundY(g.z) + 1.8, g.z);
        if (p) burst(p.x, p.y, "#e0a04a", 9);
        beep(500 + state.gatesPassed * 8, 0.09, "triangle", 0.04);
        showBanner("过门 Gate", 0.45);
      } else {
        g.missed = true;
        state.misses += 1;
        showBanner("漏门 Missed gate", 0.7);
        beep(170, 0.12, "square", 0.04);
        if (state.misses >= MAX_MISSES) {
          finishRun(false, "漏门过多 Too many missed gates.");
          return;
        }
      }
    }
  }

  function updateFx(dt) {
    var i;
    var spd = state.mode === "play" ? player.vz : 10;
    if (state.mode === "title") {
      attractZ += dt * 7.5;
      if (attractZ > 240) attractZ = 18;
    }
    for (i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.drift += dt;
      m.y += (10 + spd * 1.1) * m.z * dt;
      m.x += Math.sin(m.drift) * 10 * dt - (state.mode === "play" ? player.vx * 6 * dt : 0);
      if (m.y > H + 4) {
        m.y = -4;
        m.x = Math.random() * W;
      }
      if (m.x < -4) m.x = W + 4;
      if (m.x > W + 4) m.x = -4;
    }
    for (i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    if (state.bannerT > 0) {
      state.bannerT -= dt;
      if (state.bannerT <= 0) hideBanner();
    }
    if (state.shake > 0) state.shake -= dt;
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.52);
    g.addColorStop(0, "#6a4a62");
    g.addColorStop(0.38, "#d4844a");
    g.addColorStop(0.72, "#e8b56a");
    g.addColorStop(1, "#c9b48a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255, 214, 140, 0.9)";
    ctx.beginPath();
    ctx.arc(W * 0.78, H * 0.2, Math.max(28, H * 0.055), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 186, 96, 0.22)";
    ctx.beginPath();
    ctx.arc(W * 0.78, H * 0.2, Math.max(54, H * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRidges() {
    var cam = camState();
    ctx.fillStyle = "#6a5848";
    ctx.beginPath();
    ctx.moveTo(0, H * 0.4);
    ctx.lineTo(W * 0.18, H * 0.26);
    ctx.lineTo(W * 0.34, H * 0.34);
    ctx.lineTo(W * 0.52, H * 0.22);
    ctx.lineTo(W * 0.7, H * 0.33);
    ctx.lineTo(W * 0.88, H * 0.24);
    ctx.lineTo(W, H * 0.36);
    ctx.lineTo(W, H * 0.5);
    ctx.lineTo(0, H * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#4f6a3c";
    var i;
    for (i = 0; i < 7; i++) {
      var ty = H * (0.355 + i * 0.012);
      var inset = 18 + i * 22 + Math.sin(cam.z * 0.01 + i) * 6;
      ctx.beginPath();
      ctx.moveTo(inset, ty);
      ctx.lineTo(W * 0.28, ty + 8);
      ctx.lineTo(W * 0.28, ty + 16);
      ctx.lineTo(inset, ty + 10);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W - inset, ty + 2);
      ctx.lineTo(W * 0.72, ty + 10);
      ctx.lineTo(W * 0.72, ty + 18);
      ctx.lineTo(W - inset, ty + 12);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "rgba(232, 214, 176, 0.22)";
    ctx.fillRect(0, H * 0.33, W, H * 0.12);
  }

  function drawTrail() {
    var cam = camState();
    var zFar = cam.z + 168;
    var zNear = cam.z - 1.2;
    var z;
    for (z = zFar; z > zNear; z -= STEP) {
      var z0 = z;
      var z1 = Math.max(zNear, z - STEP);
      var c0 = centerAt(z0);
      var c1 = centerAt(z1);
      var w0 = halfWidthAt(z0);
      var w1 = halfWidthAt(z1);
      var y0 = groundY(z0);
      var y1 = groundY(z1);
      var l0 = project(c0 - w0, y0 + bankAt(z0, c0 - w0), z0);
      var r0 = project(c0 + w0, y0 + bankAt(z0, c0 + w0), z0);
      var l1 = project(c1 - w1, y1 + bankAt(z1, c1 - w1), z1);
      var r1 = project(c1 + w1, y1 + bankAt(z1, c1 + w1), z1);
      if (!l0 || !r0 || !l1 || !r1) continue;

      var shoulder = onCreek(z0) ? "#3d6a62" : "#4a5c34";
      ctx.fillStyle = shoulder;
      ctx.beginPath();
      ctx.moveTo(0, l1.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.lineTo(l0.x, l0.y);
      ctx.lineTo(0, l0.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, r1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r0.x, r0.y);
      ctx.lineTo(W, r0.y);
      ctx.closePath();
      ctx.fill();

      var tone = ((z0 / STEP) | 0) % 2 === 0 ? "#8a7760" : "#7b6854";
      if (onSteps(z0)) tone = ((z0 / 1.55) | 0) % 2 === 0 ? "#9a8870" : "#6a5c4c";
      if (onCreek(z0)) tone = "#3f6a64";
      if (bermAt(z0)) tone = "#806c56";
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(l0.x, l0.y);
      ctx.lineTo(r0.x, r0.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(90, 110, 58, 0.28)";
      ctx.beginPath();
      ctx.moveTo(l0.x, l0.y);
      ctx.lineTo(l0.x + (r0.x - l0.x) * 0.08, l0.y);
      ctx.lineTo(l1.x + (r1.x - l1.x) * 0.08, l1.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r0.x, r0.y);
      ctx.lineTo(r0.x - (r0.x - l0.x) * 0.08, r0.y);
      ctx.lineTo(r1.x - (r1.x - l1.x) * 0.08, r1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(48, 36, 24, 0.32)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(l0.x, l0.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.moveTo(r0.x, r0.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.stroke();

      if (onSteps(z0) || ((z0 / 3.2) | 0) % 2 === 0) {
        ctx.strokeStyle = onSteps(z0) ? "rgba(42, 32, 22, 0.42)" : "rgba(52, 40, 28, 0.18)";
        ctx.beginPath();
        ctx.moveTo(l0.x, l0.y);
        ctx.lineTo(r0.x, r0.y);
        ctx.stroke();
      }
    }

    var cam = camState();
    var nc = centerAt(cam.z);
    var nw = halfWidthAt(cam.z);
    var ny = groundY(cam.z);
    var fl = project(nc - nw, ny, cam.z + 0.2);
    var fr = project(nc + nw, ny, cam.z + 0.2);
    ctx.fillStyle = "#7b6854";
    ctx.beginPath();
    if (fl && fr) {
      ctx.moveTo(fl.x, fl.y);
      ctx.lineTo(fr.x, fr.y);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
    } else {
      ctx.rect(0, H * 0.72, W, H * 0.28);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawBambooStalk(b, t) {
    var base = project(b.x, groundY(b.z), b.z);
    if (!base || base.dz > 150) return;
    var top = project(b.x + b.lean * b.h, groundY(b.z) + b.h, b.z);
    if (!top) return;
    var w = Math.max(1.4, pix(b.thick, base));
    var sway = Math.sin(t * 1.3 + b.z * 0.08) * w * 0.35;
    ctx.strokeStyle = "#2f5a30";
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x + sway, top.y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(180, 210, 120, 0.35)";
    ctx.lineWidth = Math.max(1, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.15, base.y);
    ctx.lineTo(top.x + sway - w * 0.15, top.y);
    ctx.stroke();

    var n;
    var nodes = 4;
    for (n = 1; n <= nodes; n++) {
      var k = n / (nodes + 0.4);
      var nx = lerp(base.x, top.x + sway, k);
      var ny = lerp(base.y, top.y, k);
      ctx.strokeStyle = "#244826";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(nx - w * 0.7, ny);
      ctx.lineTo(nx + w * 0.7, ny);
      ctx.stroke();
      if (n > 1) {
        var side = n % 2 ? 1 : -1;
        ctx.fillStyle = n % 2 ? "#5f8a3e" : "#6f9a48";
        ctx.beginPath();
        ctx.ellipse(nx + side * w * 2.4, ny - w * 0.4, w * 2.8, w * 0.75, side * -0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7eaa52";
        ctx.beginPath();
        ctx.ellipse(nx + side * w * 3.6, ny - w * 1.3, w * 2.1, w * 0.55, side * -0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawRoot(r) {
    var p = project(r.x, groundY(r.z) + 0.04, r.z);
    if (!p) return;
    var w = pix(r.w, p);
    var thick = Math.max(2, pix(0.09, p));
    ctx.strokeStyle = "#3d2a1c";
    ctx.lineWidth = thick;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.5, p.y + thick * 0.4);
    ctx.quadraticCurveTo(p.x - w * 0.1, p.y - thick * 1.1, p.x + w * 0.5, p.y);
    ctx.stroke();
    ctx.strokeStyle = "#6b4a2c";
    ctx.lineWidth = Math.max(1, thick * 0.45);
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.42, p.y);
    ctx.quadraticCurveTo(p.x + w * 0.08, p.y - thick * 0.8, p.x + w * 0.38, p.y + thick * 0.2);
    ctx.stroke();
    ctx.strokeStyle = "#4a3424";
    ctx.lineWidth = Math.max(1, thick * 0.4);
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.1, p.y);
    ctx.lineTo(p.x - w * 0.28, p.y + thick * 1.3);
    ctx.moveTo(p.x + w * 0.12, p.y);
    ctx.lineTo(p.x + w * 0.3, p.y + thick * 1.1);
    ctx.stroke();
  }

  function drawRock(o) {
    var p = project(o.x, groundY(o.z) + 0.2 * o.s, o.z);
    if (!p) return;
    var s = pix(0.7 * o.s, p);
    ctx.fillStyle = "#5a534c";
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y + s * 0.35);
    ctx.lineTo(p.x - s * 0.4, p.y - s * 0.55);
    ctx.lineTo(p.x + s * 0.55, p.y - s * 0.4);
    ctx.lineTo(p.x + s * 0.9, p.y + s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7a7268";
    ctx.beginPath();
    ctx.moveTo(p.x - s * 0.3, p.y - s * 0.1);
    ctx.lineTo(p.x + s * 0.2, p.y - s * 0.45);
    ctx.lineTo(p.x + s * 0.35, p.y);
    ctx.closePath();
    ctx.fill();
  }

  function drawLip(lip) {
    var y = groundY(lip.z);
    var a = project(lip.x - lip.w * 0.5, y + 0.08, lip.z);
    var b = project(lip.x + lip.w * 0.5, y + 0.08, lip.z);
    var c = project(lip.x + lip.w * 0.5, y + 0.28, lip.z + 0.7);
    var d = project(lip.x - lip.w * 0.5, y + 0.28, lip.z + 0.7);
    if (!a || !b || !c || !d) return;
    ctx.fillStyle = "#8a7c6a";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c4b49a";
    ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y) - 2, Math.abs(b.x - a.x), 3);
  }

  function drawStone(st) {
    var p = project(st.x, groundY(st.z) + 0.12, st.z);
    if (!p) return;
    var w = pix(st.w, p);
    var h = pix(0.22, p);
    ctx.fillStyle = "#8a8478";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w * 0.5, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b0aa9c";
    ctx.beginPath();
    ctx.ellipse(p.x - w * 0.08, p.y - h * 0.2, w * 0.28, h * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGate(g) {
    var y = groundY(g.z);
    var left = project(g.x - g.gap * 0.5, y, g.z);
    var right = project(g.x + g.gap * 0.5, y, g.z);
    var lt = project(g.x - g.gap * 0.5, y + 2.5, g.z);
    var rt = project(g.x + g.gap * 0.5, y + 2.5, g.z);
    if (!left || !right || !lt || !rt) return;
    var passed = g.passed;
    ctx.strokeStyle = passed ? "#8aaa62" : "#d8c48a";
    ctx.lineWidth = Math.max(2, pix(0.12, left));
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(lt.x, lt.y);
    ctx.moveTo(right.x, right.y);
    ctx.lineTo(rt.x, rt.y);
    ctx.stroke();
    ctx.strokeStyle = passed ? "rgba(180, 210, 130, 0.7)" : "rgba(232, 196, 110, 0.85)";
    ctx.lineWidth = Math.max(1.5, pix(0.06, left));
    ctx.beginPath();
    ctx.moveTo(lt.x, lt.y);
    ctx.lineTo(rt.x, rt.y);
    ctx.stroke();

    drawPaperFlag(lt.x, lt.y, pix(0.55, left), g.missed);
    drawPaperFlag(rt.x, rt.y, pix(0.55, right), g.missed);
  }

  function drawPaperFlag(x, y, s, missed) {
    ctx.fillStyle = missed ? "#7a4038" : "#c4452d";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + s * 1.3, y + s * 0.28);
    ctx.lineTo(x, y + s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f3e6c8";
    ctx.fillRect(x + s * 0.15, y + s * 0.22, s * 0.45, s * 0.12);
  }

  function drawFlagPole(f) {
    var y = groundY(f.z);
    var b = project(f.x, y, f.z);
    var t = project(f.x, y + 1.7, f.z);
    if (!b || !t) return;
    ctx.strokeStyle = "#cbb892";
    ctx.lineWidth = Math.max(1, pix(0.05, b));
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    drawPaperFlag(t.x, t.y, pix(0.42, b), false);
  }

  function drawPavilion() {
    var z = FINISH_Z + 5;
    var cx = centerAt(FINISH_Z);
    var y = groundY(z);
    var base = project(cx, y, z);
    if (!base) return;
    var w = pix(6.4, base);
    var h = pix(4.1, base);
    ctx.fillStyle = "#6a3a28";
    ctx.fillRect(base.x - w * 0.42, base.y - h * 0.55, w * 0.84, h * 0.55);
    ctx.fillStyle = "#3a2418";
    ctx.fillRect(base.x - w * 0.12, base.y - h * 0.38, w * 0.24, h * 0.38);
    ctx.fillStyle = "#c45a32";
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.58, base.y - h * 0.52);
    ctx.lineTo(base.x, base.y - h * 0.98);
    ctx.lineTo(base.x + w * 0.58, base.y - h * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e0a04a";
    ctx.fillRect(base.x - w * 0.08, base.y - h * 1.08, w * 0.16, h * 0.12);
    ctx.fillStyle = "rgba(243, 230, 200, 0.9)";
    ctx.font = Math.max(11, pix(0.38, base)) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("茶亭", base.x, base.y - h * 0.62);
  }

  function drawWorld(t) {
    var cam = camState();
    var items = [];
    var i;
    for (i = 0; i < course.bamboo.length; i++) {
      var b = course.bamboo[i];
      if (b.z < cam.z - 2 || b.z > cam.z + 155) continue;
      items.push({ z: b.z, kind: "bamboo", ref: b });
    }
    for (i = 0; i < course.roots.length; i++) {
      if (course.roots[i].z < cam.z - 1 || course.roots[i].z > cam.z + 140) continue;
      items.push({ z: course.roots[i].z, kind: "root", ref: course.roots[i] });
    }
    for (i = 0; i < course.rocks.length; i++) {
      if (course.rocks[i].z < cam.z - 1 || course.rocks[i].z > cam.z + 140) continue;
      items.push({ z: course.rocks[i].z, kind: "rock", ref: course.rocks[i] });
    }
    for (i = 0; i < course.lips.length; i++) {
      if (course.lips[i].z < cam.z - 1 || course.lips[i].z > cam.z + 140) continue;
      items.push({ z: course.lips[i].z, kind: "lip", ref: course.lips[i] });
    }
    for (i = 0; i < course.stones.length; i++) {
      if (course.stones[i].z < cam.z - 1 || course.stones[i].z > cam.z + 140) continue;
      items.push({ z: course.stones[i].z, kind: "stone", ref: course.stones[i] });
    }
    for (i = 0; i < course.flags.length; i++) {
      if (course.flags[i].z < cam.z - 1 || course.flags[i].z > cam.z + 140) continue;
      items.push({ z: course.flags[i].z, kind: "flag", ref: course.flags[i] });
    }
    for (i = 0; i < course.gates.length; i++) {
      if (course.gates[i].z < cam.z - 1 || course.gates[i].z > cam.z + 150) continue;
      items.push({ z: course.gates[i].z, kind: "gate", ref: course.gates[i] });
    }
    items.push({ z: FINISH_Z + 5, kind: "pav", ref: null });
    items.sort(function (a, b) { return b.z - a.z; });

    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.kind === "bamboo") drawBambooStalk(it.ref, t);
      else if (it.kind === "root") drawRoot(it.ref);
      else if (it.kind === "rock") drawRock(it.ref);
      else if (it.kind === "lip") drawLip(it.ref);
      else if (it.kind === "stone") drawStone(it.ref);
      else if (it.kind === "flag") drawFlagPole(it.ref);
      else if (it.kind === "gate") drawGate(it.ref);
      else if (it.kind === "pav") drawPavilion();
    }
  }

  function drawRider() {
    var cam = camState();
    var show = state.mode !== "title";
    var px = show ? player.x : centerAt(attractZ);
    var pz = show ? player.z : attractZ;
    var py = show ? player.y : 0;
    var lean = show ? player.lean : Math.sin(attractZ * 0.04) * 0.12;
    var crashT = show ? player.crashT : 0;
    var p = project(px, groundY(pz) + py, pz + 0.4);
    if (!p) {
      p = { x: W * 0.5, y: H * 0.82, s: 0.18 };
    }
    var s = Math.max(58, Math.min(148, pix(3.15, p)));
    var x = W * 0.5 + lean * s * 0.22;
    var y = H * 0.81 - py * s * 0.28;
    if (crashT > 0) {
      x += Math.sin(crashT * 14) * 12;
      lean = 1.15;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean * 0.42);

    ctx.fillStyle = "rgba(30, 22, 16, 0.3)";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.46, s * 0.5, s * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    var hopSquash = show && player.hopLoad > 0 ? 0.92 : 1;
    ctx.scale(1, hopSquash);

    ctx.strokeStyle = "#14110e";
    ctx.lineWidth = Math.max(3.5, s * 0.065);
    ctx.beginPath();
    ctx.ellipse(-s * 0.16, s * 0.26, s * 0.2, s * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(s * 0.2, -s * 0.18, s * 0.15, s * 0.15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#2a241c";
    ctx.beginPath();
    ctx.arc(-s * 0.16, s * 0.26, s * 0.05, 0, Math.PI * 2);
    ctx.arc(s * 0.2, -s * 0.18, s * 0.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#3a3024";
    ctx.lineWidth = Math.max(2.4, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, s * 0.26);
    ctx.lineTo(-s * 0.02, s * 0.02);
    ctx.lineTo(s * 0.2, -s * 0.18);
    ctx.moveTo(-s * 0.16, s * 0.26);
    ctx.lineTo(s * 0.1, s * 0.04);
    ctx.lineTo(s * 0.2, -s * 0.18);
    ctx.moveTo(-s * 0.02, s * 0.02);
    ctx.lineTo(s * 0.1, s * 0.04);
    ctx.stroke();

    ctx.fillStyle = "#2a2218";
    ctx.fillRect(-s * 0.12, -s * 0.02, s * 0.18, s * 0.05);
    ctx.strokeStyle = "#1a1612";
    ctx.lineWidth = Math.max(2.2, s * 0.038);
    ctx.beginPath();
    ctx.moveTo(s * 0.02, -s * 0.28);
    ctx.lineTo(s * 0.34, -s * 0.3);
    ctx.stroke();

    var cad = show ? player.cadence : attractZ * 0.4;
    var leg = Math.sin(cad) * s * 0.09;
    ctx.strokeStyle = "#1c1814";
    ctx.lineWidth = Math.max(3, s * 0.055);
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, -s * 0.08);
    ctx.lineTo(-s * 0.12, s * 0.12 + leg);
    ctx.lineTo(-s * 0.04, s * 0.22);
    ctx.moveTo(s * 0.06, -s * 0.08);
    ctx.lineTo(s * 0.12, s * 0.1 - leg);
    ctx.lineTo(s * 0.02, s * 0.22);
    ctx.stroke();

    ctx.fillStyle = "#2a3a30";
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, -s * 0.06);
    ctx.lineTo(s * 0.14, -s * 0.1);
    ctx.lineTo(s * 0.12, -s * 0.4);
    ctx.lineTo(-s * 0.1, -s * 0.38);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#7a5230";
    ctx.fillRect(-s * 0.12, -s * 0.4, s * 0.2, s * 0.16);

    ctx.strokeStyle = "#1c1814";
    ctx.lineWidth = Math.max(2.6, s * 0.048);
    ctx.beginPath();
    ctx.moveTo(-s * 0.1, -s * 0.3);
    ctx.lineTo(-s * 0.02, -s * 0.28);
    ctx.lineTo(s * 0.08, -s * 0.29);
    ctx.lineTo(s * 0.28, -s * 0.3);
    ctx.stroke();

    ctx.fillStyle = "#1a1612";
    ctx.beginPath();
    ctx.arc(s * 0.02, -s * 0.52, s * 0.125, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c45a32";
    ctx.beginPath();
    ctx.arc(s * 0.02, -s * 0.54, s * 0.125, Math.PI * 1.05, Math.PI * 2.05);
    ctx.fill();
    ctx.fillStyle = "#e8c898";
    ctx.beginPath();
    ctx.arc(s * 0.04, -s * 0.48, s * 0.065, 0.15, Math.PI - 0.1);
    ctx.fill();

    ctx.restore();
  }

  function drawMotes() {
    var i;
    for (i = 0; i < motes.length; i++) {
      var m = motes[i];
      ctx.fillStyle = "rgba(243, 230, 200," + (0.12 + m.z * 0.12) + ")";
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(232, 214, 176, 0.18)";
    ctx.fillRect(0, H * 0.28, W, H * 0.18);
    ctx.fillStyle = "rgba(214, 196, 160, 0.1)";
    ctx.fillRect(0, H * 0.52, W, H * 0.12);
  }

  function drawParticles() {
    var i;
    for (i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLeanMeter() {
    if (state.mode !== "play" && state.mode !== "pause") return;
    var x = W * 0.5;
    var y = H - (W < 900 ? 188 : 28);
    ctx.strokeStyle = "rgba(243, 230, 200, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 46, y);
    ctx.lineTo(x + 46, y);
    ctx.stroke();
    ctx.fillStyle = "#e0a04a";
    ctx.beginPath();
    ctx.arc(x + player.lean * 52, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function syncHud() {
    hudSpeed.textContent = String(Math.round(player.vz * 2.15));
    hudTime.textContent = state.time.toFixed(2);
    hudGates.textContent = state.gatesPassed + " / " + course.gates.length;
    hudFalls.textContent = state.falls + " / " + MAX_FALLS;
    hudMiss.textContent = state.misses + " / " + MAX_MISSES;
    hudSeg.textContent = segName(player.z);
    var pct = clamp(player.z / FINISH_Z, 0, 1) * 100;
    progressFill.style.width = pct.toFixed(2) + "%";
  }

  function draw(t) {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * state.shake, (Math.random() - 0.5) * 8 * state.shake);
    }
    drawSky();
    drawRidges();
    drawTrail();
    drawWorld(t);
    drawRider();
    drawMotes();
    drawParticles();
    drawLeanMeter();
    ctx.restore();
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    var t = ts / 1000;
    if (state.mode === "play") {
      updatePlay(dt);
      setRoll(player.vz, true);
      syncHud();
    } else {
      setRoll(0, false);
    }
    updateFx(dt);
    draw(t);
    requestAnimationFrame(frame);
  }

  function bindHold(id, key) {
    var el = document.getElementById(id);
    function down(ev) {
      ev.preventDefault();
      touch[key] = true;
      el.classList.add("is-held");
    }
    function up() {
      touch[key] = false;
      el.classList.remove("is-held");
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", up);
    el.addEventListener("pointercancel", up);
  }

  function onKey(ev, down) {
    var k = ev.key;
    if (k === " " || k === "Spacebar") {
      ev.preventDefault();
      keys[" "] = down;
      if (down) hopQueued = true;
      return;
    }
    keys[k] = down;
    if (!down) return;
    if (k === "p" || k === "P" || k === "Escape") {
      if (state.mode === "play") pauseGame();
      else if (state.mode === "pause") resumeGame();
    }
    if (k === "r" || k === "R") {
      if (state.mode === "play" || state.mode === "pause" || state.mode === "result") startRun();
    }
    if ((k === "Enter" || k === " ") && state.mode === "title") startRun();
  }

  function bind() {
    window.addEventListener("resize", function () {
      resize();
      if (state.mode === "play" || state.mode === "pause") setHudVisible(true);
    });
    window.addEventListener("keydown", function (ev) { onKey(ev, true); });
    window.addEventListener("keyup", function (ev) { onKey(ev, false); });
    window.addEventListener("blur", function () {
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

    bindHold("btnLeft", "left");
    bindHold("btnRight", "right");
    bindHold("btnBrake", "brake");
    var hopBtn = document.getElementById("btnHop");
    hopBtn.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      touch.hop = true;
      hopQueued = true;
      hopBtn.classList.add("is-held");
    });
    hopBtn.addEventListener("pointerup", function () {
      touch.hop = false;
      hopBtn.classList.remove("is-held");
    });
    hopBtn.addEventListener("pointerleave", function () {
      touch.hop = false;
      hopBtn.classList.remove("is-held");
    });

    canvas.addEventListener("pointerdown", function () { canvas.focus(); });
  }

  resize();
  spawnMotes();
  updateBestLine();
  bind();
  requestAnimationFrame(frame);
})();
