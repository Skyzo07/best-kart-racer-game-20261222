'use strict';
/* Track: a closed Catmull-Rom loop sampled once; all logic (progress, AI
   racing line, off-track, minimap) reads these samples. A dirt shortcut
   chord cuts the west hairpin: shorter, narrower, slower surface. */
KR.Track = (function () {
  const CTRL = [
    [375, 1025], [813, 1069], [1250, 1044], [1625, 956], [1781, 706],
    [1663, 475], [1356, 544], [1131, 375], [1194, 188], [881, 135],
    [563, 225], [656, 456], [431, 606], [231, 531], [206, 813],
  ];
  const SAMPLES_PER_SEG = 26;
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ];
  }
  const pts = [];
  for (let i = 0; i < CTRL.length; i++) {
    const p0 = CTRL[(i - 1 + CTRL.length) % CTRL.length], p1 = CTRL[i];
    const p2 = CTRL[(i + 1) % CTRL.length], p3 = CTRL[(i + 2) % CTRL.length];
    for (let j = 0; j < SAMPLES_PER_SEG; j++) pts.push(catmull(p0, p1, p2, p3, j / SAMPLES_PER_SEG));
  }
  const N = pts.length;
  const tang = [], norm = [], curve = [];
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    tang.push([dx, dy]); norm.push([-dy, dx]);
  }
  for (let i = 0; i < N; i++) {
    const a = tang[(i - 6 + N) % N], b = tang[(i + 6) % N];
    curve.push(Math.abs(KR.wrapAngle(Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0]))));
  }
  // Shortcut: from the infield kink (ctrl 11) to the west straight (ctrl 14).
  const SC_A = CTRL[11].slice(), SC_B = CTRL[14].slice();
  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / L2; t = KR.clamp(t, 0, 1);
    const cx = ax + dx * t, cy = ay + dy * t;
    return { d: Math.hypot(px - cx, py - cy), t, cx, cy };
  }
  // Nearest sample near a hint index (window search keeps progress honest:
  // you cannot teleport progress by cutting across the infield).
  function nearest(x, y, hint) {
    let best = hint, bd = Infinity;
    // Window stays narrow (+-13 samples ~170px of track): a wider window
    // lets the search snap to a folded-back part of the loop across the
    // infield, teleporting progress and sending AI targets cross-country.
    for (let o = -13; o <= 13; o++) {
      const i = ((hint + o) % N + N) % N;
      const d = KR.dist2(x, y, pts[i][0], pts[i][1]);
      if (d < bd) { bd = d; best = i; }
    }
    return { idx: best, dist: Math.sqrt(bd) };
  }
  function nearestGlobal(x, y) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < N; i += 2) {
      const d = KR.dist2(x, y, pts[i][0], pts[i][1]);
      if (d < bd) { bd = d; best = i; }
    }
    return nearest(x, y, best);
  }
  function surfaceAt(x, y, hint) {
    const near = nearest(x, y, hint);
    if (near.dist <= KR.CFG.trackHalfWidth) return { kind: 'asphalt', idx: near.idx, dist: near.dist };
    const sc = distToSegment(x, y, SC_A[0], SC_A[1], SC_B[0], SC_B[1]);
    if (sc.d <= KR.CFG.shortcutHalfWidth) return { kind: 'dirt', idx: near.idx, dist: near.dist };
    // Kerb fringe still counts as road-ish but slow.
    if (near.dist <= KR.CFG.trackHalfWidth + 14) return { kind: 'kerb', idx: near.idx, dist: near.dist };
    return { kind: 'grass', idx: near.idx, dist: near.dist };
  }
  // Point on the racing line: centre shifted toward the inside of the bend.
  function racingPoint(idx, lateral) {
    const i = ((idx % N) + N) % N;
    const bend = KR.wrapAngle(Math.atan2(tang[(i + 14) % N][1], tang[(i + 14) % N][0]) -
      Math.atan2(tang[(i - 14 + N) % N][1], tang[(i - 14 + N) % N][0]));
    const inside = KR.clamp(-bend * 46, -34, 34) + (lateral || 0);
    return [pts[i][0] + norm[i][0] * inside, pts[i][1] + norm[i][1] * inside];
  }
  const startIdx = 6; // just past ctrl[0] on the bottom straight
  return { CTRL, pts, tang, norm, curve, N, SC_A, SC_B, nearest, nearestGlobal, surfaceAt, racingPoint, startIdx, distToSegment };
})();
