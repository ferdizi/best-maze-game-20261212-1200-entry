/* Lumen Labyrinth game shell: state machine, input, tools, interactions
   (keys, bronze doors, spike floors, wardens, the exit portal), fog of
   exploration, camera, progress saving, and screenshot scene setup. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  var canvas = document.getElementById('gameCanvas');
  var minimap = document.getElementById('minimapCanvas');
  var BASE_TORCH = 4.3;
  var OIL_TORCH = 5.9;

  var progress = loadProgress();
  var game = null;
  var mode = 'menu'; /* menu | playing | paused | finished */
  var keysDown = {};
  var shotMode = new URLSearchParams(window.location.search).get('shot');
  var shotNow = 12.34;

  function loadProgress() {
    var fallback = { stars: [], best: [], unlocked: 1, totalTime: 0, totalSteps: 0 };
    try {
      var raw = window.localStorage.getItem('lumen-labyrinth-progress');
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return {
        stars: parsed.stars || [],
        best: parsed.best || [],
        unlocked: parsed.unlocked || 1,
        totalTime: parsed.totalTime || 0,
        totalSteps: parsed.totalSteps || 0
      };
    } catch (e) {
      return fallback;
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem('lumen-labyrinth-progress', JSON.stringify(progress));
    } catch (e) { /* private mode: progress simply does not persist */ }
  }

  function newGame(levelIndex, now) {
    var level = LL.LEVELS[levelIndex];
    var maze = LL.generateMaze(level);
    var player = LL.createPlayer(maze);
    return {
      levelIndex: levelIndex,
      level: level,
      maze: maze,
      player: player,
      sentries: LL.createSentries(maze),
      camera: { x: player.x, y: player.y },
      explored: new Uint8Array(maze.cols * maze.rows),
      visible: new Uint8Array(maze.cols * maze.rows),
      torchRadius: BASE_TORCH,
      elapsed: 0,
      penaltySeconds: 0,
      keysHeld: 0,
      keysUsed: 0,
      gold: 0,
      chestsOpened: 0,
      trail: [],
      tools: {
        compass: level.tools.compass,
        breaker: level.tools.breaker,
        oil: level.tools.oil,
        hourglass: level.tools.hourglass
      },
      compassUntil: 0,
      oilUntil: 0,
      freezeUntil: 0,
      flashUntil: 0,
      bannerUntil: now + 3.4,
      bannerAlpha: 1,
      checkpoint: { x: maze.start.x, y: maze.start.y },
      particles: [],
      lastCellKey: '',
      lockedToastAt: 0,
      deadEndAt: 0,
      startedAt: now
    };
  }

  function startLevel(levelIndex, now) {
    game = newGame(levelIndex, now);
    mode = 'playing';
    LL.hud.hideOverlays();
    LL.hud.updateObjective(game);
    LL.audio.startAmbient();
    updateExplored();
    snapCamera();
  }

  function snapCamera() {
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
    clampCamera();
  }

  function clampCamera() {
    var halfW = canvas.width / LL.CELL_PX / 2;
    var halfH = canvas.height / LL.CELL_PX / 2;
    if (game.maze.cols <= halfW * 2) game.camera.x = game.maze.cols / 2;
    else game.camera.x = Math.max(halfW - 0.6, Math.min(game.maze.cols - halfW + 0.6, game.camera.x));
    if (game.maze.rows <= halfH * 2) game.camera.y = game.maze.rows / 2;
    else game.camera.y = Math.max(halfH - 0.6, Math.min(game.maze.rows - halfH + 0.6, game.camera.y));
  }

  /* Fog: cells inside the torch radius are visible; everything ever seen
     stays explored on the map and dimly lit in the world. */
  function updateExplored() {
    var maze = game.maze;
    var r = Math.ceil(game.torchRadius);
    var pcx = Math.floor(game.player.x), pcy = Math.floor(game.player.y);
    game.visible.fill(0);
    for (var y = pcy - r; y <= pcy + r; y++) {
      for (var x = pcx - r; x <= pcx + r; x++) {
        if (!LL.cellAt(maze, x, y)) continue;
        var dist = Math.hypot(x + 0.5 - game.player.x, y + 0.5 - game.player.y);
        if (dist <= game.torchRadius) {
          game.visible[y * maze.cols + x] = 1;
          game.explored[y * maze.cols + x] = 1;
        }
      }
    }
  }

  function spawnParticles(x, y, count, color, speed, size, life) {
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var v = speed * (0.35 + Math.random() * 0.85);
      game.particles.push({
        x: x, y: y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - speed * 0.35,
        life: life * (0.6 + Math.random() * 0.7),
        maxLife: life,
        color: color,
        size: size * (0.6 + Math.random() * 0.8)
      });
    }
  }

  function updateParticles(dt) {
    game.particles = game.particles.filter(function (p) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 1.6 * dt;
      p.vx *= (1 - 1.8 * dt);
      return p.life > 0;
    });
  }

  function useTool(kind, now) {
    if (mode !== 'playing') return;
    if (game.tools[kind] <= 0) {
      LL.hud.showToast('No ' + kind + ' charges left. Dead ends hide more.', true);
      return;
    }
    if (kind === 'compass') {
      game.tools.compass--;
      game.compassUntil = now + 3.5;
      LL.audio.compassPulse();
      LL.hud.showToast('The compass charm pulses toward the exit.');
    } else if (kind === 'oil') {
      game.tools.oil--;
      game.oilUntil = now + 20;
      LL.audio.oilFlare();
      LL.hud.showToast('Torch oil: wider light for 20 seconds.');
    } else if (kind === 'hourglass') {
      game.tools.hourglass--;
      game.freezeUntil = now + 6;
      LL.audio.hourglass();
      LL.hud.showToast('The hourglass holds the wardens still.');
    } else if (kind === 'breaker') {
      breakFacedWall(now);
    }
  }

  function breakFacedWall(now) {
    var player = game.player;
    var cellX = Math.floor(player.x), cellY = Math.floor(player.y);
    var dir = LL.DIRS.reduce(function (best, d) {
      var dot = Math.cos(player.facing) * d.dx + Math.sin(player.facing) * d.dy;
      return dot > best.dot ? { dir: d, dot: dot } : best;
    }, { dir: LL.DIRS[0], dot: -2 }).dir;
    var cell = LL.cellAt(game.maze, cellX, cellY);
    var beyond = LL.cellAt(game.maze, cellX + dir.dx, cellY + dir.dy);
    if (!cell.walls[dir.name]) {
      LL.hud.showToast('No wall there. Face a wall to break it.', true);
      return;
    }
    if (!beyond) {
      LL.hud.showToast('The outer wall of the labyrinth will not break.', true);
      return;
    }
    var door = game.maze.doorByEdge[LL.edgeKey(cellX, cellY, cellX + dir.dx, cellY + dir.dy)];
    if (door && !door.open) {
      LL.hud.showToast('Bronze doors laugh at wall-breakers. Find the key.', true);
      return;
    }
    game.tools.breaker--;
    cell.walls[dir.name] = false;
    beyond.walls[dir.opp] = false;
    LL.audio.wallBreak();
    spawnParticles(cellX + 0.5 + dir.dx * 0.5, cellY + 0.5 + dir.dy * 0.5,
      26, '#9fc4bd', 2.2, 3.2, 0.8);
    LL.hud.showToast('Wall broken. A new route opens.');
    void now;
  }

  function addPenalty(seconds, message, now) {
    game.penaltySeconds += seconds;
    game.flashUntil = now + 0.45;
    LL.hud.showToast(message, true);
  }

  function checkInteractions(now) {
    var player = game.player;
    var cell = LL.playerCell(player);
    var cellKey = cell.x + ',' + cell.y;

    game.maze.keys.forEach(function (key) {
      if (key.taken) return;
      if (Math.hypot(player.x - (key.x + 0.5), player.y - (key.y + 0.5)) < 0.62) {
        key.taken = true;
        game.keysHeld++;
        LL.audio.keyPickup();
        spawnParticles(key.x + 0.5, key.y + 0.5, 16, '#ffd94d', 1.6, 2.6, 0.7);
        LL.hud.showToast('Gold key taken. Bronze doors will open.');
        LL.hud.updateObjective(game);
      }
    });

    game.maze.pickups.forEach(function (pickup) {
      if (pickup.taken) return;
      if (Math.hypot(player.x - (pickup.x + 0.5), player.y - (pickup.y + 0.5)) < 0.62) {
        pickup.taken = true;
        game.tools[pickup.kind]++;
        LL.audio.pickup();
        spawnParticles(pickup.x + 0.5, pickup.y + 0.5, 14, '#5ff2c8', 1.5, 2.6, 0.7);
        LL.hud.showToast('Found a ' + pickup.kind + ' charge in the dead end.');
      }
    });

    /* Treasure chests: walk up and the lid springs, gold counted at once. */
    (game.maze.chests || []).forEach(function (chest) {
      if (chest.opened) return;
      if (Math.hypot(player.x - (chest.x + 0.5), player.y - (chest.y + 0.5)) > 0.72) return;
      chest.opened = true;
      game.gold += chest.gold;
      game.chestsOpened++;
      LL.audio.pickup();
      spawnParticles(chest.x + 0.5, chest.y + 0.5, 30, '#ffd94d', 2.2, 3, 0.9);
      spawnParticles(chest.x + 0.5, chest.y + 0.5, 14, '#ffe9b0', 1.4, 2.4, 0.7);
      LL.hud.showToast('Treasure chest! +' + chest.gold + ' gold.');
    });

    game.maze.doors.forEach(function (door) {
      if (door.open) return;
      var midX = (door.ax + door.bx) / 2 + 0.5;
      var midY = (door.ay + door.by) / 2 + 0.5;
      if (Math.hypot(player.x - midX, player.y - midY) > 0.78) return;
      if (game.keysHeld > 0) {
        door.open = true;
        game.keysHeld--;
        game.keysUsed++;
        game.checkpoint = { x: cell.x, y: cell.y };
        LL.audio.doorOpen();
        spawnParticles(midX, midY, 20, '#e0a458', 1.8, 2.8, 0.8);
        LL.hud.showToast('Bronze door opened. Checkpoint set.');
        LL.hud.updateObjective(game);
      } else if (now - game.lockedToastAt > 2.4) {
        game.lockedToastAt = now;
        LL.audio.doorLocked();
        LL.hud.showToast('Locked. A gold key waits off the main path.', true);
      }
    });

    game.maze.traps.forEach(function (trap) {
      trap.cool = Math.max(0, trap.cool - 1 / 60);
      if (trap.x !== cell.x || trap.y !== cell.y || trap.cool > 0) return;
      if (Math.hypot(player.x - (trap.x + 0.5), player.y - (trap.y + 0.5)) > 0.42) return;
      trap.cool = 4;
      player.slowUntil = now + 1.6;
      LL.audio.trapSnap();
      spawnParticles(player.x, player.y, 12, '#c8d6da', 1.8, 2.4, 0.5);
      addPenalty(3, 'Spike floor! +3 seconds.', now);
    });

    /* Dead-end feedback: a soft thud when the corridor simply stops. */
    if (cellKey !== game.lastCellKey) {
      game.lastCellKey = cellKey;
      var here = LL.cellAt(game.maze, cell.x, cell.y);
      if (!here) return;
      var walls = (here.walls.n ? 1 : 0) + (here.walls.e ? 1 : 0) +
        (here.walls.s ? 1 : 0) + (here.walls.w ? 1 : 0);
      var isSpecial = (cell.x === game.maze.start.x && cell.y === game.maze.start.y) ||
        (cell.x === game.maze.exit.x && cell.y === game.maze.exit.y);
      if (walls === 3 && !isSpecial && now - game.deadEndAt > 3) {
        game.deadEndAt = now;
        LL.audio.deadEnd();
      }
    }

    var exit = game.maze.exit;
    if (Math.hypot(player.x - (exit.x + 0.5), player.y - (exit.y + 0.5)) < 0.55) {
      finishLevel(now);
    }
  }

  function finishLevel(now) {
    mode = 'finished';
    var total = game.elapsed + game.penaltySeconds;
    var stars = LL.starsForTime(game.level, total);
    var i = game.levelIndex;
    progress.stars[i] = Math.max(progress.stars[i] || 0, stars);
    if (!progress.best[i] || total < progress.best[i]) progress.best[i] = Math.round(total);
    progress.unlocked = Math.max(progress.unlocked, Math.min(LL.LEVELS.length, i + 2));
    progress.totalTime += Math.round(total);
    progress.totalSteps += game.player.steps;
    saveProgress();
    LL.audio.finish();
    spawnParticles(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 70, '#5ff2c8', 3.2, 3.4, 1.4);
    spawnParticles(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 40, '#ffb347', 2.4, 3, 1.2);
    LL.hud.showFinish(game, stars, i === LL.LEVELS.length - 1);
    void now;
  }

  function caughtBySentry(now) {
    var player = game.player;
    if (now < player.invulnerableUntil) return;
    LL.audio.caught();
    addPenalty(10, 'Caught by a warden! +10 seconds, back to the checkpoint.', now);
    player.x = game.checkpoint.x + 0.5;
    player.y = game.checkpoint.y + 0.5;
    player.vx = 0; player.vy = 0;
    player.invulnerableUntil = now + 2.5;
    LL.clearWaypoint(player);
    snapCamera();
    updateExplored();
  }

  function readInput() {
    var x = 0, y = 0;
    if (keysDown['arrowleft'] || keysDown['a']) x -= 1;
    if (keysDown['arrowright'] || keysDown['d']) x += 1;
    if (keysDown['arrowup'] || keysDown['w']) y -= 1;
    if (keysDown['arrowdown'] || keysDown['s']) y += 1;
    return { x: x, y: y };
  }

  function update(dt, now) {
    game.torchRadius = now < game.oilUntil ? OIL_TORCH : BASE_TORCH;
    game.bannerAlpha = Math.max(0, Math.min(1, (game.bannerUntil - now) / 0.8));
    game.maze.doors.forEach(function (door) {
      if (door.open && door.openAnim < 1) door.openAnim = Math.min(1, door.openAnim + dt * 1.6);
    });
    updateParticles(dt);

    if (mode !== 'playing') return;
    game.elapsed += dt;

    var events = LL.updatePlayer(game.maze, game.player, readInput(), dt, now);
    /* Ghost trail: remember the last stretch of corridor walked. */
    var lastTrail = game.trail[game.trail.length - 1];
    if (!lastTrail ||
        Math.hypot(game.player.x - lastTrail.x, game.player.y - lastTrail.y) > 0.42) {
      game.trail.push({ x: game.player.x, y: game.player.y });
      if (game.trail.length > 26) game.trail.shift();
    }
    if (events.stepped) {
      LL.audio.step();
      spawnParticles(game.player.x, game.player.y + 0.32, 2, 'rgba(200,180,140,0.8)', 0.5, 2, 0.45);
    }

    var sentryEvents = LL.updateSentries(game.sentries, game.player, dt, now < game.freezeUntil);
    if (sentryEvents.alerted) LL.audio.sentryAlert();
    if (sentryEvents.caught) caughtBySentry(now);

    checkInteractions(now);
    updateExplored();

    /* Camera eases after the runner. */
    var ease = Math.min(1, dt * 5.5);
    game.camera.x += (game.player.x - game.camera.x) * ease;
    game.camera.y += (game.player.y - game.camera.y) * ease;
    clampCamera();
  }

  function frame(timestamp) {
    var now = shotMode ? shotNow : timestamp / 1000;
    var dt = Math.min(0.05, Math.max(0, now - (frame.last || now)));
    frame.last = now;
    if (!shotMode) update(dt, now);
    LL.renderGame(canvas, game, now);
    LL.drawMinimap(minimap, game, now);
    LL.hud.updateStats(game, progress);
    LL.hud.updateTools(game, now);
    requestAnimationFrame(frame);
  }

  /* ---------- screenshot scenes: real game states, posed mid-run ---------- */
  function exploreAlongSolution(uptoIndex, radius) {
    var maze = game.maze;
    for (var i = 0; i <= uptoIndex && i < maze.solution.length; i++) {
      var c = maze.solution[i];
      for (var y = c.y - radius; y <= c.y + radius; y++) {
        for (var x = c.x - radius; x <= c.x + radius; x++) {
          if (LL.cellAt(maze, x, y) &&
              Math.hypot(x - c.x, y - c.y) <= radius + 0.4) {
            game.explored[y * maze.cols + x] = 1;
          }
        }
      }
    }
  }

  function posePlayerAtSolution(index, facingAngle) {
    var cell = game.maze.solution[Math.max(0, Math.min(game.maze.solution.length - 1, index))];
    game.player.x = cell.x + 0.5;
    game.player.y = cell.y + 0.5;
    game.player.facing = facingAngle;
    game.player.moving = true;
    game.player.bobPhase = 2.2;
    snapCamera();
    updateExplored();
    return cell;
  }

  /* Pose the ghost trail along the walked solution and loot a chest or two,
     so screenshots show a run already rich with history. */
  function seedTrailAndLoot(uptoIndex, gold, openedCount) {
    game.trail = [];
    var from = Math.max(0, uptoIndex - 18);
    for (var i = from; i <= uptoIndex && i < game.maze.solution.length; i++) {
      var c = game.maze.solution[i];
      game.trail.push({ x: c.x + 0.5, y: c.y + 0.5 });
    }
    game.gold = gold;
    game.chestsOpened = openedCount;
    (game.maze.chests || []).forEach(function (chest, i) {
      if (i < openedCount) chest.opened = true;
    });
  }

  function setupShot() {
    var now = shotNow;
    LL.hud.hideOverlays();
    if (shotMode === 'cover') {
      game = newGame(3, now);
      mode = 'playing';
      /* Pose a few steps from the portal so the EXIT, its beacon, the
         warden behind and the bronze door all share one bright frame. */
      var nearExit = Math.max(6, game.maze.solution.length - 9);
      exploreAlongSolution(nearExit + 3, 4);
      game.oilUntil = now + 14;
      game.torchRadius = OIL_TORCH;
      var cell = posePlayerAtSolution(nearExit, -0.5);
      /* Frame runner and portal together, neither hugging the edge. */
      game.camera.x = (game.player.x + game.maze.exit.x + 0.5) / 2;
      game.camera.y = (game.player.y + game.maze.exit.y + 0.5) / 2;
      clampCamera();
      seedTrailAndLoot(nearExit, 260, 2);
      game.elapsed = 74;
      game.player.distance = 148.4;
      game.player.steps = 148;
      game.keysHeld = 1;
      progress.stars = [3, 3, 2];
      progress.totalTime = 244;
      progress.totalSteps = 471;
      game.bannerAlpha = 1;
      game.bannerUntil = now + 3;
      game.compassUntil = now + 3;
      LL.setWaypoint(game.maze, game.player, game.maze.exit.x, game.maze.exit.y);
      if (game.sentries.length > 0) {
        var ahead = game.maze.solution[Math.max(0, nearExit - 4)];
        game.sentries[0].x = ahead.x + 0.5;
        game.sentries[0].y = ahead.y + 0.5;
        game.sentries[0].facing = Math.PI;
        game.sentries[0].alert = true;
      }
      void cell;
    } else if (shotMode === 'sentry') {
      game = newGame(5, now);
      mode = 'playing';
      var door = game.maze.doors[0];
      var doorIndex = game.maze.solution.findIndex(function (c) {
        return c.x === door.ax && c.y === door.ay;
      });
      var at = Math.max(2, doorIndex - 2);
      exploreAlongSolution(at + 4, 4);
      game.oilUntil = now + 11;
      game.torchRadius = OIL_TORCH;
      posePlayerAtSolution(at, 0.2);
      seedTrailAndLoot(at, 180, 1);
      progress.stars = [3, 3, 2, 2, 1];
      progress.totalTime = 438;
      progress.totalSteps = 812;
      game.elapsed = 96;
      game.player.distance = 121.7;
      game.player.steps = 121;
      game.bannerAlpha = 0;
      game.bannerUntil = 0;
      if (game.sentries.length > 0) {
        var beyond = game.maze.solution[Math.min(game.maze.solution.length - 2, doorIndex + 2)];
        game.sentries[0].x = beyond.x + 0.5;
        game.sentries[0].y = beyond.y + 0.5;
        game.sentries[0].facing = Math.PI * 0.9;
        game.sentries[0].alert = true;
        game.explored[beyond.y * game.maze.cols + beyond.x] = 1;
      }
      var toast = document.getElementById('toast');
      toast.textContent = 'A warden patrols beyond the bronze door. Find the gold key.';
      toast.className = 'show';
    } else if (shotMode === 'finish') {
      game = newGame(3, now);
      mode = 'finished';
      exploreAlongSolution(game.maze.solution.length - 1, 2);
      posePlayerAtSolution(game.maze.solution.length - 1, -Math.PI / 2);
      seedTrailAndLoot(game.maze.solution.length - 1, 340, 3);
      game.elapsed = 58;
      game.penaltySeconds = 10;
      game.player.distance = 171.2;
      game.player.steps = 171;
      game.keysUsed = 1;
      game.bannerAlpha = 0;
      game.bannerUntil = 0;
      progress.stars = [3, 3, 2, 3];
      progress.totalTime = 312;
      progress.totalSteps = 642;
      spawnParticles(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 60, '#5ff2c8', 2.6, 3.2, 1.6);
      spawnParticles(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 36, '#ffb347', 2, 2.8, 1.4);
      game.particles.forEach(function (p) {
        p.x += p.vx * 0.35;
        p.y += p.vy * 0.35;
        p.life = p.maxLife * 0.8;
      });
      LL.hud.showFinish(game, 3, false);
    } else if (shotMode === 'levels') {
      game = newGame(3, now);
      mode = 'menu';
      exploreAlongSolution(Math.floor(game.maze.solution.length * 0.6), 2);
      posePlayerAtSolution(Math.floor(game.maze.solution.length * 0.6), 0.4);
      game.elapsed = 41;
      game.player.distance = 88.3;
      game.player.steps = 88;
      game.bannerAlpha = 0;
      game.bannerUntil = 0;
      progress.stars = [3, 3, 2, 2, 1, 0, 0, 0];
      progress.best = [31, 47, 66, 82, 128];
      progress.unlocked = 6;
      progress.totalTime = 354;
      progress.totalSteps = 701;
      LL.hud.buildLevelGrid(progress, 3, function () {});
      LL.hud.showLevels();
    }
    LL.hud.updateObjective(game);
    if (shotMode === 'finish') {
      document.getElementById('objectiveText').textContent =
        'Level complete. The portal closes behind you.';
    }
    updateExplored();
  }

  /* ---------- wiring ---------- */
  function nowSeconds() { return performance.now() / 1000; }

  function bindUi() {
    document.getElementById('btnLevels').addEventListener('click', function () {
      LL.audio.unlock(); LL.audio.click();
      mode = 'menu';
      LL.hud.hideOverlays();
      LL.hud.buildLevelGrid(progress, game.levelIndex, function (i) {
        startLevel(i, nowSeconds());
      });
      LL.hud.showLevels();
    });
    document.getElementById('btnRestart').addEventListener('click', function () {
      LL.audio.unlock(); LL.audio.click();
      startLevel(game.levelIndex, nowSeconds());
    });
    document.getElementById('btnPause').addEventListener('click', togglePause);
    document.getElementById('btnSound').addEventListener('click', function (event) {
      LL.audio.unlock();
      var muted = !LL.audio.isMuted();
      LL.audio.setMuted(muted);
      event.target.textContent = muted ? 'Sound off' : 'Sound on';
    });
    document.getElementById('btnResume').addEventListener('click', togglePause);
    document.getElementById('btnPauseRestart').addEventListener('click', function () {
      startLevel(game.levelIndex, nowSeconds());
    });
    document.getElementById('btnPauseLevels').addEventListener('click', function () {
      document.getElementById('btnLevels').click();
    });
    document.getElementById('btnNext').addEventListener('click', function () {
      var next = game.levelIndex + 1;
      startLevel(next >= LL.LEVELS.length ? 0 : next, nowSeconds());
    });
    document.getElementById('btnReplay').addEventListener('click', function () {
      startLevel(game.levelIndex, nowSeconds());
    });
    document.getElementById('btnFinishLevels').addEventListener('click', function () {
      document.getElementById('btnLevels').click();
    });
    [['toolCompass', 'compass'], ['toolBreaker', 'breaker'],
     ['toolOil', 'oil'], ['toolHourglass', 'hourglass']].forEach(function (pair) {
      document.getElementById(pair[0]).addEventListener('click', function () {
        LL.audio.unlock();
        useTool(pair[1], nowSeconds());
      });
    });

    canvas.addEventListener('click', function (event) {
      LL.audio.unlock();
      if (mode !== 'playing') return;
      var rect = canvas.getBoundingClientRect();
      var px = (event.clientX - rect.left) * (canvas.width / rect.width);
      var py = (event.clientY - rect.top) * (canvas.height / rect.height);
      var cell = LL.screenToCell(canvas, game, px, py);
      if (LL.setWaypoint(game.maze, game.player, cell.x, cell.y)) {
        LL.audio.click();
      } else {
        LL.hud.showToast('No open route there. A door may bar the way.', true);
      }
    });

    window.addEventListener('keydown', function (event) {
      var key = event.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].indexOf(key) !== -1) {
        event.preventDefault();
      }
      keysDown[key] = true;
      LL.audio.unlock();
      if (key === '1') useTool('compass', nowSeconds());
      if (key === '2') useTool('breaker', nowSeconds());
      if (key === '3') useTool('oil', nowSeconds());
      if (key === '4') useTool('hourglass', nowSeconds());
      if (key === 'r' && mode !== 'menu') startLevel(game.levelIndex, nowSeconds());
      if (key === 'p' || key === 'escape') togglePause();
      if (key === 'm') document.getElementById('btnSound').click();
    });
    window.addEventListener('keyup', function (event) {
      keysDown[event.key.toLowerCase()] = false;
    });
  }

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      LL.hud.showPause();
    } else if (mode === 'paused') {
      mode = 'playing';
      LL.hud.hidePause();
    }
  }

  /* Scale the whole shell down on smaller windows so the maze, map and
     tools always fit one screen without scrolling. */
  function fitShell() {
    var shell = document.getElementById('shell');
    var scale = Math.min(1, window.innerWidth / 1264, window.innerHeight / 760);
    shell.style.transform = scale < 1 ? 'scale(' + scale + ')' : '';
    shell.style.marginLeft = Math.max(0, (window.innerWidth - 1264 * scale) / 2) + 'px';
  }
  window.addEventListener('resize', fitShell);

  /* Boot: level 1 waits behind the level select, torch already lit. */
  game = newGame(0, nowSeconds());
  game.bannerAlpha = 0;
  game.bannerUntil = 0;
  updateExplored();
  snapCamera();
  LL.hud.updateObjective(game);
  LL.hud.buildLevelGrid(progress, 0, function (i) { startLevel(i, nowSeconds()); });
  LL.hud.showLevels();
  bindUi();
  fitShell();
  if (shotMode) setupShot();
  requestAnimationFrame(frame);
})();
