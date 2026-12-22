'use strict';
/* KartRacer config: every tunable in one place. Original game, no assets. */
window.KR = window.KR || {};
KR.CFG = {
  viewW: 960, viewH: 600,
  worldW: 2000, worldH: 1250,
  laps: 3,
  kartCount: 8,
  trackHalfWidth: 62,
  shortcutHalfWidth: 34,
  playerMaxSpeed: 335,      // px/s on asphalt
  aiBaseSpeed: 312,
  reverseSpeed: 120,
  accel: 300,
  brake: 420,
  grip: 7.5,                // lateral velocity kill rate /s
  driftGrip: 2.1,
  steerRate: 2.9,           // rad/s at full lock, scaled by speed
  offTrackDrag: 1.9,        // extra drag multiplier off asphalt
  offTrackCap: 150,
  boostSpeed: 455,
  boostTime: 1.6,
  driftChargeTime: 0.85,    // seconds of drift for a mini-turbo
  itemRespawn: 6,
  countdownStep: 0.85,
  names: ['YOU', 'MILO', 'PIP', 'ZARA', 'OTTO', 'NINA', 'REX', 'LULU'],
  colors: ['#ffcf3f', '#ff5252', '#42a5f5', '#ab47bc', '#26a69a', '#ff8a3d', '#5c6bc0', '#ec407a'],
  darks:  ['#c79a12', '#b71c1c', '#1565c0', '#6a1b9a', '#00695c', '#d95f16', '#283593', '#ad1457'],
  items: ['boost', 'shield', 'slick', 'bubble'],
  itemLabel: { boost: 'TURBO', shield: 'SHIELD', slick: 'SLICK', bubble: 'BUBBLE' },
  itemIcon: { boost: '>>', shield: 'O', slick: '~', bubble: '*' },
};
// Deterministic RNG (mulberry32) so ?seed= scenes and tests are reproducible.
KR.rng = function (seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
KR.clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
KR.lerp = (a, b, t) => a + (b - a) * t;
KR.dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
KR.wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
KR.fmtTime = (s) => {
  if (!isFinite(s) || s == null) return '--:--.-';
  const m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
};
KR.ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
