/* Lumen Labyrinth level table: eight seeded descents, each harder for a reason.
   Size grows, loops (braid) first help then mislead, doors force detours for
   keys, sentries patrol the later halls, and par times tighten. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  LL.LEVELS = [
    {
      name: 'First Ember', cols: 13, rows: 10, seed: 1101, braid: 0.04,
      doors: 0, sentries: 0, traps: 0, par: 35,
      tools: { compass: 1, breaker: 0, oil: 0, hourglass: 0 },
      blurb: 'Learn the torch. Find the portal.'
    },
    {
      name: 'Bronze Door', cols: 15, rows: 11, seed: 2202, braid: 0.05,
      doors: 1, sentries: 0, traps: 2, par: 50,
      tools: { compass: 1, breaker: 0, oil: 1, hourglass: 0 },
      blurb: 'A locked door. The key is off the path.'
    },
    {
      name: 'Spike Gallery', cols: 17, rows: 12, seed: 3303, braid: 0.08,
      doors: 1, sentries: 0, traps: 6, par: 60,
      tools: { compass: 1, breaker: 1, oil: 1, hourglass: 0 },
      blurb: 'Spike floors bite for 3 seconds.'
    },
    {
      name: 'Warden\'s Round', cols: 19, rows: 13, seed: 4404, braid: 0.10,
      doors: 1, sentries: 1, traps: 5, par: 75,
      tools: { compass: 2, breaker: 1, oil: 1, hourglass: 1 },
      blurb: 'One sentry patrols. Caught costs 10s.'
    },
    {
      name: 'Twin Locks', cols: 21, rows: 14, seed: 5505, braid: 0.12,
      doors: 2, sentries: 1, traps: 7, par: 95,
      tools: { compass: 2, breaker: 1, oil: 1, hourglass: 1 },
      blurb: 'Two doors, two keys, one patrol.'
    },
    {
      name: 'The Long Dark', cols: 23, rows: 15, seed: 6606, braid: 0.14,
      doors: 2, sentries: 2, traps: 9, par: 115,
      tools: { compass: 2, breaker: 2, oil: 2, hourglass: 1 },
      blurb: 'Your light is small. The halls are not.'
    },
    {
      name: 'Crossed Patrols', cols: 25, rows: 16, seed: 7707, braid: 0.16,
      doors: 2, sentries: 3, traps: 11, par: 135,
      tools: { compass: 3, breaker: 2, oil: 2, hourglass: 2 },
      blurb: 'Three sentries. Time your crossings.'
    },
    {
      name: 'Heart of the Labyrinth', cols: 27, rows: 18, seed: 8808, braid: 0.18,
      doors: 3, sentries: 3, traps: 14, par: 170,
      tools: { compass: 3, breaker: 2, oil: 2, hourglass: 2 },
      blurb: 'Every lock, trap and warden at once.'
    }
  ];

  /* Star rating from the final counted time (penalties included). */
  LL.starsForTime = function (level, seconds) {
    if (seconds <= level.par) return 3;
    if (seconds <= level.par * 1.7) return 2;
    return 1;
  };

  LL.formatTime = function (seconds) {
    var total = Math.max(0, Math.floor(seconds));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };
})();
