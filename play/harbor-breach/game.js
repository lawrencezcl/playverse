(function () {
  "use strict";

  var canvas = document.getElementById("view");
  var ctx = canvas.getContext("2d", { alpha: false });
  var hud = document.getElementById("hud");
  var titleEl = document.getElementById("title");
  var pauseEl = document.getElementById("pause");
  var resultEl = document.getElementById("result");
  var touchEl = document.getElementById("touch");
  var hpMeter = document.getElementById("hpMeter");
  var ammoMeter = document.getElementById("ammoMeter");
  var hpValue = document.getElementById("hpValue");
  var ammoValue = document.getElementById("ammoValue");
  var scoreValue = document.getElementById("scoreValue");
  var targetValue = document.getElementById("targetValue");
  var timeValue = document.getElementById("timeValue");
  var resultTitle = document.getElementById("resultTitle");
  var resultText = document.getElementById("resultText");
  var resultScore = document.getElementById("resultScore");
  var muteBtn = document.getElementById("muteBtn");
  var movePad = document.getElementById("movePad");
  var moveKnob = document.getElementById("moveKnob");
  var fireBtn = document.getElementById("fireBtn");

  var W = 1280;
  var H = 720;
  var dpr = 1;
  var NEAR = 0.18;
  var FOV = 1.02;
  var EYE = 1.62;
  var ROUND_TIME = 180;
  var QUOTA = 8;
  var SCORE_TARGET = 1500;
  var MAX_AMMO = 6;
  var MAX_HP = 100;

  var keys = Object.create(null);
  var mouseDown = false;
  var lookDrag = false;
  var pointerLocked = false;
  var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  var lookTouchId = null;
  var lastLookX = 0;
  var lastLookY = 0;
  var padTouchId = null;
  var padDX = 0;
  var padDZ = 0;
  var fireHeld = false;

  var audioCtx = null;
  var muted = true;
  var masterGain = null;

  var state = "title";
  var lastTs = 0;
  var timeLeft = ROUND_TIME;
  var score = 0;
  var shake = 0;
  var hurtFlash = 0;
  var muzzle = 0;
  var attractYaw = 0.4;

  var cam = { x: 0, y: EYE, z: -22, yaw: 0, pitch: 0 };
  var player = {
    x: 0,
    z: -22,
    yaw: 0,
    pitch: 0,
    hp: MAX_HP,
    ammo: MAX_AMMO,
    ammoWait: 0,
    fireWait: 0,
    invuln: 0
  };

  var boxes = [];
  var lanterns = [];
  var drones = [];
  var rockets = [];
  var shots = [];
  var debris = [];
  var sparks = [];
  var pickups = [];
  var walkers = [];
  var faces = [];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist2(ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return dx * dx + dz * dz;
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function show(el, on) {
    if (on) el.classList.remove("hidden");
    else el.classList.add("hidden");
  }

  function ensureAudio() {
    if (audioCtx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.18;
    masterGain.connect(audioCtx.destination);
  }

  function setMuted(next) {
    muted = next;
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.18;
    muteBtn.textContent = muted ? "静音 Muted" : "声音 Sound";
  }

  function beep(freq, dur, type, vol, slide) {
    if (!audioCtx || muted) return;
    var t = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol) {
    if (!audioCtx || muted) return;
    var n = Math.floor(audioCtx.sampleRate * dur);
    var buf = audioCtx.createBuffer(1, n, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = audioCtx.createBufferSource();
    var g = audioCtx.createGain();
    src.buffer = buf;
    g.gain.value = vol || 0.25;
    src.connect(g);
    g.connect(masterGain);
    src.start();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addBox(spec) {
    var box = {
      x: spec.x,
      y: spec.y,
      z: spec.z,
      w: spec.w,
      h: spec.h,
      d: spec.d,
      r: spec.r,
      g: spec.g,
      b: spec.b,
      kind: spec.kind,
      hp: spec.hp || 0,
      maxHp: spec.hp || 0,
      target: !!spec.target,
      solid: spec.solid !== false,
      alive: true,
      hurt: 0,
      score: spec.score || 0
    };
    boxes.push(box);
    return box;
  }

  function addLantern(x, y, z) {
    lanterns.push({ x: x, y: y, z: z, phase: Math.random() * 6.28 });
    addBox({
      x: x,
      y: y * 0.5,
      z: z,
      w: 0.12,
      h: y,
      d: 0.12,
      r: 62,
      g: 42,
      b: 28,
      kind: "post",
      hp: 18,
      solid: true,
      score: 8
    });
    addBox({
      x: x,
      y: y + 0.18,
      z: z,
      w: 0.28,
      h: 0.36,
      d: 0.28,
      r: 255,
      g: 168,
      b: 72,
      kind: "lantern",
      hp: 8,
      solid: false,
      score: 12
    });
  }

  function buildHarbor() {
    boxes = [];
    lanterns = [];
    drones = [];
    rockets = [];
    shots = [];
    debris = [];
    sparks = [];
    pickups = [];
    walkers = [];

    addBox({ x: 0, y: -0.2, z: -17, w: 74, h: 0.4, d: 22, r: 58, g: 52, b: 46, kind: "ground", solid: false });
    addBox({ x: 0, y: -0.2, z: 21, w: 74, h: 0.4, d: 22, r: 54, g: 50, b: 44, kind: "ground", solid: false });
    addBox({ x: 0, y: -0.55, z: 2, w: 74, h: 0.3, d: 16.4, r: 12, g: 38, b: 52, kind: "water", solid: false });

    addBox({ x: 0, y: 0.55, z: -6.3, w: 74, h: 1.1, d: 1.1, r: 92, g: 96, b: 102, kind: "seawall", solid: true });
    addBox({ x: 0, y: 0.55, z: 10.3, w: 74, h: 1.1, d: 1.1, r: 92, g: 96, b: 102, kind: "seawall", solid: true });
    addBox({ x: -36.4, y: 0.7, z: 2, w: 1.2, h: 1.4, d: 18, r: 88, g: 92, b: 98, kind: "seawall", solid: true });
    addBox({ x: 36.4, y: 0.7, z: 2, w: 1.2, h: 1.4, d: 18, r: 88, g: 92, b: 98, kind: "seawall", solid: true });

    addBox({ x: 0, y: 0.12, z: 2, w: 4.4, h: 0.28, d: 16.6, r: 110, g: 108, b: 104, kind: "bridge", solid: false });

    var piers = [
      { x: -22, z: 1.2, d: 13.2 },
      { x: -11, z: 2.1, d: 14.4 },
      { x: 11, z: 2.1, d: 14.4 },
      { x: 22, z: 1.2, d: 13.2 }
    ];
    for (var i = 0; i < piers.length; i++) {
      addBox({
        x: piers[i].x,
        y: 0.18,
        z: piers[i].z,
        w: 3.6,
        h: 0.36,
        d: piers[i].d,
        r: 118,
        g: 78,
        b: 46,
        kind: "pier",
        hp: 36,
        target: true,
        solid: false,
        score: 90
      });
    }

    var warehouses = [
      { x: -26, z: 18.5, w: 9, h: 6.2, d: 8 },
      { x: -13, z: 20, w: 8.4, h: 5.6, d: 7.4 },
      { x: 0, z: 19, w: 10, h: 6.8, d: 8.6 },
      { x: 13.5, z: 20, w: 8.4, h: 5.6, d: 7.4 },
      { x: 26, z: 18.5, w: 9, h: 6.2, d: 8 },
      { x: -22, z: -20, w: 9.2, h: 5.8, d: 7.6 },
      { x: 0, z: -21.5, w: 10.4, h: 6.4, d: 8 },
      { x: 22, z: -20, w: 9.2, h: 5.8, d: 7.6 }
    ];
    for (i = 0; i < warehouses.length; i++) {
      var wh = warehouses[i];
      addBox({
        x: wh.x,
        y: wh.h * 0.5,
        z: wh.z,
        w: wh.w,
        h: wh.h,
        d: wh.d,
        r: 128,
        g: 78,
        b: 48,
        kind: "warehouse",
        hp: 50,
        target: true,
        solid: true,
        score: 220
      });
      addBox({
        x: wh.x,
        y: wh.h + 0.28,
        z: wh.z,
        w: wh.w + 0.5,
        h: 0.5,
        d: wh.d + 0.5,
        r: 48,
        g: 36,
        b: 30,
        kind: "roof",
        hp: 20,
        solid: false,
        score: 20
      });
    }

    var boats = [
      { x: -22, z: 6.4 },
      { x: -11, z: 7.2 },
      { x: 11, z: 7.2 },
      { x: 22, z: 6.4 },
      { x: -6.5, z: 3.2 },
      { x: 6.5, z: 4.1 }
    ];
    for (i = 0; i < boats.length; i++) {
      addBox({
        x: boats[i].x,
        y: 0.55,
        z: boats[i].z,
        w: 2.2,
        h: 0.9,
        d: 5.4,
        r: 70,
        g: 48,
        b: 36,
        kind: "boat",
        hp: 28,
        solid: true,
        score: 45
      });
      addBox({
        x: boats[i].x,
        y: 1.35,
        z: boats[i].z - 0.4,
        w: 1.3,
        h: 0.7,
        d: 1.8,
        r: 86,
        g: 62,
        b: 40,
        kind: "cabin",
        hp: 12,
        solid: false,
        score: 10
      });
    }

    var crates = [
      [-30, -12], [-8, -12], [8, -11], [29, -13],
      [-28, 14], [-7, 14.5], [7, 14], [28, 13.5],
      [-18, -8.2], [18, -8.2]
    ];
    for (i = 0; i < crates.length; i++) {
      addBox({
        x: crates[i][0],
        y: 0.45,
        z: crates[i][1],
        w: 0.9,
        h: 0.9,
        d: 0.9,
        r: 132,
        g: 92,
        b: 48,
        kind: "crate",
        hp: 16,
        solid: true,
        score: 16
      });
    }

    var posts = [
      [-30, -8], [-16, -8], [-4, -8], [4, -8], [16, -8], [30, -8],
      [-30, 12], [-16, 12], [4, 12], [16, 12], [30, 12],
      [-2.6, -4], [2.6, -4], [-2.6, 6], [2.6, 6],
      [-22, 4], [-11, 5], [11, 5], [22, 4]
    ];
    for (i = 0; i < posts.length; i++) addLantern(posts[i][0], 2.5, posts[i][1]);

    var droneSpots = [
      [-18, 4.2, 8], [0, 5.1, 4], [18, 4.4, 7],
      [-10, 4.8, 16], [12, 5.0, 17]
    ];
    for (i = 0; i < droneSpots.length; i++) {
      drones.push({
        x: droneSpots[i][0],
        y: droneSpots[i][1],
        z: droneSpots[i][2],
        hx: droneSpots[i][0],
        hz: droneSpots[i][2],
        hp: 26,
        cool: rand(1.15, 2.0),
        phase: Math.random() * 6.28,
        alive: true,
        hurt: 0
      });
    }

    var gifts = [
      [-14, -14, "ammo"], [14, -14, "hp"], [-20, 15, "ammo"], [20, 15, "hp"], [0, 13.2, "ammo"]
    ];
    for (i = 0; i < gifts.length; i++) {
      pickups.push({
        x: gifts[i][0],
        y: 0.7,
        z: gifts[i][1],
        kind: gifts[i][2],
        alive: true,
        phase: Math.random() * 6.28
      });
    }

    walkers = [
      { minX: -35, maxX: 35, minZ: -27, maxZ: -6.9 },
      { minX: -35, maxX: 35, minZ: 10.9, maxZ: 31 },
      { minX: -2.1, maxX: 2.1, minZ: -6.9, maxZ: 10.9 },
      { minX: -23.7, maxX: -20.3, minZ: -6.9, maxZ: 7.6 },
      { minX: -12.7, maxX: -9.3, minZ: -6.9, maxZ: 9.1 },
      { minX: 9.3, maxX: 12.7, minZ: -6.9, maxZ: 9.1 },
      { minX: 20.3, maxX: 23.7, minZ: -6.9, maxZ: 7.6 }
    ];
  }

  function remainingTargets() {
    var n = 0;
    for (var i = 0; i < boxes.length; i++) {
      if (boxes[i].alive && boxes[i].target) n++;
    }
    return n;
  }

  function destroyedTargets() {
    var n = 0;
    for (var i = 0; i < boxes.length; i++) {
      if (!boxes[i].alive && boxes[i].target) n++;
    }
    return n;
  }

  function resetRound() {
    buildHarbor();
    player.x = 0;
    player.z = -16.5;
    player.yaw = 0;
    player.pitch = 0.02;
    player.hp = MAX_HP;
    player.ammo = MAX_AMMO;
    player.ammoWait = 0;
    player.fireWait = 0;
    player.invuln = 2.2;
    player.regenWait = 0;
    cam.x = player.x;
    cam.y = EYE;
    cam.z = player.z;
    cam.yaw = player.yaw;
    cam.pitch = player.pitch;
    score = 0;
    timeLeft = ROUND_TIME;
    shake = 0;
    hurtFlash = 0;
    muzzle = 0;
    updateHud();
  }

  function formatTime(t) {
    t = Math.max(0, Math.ceil(t));
    var m = Math.floor(t / 60);
    var s = t % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function fillLevel(ratio) {
    return String(clamp(Math.round(ratio * 10), 0, 10));
  }

  function updateHud() {
    hpValue.textContent = String(Math.max(0, Math.ceil(player.hp)));
    ammoValue.textContent = String(player.ammo);
    scoreValue.textContent = String(score);
    targetValue.textContent = String(Math.max(0, QUOTA - destroyedTargets()));
    timeValue.textContent = formatTime(timeLeft);
    hpMeter.setAttribute("data-fill", fillLevel(player.hp / MAX_HP));
    ammoMeter.setAttribute("data-fill", fillLevel(player.ammo / MAX_AMMO));
  }

  function onWalkable(x, z) {
    for (var i = 0; i < walkers.length; i++) {
      var w = walkers[i];
      if (w.dead) continue;
      if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return true;
    }
    return false;
  }

  function pointInSolid(x, y, z) {
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive || !b.solid) continue;
      if (Math.abs(x - b.x) <= b.w * 0.5 && Math.abs(y - b.y) <= b.h * 0.5 && Math.abs(z - b.z) <= b.d * 0.5) {
        return b;
      }
    }
    return null;
  }

  function hitsSolid(x, z, radius) {
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive || !b.solid) continue;
      var hx = b.w * 0.5 + radius;
      var hz = b.d * 0.5 + radius;
      if (Math.abs(x - b.x) < hx && Math.abs(z - b.z) < hz) return true;
    }
    return false;
  }

  function tryMove(nx, nz) {
    var r = 0.42;
    if (onWalkable(nx, player.z) && !hitsSolid(nx, player.z, r)) player.x = nx;
    if (onWalkable(player.x, nz) && !hitsSolid(player.x, nz, r)) player.z = nz;
  }

  function spawnDebris(box, power) {
    var count = box.kind === "warehouse" ? 16 : box.kind === "pier" ? 10 : 7;
    count = Math.min(count, 18);
    for (var i = 0; i < count; i++) {
      if (debris.length > 90) debris.shift();
      debris.push({
        x: box.x + rand(-box.w * 0.4, box.w * 0.4),
        y: box.y + rand(-box.h * 0.3, box.h * 0.4),
        z: box.z + rand(-box.d * 0.4, box.d * 0.4),
        vx: rand(-power, power),
        vy: rand(2.2, power + 2),
        vz: rand(-power, power),
        s: rand(0.18, box.kind === "warehouse" ? 0.55 : 0.34),
        r: box.r,
        g: box.g,
        b: box.b,
        life: rand(2.2, 4.2),
        spin: rand(-6, 6)
      });
    }
    for (i = 0; i < 10; i++) {
      sparks.push({
        x: box.x,
        y: box.y,
        z: box.z,
        vx: rand(-6, 6),
        vy: rand(1, 7),
        vz: rand(-6, 6),
        life: rand(0.25, 0.7)
      });
    }
  }

  function destroyBox(box) {
    if (!box.alive) return;
    box.alive = false;
    score += box.score;
    if (box.kind === "pier") {
      for (var w = 0; w < walkers.length; w++) {
        var walk = walkers[w];
        if (Math.abs((walk.minX + walk.maxX) * 0.5 - box.x) < 0.4 && walk.minZ < 0) walk.dead = true;
      }
    }
    spawnDebris(box, box.kind === "warehouse" ? 7 : 4.5);
    shake = Math.min(1.1, shake + (box.kind === "warehouse" ? 0.55 : 0.22));
    noiseBurst(0.28, 0.28);
    beep(90, 0.22, "sawtooth", 0.16, 40);
    if (box.kind === "warehouse") {
      for (var i = 0; i < boxes.length; i++) {
        var roof = boxes[i];
        if (roof.alive && roof.kind === "roof" && Math.abs(roof.x - box.x) < 0.2 && Math.abs(roof.z - box.z) < 0.2) {
          roof.alive = false;
          spawnDebris(roof, 5);
        }
      }
    }
  }

  function damageBox(box, dmg) {
    if (!box.alive || box.hp <= 0) return;
    box.hp -= dmg;
    box.hurt = 0.18;
    if (box.hp <= 0) destroyBox(box);
  }

  function explode(x, y, z, radius, dmg) {
    var r2 = radius * radius;
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive || b.hp <= 0) continue;
      var dx = b.x - x;
      var dy = b.y - y;
      var dz = b.z - z;
      var dsq = dx * dx + dy * dy + dz * dz;
      if (dsq < r2) {
        var fall = 1 - Math.sqrt(dsq) / radius;
        damageBox(b, dmg * (0.35 + 0.65 * fall));
      }
    }
    for (i = 0; i < drones.length; i++) {
      var d = drones[i];
      if (!d.alive) continue;
      var ddx = d.x - x;
      var ddy = d.y - y;
      var ddz = d.z - z;
      var dd = ddx * ddx + ddy * ddy + ddz * ddz;
      if (dd < r2) {
        d.hp -= dmg * (0.5 + 0.5 * (1 - Math.sqrt(dd) / radius));
        d.hurt = 0.2;
        if (d.hp <= 0) {
          d.alive = false;
          score += 70;
          spawnDebris({ x: d.x, y: d.y, z: d.z, w: 1.2, h: 0.6, d: 1.2, r: 180, g: 90, b: 40, kind: "drone" }, 5);
          beep(240, 0.16, "triangle", 0.14, 80);
        }
      }
    }
    var pd = dist2(player.x, player.z, x, z);
    if (pd < 6.25 && player.invuln <= 0) {
      player.hp -= 6;
      player.regenWait = 0;
      hurtFlash = 0.35;
    }
    for (i = 0; i < 14; i++) {
      sparks.push({
        x: x,
        y: y,
        z: z,
        vx: rand(-8, 8),
        vy: rand(1, 9),
        vz: rand(-8, 8),
        life: rand(0.3, 0.8)
      });
    }
    shake = Math.min(1.2, shake + 0.4);
    noiseBurst(0.32, 0.32);
    beep(70, 0.28, "sawtooth", 0.18, 36);
  }

  function fireRocket() {
    if (state !== "play") return;
    if (player.fireWait > 0 || player.ammo <= 0) {
      if (player.ammo <= 0 && player.fireWait <= 0) beep(140, 0.08, "square", 0.08);
      return;
    }
    player.ammo -= 1;
    player.fireWait = 0.26;
    muzzle = 0.12;
    var cy = Math.cos(player.yaw);
    var sy = Math.sin(player.yaw);
    var cp = Math.cos(player.pitch);
    var sp = Math.sin(player.pitch);
    var dirX = sy * cp;
    var dirY = sp;
    var dirZ = cy * cp;
    rockets.push({
      x: player.x + dirX * 0.8,
      y: EYE - 0.12 + dirY * 0.8,
      z: player.z + dirZ * 0.8,
      vx: dirX * 46,
      vy: dirY * 46,
      vz: dirZ * 46,
      life: 2.1
    });
    beep(420, 0.12, "square", 0.12, 180);
    updateHud();
  }

  function rayHitBox(ox, oy, oz, dx, dy, dz, maxT) {
    var best = maxT;
    var hit = null;
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive) continue;
      if (b.kind === "ground" || b.kind === "water" || b.kind === "seawall" || b.kind === "bridge") continue;
      var minX = b.x - b.w * 0.5;
      var maxX = b.x + b.w * 0.5;
      var minY = b.y - b.h * 0.5;
      var maxY = b.y + b.h * 0.5;
      var minZ = b.z - b.d * 0.5;
      var maxZ = b.z + b.d * 0.5;
      var tmin = 0;
      var tmax = best;
      var axes = [
        [ox, dx, minX, maxX],
        [oy, dy, minY, maxY],
        [oz, dz, minZ, maxZ]
      ];
      var miss = false;
      for (var a = 0; a < 3; a++) {
        var o = axes[a][0];
        var d = axes[a][1];
        var mn = axes[a][2];
        var mx = axes[a][3];
        if (Math.abs(d) < 1e-8) {
          if (o < mn || o > mx) {
            miss = true;
            break;
          }
        } else {
          var t1 = (mn - o) / d;
          var t2 = (mx - o) / d;
          if (t1 > t2) {
            var tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) {
            miss = true;
            break;
          }
        }
      }
      if (!miss && tmin >= 0 && tmin < best) {
        best = tmin;
        hit = b;
      }
    }
    return hit ? { t: best, box: hit } : null;
  }

  function updateRockets(dt) {
    for (var i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i];
      r.life -= dt;
      r.vy -= 3.6 * dt;
      var nx = r.x + r.vx * dt;
      var ny = r.y + r.vy * dt;
      var nz = r.z + r.vz * dt;
      var speed = Math.sqrt(r.vx * r.vx + r.vy * r.vy + r.vz * r.vz) || 1;
      var hit = rayHitBox(r.x, r.y, r.z, r.vx / speed, r.vy / speed, r.vz / speed, speed * dt + 0.2);
      var droneHit = null;
      for (var j = 0; j < drones.length; j++) {
        var d = drones[j];
        if (!d.alive) continue;
        var mx = (r.x + nx) * 0.5;
        var my = (r.y + ny) * 0.5;
        var mz = (r.z + nz) * 0.5;
        if (
          (dist2(nx, nz, d.x, d.z) < 1.35 && Math.abs(ny - d.y) < 1.05) ||
          (dist2(mx, mz, d.x, d.z) < 1.35 && Math.abs(my - d.y) < 1.05) ||
          (dist2(r.x, r.z, d.x, d.z) < 1.35 && Math.abs(r.y - d.y) < 1.05)
        ) {
          droneHit = d;
        }
      }
      if (hit || droneHit || ny < 0.05 || r.life <= 0) {
        explode(nx, Math.max(0.3, ny), nz, 5.4, 42);
        rockets.splice(i, 1);
      } else {
        r.x = nx;
        r.y = ny;
        r.z = nz;
      }
    }
  }

  function updateShots(dt) {
    for (var i = shots.length - 1; i >= 0; i--) {
      var s = shots[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      var hitWorld = pointInSolid(s.x, s.y, s.z);
      if (s.life <= 0 || s.y < 0.05 || hitWorld) {
        shots.splice(i, 1);
        continue;
      }
      if (dist2(s.x, s.z, player.x, player.z) < 1.05 && Math.abs(s.y - EYE) < 1.25) {
        if (player.invuln <= 0) {
          player.hp -= 4;
          player.invuln = 0.95;
          player.regenWait = 0;
          hurtFlash = 0.4;
          beep(160, 0.12, "sawtooth", 0.14, 70);
        }
        shots.splice(i, 1);
      }
    }
  }

  function updateDrones(dt) {
    var shooter = -1;
    var best = 999;
    for (var s = 0; s < drones.length; s++) {
      if (!drones[s].alive) continue;
      var sd = Math.sqrt(dist2(player.x, player.z, drones[s].x, drones[s].z));
      if (sd < best) {
        best = sd;
        shooter = s;
      }
    }
    for (var i = 0; i < drones.length; i++) {
      var d = drones[i];
      if (!d.alive) continue;
      d.phase += dt;
      d.hurt = Math.max(0, d.hurt - dt);
      var dx = player.x - d.x;
      var dz = player.z - d.z;
      var dist = Math.sqrt(dx * dx + dz * dz) || 1;
      var see = dist < 22;
      if (see && dist > 7) {
        d.x += (dx / dist) * 2.2 * dt;
        d.z += (dz / dist) * 2.2 * dt;
      } else if (!see) {
        d.x = lerp(d.x, d.hx + Math.sin(d.phase * 0.9) * 3.2, 1.2 * dt);
        d.z = lerp(d.z, d.hz + Math.cos(d.phase * 0.75) * 3.2, 1.2 * dt);
      }
      d.y = 4.3 + Math.sin(d.phase * 2.6) * 0.35;
      d.cool -= dt;
      if (i === shooter && see && dist < 20 && dist > 5 && d.cool <= 0) {
        d.cool = rand(1.8, 2.5);
        var aimY = EYE - 0.2;
        var vx = player.x - d.x + rand(-1.4, 1.4);
        var vy = aimY - d.y + rand(-0.4, 0.4);
        var vz = player.z - d.z + rand(-1.4, 1.4);
        var len = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
        shots.push({
          x: d.x,
          y: d.y,
          z: d.z,
          vx: (vx / len) * 12.5,
          vy: (vy / len) * 12.5,
          vz: (vz / len) * 12.5,
          life: 2.4
        });
        beep(520, 0.07, "square", 0.06, 300);
      }
    }
  }

  function updateDebris(dt) {
    for (var i = debris.length - 1; i >= 0; i--) {
      var p = debris[i];
      p.life -= dt;
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.99;
      p.vz *= 0.99;
      if (p.y < p.s) {
        p.y = p.s;
        p.vy *= -0.28;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      if (p.life <= 0) debris.splice(i, 1);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.life -= dt;
      s.vy -= 8 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
  }

  function updatePickups(dt) {
    for (var i = 0; i < pickups.length; i++) {
      var p = pickups[i];
      if (!p.alive) continue;
      p.phase += dt * 2;
      if (dist2(player.x, player.z, p.x, p.z) < 1.4) {
        p.alive = false;
        if (p.kind === "ammo") player.ammo = Math.min(MAX_AMMO, player.ammo + 3);
        else player.hp = Math.min(MAX_HP, player.hp + 28);
        score += 20;
        beep(660, 0.12, "triangle", 0.12, 880);
        updateHud();
      }
    }
  }

  function checkEnd() {
    if (player.hp <= 0) {
      endRound(false, "港巡灯机击落了你。The harbor drones brought you down.");
      return;
    }
    if (destroyedTargets() >= QUOTA) {
      endRound(true, "茶仓与码头撕开缺口，澜港让出夜航道。The warehouses and piers split open. Lan Harbor yields a night passage.");
      return;
    }
    if (timeLeft <= 0) {
      if (score >= SCORE_TARGET) {
        endRound(true, "时限已到，你的破坏足以换取出海许可。Time is up, and the damage is enough to buy a way out.");
      } else {
        endRound(false, "潮水合拢，目标仍未完成。The tide closed before the quota or score target was met.");
      }
    }
  }

  function endRound(won, text) {
    state = won ? "win" : "lose";
    resultTitle.textContent = won ? "突围成功 · Harbor Open" : "突围失败 · Harbor Held";
    resultText.textContent = text;
    resultScore.textContent = String(score);
    show(resultEl, true);
    show(hud, false);
    show(touchEl, false);
    if (document.pointerLockElement) document.exitPointerLock();
    beep(won ? 520 : 140, 0.4, "triangle", 0.16, won ? 780 : 60);
  }

  function startGame() {
    ensureAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    setMuted(false);
    resetRound();
    state = "play";
    show(titleEl, false);
    show(pauseEl, false);
    show(resultEl, false);
    show(hud, true);
    if (coarse) show(touchEl, true);
    if (!coarse && canvas.requestPointerLock) canvas.requestPointerLock();
    beep(300, 0.1, "triangle", 0.1, 480);
  }

  function pauseGame() {
    if (state !== "play") return;
    state = "pause";
    show(pauseEl, true);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function resumeGame() {
    if (state !== "pause") return;
    state = "play";
    show(pauseEl, false);
    if (!coarse && canvas.requestPointerLock) canvas.requestPointerLock();
  }

  function updatePlay(dt) {
    var speed = 10.4;
    var ix = 0;
    var iz = 0;
    if (keys.KeyW || keys.ArrowUp) iz += 1;
    if (keys.KeyS || keys.ArrowDown) iz -= 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    ix += padDX;
    iz += padDZ;
    var mag = Math.sqrt(ix * ix + iz * iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }
    var cy = Math.cos(player.yaw);
    var sy = Math.sin(player.yaw);
    var mx = (sy * iz + cy * ix) * speed * dt;
    var mz = (cy * iz - sy * ix) * speed * dt;
    tryMove(player.x + mx, player.z + mz);

    player.fireWait = Math.max(0, player.fireWait - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    player.ammoWait += dt;
    if (player.ammo < MAX_AMMO && player.ammoWait >= 2.4) {
      player.ammoWait = 0;
      player.ammo += 1;
    }
    player.regenWait = (player.regenWait || 0) + dt;
    if (player.regenWait > 4.5 && player.hp < MAX_HP) {
      player.hp = Math.min(MAX_HP, player.hp + 6 * dt);
    }
    if (mouseDown || fireHeld || keys.Space) fireRocket();

    timeLeft -= dt;
    cam.x = player.x;
    cam.z = player.z;
    cam.y = EYE;
    cam.yaw = player.yaw;
    cam.pitch = player.pitch;

    updateRockets(dt);
    updateShots(dt);
    updateDrones(dt);
    updateDebris(dt);
    updatePickups(dt);
    for (var i = 0; i < boxes.length; i++) boxes[i].hurt = Math.max(0, boxes[i].hurt - dt);
    shake = Math.max(0, shake - dt * 1.8);
    hurtFlash = Math.max(0, hurtFlash - dt);
    muzzle = Math.max(0, muzzle - dt);
    updateHud();
    checkEnd();
  }

  function worldToCam(x, y, z) {
    var dx = x - cam.x;
    var dy = y - cam.y;
    var dz = z - cam.z;
    var cy = Math.cos(cam.yaw);
    var sy = Math.sin(cam.yaw);
    var x1 = dx * cy - dz * sy;
    var z1 = dx * sy + dz * cy;
    var cp = Math.cos(cam.pitch);
    var sp = Math.sin(cam.pitch);
    return {
      x: x1,
      y: dy * cp - z1 * sp,
      z: dy * sp + z1 * cp
    };
  }

  function clipNear(poly) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i];
      var b = poly[(i + 1) % poly.length];
      var aIn = a.z >= NEAR;
      var bIn = b.z >= NEAR;
      if (aIn && bIn) out.push(b);
      else if (aIn && !bIn) out.push(intersectNear(a, b));
      else if (!aIn && bIn) {
        out.push(intersectNear(a, b));
        out.push(b);
      }
    }
    return out;
  }

  function intersectNear(a, b) {
    var t = (NEAR - a.z) / ((b.z - a.z) || 1e-6);
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: NEAR
    };
  }

  function project(p) {
    var f = (H * 0.5) / Math.tan(FOV * 0.5);
    return {
      x: W * 0.5 + (p.x * f) / p.z,
      y: H * 0.5 - (p.y * f) / p.z
    };
  }

  function lightAt(x, y, z, nx, ny, nz, baseR, baseG, baseB) {
    var moon = Math.max(0, nx * 0.15 + ny * 0.7 + nz * -0.2);
    var lr = 0.28 + moon * 0.16;
    var lg = 0.3 + moon * 0.18;
    var lb = 0.38 + moon * 0.22;
    for (var i = 0; i < lanterns.length; i++) {
      var L = lanterns[i];
      var dx = L.x - x;
      var dy = L.y + 0.2 - y;
      var dz = L.z - z;
      var dsq = dx * dx + dy * dy + dz * dz;
      if (dsq > 90) continue;
      var dist = Math.sqrt(dsq) || 1;
      var att = 1 / (1 + dsq * 0.08);
      var nd = Math.max(0, (nx * dx + ny * dy + nz * dz) / dist);
      var flicker = 0.86 + 0.14 * Math.sin(performance.now() * 0.006 + L.phase);
      lr += att * (0.35 + 0.65 * nd) * 1.15 * flicker;
      lg += att * (0.35 + 0.65 * nd) * 0.62 * flicker;
      lb += att * (0.35 + 0.65 * nd) * 0.22 * flicker;
    }
    return {
      r: clamp(Math.round(baseR * lr), 0, 255),
      g: clamp(Math.round(baseG * lg), 0, 255),
      b: clamp(Math.round(baseB * lb), 0, 255)
    };
  }

  function pushFace(verts, nx, ny, nz, box, fogBias) {
    var camVerts = [];
    var cx = 0;
    var cy = 0;
    var cz = 0;
    for (var i = 0; i < verts.length; i++) {
      var c = worldToCam(verts[i][0], verts[i][1], verts[i][2]);
      camVerts.push(c);
      cx += verts[i][0];
      cy += verts[i][1];
      cz += verts[i][2];
    }
    cx /= verts.length;
    cy /= verts.length;
    cz /= verts.length;
    var clipped = clipNear(camVerts);
    if (clipped.length < 3) return;
    var pts = [];
    var depth = 0;
    for (i = 0; i < clipped.length; i++) {
      var pr = project(clipped[i]);
      if (!isFinite(pr.x) || !isFinite(pr.y)) return;
      if (Math.abs(pr.x) > W * 6 || Math.abs(pr.y) > H * 6) return;
      pts.push(pr);
      depth += clipped[i].z;
    }
    depth /= clipped.length;
    if (depth > 78) return;
    var col = lightAt(cx, cy, cz, nx, ny, nz, box.r, box.g, box.b);
    if (box.hurt > 0) {
      col.r = clamp(col.r + 70, 0, 255);
      col.g = Math.max(0, col.g - 20);
    }
    var fog = clamp((depth - 18) / 55, 0, 0.72) + (fogBias || 0);
    col.r = Math.round(lerp(col.r, 10, fog));
    col.g = Math.round(lerp(col.g, 16, fog));
    col.b = Math.round(lerp(col.b, 28, fog));
    faces.push({ pts: pts, depth: depth, r: col.r, g: col.g, b: col.b });
  }

  function addBoxFaces(box) {
    if (!box.alive) return;
    var dx = box.x - cam.x;
    var dz = box.z - cam.z;
    if (dx * dx + dz * dz > 6400) return;
    var x0 = box.x - box.w * 0.5;
    var x1 = box.x + box.w * 0.5;
    var y0 = box.y - box.h * 0.5;
    var y1 = box.y + box.h * 0.5;
    var z0 = box.z - box.d * 0.5;
    var z1 = box.z + box.d * 0.5;
    var fogBias = box.kind === "water" ? 0.08 : 0;
    if (cam.x < x0) pushFace([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], -1, 0, 0, box, fogBias);
    if (cam.x > x1) pushFace([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 1, 0, 0, box, fogBias);
    if (cam.z < z0) pushFace([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0, 0, -1, box, fogBias);
    if (cam.z > z1) pushFace([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0, 0, 1, box, fogBias);
    if (cam.y < y1) pushFace([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], 0, 1, 0, box, fogBias);
    if (cam.y > y0 && box.kind !== "ground" && box.kind !== "water") {
      pushFace([[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]], 0, -1, 0, box, fogBias);
    }
  }

  function drawPoly(face) {
    var pts = face.pts;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = "rgb(" + face.r + "," + face.g + "," + face.b + ")";
    ctx.fill();
  }

  function drawBillboard(x, y, z, size, r, g, b, glow) {
    var c = worldToCam(x, y, z);
    if (c.z < NEAR) return;
    var p = project(c);
    var f = (H * 0.5) / Math.tan(FOV * 0.5);
    var s = Math.min(42, (size * f) / c.z);
    if (glow) {
      var glowR = Math.min(72, s * 2.4);
      var grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
      grd.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",0.85)");
      grd.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgb(" + r + "," + g + "," + b + ")";
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.5, s), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#070b16");
    g.addColorStop(0.45, "#142038");
    g.addColorStop(0.72, "#1b2a3a");
    g.addColorStop(1, "#0c1a22");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(230, 236, 255, 0.8)";
    ctx.beginPath();
    ctx.arc(W * 0.78, H * 0.16, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (var i = 0; i < 40; i++) {
      var sx = ((i * 97) % 1000) / 1000 * W;
      var sy = ((i * 53) % 400) / 400 * H * 0.42;
      ctx.fillRect(sx, sy, 1.4, 1.4);
    }
  }

  function drawWeapon() {
    var kick = muzzle * 18;
    var bx = W * 0.78;
    var by = H * 0.86 + kick;
    ctx.fillStyle = "#2a211c";
    ctx.beginPath();
    ctx.moveTo(bx - 18, H);
    ctx.lineTo(bx - 8, by);
    ctx.lineTo(bx + 54, by + 6);
    ctx.lineTo(bx + 70, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c45a22";
    ctx.fillRect(bx + 10, by - 28, 12, 34);
    ctx.fillStyle = "#ffb14a";
    ctx.beginPath();
    ctx.arc(bx + 16, by - 32, 8, 0, Math.PI * 2);
    ctx.fill();
    if (muzzle > 0) {
      ctx.fillStyle = "rgba(255, 190, 80, " + muzzle * 6 + ")";
      ctx.beginPath();
      ctx.arc(bx + 16, by - 40, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    var ox = 0;
    var oy = 0;
    if (shake > 0) {
      ox = (Math.random() - 0.5) * shake * 10;
      oy = (Math.random() - 0.5) * shake * 8;
    }
    ctx.save();
    ctx.translate(ox, oy);
    drawSky();
    faces.length = 0;
    for (var i = 0; i < boxes.length; i++) addBoxFaces(boxes[i]);
    for (i = 0; i < debris.length; i++) {
      var p = debris[i];
      addBoxFaces({
        alive: true,
        x: p.x,
        y: p.y,
        z: p.z,
        w: p.s,
        h: p.s,
        d: p.s,
        r: p.r,
        g: p.g,
        b: p.b,
        kind: "debris",
        hurt: 0
      });
    }
    for (i = 0; i < drones.length; i++) {
      var d = drones[i];
      if (!d.alive) continue;
      addBoxFaces({
        alive: true,
        x: d.x,
        y: d.y,
        z: d.z,
        w: 1.15,
        h: 0.38,
        d: 1.15,
        r: d.hurt > 0 ? 220 : 70,
        g: 78,
        b: 48,
        kind: "drone",
        hurt: d.hurt
      });
      addBoxFaces({
        alive: true,
        x: d.x,
        y: d.y + 0.28,
        z: d.z,
        w: 0.42,
        h: 0.28,
        d: 0.42,
        r: 255,
        g: 150,
        b: 60,
        kind: "droneLamp",
        hurt: 0
      });
    }
    faces.sort(function (a, b) {
      return b.depth - a.depth;
    });
    for (i = 0; i < faces.length; i++) drawPoly(faces[i]);

    for (i = 0; i < lanterns.length; i++) {
      var L = lanterns[i];
      drawBillboard(L.x, L.y + 0.2, L.z, 0.28, 255, 176, 80, true);
    }
    for (i = 0; i < pickups.length; i++) {
      var pk = pickups[i];
      if (!pk.alive) continue;
      var bob = Math.sin(pk.phase) * 0.12;
      if (pk.kind === "ammo") drawBillboard(pk.x, pk.y + bob, pk.z, 0.28, 255, 170, 70, true);
      else drawBillboard(pk.x, pk.y + bob, pk.z, 0.28, 120, 220, 160, true);
    }
    for (i = 0; i < rockets.length; i++) {
      drawBillboard(rockets[i].x, rockets[i].y, rockets[i].z, 0.16, 255, 190, 90, true);
    }
    for (i = 0; i < shots.length; i++) {
      drawBillboard(shots[i].x, shots[i].y, shots[i].z, 0.12, 255, 90, 60, true);
    }
    for (i = 0; i < sparks.length; i++) {
      drawBillboard(sparks[i].x, sparks[i].y, sparks[i].z, 0.08, 255, 200, 110, false);
    }

    if (state === "play" || state === "pause") drawWeapon();
    if (hurtFlash > 0) {
      ctx.fillStyle = "rgba(180, 20, 20, " + hurtFlash * 0.45 + ")";
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    ctx.restore();
  }

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (state === "title") {
      attractYaw += dt * 0.12;
      cam.x = Math.sin(attractYaw) * 8;
      cam.z = -8 + Math.cos(attractYaw) * 3;
      cam.y = 5.2;
      cam.yaw = Math.atan2(-cam.x, 10 - cam.z);
      cam.pitch = -0.18;
      updateDebris(dt);
    } else if (state === "play") {
      updatePlay(dt);
    }
    render();
    requestAnimationFrame(tick);
  }

  function setKnob(dx, dz) {
    moveKnob.className = "knob";
    if (dx === 0 && dz === 0) return;
    var ns = dz > 0.3 ? "n" : dz < -0.3 ? "s" : "";
    var ew = dx > 0.3 ? "e" : dx < -0.3 ? "w" : "";
    if (ns || ew) moveKnob.classList.add("k-" + ns + ew);
  }

  function onPad(ev) {
    var rect = movePad.getBoundingClientRect();
    var x = (ev.clientX - rect.left) / rect.width * 2 - 1;
    var y = (ev.clientY - rect.top) / rect.height * 2 - 1;
    padDX = clamp(x, -1, 1);
    padDZ = clamp(-y, -1, 1);
    setKnob(padDX, padDZ);
  }

  document.getElementById("startBtn").addEventListener("click", startGame);
  document.getElementById("resumeBtn").addEventListener("click", resumeGame);
  document.getElementById("restartBtn").addEventListener("click", startGame);
  muteBtn.addEventListener("click", function () {
    ensureAudio();
    setMuted(!muted);
  });

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "Space" || e.key === " ") e.preventDefault();
    if (e.key === " " || e.key === "Spacebar") keys.Space = true;
    if ((e.code === "Escape" || e.code === "KeyP") && state === "play") pauseGame();
    else if ((e.code === "Escape" || e.code === "KeyP") && state === "pause") resumeGame();
    if (e.code === "Space" || e.key === " ") fireRocket();
  });
  window.addEventListener("keyup", function (e) {
    keys[e.code] = false;
    if (e.key === " " || e.key === "Spacebar") keys.Space = false;
  });

  canvas.addEventListener("click", function () {
    if (state === "play" && !coarse && canvas.requestPointerLock) canvas.requestPointerLock();
  });
  document.addEventListener("pointerlockchange", function () {
    pointerLocked = document.pointerLockElement === canvas;
  });
  document.addEventListener("mousemove", function (e) {
    if (state !== "play") return;
    if (!coarse && !pointerLocked && !lookDrag) return;
    if (coarse) return;
    player.yaw += e.movementX * 0.0022;
    player.pitch = clamp(player.pitch - e.movementY * 0.0022, -1.2, 1.2);
  });
  canvas.addEventListener("mousedown", function (e) {
    if (e.button === 0) {
      mouseDown = true;
      lookDrag = true;
      fireRocket();
    }
  });
  window.addEventListener("mouseup", function () {
    mouseDown = false;
    lookDrag = false;
  });

  canvas.addEventListener("touchstart", function (e) {
    if (state !== "play" || !coarse) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.clientX > W * 0.38 && lookTouchId === null) {
        lookTouchId = t.identifier;
        lastLookX = t.clientX;
        lastLookY = t.clientY;
      }
    }
  }, { passive: true });
  canvas.addEventListener("touchmove", function (e) {
    if (state !== "play") return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === lookTouchId) {
        player.yaw += (t.clientX - lastLookX) * 0.005;
        player.pitch = clamp(player.pitch - (t.clientY - lastLookY) * 0.005, -1.2, 1.2);
        lastLookX = t.clientX;
        lastLookY = t.clientY;
      }
    }
  }, { passive: true });
  function endLook(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null;
    }
  }
  canvas.addEventListener("touchend", endLook);
  canvas.addEventListener("touchcancel", endLook);

  movePad.addEventListener("touchstart", function (e) {
    var t = e.changedTouches[0];
    padTouchId = t.identifier;
    onPad(t);
    e.preventDefault();
  });
  movePad.addEventListener("touchmove", function (e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === padTouchId) onPad(e.changedTouches[i]);
    }
    e.preventDefault();
  });
  function endPad(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === padTouchId) {
        padTouchId = null;
        padDX = 0;
        padDZ = 0;
        setKnob(0, 0);
      }
    }
  }
  movePad.addEventListener("touchend", endPad);
  movePad.addEventListener("touchcancel", endPad);

  fireBtn.addEventListener("touchstart", function (e) {
    fireHeld = true;
    fireRocket();
    e.preventDefault();
  });
  fireBtn.addEventListener("touchend", function () {
    fireHeld = false;
  });
  fireBtn.addEventListener("mousedown", function () {
    fireHeld = true;
    fireRocket();
  });
  fireBtn.addEventListener("mouseup", function () {
    fireHeld = false;
  });

  if (coarse) document.body.classList.add("touch-mode");

  resize();
  buildHarbor();
  setMuted(true);
  requestAnimationFrame(tick);
})();
