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
  var hudSpeed = document.getElementById("hudSpeed");
  var hudNext = document.getElementById("hudNext");
  var hudDist = document.getElementById("hudDist");
  var hudDelta = document.getElementById("hudDelta");
  var hudScore = document.getElementById("hudScore");
  var hudDoors = document.getElementById("hudDoors");
  var hudFaults = document.getElementById("hudFaults");
  var hudStops = document.getElementById("hudStops");
  var hudTime = document.getElementById("hudTime");
  var progressFill = document.getElementById("progressFill");
  var bestLine = document.getElementById("bestLine");
  var resultEye = document.getElementById("resultEye");
  var resultTitle = document.getElementById("resultTitle");
  var resultMedal = document.getElementById("resultMedal");
  var resultDetail = document.getElementById("resultDetail");

  var BEST_KEY = "fog-line-best";
  var MAX_FAULTS = 3;
  var MAX_SPD = 20.4;
  var ACCEL = 3.15;
  var COAST = 0.42;
  var BRAKE = 3.55;
  var EBRAKE = 7.4;
  var STOP_SPD = 1.15;
  var DOOR_SPD = 1.35;
  var PLATFORM_LEN = 58;
  var STOP_WINDOW = 16;
  var HARD_DECEL = 5.35;
  var HARD_MIN_SPD = 11.5;
  var LINE_END = 1960;
  var CAM_BACK = 3.4;
  var CAM_HEIGHT = 3.05;
  var CAM_DEPTH = 1.22;

  var STATIONS = [
    { zh: "茶桥", en: "Tea Bridge", z: 360, sched: 28, wait: 16, side: 1 },
    { zh: "灯埠", en: "Lantern Quay", z: 730, sched: 60, wait: 20, side: -1 },
    { zh: "雾塔", en: "Mist Tower", z: 1100, sched: 92, wait: 18, side: 1 },
    { zh: "盐仓", en: "Salt House", z: 1460, sched: 124, wait: 17, side: -1 },
    { zh: "终港", en: "Last Harbor", z: 1840, sched: 156, wait: 22, side: 1 }
  ];

  var keys = Object.create(null);
  var touch = { throttle: false, brake: false, ebrake: false };
  var doorsQueued = false;
  var W = 800;
  var H = 600;
  var dpr = 1;
  var lastTs = 0;
  var gulls = [];
  var motes = [];
  var rain = [];
  var posts = [];
  var lamps = [];
  var houses = [];

  var state = {
    mode: "title",
    time: 0,
    score: 0,
    pax: 0,
    faults: 0,
    stops: 0,
    next: 0,
    bannerT: 0,
    shake: 0,
    delay: 0,
    served: false,
    inZone: false,
    hardArmed: true,
    hardHold: 0,
    overshootWarned: false,
    shortWarned: false,
    brakeCued: false,
    doors: 0,
    boardT: 0,
    boardNeed: 2.6,
    phase: "run",
    win: false,
    best: readBest()
  };

  var train = resetTrain();

  function resetTrain() {
    return {
      z: 18,
      v: 0,
      lastV: 0
    };
  }

  function readBest() {
    try {
      var v = localStorage.getItem(BEST_KEY);
      return v ? parseInt(v, 10) || 0 : 0;
    } catch (e) {
      return 0;
    }
  }

  function writeBest(n) {
    try {
      localStorage.setItem(BEST_KEY, String(n));
    } catch (e) {}
  }

  function rngFactory(seed) {
    var s = seed | 0;
    return function () {
      s = (s * 1664525 + 1013904223) | 0;
      return ((s >>> 0) / 4294967296);
    };
  }

  function buildScenery() {
    var rng = rngFactory(90421);
    var z;
    var i;
    posts = [];
    lamps = [];
    houses = [];
    for (z = 8; z < LINE_END + 80; z += 16) {
      posts.push({ z: z, x: -2.35 });
      posts.push({ z: z + 8, x: 2.35 });
    }
    for (z = 20; z < LINE_END; z += 28 + rng() * 10) {
      lamps.push({
        z: z,
        x: rng() > 0.5 ? -4.6 : 4.6,
        h: 4.2 + rng() * 0.8,
        sway: rng() * 6.28
      });
    }
    for (i = 0; i < 70; i++) {
      z = 30 + rng() * (LINE_END - 40);
      houses.push({
        z: z,
        x: (rng() > 0.5 ? 1 : -1) * (9 + rng() * 16),
        w: 3.2 + rng() * 4.4,
        h: 4 + rng() * 9,
        d: 3 + rng() * 3,
        lit: rng() > 0.28,
        tower: rng() > 0.86
      });
    }
    houses.sort(function (a, b) { return a.z - b.z; });
  }

  function spawnFx() {
    var i;
    gulls = [];
    motes = [];
    rain = [];
    for (i = 0; i < 9; i++) {
      gulls.push({
        x: Math.random(),
        y: 0.12 + Math.random() * 0.22,
        s: 0.6 + Math.random() * 0.8,
        p: Math.random() * 6.28,
        v: 0.04 + Math.random() * 0.05
      });
    }
    for (i = 0; i < 48; i++) {
      motes.push({
        x: Math.random(),
        y: 0.2 + Math.random() * 0.55,
        r: 8 + Math.random() * 22,
        a: 0.04 + Math.random() * 0.08,
        v: 0.01 + Math.random() * 0.02
      });
    }
    for (i = 0; i < 70; i++) {
      rain.push({
        x: Math.random(),
        y: Math.random(),
        l: 8 + Math.random() * 10,
        v: 0.55 + Math.random() * 0.4
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function camZ() {
    return train.z - CAM_BACK;
  }

  function nearZ() {
    return camZ() + 0.7;
  }

  function project(x, y, z) {
    var camX = 0;
    var camY = CAM_HEIGHT;
    var dz = z - camZ();
    if (dz < 0.55) return null;
    var scale = CAM_DEPTH / dz;
    var horizon = H * (W < 720 ? 0.3 : 0.34);
    var projX = W < 720 ? 0.48 : 0.3;
    return {
      x: W * 0.5 + (x - camX) * scale * W * projX,
      y: horizon + (camY - y) * scale * H * 0.92,
      s: scale,
      dz: dz
    };
  }

  function pix(world, proj) {
    return world * proj.s * H * 0.92;
  }

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function fmtTime(t) {
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function currentStation() {
    if (state.next >= STATIONS.length) return STATIONS[STATIONS.length - 1];
    return STATIONS[state.next];
  }

  function stopMark(st) {
    return st.z + PLATFORM_LEN * 0.48;
  }

  function zoneStart(st) {
    return st.z - 4;
  }

  function zoneEnd(st) {
    return st.z + PLATFORM_LEN;
  }

  function kmh() {
    return train.v * 3.6;
  }

  function throttleOn() {
    return keys.w || keys.W || keys.ArrowUp || touch.throttle;
  }

  function brakeOn() {
    return keys.s || keys.S || keys.ArrowDown || touch.brake;
  }

  function ebrakeOn() {
    return keys.Shift || keys.x || keys.X || touch.ebrake;
  }

  function showBanner(text, dur) {
    bannerEl.textContent = text;
    bannerEl.classList.remove("is-hidden");
    state.bannerT = dur || 1.6;
  }

  function hideBanner() {
    bannerEl.classList.add("is-hidden");
    state.bannerT = 0;
  }

  function addFault(reasonZh, reasonEn, penalty) {
    state.faults += 1;
    state.score = Math.max(0, state.score - (penalty || 80));
    state.shake = 0.55;
    showBanner(reasonZh + " · " + reasonEn + "  " + state.faults + " / " + MAX_FAULTS, 2.1);
    if (state.faults >= MAX_FAULTS) endRun(false);
  }

  function updateBestLine() {
    if (state.best > 0) {
      bestLine.textContent = "最佳 Best " + state.best;
    } else {
      bestLine.textContent = "最佳 Best —";
    }
  }

  function setHidden(el, hidden) {
    if (hidden) el.classList.add("is-hidden");
    else el.classList.remove("is-hidden");
  }

  function syncHud() {
    var st = currentStation();
    var raw = stopMark(st) - train.z;
    var dist = Math.max(0, raw);
    var delta = state.time - (st.sched + state.delay);
    var deltaLabel;
    hudSpeed.textContent = String(Math.round(kmh()));
    hudNext.textContent = state.next >= STATIONS.length ? "终港 Last Harbor" : st.zh + " " + st.en;
    if (state.next >= STATIONS.length) hudDist.textContent = "到站 Arrived";
    else if (raw >= 0) hudDist.textContent = Math.round(raw) + " m";
    else hudDist.textContent = "过站 +" + Math.round(-raw) + " m";
    if (state.next >= STATIONS.length) {
      deltaLabel = "到达 Arrived";
    } else if (Math.abs(delta) < 2.2) {
      deltaLabel = "准点 On time";
    } else if (delta < 0) {
      deltaLabel = Math.round(-delta) + "s 早点 Early";
    } else {
      deltaLabel = Math.round(delta) + "s 晚点 Late";
    }
    hudDelta.textContent = deltaLabel;
    hudScore.textContent = String(state.score);
    if (state.doors > 0.15) hudDoors.textContent = "开门 Open";
    else if (canOpenDoors()) hudDoors.textContent = "可开 Ready";
    else hudDoors.textContent = "关闭 Closed";
    hudFaults.textContent = state.faults + " / " + MAX_FAULTS;
    hudStops.textContent = state.stops + " / 5";
    hudTime.textContent = fmtTime(state.time);
    var pct = clamp((train.z / STATIONS[STATIONS.length - 1].z) * 100, 0, 100);
    progressFill.style.width = pct.toFixed(2) + "%";
    if (state.mode === "play") {
      if (state.doors > 0.1) {
        goalText.textContent = state.phase === "close"
          ? "请关门后发车。Close the doors, then depart."
          : "乘客上下车，按空格或车门键关门后发车。Board, then close doors and depart.";
      } else if (canOpenDoors()) {
        goalText.textContent = "停稳了。开门载客。Stopped in the window. Open the doors.";
      } else if (raw < 0 && inPlatform(st) && !state.served) {
        goalText.textContent = "已过停车标，仍可在站台内停稳开门。Past the mark; stop inside the platform to open doors.";
      } else if (dist < 90) {
        goalText.textContent = "减速进站：在站台窗口停稳再开门。Brake into the platform window, then open doors.";
      } else {
        goalText.textContent = "驶向 " + st.zh + " " + st.en + "。对准时刻，平滑制动。Run to the next stop and keep the timetable.";
      }
    }
  }

  function canOpenDoors() {
    var st;
    if (state.next >= STATIONS.length) return false;
    if (state.served) return false;
    if (state.doors > 0.05) return false;
    if (train.v > DOOR_SPD) return false;
    st = currentStation();
    return train.z >= zoneStart(st) && train.z <= zoneEnd(st) && Math.abs(train.z - stopMark(st)) <= STOP_WINDOW + 6;
  }

  function inPlatform(st) {
    return train.z >= zoneStart(st) && train.z <= zoneEnd(st);
  }

  function tryDoors() {
    if (state.mode !== "play") return;
    if (state.doors > 0.2) {
      if (state.boardT < state.boardNeed) {
        showBanner("上下客未完 · Boarding still underway", 1.2);
        return;
      }
      state.doors = 0;
      state.phase = "run";
      state.served = true;
      state.stops += 1;
      showBanner("车门关闭 · Doors closed", 1.1);
      if (state.next >= STATIONS.length - 1) {
        endRun(true);
        return;
      }
      state.next += 1;
      state.served = false;
      state.inZone = false;
      state.overshootWarned = false;
      state.shortWarned = false;
      state.brakeCued = false;
      state.hardArmed = true;
      return;
    }
    if (train.v > DOOR_SPD) {
      addFault("行车开门", "Doors while moving", 90);
      return;
    }
    if (!canOpenDoors()) {
      if (inPlatform(currentStation())) {
        showBanner("未停稳或偏离停车窗 · Not stopped in the window", 1.4);
      } else {
        showBanner("不在站台 · Outside the platform", 1.3);
      }
      return;
    }
    state.doors = 1;
    state.phase = "dwell";
    state.boardT = 0;
    state.boardNeed = 2.3 + currentStation().wait * 0.018;
    train.v = 0;
    showBanner("车门打开 · Doors open", 1.1);
  }

  function scoreStop() {
    var st = currentStation();
    var err = Math.abs(train.z - stopMark(st));
    var delta = state.time - st.sched - state.delay;
    var gain = 90 + st.wait * 4;
    if (err < 4) gain += 50;
    else if (err < 9) gain += 28;
    else if (err < 14) gain += 10;
    if (Math.abs(delta) < 3) gain += 40;
    else if (Math.abs(delta) < 7) gain += 18;
    else if (delta > 12) gain -= 20;
    state.pax += st.wait;
    state.score += Math.max(20, Math.round(gain));
    state.delay += clamp(delta, -6, 10) * 0.35;
  }

  function startRun() {
    state.mode = "play";
    state.time = 0;
    state.score = 0;
    state.pax = 0;
    state.faults = 0;
    state.stops = 0;
    state.next = 0;
    state.bannerT = 0;
    state.shake = 0;
    state.delay = 0;
    state.served = false;
    state.inZone = false;
    state.hardArmed = true;
    state.hardHold = 0;
    state.overshootWarned = false;
    state.shortWarned = false;
    state.brakeCued = false;
    state.doors = 0;
    state.boardT = 0;
    state.phase = "run";
    state.win = false;
    train = resetTrain();
    doorsQueued = false;
    hideBanner();
    setHidden(titleEl, true);
    setHidden(pauseEl, true);
    setHidden(resultEl, true);
    setHidden(hud, false);
    setHidden(touchEl, false);
    canvas.focus();
    showBanner("雾闸发车 · Depart Fog Gate", 1.4);
    syncHud();
  }

  function pauseGame() {
    if (state.mode !== "play") return;
    state.mode = "pause";
    setHidden(pauseEl, false);
    setHidden(touchEl, true);
  }

  function resumeGame() {
    if (state.mode !== "pause") return;
    state.mode = "play";
    setHidden(pauseEl, true);
    setHidden(touchEl, false);
    canvas.focus();
  }

  function goTitle() {
    state.mode = "title";
    train = resetTrain();
    hideBanner();
    setHidden(titleEl, false);
    setHidden(pauseEl, true);
    setHidden(resultEl, true);
    setHidden(hud, true);
    setHidden(touchEl, true);
    updateBestLine();
  }

  function endRun(win) {
    var medal = "finish";
    var title;
    var eye;
    var detail;
    if (state.mode === "result") return;
    state.mode = "result";
    state.win = win;
    setHidden(hud, false);
    setHidden(touchEl, true);
    setHidden(pauseEl, true);
    setHidden(resultEl, false);
    if (win) {
      state.score += Math.max(0, 180 - Math.round(state.time));
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      if (state.score >= 920) medal = "";
      else if (state.score >= 760) medal = "silver";
      else medal = "bronze";
      eye = "终港 Last Harbor";
      title = "五站跑完 · Run complete";
      detail = "乘客 " + state.pax + " · 用时 " + fmtTime(state.time) + " · 得分 " + state.score +
        "。Passengers boarded, timetable kept, Last Harbor reached.";
    } else {
      medal = "fail";
      eye = "收车 Out of service";
      title = "过失满三次 · Three faults";
      detail = "本趟结束。得分 " + state.score + " · 已停 " + state.stops + " / 5。The cab is relieved after three serious faults.";
    }
    resultEye.textContent = eye;
    resultTitle.textContent = title;
    resultMedal.textContent = win
      ? (medal === "" ? "金牌 Gold · " : medal === "silver" ? "银牌 Silver · " : "铜牌 Bronze · ") + state.score
      : "未完成 Incomplete";
    resultMedal.className = "medal" + (medal ? " " + medal : "");
    resultDetail.textContent = detail;
    updateBestLine();
    syncHud();
  }

  function updatePlay(dt) {
    var accel = 0;
    var st;
    var decel;
    var dist;
    if (state.doors > 0.1) {
      train.v = 0;
      state.boardT += dt;
      if (state.boardT >= state.boardNeed && state.phase === "dwell") {
        if (!state.served) scoreStop();
        state.served = true;
        showBanner("请关门 · Close doors to depart", 1.3);
        state.phase = "close";
      }
    } else {
      if (throttleOn() && !brakeOn() && !ebrakeOn()) accel += ACCEL;
      if (brakeOn()) accel -= BRAKE;
      if (ebrakeOn()) accel -= EBRAKE;
      if (!throttleOn() && !brakeOn() && !ebrakeOn()) {
        if (train.v > 0) accel -= COAST;
      }
      train.lastV = train.v;
      train.v = clamp(train.v + accel * dt, 0, MAX_SPD);
      train.z += train.v * dt;
    }

    state.time += dt;
    decel = (train.lastV - train.v) / Math.max(dt, 0.0001);
    if ((ebrakeOn() || decel > HARD_DECEL) && train.lastV > HARD_MIN_SPD && state.doors < 0.1) {
      state.hardHold += dt;
      if (state.hardArmed && (ebrakeOn() || state.hardHold > 0.18)) {
        state.hardArmed = false;
        addFault("紧急急刹", "Hard brake", 70);
        if (state.mode !== "play") return;
      }
    } else {
      state.hardHold = 0;
      if (train.v > 6) state.hardArmed = true;
    }

    if (state.next < STATIONS.length && state.mode === "play") {
      st = currentStation();
      dist = stopMark(st) - train.z;
      if (inPlatform(st)) state.inZone = true;
      if (train.z > stopMark(st) + STOP_WINDOW && train.z < zoneEnd(st) + 2 && train.v > STOP_SPD && !state.overshootWarned) {
        state.overshootWarned = true;
        showBanner("越过停车标 · Approaching overshoot", 1.2);
      }
      if (train.z > zoneEnd(st) + 3 && !state.served) {
        addFault("冲站漏停", "Missed / overshot stop", 100);
        if (state.mode !== "play") return;
        state.served = false;
        state.next += 1;
        state.inZone = false;
        state.overshootWarned = false;
        state.shortWarned = false;
        state.brakeCued = false;
        state.hardArmed = true;
        if (state.next >= STATIONS.length) {
          endRun(false);
          return;
        }
      } else if (state.inZone && train.v <= STOP_SPD && !canOpenDoors() && train.z < stopMark(st) - STOP_WINDOW - 4 && !state.served && !state.shortWarned) {
        state.shortWarned = true;
        showBanner("停得太早 · Stopped short of the window", 1.1);
      }
      if (dist < 42 && dist > 0 && train.v > 12 && !state.brakeCued) {
        state.brakeCued = true;
        showBanner("准备制动 · Prepare to brake", 0.9);
      }
    }

    if (train.z > LINE_END && state.mode === "play") {
      endRun(false);
    }
  }

  function updateFx(dt) {
    var i;
    for (i = 0; i < gulls.length; i++) {
      gulls[i].x += gulls[i].v * dt * (state.mode === "play" ? 0.35 : 0.2);
      gulls[i].p += dt * 4;
      if (gulls[i].x > 1.15) gulls[i].x = -0.1;
    }
    for (i = 0; i < motes.length; i++) {
      motes[i].x += motes[i].v * dt;
      if (motes[i].x > 1.1) motes[i].x = -0.08;
    }
    for (i = 0; i < rain.length; i++) {
      rain[i].y += rain[i].v * dt;
      rain[i].x -= dt * 0.04;
      if (rain[i].y > 1.05) {
        rain[i].y = -0.05;
        rain[i].x = Math.random();
      }
    }
    if (state.bannerT > 0) {
      state.bannerT -= dt;
      if (state.bannerT <= 0) hideBanner();
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#3a2a4c");
    g.addColorStop(0.38, "#c46a4a");
    g.addColorStop(0.62, "#d4926a");
    g.addColorStop(1, "#2a3c48");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255, 196, 120, 0.55)";
    ctx.beginPath();
    ctx.arc(W * 0.78, H * 0.2, Math.min(W, H) * 0.07, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(42, 28, 40, 0.55)";
    ctx.beginPath();
    ctx.moveTo(0, H * 0.4);
    ctx.lineTo(W * 0.18, H * 0.3);
    ctx.lineTo(W * 0.34, H * 0.38);
    ctx.lineTo(W * 0.52, H * 0.27);
    ctx.lineTo(W * 0.7, H * 0.36);
    ctx.lineTo(W, H * 0.29);
    ctx.lineTo(W, H * 0.48);
    ctx.lineTo(0, H * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  function drawWater() {
    var y0 = H * 0.62;
    var g = ctx.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, "#2a5560");
    g.addColorStop(1, "#16343e");
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, H - y0);
    ctx.strokeStyle = "rgba(255, 196, 130, 0.16)";
    ctx.lineWidth = 1;
    var i;
    var t = performance.now() * 0.001;
    for (i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + 12 + i * 14);
      ctx.quadraticCurveTo(W * 0.5, y0 + 8 + i * 14 + Math.sin(t + i) * 3, W, y0 + 12 + i * 14);
      ctx.stroke();
    }
  }

  function drawQuad(a, b, c, d, color) {
    if (!a || !b || !c || !d) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  }

  function drawTrack() {
    var z;
    var z0;
    var z1;
    var near;
    var far;
    var leftA;
    var leftB;
    var rightA;
    var rightB;
    var deckL0;
    var deckL1;
    var deckR0;
    var deckR1;
    var i;
    near = train.z - 2;
    far = train.z + 220;
    for (z = Math.floor(far / 4) * 4; z > near; z -= 4) {
      z0 = z;
      z1 = z + 4;
      deckL0 = project(-4.6, -0.35, z0);
      deckL1 = project(-4.6, -0.35, z1);
      deckR0 = project(4.6, -0.35, z0);
      deckR1 = project(4.6, -0.35, z1);
      drawQuad(deckL1, deckR1, deckR0, deckL0, z % 8 === 0 ? "#4a3c44" : "#3e333c");
      leftA = project(-1.15, 0, z0);
      leftB = project(-1.15, 0, z1);
      rightA = project(1.15, 0, z0);
      rightB = project(1.15, 0, z1);
      if (leftA && leftB) {
        ctx.strokeStyle = "#c9b8a0";
        ctx.lineWidth = Math.min(6, Math.max(1.2, pix(0.12, leftA)));
        ctx.beginPath();
        ctx.moveTo(leftA.x, leftA.y);
        ctx.lineTo(leftB.x, leftB.y);
        ctx.moveTo(rightA.x, rightA.y);
        ctx.lineTo(rightB.x, rightB.y);
        ctx.stroke();
      }
      if (z % 8 === 0) {
        var sA = project(-1.35, -0.02, z);
        var sB = project(1.35, -0.02, z);
        if (sA && sB) {
          ctx.strokeStyle = "#6a5344";
          ctx.lineWidth = Math.min(5, Math.max(1, pix(0.16, sA)));
          ctx.beginPath();
          ctx.moveTo(sA.x, sA.y);
          ctx.lineTo(sB.x, sB.y);
          ctx.stroke();
        }
      }
    }

    for (i = 0; i < posts.length; i++) {
      drawPost(posts[i]);
    }
  }

  function drawPost(p) {
    var a = project(p.x, -5.6, p.z);
    var b = project(p.x, 0.1, p.z);
    if (!a || !b) return;
    ctx.strokeStyle = "rgba(58, 44, 48, 0.9)";
    ctx.lineWidth = Math.min(7, Math.max(1.4, pix(0.22, b)));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawHouses() {
    var i;
    var h;
    var p;
    var w;
    var ht;
    for (i = houses.length - 1; i >= 0; i--) {
      h = houses[i];
      if (h.z < train.z - 4 || h.z > train.z + 240) continue;
      p = project(h.x, -5.4, h.z);
      if (!p) continue;
      w = pix(h.w, p);
      ht = pix(h.h, p);
      ctx.fillStyle = h.tower ? "#3a2c38" : "#322830";
      ctx.fillRect(p.x - w * 0.5, p.y - ht, w, ht);
      if (h.lit) {
        ctx.fillStyle = "rgba(255, 186, 96, 0.55)";
        ctx.fillRect(p.x - w * 0.22, p.y - ht * 0.7, w * 0.18, ht * 0.16);
        ctx.fillRect(p.x + w * 0.05, p.y - ht * 0.46, w * 0.16, ht * 0.14);
      }
      if (h.tower) {
        ctx.fillStyle = "#2a222c";
        ctx.fillRect(p.x - w * 0.16, p.y - ht - pix(1.6, p), w * 0.32, pix(1.6, p));
      }
    }
  }

  function drawLanterns() {
    var i;
    var L;
    var base;
    var top;
    var glow;
    var t = performance.now() * 0.001;
    for (i = 0; i < lamps.length; i++) {
      L = lamps[i];
      if (L.z < train.z - 3 || L.z > train.z + 200) continue;
      base = project(L.x, -5.2, L.z);
      top = project(L.x + Math.sin(t + L.sway) * 0.08, L.h, L.z);
      if (!base || !top) continue;
      ctx.strokeStyle = "#3a2a28";
      ctx.lineWidth = Math.min(6, Math.max(1, pix(0.08, top)));
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
      glow = Math.min(28, pix(0.55, top));
      ctx.fillStyle = "rgba(255, 168, 70, 0.22)";
      ctx.beginPath();
      ctx.arc(top.x, top.y + glow * 0.4, glow * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffbf62";
      ctx.beginPath();
      ctx.ellipse(top.x, top.y + glow * 0.35, glow * 0.55, glow * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStation(st, idx) {
    var z0 = st.z;
    var z1 = st.z + PLATFORM_LEN;
    var zA = Math.max(z0, nearZ());
    var side = st.side;
    var inner = 2.05 * side;
    var outer = 6.4 * side;
    var a = project(inner, 0.95, zA);
    var b = project(outer, 0.95, zA);
    var c = project(outer, 0.95, z1);
    var d = project(inner, 0.95, z1);
    var wallA = project(inner, 0.0, zA);
    var wallD = project(inner, 0.0, z1);
    var mark;
    var sign;
    var i;
    var pax;
    if (z1 < nearZ() || z0 > train.z + 230) return;
    drawQuad(a, b, c, d, "#6a6158");
    drawQuad(a, d, wallD, wallA, "#4e4742");
    var wetA = project(inner + 0.3 * side, 0.97, z0 + 4);
    var wetB = project(outer - 0.4 * side, 0.97, z1 - 6);
    if (wetA && wetB) {
      ctx.strokeStyle = "rgba(255, 210, 150, 0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wetA.x, wetA.y);
      ctx.lineTo(wetB.x, wetB.y);
      ctx.stroke();
    }
    var roofZ0 = Math.max(z0 + 8, nearZ());
    var roofZ1 = z1 - 8;
    var roofA = roofZ1 > roofZ0 ? project(outer, 3.5, roofZ0) : null;
    var roofB = roofZ1 > roofZ0 ? project(outer, 3.5, roofZ1) : null;
    var lipA = roofZ1 > roofZ0 ? project(inner + 0.4 * side, 3.15, roofZ0) : null;
    var lipB = roofZ1 > roofZ0 ? project(inner + 0.4 * side, 3.15, roofZ1) : null;
    drawQuad(roofA, roofB, lipB, lipA, "rgba(48, 36, 40, 0.88)");

    mark = project(inner, 1.02, stopMark(st));
    if (mark) {
      ctx.fillStyle = idx === state.next ? "#ffd27a" : "#cbb9a6";
      ctx.fillRect(mark.x - 10, mark.y - 3, 20, 4);
    }

    sign = project(outer - 0.4 * side, 3.7, z0 + 10);
    if (sign) {
      var sw = Math.max(54, pix(4.8, sign));
      var sh = Math.max(22, pix(1.3, sign));
      ctx.fillStyle = "#2a2028";
      ctx.fillRect(sign.x - sw * 0.5, sign.y - sh, sw, sh);
      ctx.strokeStyle = "#ffb14a";
      ctx.strokeRect(sign.x - sw * 0.5, sign.y - sh, sw, sh);
      ctx.fillStyle = "#f3e6cc";
      ctx.font = "bold " + Math.max(10, Math.floor(sh * 0.42)) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(st.zh, sign.x, sign.y - sh * 0.48);
      ctx.font = Math.max(8, Math.floor(sh * 0.28)) + "px sans-serif";
      ctx.fillText(st.en, sign.x, sign.y - sh * 0.14);
      ctx.textAlign = "left";
    }

    for (i = 0; i < st.wait; i++) {
      pax = project(inner + (1.3 + (i % 5) * 0.55) * side, 0.95, z0 + 8 + (i % 9) * 4.4);
      if (!pax) continue;
      ctx.fillStyle = i % 2 ? "#3a3038" : "#4a3840";
      ctx.fillRect(pax.x - pix(0.16, pax), pax.y - pix(1.15, pax), pix(0.32, pax), pix(1.15, pax));
      ctx.fillStyle = "#d8b090";
      ctx.beginPath();
      ctx.arc(pax.x, pax.y - pix(1.22, pax), pix(0.14, pax), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function signalAspect(st) {
    if (state.doors > 0.1) return "#e05040";
    if (st && train.z > st.z - 160 && train.z < zoneEnd(st) && !state.served) return "#e0b040";
    return "#5ad08a";
  }

  function drawSignal(z, st) {
    var poleA = project(2.7, 0, z);
    var poleB = project(2.7, 4.3, z);
    var lamp;
    if (!poleA || !poleB) return;
    ctx.strokeStyle = "#2a2428";
    ctx.lineWidth = Math.min(6, Math.max(2, pix(0.12, poleB)));
    ctx.beginPath();
    ctx.moveTo(poleA.x, poleA.y);
    ctx.lineTo(poleB.x, poleB.y);
    ctx.stroke();
    lamp = project(2.7, 4.05, z);
    if (!lamp) return;
    ctx.fillStyle = "#1a1618";
    ctx.fillRect(lamp.x - pix(0.28, lamp), lamp.y - pix(0.7, lamp), pix(0.56, lamp), pix(1.15, lamp));
    ctx.fillStyle = signalAspect(st);
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, Math.max(3, pix(0.16, lamp)), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWorld() {
    var i;
    drawHouses();
    drawTrack();
    drawLanterns();
    for (i = STATIONS.length - 1; i >= 0; i--) {
      drawSignal(STATIONS[i].z - 36, STATIONS[i]);
      drawStation(STATIONS[i], i);
    }
    drawSignal(40, null);
  }

  function drawFog() {
    var i;
    var m;
    ctx.fillStyle = "rgba(210, 190, 170, 0.16)";
    ctx.fillRect(0, H * 0.28, W, H * 0.34);
    for (i = 0; i < motes.length; i++) {
      m = motes[i];
      ctx.fillStyle = "rgba(230, 214, 196," + m.a + ")";
      ctx.beginPath();
      ctx.ellipse(m.x * W, m.y * H, m.r * 2.4, m.r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGulls() {
    var i;
    var g;
    var x;
    var y;
    ctx.strokeStyle = "rgba(40, 32, 36, 0.7)";
    ctx.lineWidth = 1.4;
    for (i = 0; i < gulls.length; i++) {
      g = gulls[i];
      x = g.x * W;
      y = g.y * H + Math.sin(g.p) * 6;
      ctx.beginPath();
      ctx.moveTo(x - 8 * g.s, y);
      ctx.quadraticCurveTo(x - 3 * g.s, y - 5 * g.s, x, y);
      ctx.quadraticCurveTo(x + 3 * g.s, y - 5 * g.s, x + 8 * g.s, y);
      ctx.stroke();
    }
  }

  function drawRain() {
    var i;
    var r;
    ctx.strokeStyle = "rgba(220, 210, 200, 0.22)";
    ctx.lineWidth = 1;
    for (i = 0; i < rain.length; i++) {
      r = rain[i];
      ctx.beginPath();
      ctx.moveTo(r.x * W, r.y * H);
      ctx.lineTo(r.x * W - 3, r.y * H + r.l);
      ctx.stroke();
    }
  }

  function drawCab() {
    var dashH = Math.max(64, H * (W < 720 ? 0.12 : 0.16));
    ctx.fillStyle = "#1a141c";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W * 0.08, 0);
    ctx.lineTo(W * 0.14, H * 0.12);
    ctx.lineTo(W * 0.1, H - dashH);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(W * 0.92, 0);
    ctx.lineTo(W * 0.86, H * 0.12);
    ctx.lineTo(W * 0.9, H - dashH);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#3a3038";
    ctx.lineWidth = 10;
    ctx.strokeRect(W * 0.1, H * 0.08, W * 0.8, H - dashH - H * 0.08);

    ctx.fillStyle = "#241c24";
    ctx.fillRect(0, H - dashH, W, dashH);
    ctx.fillStyle = "#322830";
    ctx.fillRect(0, H - dashH, W, 8);

    var cx = W * 0.5;
    var cy = H - dashH * 0.48;
    ctx.beginPath();
    ctx.arc(cx, cy, dashH * 0.34, Math.PI * 0.85, Math.PI * 0.15, true);
    ctx.strokeStyle = "#cbb9a6";
    ctx.lineWidth = 3;
    ctx.stroke();
    var ang = Math.PI * 0.85 + (kmh() / 78) * Math.PI * 1.3;
    ctx.strokeStyle = "#ffb14a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * dashH * 0.3, cy + Math.sin(ang) * dashH * 0.3);
    ctx.stroke();
    ctx.fillStyle = "#f3e6cc";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(Math.round(kmh()) + " km/h", cx, cy + 16);

    ctx.fillStyle = state.doors > 0.1 ? "#ffb14a" : canOpenDoors() ? "#5ad08a" : "#6a6058";
    ctx.fillRect(W * 0.18, H - dashH * 0.62, 54, 18);
    ctx.fillStyle = "#1a141c";
    ctx.font = "11px sans-serif";
    ctx.fillText(state.doors > 0.1 ? "DOOR" : "SHUT", W * 0.18 + 27, H - dashH * 0.62 + 13);

    ctx.fillStyle = signalAspect(state.next < STATIONS.length ? currentStation() : null);
    ctx.beginPath();
    ctx.arc(W * 0.78, H - dashH * 0.48, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbb9a6";
    ctx.fillText("SIG", W * 0.78, H - dashH * 0.48 + 20);
    ctx.textAlign = "left";

    if (state.doors > 0.1) {
      var open = Math.min(1, state.doors);
      ctx.fillStyle = "rgba(20, 16, 22, 0.55)";
      ctx.fillRect(W * 0.1, H * 0.18, W * 0.08 * open, H * 0.5);
      ctx.fillRect(W * 0.9 - W * 0.08 * open, H * 0.18, W * 0.08 * open, H * 0.5);
    }
  }

  function drawTitleBackdrop() {
    train.z = 40 + (performance.now() * 0.018) % 280;
    train.v = 8;
    drawSky();
    drawWater();
    drawWorld();
    drawFog();
    drawGulls();
    drawRain();
    drawCab();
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
      drawWater();
      drawWorld();
      drawFog();
      drawGulls();
      drawRain();
      drawCab();
    }
    ctx.restore();
  }

  function frame(ts) {
    var dt;
    if (!lastTs) lastTs = ts;
    dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    updateFx(dt);
    if (state.mode === "play") updatePlay(dt);
    if (doorsQueued) {
      doorsQueued = false;
      tryDoors();
    }
    if (state.mode === "play" || state.mode === "pause" || state.mode === "result") syncHud();
    render();
    requestAnimationFrame(frame);
  }

  function bindHold(el, key) {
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
    keys[ev.key] = down;
    if (ev.key === "Shift") keys.Shift = down;
    if (["ArrowUp", "ArrowDown", " ", "Spacebar"].indexOf(ev.key) >= 0) {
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
    if ((ev.key === "Enter" || ev.key === " ") && state.mode === "title") startRun();
    if ((ev.key === " " || ev.key === "e" || ev.key === "E") && state.mode === "play") doorsQueued = true;
  }

  function boot() {
    resize();
    buildScenery();
    spawnFx();
    updateBestLine();

    window.addEventListener("resize", resize);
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

    bindHold(document.getElementById("btnThrottle"), "throttle");
    bindHold(document.getElementById("btnBrake"), "brake");
    bindHold(document.getElementById("btnEBrake"), "ebrake");
    document.getElementById("btnDoors").addEventListener("click", function () {
      doorsQueued = true;
    });

    canvas.addEventListener("pointerdown", function () { canvas.focus(); });
    requestAnimationFrame(frame);
  }

  boot();
})();
