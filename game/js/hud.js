/* DOM heads-up display: run stats, tool charges, toasts, the level-select
   grid and the finish panel. Canvas draws the maze; this draws the numbers
   that prove the run is timed and counted. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  function el(id) { return document.getElementById(id); }
  var toastTimer = null;

  LL.hud = {
    showToast: function (message, bad) {
      var toast = el('toast');
      toast.textContent = message;
      toast.className = 'show' + (bad ? ' bad' : '');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.className = ''; }, 2600);
    },

    updateStats: function (game, progress) {
      el('hudLevel').textContent = (game.levelIndex + 1) + ' / ' + LL.LEVELS.length;
      el('hudTime').textContent = LL.formatTime(game.elapsed + game.penaltySeconds);
      el('hudSteps').textContent = String(game.player.steps);
      el('hudKeys').textContent = String(game.keysHeld);
      el('hudGold').textContent = String(game.gold || 0);
      var stars = 0;
      progress.stars.forEach(function (s) { stars += s || 0; });
      el('hudStars').textContent = stars + ' / ' + (LL.LEVELS.length * 3);
      el('runTotals').textContent =
        'Run total: ' + LL.formatTime(progress.totalTime) + ' · ' + progress.totalSteps + ' steps';
    },

    updateTools: function (game, now) {
      var map = [
        ['toolCompass', 'chargeCompass', game.tools.compass, now < game.compassUntil],
        ['toolBreaker', 'chargeBreaker', game.tools.breaker, false],
        ['toolOil', 'chargeOil', game.tools.oil, now < game.oilUntil],
        ['toolHourglass', 'chargeHourglass', game.tools.hourglass, now < game.freezeUntil]
      ];
      map.forEach(function (row) {
        el(row[1]).textContent = '×' + row[2];
        el(row[0]).className = 'tool' + (row[2] <= 0 ? ' empty' : '') + (row[3] ? ' active' : '');
      });
    },

    updateObjective: function (game) {
      var closedDoors = game.maze.doors.filter(function (d) { return !d.open; }).length;
      var text = 'Reach the glowing exit portal.';
      if (closedDoors > 0 && game.keysHeld === 0) {
        text = 'A bronze door bars the way. Find a gold key off the main path.';
      } else if (closedDoors > 0) {
        text = 'You hold a key. Touch the bronze door to open it.';
      } else if (game.sentries.length > 0) {
        text = 'Wardens patrol these halls. Caught costs 10 seconds.';
      }
      el('objectiveText').textContent = text;
      el('parText').textContent =
        'Level ' + (game.levelIndex + 1) + ' · ' + game.level.name +
        ' · par ' + LL.formatTime(game.level.par) + ' for ★★★';
    },

    buildLevelGrid: function (progress, currentIndex, onPick) {
      var grid = el('levelGrid');
      grid.innerHTML = '';
      LL.LEVELS.forEach(function (level, i) {
        var unlocked = i === 0 || (progress.stars[i - 1] || 0) > 0 || progress.unlocked > i;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'levelCard' + (unlocked ? '' : ' locked') +
          (i === currentIndex ? ' current' : '');
        var stars = progress.stars[i] || 0;
        var starHtml = '';
        for (var s = 0; s < 3; s++) {
          starHtml += s < stars ? '★' : '<span class="dim">★</span>';
        }
        var best = progress.best[i]
          ? 'Best ' + LL.formatTime(progress.best[i])
          : 'Par ' + LL.formatTime(level.par);
        card.innerHTML =
          '<div class="lvNum">Level ' + (i + 1) + (unlocked ? '' : ' · locked') + '</div>' +
          '<div class="lvName">' + level.name + '</div>' +
          '<div class="lvMeta">' + level.cols + '×' + level.rows + ' maze · ' +
          level.doors + (level.doors === 1 ? ' door' : ' doors') + ' · ' +
          level.sentries + (level.sentries === 1 ? ' warden' : ' wardens') + '<br>' + best + '</div>' +
          '<div class="lvStars">' + starHtml + '</div>';
        if (unlocked) {
          card.addEventListener('click', function () { onPick(i); });
        }
        grid.appendChild(card);
      });
    },

    showFinish: function (game, stars, isLastLevel) {
      el('finishTitle').textContent = isLastLevel
        ? 'The labyrinth is yours'
        : 'You found the way out';
      var starHtml = '';
      for (var s = 0; s < 3; s++) {
        starHtml += s < stars ? '★' : '<span class="dim">★</span>';
      }
      el('finishStars').innerHTML = starHtml;
      var total = game.elapsed + game.penaltySeconds;
      el('finishStats').innerHTML =
        '<span class="k">Level</span><span class="v">' + (game.levelIndex + 1) + ' · ' + game.level.name + '</span>' +
        '<span class="k">Time</span><span class="v">' + LL.formatTime(total) + '</span>' +
        '<span class="k">Par for ★★★</span><span class="v">' + LL.formatTime(game.level.par) + '</span>' +
        '<span class="k">Steps</span><span class="v">' + game.player.steps + '</span>' +
        '<span class="k">Penalties</span><span class="v">+' + game.penaltySeconds + 's</span>' +
        '<span class="k">Keys used</span><span class="v">' + game.keysUsed + '</span>' +
        '<span class="k">Gold looted</span><span class="v">' + (game.gold || 0) +
        ' (' + (game.chestsOpened || 0) + ' chests)</span>';
      el('btnNext').textContent = isLastLevel ? 'Play again' : 'Next level';
      el('finishPanel').classList.remove('hidden');
    },

    hideOverlays: function () {
      ['levelPanel', 'finishPanel', 'pausePanel'].forEach(function (id) {
        el(id).classList.add('hidden');
      });
    },
    showLevels: function () { el('levelPanel').classList.remove('hidden'); },
    showPause: function () { el('pausePanel').classList.remove('hidden'); },
    hidePause: function () { el('pausePanel').classList.add('hidden'); }
  };
})();
