'use strict';
/* Main: state machine (menu -> countdown -> racing -> finished, pause),
   fixed-step simulation, particles, item/AI orchestration, ?shot= staging
   for deterministic screenshots from the real game code. */
KR.Main = (function () {
  const T = KR.Track, C = KR.CFG;
  function createState(seed) {
    const rand = KR.rng(seed || 7);
    const state = {
      seed: seed || 7, rand, phase: 'menu', time: 0, raceTime: 0,
      countdown: 3.4, lastCount: 4, shake: 0, message: '', messageT: 0,
      karts: KR.Karts.resetGrid(rand), boxes: KR.Items.makeBoxes(),
      slicks: [], bubbles: [], particles: [], standings: [],
      playerFinishedAt: null, confettiDone: false,
    };
    state.standings = KR.Karts.rank(state.karts);
    return state;
  }
  function say(state, msg, dur) { state.message = msg; state.messageT = dur || 2.2; }
  function burst(state, x, y, color, n, speed, life, r) {
    for (let i = 0; i < n; i++) {
      const a = state.rand() * Math.PI * 2, sp = speed * (0.3 + state.rand() * 0.7);
      state.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life * (0.5 + state.rand() * 0.5), maxLife: life, color, r: r || 3.5,
      });
    }
    if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
  }
  function startRace(state) {
    const fresh = createState(state.seed + Math.floor(state.time * 10) + 1);
    state.karts = fresh.karts; state.boxes = fresh.boxes;
    state.slicks = []; state.bubbles = []; state.particles = [];
    state.raceTime = 0; state.countdown = 3.4; state.lastCount = 4;
    state.phase = 'countdown'; state.playerFinishedAt = null; state.confettiDone = false;
    state.standings = KR.Karts.rank(state.karts);
    say(state, '', 0);
  }
  function step(state, dt, playerInput) {
    state.time += dt;
    if (state.messageT > 0) state.messageT -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);
    for (const p of state.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.6 * dt); p.vy += (p.grav || 0) * dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const n = Math.ceil(state.countdown);
      if (n !== state.lastCount && n >= 1) { state.lastCount = n; KR.Audio.count(false); }
      if (state.countdown <= 0) {
        state.phase = 'racing'; say(state, 'GO!', 1.1); KR.Audio.count(true);
        for (const k of state.karts) k.lapStart = 0;
      }
      return;
    }
    if (state.phase !== 'racing' && state.phase !== 'finished') return;
    if (state.phase === 'racing') state.raceTime += dt;
    const player = state.karts[0];
    for (const k of state.karts) {
      let input;
      if (k.isPlayer && state.phase === 'racing') input = playerInput;
      else input = KR.Karts.aiInput(k, player, dt, state.raceTime, state.rand);
      if (k.finished) input = { throttle: 0.55, steer: input.steer, drift: false };
      const ev = KR.Karts.drive(k, input, dt, state.raceTime);
      if (ev === 'lap' && !k.finished) {
        if (k.isPlayer) {
          say(state, k.lap === C.laps ? 'FINAL LAP!' : 'LAP ' + k.lap + ' / ' + C.laps, 2);
          KR.Audio.lap();
        }
      }
      if (k.justBoosted) {
        k.justBoosted = false;
        burst(state, k.x, k.y, '#ffd740', 14, 130, 0.5, 4);
        if (k.isPlayer) KR.Audio.boost();
      }
      if (k.bumped) { k.bumped = false; if (k.isPlayer) state.shake = Math.max(state.shake, 0.45); }
      // Trail particles: drift smoke, boost sparks, grass/dirt spray.
      if (k.drifting && state.rand() < 0.75) {
        state.particles.push({
          x: k.x - Math.cos(k.angle) * 16, y: k.y - Math.sin(k.angle) * 16,
          vx: -k.vx * 0.12, vy: -k.vy * 0.12, life: 0.55, maxLife: 0.55,
          color: k.driftT >= C.driftChargeTime ? '#ffd740' : 'rgba(240,240,240,0.85)', r: 4.5,
        });
      } else if (k.boostT > 0 && state.rand() < 0.8) {
        state.particles.push({
          x: k.x - Math.cos(k.angle) * 24, y: k.y - Math.sin(k.angle) * 24,
          vx: -k.vx * 0.25, vy: -k.vy * 0.25, life: 0.34, maxLife: 0.34, color: '#ff8a3d', r: 4,
        });
      } else if ((k.surface === 'grass' || k.surface === 'dirt') && Math.abs(k.speed) > 90 && state.rand() < 0.6) {
        state.particles.push({
          x: k.x, y: k.y + 8, vx: -k.vx * 0.18, vy: -k.vy * 0.18 - 22,
          life: 0.5, maxLife: 0.5, color: k.surface === 'dirt' ? '#b08b57' : '#3e7d33', r: 3.6,
        });
      }
      // AI item use on a timer, sooner when someone is in range.
      if (!k.isPlayer && k.item && state.phase === 'racing') {
        k.itemTimer -= dt;
        const nearRival = state.karts.some((o) => o.id !== k.id && KR.dist2(k.x, k.y, o.x, o.y) < 260 * 260);
        if (k.itemTimer <= 0 && (nearRival || k.item === 'boost' || k.item === 'shield')) {
          const used = KR.Items.useItem(state, k);
          if (used === 'boost') burst(state, k.x, k.y, '#ff8a3d', 10, 110, 0.45, 4);
          k.itemTimer = 2.5 + state.rand() * 4;
        }
      }
    }
    KR.Karts.collide(state.karts);
    const events = KR.Items.step(state, dt, state.rand);
    for (const e of events) {
      if (e.type === 'pickup') {
        burst(state, e.kart.x, e.kart.y, '#7ee7ff', 12, 120, 0.5, 3.6);
        if (e.kart.isPlayer) { say(state, C.itemLabel[e.item] + '  [E]', 1.6); KR.Audio.pickup(); }
        e.kart.itemTimer = 1.6 + state.rand() * 3.4;
      } else if (e.type === 'hit') {
        burst(state, e.kart.x, e.kart.y, e.result === 'blocked' ? '#7ee7ff' : '#ff5252', 18, 160, 0.6, 4.2);
        if (e.kart.isPlayer) {
          state.shake = 1;
          say(state, e.result === 'blocked' ? 'SHIELD BLOCKED IT!' : 'SPUN OUT!', 1.8);
          KR.Audio.hit();
        } else if (e.result === 'spun') say(state, e.kart.name + ' SPUN!', 1.4);
      }
    }
    state.standings = KR.Karts.rank(state.karts);
    if (player.finished && state.phase === 'racing') {
      state.phase = 'finished';
      KR.Audio.finish();
      if (!state.confettiDone) {
        state.confettiDone = true;
        for (let i = 0; i < 90; i++) {
          state.particles.push({
            x: player.x + (state.rand() - 0.5) * 520, y: player.y - 190 - state.rand() * 130,
            vx: (state.rand() - 0.5) * 60, vy: 40 + state.rand() * 70, grav: 95,
            life: 2.6, maxLife: 2.6, color: C.colors[i % C.colors.length], r: 4.2,
          });
        }
      }
    }
  }
  function usePlayerItem(state) {
    const player = state.karts[0];
    const used = KR.Items.useItem(state, player);
    if (!used) return;
    if (used === 'boost') { KR.Audio.boost(); burst(state, player.x, player.y, '#ff8a3d', 16, 140, 0.5, 4.4); }
    else if (used === 'shield') KR.Audio.shield();
    else if (used === 'bubble') say(state, 'BUBBLE AWAY!', 1.4);
    else if (used === 'slick') say(state, 'SLICK DROPPED', 1.2);
  }
  // --- Deterministic screenshot staging from the real simulation state ---
  function placeOnTrack(k, idx, lat, speed) {
    const i = ((idx % T.N) + T.N) % T.N;
    const p = T.pts[i], n = T.norm[i], tg = T.tang[i];
    k.x = p[0] + n[0] * lat; k.y = p[1] + n[1] * lat;
    k.angle = Math.atan2(tg[1], tg[0]);
    k.vx = tg[0] * speed; k.vy = tg[1] * speed; k.speed = speed;
    k.idx = i; k.progress = idx; k.steerVis = 0.25;
  }
  function stageShot(state, shot) {
    state.phase = 'racing'; state.time = 12.4; state.raceTime = 38.4;
    const spread = [38, 52, 46, 31, 27, 20, 14, 8];
    const lats = [-16, -30, 28, 34, -36, 12, -10, 30];
    state.karts.forEach((k, i) => {
      placeOnTrack(k, spread[i], lats[i], 268 - i * 7);
      k.lap = 2; k.sector = 0; k.bestLap = 19.8 + i * 0.8; k.lastLap = 20.6 + i * 0.5;
      k.lapStart = state.raceTime - 16;
    });
    const p = state.karts[0];
    if (shot === 'start') {
      const fresh = createState(state.seed);
      state.karts = fresh.karts; state.boxes = fresh.boxes;
      state.phase = 'countdown'; state.countdown = 2.6; state.raceTime = 0; state.time = 4.2;
      state.standings = KR.Karts.rank(state.karts);
      return state;
    }
    if (shot === 'play') {
      // Cluster through the infield kink where the dirt shortcut branches
      // off, so the cover shows bend + shortcut + pack + item row at once.
      state.karts.forEach((k, i) => { placeOnTrack(k, 244 + spread[i], lats[i], 272 - i * 7); k.lap = 2; });
      p.item = 'boost'; p.boostT = 1.1; p.drifting = false;
      state.karts[1].item = 'shield'; state.karts[2].shieldT = 5;
      say(state, 'LAP 2 / 3', 9);
      burst(state, p.x - 30, p.y + 10, '#ff8a3d', 16, 90, 0.7, 4.4);
      burst(state, state.karts[3].x, state.karts[3].y + 12, 'rgba(240,240,240,0.9)', 10, 60, 0.7, 4.6);
    } else if (shot === 'items') {
      // Cluster around the 46% item row on the east side.
      const base = Math.floor(0.43 * T.N);
      state.karts.forEach((k, i) => { placeOnTrack(k, base + spread[i] - 30, lats[i], 252 - i * 6); k.lap = 2; });
      p.item = 'bubble'; p.shieldT = 6;
      const target = state.karts[2];
      state.bubbles.push({
        x: KR.lerp(p.x, target.x, 0.55), y: KR.lerp(p.y, target.y, 0.55) - 14,
        vx: 300, vy: -60, owner: 0, targetId: target.id, life: 5,
      });
      state.slicks.push({ x: state.karts[4].x - 46, y: state.karts[4].y + 20, owner: 4, life: 12, age: 2 });
      state.karts[1].boostT = 1.2;
      say(state, 'BUBBLE AWAY!', 9);
      burst(state, p.x, p.y, '#7ee7ff', 14, 110, 0.8, 3.8);
    } else if (shot === 'finish') {
      state.karts.forEach((k, i) => {
        placeOnTrack(k, T.startIdx + 16 - i * 9, lats[i], 240 - i * 9);
        k.lap = 3; k.sector = 3;
      });
      p.finished = true; p.finishTime = 61.7; p.bestLap = 19.6; p.lastLap = 20.1;
      state.karts[1].finished = true; state.karts[1].finishTime = 63.0;
      state.karts[2].finished = true; state.karts[2].finishTime = 64.8;
      state.raceTime = 61.7; state.phase = 'finished';
      for (let i = 0; i < 80; i++) {
        state.particles.push({
          x: p.x + (state.rand() - 0.5) * 640, y: p.y - 60 - state.rand() * 260,
          vx: (state.rand() - 0.5) * 50, vy: 55 + state.rand() * 60, grav: 60,
          life: 2.4, maxLife: 2.4, color: C.colors[i % C.colors.length], r: 4.2,
        });
      }
    }
    state.standings = KR.Karts.rank(state.karts);
    return state;
  }
  function boot() {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const params = new URLSearchParams(window.location.search);
    const seed = parseInt(params.get('seed') || '7', 10) || 7;
    const shot = params.get('shot');
    const state = createState(seed);
    if (shot) {
      stageShot(state, shot);
      KR.Render.draw(ctx, state);
      window.__shotReady = true;
      return;
    }
    KR.Input.attach(canvas);
    let last = performance.now(), acc = 0;
    const STEP = 1 / 120;
    function frame(now) {
      requestAnimationFrame(frame);
      let dt = Math.min(0.1, (now - last) / 1000); last = now;
      const ev = KR.Input.consume();
      if (ev.mute) { KR.Audio.ensure(); say(state, KR.Audio.toggleMute() ? 'MUTED' : 'SOUND ON', 1.2); }
      if (ev.start && (state.phase === 'menu')) { KR.Audio.ensure(); startRace(state); }
      else if (ev.start && state.phase === 'racing') { KR.Audio.ensure(); usePlayerItem(state); }
      if (ev.use && state.phase === 'racing') { KR.Audio.ensure(); usePlayerItem(state); }
      if (ev.restart && state.phase !== 'menu') { KR.Audio.ensure(); startRace(state); }
      if (ev.pause) {
        if (state.phase === 'racing') state.phase = 'paused';
        else if (state.phase === 'paused') state.phase = 'racing';
      }
      if (state.phase !== 'paused') {
        acc += dt;
        let guard = 0;
        while (acc >= STEP && guard++ < 16) {
          step(state, STEP, KR.Input.read(state.karts[0].angle));
          acc -= STEP;
        }
        if (guard >= 16) acc = 0;
      }
      KR.Audio.engine(state.karts[0].speed / C.boostSpeed, state.phase === 'racing');
      KR.Render.draw(ctx, state);
    }
    requestAnimationFrame(frame);
  }
  if (typeof document !== 'undefined' && document.getElementById('game')) boot();
  return { createState, step, startRace, stageShot, usePlayerItem };
})();
