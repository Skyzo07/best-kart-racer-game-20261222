'use strict';
/* Items: pickup boxes on the racing line + shortcut, four item types,
   dropped slicks and homing bubbles. Position-weighted rolls: leaders get
   defence, trailers get comebacks. */
KR.Items = (function () {
  const T = KR.Track, C = KR.CFG;
  function makeBoxes() {
    const boxes = [];
    const spots = [0.08, 0.2, 0.33, 0.46, 0.58, 0.7, 0.82, 0.93];
    spots.forEach((f, s) => {
      const idx = Math.floor(f * T.N);
      [-34, 0, 34].forEach((lat, j) => {
        if ((s + j) % 3 === 2) return; // staggered rows, never a wall
        const p = T.pts[idx], n = T.norm[idx];
        boxes.push({ x: p[0] + n[0] * lat, y: p[1] + n[1] * lat, active: true, timer: 0, phase: (s * 3 + j) * 0.7 });
      });
    });
    // Two tempting boxes on the shortcut itself.
    [0.38, 0.62].forEach((t, j) => {
      boxes.push({
        x: KR.lerp(T.SC_A[0], T.SC_B[0], t), y: KR.lerp(T.SC_A[1], T.SC_B[1], t),
        active: true, timer: 0, phase: 4 + j,
      });
    });
    return boxes;
  }
  function rollItem(place, rand) {
    const r = rand();
    if (place <= 2) return r < 0.42 ? 'shield' : r < 0.72 ? 'slick' : r < 0.9 ? 'boost' : 'bubble';
    if (place >= 6) return r < 0.44 ? 'boost' : r < 0.72 ? 'bubble' : r < 0.88 ? 'shield' : 'slick';
    return C.items[Math.floor(rand() * C.items.length)];
  }
  function hit(k, source) {
    if (k.shieldT > 0) { k.shieldT = 0; k.shieldPop = true; return 'blocked'; }
    k.spinT = 1.15; k.spinDir = (k.id % 2 ? 1 : -1);
    k.boostT = 0; k.drifting = false; k.driftT = 0;
    k.hitBy = source || 'item';
    return 'spun';
  }
  // Returns events [{type:'pickup'|'use'|'hit', kart, item}] for HUD/audio/fx.
  function step(state, dt, rand) {
    const events = [];
    for (const box of state.boxes) {
      if (!box.active) { box.timer -= dt; if (box.timer <= 0) box.active = true; continue; }
      for (const k of state.karts) {
        if (k.finished || k.item) continue;
        if (KR.dist2(k.x, k.y, box.x, box.y) < 30 * 30) {
          box.active = false; box.timer = C.itemRespawn;
          k.item = rollItem(k.place, rand);
          events.push({ type: 'pickup', kart: k, item: k.item });
          break;
        }
      }
    }
    for (const s of state.slicks) {
      s.life -= dt;
      for (const k of state.karts) {
        if (k.id === s.owner && s.age < 1.2) continue;
        if (k.spinT <= 0 && KR.dist2(k.x, k.y, s.x, s.y) < 26 * 26) {
          events.push({ type: 'hit', kart: k, item: 'slick', result: hit(k, 'slick') });
          s.life = 0;
        }
      }
      s.age += dt;
    }
    state.slicks = state.slicks.filter((s) => s.life > 0);
    for (const b of state.bubbles) {
      b.life -= dt;
      const target = state.karts.find((k) => k.id === b.targetId);
      if (target && !target.finished) {
        const want = Math.atan2(target.y - b.y, target.x - b.x);
        const cur = Math.atan2(b.vy, b.vx);
        const turn = KR.clamp(KR.wrapAngle(want - cur), -2.6 * dt, 2.6 * dt);
        const sp = 395, a = cur + turn;
        b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
        if (KR.dist2(b.x, b.y, target.x, target.y) < 30 * 30) {
          events.push({ type: 'hit', kart: target, item: 'bubble', result: hit(target, 'bubble') });
          b.life = 0;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    state.bubbles = state.bubbles.filter((b) => b.life > 0);
    return events;
  }
  function useItem(state, k) {
    if (!k.item || k.finished) return null;
    const item = k.item; k.item = null;
    if (item === 'boost') { k.boostT = C.boostTime; }
    else if (item === 'shield') { k.shieldT = 7; }
    else if (item === 'slick') {
      state.slicks.push({
        x: k.x - Math.cos(k.angle) * 34, y: k.y - Math.sin(k.angle) * 34,
        owner: k.id, life: 14, age: 0,
      });
    } else if (item === 'bubble') {
      const ahead = state.karts.filter((o) => o.id !== k.id && !o.finished && o.place < k.place)
        .sort((a, b) => b.place - a.place)[0] ||
        state.karts.filter((o) => o.id !== k.id && !o.finished)
          .sort((a, b) => KR.dist2(k.x, k.y, a.x, a.y) - KR.dist2(k.x, k.y, b.x, b.y))[0];
      state.bubbles.push({
        x: k.x + Math.cos(k.angle) * 30, y: k.y + Math.sin(k.angle) * 30,
        vx: Math.cos(k.angle) * 395, vy: Math.sin(k.angle) * 395,
        owner: k.id, targetId: ahead ? ahead.id : -1, life: 6,
      });
    }
    return item;
  }
  return { makeBoxes, rollItem, step, useItem, hit };
})();
