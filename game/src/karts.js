'use strict';
/* Karts: arcade physics (velocity + grip), drift mini-turbo, lap/progress
   bookkeeping, and AI that follows the racing line with mild rubber-banding. */
KR.Karts = (function () {
  const T = KR.Track, C = KR.CFG;
  function makeKart(i, rand) {
    // Grid: 2 columns x 4 rows behind the start line, staggered.
    const row = Math.floor(i / 2), col = i % 2;
    const idx = ((T.startIdx - 10 - row * 7) % T.N + T.N) % T.N;
    const lat = col === 0 ? -30 : 30;
    const p = T.pts[idx], n = T.norm[idx], tg = T.tang[idx];
    return {
      id: i, name: C.names[i], color: C.colors[i], dark: C.darks[i],
      isPlayer: i === 0,
      x: p[0] + n[0] * lat, y: p[1] + n[1] * lat,
      angle: Math.atan2(tg[1], tg[0]), vx: 0, vy: 0, speed: 0,
      idx, progress: -10 - row * 7, lap: 1, sector: 0, finished: false, finishTime: null,
      lapStart: 0, lastLap: null, bestLap: null,
      item: null, shieldT: 0, boostT: 0, spinT: 0, driftT: 0, drifting: false, driftDir: 0,
      skill: i === 0 ? 1 : 0.94 + rand() * 0.1,
      laneBias: (rand() - 0.5) * 44, aggression: rand(),
      itemTimer: 2 + rand() * 4, wobble: rand() * Math.PI * 2,
      surface: 'asphalt', place: i + 1, steerVis: 0,
    };
  }
  function resetGrid(rand) {
    const karts = [];
    for (let i = 0; i < C.kartCount; i++) karts.push(makeKart(i, rand));
    return karts;
  }
  // Unwrapped progress + lap/sector validation. Sectors at 1/4, 1/2, 3/4 of
  // the loop must be visited in order before a lap counts, so the shortcut
  // (which rejoins before the line) is legal but infield cuts are not.
  function updateProgress(k, raceTime) {
    const near = T.nearest(k.x, k.y, k.idx);
    let delta = near.idx - k.idx;
    if (delta > T.N / 2) delta -= T.N;
    if (delta < -T.N / 2) delta += T.N;
    // One frame can never jump further than 3 samples; a bigger raw delta
    // means the nearest point snapped across a fold, so keep continuity
    // from the previous index instead of accepting the teleport.
    const rawDelta = delta;
    delta = KR.clamp(delta, -3, 3);
    k.progress += delta;
    k.idx = Math.abs(rawDelta) > 3 ? ((k.idx + delta) % T.N + T.N) % T.N : near.idx;
    const frac = ((k.idx - T.startIdx) % T.N + T.N) % T.N / T.N;
    const sector = Math.floor(frac * 4);
    // No modulo here: the 3 -> 0 wrap is the lap crossing itself and must
    // be handled by the lap branch below, not consumed as a sector step.
    if (sector === k.sector + 1) k.sector = sector;
    if (k.sector === 3 && frac < 0.06 && !k.finished) {
      k.sector = 0;
      const lapTime = raceTime - k.lapStart;
      if (k.lap >= 1 && lapTime > 8) {
        k.lastLap = lapTime;
        if (k.bestLap == null || lapTime < k.bestLap) k.bestLap = lapTime;
      }
      k.lapStart = raceTime;
      k.lap += 1;
      if (k.lap > C.laps) { k.finished = true; k.finishTime = raceTime; k.lap = C.laps; }
      return 'lap';
    }
    return null;
  }
  function drive(k, input, dt, raceTime) {
    const surf = T.surfaceAt(k.x, k.y, k.idx);
    k.surface = surf.kind;
    const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
    const fSpeed = k.vx * fx + k.vy * fy;
    k.speed = fSpeed;
    if (k.spinT > 0) {
      k.spinT -= dt;
      k.angle += dt * 11 * (k.spinDir || 1);
      k.vx *= Math.exp(-2.4 * dt); k.vy *= Math.exp(-2.4 * dt);
    } else {
      const maxF = k.boostT > 0 ? C.boostSpeed
        : surf.kind === 'grass' ? C.offTrackCap
        : surf.kind === 'dirt' ? 262
        : surf.kind === 'kerb' ? 285 : C.playerMaxSpeed * (k.isPlayer ? 1 : k.skill * (k.rubber || 1));
      if (input.throttle > 0) {
        const push = C.accel * input.throttle * (fSpeed < maxF ? 1 : 0.12);
        k.vx += fx * push * dt; k.vy += fy * push * dt;
      } else if (input.throttle < 0) {
        if (fSpeed > 12) { k.vx -= fx * C.brake * dt; k.vy -= fy * C.brake * dt; }
        else if (fSpeed > -C.reverseSpeed) { k.vx -= fx * C.accel * 0.55 * dt; k.vy -= fy * C.accel * 0.55 * dt; }
      }
      // Steering authority grows with speed, fades in reverse.
      const authority = KR.clamp(Math.abs(fSpeed) / 150, 0, 1) * (fSpeed < -4 ? -0.7 : 1);
      const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 150;
      if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(input.steer); k.driftT = 0; }
      if (k.drifting) {
        if (!input.drift || fSpeed < 110) {
          if (k.driftT >= C.driftChargeTime) { k.boostT = Math.max(k.boostT, 0.95); k.justBoosted = true; }
          k.drifting = false; k.driftT = 0;
        } else {
          k.driftT += dt;
          k.angle += k.driftDir * C.steerRate * 0.92 * authority * dt;
          k.vx += fx * 46 * dt; k.vy += fy * 46 * dt;
        }
      } else {
        k.angle += input.steer * C.steerRate * authority * dt;
      }
      k.steerVis = KR.lerp(k.steerVis, input.steer, 1 - Math.exp(-10 * dt));
    }
    if (k.boostT > 0) {
      k.boostT -= dt;
      k.vx += fx * 340 * dt; k.vy += fy * 340 * dt;
    }
    if (k.shieldT > 0) k.shieldT -= dt;
    // Grip: kill lateral velocity; drag: kill everything slowly (fast on grass).
    const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
    const f2 = k.vx * nfx + k.vy * nfy;
    let lx = k.vx - nfx * f2, ly = k.vy - nfy * f2;
    const gripKill = Math.exp(-(k.drifting ? C.driftGrip : C.grip) * dt);
    lx *= gripKill; ly *= gripKill;
    const drag = surf.kind === 'grass' ? 1.15 : surf.kind === 'dirt' ? 0.42 : 0.16;
    const dragKill = Math.exp(-drag * dt);
    k.vx = (nfx * f2 + lx) * dragKill;
    k.vy = (nfy * f2 + ly) * dragKill;
    // Hard cap so boost + slope of inputs can never run away.
    const sp = Math.hypot(k.vx, k.vy), cap = C.boostSpeed + 40;
    if (sp > cap) { k.vx *= cap / sp; k.vy *= cap / sp; }
    k.x += k.vx * dt; k.y += k.vy * dt;
    k.x = KR.clamp(k.x, 26, C.worldW - 26);
    k.y = KR.clamp(k.y, 26, C.worldH - 26);
    return updateProgress(k, raceTime);
  }
  // AI: chase a lookahead point on the racing line; brake for curvature;
  // rubber-band is capped at +-7% and only vs the player, so races stay
  // close without ever feeling scripted.
  function aiInput(k, player, dt, raceTime, rand) {
    const look = 16 + Math.floor(Math.abs(k.speed) / 14);
    const target = T.racingPoint(k.idx + look, k.laneBias * 0.55 + Math.sin(raceTime * 0.35 + k.wobble) * 9);
    const want = Math.atan2(target[1] - k.y, target[0] - k.x);
    const diff = KR.wrapAngle(want - k.angle);
    const steer = KR.clamp(diff * 2.4, -1, 1);
    const bendAhead = Math.max(T.curve[(k.idx + 14) % T.N], T.curve[(k.idx + 26) % T.N], T.curve[(k.idx + 40) % T.N]);
    // Target speed from curvature: full chat on straights, proper braking
    // into hairpins instead of arriving at boost speed and sailing off.
    const targetSpeed = KR.clamp(348 - bendAhead * 215, 148, 335) * (k.rubber || 1);
    let throttle = k.speed < targetSpeed - 12 ? 1 : k.speed > targetSpeed + 26 ? -0.55 : 0.35;
    if (Math.abs(diff) > 1.15 && k.speed > 90) throttle = -0.6;
    const gap = (player.progress - k.progress) / T.N; // laps behind player
    k.rubber = KR.clamp(1 + gap * 0.16, 0.93, 1.07);
    const drift = bendAhead > 0.7 && k.speed > 230 && k.aggression > 0.45;
    return { throttle, steer, drift };
  }
  function collide(karts) {
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < 34 * 34) {
        const d = Math.sqrt(d2), push = (34 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          const imp = -rel * 0.55;
          a.vx -= ux * imp; a.vy -= uy * imp; b.vx += ux * imp; b.vy += uy * imp;
          a.bumped = b.bumped = true;
        }
      }
    }
  }
  function rank(karts) {
    const sorted = karts.slice().sort((a, b) =>
      (b.finished - a.finished) ||
      (a.finished && b.finished ? a.finishTime - b.finishTime : 0) ||
      ((b.lap - a.lap) || (b.progress - a.progress)));
    sorted.forEach((k, i) => { k.place = i + 1; });
    return sorted;
  }
  return { resetGrid, drive, aiInput, collide, rank, updateProgress };
})();
