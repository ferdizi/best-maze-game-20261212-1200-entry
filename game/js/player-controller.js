/* The runner: smooth acceleration movement with wall sliding, click-to-walk
   waypoint pathfinding, and step counting for the timed, counted run. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  var PLAYER_RADIUS = 0.3;      /* in cell units */
  var WALL_HALF = 0.09;         /* half thickness of a wall slab */
  var TOP_SPEED = 3.6;          /* cells per second */
  var ACCELERATION = 22;        /* cells per second squared */

  LL.createPlayer = function (maze) {
    return {
      x: maze.start.x + 0.5,
      y: maze.start.y + 0.5,
      vx: 0, vy: 0,
      facing: -Math.PI / 2,
      radius: PLAYER_RADIUS,
      distance: 0,
      steps: 0,
      stride: 0,
      waypointPath: null,
      waypointCell: null,
      slowUntil: 0,
      invulnerableUntil: 0,
      bobPhase: 0
    };
  };

  /* Wall slabs around the player as axis-aligned boxes, doors included. */
  function nearbyWallBoxes(maze, px, py) {
    var boxes = [];
    var cx = Math.floor(px), cy = Math.floor(py);
    for (var y = cy - 1; y <= cy + 1; y++) {
      for (var x = cx - 1; x <= cx + 1; x++) {
        var cell = LL.cellAt(maze, x, y);
        if (!cell) continue;
        if (cell.walls.n) boxes.push({ x0: x - WALL_HALF, y0: y - WALL_HALF, x1: x + 1 + WALL_HALF, y1: y + WALL_HALF });
        if (cell.walls.w) boxes.push({ x0: x - WALL_HALF, y0: y - WALL_HALF, x1: x + WALL_HALF, y1: y + 1 + WALL_HALF });
        if (x === maze.cols - 1 && cell.walls.e) {
          boxes.push({ x0: x + 1 - WALL_HALF, y0: y - WALL_HALF, x1: x + 1 + WALL_HALF, y1: y + 1 + WALL_HALF });
        }
        if (y === maze.rows - 1 && cell.walls.s) {
          boxes.push({ x0: x - WALL_HALF, y0: y + 1 - WALL_HALF, x1: x + 1 + WALL_HALF, y1: y + 1 + WALL_HALF });
        }
      }
    }
    maze.doors.forEach(function (door) {
      if (door.open) return;
      if (Math.abs(door.ax - cx) > 1 || Math.abs(door.ay - cy) > 1) return;
      if (door.ax === door.bx) { /* horizontal door slab between rows */
        var yEdge = Math.max(door.ay, door.by);
        boxes.push({ x0: door.ax - WALL_HALF, y0: yEdge - WALL_HALF, x1: door.ax + 1 + WALL_HALF, y1: yEdge + WALL_HALF });
      } else { /* vertical door slab between columns */
        var xEdge = Math.max(door.ax, door.bx);
        boxes.push({ x0: xEdge - WALL_HALF, y0: door.ay - WALL_HALF, x1: xEdge + WALL_HALF, y1: door.ay + 1 + WALL_HALF });
      }
    });
    return boxes;
  }

  /* Push the runner's circle out of one wall slab along the shortest
     escape direction, so corners slide instead of snagging or teleporting. */
  function resolveBox(player, box) {
    var r = player.radius;
    var nearX = Math.max(box.x0, Math.min(player.x, box.x1));
    var nearY = Math.max(box.y0, Math.min(player.y, box.y1));
    var dx = player.x - nearX;
    var dy = player.y - nearY;
    var distSq = dx * dx + dy * dy;
    if (distSq >= r * r) return;
    if (distSq > 0.000001) {
      var dist = Math.sqrt(distSq);
      player.x = nearX + (dx / dist) * r;
      player.y = nearY + (dy / dist) * r;
      return;
    }
    /* Centre inside the slab: leave by the nearest face. */
    var exits = [
      { push: player.x - box.x0 + r, axis: 'x', sign: -1 },
      { push: box.x1 - player.x + r, axis: 'x', sign: 1 },
      { push: player.y - box.y0 + r, axis: 'y', sign: -1 },
      { push: box.y1 - player.y + r, axis: 'y', sign: 1 }
    ];
    exits.sort(function (a, b) { return a.push - b.push; });
    var best = exits[0];
    if (best.axis === 'x') player.x += best.sign * best.push;
    else player.y += best.sign * best.push;
  }

  /* Move, then resolve against every nearby slab twice: the second pass
     settles corners where two walls meet. */
  function moveAndCollide(maze, player, dx, dy) {
    player.x += dx;
    player.y += dy;
    for (var pass = 0; pass < 2; pass++) {
      var boxes = nearbyWallBoxes(maze, player.x, player.y);
      for (var i = 0; i < boxes.length; i++) resolveBox(player, boxes[i]);
    }
    /* The outer wall is absolute, whatever the slabs say. */
    player.x = Math.max(player.radius, Math.min(maze.cols - player.radius, player.x));
    player.y = Math.max(player.radius, Math.min(maze.rows - player.radius, player.y));
  }

  /* Set a click waypoint: shortest open route to that cell, doors respected. */
  LL.setWaypoint = function (maze, player, cellX, cellY) {
    var fromX = Math.floor(player.x), fromY = Math.floor(player.y);
    var path = LL.bfsPath(maze, fromX, fromY, cellX, cellY, false);
    if (!path || path.length < 2) {
      player.waypointPath = null;
      player.waypointCell = null;
      return false;
    }
    player.waypointPath = path.slice(1);
    player.waypointCell = { x: cellX, y: cellY };
    return true;
  };

  LL.clearWaypoint = function (player) {
    player.waypointPath = null;
    player.waypointCell = null;
  };

  /* Advance the runner. input is {x, y} in -1..1 from keys; with no keys
     held the runner follows its waypoint. Returns events for sound/feel. */
  LL.updatePlayer = function (maze, player, input, dt, now) {
    var events = { stepped: false, arrived: false };
    var wantX = input.x, wantY = input.y;
    var manual = wantX !== 0 || wantY !== 0;
    if (manual) {
      LL.clearWaypoint(player);
    } else if (player.waypointPath && player.waypointPath.length > 0) {
      var target = player.waypointPath[0];
      var tx = target.x + 0.5 - player.x;
      var ty = target.y + 0.5 - player.y;
      var dist = Math.hypot(tx, ty);
      if (dist < 0.14) {
        player.waypointPath.shift();
        if (player.waypointPath.length === 0) {
          LL.clearWaypoint(player);
          events.arrived = true;
        }
      } else {
        wantX = tx / dist;
        wantY = ty / dist;
      }
    }

    var speedCap = TOP_SPEED * (now < player.slowUntil ? 0.45 : 1);
    var wantLen = Math.hypot(wantX, wantY);
    var goalVx = 0, goalVy = 0;
    if (wantLen > 0.01) {
      goalVx = (wantX / wantLen) * speedCap;
      goalVy = (wantY / wantLen) * speedCap;
      player.facing = Math.atan2(wantY, wantX);
    }
    var blend = Math.min(1, ACCELERATION * dt / TOP_SPEED);
    player.vx += (goalVx - player.vx) * blend;
    player.vy += (goalVy - player.vy) * blend;
    if (Math.abs(player.vx) < 0.01) player.vx = 0;
    if (Math.abs(player.vy) < 0.01) player.vy = 0;

    var beforeX = player.x, beforeY = player.y;
    moveAndCollide(maze, player, player.vx * dt, player.vy * dt);

    var moved = Math.hypot(player.x - beforeX, player.y - beforeY);
    player.distance += moved;
    player.steps = Math.floor(player.distance);
    player.stride += moved;
    if (player.stride > 0.55 && moved > 0.001) {
      player.stride = 0;
      events.stepped = true;
    }
    player.bobPhase += moved * 9;
    player.moving = moved > 0.0005;
    player.speedNow = dt > 0 ? moved / dt : 0;
    return events;
  };

  /* Which cell the runner stands in, for pickups, traps and the exit. */
  LL.playerCell = function (player) {
    return { x: Math.floor(player.x), y: Math.floor(player.y) };
  };
})();
