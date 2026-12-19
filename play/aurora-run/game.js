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
  var hudScore = document.getElementById("hudScore");
  var hudCombo = document.getElementById("hudCombo");
  var hudGates = document.getElementById("hudGates");
  var hudFalls = document.getElementById("hudFalls");
  var progressFill = document.getElementById("progressFill");
  var btnLight = document.getElementById("btnLight");
  var bestLine = document.getElementById("bestLine");
  var resultEye = document.getElementById("resultEye");
  var resultTitle = document.getElementById("resultTitle");
  var resultMedal = document.getElementById("resultMedal");
  var resultDetail = document.getElementById("resultDetail");

  var COURSE_LEN = 3520;
  var FINISH_Z = 3440;
  var MAX_FALLS = 3;
  var MAX_MISSES = 5;
  var CAM_BACK = 8.4;
  var CAM_HEIGHT = 3.15;
  var CAM_DEPTH = 1.18;
  var PROJ_X = 0.27;
  var PROJ_Y = 0.92;
  var BEST_KEY = "aurora-run-best";

  var LIGHTS = ["day", "dusk", "aurora"];
  var LIGHT_LABEL = {
    day: "日光 Day",
    dusk: "黄昏 Dusk",
    aurora: "极光夜 Aurora"
  };

  var PAL = {
    day: {
      skyTop: "#6eafd0",
      skyBot: "#d7eef4",
      fog: "#c5e0ea",
      snow: "#eef6f8",
      snowAlt: "#dceaf0",
      snowShade: "#c5d8e2",
      lake: "#9fd4e4",
      lakeDeep: "#6fb4c8",
      pine: "#1c4a42",
      pineDark: "#12332e",
      snowCap: "#f4fbfd",
      rock: "#6b7380",
      rockDark: "#4a5260",
      cliff: "#5a6270",
      sun: "#fff4c8",
      mountain: "#7a9aab",
      mountainFar: "#9bb8c4",
      gateL: "#d64545",
      gateR: "#2f6fbf",
      hudGlow: "rgba(255,255,255,0.08)"
    },
    dusk: {
      skyTop: "#3a2a58",
      skyBot: "#e07a4a",
      fog: "#c4846a",
      snow: "#e8d4cc",
      snowAlt: "#d4b8b0",
      snowShade: "#b89088",
      lake: "#c48a78",
      lakeDeep: "#8a5a62",
      pine: "#1a3330",
      pineDark: "#101f1e",
      snowCap: "#f0ddd4",
      rock: "#6a5858",
      rockDark: "#3e3034",
      cliff: "#4a3c44",
      sun: "#ffb070",
      mountain: "#6a4a62",
      mountainFar: "#8a6070",
      gateL: "#ff6a4a",
      gateR: "#ffd27a",
      hudGlow: "rgba(224,122,74,0.12)"
    },
    aurora: {
      skyTop: "#050814",
      skyBot: "#122038",
      fog: "#1a3048",
      snow: "#c9dce6",
      snowAlt: "#a8c0cc",
      snowShade: "#7e98a8",
      lake: "#3a6a7a",
      lakeDeep: "#1e3e4c",
      pine: "#0e2422",
      pineDark: "#081614",
      snowCap: "#d7eef4",
      rock: "#3a4450",
      rockDark: "#222830",
      cliff: "#2a323c",
      sun: "#d7eef4",
      mountain: "#1a2838",
      mountainFar: "#243444",
      gateL: "#4dffc3",
      gateR: "#8b6cff",
      hudGlow: "rgba(77,255,195,0.12)"
    }
  };

  var keys = Object.create(null);
  var touch = { left: false, right: false, tuck: false, brake: false, jump: false };
  var jumpQueued = false;
  var W = 800;
  var H = 600;
  var dpr = 1;
  var lastTs = 0;
  var audioCtx = null;
  var windNode = null;
  var windGain = null;

  var state = {
    mode: "title",
    light: "day",
    time: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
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
  var flakes = [];
  var particles = [];

  function resetPlayer() {
    return {
      x: 0,
      z: 8,
      y: 0,
      vx: 0,
      vz: 26,
      vy: 0,
      lean: 0,
      grounded: true,
      crashT: 0,
      invuln: 0,
      tuck: false,
      brake: false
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

  function centerAt(z) {
    return Math.sin(z * 0.0036) * 7.2 + Math.sin(z * 0.0088 + 1.15) * 3.1;
  }

  function halfWidthAt(z) {
    if (z > 1120 && z < 1780) return 21.5;
    if (z > 1860 && z < 2580) return 12.8 + Math.sin(z * 0.02) * 0.6;
    if (z > 3000) return 15.5;
    return 16.2 + Math.sin(z * 0.006) * 1.4;
  }

  function onLake(z) {
    return z > 1120 && z < 1780;
  }

  function onCliff(z) {
    return z > 1860 && z < 2580;
  }

  function groundY(z) {
    return -z * 0.018 + Math.sin(z * 0.021) * 0.35;
  }

  function buildCourse() {
    var rng = mulberry32(20261219);
    var gates = [];
    var props = [];
    var ramps = [];
    var z;
    var i;
    var side;
    var cx;
    var hw;

    for (z = 110; z < FINISH_Z - 80; z += 128 + rng() * 28) {
      cx = centerAt(z);
      hw = halfWidthAt(z);
      side = gates.length % 2 === 0 ? -1 : 1;
      var early = gates.length < 3;
      var offset = early ? side * 1.1 : side * (1.8 + rng() * Math.min(3.6, hw * 0.22));
      var gap = onCliff(z) ? 5.2 : early ? 6.4 : 5.8;
      gates.push({
        z: z,
        x: cx + offset,
        gap: gap,
        cliff: onCliff(z),
        passed: false,
        missed: false,
        scored: false
      });
    }

    for (i = 0; i < 86; i++) {
      z = 40 + rng() * (COURSE_LEN - 80);
      cx = centerAt(z);
      hw = halfWidthAt(z);
      var edge = rng() > 0.42;
      var x = edge
        ? cx + (rng() > 0.5 ? 1 : -1) * (hw + 1.6 + rng() * 7)
        : cx + (rng() - 0.5) * (hw * 1.35);
        if (!edge && Math.abs(x - cx) < (onCliff(z) ? 5.6 : 4.4)) continue;
      if (nearGate(gates, z, 14)) continue;
      props.push({
        kind: rng() > 0.22 || onLake(z) ? "pine" : "rock",
        x: x,
        z: z,
        s: 0.85 + rng() * 0.55
      });
    }

    for (z = 160; z < FINISH_Z - 40; z += 18 + rng() * 16) {
      if (z > 1180 && z < 1720 && rng() > 0.55) continue;
      cx = centerAt(z);
      hw = halfWidthAt(z);
      props.push({
        kind: "pine",
        x: cx - hw - 2.2 - rng() * 5,
        z: z,
        s: 0.9 + rng() * 0.5
      });
      props.push({
        kind: "pine",
        x: cx + hw + 2.2 + rng() * 5,
        z: z + 6,
        s: 0.9 + rng() * 0.5
      });
    }

    var rampZs = [420, 980, 1320, 1560, 1980, 2280, 2740, 3120];
    for (i = 0; i < rampZs.length; i++) {
      z = rampZs[i];
      ramps.push({
        z: z,
        x: centerAt(z) + (i % 2 === 0 ? -1.6 : 1.8),
        w: onCliff(z) ? 4.2 : 5.4,
        used: false
      });
    }

    for (i = 0; i < 28; i++) {
      z = 200 + rng() * (FINISH_Z - 260);
      if (!onCliff(z) && rng() > 0.35) continue;
      cx = centerAt(z);
      hw = halfWidthAt(z);
      var rx = cx + (rng() - 0.5) * hw * 1.15;
      if (Math.abs(rx - cx) < (onCliff(z) ? 4.8 : 2.6)) rx += rx >= cx ? 3.6 : -3.6;
      if (nearGate(gates, z, 12)) continue;
      props.push({
        kind: "rock",
        x: rx,
        z: z,
        s: 0.7 + rng() * 0.5
      });
    }

    props.sort(function (a, b) { return a.z - b.z; });
    return { gates: gates, props: props, ramps: ramps };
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

  function pal() {
    return PAL[state.light];
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function project(x, y, z) {
    var camZ = player.z - CAM_BACK;
    var camX = player.x * 0.82 + centerAt(player.z) * 0.18;
    var camY = groundY(player.z) + CAM_HEIGHT + player.y * 0.25;
    var dz = z - camZ;
    if (dz < 0.7) return null;
    var scale = CAM_DEPTH / dz;
    var horizon = H * 0.32;
    return {
      x: W * 0.5 + (x - camX) * scale * W * PROJ_X,
      y: horizon + (camY - y) * scale * H * PROJ_Y,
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
    for (i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    windNode = audioCtx.createBufferSource();
    windNode.buffer = buffer;
    windNode.loop = true;
    var filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    windGain = audioCtx.createGain();
    windGain.gain.value = 0;
    windNode.connect(filter);
    filter.connect(windGain);
    windGain.connect(audioCtx.destination);
    windNode.start();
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

  function setWind(speed, playing) {
    if (!windGain || !audioCtx) return;
    var v = playing ? Math.min(0.07, 0.012 + speed * 0.0011) : 0;
    windGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.08);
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

  function setLight(mode) {
    state.light = mode;
    btnLight.textContent = LIGHT_LABEL[mode];
    var buttons = titleEl.querySelectorAll(".light-btn");
    var i;
    for (i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle("is-on", buttons[i].getAttribute("data-light") === mode);
    }
  }

  function cycleLight() {
    var i = LIGHTS.indexOf(state.light);
    setLight(LIGHTS[(i + 1) % LIGHTS.length]);
  }

  function resetRun() {
    player = resetPlayer();
    player.x = centerAt(8);
    course = buildCourse();
    state.time = 0;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.gatesPassed = 0;
    state.misses = 0;
    state.falls = 0;
    state.countdown = 3.2;
    state.shake = 0;
    particles = [];
    hideBanner();
    spawnFlakes();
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
    showBanner("3", 0.8);
  }

  function goTitle() {
    state.mode = "title";
    titleEl.classList.remove("is-hidden");
    pauseEl.classList.add("is-hidden");
    resultEl.classList.add("is-hidden");
    setHudVisible(false);
    hideBanner();
    setWind(0, false);
    updateBestLine();
  }

  function pauseGame() {
    if (state.mode !== "play") return;
    state.mode = "pause";
    pauseEl.classList.remove("is-hidden");
    setWind(0, false);
  }

  function resumeGame() {
    if (state.mode !== "pause") return;
    state.mode = "play";
    pauseEl.classList.add("is-hidden");
    canvas.focus();
  }

  function finishRun(ok, reason) {
    state.mode = "result";
    setHudVisible(false);
    resultEl.classList.remove("is-hidden");
    setWind(0, false);
    resultMedal.className = "medal";
    if (!ok) {
      resultEye.textContent = "未完赛 Did not finish";
      resultTitle.textContent = "滑降中止 Run ended";
      resultMedal.textContent = "失败 Fail";
      resultMedal.classList.add("fail");
      resultDetail.textContent = reason + "  得分 Score " + state.score;
      beep(140, 0.35, "sawtooth", 0.06);
      return;
    }
    var medal = "完赛 Finish";
    var cls = "finish";
    if (state.time <= 72) {
      medal = "金牌 Gold";
      cls = "";
    } else if (state.time <= 82) {
      medal = "银牌 Silver";
      cls = "silver";
    } else if (state.time <= 95) {
      medal = "铜牌 Bronze";
      cls = "bronze";
    }
    resultEye.textContent = "终点 Finish · 极光岭";
    resultTitle.textContent = "抵达灯塔 Beacon reached";
    resultMedal.textContent = medal;
    if (cls) resultMedal.classList.add(cls);
    var bestNote = "";
    if (!state.best || state.time < state.best) {
      state.best = state.time;
      writeBest(state.time);
      updateBestLine();
      bestNote = "  新纪录 New best!";
    }
    resultDetail.textContent =
      "时间 Time " + state.time.toFixed(2) + "s · 得分 Score " + state.score +
      " · 旗门 Gates " + state.gatesPassed + "/" + course.gates.length +
      " · 最高连击 Combo " + state.maxCombo + bestNote;
    beep(660, 0.18, "triangle", 0.06);
    beep(880, 0.28, "triangle", 0.05);
  }

  function spawnFlakes() {
    flakes = [];
    var i;
    for (i = 0; i < 90; i++) {
      flakes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        z: 0.3 + Math.random() * 1.4,
        r: 0.8 + Math.random() * 1.8
      });
    }
  }

  function burst(x, y, color, n) {
    var i;
    for (i = 0; i < n; i++) {
      particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 180,
        vy: -40 - Math.random() * 120,
        life: 0.35 + Math.random() * 0.35,
        color: color,
        r: 1.5 + Math.random() * 2.2
      });
    }
  }

  function steerInput() {
    var s = 0;
    if (keys.ArrowLeft || keys.a || keys.A || touch.left) s -= 1;
    if (keys.ArrowRight || keys.d || keys.D || touch.right) s += 1;
    return s;
  }

  function tuckInput() {
    return !!(keys.ArrowUp || keys.w || keys.W || touch.tuck);
  }

  function brakeInput() {
    return !!(keys.ArrowDown || keys.s || keys.S || touch.brake);
  }

  function crash(kind) {
    if (player.invuln > 0 || player.crashT > 0) return;
    player.crashT = 1.25;
    player.invuln = 1.8;
    player.vz *= 0.32;
    player.vx *= 0.2;
    player.vy = 0;
    player.y = 0;
    player.grounded = true;
    state.combo = 0;
    state.falls += 1;
    state.shake = 0.45;
    var p = project(player.x, groundY(player.z) + 1, player.z);
    if (p) burst(p.x, p.y, "#f4fbfd", 18);
    beep(90, 0.22, "sawtooth", 0.07);
    showBanner(kind === "edge" ? "出界 Off course" : "摔倒 Crash", 0.9);
    if (state.falls >= MAX_FALLS) {
      finishRun(false, "摔倒次数用尽 Too many crashes.");
    }
  }

  function updatePlay(dt) {
    if (state.countdown > 0) {
      var prev = Math.ceil(state.countdown);
      state.countdown -= dt;
      var now = Math.ceil(state.countdown);
      if (now !== prev && now > 0) showBanner(String(now), 0.7);
      if (state.countdown <= 0) showBanner("出发 GO", 0.7);
      player.vz = 18;
      return;
    }

    state.time += dt;
    var ice = onLake(player.z);
    var steer = steerInput();
    player.tuck = tuckInput() && player.grounded && player.crashT <= 0;
    player.brake = brakeInput() && player.crashT <= 0;

    if (player.crashT > 0) {
      player.crashT -= dt;
      player.vz += (16 - player.vz) * Math.min(1, dt * 2.2);
      player.z += player.vz * dt;
      player.x += player.vx * dt;
      player.lean *= 0.9;
      checkCourseEvents();
      return;
    }

    var maxSp = player.tuck ? 56 : 44;
    var minSp = player.brake ? 16 : 28;
    var accel = 24;
    if (player.tuck) accel += 14;
    if (player.brake) accel -= 36;
    if (ice) accel += 4;
    if (!player.grounded) accel -= 2;
    player.vz += accel * dt;
    var drag = player.tuck ? 0.42 : player.brake ? 1.45 : 0.58;
    if (ice) drag *= 0.55;
    player.vz -= player.vz * drag * dt;
    if (player.vz > maxSp) player.vz = maxSp;
    if (player.vz < minSp) player.vz += (minSp - player.vz) * Math.min(1, dt * 3);

    var turn = player.brake ? 28 : player.tuck ? 16 : 22;
    if (ice) turn *= 0.62;
    if (!player.grounded) turn *= 0.55;
    player.vx += steer * turn * dt;
    var grip = ice ? 1.6 : player.tuck ? 3.4 : 4.6;
    player.vx -= player.vx * grip * dt;
    player.x += player.vx * dt;
    player.lean += ((-steer) * 0.55 - player.lean) * Math.min(1, dt * 8);

    if ((keys[" "] || jumpQueued || touch.jump) && player.grounded) {
      player.vy = 8.6;
      player.grounded = false;
      player.y = 0.05;
      jumpQueued = false;
      beep(420, 0.08, "square", 0.03);
    }
    jumpQueued = false;
    touch.jump = false;

    if (!player.grounded) {
      player.vy -= 22 * dt;
      player.y += player.vy * dt;
      if (player.y <= 0) {
        player.y = 0;
        if (player.vy < -11.5) crash("land");
        player.vy = 0;
        player.grounded = true;
      }
    }

    var i;
    for (i = 0; i < course.ramps.length; i++) {
      var r = course.ramps[i];
      if (!r.used && player.grounded && player.z >= r.z - 1.2 && player.z <= r.z + 2.4 && Math.abs(player.x - r.x) < r.w * 0.5) {
        r.used = true;
        player.vy = 7.2 + player.vz * 0.08;
        player.grounded = false;
        player.y = 0.1;
        state.score += 40;
        showBanner("跳台 Ramp", 0.55);
      }
    }

    player.z += player.vz * dt;
    if (player.invuln > 0) player.invuln -= dt;

    var cx = centerAt(player.z);
    var hw = halfWidthAt(player.z);
    var edge = Math.abs(player.x - cx) - hw;
    if (edge > 0.4) {
      player.vz *= 1 - Math.min(0.45, edge * 0.08) * dt * 8;
      player.x += (cx - player.x) * Math.min(1, dt * 1.4);
      if (edge > 3.6 || (onCliff(player.z) && edge > 2.4)) crash("edge");
    }

    collideProps();
    checkCourseEvents();

    if (player.z >= FINISH_Z) {
      state.score += Math.max(0, Math.round((90 - state.time) * 18));
      finishRun(true);
    }
    if (state.time > 140) finishRun(false, "超时 Time expired.");
  }

  function collideProps() {
    if (player.crashT > 0 || player.invuln > 0) return;
    var i;
    for (i = 0; i < course.props.length; i++) {
      var o = course.props[i];
      if (o.z < player.z - 3 || o.z > player.z + 5.5) continue;
      var rad = o.kind === "pine" ? 1.15 * o.s : 0.95 * o.s;
      var dx = player.x - o.x;
      var dz = player.z - o.z;
      if (dx * dx + dz * dz < rad * rad) {
        if (o.kind === "rock" && player.y > 1.15) continue;
        if (o.kind === "pine" && player.y > 2.4) continue;
        crash("hit");
        return;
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
      if (Math.abs(player.x - g.x) <= half + 0.35) {
        g.passed = true;
        g.scored = true;
        state.gatesPassed += 1;
        var clean = Math.abs(player.x - g.x) < half * 0.55 && player.crashT <= 0;
        if (clean) {
          state.combo += 1;
          if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        } else {
          state.combo = 0;
        }
        var add = 120 + state.combo * 35;
        state.score += add;
        var p = project(g.x, groundY(g.z) + 2.2, g.z);
        if (p) burst(p.x, p.y, pal().gateL, 10);
        beep(520 + state.combo * 30, 0.1, "triangle", 0.045);
        if (state.combo >= 3) showBanner("连过 Combo x" + state.combo, 0.6);
      } else {
        g.missed = true;
        state.misses += 1;
        state.combo = 0;
        showBanner("漏门 Missed gate", 0.7);
        beep(180, 0.12, "square", 0.04);
        if (state.misses >= MAX_MISSES) {
          finishRun(false, "漏门过多 Too many missed gates.");
          return;
        }
      }
    }
  }

  function updateFx(dt) {
    var i;
    var spd = state.mode === "play" ? player.vz : 12;
    for (i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += (28 + spd * 2.4) * f.z * dt;
      f.x += Math.sin((f.y + i) * 0.02) * 12 * dt - player.vx * 8 * dt;
      if (f.y > H + 4) {
        f.y = -4;
        f.x = Math.random() * W;
      }
      if (f.x < -4) f.x = W + 4;
      if (f.x > W + 4) f.x = -4;
    }
    for (i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    if (state.bannerT > 0) {
      state.bannerT -= dt;
      if (state.bannerT <= 0) hideBanner();
    }
    if (state.shake > 0) state.shake -= dt;
  }

  function drawSky() {
    var p = pal();
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.5);
    g.addColorStop(0, p.skyTop);
    g.addColorStop(1, p.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (state.light === "aurora") drawAurora();

    var sunX = state.light === "dusk" ? W * 0.72 : W * 0.78;
    var sunY = state.light === "aurora" ? H * 0.16 : state.light === "dusk" ? H * 0.28 : H * 0.14;
    ctx.beginPath();
    ctx.fillStyle = p.sun;
    ctx.globalAlpha = state.light === "aurora" ? 0.85 : 0.95;
    ctx.arc(sunX, sunY, state.light === "aurora" ? 16 : 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    drawMountains(p);
  }

  function drawAurora() {
    var t = performance.now() * 0.00025;
    var i;
    var x;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.12);
      for (x = 0; x <= W; x += 12) {
        var y = H * (0.1 + i * 0.05) + Math.sin(x * 0.012 + t * (1.2 + i) + i) * 18 + Math.sin(x * 0.03 - t) * 8;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H * 0.34);
      ctx.lineTo(0, H * 0.34);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? "rgba(77,255,195,0.16)" : i === 1 ? "rgba(139,108,255,0.13)" : "rgba(255,107,181,0.1)";
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMountains(p) {
    var horizon = H * 0.32;
    ctx.fillStyle = p.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 18);
    ctx.lineTo(W * 0.12, horizon - 36);
    ctx.lineTo(W * 0.22, horizon - 8);
    ctx.lineTo(W * 0.38, horizon - 58);
    ctx.lineTo(W * 0.52, horizon - 12);
    ctx.lineTo(W * 0.7, horizon - 48);
    ctx.lineTo(W * 0.86, horizon - 10);
    ctx.lineTo(W, horizon - 30);
    ctx.lineTo(W, horizon + 40);
    ctx.lineTo(0, horizon + 40);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = p.mountain;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 28);
    ctx.lineTo(W * 0.18, horizon - 10);
    ctx.lineTo(W * 0.33, horizon + 8);
    ctx.lineTo(W * 0.48, horizon - 22);
    ctx.lineTo(W * 0.66, horizon + 10);
    ctx.lineTo(W * 0.84, horizon - 6);
    ctx.lineTo(W, horizon + 16);
    ctx.lineTo(W, horizon + 50);
    ctx.lineTo(0, horizon + 50);
    ctx.closePath();
    ctx.fill();
  }

  function drawSlope() {
    var p = pal();
    var zFar = player.z + 210;
    var zNear = player.z - 4;
    var step = 4.2;
    var z;
    ctx.save();
    for (z = zFar; z > zNear; z -= step) {
      var z2 = z - step;
      var y1 = groundY(z);
      var y2 = groundY(z2);
      var c1 = centerAt(z);
      var c2 = centerAt(z2);
      var w1 = halfWidthAt(z);
      var w2 = halfWidthAt(z2);
      var l1 = project(c1 - w1, y1, z);
      var r1 = project(c1 + w1, y1, z);
      var l2 = project(c2 - w2, y2, z2);
      var r2 = project(c2 + w2, y2, z2);
      if (!l1 || !r1 || !l2 || !r2) continue;

      var fog = Math.min(1, Math.max(0, (z - player.z - 70) / 150));
      ctx.globalAlpha = 1;
      ctx.fillStyle = onLake(z) ? p.lake : ((Math.floor(z / 8) % 2) ? p.snow : p.snowAlt);
      ctx.beginPath();
      ctx.moveTo(l1.x, l1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.lineTo(l2.x, l2.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = onLake(z) ? p.lakeDeep : p.snowShade;
      ctx.beginPath();
      ctx.moveTo(0, l1.y);
      ctx.lineTo(l1.x, l1.y);
      ctx.lineTo(l2.x, l2.y);
      ctx.lineTo(0, l2.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, r1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.lineTo(W, r2.y);
      ctx.closePath();
      ctx.fill();

      if (onCliff(z)) {
        ctx.fillStyle = p.cliff;
        ctx.fillRect(0, Math.min(l1.y, l2.y) - 18, Math.max(8, l1.x), 28);
        ctx.fillRect(Math.min(r1.x, r2.x), Math.min(r1.y, r2.y) - 18, W, 28);
      }

      ctx.strokeStyle = onLake(z) ? "rgba(255,255,255,0.28)" : "rgba(28,74,66,0.35)";
      ctx.lineWidth = Math.max(1.5, pix(0.55, l1));
      ctx.beginPath();
      ctx.moveTo(l1.x, l1.y);
      ctx.lineTo(l2.x, l2.y);
      ctx.moveTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.stroke();

      var mid1 = project(c1, y1 + 0.02, z);
      var mid2 = project(c2, y2 + 0.02, z2);
      if (mid1 && mid2 && Math.floor(z / 6) % 2 === 0) {
        ctx.strokeStyle = onLake(z) ? "rgba(255,255,255,0.22)" : "rgba(180,205,214,0.55)";
        ctx.lineWidth = Math.max(1, pix(0.18, mid1));
        ctx.beginPath();
        ctx.moveTo(mid1.x - pix(0.35, mid1), mid1.y);
        ctx.lineTo(mid2.x - pix(0.35, mid2), mid2.y);
        ctx.moveTo(mid1.x + pix(0.35, mid1), mid1.y);
        ctx.lineTo(mid2.x + pix(0.35, mid2), mid2.y);
        ctx.stroke();
      }

      if (fog > 0.08) {
        ctx.fillStyle = p.fog;
        ctx.globalAlpha = fog * 0.34;
        ctx.fillRect(0, Math.min(l1.y, r1.y) - 2, W, Math.abs(l2.y - l1.y) + 6);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  function drawPine(x, y, h, p) {
    var w = h * 0.38;
    ctx.fillStyle = p.pineDark;
    ctx.fillRect(x - h * 0.04, y - h * 0.16, h * 0.08, h * 0.18);
    ctx.fillStyle = p.pine;
    triangle(x, y - h, w, h * 0.42);
    triangle(x, y - h * 0.72, w * 1.15, h * 0.4);
    triangle(x, y - h * 0.46, w * 1.28, h * 0.38);
    ctx.fillStyle = p.snowCap;
    triangle(x, y - h, w * 0.55, h * 0.16);
  }

  function triangle(x, y, w, h) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x - w, y + h);
    ctx.closePath();
    ctx.fill();
  }

  function drawRock(x, y, h, p) {
    ctx.fillStyle = p.rockDark;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.7, y);
    ctx.lineTo(x - h * 0.45, y - h * 0.7);
    ctx.lineTo(x + h * 0.1, y - h);
    ctx.lineTo(x + h * 0.75, y - h * 0.42);
    ctx.lineTo(x + h * 0.58, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.rock;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.4, y - h * 0.12);
    ctx.lineTo(x - h * 0.18, y - h * 0.62);
    ctx.lineTo(x + h * 0.22, y - h * 0.78);
    ctx.lineTo(x + h * 0.42, y - h * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.snowCap;
    ctx.fillRect(x - h * 0.16, y - h * 0.86, h * 0.38, h * 0.12);
  }

  function drawGate(g) {
    var p = pal();
    var gy = groundY(g.z);
    var left = project(g.x - g.gap * 0.5, gy, g.z);
    var right = project(g.x + g.gap * 0.5, gy, g.z);
    if (!left || !right) return;
    var h = Math.max(16, pix(g.cliff ? 5.4 : 4.6, left));
    var padL = project(g.x - g.gap * 0.5, gy + 0.03, g.z);
    var padR = project(g.x + g.gap * 0.5, gy + 0.03, g.z);
    if (padL && padR) {
      ctx.fillStyle = g.passed ? "rgba(77,255,195,0.28)" : "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(padL.x, padL.y);
      ctx.lineTo(padR.x, padR.y);
      ctx.lineTo(padR.x, padR.y + Math.max(4, pix(0.35, padR)));
      ctx.lineTo(padL.x, padL.y + Math.max(4, pix(0.35, padL)));
      ctx.closePath();
      ctx.fill();
    }
    var poleW = Math.max(2.5, pix(0.22, left));
    var flagW = Math.max(8, pix(1.15, left));
    var flagH = Math.max(6, pix(0.7, left));
    ctx.fillStyle = g.cliff ? p.cliff : "#eef6f8";
    ctx.fillRect(left.x - poleW * 0.5, left.y - h, poleW, h);
    ctx.fillRect(right.x - poleW * 0.5, right.y - h, poleW, h);
    ctx.fillStyle = g.passed ? "rgba(77,255,195,0.9)" : g.missed ? "rgba(224,122,74,0.75)" : p.gateL;
    ctx.beginPath();
    ctx.moveTo(left.x, left.y - h);
    ctx.lineTo(left.x + flagW, left.y - h + flagH * 0.45);
    ctx.lineTo(left.x, left.y - h + flagH);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = g.passed ? "rgba(77,255,195,0.9)" : g.missed ? "rgba(224,122,74,0.75)" : p.gateR;
    ctx.beginPath();
    ctx.moveTo(right.x, right.y - h);
    ctx.lineTo(right.x - flagW, right.y - h + flagH * 0.45);
    ctx.lineTo(right.x, right.y - h + flagH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = Math.max(1.5, pix(0.08, left));
    ctx.beginPath();
    ctx.moveTo(left.x, left.y - h + 3);
    ctx.lineTo(right.x, right.y - h + 3);
    ctx.stroke();
  }

  function drawRamp(r) {
    var gy = groundY(r.z);
    var a = project(r.x - r.w * 0.5, gy, r.z);
    var b = project(r.x + r.w * 0.5, gy, r.z);
    var c = project(r.x + r.w * 0.5, gy + 0.9, r.z + 3.2);
    var d = project(r.x - r.w * 0.5, gy + 0.9, r.z + 3.2);
    if (!a || !b || !c || !d) return;
    ctx.fillStyle = pal().snowCap;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal().ember;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawFinish() {
    var z = FINISH_Z;
    var cx = centerAt(z);
    var hw = halfWidthAt(z);
    var gy = groundY(z);
    var l = project(cx - hw, gy, z);
    var r = project(cx + hw, gy, z);
    if (!l || !r) return;
    var h = Math.max(18, pix(5.2, l));
    ctx.fillStyle = "#d7eef4";
    ctx.fillRect(l.x - 3, l.y - h, 6, h);
    ctx.fillRect(r.x - 3, r.y - h, 6, h);
    ctx.fillStyle = pal().gateL;
    ctx.fillRect(l.x, l.y - h, r.x - l.x, Math.max(8, h * 0.22));
    ctx.fillStyle = "#071018";
    ctx.font = "bold " + Math.max(11, Math.min(26, Math.floor((r.x - l.x) * 0.08))) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("终点 FINISH", (l.x + r.x) * 0.5, l.y - h + Math.max(12, h * 0.16));
  }

  function drawSkier() {
    var gy = groundY(player.z);
    var p = project(player.x, gy + player.y, player.z);
    if (!p) return;
    var s = Math.max(18, pix(1.85, p)) / 22;
    var x = p.x;
    var y = p.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(player.lean * 0.35);
    if (player.crashT > 0) ctx.rotate(Math.sin(player.crashT * 18) * 0.8);

    ctx.fillStyle = "rgba(7,16,24,0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 16 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#d7eef4";
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(-14 * s, 2 * s);
    ctx.lineTo(12 * s, 5 * s);
    ctx.moveTo(-12 * s, 6 * s);
    ctx.lineTo(14 * s, 8 * s);
    ctx.stroke();

    var tuck = player.tuck ? 0.72 : 1;
    ctx.fillStyle = "#1c4a42";
    ctx.fillRect(-6 * s, -18 * s * tuck, 12 * s, 14 * s * tuck);
    ctx.fillStyle = "#4dffc3";
    ctx.fillRect(-6 * s, -12 * s * tuck, 12 * s, 3 * s);
    ctx.fillStyle = "#f0c14a";
    ctx.beginPath();
    ctx.arc(0, -22 * s * tuck, 5.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#071018";
    ctx.fillRect(-4.4 * s, -23.4 * s * tuck, 8.8 * s, 2.4 * s);

    ctx.strokeStyle = "#d7eef4";
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-7 * s, -10 * s * tuck);
    ctx.lineTo(-16 * s, -2 * s);
    ctx.moveTo(7 * s, -10 * s * tuck);
    ctx.lineTo(16 * s, -2 * s);
    ctx.stroke();
    ctx.restore();
  }

  function drawWorld() {
    var list = [];
    var i;
    for (i = 0; i < course.props.length; i++) {
      var o = course.props[i];
      if (o.z > player.z - 3 && o.z < player.z + 210) list.push({ z: o.z, type: "prop", ref: o });
    }
    for (i = 0; i < course.gates.length; i++) {
      var g = course.gates[i];
      if (g.z > player.z - 3 && g.z < player.z + 210) list.push({ z: g.z, type: "gate", ref: g });
    }
    for (i = 0; i < course.ramps.length; i++) {
      var r = course.ramps[i];
      if (r.z > player.z - 3 && r.z < player.z + 210) list.push({ z: r.z, type: "ramp", ref: r });
    }
    if (FINISH_Z > player.z - 3 && FINISH_Z < player.z + 220) list.push({ z: FINISH_Z, type: "finish" });
    list.push({ z: player.z, type: "skier" });
    list.sort(function (a, b) { return b.z - a.z; });

    for (i = 0; i < list.length; i++) {
      var it = list[i];
      if (it.type === "prop") {
        var pr = project(it.ref.x, groundY(it.ref.z), it.ref.z);
        if (!pr) continue;
        var ht = pix((it.ref.kind === "pine" ? 7.4 : 1.7) * it.ref.s, pr);
        if (ht < 3) continue;
        if (it.ref.kind === "pine") drawPine(pr.x, pr.y, ht, pal());
        else drawRock(pr.x, pr.y, ht, pal());
      } else if (it.type === "ramp") {
        drawRamp(it.ref);
      } else if (it.type === "finish") {
        drawFinish();
      } else if (it.type === "skier") {
        drawSkier();
      }
    }

    for (i = 0; i < course.gates.length; i++) {
      var g = course.gates[i];
      if (g.z > player.z - 3 && g.z < player.z + 210) drawGate(g);
    }
    drawNextGateHint();
  }

  function drawNextGateHint() {
    if (state.mode !== "play" && state.mode !== "pause") return;
    var i;
    var next = null;
    for (i = 0; i < course.gates.length; i++) {
      if (!course.gates[i].passed && !course.gates[i].missed) {
        next = course.gates[i];
        break;
      }
    }
    if (!next) return;
    var p = project(next.x, groundY(next.z) + 5.2, next.z);
    if (!p) return;
    ctx.fillStyle = pal().gateL;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 10);
    ctx.lineTo(p.x - 9, p.y - 6);
    ctx.lineTo(p.x + 9, p.y - 6);
    ctx.closePath();
    ctx.fill();
  }

  function drawFx() {
    var i;
    ctx.fillStyle = state.light === "aurora" ? "rgba(215,238,244,0.8)" : "rgba(255,255,255,0.85)";
    for (i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.globalAlpha = 0.35 + f.z * 0.3;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (state.mode === "play" && player.vz > 40) {
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      for (i = 0; i < 10; i++) {
        var y = (H * 0.45 + i * 28 + (performance.now() * 0.2) % 28);
        ctx.beginPath();
        ctx.moveTo(W * 0.08, y);
        ctx.lineTo(W * 0.18, y + 10);
        ctx.moveTo(W * 0.92, y);
        ctx.lineTo(W * 0.82, y + 10);
        ctx.stroke();
      }
    }
  }

  function drawTitleBackdrop() {
    player.z = 40 + (performance.now() * 0.012) % 400;
    player.x = centerAt(player.z);
    player.y = 0;
    drawSky();
    drawSlope();
    drawWorld();
    drawFx();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * state.shake, (Math.random() - 0.5) * 8 * state.shake);
    }
    if (state.mode === "title") {
      drawTitleBackdrop();
    } else {
      drawSky();
      drawSlope();
      drawWorld();
      drawFx();
    }
    ctx.restore();
  }

  function syncHud() {
    hudSpeed.textContent = String(Math.round(player.vz * 3.15));
    hudTime.textContent = state.time.toFixed(2);
    hudScore.textContent = String(state.score);
    hudCombo.textContent = String(state.combo);
    hudGates.textContent = state.gatesPassed + " / " + course.gates.length;
    hudFalls.textContent = state.falls + " / " + MAX_FALLS;
    var pct = Math.max(0, Math.min(100, (player.z / FINISH_Z) * 100));
    progressFill.style.width = pct.toFixed(2) + "%";
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (state.mode === "play") updatePlay(dt);
    if (state.mode === "title") {
      player.vz = 16;
    }
    updateFx(dt);
    render();
    if (state.mode === "play" || state.mode === "pause") syncHud();
    setWind(player.vz, state.mode === "play");
    requestAnimationFrame(frame);
  }

  function bindHold(el, key) {
    function down(ev) {
      ev.preventDefault();
      touch[key] = true;
      el.classList.add("is-held");
      if (key === "jump") jumpQueued = true;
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
    keys[ev.key] = down;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Spacebar"].indexOf(ev.key) >= 0) {
      ev.preventDefault();
    }
    if (!down) return;
    if (ev.key === "p" || ev.key === "P" || ev.key === "Escape") {
      if (state.mode === "play") pauseGame();
      else if (state.mode === "pause") resumeGame();
    }
    if (ev.key === "r" || ev.key === "R") {
      if (state.mode === "play" || state.mode === "pause" || state.mode === "result") startRun();
    }
    if (ev.key === "l" || ev.key === "L") cycleLight();
    if ((ev.key === "Enter" || ev.key === " ") && state.mode === "title") startRun();
    if (ev.key === " " && state.mode === "play") jumpQueued = true;
  }

  function boot() {
    resize();
    spawnFlakes();
    updateBestLine();
    setLight("day");
    player.x = centerAt(player.z);

    window.addEventListener("resize", resize);
    window.addEventListener("keydown", function (ev) { onKey(ev, true); });
    window.addEventListener("keyup", function (ev) { onKey(ev, false); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state.mode === "play") pauseGame();
    });

    document.getElementById("btnStart").addEventListener("click", startRun);
    document.getElementById("btnPause").addEventListener("click", pauseGame);
    document.getElementById("btnResume").addEventListener("click", resumeGame);
    document.getElementById("btnRestartPause").addEventListener("click", startRun);
    document.getElementById("btnAgain").addEventListener("click", startRun);
    document.getElementById("btnTitle").addEventListener("click", goTitle);
    btnLight.addEventListener("click", cycleLight);

    var lights = titleEl.querySelectorAll(".light-btn");
    var i;
    for (i = 0; i < lights.length; i++) {
      lights[i].addEventListener("click", function (ev) {
        setLight(ev.currentTarget.getAttribute("data-light"));
      });
    }

    bindHold(document.getElementById("btnLeft"), "left");
    bindHold(document.getElementById("btnRight"), "right");
    bindHold(document.getElementById("btnTuck"), "tuck");
    bindHold(document.getElementById("btnBrake"), "brake");
    bindHold(document.getElementById("btnJump"), "jump");

    canvas.addEventListener("pointerdown", function () { canvas.focus(); });
    requestAnimationFrame(frame);
  }

  boot();
})();
