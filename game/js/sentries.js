/* Warden sentries patrol fixed routes through the later labyrinths.
   They are slower than the runner but relentless: touch one and the run
   pays 10 seconds and restarts from the last checkpoint. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  var SENTRY_SPEED = 1.55;   /* cells per second, slower than the runner */
  var CATCH_RADIUS = 0.52;
  var ALERT_RADIUS = 2.6;

  LL.createSentries = function (maze) {
    return maze.sentrySpawns.map(function (spawn, i) {
      var first = spawn.path[0];
      return {
        path: spawn.path,
        index: 0,
        direction: 1,
        x: first.x + 0.5,
        y: first.y + 0.5,
        facing: 0,
        alert: false,
        alertCooldown: 0,
        phase: i * 1.7,
        frozen: false
      };
    });
  };

  /* Walk the patrol route cell centre to cell centre, ping-ponging at the
     ends with a short menacing pause. Frozen sentries hold still (hourglass). */
  LL.updateSentries = function (sentries, player, dt, frozen) {
    var events = { alerted: false, caught: false };
    sentries.forEach(function (sentry) {
      sentry.frozen = frozen;
      if (!frozen && sentry.path.length > 1) {
        var target = sentry.path[sentry.index];
        var tx = target.x + 0.5 - sentry.x;
        var ty = target.y + 0.5 - sentry.y;
        var dist = Math.hypot(tx, ty);
        if (dist < 0.05) {
          sentry.index += sentry.direction;
          if (sentry.index >= sentry.path.length - 1) {
            sentry.index = sentry.path.length - 1;
            sentry.direction = -1;
          } else if (sentry.index <= 0) {
            sentry.index = 0;
            sentry.direction = 1;
          }
        } else {
          var step = Math.min(dist, SENTRY_SPEED * dt);
          sentry.x += (tx / dist) * step;
          sentry.y += (ty / dist) * step;
          sentry.facing = Math.atan2(ty, tx);
        }
      }
      var toPlayer = Math.hypot(player.x - sentry.x, player.y - sentry.y);
      var wasAlert = sentry.alert;
      sentry.alert = toPlayer < ALERT_RADIUS;
      sentry.alertCooldown = Math.max(0, sentry.alertCooldown - dt);
      if (sentry.alert && !wasAlert && sentry.alertCooldown === 0) {
        events.alerted = true;
        sentry.alertCooldown = 4;
      }
      if (!frozen && toPlayer < CATCH_RADIUS) events.caught = true;
    });
    return events;
  };
})();
