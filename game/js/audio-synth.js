/* Every sound is synthesized with WebAudio: footsteps, keys, bronze doors,
   spike traps, sentry alarms, the finish chime and a soft ambient pad.
   No audio files, no network. The context starts on the first input. */
(function () {
  'use strict';
  window.LL = window.LL || {};

  var ctx = null;
  var master = null;
  var muted = false;
  var ambientNodes = null;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!ensureContext()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, gain, filterFreq, delay) {
    if (!ensureContext()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start(t0);
  }

  LL.audio = {
    unlock: function () { ensureContext(); },
    setMuted: function (value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted: function () { return muted; },

    /* Soft stone footstep, pitch wandering a little each stride. */
    step: function () {
      noiseBurst(0.07, 0.05, 420 + Math.random() * 160);
    },
    click: function () { tone(660, 0.06, 'triangle', 0.08); },
    keyPickup: function () {
      tone(1180, 0.12, 'triangle', 0.16);
      tone(1568, 0.2, 'triangle', 0.16, null, 0.07);
    },
    pickup: function () {
      tone(880, 0.1, 'sine', 0.14);
      tone(1174, 0.16, 'sine', 0.14, null, 0.06);
    },
    doorOpen: function () {
      noiseBurst(0.45, 0.12, 300);
      tone(98, 0.5, 'sawtooth', 0.05, 65);
      tone(523, 0.18, 'triangle', 0.1, null, 0.3);
    },
    doorLocked: function () {
      tone(140, 0.12, 'square', 0.07);
      tone(110, 0.16, 'square', 0.07, null, 0.1);
    },
    trapSnap: function () {
      noiseBurst(0.09, 0.2, 2600);
      tone(220, 0.22, 'sawtooth', 0.12, 90);
    },
    sentryAlert: function () {
      tone(740, 0.14, 'square', 0.06);
      tone(740, 0.14, 'square', 0.06, null, 0.18);
    },
    caught: function () {
      tone(392, 0.3, 'sawtooth', 0.14, 196);
      noiseBurst(0.3, 0.14, 700);
    },
    wallBreak: function () {
      noiseBurst(0.35, 0.24, 500);
      tone(70, 0.35, 'sine', 0.22, 40);
    },
    compassPulse: function () {
      tone(1046, 0.5, 'sine', 0.1, 1568);
    },
    hourglass: function () {
      tone(1568, 0.7, 'sine', 0.09, 784);
      tone(2093, 0.7, 'sine', 0.05, 1046, 0.05);
    },
    oilFlare: function () {
      noiseBurst(0.3, 0.08, 1400);
      tone(330, 0.35, 'triangle', 0.08, 494);
    },
    deadEnd: function () {
      tone(196, 0.18, 'triangle', 0.05, 165);
    },
    finish: function () {
      var notes = [523, 659, 784, 1046, 1318];
      notes.forEach(function (freq, i) {
        tone(freq, 0.55, 'triangle', 0.16, null, i * 0.11);
      });
      noiseBurst(0.6, 0.05, 3200, 0.1);
    },

    /* Low breathing pad under the run; two detuned triangles through a
       slow filter sweep, quiet enough to forget until it stops. */
    startAmbient: function () {
      if (!ensureContext() || ambientNodes) return;
      var g = ctx.createGain();
      g.gain.value = 0.035;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      var lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      var lfoGain = ctx.createGain();
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
      var oscA = ctx.createOscillator();
      oscA.type = 'triangle'; oscA.frequency.value = 110;
      var oscB = ctx.createOscillator();
      oscB.type = 'triangle'; oscB.frequency.value = 164.8;
      oscA.connect(filter); oscB.connect(filter);
      filter.connect(g); g.connect(master);
      oscA.start(); oscB.start(); lfo.start();
      ambientNodes = { oscA: oscA, oscB: oscB, lfo: lfo, gain: g };
    },
    stopAmbient: function () {
      if (!ambientNodes) return;
      var nodes = ambientNodes;
      ambientNodes = null;
      nodes.gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
      setTimeout(function () {
        try { nodes.oscA.stop(); nodes.oscB.stop(); nodes.lfo.stop(); } catch (e) { /* already stopped */ }
      }, 500);
    }
  };
})();
