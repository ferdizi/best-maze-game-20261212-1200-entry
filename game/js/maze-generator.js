/* Seeded maze generation: recursive backtracker, braiding for loops, then
   placement of the exit, bronze doors with off-path keys, sentry patrols,
   spike traps and tool pickups. Same seed, same labyrinth, every run. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  var DIRS = [
    { name: 'n', dx: 0, dy: -1, opp: 's' },
    { name: 'e', dx: 1, dy: 0, opp: 'w' },
    { name: 's', dx: 0, dy: 1, opp: 'n' },
    { name: 'w', dx: -1, dy: 0, opp: 'e' }
  ];
  LL.DIRS = DIRS;

  /* Small deterministic PRNG so a level is identical for every player. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  LL.mulberry32 = mulberry32;

  function cellAt(maze, x, y) {
    if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
    return maze.cells[y * maze.cols + x];
  }
  LL.cellAt = cellAt;

  function edgeKey(ax, ay, bx, by) {
    if (ax < bx || (ax === bx && ay < by)) return ax + ',' + ay + '|' + bx + ',' + by;
    return bx + ',' + by + '|' + ax + ',' + ay;
  }
  LL.edgeKey = edgeKey;

  /* Can the runner cross from (x,y) in direction dir? Walls block, and a
     closed bronze door blocks unless ignoreDoors is set. */
  function canCross(maze, x, y, dir, ignoreDoors) {
    var cell = cellAt(maze, x, y);
    if (!cell || cell.walls[dir.name]) return false;
    var nx = x + dir.dx, ny = y + dir.dy;
    if (!cellAt(maze, nx, ny)) return false;
    if (!ignoreDoors) {
      var door = maze.doorByEdge[edgeKey(x, y, nx, ny)];
      if (door && !door.open) return false;
    }
    return true;
  }
  LL.canCross = canCross;

  /* Breadth-first distances and parents from a cell. */
  function bfsField(maze, sx, sy, ignoreDoors) {
    var dist = new Int32Array(maze.cols * maze.rows).fill(-1);
    var prev = new Int32Array(maze.cols * maze.rows).fill(-1);
    var queue = [sy * maze.cols + sx];
    dist[queue[0]] = 0;
    for (var head = 0; head < queue.length; head++) {
      var idx = queue[head];
      var x = idx % maze.cols, y = Math.floor(idx / maze.cols);
      for (var d = 0; d < 4; d++) {
        var dir = DIRS[d];
        if (!canCross(maze, x, y, dir, ignoreDoors)) continue;
        var nIdx = (y + dir.dy) * maze.cols + (x + dir.dx);
        if (dist[nIdx] === -1) {
          dist[nIdx] = dist[idx] + 1;
          prev[nIdx] = idx;
          queue.push(nIdx);
        }
      }
    }
    return { dist: dist, prev: prev };
  }
  LL.bfsField = bfsField;

  /* Shortest cell path from a to b, or null when a door seals the way. */
  function bfsPath(maze, ax, ay, bx, by, ignoreDoors) {
    var field = bfsField(maze, ax, ay, ignoreDoors);
    var target = by * maze.cols + bx;
    if (field.dist[target] === -1) return null;
    var path = [];
    var cur = target;
    while (cur !== -1) {
      path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
      cur = field.prev[cur];
    }
    path.reverse();
    return path;
  }
  LL.bfsPath = bfsPath;

  function carveMaze(level, rand) {
    var cols = level.cols, rows = level.rows;
    var cells = [];
    var x, y, i;
    for (y = 0; y < rows; y++) {
      for (x = 0; x < cols; x++) {
        cells.push({ x: x, y: y, walls: { n: true, e: true, s: true, w: true } });
      }
    }
    var maze = { cols: cols, rows: rows, cells: cells, doorByEdge: {} };
    var visited = new Uint8Array(cols * rows);
    var stack = [{ x: 0, y: 0 }];
    visited[0] = 1;
    while (stack.length > 0) {
      var top = stack[stack.length - 1];
      var options = [];
      for (i = 0; i < 4; i++) {
        var dir = DIRS[i];
        var nx = top.x + dir.dx, ny = top.y + dir.dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (!visited[ny * cols + nx]) options.push(dir);
      }
      if (options.length === 0) { stack.pop(); continue; }
      var pick = options[Math.floor(rand() * options.length)];
      var here = cellAt(maze, top.x, top.y);
      var next = cellAt(maze, top.x + pick.dx, top.y + pick.dy);
      here.walls[pick.name] = false;
      next.walls[pick.opp] = false;
      visited[next.y * cols + next.x] = 1;
      stack.push({ x: next.x, y: next.y });
    }
    /* Braid: knock through some dead-end walls so loops offer route choices
       (and a sentry can be dodged around a block). */
    for (i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var wallCount = (cell.walls.n ? 1 : 0) + (cell.walls.e ? 1 : 0) +
        (cell.walls.s ? 1 : 0) + (cell.walls.w ? 1 : 0);
      if (wallCount !== 3 || rand() > level.braid * 4) continue;
      var closed = DIRS.filter(function (d) {
        return cell.walls[d.name] && cellAt(maze, cell.x + d.dx, cell.y + d.dy);
      });
      if (closed.length === 0) continue;
      var knock = closed[Math.floor(rand() * closed.length)];
      cell.walls[knock.name] = false;
      cellAt(maze, cell.x + knock.dx, cell.y + knock.dy).walls[knock.opp] = false;
    }
    return maze;
  }

  function placeDoorsAndKeys(maze, level, rand, solution) {
    maze.doors = [];
    maze.keys = [];
    if (level.doors === 0) return;
    var usedKeyCells = {};
    for (var i = 0; i < level.doors; i++) {
      var frac = (i + 1) / (level.doors + 1);
      var at = Math.max(2, Math.min(solution.length - 3, Math.floor(solution.length * frac)));
      var a = solution[at], b = solution[at + 1];
      var door = { ax: a.x, ay: a.y, bx: b.x, by: b.y, open: false, openAnim: 0 };
      maze.doors.push(door);
      maze.doorByEdge[edgeKey(a.x, a.y, b.x, b.y)] = door;
    }
    /* Each key hides in the region reachable before its door, as far off the
       solution path as we can put it: a real detour decision. */
    var onSolution = {};
    solution.forEach(function (c) { onSolution[c.x + ',' + c.y] = true; });
    for (var d = 0; d < maze.doors.length; d++) {
      maze.doors.forEach(function (dr, j) { dr.open = j < d; });
      var field = bfsField(maze, maze.start.x, maze.start.y, false);
      var best = null, bestScore = -1;
      for (var idx = 0; idx < maze.cells.length; idx++) {
        var cell = maze.cells[idx];
        if (field.dist[idx] < 4) continue;
        if (onSolution[cell.x + ',' + cell.y]) continue;
        if (usedKeyCells[cell.x + ',' + cell.y]) continue;
        if (cell.x === maze.exit.x && cell.y === maze.exit.y) continue;
        var walls = (cell.walls.n ? 1 : 0) + (cell.walls.e ? 1 : 0) +
          (cell.walls.s ? 1 : 0) + (cell.walls.w ? 1 : 0);
        var score = field.dist[idx] + (walls === 3 ? 14 : 0) + rand() * 6;
        if (score > bestScore) { bestScore = score; best = cell; }
      }
      if (best) {
        maze.keys.push({ x: best.x, y: best.y, taken: false });
        usedKeyCells[best.x + ',' + best.y] = true;
      }
    }
    maze.doors.forEach(function (dr) { dr.open = false; dr.openAnim = 0; });
  }

  function placeSentries(maze, level, rand) {
    maze.sentrySpawns = [];
    if (level.sentries === 0) return;
    var field = bfsField(maze, maze.start.x, maze.start.y, true);
    var maxDist = 0;
    field.dist.forEach(function (v) { if (v > maxDist) maxDist = v; });
    var anchors = [];
    for (var s = 0; s < level.sentries; s++) {
      var anchor = null;
      for (var tries = 0; tries < 80 && !anchor; tries++) {
        var cx = Math.floor(rand() * maze.cols);
        var cy = Math.floor(rand() * maze.rows);
        var dist = field.dist[cy * maze.cols + cx];
        if (dist < maxDist * 0.38) continue;
        if (cx === maze.exit.x && cy === maze.exit.y) continue;
        var tooClose = anchors.some(function (p) {
          return Math.abs(p.x - cx) + Math.abs(p.y - cy) < 7;
        });
        if (!tooClose) anchor = { x: cx, y: cy };
      }
      if (!anchor) continue;
      anchors.push(anchor);
      /* Patrol between the anchor and a cell a good walk away, never through
         a bronze door, so the route stays readable. */
      var local = bfsField(maze, anchor.x, anchor.y, false);
      var far = null, farScore = -1;
      for (var idx = 0; idx < maze.cells.length; idx++) {
        var dd = local.dist[idx];
        if (dd < 5 || dd > 11) continue;
        var score = dd + rand() * 4;
        if (score > farScore) {
          farScore = score;
          far = { x: idx % maze.cols, y: Math.floor(idx / maze.cols) };
        }
      }
      if (!far) continue;
      var path = bfsPath(maze, anchor.x, anchor.y, far.x, far.y, false);
      if (path && path.length > 3) maze.sentrySpawns.push({ path: path });
    }
  }

  function placeTrapsAndPickups(maze, level, rand, solution) {
    maze.traps = [];
    maze.pickups = [];
    var taken = {};
    taken[maze.start.x + ',' + maze.start.y] = true;
    taken[maze.exit.x + ',' + maze.exit.y] = true;
    maze.keys.forEach(function (k) { taken[k.x + ',' + k.y] = true; });
    var onSolution = {};
    solution.forEach(function (c) { onSolution[c.x + ',' + c.y] = true; });

    var guard = 0;
    while (maze.traps.length < level.traps && guard++ < 400) {
      var tx = Math.floor(rand() * maze.cols);
      var ty = Math.floor(rand() * maze.rows);
      var key = tx + ',' + ty;
      if (taken[key]) continue;
      /* Half the spikes guard the true route; the rest punish wandering. */
      var wantOnPath = maze.traps.length % 2 === 0;
      if (wantOnPath !== !!onSolution[key] && rand() < 0.8) continue;
      taken[key] = true;
      maze.traps.push({ x: tx, y: ty, cool: 0, phase: rand() * Math.PI * 2 });
    }

    var kinds = ['compass', 'oil', 'breaker', 'hourglass', 'compass', 'oil'];
    var deadEnds = maze.cells.filter(function (cell) {
      var walls = (cell.walls.n ? 1 : 0) + (cell.walls.e ? 1 : 0) +
        (cell.walls.s ? 1 : 0) + (cell.walls.w ? 1 : 0);
      return walls === 3 && !taken[cell.x + ',' + cell.y];
    });
    for (var i = 0; i < Math.min(kinds.length, 2 + level.doors + level.sentries); i++) {
      if (deadEnds.length === 0) break;
      var at = Math.floor(rand() * deadEnds.length);
      var cell = deadEnds.splice(at, 1)[0];
      maze.pickups.push({ x: cell.x, y: cell.y, kind: kinds[i], taken: false });
    }
  }

  /* Treasure chests reward the detour: dead ends and far off-path corners
     hide gold, so a wrong turn can still pay. */
  function placeTreasureChests(maze, level, rand, solution) {
    maze.chests = [];
    var taken = {};
    taken[maze.start.x + ',' + maze.start.y] = true;
    taken[maze.exit.x + ',' + maze.exit.y] = true;
    maze.keys.forEach(function (k) { taken[k.x + ',' + k.y] = true; });
    maze.traps.forEach(function (t) { taken[t.x + ',' + t.y] = true; });
    maze.pickups.forEach(function (p) { taken[p.x + ',' + p.y] = true; });
    var onSolution = {};
    solution.forEach(function (c) { onSolution[c.x + ',' + c.y] = true; });
    var field = bfsField(maze, maze.start.x, maze.start.y, true);
    var candidates = maze.cells.filter(function (cell) {
      if (taken[cell.x + ',' + cell.y]) return false;
      var walls = (cell.walls.n ? 1 : 0) + (cell.walls.e ? 1 : 0) +
        (cell.walls.s ? 1 : 0) + (cell.walls.w ? 1 : 0);
      return walls === 3 || !onSolution[cell.x + ',' + cell.y];
    }).map(function (cell) {
      var walls = (cell.walls.n ? 1 : 0) + (cell.walls.e ? 1 : 0) +
        (cell.walls.s ? 1 : 0) + (cell.walls.w ? 1 : 0);
      return {
        cell: cell,
        score: field.dist[cell.y * maze.cols + cell.x] +
          (walls === 3 ? 16 : 0) + rand() * 10
      };
    }).sort(function (a, b) { return b.score - a.score; });
    var want = 3 + level.doors + level.sentries;
    for (var i = 0; i < candidates.length && maze.chests.length < want; i++) {
      var cell = candidates[i].cell;
      var tooClose = maze.chests.some(function (c) {
        return Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) < 5;
      });
      if (tooClose) continue;
      maze.chests.push({
        x: cell.x, y: cell.y, opened: false,
        gold: 40 + Math.floor(rand() * 5) * 20,
        phase: rand() * Math.PI * 2
      });
    }
  }

  /* Build one complete level: maze, exit at the far end of the longest walk,
     doors, keys, patrols, traps, pickups, chests, and the solution path. */
  LL.generateMaze = function (level) {
    var rand = mulberry32(level.seed);
    var maze = carveMaze(level, rand);
    maze.start = { x: 0, y: level.rows - 1 };
    var field = bfsField(maze, maze.start.x, maze.start.y, true);
    var exitIdx = 0;
    for (var i = 0; i < field.dist.length; i++) {
      if (field.dist[i] > field.dist[exitIdx]) exitIdx = i;
    }
    maze.exit = { x: exitIdx % maze.cols, y: Math.floor(exitIdx / maze.cols) };
    maze.solution = bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y, true);
    placeDoorsAndKeys(maze, level, rand, maze.solution);
    placeSentries(maze, level, rand);
    placeTrapsAndPickups(maze, level, rand, maze.solution);
    placeTreasureChests(maze, level, rand, maze.solution);
    return maze;
  };
})();
