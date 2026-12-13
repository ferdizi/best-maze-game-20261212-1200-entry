/* Canvas renderer: teal stone walls, amber torchlight, fog that lifts where
   you have explored, a glowing exit portal you can always hunt for, wardens,
   bronze doors, keys, spikes and particles. One clear job: make the maze
   read instantly, in play and in a screenshot. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  var CELL = 58; /* pixels per maze cell: big, bold, readable when shrunk */
  LL.CELL_PX = CELL;

  function hash2(x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }

  function viewTransform(canvas, game) {
    var cam = game.camera;
    return {
      ox: canvas.width / 2 - cam.x * CELL,
      oy: canvas.height / 2 - cam.y * CELL
    };
  }

  LL.screenToCell = function (canvas, game, px, py) {
    var t = viewTransform(canvas, game);
    return {
      x: Math.floor((px - t.ox) / CELL),
      y: Math.floor((py - t.oy) / CELL)
    };
  };

  function drawFloor(ctx, game, t, x0, y0, x1, y1) {
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (!LL.cellAt(game.maze, x, y)) continue;
        var px = t.ox + x * CELL, py = t.oy + y * CELL;
        ctx.fillStyle = (x + y) % 2 === 0 ? '#35707f' : '#2e6271';
        ctx.fillRect(px, py, CELL, CELL);
        /* Jewel inlay: some tiles carry a glowing diamond or violet rune,
           so every corridor has colour even far from the torch. */
        var inlay = hash2(x * 7 + 1, y * 5 + 2);
        if (inlay < 0.16) {
          ctx.save();
          ctx.translate(px + CELL / 2, py + CELL / 2);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = inlay < 0.08
            ? 'rgba(255, 190, 92, 0.5)' : 'rgba(176, 132, 255, 0.45)';
          var d = CELL * 0.16;
          ctx.fillRect(-d / 2, -d / 2, d, d);
          ctx.restore();
        }
        /* Deterministic stone speckle so corridors feel worn, not flat. */
        ctx.fillStyle = 'rgba(255, 226, 174, 0.1)';
        for (var s = 0; s < 3; s++) {
          var sx = px + hash2(x * 3 + s, y) * (CELL - 6) + 3;
          var sy = py + hash2(x, y * 3 + s) * (CELL - 6) + 3;
          ctx.fillRect(sx, sy, 4, 3);
        }
        ctx.strokeStyle = 'rgba(10, 30, 38, 0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
      }
    }
    /* Start cell marker: a worn amber ring where the run began. */
    var start = game.maze.start;
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.ox + (start.x + 0.5) * CELL, t.oy + (start.y + 0.5) * CELL, CELL * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawTraps(ctx, game, t, now) {
    game.maze.traps.forEach(function (trap) {
      var px = t.ox + trap.x * CELL, py = t.oy + trap.y * CELL;
      ctx.fillStyle = '#101e24';
      ctx.fillRect(px + 5, py + 5, CELL - 10, CELL - 10);
      ctx.strokeStyle = '#3d5a63';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 5, py + 5, CELL - 10, CELL - 10);
      var rise = 0.55 + 0.45 * Math.sin(now * 2.4 + trap.phase);
      ctx.fillStyle = trap.cool > 0 ? '#7d8b90' : '#c8d6da';
      for (var i = 0; i < 4; i++) {
        for (var j = 0; j < 4; j++) {
          var bx = px + 11 + i * 8, by = py + 11 + j * 8;
          var h = 3 + rise * 6;
          ctx.beginPath();
          ctx.moveTo(bx - 3, by + 3);
          ctx.lineTo(bx, by + 3 - h);
          ctx.lineTo(bx + 3, by + 3);
          ctx.closePath();
          ctx.fill();
        }
      }
    });
  }

  var PICKUP_GLYPHS = { compass: '✦', breaker: '⛏', oil: '♨', hourglass: '⌛' };

  function drawPickupsAndKeys(ctx, game, t, now) {
    game.maze.pickups.forEach(function (pickup) {
      if (pickup.taken) return;
      var cx = t.ox + (pickup.x + 0.5) * CELL;
      var cy = t.oy + (pickup.y + 0.5) * CELL + Math.sin(now * 2.6 + pickup.x) * 2.5;
      ctx.save();
      ctx.shadowColor = '#5ff2c8';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#123a3a';
      ctx.strokeStyle = '#5ff2c8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#b8ffe9';
      ctx.font = '19px "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(PICKUP_GLYPHS[pickup.kind] || '?', cx, cy + 1);
      ctx.restore();
    });

    game.maze.keys.forEach(function (key) {
      if (key.taken) return;
      var cx = t.ox + (key.x + 0.5) * CELL;
      var cy = t.oy + (key.y + 0.5) * CELL + Math.sin(now * 3 + key.y * 2) * 3;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.6);
      ctx.shadowColor = '#ffd94d';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.arc(-9, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, 0); ctx.lineTo(17, 0);
      ctx.moveTo(12, 0); ctx.lineTo(12, 8);
      ctx.moveTo(17, 0); ctx.lineTo(17, 9);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawExitPortal(ctx, game, t, now, throughFog) {
    var exit = game.maze.exit;
    var cx = t.ox + (exit.x + 0.5) * CELL;
    var cy = t.oy + (exit.y + 0.5) * CELL;
    var pulse = 0.85 + 0.15 * Math.sin(now * 3.4);
    ctx.save();
    if (throughFog) ctx.globalAlpha = 0.95;
    /* Beacon beam: a column of light so the way out reads across the maze. */
    var beam = ctx.createLinearGradient(cx, cy - CELL * 2.6, cx, cy);
    beam.addColorStop(0, 'rgba(95, 242, 200, 0)');
    beam.addColorStop(1, 'rgba(95, 242, 200, 0.4)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(cx - CELL * 0.34, cy);
    ctx.lineTo(cx - CELL * 0.1, cy - CELL * 2.6);
    ctx.lineTo(cx + CELL * 0.1, cy - CELL * 2.6);
    ctx.lineTo(cx + CELL * 0.34, cy);
    ctx.closePath();
    ctx.fill();
    var glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, CELL * 2.1 * pulse);
    glow.addColorStop(0, 'rgba(160, 255, 228, 0.9)');
    glow.addColorStop(0.45, 'rgba(95, 242, 200, 0.42)');
    glow.addColorStop(1, 'rgba(95, 242, 200, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, CELL * 2.1 * pulse, 0, Math.PI * 2);
    ctx.fill();
    /* Swirling portal rings, big enough to spot at a glance. */
    for (var ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ring === 0 ? '#eafff7' : 'rgba(95, 242, 200, ' + (0.9 - ring * 0.22) + ')';
      ctx.lineWidth = 5 - ring * 1.1;
      ctx.beginPath();
      var r = (11 + ring * 9) * pulse;
      var start = now * (1.6 - ring * 0.4) + ring * 2.1;
      ctx.arc(cx, cy, r, start, start + Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 6.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
    {
      var labelY = exit.y === 0 ? cy + CELL * 0.82 : cy - CELL * 0.72;
      ctx.font = '800 17px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(4, 40, 34, 0.88)';
      ctx.strokeStyle = '#5ff2c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 34, labelY - 14, 68, 28, 14);
      ctx.fill(); ctx.stroke();
      ctx.shadowColor = '#5ff2c8';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#d8fff1';
      ctx.fillText('EXIT', cx, labelY + 1);
    }
    ctx.restore();
  }

  /* Treasure chests: banded oak, gold trim, lid sprung open once looted,
     coins spilling light so a dead end looks worth the detour. */
  function drawTreasureChests(ctx, game, t, now) {
    (game.maze.chests || []).forEach(function (chest) {
      var cx = t.ox + (chest.x + 0.5) * CELL;
      var cy = t.oy + (chest.y + 0.5) * CELL + Math.sin(now * 2.2 + chest.phase) * 1.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 16, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!chest.opened) {
        ctx.shadowColor = '#ffd94d';
        ctx.shadowBlur = 16 + Math.sin(now * 3 + chest.phase) * 6;
      }
      var body = ctx.createLinearGradient(0, -12, 0, 16);
      body.addColorStop(0, chest.opened ? '#7a5226' : '#a06a2c');
      body.addColorStop(1, '#5e3c14');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.roundRect(-19, -4, 38, 20, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      /* Lid: closed dome, or flipped back with coins glowing inside. */
      if (chest.opened) {
        ctx.fillStyle = '#8a5a22';
        ctx.beginPath();
        ctx.roundRect(-19, -22, 38, 12, 6);
        ctx.fill();
        ctx.fillStyle = '#ffe9b0';
        ctx.shadowColor = '#ffd94d';
        ctx.shadowBlur = 12;
        for (var i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(-12 + i * 6, -6 + (i % 2) * 3, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
      } else {
        var lid = ctx.createLinearGradient(0, -18, 0, -2);
        lid.addColorStop(0, '#c98a3d');
        lid.addColorStop(1, '#8a5a22');
        ctx.fillStyle = lid;
        ctx.beginPath();
        ctx.roundRect(-19, -18, 38, 15, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#ffd94d';
      ctx.fillRect(-19, -5, 38, 3);
      ctx.fillRect(-3, -18, 6, 34);
      ctx.fillStyle = '#241503';
      ctx.beginPath();
      ctx.arc(0, 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  /* Ghost trail: fading amber footprints where the runner has just been,
     so backtracking and wrong turns read at a glance. */
  function drawGhostTrail(ctx, game, t) {
    var trail = game.trail || [];
    for (var i = 0; i < trail.length; i++) {
      var age = i / Math.max(1, trail.length);
      ctx.save();
      ctx.globalAlpha = 0.08 + age * 0.4;
      ctx.fillStyle = '#ffb347';
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(t.ox + trail[i].x * CELL, t.oy + trail[i].y * CELL,
        3 + age * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function wallSlab(ctx, px, py, w, h, vertical) {
    var grad = vertical
      ? ctx.createLinearGradient(px, py, px + w, py)
      : ctx.createLinearGradient(px, py, px, py + h);
    grad.addColorStop(0, '#63c3d2');
    grad.addColorStop(0.35, '#35808f');
    grad.addColorStop(1, '#1f5766');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, w, h);
    ctx.fillStyle = 'rgba(215, 255, 244, 0.65)';
    if (vertical) ctx.fillRect(px, py, 3, h);
    else ctx.fillRect(px, py, w, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    if (vertical) ctx.fillRect(px + w - 3, py, 3, h);
    else ctx.fillRect(px, py + h - 3, w, 3);
  }

  function drawWallsAndDoors(ctx, game, t, x0, y0, x1, y1) {
    var thick = 16;
    var x, y;
    for (y = y0; y <= y1; y++) {
      for (x = x0; x <= x1; x++) {
        var cell = LL.cellAt(game.maze, x, y);
        if (!cell) continue;
        var px = t.ox + x * CELL, py = t.oy + y * CELL;
        if (cell.walls.n) wallSlab(ctx, px - thick / 2, py - thick / 2, CELL + thick, thick, false);
        if (cell.walls.w) wallSlab(ctx, px - thick / 2, py - thick / 2, thick, CELL + thick, true);
        if (x === game.maze.cols - 1 && cell.walls.e) {
          wallSlab(ctx, px + CELL - thick / 2, py - thick / 2, thick, CELL + thick, true);
        }
        if (y === game.maze.rows - 1 && cell.walls.s) {
          wallSlab(ctx, px - thick / 2, py + CELL - thick / 2, CELL + thick, thick, false);
        }
      }
    }
    /* Bronze doors: riveted slabs with a keyhole, sliding open when unlocked. */
    game.maze.doors.forEach(function (door) {
      if (door.open && door.openAnim >= 1) return;
      var slide = door.openAnim * CELL * 0.92;
      var horizontal = door.ax === door.bx;
      var px, py, w, h;
      if (horizontal) {
        px = t.ox + door.ax * CELL - 2 + slide;
        py = t.oy + Math.max(door.ay, door.by) * CELL - 8;
        w = CELL + 4 - slide; h = 16;
      } else {
        px = t.ox + Math.max(door.ax, door.bx) * CELL - 8;
        py = t.oy + door.ay * CELL - 2 + slide;
        w = 16; h = CELL + 4 - slide;
      }
      if (w <= 2 || h <= 2) return;
      var grad = ctx.createLinearGradient(px, py, px + w, py + h);
      grad.addColorStop(0, '#c98a3d');
      grad.addColorStop(0.5, '#8a5a22');
      grad.addColorStop(1, '#5e3c14');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, w, h);
      ctx.strokeStyle = '#3d2708';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 0.8, py + 0.8, w - 1.6, h - 1.6);
      ctx.fillStyle = '#ffe2ae';
      var rivets = 4;
      for (var i = 0; i < rivets; i++) {
        var f = (i + 0.5) / rivets;
        ctx.beginPath();
        ctx.arc(horizontal ? px + w * f : px + w / 2,
          horizontal ? py + h / 2 : py + h * f, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!door.open) {
        var kx = px + w / 2, ky = py + h / 2;
        ctx.fillStyle = '#241503';
        ctx.beginPath();
        ctx.arc(kx, ky - 2, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(kx - 1.6, ky, 3.2, 6);
      }
    });
  }

  function drawSentry(ctx, sentry, t, now) {
    var cx = t.ox + sentry.x * CELL;
    var cy = t.oy + sentry.y * CELL;
    var bob = Math.sin(now * 6 + sentry.phase) * 1.6;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 13 - bob, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    /* Crimson cloak. */
    var grad = ctx.createRadialGradient(-4, -6, 3, 0, 0, 17);
    grad.addColorStop(0, sentry.frozen ? '#7fa8b8' : '#a8322a');
    grad.addColorStop(1, sentry.frozen ? '#3d5a66' : '#5c1712');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    /* Horned helm. */
    ctx.strokeStyle = sentry.frozen ? '#cfe8f2' : '#e8d9b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-11, -8, 6, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(11, -8, 6, Math.PI * 1.1, Math.PI * 2.1);
    ctx.stroke();
    /* Face shadow and burning eyes toward the patrol direction. */
    ctx.fillStyle = '#180b09';
    ctx.beginPath();
    ctx.arc(0, -1, 10.5, 0, Math.PI * 2);
    ctx.fill();
    var ex = Math.cos(sentry.facing) * 3, ey = Math.sin(sentry.facing) * 3;
    ctx.fillStyle = sentry.frozen ? '#bfe9ff' : '#ffb347';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(ex - 3.4, ey - 1, 1.9, 0, Math.PI * 2);
    ctx.arc(ex + 3.4, ey - 1, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    /* Spear. */
    ctx.strokeStyle = '#c8d6da';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    var sx = Math.cos(sentry.facing + 0.7) * 13, sy = Math.sin(sentry.facing + 0.7) * 13;
    ctx.moveTo(sx * 0.4, sy * 0.4 + 4);
    ctx.lineTo(sx * 1.5, sy * 1.5 - 8);
    ctx.stroke();
    if (sentry.alert && !sentry.frozen) {
      ctx.fillStyle = '#ff6b5e';
      ctx.font = '800 24px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#ff6b5e';
      ctx.shadowBlur = 9;
      ctx.fillText('!', 0, -24);
    }
    if (sentry.frozen) {
      ctx.strokeStyle = 'rgba(160, 220, 255, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer(ctx, game, t, now) {
    var player = game.player;
    var cx = t.ox + player.x * CELL;
    var cy = t.oy + player.y * CELL;
    var bob = player.moving ? Math.abs(Math.sin(player.bobPhase)) * 2.4 : Math.sin(now * 2.2) * 0.8;
    var blink = now < player.invulnerableUntil && Math.floor(now * 10) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(cx, cy - bob);
    /* Amber cloak. */
    var grad = ctx.createRadialGradient(-4, -7, 3, 0, 0, 17);
    grad.addColorStop(0, '#e08a2e');
    grad.addColorStop(1, '#8a4a12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 1, 17.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(43, 21, 3, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    /* Hood and face. */
    ctx.fillStyle = '#6e3a0e';
    ctx.beginPath();
    ctx.arc(0, -3, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c894';
    ctx.beginPath();
    ctx.arc(Math.cos(player.facing) * 2.4, -3 + Math.sin(player.facing) * 2.4, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1503';
    var ex = Math.cos(player.facing) * 3.4, ey = Math.sin(player.facing) * 3.4;
    ctx.beginPath();
    ctx.arc(ex - 2.6, -4 + ey, 1.5, 0, Math.PI * 2);
    ctx.arc(ex + 2.6, -4 + ey, 1.5, 0, Math.PI * 2);
    ctx.fill();
    /* Lantern held toward the facing direction: the source of the light. */
    var lx = Math.cos(player.facing) * 17;
    var ly = Math.sin(player.facing) * 17 + 3 + Math.sin(now * 5) * 1.2;
    ctx.strokeStyle = '#3d2708';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(player.facing) * 8, Math.sin(player.facing) * 8 + 2);
    ctx.lineTo(lx, ly - 5);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#8a5a22';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(lx - 5, ly - 6, 10, 12);
    ctx.restore();
  }

  function drawWaypoint(ctx, game, t, now) {
    var player = game.player;
    if (!player.waypointPath || player.waypointPath.length === 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 226, 174, 0.75)';
    player.waypointPath.forEach(function (cell, i) {
      if (i % 2 === 1) return;
      ctx.beginPath();
      ctx.arc(t.ox + (cell.x + 0.5) * CELL, t.oy + (cell.y + 0.5) * CELL, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    var target = player.waypointCell;
    if (target) {
      var pulse = 0.8 + 0.2 * Math.sin(now * 5);
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(t.ox + (target.x + 0.5) * CELL, t.oy + (target.y + 0.5) * CELL,
        CELL * 0.34 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFogAndTorchlight(ctx, canvas, game, t, x0, y0, x1, y1, now) {
    var maze = game.maze;
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (!LL.cellAt(maze, x, y)) continue;
        var idx = y * maze.cols + x;
        if (game.visible[idx]) continue;
        ctx.fillStyle = game.explored[idx]
          ? 'rgba(6, 20, 28, 0.07)'
          : 'rgba(6, 22, 32, 0.3)';
        ctx.fillRect(t.ox + x * CELL - 1, t.oy + y * CELL - 1, CELL + 2, CELL + 2);
      }
    }
    /* Torch falloff with a warm heart and a flickering edge. */
    var px = t.ox + game.player.x * CELL;
    var py = t.oy + game.player.y * CELL;
    var flicker = 1 + Math.sin(now * 11) * 0.016 + Math.sin(now * 23 + 1.3) * 0.012;
    var radius = game.torchRadius * CELL * flicker;
    var grad = ctx.createRadialGradient(px, py, radius * 0.1, px, py, radius);
    grad.addColorStop(0, 'rgba(255, 196, 100, 0.34)');
    grad.addColorStop(0.45, 'rgba(255, 176, 84, 0.14)');
    grad.addColorStop(0.78, 'rgba(6, 20, 28, 0.05)');
    grad.addColorStop(1, 'rgba(6, 20, 28, 0.16)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(ctx, game, t) {
    game.particles.forEach(function (p) {
      var alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(t.ox + p.x * CELL, t.oy + p.y * CELL, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawCompass(ctx, game, t, now) {
    if (now > game.compassUntil) return;
    var px = t.ox + game.player.x * CELL;
    var py = t.oy + game.player.y * CELL;
    var exit = game.maze.exit;
    var angle = Math.atan2(exit.y + 0.5 - game.player.y, exit.x + 0.5 - game.player.x);
    var remain = game.compassUntil - now;
    ctx.save();
    ctx.globalAlpha = Math.min(1, remain);
    for (var ring = 0; ring < 2; ring++) {
      var phase = ((now * 0.9 + ring * 0.5) % 1);
      ctx.strokeStyle = 'rgba(95, 242, 200, ' + (0.55 * (1 - phase)) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, 20 + phase * CELL * 2.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.fillStyle = '#5ff2c8';
    ctx.shadowColor = '#5ff2c8';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(CELL * 1.15, 0);
    ctx.lineTo(CELL * 0.72, -11);
    ctx.lineTo(CELL * 0.82, 0);
    ctx.lineTo(CELL * 0.72, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* Full frame. now is seconds on the game clock. */
  LL.renderGame = function (canvas, game, now) {
    var ctx = canvas.getContext('2d');
    var t = viewTransform(canvas, game);
    ctx.fillStyle = '#0c2531';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    var x0 = Math.max(0, Math.floor((0 - t.ox) / CELL) - 1);
    var y0 = Math.max(0, Math.floor((0 - t.oy) / CELL) - 1);
    var x1 = Math.min(game.maze.cols - 1, Math.ceil((canvas.width - t.ox) / CELL) + 1);
    var y1 = Math.min(game.maze.rows - 1, Math.ceil((canvas.height - t.oy) / CELL) + 1);

    drawFloor(ctx, game, t, x0, y0, x1, y1);
    drawGhostTrail(ctx, game, t);
    drawTraps(ctx, game, t, now);
    drawTreasureChests(ctx, game, t, now);
    drawPickupsAndKeys(ctx, game, t, now);
    drawExitPortal(ctx, game, t, now, false);
    drawWaypoint(ctx, game, t, now);
    drawWallsAndDoors(ctx, game, t, x0, y0, x1, y1);
    game.sentries.forEach(function (sentry) { drawSentry(ctx, sentry, t, now); });
    drawPlayer(ctx, game, t, now);
    drawFogAndTorchlight(ctx, canvas, game, t, x0, y0, x1, y1, now);

    /* The exit glow burns through the dark: always huntable, never given. */
    var exitIdx = game.maze.exit.y * game.maze.cols + game.maze.exit.x;
    if (!game.visible[exitIdx]) drawExitPortal(ctx, game, t, now, true);

    drawParticles(ctx, game, t);
    drawCompass(ctx, game, t, now);

    /* Penalty flash and a soft vignette to close the frame. */
    if (game.flashUntil > now) {
      ctx.fillStyle = 'rgba(255, 70, 50, ' + (0.22 * (game.flashUntil - now) / 0.45) + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    var vignette = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.42,
      canvas.width / 2, canvas.height / 2, canvas.height * 0.95);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    /* Level banner at the start of a run. */
    if (game.bannerAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = game.bannerAlpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6, 26, 34, 0.82)';
      ctx.strokeStyle = 'rgba(255, 179, 71, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(canvas.width / 2 - 300, canvas.height - 92, 600, 76, 16);
      ctx.fill(); ctx.stroke();
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffe2ae';
      ctx.font = '700 34px Palatino, Georgia, serif';
      ctx.fillText('Level ' + (game.levelIndex + 1) + ' — ' + game.level.name,
        canvas.width / 2, canvas.height - 54);
      ctx.font = '600 16px "Segoe UI", sans-serif';
      ctx.fillStyle = '#c9ffee';
      ctx.fillText(game.level.blurb + '  Par ' + LL.formatTime(game.level.par) + ' for ★★★',
        canvas.width / 2, canvas.height - 28);
      ctx.restore();
    }
  };
})();
