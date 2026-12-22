'use strict';
/* Render: camera-follow canvas scene. Grass, kerbs, asphalt, dirt shortcut,
   start gantry line, item boxes, slicks, bubbles, karts, particles, HUD
   (place/lap/timer/item/speed/minimap), countdown and podium overlays. */
KR.Render = (function () {
  const T = KR.Track, C = KR.CFG;
  // Deterministic scenery, kept off the asphalt.
  const scenery = [];
  (function () {
    const rand = KR.rng(20261222);
    let tries = 0;
    while (scenery.length < 130 && tries++ < 3000) {
      const x = 30 + rand() * (C.worldW - 60), y = 30 + rand() * (C.worldH - 60);
      if (T.nearestGlobal(x, y).dist < C.trackHalfWidth + 34) continue;
      if (T.distToSegment(x, y, T.SC_A[0], T.SC_A[1], T.SC_B[0], T.SC_B[1]).d < 58) continue;
      scenery.push({ x, y, r: 9 + rand() * 17, kind: rand() < 0.72 ? 'tree' : rand() < 0.6 ? 'rock' : 'flower', hue: rand() });
    }
  })();
  function path(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function drawWorld(ctx, state, cam) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    // Grass with mowing stripes.
    ctx.fillStyle = '#57a047'; ctx.fillRect(cam.x - 20, cam.y - 20, C.viewW + 40, C.viewH + 40);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    for (let x = Math.floor(cam.x / 120) * 120; x < cam.x + C.viewW + 120; x += 240) {
      ctx.fillRect(x, cam.y - 20, 120, C.viewH + 40);
    }
    // Dirt shortcut under the asphalt joins.
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a6b42'; ctx.lineWidth = C.shortcutHalfWidth * 2 + 12;
    ctx.beginPath(); ctx.moveTo(T.SC_A[0], T.SC_A[1]); ctx.lineTo(T.SC_B[0], T.SC_B[1]); ctx.stroke();
    ctx.strokeStyle = '#b08b57'; ctx.lineWidth = C.shortcutHalfWidth * 2;
    ctx.beginPath(); ctx.moveTo(T.SC_A[0], T.SC_A[1]); ctx.lineTo(T.SC_B[0], T.SC_B[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,64,32,0.55)'; ctx.lineWidth = 3; ctx.setLineDash([4, 16]);
    ctx.beginPath(); ctx.moveTo(T.SC_A[0], T.SC_A[1]); ctx.lineTo(T.SC_B[0], T.SC_B[1]); ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs: red/white dashed underlay, then asphalt, then centre dashes.
    ctx.lineJoin = 'round';
    path(ctx, T.pts); ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = C.trackHalfWidth * 2 + 18; ctx.stroke();
    path(ctx, T.pts); ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = C.trackHalfWidth * 2 + 18;
    ctx.setLineDash([34, 34]); ctx.stroke(); ctx.setLineDash([]);
    path(ctx, T.pts); ctx.strokeStyle = '#3d4148'; ctx.lineWidth = C.trackHalfWidth * 2; ctx.stroke();
    path(ctx, T.pts); ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = C.trackHalfWidth * 2 - 26; ctx.stroke();
    path(ctx, T.pts); ctx.strokeStyle = 'rgba(255,235,160,0.75)'; ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]); ctx.stroke(); ctx.setLineDash([]);
    drawStartLine(ctx);
    drawShortcutSign(ctx);
    for (const s of scenery) drawScenery(ctx, s);
    for (const s of state.slicks) drawSlick(ctx, s);
    for (const b of state.boxes) if (b.active) drawBox(ctx, b, state.time);
    for (const p of state.particles) drawParticle(ctx, p);
    const ordered = state.karts.slice().sort((a, b) => a.y - b.y);
    for (const k of ordered) drawKart(ctx, k, state);
    for (const b of state.bubbles) drawBubble(ctx, b, state.time);
    ctx.restore();
  }
  function drawStartLine(ctx) {
    const i = T.startIdx, p = T.pts[i], n = T.norm[i], tg = T.tang[i];
    const sq = 13, cols = Math.floor((C.trackHalfWidth * 2) / sq);
    for (let c = 0; c < cols; c++) for (let r = 0; r < 2; r++) {
      const lat = -C.trackHalfWidth + c * sq + sq / 2, along = (r - 0.5) * sq;
      ctx.fillStyle = (c + r) % 2 ? '#16181c' : '#f5f5f5';
      ctx.save();
      ctx.translate(p[0] + n[0] * lat + tg[0] * along, p[1] + n[1] * lat + tg[1] * along);
      ctx.rotate(Math.atan2(tg[1], tg[0]));
      ctx.fillRect(-sq / 2, -sq / 2, sq, sq);
      ctx.restore();
    }
    // Gantry posts + banner.
    for (const side of [-1, 1]) {
      const gx = p[0] + n[0] * (C.trackHalfWidth + 16) * side;
      const gy = p[1] + n[1] * (C.trackHalfWidth + 16) * side;
      ctx.fillStyle = '#26303c'; ctx.fillRect(gx - 5, gy - 5, 10, 10);
      ctx.fillStyle = '#ffcf3f'; ctx.beginPath(); ctx.arc(gx, gy, 6, 0, 7); ctx.fill();
    }
  }
  function drawShortcutSign(ctx) {
    const mx = KR.lerp(T.SC_A[0], T.SC_B[0], 0.12), my = KR.lerp(T.SC_A[1], T.SC_B[1], 0.12);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(-0.5);
    ctx.fillStyle = '#6d4c2f'; ctx.fillRect(-3, 0, 6, 22);
    ctx.fillStyle = '#ffcf3f'; roundRect(ctx, -52, -24, 104, 26, 6); ctx.fill();
    ctx.fillStyle = '#26303c'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SHORTCUT', 0, -10);
    ctx.restore();
  }
  function drawScenery(ctx, s) {
    if (s.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(s.x + 5, s.y + 7, s.r, s.r * 0.7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = s.hue < 0.5 ? '#2e7d32' : '#388e3c';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.55, 0, 7); ctx.fill();
      ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, 7); ctx.fill();
    } else if (s.kind === 'rock') {
      ctx.fillStyle = '#8d99a6';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 0.8, s.r * 0.55, s.hue * 3, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.ellipse(s.x - 3, s.y - 3, s.r * 0.4, s.r * 0.25, s.hue * 3, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = ['#ffecb3', '#f8bbd0', '#ffffff'][Math.floor(s.hue * 3) % 3];
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(i * 2.4) * 7, s.y + Math.sin(i * 2.4) * 7, 3.4, 0, 7); ctx.fill();
      }
    }
  }
  function drawBox(ctx, b, time) {
    const bob = Math.sin(time * 3 + b.phase) * 3;
    ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(Math.sin(time * 2 + b.phase) * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; roundRect(ctx, -14, -10, 30, 30, 7); ctx.fill();
    const grad = ctx.createLinearGradient(-15, -15, 15, 15);
    grad.addColorStop(0, '#7ee7ff'); grad.addColorStop(0.55, '#3fa9f5'); grad.addColorStop(1, '#7c4dff');
    ctx.fillStyle = grad; roundRect(ctx, -15, -15, 30, 30, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; roundRect(ctx, -15, -15, 30, 30, 7); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 1);
    ctx.restore();
  }
  function drawSlick(ctx, s) {
    ctx.fillStyle = 'rgba(20,16,28,0.78)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 22, 15, 0.6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(150,200,255,0.35)';
    ctx.beginPath(); ctx.ellipse(s.x - 6, s.y - 4, 9, 4.5, 0.6, 0, 7); ctx.fill();
  }
  function drawBubble(ctx, b, time) {
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(140,220,255,0.42)';
    ctx.beginPath(); ctx.arc(0, 0, 17 + Math.sin(time * 9) * 2, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(220,250,255,0.95)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-6, -6, 4.5, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawParticle(ctx, p) {
    ctx.globalAlpha = KR.clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawKart(ctx, k, state) {
    ctx.save(); ctx.translate(k.x, k.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(3, 6, 24, 15, 0, 0, 7); ctx.fill();
    ctx.rotate(k.angle);
    if (k.boostT > 0) {
      const fl = 26 + Math.sin(state.time * 42 + k.id) * 8;
      const grad = ctx.createLinearGradient(-20, 0, -20 - fl, 0);
      grad.addColorStop(0, 'rgba(255,240,170,0.95)');
      grad.addColorStop(0.45, 'rgba(255,140,40,0.85)');
      grad.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(-19, -7); ctx.lineTo(-20 - fl, 0); ctx.lineTo(-19, 7); ctx.closePath(); ctx.fill();
    }
    // Wheels (front pair steers visibly).
    ctx.fillStyle = '#191c20';
    for (const [wx, wy, front] of [[13, -15, 1], [13, 15, 1], [-14, -16, 0], [-14, 16, 0]]) {
      ctx.save(); ctx.translate(wx, wy); if (front) ctx.rotate(k.steerVis * 0.42);
      roundRect(ctx, -7, -4.5, 14, 9, 3.5); ctx.fill();
      ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#191c20'; ctx.restore();
    }
    // Body + nose + spoiler.
    ctx.fillStyle = k.dark; roundRect(ctx, -21, -13, 42, 26, 9); ctx.fill();
    ctx.fillStyle = k.color; roundRect(ctx, -19, -11.5, 40, 23, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; roundRect(ctx, 2, -4, 17, 8, 4); ctx.fill();
    ctx.fillStyle = k.dark; roundRect(ctx, -24, -16, 7, 32, 3); ctx.fill();
    // Seat + driver helmet with visor.
    ctx.fillStyle = '#26303c'; roundRect(ctx, -12, -8, 15, 16, 5); ctx.fill();
    ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(-4, 0, 8.6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-4, 0, 8.6, -0.7, 0.7); ctx.stroke();
    ctx.fillStyle = '#26303c'; roundRect(ctx, 1.5, -5, 5.5, 10, 2.5); ctx.fill();
    ctx.restore();
    if (k.shieldT > 0) {
      ctx.strokeStyle = 'rgba(120,225,255,0.9)'; ctx.lineWidth = 3;
      ctx.fillStyle = 'rgba(120,225,255,0.16)';
      ctx.beginPath(); ctx.arc(k.x, k.y, 31 + Math.sin(state.time * 6) * 2, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (k.drifting) {
      const ready = k.driftT >= C.driftChargeTime;
      ctx.strokeStyle = ready ? '#ffd740' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(k.x, k.y, 29, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * KR.clamp(k.driftT / C.driftChargeTime, 0, 1)); ctx.stroke();
    }
    // Name tag; player gets a bouncing marker.
    if (!k.name) return;
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const w = ctx.measureText(k.name).width + 10;
    roundRect(ctx, k.x - w / 2, k.y - 42, w, 15, 7); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#ffcf3f' : '#fff';
    ctx.fillText(k.name, k.x, k.y - 31);
    if (k.isPlayer) {
      const bob = Math.sin(state.time * 5) * 3;
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.moveTo(k.x - 7, k.y - 52 + bob); ctx.lineTo(k.x + 7, k.y - 52 + bob); ctx.lineTo(k.x, k.y - 43 + bob);
      ctx.closePath(); ctx.fill();
    }
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(18,24,32,0.78)'; roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; roundRect(ctx, x, y, w, h, 12); ctx.stroke();
  }
  function drawHUD(ctx, state) {
    const p = state.karts[0];
    ctx.textBaseline = 'alphabetic';
    // Place + lap (top-left).
    panel(ctx, 14, 12, 196, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcf3f'; ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText(KR.ordinal(p.place), 28, 58);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('LAP ' + Math.min(p.lap, C.laps) + ' / ' + C.laps, 112, 42);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(p.surface === 'grass' ? 'OFF TRACK!' : p.surface === 'dirt' ? 'SHORTCUT' : 'of ' + C.kartCount + ' karts', 112, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(state.phase === 'racing' ? 'race live' : state.phase, 28, 88);
    // Timer + best (top-centre).
    panel(ctx, C.viewW / 2 - 118, 12, 236, 58);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.font = '900 27px ui-monospace, monospace';
    ctx.fillText(KR.fmtTime(state.raceTime), C.viewW / 2, 42);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('BEST LAP ' + KR.fmtTime(p.bestLap) + (p.lastLap ? '   LAST ' + KR.fmtTime(p.lastLap) : ''), C.viewW / 2, 62);
    drawMinimap(ctx, state);
    drawItemSlot(ctx, state);
    drawSpeedo(ctx, state);
    drawStandings(ctx, state);
    // Controls footer.
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('WASD / arrows drive   SHIFT drift (release = mini-turbo)   E / click item   P pause   R restart', C.viewW / 2, C.viewH - 12);
    if (state.message && state.messageT > 0) {
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const w = ctx.measureText(state.message).width + 44;
      roundRect(ctx, C.viewW / 2 - w / 2, 92, w, 46, 12); ctx.fill();
      ctx.fillStyle = '#ffcf3f'; ctx.fillText(state.message, C.viewW / 2, 124);
    }
  }
  function drawMinimap(ctx, state) {
    const w = 196, h = 128, x = C.viewW - w - 14, y = 12;
    panel(ctx, x, y, w, h);
    const sx = (wx) => x + 12 + (wx / C.worldW) * (w - 24);
    const sy = (wy) => y + 10 + (wy / C.worldH) * (h - 20);
    ctx.strokeStyle = 'rgba(176,139,87,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(sx(T.SC_A[0]), sy(T.SC_A[1])); ctx.lineTo(sx(T.SC_B[0]), sy(T.SC_B[1])); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    T.pts.forEach((pt, i) => { if (i === 0) ctx.moveTo(sx(pt[0]), sy(pt[1])); else ctx.lineTo(sx(pt[0]), sy(pt[1])); });
    ctx.closePath();
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#3d4148'; ctx.lineWidth = 4; ctx.stroke();
    for (const k of state.karts) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = k.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = k.isPlayer ? 2.5 : 1;
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 5.5 : 4, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
  function drawItemSlot(ctx, state) {
    const p = state.karts[0], x = 14, y = C.viewH - 118;
    panel(ctx, x, y, 128, 84);
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillText('ITEM  [E]', x + 64, y + 18);
    if (p.item) {
      ctx.fillStyle = '#3fa9f5'; roundRect(ctx, x + 34, y + 24, 60, 34, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(C.itemIcon[p.item], x + 64, y + 48);
      ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillText(C.itemLabel[p.item], x + 64, y + 75);
    } else if (p.shieldT > 0) {
      ctx.fillStyle = '#7ee7ff'; ctx.font = '900 17px system-ui, sans-serif';
      ctx.fillText('SHIELD ON', x + 64, y + 52);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText('drive through ?', x + 64, y + 52);
    }
  }
  function drawSpeedo(ctx, state) {
    const p = state.karts[0], cx = C.viewW - 86, cy = C.viewH - 62, r = 52;
    ctx.fillStyle = 'rgba(18,24,32,0.78)';
    ctx.beginPath(); ctx.arc(cx, cy, r + 12, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
    const frac = KR.clamp(Math.abs(p.speed) / C.boostSpeed, 0, 1);
    ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
    ctx.strokeStyle = p.boostT > 0 ? '#ff8a3d' : '#ffcf3f';
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 0.78 + Math.PI * 1.44 * frac); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(String(Math.round(Math.abs(p.speed) * 0.36)), cx, cy + 8);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('km/h', cx, cy + 26);
  }
  function drawStandings(ctx, state) {
    const x = 14, y = 108, w = 150;
    panel(ctx, x, y, w, 8 * 19 + 12);
    ctx.textAlign = 'left'; ctx.font = 'bold 13px system-ui, sans-serif';
    state.standings.forEach((k, i) => {
      const ry = y + 24 + i * 19;
      ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(x + 16, ry - 4, 6, 0, 7); ctx.fill();
      ctx.fillStyle = k.isPlayer ? '#ffcf3f' : '#fff';
      ctx.fillText((i + 1) + '. ' + k.name + (k.finished ? '  FINISH' : '  L' + Math.min(k.lap, C.laps)), x + 28, ry);
    });
  }
  function drawOverlay(ctx, state) {
    if (state.phase === 'countdown') {
      const n = Math.ceil(state.countdown);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,14,20,0.34)'; ctx.fillRect(0, 0, C.viewW, C.viewH);
      ctx.font = '900 30px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('SUNSET KART GP — 3 LAPS, 8 KARTS', C.viewW / 2, 150);
      ctx.font = '900 118px system-ui, sans-serif'; ctx.fillStyle = '#ffcf3f';
      ctx.fillText(state.countdown > 0.25 ? String(Math.max(1, n)) : 'GO!', C.viewW / 2, 330);
      ctx.font = 'bold 17px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('Hold W to launch. Drift the hairpins, grab ? boxes, mind the dirt shortcut.', C.viewW / 2, 392);
    } else if (state.phase === 'menu') {
      ctx.fillStyle = 'rgba(10,14,20,0.42)'; ctx.fillRect(0, 0, C.viewW, C.viewH);
      ctx.textAlign = 'center';
      ctx.font = '900 62px system-ui, sans-serif'; ctx.fillStyle = '#ffcf3f';
      ctx.fillText('SUNSET KART GP', C.viewW / 2, 210);
      ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('8 karts - 3 laps - drift boosts - item chaos - one dirt shortcut', C.viewW / 2, 250);
      ctx.font = '900 25px system-ui, sans-serif'; ctx.fillStyle = '#7ee7ff';
      ctx.fillText('CLICK OR PRESS ENTER TO RACE', C.viewW / 2, 330);
    } else if (state.phase === 'paused') {
      ctx.fillStyle = 'rgba(10,14,20,0.5)'; ctx.fillRect(0, 0, C.viewW, C.viewH);
      ctx.textAlign = 'center'; ctx.font = '900 54px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('PAUSED', C.viewW / 2, 300);
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText('P resume - R restart - M mute', C.viewW / 2, 340);
    } else if (state.phase === 'finished') {
      ctx.fillStyle = 'rgba(10,14,20,0.48)'; ctx.fillRect(0, 0, C.viewW, C.viewH);
      const p = state.karts[0];
      ctx.textAlign = 'center';
      ctx.font = '900 52px system-ui, sans-serif'; ctx.fillStyle = '#ffcf3f';
      ctx.fillText(p.place === 1 ? 'YOU WIN THE GP!' : 'FINISHED ' + KR.ordinal(p.place).toUpperCase(), C.viewW / 2, 128);
      ctx.font = 'bold 18px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('Time ' + KR.fmtTime(p.finishTime) + '   Best lap ' + KR.fmtTime(p.bestLap), C.viewW / 2, 162);
      // Podium blocks for the top three.
      const heights = [118, 84, 62], order = [1, 0, 2];
      order.forEach((rankIdx, col) => {
        const k = state.standings[rankIdx]; if (!k) return;
        const bw = 150, bx = C.viewW / 2 + (col - 1) * (bw + 14) - bw / 2, by = 452 - heights[rankIdx];
        ctx.fillStyle = k.color; roundRect(ctx, bx, by, bw, heights[rankIdx], 10); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.font = '900 40px system-ui, sans-serif';
        ctx.fillText(String(rankIdx + 1), bx + bw / 2, by + 48);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.fillText(k.name, bx + bw / 2, by - 108);
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(k.finishTime ? KR.fmtTime(k.finishTime) : 'L' + k.lap, bx + bw / 2, by - 90);
        drawKart(ctx, Object.assign({}, k, { x: bx + bw / 2, y: by - 58, angle: -Math.PI / 2, drifting: false, shieldT: 0, boostT: 0, name: '', isPlayer: false }), state);
      });
      ctx.font = '900 20px system-ui, sans-serif'; ctx.fillStyle = '#7ee7ff';
      ctx.fillText('PRESS R TO RACE AGAIN', C.viewW / 2, 512);
    }
  }
  function draw(ctx, state) {
    const p = state.karts[0];
    const look = state.phase === 'menu' ? { x: C.worldW / 2, y: C.worldH / 2 } : p;
    const cam = {
      x: KR.clamp(look.x - C.viewW / 2, 0, C.worldW - C.viewW),
      y: KR.clamp(look.y - C.viewH / 2, 0, C.worldH - C.viewH),
    };
    if (state.shake > 0) {
      cam.x += Math.sin(state.time * 70) * state.shake * 6;
      cam.y += Math.cos(state.time * 63) * state.shake * 6;
    }
    drawWorld(ctx, state, cam);
    drawHUD(ctx, state);
    drawOverlay(ctx, state);
  }
  return { draw, roundRect };
})();
