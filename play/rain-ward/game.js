(function () {
  "use strict";

  var TILE = 40;
  var COLS = 32;
  var ROWS = 18;
  var W = COLS * TILE;
  var H = ROWS * TILE;
  var TAU = Math.PI * 2;
  var BEST_KEY = "rain-ward-best";
  var MAX_HP = 100;
  var MAX_LAMP = 100;
  var MAX_HEAT = 100;
  var HEAT_SHOT = 11;
  var HEAT_COOL = 34;
  var HEAT_UNLOCK = 38;
  var PLAYER_R = 11;
  var PLAYER_SPEED = 218;
  var COVER_SPEED = 102;
  var DASH_SPEED = 530;
  var DASH_TIME = 0.16;
  var DASH_CD = 0.92;
  var FIRE_CD = 0.1;
  var BOLT_SPEED = 690;
  var BOLT_LIFE = 0.85;

  var MAP = [
    "################################",
    "#..............................#",
    "#..####....CC........UU..####..#",
    "#..#TT#..................#TT#..#",
    "#..####....UU........CC..####..#",
    "#..............................#",
    "#####....######....######....###",
    "#~~~~BBBB~~~~~~BBBB~~~~~~BBBB~~#",
    "#~~~~BBBB~~~~~~BBBB~~~~~~BBBB~~#",
    "#~~~~BBBB~~~~~~BBBB~~~~~~BBBB~~#",
    "#####....######....######....###",
    "#..............................#",
    "#..####....UU........CC..####..#",
    "#..#TT#..................#CC#..#",
    "#..####....CC........UU..####..#",
    "#P............................L#",
    "#..............................#",
    "################################"
  ];

  var WAVES = [
    { skitter: 5, thief: 2, brute: 0 },
    { skitter: 6, thief: 3, brute: 1 },
    { skitter: 7, thief: 4, brute: 2 }
  ];

  var canvas = document.getElementById("view");
  var ctx = canvas.getContext("2d", { alpha: false });
  var hud = document.getElementById("hud");
  var titleEl = document.getElementById("title");
  var pauseEl = document.getElementById("pause");
  var resultEl = document.getElementById("result");
  var touchEl = document.getElementById("touch");
  var hpMeter = document.getElementById("hpMeter");
  var heatMeter = document.getElementById("heatMeter");
  var lampMeter = document.getElementById("lampMeter");
  var hudHp = document.getElementById("hudHp");
  var hudHeat = document.getElementById("hudHeat");
  var hudLamp = document.getElementById("hudLamp");
  var hudScore = document.getElementById("hudScore");
  var hudWave = document.getElementById("hudWave");
  var hudBest = document.getElementById("hudBest");
  var goalText = document.getElementById("goalText");
  var bannerEl = document.getElementById("banner");
  var bestLine = document.getElementById("bestLine");
  var resultEye = document.getElementById("resultEye");
  var resultTitle = document.getElementById("resultTitle");
  var resultText = document.getElementById("resultText");
  var resultScore = document.getElementById("resultScore");
  var resultBest = document.getElementById("resultBest");
  var btnStart = document.getElementById("btnStart");
  var btnPause = document.getElementById("btnPause");
  var btnMute = document.getElementById("btnMute");
  var btnResume = document.getElementById("btnResume");
  var btnRestartPause = document.getElementById("btnRestartPause");
  var btnTitlePause = document.getElementById("btnTitlePause");
  var btnAgain = document.getElementById("btnAgain");
  var btnTitle = document.getElementById("btnTitle");
  var movePad = document.getElementById("movePad");
  var moveKnob = document.getElementById("moveKnob");
  var fireBtn = document.getElementById("fireBtn");
  var btnDash = document.getElementById("btnDash");
  var btnCover = document.getElementById("btnCover");
  var hpStat = hpMeter.parentNode;
  var heatStat = heatMeter.parentNode;
  var lampStat = lampMeter.parentNode;

  var dpr = 1;
  var viewW = W;
  var viewH = H;
  var scale = 1;
  var originX = 0;
  var originY = 0;
  var lastTs = 0;
  var mode = "title";
  var wantTouch = false;
  var time = 0;
  var shake = 0;
  var hitstop = 0;
  var bannerT = 0;
  var hurtFlash = 0;
  var lampFlash = 0;

  var keys = Object.create(null);
  var mouse = { x: W * 0.5, y: H * 0.5, down: false, inside: false };
  var stick = { active: false, x: 0, y: 0, pid: null };
  var touchFire = false;
  var touchAim = false;
  var aimPid = null;

  var solids = [];
  var covers = [];
  var waters = [];
  var bridges = [];
  var floors = [];
  var spawnPts = [];
  var playerSpawn = { x: 80, y: 620 };
  var lamp = { x: 1200, y: 620, hp: MAX_LAMP, r: 16 };

  var player = null;
  var enemies = [];
  var bolts = [];
  var sparks = [];
  var pickups = [];
  var rain = [];
  var puddles = [];
  var ripples = [];
  var spawnQueue = [];
  var spawnWait = 0;
  var waveIndex = 0;
  var wavePhase = "idle";
  var interT = 0;
  var score = 0;
  var combo = 0;
  var comboT = 0;
  var kills = 0;
  var best = 0;
  var muted = false;
  var audioCtx = null;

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

  function angTo(ax, ay, bx, by) {
    return Math.atan2(by - ay, bx - ax);
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function irand(a, b) {
    return (a + Math.random() * (b - a + 1)) | 0;
  }

  function readBest() {
    try {
      var n = parseInt(localStorage.getItem(BEST_KEY) || "0", 10);
      return isFinite(n) && n > 0 ? n : 0;
    } catch (err) {
      return 0;
    }
  }

  function writeBest(n) {
    try {
      localStorage.setItem(BEST_KEY, String(n));
    } catch (err) {}
  }

  function fillOf(v, max) {
    return String(clamp(Math.round((v / max) * 10), 0, 10));
  }

  function show(el) {
    el.classList.remove("is-hidden");
  }

  function hide(el) {
    el.classList.add("is-hidden");
  }

  function tileAt(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return "#";
    return MAP[r].charAt(c);
  }

  function isSolidTile(ch) {
    return ch === "#" || ch === "~" || ch === "C" || ch === "U" || ch === "T";
  }

  function parseMap() {
    solids = [];
    covers = [];
    waters = [];
    bridges = [];
    floors = [];
    spawnPts = [];
    var r;
    var c;
    var ch;
    var x;
    var y;
    for (r = 0; r < ROWS; r += 1) {
      if (MAP[r].length !== COLS) {
        throw new Error("Rainward map row length");
      }
      for (c = 0; c < COLS; c += 1) {
        ch = MAP[r].charAt(c);
        x = c * TILE;
        y = r * TILE;
        if (ch === "#") solids.push({ x: x, y: y, w: TILE, h: TILE, kind: "wall" });
        else if (ch === "~") {
          waters.push({ x: x, y: y, w: TILE, h: TILE });
          solids.push({ x: x, y: y, w: TILE, h: TILE, kind: "water" });
        } else if (ch === "B") {
          bridges.push({ x: x, y: y, w: TILE, h: TILE });
          floors.push({ x: x, y: y, kind: "bridge" });
        } else if (ch === "C" || ch === "U" || ch === "T") {
          covers.push({
            x: x + 4,
            y: y + 4,
            w: TILE - 8,
            h: TILE - 8,
            kind: ch,
            cx: x + TILE * 0.5,
            cy: y + TILE * 0.5
          });
          solids.push({ x: x + 4, y: y + 4, w: TILE - 8, h: TILE - 8, kind: "cover" });
          floors.push({ x: x, y: y, kind: "brick" });
        } else {
          floors.push({ x: x, y: y, kind: "brick" });
        }
        if (ch === "P") playerSpawn = { x: x + TILE * 0.5, y: y + TILE * 0.5 };
        if (ch === "L") {
          lamp.x = x + TILE * 0.5;
          lamp.y = y + TILE * 0.5;
        }
        if (r === 1 && (c === 8 || c === 16 || c === 23)) {
          spawnPts.push({ x: x + TILE * 0.5, y: y + TILE * 0.5 });
        }
      }
    }
  }

  function circleHitsRect(cx, cy, rad, box) {
    var nx = clamp(cx, box.x, box.x + box.w);
    var ny = clamp(cy, box.y, box.y + box.h);
    var dx = cx - nx;
    var dy = cy - ny;
    return dx * dx + dy * dy < rad * rad;
  }

  function blocked(x, y, rad) {
    var i;
    if (x < rad + 2 || y < rad + 2 || x > W - rad - 2 || y > H - rad - 2) return true;
    for (i = 0; i < solids.length; i += 1) {
      if (circleHitsRect(x, y, rad, solids[i])) return true;
    }
    return false;
  }

  function moveCircle(ent, dx, dy, rad) {
    var nx = ent.x + dx;
    var ny = ent.y + dy;
    if (!blocked(nx, ent.y, rad)) ent.x = nx;
    if (!blocked(ent.x, ny, rad)) ent.y = ny;
  }

  function segHitsRect(x1, y1, x2, y2, box) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var t0 = 0;
    var t1 = 1;
    var p;
    var q;
    var r;
    var i;
    var edges = [
      [-dx, x1 - box.x],
      [dx, box.x + box.w - x1],
      [-dy, y1 - box.y],
      [dy, box.y + box.h - y1]
    ];
    for (i = 0; i < 4; i += 1) {
      p = edges[i][0];
      q = edges[i][1];
      if (p === 0) {
        if (q < 0) return false;
      } else {
        r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  function losClear(x1, y1, x2, y2) {
    var i;
    for (i = 0; i < solids.length; i += 1) {
      if (solids[i].kind === "water") continue;
      if (segHitsRect(x1, y1, x2, y2, solids[i])) return false;
    }
    return true;
  }

  function firstCoverHit(x1, y1, x2, y2) {
    var i;
    var bestT = 2;
    var hit = null;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var steps = Math.ceil(len / 6);
    var s;
    var t;
    var px;
    var py;
    for (s = 1; s <= steps; s += 1) {
      t = s / steps;
      px = x1 + dx * t;
      py = y1 + dy * t;
      for (i = 0; i < solids.length; i += 1) {
        if (solids[i].kind === "water") continue;
        if (solids[i].kind === "water") continue;
        if (px >= solids[i].x && px <= solids[i].x + solids[i].w && py >= solids[i].y && py <= solids[i].y + solids[i].h) {
          if (t < bestT) {
            bestT = t;
            hit = { x: px, y: py, box: solids[i] };
          }
          return hit;
        }
      }
    }
    return hit;
  }

  function unlockAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function tone(freq, dur, type, gain, slide) {
    var osc;
    var amp;
    var now;
    if (muted || !audioCtx) return;
    osc = audioCtx.createOscillator();
    amp = audioCtx.createGain();
    now = audioCtx.currentTime;
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + dur);
    amp.gain.setValueAtTime(gain || 0.04, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp);
    amp.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function sfx(name) {
    if (name === "shot") tone(620, 0.07, "triangle", 0.035, 280);
    else if (name === "hit") tone(240, 0.06, "square", 0.03, 140);
    else if (name === "kill") tone(180, 0.16, "sawtooth", 0.04, 70);
    else if (name === "hurt") tone(140, 0.14, "square", 0.045, 70);
    else if (name === "dash") tone(420, 0.1, "sine", 0.03, 180);
    else if (name === "cover") tone(300, 0.08, "triangle", 0.025, 220);
    else if (name === "wave") tone(360, 0.22, "triangle", 0.04, 540);
    else if (name === "lamp") tone(210, 0.18, "sine", 0.04, 90);
    else if (name === "win") {
      tone(392, 0.16, "triangle", 0.04, 523);
      tone(523, 0.22, "triangle", 0.035, 659);
    } else if (name === "lose") tone(160, 0.3, "sawtooth", 0.04, 60);
    else if (name === "overheat") tone(90, 0.12, "square", 0.03, 50);
    else if (name === "tea") tone(500, 0.12, "sine", 0.03, 720);
  }

  function burst(x, y, n, color, spd, life) {
    var i;
    var a;
    var v;
    for (i = 0; i < n; i += 1) {
      a = rand(0, TAU);
      v = rand(spd * 0.3, spd);
      sparks.push({
        x: x,
        y: y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rand(life * 0.5, life),
        max: life,
        color: color,
        size: rand(1.4, 3.4)
      });
    }
    if (sparks.length > 220) sparks.splice(0, sparks.length - 220);
  }

  function addRipple(x, y) {
    ripples.push({ x: x, y: y, r: 4, life: 0.45 });
    if (ripples.length > 28) ripples.shift();
  }

  function makeRain() {
    var i;
    rain = [];
    for (i = 0; i < 190; i += 1) {
      rain.push({
        x: rand(0, W),
        y: rand(0, H),
        len: rand(10, 22),
        spd: rand(300, 520),
        drift: rand(-36, -10)
      });
    }
    puddles = [
      { x: 180, y: 210, rx: 34, ry: 12 },
      { x: 520, y: 150, rx: 28, ry: 10 },
      { x: 860, y: 230, rx: 40, ry: 13 },
      { x: 240, y: 520, rx: 36, ry: 12 },
      { x: 700, y: 560, rx: 44, ry: 14 },
      { x: 1040, y: 500, rx: 30, ry: 11 },
      { x: 460, y: 470, rx: 26, ry: 9 }
    ];
  }

  function resetPlayer() {
    player = {
      x: playerSpawn.x,
      y: playerSpawn.y,
      r: PLAYER_R,
      hp: MAX_HP,
      heat: 0,
      overheat: false,
      aim: -Math.PI * 0.5,
      fireCd: 0,
      dashT: 0,
      dashCd: 0,
      dashDx: 0,
      dashDy: 0,
      iframes: 0,
      covering: false,
      cover: null,
      coverNx: 0,
      coverNy: 0,
      muzzle: 0,
      walk: 0
    };
  }

  function livingEnemies() {
    var n = 0;
    var i;
    for (i = 0; i < enemies.length; i += 1) {
      if (enemies[i].alive) n += 1;
    }
    return n;
  }

  function nearestEnemy(x, y) {
    var i;
    var e;
    var bestE = null;
    var bestD = 1e9;
    var d;
    for (i = 0; i < enemies.length; i += 1) {
      e = enemies[i];
      if (!e.alive) continue;
      d = dist(x, y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        bestE = e;
      }
    }
    return bestE;
  }

  function spawnEnemy(kind) {
    var pt = spawnPts[irand(0, spawnPts.length - 1)];
    var spec;
    if (kind === "thief") {
      spec = { r: 13, hp: 3, speed: 114, range: 230, dmg: 9, shotSpd: 250, telegraph: 0.52, cd: 1.15, score: 120 };
    } else if (kind === "brute") {
      spec = { r: 17, hp: 6, speed: 76, range: 260, dmg: 16, shotSpd: 210, telegraph: 0.72, cd: 1.45, score: 200 };
    } else {
      spec = { r: 11, hp: 2, speed: 138, range: 250, dmg: 8, shotSpd: 290, telegraph: 0.42, cd: 0.98, score: 80 };
    }
    enemies.push({
      kind: kind,
      x: pt.x + rand(-10, 10),
      y: pt.y + rand(-6, 6),
      r: spec.r,
      hp: spec.hp,
      maxHp: spec.hp,
      speed: spec.speed,
      range: spec.range,
      dmg: spec.dmg,
      shotSpd: spec.shotSpd,
      telegraphMax: spec.telegraph,
      cdMax: spec.cd,
      score: spec.score,
      alive: true,
      state: "hunt",
      tel: 0,
      cool: rand(0.3, 0.8),
      aimX: player.x,
      aimY: player.y,
      flash: 0,
      spin: rand(0, TAU),
      bob: rand(0, TAU),
      drain: 0,
      stuck: 0,
      lastX: pt.x,
      lastY: pt.y
    });
    burst(pt.x, pt.y, 10, "#f0b45a", 90, 0.4);
  }

  function queueWave(idx) {
    var w = WAVES[idx];
    var i;
    spawnQueue = [];
    for (i = 0; i < w.skitter; i += 1) spawnQueue.push("skitter");
    for (i = 0; i < w.thief; i += 1) spawnQueue.push("thief");
    for (i = 0; i < w.brute; i += 1) spawnQueue.push("brute");
    for (i = spawnQueue.length - 1; i > 0; i -= 1) {
      var j = irand(0, i);
      var tmp = spawnQueue[i];
      spawnQueue[i] = spawnQueue[j];
      spawnQueue[j] = tmp;
    }
    spawnWait = 0.35;
    wavePhase = "combat";
    banner("第 " + (idx + 1) + " 波 · Wave " + (idx + 1), 1.8);
    sfx("wave");
    if (idx === 1) pickups.push({ x: 200, y: 200, kind: "tea", life: 18 });
    if (idx === 2) pickups.push({ x: 980, y: 200, kind: "tea", life: 18 });
  }

  function banner(text, dur) {
    bannerEl.textContent = text;
    show(bannerEl);
    bannerT = dur;
  }

  function addScore(n) {
    combo += 1;
    comboT = 1.6;
    score += n + Math.min(40, combo * 4);
  }

  function updateHud() {
    hudHp.textContent = String(Math.max(0, Math.ceil(player.hp)));
    hudHeat.textContent = String(Math.round(player.heat));
    hudLamp.textContent = String(Math.max(0, Math.ceil(lamp.hp)));
    hudScore.textContent = String(score);
    hudWave.textContent = String(Math.min(3, waveIndex + 1)) + " / 3";
    hudBest.textContent = String(best);
    hpMeter.setAttribute("data-fill", fillOf(player.hp, MAX_HP));
    heatMeter.setAttribute("data-fill", fillOf(player.heat, MAX_HEAT));
    lampMeter.setAttribute("data-fill", fillOf(lamp.hp, MAX_LAMP));
    if (player.overheat) heatStat.classList.add("is-hot");
    else heatStat.classList.remove("is-hot");
    if (player.hp <= 30) hpStat.classList.add("is-warn");
    else hpStat.classList.remove("is-warn");
    if (lamp.hp <= 30) lampStat.classList.add("is-warn");
    else lampStat.classList.remove("is-warn");
    if (player.covering) {
      goalText.textContent = "掩体中 In cover · 侧移探射 Peek and fire · E 离开 Leave";
    } else if (player.overheat) {
      goalText.textContent = "灯铳过热 Overheated · 停火冷却 Cool the caster";
    } else {
      goalText.textContent = "清剿三波发条掠兵与盗灯客，护住渡灯。Clear 3 waves and keep the ferry lamp lit.";
    }
  }

  function refreshBestLine() {
    best = readBest();
    bestLine.textContent = best > 0 ? "最佳 Best " + best : "最佳 Best —";
    hudBest.textContent = String(best);
  }

  function clearInput() {
    keys = Object.create(null);
    mouse.down = false;
    touchFire = false;
    touchAim = false;
    aimPid = null;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    stick.pid = null;
    updateKnob();
    fireBtn.classList.remove("is-held");
    btnDash.classList.remove("is-held");
    btnCover.classList.remove("is-held");
  }

  function setPaused(on) {
    if (on && mode === "play") {
      mode = "pause";
      clearInput();
      show(pauseEl);
      hide(touchEl);
    } else if (!on && mode === "pause") {
      mode = "play";
      clearInput();
      hide(pauseEl);
      if (wantTouch) show(touchEl);
      canvas.focus();
    }
  }

  function goTitle() {
    mode = "title";
    hide(hud);
    hide(pauseEl);
    hide(resultEl);
    hide(touchEl);
    hide(bannerEl);
    show(titleEl);
    refreshBestLine();
    resetAttract();
  }

  function endRun(won, reason) {
    mode = "result";
    hide(hud);
    hide(pauseEl);
    hide(touchEl);
    hide(bannerEl);
    show(resultEl);
    if (score > best) {
      best = score;
      writeBest(best);
    }
    resultScore.textContent = String(score);
    resultBest.textContent = "最佳 Best " + best;
    if (won) {
      resultEye.textContent = "夜巡告捷 Watch held";
      resultTitle.textContent = "渡灯仍亮";
      resultText.textContent = "三波已清，渡灯还亮着。Three waves cleared. The ferry lamp still burns.";
      sfx("win");
    } else if (reason === "lamp") {
      resultEye.textContent = "渡灯熄灭 Lamp out";
      resultTitle.textContent = "渡口失守";
      resultText.textContent = "盗灯客扑灭了渡灯。Lantern thieves snuffed the ferry lamp.";
      sfx("lose");
    } else {
      resultEye.textContent = "夜巡中断 Watch broken";
      resultTitle.textContent = "巡人倒下";
      resultText.textContent = "夜巡人撑不住了。The night warden fell.";
      sfx("lose");
    }
    refreshBestLine();
  }

  function startRun() {
    unlockAudio();
    score = 0;
    combo = 0;
    comboT = 0;
    kills = 0;
    waveIndex = 0;
    enemies = [];
    bolts = [];
    sparks = [];
    pickups = [];
    spawnQueue = [];
    lamp.hp = MAX_LAMP;
    shake = 0;
    hitstop = 0;
    hurtFlash = 0;
    lampFlash = 0;
    resetPlayer();
    hide(titleEl);
    hide(pauseEl);
    hide(resultEl);
    show(hud);
    if (wantTouch) show(touchEl);
    mode = "play";
    interT = 1.1;
    wavePhase = "intro";
    banner("夜巡开始 Night watch", 1.1);
    updateHud();
    canvas.focus();
  }

  function resetAttract() {
    resetPlayer();
    enemies = [];
    bolts = [];
    sparks = [];
    pickups = [];
    lamp.hp = MAX_LAMP;
    wavePhase = "idle";
  }

  function enableTouch() {
    if (wantTouch) return;
    wantTouch = true;
    if (mode === "play") show(touchEl);
  }

  function updateKnob() {
    var ns = "";
    var ew = "";
    moveKnob.className = "knob";
    if (!stick.active) return;
    if (stick.y < -0.35) ns = "n";
    else if (stick.y > 0.35) ns = "s";
    if (stick.x < -0.35) ew = "w";
    else if (stick.x > 0.35) ew = "e";
    if (ns || ew) moveKnob.classList.add("k-" + ns + ew);
  }

  function canvasToWorld(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var sx = clientX - rect.left;
    var sy = clientY - rect.top;
    return {
      x: (sx - originX) / scale,
      y: (sy - originY) / scale
    };
  }

  function nearestCover() {
    var i;
    var c;
    var bestC = null;
    var bestD = 58;
    var d;
    var nx;
    var ny;
    for (i = 0; i < covers.length; i += 1) {
      c = covers[i];
      nx = clamp(player.x, c.x, c.x + c.w);
      ny = clamp(player.y, c.y, c.y + c.h);
      d = dist(player.x, player.y, nx, ny);
      if (d < bestD) {
        bestD = d;
        bestC = c;
      }
    }
    return bestC;
  }

  function enterCover() {
    var c = nearestCover();
    var left;
    var right;
    var top;
    var bot;
    var bestSide = "s";
    var bestGap = 1e9;
    var gap;
    if (!c) {
      banner("靠近掩体 Move to cover", 0.9);
      return;
    }
    left = Math.abs(player.x - c.x);
    right = Math.abs(player.x - (c.x + c.w));
    top = Math.abs(player.y - c.y);
    bot = Math.abs(player.y - (c.y + c.h));
    if (left < bestGap) {
      bestGap = left;
      bestSide = "w";
    }
    if (right < bestGap) {
      bestGap = right;
      bestSide = "e";
    }
    if (top < bestGap) {
      bestGap = top;
      bestSide = "n";
    }
    if (bot < bestGap) {
      bestSide = "s";
    }
    player.covering = true;
    player.cover = c;
    if (bestSide === "w") {
      player.coverNx = -1;
      player.coverNy = 0;
      player.x = c.x - player.r - 1;
      player.y = clamp(player.y, c.y + 4, c.y + c.h - 4);
    } else if (bestSide === "e") {
      player.coverNx = 1;
      player.coverNy = 0;
      player.x = c.x + c.w + player.r + 1;
      player.y = clamp(player.y, c.y + 4, c.y + c.h - 4);
    } else if (bestSide === "n") {
      player.coverNx = 0;
      player.coverNy = -1;
      player.y = c.y - player.r - 1;
      player.x = clamp(player.x, c.x + 4, c.x + c.w - 4);
    } else {
      player.coverNx = 0;
      player.coverNy = 1;
      player.y = c.y + c.h + player.r + 1;
      player.x = clamp(player.x, c.x + 4, c.x + c.w - 4);
    }
    if (blocked(player.x, player.y, player.r)) {
      player.covering = false;
      player.cover = null;
      banner("此处无法掩体 No cover here", 0.8);
      return;
    }
    sfx("cover");
    burst(player.x, player.y, 6, "#c4b48a", 50, 0.28);
  }

  function leaveCover() {
    player.covering = false;
    player.cover = null;
  }

  function tryDash(dx, dy) {
    var len;
    if (player.dashCd > 0 || player.dashT > 0) return;
    if (dx === 0 && dy === 0) {
      dx = Math.cos(player.aim);
      dy = Math.sin(player.aim);
    }
    len = Math.sqrt(dx * dx + dy * dy) || 1;
    player.dashDx = dx / len;
    player.dashDy = dy / len;
    player.dashT = DASH_TIME;
    player.dashCd = DASH_CD;
    player.iframes = 0.22;
    leaveCover();
    sfx("dash");
    burst(player.x, player.y, 8, "#7ec8d4", 120, 0.3);
  }

  function fireBolt() {
    var a;
    if (player.overheat || player.fireCd > 0 || player.dashT > 0) return;
    a = player.aim;
    bolts.push({
      x: player.x + Math.cos(a) * 16,
      y: player.y + Math.sin(a) * 16,
      vx: Math.cos(a) * BOLT_SPEED,
      vy: Math.sin(a) * BOLT_SPEED,
      life: BOLT_LIFE,
      from: "player",
      dmg: 1,
      r: 4.2
    });
    player.fireCd = FIRE_CD;
    player.heat = Math.min(MAX_HEAT, player.heat + HEAT_SHOT);
    player.muzzle = 0.07;
    if (player.heat >= MAX_HEAT) {
      player.overheat = true;
      sfx("overheat");
      banner("过热 Overheat", 0.7);
    }
    sfx("shot");
    burst(player.x + Math.cos(a) * 18, player.y + Math.sin(a) * 18, 4, "#ffe2a0", 80, 0.18);
    shake = Math.max(shake, 1.4);
  }

  function hurtPlayer(dmg) {
    if (player.iframes > 0 || mode !== "play") return;
    player.hp -= dmg;
    player.iframes = 0.55;
    hurtFlash = 0.28;
    shake = 6;
    sfx("hurt");
    burst(player.x, player.y, 10, "#e25a4a", 110, 0.35);
    if (player.hp <= 0) {
      player.hp = 0;
      endRun(false, "hp");
    }
  }

  function killEnemy(e) {
    e.alive = false;
    kills += 1;
    addScore(e.score);
    hitstop = 0.045;
    sfx("kill");
    burst(e.x, e.y, 16, e.kind === "thief" ? "#f0b45a" : "#d7c08a", 150, 0.5);
    burst(e.x, e.y, 8, "#7ec8d4", 90, 0.35);
    addRipple(e.x, e.y);
  }

  function damageLamp(n) {
    if (mode !== "play") return;
    lamp.hp -= n;
    lampFlash = 0.2;
    if (lamp.hp <= 0) {
      lamp.hp = 0;
      endRun(false, "lamp");
    }
  }

  function nearestBridgeX(x) {
    var spots = [280, 680, 1080];
    var bestX = spots[0];
    var bestD = Math.abs(x - spots[0]);
    var i;
    var d;
    for (i = 1; i < spots.length; i += 1) {
      d = Math.abs(x - spots[i]);
      if (d < bestD) {
        bestD = d;
        bestX = spots[i];
      }
    }
    return bestX;
  }

  function pathGoal(e, tx, ty) {
    var canalTop = 7 * TILE;
    var canalBot = 10 * TILE;
    var bx;
    var north = e.y < canalTop + 8;
    var south = e.y > canalBot - 8;
    var tNorth = ty < canalTop + 8;
    var tSouth = ty > canalBot - 8;
    if ((north && tSouth) || (south && tNorth)) {
      bx = nearestBridgeX(e.x);
      if (Math.abs(e.x - bx) > 16) return { x: bx, y: north ? 220 : 460 };
      if (north && e.y < 300) return { x: bx, y: 340 };
      if (south && e.y > 380) return { x: bx, y: 340 };
      return { x: bx, y: tSouth ? 460 : 220 };
    }
    return { x: tx, y: ty };
  }

  function steerEnemy(e, tx, ty, dt) {
    var goal = pathGoal(e, tx, ty);
    var a = angTo(e.x, e.y, goal.x, goal.y);
    var spd = e.speed;
    var dx = Math.cos(a) * spd * dt;
    var dy = Math.sin(a) * spd * dt;
    var ox = e.x;
    var oy = e.y;
    moveCircle(e, dx, dy, e.r);
    if (Math.abs(e.x - ox) < 0.05 && Math.abs(e.y - oy) < 0.05) {
      moveCircle(e, -dy * 1.6, dx * 1.6, e.r);
      if (Math.abs(e.x - ox) < 0.05 && Math.abs(e.y - oy) < 0.05) {
        moveCircle(e, dy * 1.6, -dx * 1.6, e.r);
      }
    }
    if (dist(e.x, e.y, e.lastX, e.lastY) < 1.2) e.stuck += dt;
    else e.stuck = 0;
    e.lastX = e.x;
    e.lastY = e.y;
    if (e.stuck > 0.28) {
      moveCircle(e, rand(-1, 1) * e.speed * dt * 2.2, rand(-1, 1) * e.speed * dt * 2.2, e.r);
      if (e.stuck > 0.7) e.stuck = 0;
    }
  }

  function updateEnemies(dt) {
    var i;
    var e;
    var targetLamp;
    var tx;
    var ty;
    var dPlayer;
    var dLamp;
    var canSee;
    var drainMul;
    for (i = 0; i < enemies.length; i += 1) {
      e = enemies[i];
      if (!e.alive) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.spin += dt * (e.kind === "brute" ? 3.2 : 6.4);
      e.bob += dt * 4;
      e.cool = Math.max(0, e.cool - dt);
      dPlayer = dist(e.x, e.y, player.x, player.y);
      dLamp = dist(e.x, e.y, lamp.x, lamp.y);
      targetLamp = e.kind === "thief" && (dPlayer > 170 || dLamp < 90);
      if (targetLamp) {
        tx = lamp.x;
        ty = lamp.y;
      } else {
        tx = player.x;
        ty = player.y;
      }
      if (e.kind === "thief" && dLamp < 34) {
        drainMul = dist(player.x, player.y, lamp.x, lamp.y) < 92 ? 0.55 : 1;
        e.drain += dt;
        damageLamp(7.2 * drainMul * dt);
        if (e.drain > 0.35) {
          e.drain = 0;
          sfx("lamp");
          lampFlash = 0.18;
        }
      } else {
        if (e.state !== "telegraph") steerEnemy(e, tx, ty, dt);
      }
      canSee = dPlayer < e.range && losClear(e.x, e.y, player.x, player.y);
      if (e.state === "hunt") {
        if (canSee && e.cool <= 0) {
          e.state = "telegraph";
          e.tel = e.telegraphMax;
          e.aimX = player.x;
          e.aimY = player.y;
        }
      } else if (e.state === "telegraph") {
        e.tel -= dt;
        e.aimX = lerp(e.aimX, player.x, 1 - Math.pow(0.08, dt));
        e.aimY = lerp(e.aimY, player.y, 1 - Math.pow(0.08, dt));
        if (e.tel <= 0) {
          var a = angTo(e.x, e.y, e.aimX, e.aimY);
          bolts.push({
            x: e.x + Math.cos(a) * (e.r + 4),
            y: e.y + Math.sin(a) * (e.r + 4),
            vx: Math.cos(a) * e.shotSpd,
            vy: Math.sin(a) * e.shotSpd,
            life: 1.4,
            from: "enemy",
            dmg: e.dmg,
            r: e.kind === "brute" ? 5 : 3.6
          });
          e.state = "hunt";
          e.cool = e.cdMax;
          burst(e.x, e.y, 5, "#e07a3a", 70, 0.2);
        }
      }
    }
  }

  function updateBolts(dt) {
    var i;
    var b;
    var j;
    var e;
    var hit;
    var nx;
    var ny;
    for (i = bolts.length - 1; i >= 0; i -= 1) {
      b = bolts[i];
      b.life -= dt;
      nx = b.x + b.vx * dt;
      ny = b.y + b.vy * dt;
      hit = firstCoverHit(b.x, b.y, nx, ny);
      if (hit) {
        burst(hit.x, hit.y, 6, "#d7c08a", 80, 0.22);
        addRipple(hit.x, hit.y);
        bolts.splice(i, 1);
        continue;
      }
      b.x = nx;
      b.y = ny;
      if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > W || b.y > H) {
        bolts.splice(i, 1);
        continue;
      }
      if (b.from === "player") {
        for (j = 0; j < enemies.length; j += 1) {
          e = enemies[j];
          if (!e.alive) continue;
          if (dist(b.x, b.y, e.x, e.y) < e.r + b.r) {
            e.hp -= b.dmg;
            e.flash = 0.1;
            sfx("hit");
            burst(b.x, b.y, 7, "#ffe2a0", 100, 0.22);
            bolts.splice(i, 1);
            if (e.hp <= 0) killEnemy(e);
            break;
          }
        }
      } else if (dist(b.x, b.y, player.x, player.y) < player.r + b.r - (player.covering ? 3 : 0)) {
        hurtPlayer(b.dmg);
        bolts.splice(i, 1);
      } else if (dist(b.x, b.y, lamp.x, lamp.y) < lamp.r + b.r) {
        damageLamp(b.dmg * 0.45);
        burst(lamp.x, lamp.y, 8, "#f0b45a", 90, 0.28);
        bolts.splice(i, 1);
      }
    }
  }

  function updatePickups(dt) {
    var i;
    var p;
    for (i = pickups.length - 1; i >= 0; i -= 1) {
      p = pickups[i];
      p.life -= dt;
      if (p.life <= 0) {
        pickups.splice(i, 1);
        continue;
      }
      if (dist(player.x, player.y, p.x, p.y) < 22) {
        player.hp = Math.min(MAX_HP, player.hp + 22);
        player.heat = Math.max(0, player.heat - 28);
        sfx("tea");
        burst(p.x, p.y, 10, "#8fbf7a", 80, 0.35);
        banner("热茶 Hot tea +22", 0.8);
        pickups.splice(i, 1);
      }
    }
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
    return { x: x, y: y, moving: len > 0.15 };
  }

  function updateAim() {
    var near;
    if (wantTouch && !mouse.inside && !touchAim) {
      near = nearestEnemy(player.x, player.y);
      if (near) player.aim = angTo(player.x, player.y, near.x, near.y);
      return;
    }
    player.aim = angTo(player.x, player.y, mouse.x, mouse.y);
  }

  function updatePlayer(dt) {
    var mv = readMove();
    var spd = player.covering ? COVER_SPEED : PLAYER_SPEED;
    var tx;
    var ty;
    player.fireCd = Math.max(0, player.fireCd - dt);
    player.dashCd = Math.max(0, player.dashCd - dt);
    player.iframes = Math.max(0, player.iframes - dt);
    player.muzzle = Math.max(0, player.muzzle - dt);
    if (player.heat > 0) {
      player.heat = Math.max(0, player.heat - HEAT_COOL * dt * (mv.moving ? 0.72 : 1));
    }
    if (player.overheat && player.heat <= HEAT_UNLOCK) player.overheat = false;
    updateAim();
    if (player.dashT > 0) {
      player.dashT -= dt;
      moveCircle(player, player.dashDx * DASH_SPEED * dt, player.dashDy * DASH_SPEED * dt, player.r);
      player.walk += dt * 18;
      if (Math.random() < 0.6) burst(player.x, player.y, 1, "#7ec8d4", 30, 0.18);
      return;
    }
    if (player.covering && player.cover) {
      if (player.coverNx !== 0) {
        ty = mv.y * spd * dt;
        moveCircle(player, 0, ty, player.r);
        player.x = player.cover.x + (player.coverNx < 0 ? -player.r - 1 : player.cover.w + player.r + 1);
        player.y = clamp(player.y, player.cover.y - 6, player.cover.y + player.cover.h + 6);
      } else {
        tx = mv.x * spd * dt;
        moveCircle(player, tx, 0, player.r);
        player.y = player.cover.y + (player.coverNy < 0 ? -player.r - 1 : player.cover.h + player.r + 1);
        player.x = clamp(player.x, player.cover.x - 6, player.cover.x + player.cover.w + 6);
      }
      if ((player.coverNx !== 0 && Math.abs(mv.x) > 0.7 && mv.x * player.coverNx > 0) ||
          (player.coverNy !== 0 && Math.abs(mv.y) > 0.7 && mv.y * player.coverNy > 0)) {
        leaveCover();
      }
    } else if (mv.moving) {
      moveCircle(player, mv.x * spd * dt, mv.y * spd * dt, player.r);
      player.walk += dt * 10;
    }
    if ((mouse.down || touchFire || keys.Space) && mode === "play") fireBolt();
  }

  function updateWaves(dt) {
    if (wavePhase === "intro") {
      interT -= dt;
      if (interT <= 0) queueWave(0);
      return;
    }
    if (wavePhase === "combat") {
      spawnWait -= dt;
      if (spawnQueue.length && spawnWait <= 0) {
        spawnEnemy(spawnQueue.shift());
        spawnWait = waveIndex === 2 ? 0.48 : 0.62;
      }
      if (!spawnQueue.length && livingEnemies() === 0) {
        if (waveIndex >= 2) {
          score += 250 + Math.round(lamp.hp) * 5;
          wavePhase = "won";
          interT = 0.7;
          banner("渡灯守住 Lamp held", 0.7);
        } else {
          waveIndex += 1;
          score += 250;
          wavePhase = "inter";
          interT = 2.2;
          banner("波次肃清 Wave clear", 1.4);
        }
      }
      return;
    }
    if (wavePhase === "inter") {
      interT -= dt;
      if (interT <= 0) queueWave(waveIndex);
      return;
    }
    if (wavePhase === "won") {
      interT -= dt;
      if (interT <= 0) endRun(true);
    }
  }

  function updateFx(dt) {
    var i;
    var p;
    var r;
    time += dt;
    shake = Math.max(0, shake - dt * 14);
    hurtFlash = Math.max(0, hurtFlash - dt);
    lampFlash = Math.max(0, lampFlash - dt);
    comboT -= dt;
    if (comboT <= 0) combo = 0;
    if (bannerT > 0) {
      bannerT -= dt;
      if (bannerT <= 0) hide(bannerEl);
    }
    for (i = sparks.length - 1; i >= 0; i -= 1) {
      p = sparks[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      if (p.life <= 0) sparks.splice(i, 1);
    }
    for (i = ripples.length - 1; i >= 0; i -= 1) {
      ripples[i].life -= dt;
      ripples[i].r += dt * 28;
      if (ripples[i].life <= 0) ripples.splice(i, 1);
    }
    for (i = 0; i < rain.length; i += 1) {
      r = rain[i];
      r.x += r.drift * dt;
      r.y += r.spd * dt;
      if (r.y > H + 10) {
        r.y = -10;
        r.x = rand(0, W);
        if (Math.random() < 0.08) addRipple(r.x, rand(80, H - 40));
      }
      if (r.x < -10) r.x = W + 8;
    }
  }

  function update(dt) {
    updateFx(dt);
    if (mode !== "play") return;
    if (hitstop > 0) {
      hitstop -= dt;
      return;
    }
    updatePlayer(dt);
    updateEnemies(dt);
    updateBolts(dt);
    updatePickups(dt);
    updateWaves(dt);
    if (mode === "play") updateHud();
  }

  function drawBrick(x, y, kind) {
    var wet = ((x * 13 + y * 7) % 17) / 17;
    ctx.fillStyle = kind === "bridge" ? "#5a4638" : "#4a342c";
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = "rgba(20, 12, 10, 0.28)";
    ctx.fillRect(x, y + TILE - 2, TILE, 2);
    ctx.fillRect(x + TILE - 2, y, 2, TILE);
    ctx.fillStyle = "rgba(255, 230, 190, " + (0.05 + wet * 0.08) + ")";
    ctx.fillRect(x + 3, y + 4, TILE * 0.42, 2);
    if (kind === "bridge") {
      ctx.fillStyle = "#6b5344";
      ctx.fillRect(x, y + 6, TILE, TILE - 12);
      ctx.fillStyle = "rgba(230, 210, 170, 0.18)";
      ctx.fillRect(x + 2, y + 8, TILE - 4, 3);
    }
  }

  function drawArchedBridges() {
    var spans = [5, 15, 25];
    var i;
    var x;
    var y = 7 * TILE;
    var w = 4 * TILE;
    for (i = 0; i < spans.length; i += 1) {
      x = spans[i] * TILE;
      ctx.fillStyle = "#5a4638";
      ctx.fillRect(x, y, w, 3 * TILE);
      ctx.fillStyle = "#7a624c";
      ctx.beginPath();
      ctx.moveTo(x, y + 3 * TILE - 6);
      ctx.quadraticCurveTo(x + w * 0.5, y + 18, x + w, y + 3 * TILE - 6);
      ctx.lineTo(x + w, y + 3 * TILE + 8);
      ctx.quadraticCurveTo(x + w * 0.5, y + 46, x, y + 3 * TILE + 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#c4b08a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 10);
      ctx.quadraticCurveTo(x + w * 0.5, y - 8, x + w - 4, y + 10);
      ctx.stroke();
      ctx.strokeStyle = "rgba(40, 28, 22, 0.55)";
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 3 * TILE - 4);
      ctx.quadraticCurveTo(x + w * 0.5, y + 52, x + w - 8, y + 3 * TILE - 4);
      ctx.stroke();
    }
  }

  function drawHangingLanterns() {
    var xs = [120, 470, 860, 1180];
    var i;
    var x;
    var bob;
    for (i = 0; i < xs.length; i += 1) {
      x = xs[i];
      bob = Math.sin(time * 2 + i) * 2;
      ctx.strokeStyle = "rgba(80, 60, 40, 0.8)";
      ctx.beginPath();
      ctx.moveTo(x, 7 * TILE - 6);
      ctx.lineTo(x, 7 * TILE + 10 + bob);
      ctx.stroke();
      ctx.fillStyle = "rgba(240, 180, 90, 0.2)";
      ctx.beginPath();
      ctx.arc(x, 7 * TILE + 18 + bob, 12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#e8a24a";
      ctx.beginPath();
      ctx.ellipse(x, 7 * TILE + 18 + bob, 6, 8, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawWater(tile) {
    var wave = Math.sin(time * 2.2 + tile.x * 0.04 + tile.y * 0.03);
    ctx.fillStyle = wave > 0 ? "#123844" : "#0e2e38";
    ctx.fillRect(tile.x, tile.y, tile.w, tile.h);
    ctx.fillStyle = "rgba(140, 200, 210, 0.12)";
    ctx.fillRect(tile.x + 4, tile.y + 10 + wave * 3, tile.w - 8, 2);
    ctx.fillStyle = "rgba(240, 180, 90, 0.08)";
    ctx.fillRect(tile.x + 10, tile.y + 18 - wave * 2, 8, 10);
  }

  function drawCover(c) {
    if (c.kind === "C") {
      ctx.fillStyle = "#6a4a32";
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = "#c4a06a";
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2);
      ctx.beginPath();
      ctx.moveTo(c.x + 4, c.y + 4);
      ctx.lineTo(c.x + c.w - 4, c.y + c.h - 4);
      ctx.moveTo(c.x + c.w - 4, c.y + 4);
      ctx.lineTo(c.x + 4, c.y + c.h - 4);
      ctx.stroke();
    } else if (c.kind === "U") {
      ctx.fillStyle = "#2a2420";
      ctx.fillRect(c.cx - 2, c.cy - 2, 4, 16);
      ctx.fillStyle = "#d8c48a";
      ctx.beginPath();
      ctx.ellipse(c.cx, c.cy - 4, 18, 10, 0, Math.PI, TAU);
      ctx.fill();
      ctx.strokeStyle = "#8a3a32";
      ctx.beginPath();
      ctx.moveTo(c.cx, c.cy - 4);
      ctx.lineTo(c.cx - 16, c.cy - 2);
      ctx.moveTo(c.cx, c.cy - 4);
      ctx.lineTo(c.cx + 16, c.cy - 2);
      ctx.moveTo(c.cx, c.cy - 4);
      ctx.lineTo(c.cx, c.cy - 14);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#3a2a22";
      ctx.fillRect(c.x + 4, c.y + 12, c.w - 8, c.h - 14);
      ctx.fillStyle = "#b44838";
      ctx.beginPath();
      ctx.moveTo(c.x - 2, c.y + 14);
      ctx.lineTo(c.cx, c.y + 2);
      ctx.lineTo(c.x + c.w + 2, c.y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f0d7a0";
      ctx.fillRect(c.x + 2, c.y + 12, c.w - 4, 3);
      ctx.fillStyle = "#6a4a32";
      ctx.beginPath();
      ctx.arc(c.cx, c.y + 22, 6, 0, TAU);
      ctx.fill();
    }
  }

  function drawLamp() {
    var glow = 0.45 + lamp.hp / MAX_LAMP * 0.45 + Math.sin(time * 6) * 0.05;
    if (lampFlash > 0) glow = 0.15;
    ctx.fillStyle = "rgba(240, 180, 90, " + glow * 0.22 + ")";
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 46, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#3a2c24";
    ctx.fillRect(lamp.x - 3, lamp.y - 4, 6, 22);
    ctx.fillStyle = lamp.hp > 0 ? "#f0b45a" : "#4a4038";
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y - 22);
    ctx.quadraticCurveTo(lamp.x + 14, lamp.y - 8, lamp.x + 10, lamp.y + 4);
    ctx.lineTo(lamp.x - 10, lamp.y + 4);
    ctx.quadraticCurveTo(lamp.x - 14, lamp.y - 8, lamp.x, lamp.y - 22);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 240, 200, 0.7)";
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y - 8, 4, 0, TAU);
    ctx.fill();
  }

  function drawWalls() {
    var i;
    var s;
    for (i = 0; i < solids.length; i += 1) {
      s = solids[i];
      if (s.kind !== "wall") continue;
      ctx.fillStyle = "#2a1e1a";
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = "#3d2c26";
      ctx.fillRect(s.x + 3, s.y + 3, s.w - 6, s.h - 10);
      if ((s.x + s.y) % 80 === 0) {
        ctx.fillStyle = "rgba(240, 180, 90, 0.55)";
        ctx.fillRect(s.x + 14, s.y + 12, 8, 10);
      }
    }
  }

  function drawPlayer() {
    var bob = Math.sin(player.walk) * 1.2;
    var flash = player.iframes > 0 && Math.sin(time * 40) > 0;
    ctx.save();
    ctx.translate(player.x, player.y + bob);
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 10, 11, 5, 0, 0, TAU);
    ctx.fill();
    ctx.rotate(player.aim);
    ctx.fillStyle = flash ? "#f3e6c8" : "#2d6a60";
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 10, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1b3d3a";
    ctx.fillRect(-5, -4, 16, 8);
    ctx.fillStyle = "#d8c48a";
    ctx.beginPath();
    ctx.arc(3, 0, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#f0b45a";
    ctx.fillRect(12, -2.5, 12, 5);
    if (player.muzzle > 0) {
      ctx.fillStyle = "#fff4c8";
      ctx.beginPath();
      ctx.arc(26, 0, 8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 220, 140, 0.45)";
      ctx.beginPath();
      ctx.arc(26, 0, 14, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#243832";
    ctx.beginPath();
    ctx.ellipse(player.x, player.y - 12 + bob, 10, 5, 0, 0, TAU);
    ctx.fill();
    if (player.covering) {
      ctx.strokeStyle = "rgba(196, 180, 138, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 16, 0, TAU);
      ctx.stroke();
    }
  }

  function drawEnemy(e) {
    var flash = e.flash > 0;
    ctx.save();
    ctx.translate(e.x, e.y + Math.sin(e.bob) * 1.4);
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.7, e.r, 4, 0, 0, TAU);
    ctx.fill();
    if (e.kind === "thief") {
      ctx.fillStyle = flash ? "#fff4d8" : "#3a3048";
      ctx.beginPath();
      ctx.ellipse(0, 2, 9, 11, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#c45a3a";
      ctx.beginPath();
      ctx.arc(6, -2, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f0b45a";
      ctx.beginPath();
      ctx.arc(6, -2, 2.2, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = flash ? "#fff4d8" : e.kind === "brute" ? "#8a6230" : "#b08948";
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "#efe0b0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.55, e.spin, e.spin + 4);
      ctx.stroke();
      ctx.fillStyle = "#7ec8d4";
      ctx.beginPath();
      ctx.arc(e.r * 0.35, -2, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (e.state === "telegraph") {
      ctx.strokeStyle = "rgba(226, 90, 74, 0.75)";
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.aimX, e.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(240, 180, 90, 0.85)";
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 6 + (1 - e.tel / e.telegraphMax) * 8, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = "#102028";
    ctx.fillRect(e.x - 10, e.y - e.r - 8, 20, 3);
    ctx.fillStyle = "#e07a3a";
    ctx.fillRect(e.x - 10, e.y - e.r - 8, 20 * (e.hp / e.maxHp), 3);
  }

  function drawWorld() {
    var i;
    var ox = shake ? rand(-shake, shake) : 0;
    var oy = shake ? rand(-shake, shake) : 0;
    ctx.save();
    ctx.translate(originX + ox * scale, originY + oy * scale);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#07141a";
    ctx.fillRect(0, 0, W, H);
    for (i = 0; i < floors.length; i += 1) drawBrick(floors[i].x, floors[i].y, floors[i].kind);
    for (i = 0; i < waters.length; i += 1) drawWater(waters[i]);
    drawArchedBridges();
    drawHangingLanterns();
    for (i = 0; i < puddles.length; i += 1) {
      ctx.fillStyle = "rgba(120, 180, 190, 0.16)";
      ctx.beginPath();
      ctx.ellipse(puddles[i].x, puddles[i].y, puddles[i].rx, puddles[i].ry, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(240, 180, 90, 0.1)";
      ctx.beginPath();
      ctx.ellipse(puddles[i].x + 4, puddles[i].y - 1, puddles[i].rx * 0.35, puddles[i].ry * 0.35, 0, 0, TAU);
      ctx.fill();
    }
    for (i = 0; i < ripples.length; i += 1) {
      ctx.strokeStyle = "rgba(180, 220, 230, " + ripples[i].life + ")";
      ctx.beginPath();
      ctx.ellipse(ripples[i].x, ripples[i].y, ripples[i].r, ripples[i].r * 0.45, 0, 0, TAU);
      ctx.stroke();
    }
    drawWalls();
    for (i = 0; i < covers.length; i += 1) drawCover(covers[i]);
    drawLamp();
    for (i = 0; i < pickups.length; i += 1) {
      ctx.fillStyle = "#8fbf7a";
      ctx.beginPath();
      ctx.arc(pickups[i].x, pickups[i].y, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f3e6c8";
      ctx.fillRect(pickups[i].x - 3, pickups[i].y - 8, 6, 4);
    }
    for (i = 0; i < enemies.length; i += 1) {
      if (enemies[i].alive) drawEnemy(enemies[i]);
    }
    if (player) drawPlayer();
    for (i = 0; i < bolts.length; i += 1) {
      ctx.strokeStyle = bolts[i].from === "player" ? "rgba(255, 226, 160, 0.55)" : "rgba(224, 122, 58, 0.5)";
      ctx.lineWidth = bolts[i].r;
      ctx.beginPath();
      ctx.moveTo(bolts[i].x, bolts[i].y);
      ctx.lineTo(bolts[i].x - bolts[i].vx * 0.03, bolts[i].y - bolts[i].vy * 0.03);
      ctx.stroke();
      ctx.fillStyle = bolts[i].from === "player" ? "#ffe2a0" : "#e07a3a";
      ctx.beginPath();
      ctx.arc(bolts[i].x, bolts[i].y, bolts[i].r, 0, TAU);
      ctx.fill();
    }
    for (i = 0; i < sparks.length; i += 1) {
      ctx.globalAlpha = clamp(sparks[i].life / sparks[i].max, 0, 1);
      ctx.fillStyle = sparks[i].color;
      ctx.fillRect(sparks[i].x, sparks[i].y, sparks[i].size, sparks[i].size);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = "rgba(198, 226, 236, 0.42)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (i = 0; i < rain.length; i += 1) {
      ctx.moveTo(rain[i].x, rain[i].y);
      ctx.lineTo(rain[i].x + rain[i].drift * 0.03, rain[i].y + rain[i].len);
    }
    ctx.stroke();
    if (mode === "play" || mode === "pause") {
      ctx.strokeStyle = "rgba(243, 230, 200, 0.85)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 8, 0, TAU);
      ctx.moveTo(mouse.x - 12, mouse.y);
      ctx.lineTo(mouse.x - 4, mouse.y);
      ctx.moveTo(mouse.x + 4, mouse.y);
      ctx.lineTo(mouse.x + 12, mouse.y);
      ctx.moveTo(mouse.x, mouse.y - 12);
      ctx.lineTo(mouse.x, mouse.y - 4);
      ctx.moveTo(mouse.x, mouse.y + 4);
      ctx.lineTo(mouse.x, mouse.y + 12);
      ctx.stroke();
    }
    ctx.restore();
    if (hurtFlash > 0) {
      ctx.fillStyle = "rgba(226, 90, 74, " + hurtFlash * 0.22 + ")";
      ctx.fillRect(originX, originY, W * scale, H * scale);
    }
    ctx.fillStyle = "rgba(4, 12, 16, 0.18)";
    ctx.fillRect(0, 0, viewW, 18);
    ctx.fillRect(0, viewH - 18, viewW, 18);
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(1, rect.width);
    viewH = Math.max(1, rect.height);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(viewW / W, viewH / H);
    originX = (viewW - W * scale) * 0.5;
    originY = (viewH - H * scale) * 0.5;
  }

  function loop(ts) {
    var dt;
    if (!lastTs) lastTs = ts;
    dt = clamp((ts - lastTs) / 1000, 0, 0.05);
    lastTs = ts;
    update(dt);
    drawWorld();
    requestAnimationFrame(loop);
  }

  function onPad(ev) {
    var rect = movePad.getBoundingClientRect();
    var cx = rect.left + rect.width * 0.5;
    var cy = rect.top + rect.height * 0.5;
    var dx = (ev.clientX - cx) / (rect.width * 0.42);
    var dy = (ev.clientY - cy) / (rect.height * 0.42);
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    stick.active = true;
    stick.x = dx;
    stick.y = dy;
    updateKnob();
  }

  function bind() {
    btnStart.addEventListener("click", startRun);
    btnPause.addEventListener("click", function () {
      setPaused(true);
    });
    btnResume.addEventListener("click", function () {
      setPaused(false);
    });
    btnRestartPause.addEventListener("click", startRun);
    btnTitlePause.addEventListener("click", goTitle);
    btnAgain.addEventListener("click", startRun);
    btnTitle.addEventListener("click", goTitle);
    btnMute.addEventListener("click", function () {
      muted = !muted;
      btnMute.textContent = muted ? "静音 Muted" : "声音 Sound";
    });

    window.addEventListener("keydown", function (ev) {
      keys[ev.code] = true;
      if (ev.code === "KeyP" || ev.code === "Escape") {
        if (mode === "play") setPaused(true);
        else if (mode === "pause") setPaused(false);
      }
      if ((ev.code === "KeyR") && (mode === "result" || mode === "title")) startRun();
      if (mode !== "play") return;
      if (ev.code === "ShiftLeft" || ev.code === "ShiftRight") {
        var mv = readMove();
        tryDash(mv.x, mv.y);
      }
      if (ev.code === "KeyE") {
        if (player.covering) leaveCover();
        else enterCover();
      }
    });
    window.addEventListener("keyup", function (ev) {
      keys[ev.code] = false;
    });
    window.addEventListener("blur", function () {
      if (mode === "play") setPaused(true);
    });
    window.addEventListener("resize", resize);

    canvas.addEventListener("pointermove", function (ev) {
      var p = canvasToWorld(ev.clientX, ev.clientY);
      mouse.x = p.x;
      mouse.y = p.y;
      mouse.inside = true;
      if (ev.pointerType !== "mouse") touchAim = true;
    });
    canvas.addEventListener("pointerdown", function (ev) {
      var p;
      if (ev.pointerType !== "mouse") {
        enableTouch();
        if (ev.clientX < window.innerWidth * 0.38) return;
        aimPid = ev.pointerId;
        touchAim = true;
      }
      p = canvasToWorld(ev.clientX, ev.clientY);
      mouse.x = p.x;
      mouse.y = p.y;
      mouse.inside = true;
      mouse.down = true;
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener("pointerup", function (ev) {
      if (aimPid === null || ev.pointerId === aimPid || ev.pointerType === "mouse") {
        mouse.down = false;
        aimPid = null;
      }
    });
    canvas.addEventListener("pointerleave", function () {
      mouse.inside = false;
    });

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

    fireBtn.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      enableTouch();
      touchFire = true;
      fireBtn.classList.add("is-held");
    });
    fireBtn.addEventListener("pointerup", function () {
      touchFire = false;
      fireBtn.classList.remove("is-held");
    });
    fireBtn.addEventListener("pointercancel", function () {
      touchFire = false;
      fireBtn.classList.remove("is-held");
    });
    btnDash.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      enableTouch();
      btnDash.classList.add("is-held");
      if (mode === "play") {
        var mv = readMove();
        tryDash(mv.x, mv.y);
      }
    });
    btnDash.addEventListener("pointerup", function () {
      btnDash.classList.remove("is-held");
    });
    btnCover.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      enableTouch();
      btnCover.classList.add("is-held");
      if (mode === "play") {
        if (player.covering) leaveCover();
        else enterCover();
      }
    });
    btnCover.addEventListener("pointerup", function () {
      btnCover.classList.remove("is-held");
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) enableTouch();
    if ((navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window) enableTouch();
    if (window.matchMedia && window.matchMedia("(max-width: 820px)").matches) enableTouch();
  }

  parseMap();
  makeRain();
  refreshBestLine();
  resetAttract();
  bind();
  resize();
  canvas.focus();
  requestAnimationFrame(loop);
})();
