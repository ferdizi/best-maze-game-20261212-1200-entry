/* The corner map that fills in as you explore: dark where you have never
   been, lit stone where you have, your amber dot, the exit always faintly
   pulsing so the way out is worth finding but never lost. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  LL.drawMinimap = function (canvas, game, now) {
    var ctx = canvas.getContext('2d');
    var maze = game.maze;
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d2733';
    ctx.fillRect(0, 0, W, H);

    var pad = 8;
    var cell = Math.min((W - pad * 2) / maze.cols, (H - pad * 2) / maze.rows);
    var ox = (W - cell * maze.cols) / 2;
    var oy = (H - cell * maze.rows) / 2;

    /* Explored floor first, then the walls the runner has actually seen. */
    var x, y;
    for (y = 0; y < maze.rows; y++) {
      for (x = 0; x < maze.cols; x++) {
        if (!game.explored[y * maze.cols + x]) continue;
        var seen = game.visible[y * maze.cols + x];
        ctx.fillStyle = seen ? '#3d8494' : '#2a5a68';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
    ctx.strokeStyle = 'rgba(196, 242, 232, 0.95)';
    ctx.lineWidth = Math.max(1, cell * 0.16);
    ctx.beginPath();
    for (y = 0; y < maze.rows; y++) {
      for (x = 0; x < maze.cols; x++) {
        if (!game.explored[y * maze.cols + x]) continue;
        var c = LL.cellAt(maze, x, y);
        var px = ox + x * cell, py = oy + y * cell;
        if (c.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
        if (c.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
        if (x === maze.cols - 1 && c.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
        if (y === maze.rows - 1 && c.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      }
    }
    ctx.stroke();

    /* Bronze doors the runner has found. */
    maze.doors.forEach(function (door) {
      if (!game.explored[door.ay * maze.cols + door.ax] &&
          !game.explored[door.by * maze.cols + door.bx]) return;
      ctx.strokeStyle = door.open ? 'rgba(95,242,200,0.5)' : '#e0a458';
      ctx.lineWidth = Math.max(1.6, cell * 0.3);
      ctx.beginPath();
      if (door.ax === door.bx) {
        var yEdge = oy + Math.max(door.ay, door.by) * cell;
        ctx.moveTo(ox + door.ax * cell, yEdge);
        ctx.lineTo(ox + (door.ax + 1) * cell, yEdge);
      } else {
        var xEdge = ox + Math.max(door.ax, door.bx) * cell;
        ctx.moveTo(xEdge, oy + door.ay * cell);
        ctx.lineTo(xEdge, oy + (door.ay + 1) * cell);
      }
      ctx.stroke();
    });

    function dot(cx, cy, r, fill, glow) {
      ctx.save();
      if (glow) { ctx.shadowColor = fill; ctx.shadowBlur = 8; }
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(ox + cx * cell, oy + cy * cell, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    (maze.chests || []).forEach(function (chest) {
      if (chest.opened || !game.explored[chest.y * maze.cols + chest.x]) return;
      dot(chest.x + 0.5, chest.y + 0.5, Math.max(2.6, cell * 0.3), '#ffb347', true);
    });
    maze.keys.forEach(function (key) {
      if (key.taken || !game.explored[key.y * maze.cols + key.x]) return;
      dot(key.x + 0.5, key.y + 0.5, Math.max(2.4, cell * 0.26), '#ffd94d', true);
    });
    game.sentries.forEach(function (sentry) {
      var sx = Math.floor(sentry.x), sy = Math.floor(sentry.y);
      if (!game.explored[sy * maze.cols + sx]) return;
      dot(sentry.x, sentry.y, Math.max(2.6, cell * 0.3), '#ff6b5e', true);
    });

    /* Exit: always on the map, breathing so the eye finds it. */
    var pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
    dot(maze.exit.x + 0.5, maze.exit.y + 0.5, Math.max(3.4, cell * 0.42) * pulse, '#5ff2c8', true);
    ctx.strokeStyle = 'rgba(95, 242, 200, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ox + (maze.exit.x + 0.5) * cell, oy + (maze.exit.y + 0.5) * cell,
      Math.max(5, cell * 0.62) * pulse, 0, Math.PI * 2);
    ctx.stroke();

    /* The runner, with a facing tick. */
    dot(game.player.x, game.player.y, Math.max(3, cell * 0.34), '#ffb347', true);
    ctx.strokeStyle = '#ffe2ae';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + game.player.x * cell, oy + game.player.y * cell);
    ctx.lineTo(
      ox + (game.player.x + Math.cos(game.player.facing) * 0.55) * cell,
      oy + (game.player.y + Math.sin(game.player.facing) * 0.55) * cell
    );
    ctx.stroke();
  };
})();
