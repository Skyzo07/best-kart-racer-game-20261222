'use strict';
/* Input: WASD/arrows drive, Shift/Space drift, E or click uses the item,
   P/Esc pause, R restart, M mute, Enter start. Mouse also steers toward
   the pointer while held, for trackpad players. */
KR.Input = (function () {
  const keys = {};
  let useQueued = false, pauseQueued = false, restartQueued = false, startQueued = false, muteQueued = false;
  let mouseDown = false, mouseX = 0, mouseY = 0;
  function attach(canvas) {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'e') useQueued = true;
        if (k === 'p' || k === 'escape') pauseQueued = true;
        if (k === 'r') restartQueued = true;
        if (k === 'm') muteQueued = true;
        if (k === 'enter') startQueued = true;
      }
      keys[k] = true;
    });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      mouseX = (e.clientX - r.left) * (canvas.width / r.width);
      mouseY = (e.clientY - r.top) * (canvas.height / r.height);
      mouseDown = true; startQueued = true;
    });
    window.addEventListener('mouseup', () => { mouseDown = false; });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouseX = (e.clientX - r.left) * (canvas.width / r.width);
      mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function read(playerAngle) {
    let throttle = 0, steer = 0;
    if (keys['w'] || keys['arrowup']) throttle += 1;
    if (keys['s'] || keys['arrowdown']) throttle -= 1;
    if (keys['a'] || keys['arrowleft']) steer -= 1;
    if (keys['d'] || keys['arrowright']) steer += 1;
    const drift = !!(keys['shift'] || keys[' ']);
    if (mouseDown && steer === 0 && throttle === 0) {
      // Hold mouse: accelerate and steer toward pointer relative to centre.
      throttle = 1;
      const dx = mouseX - KR.CFG.viewW / 2, dy = mouseY - KR.CFG.viewH / 2;
      if (Math.hypot(dx, dy) > 40) {
        const diff = KR.wrapAngle(Math.atan2(dy, dx) - playerAngle);
        steer = KR.clamp(diff * 1.8, -1, 1);
      }
    }
    return { throttle, steer, drift };
  }
  function consume() {
    const out = { use: useQueued, pause: pauseQueued, restart: restartQueued, start: startQueued, mute: muteQueued };
    useQueued = pauseQueued = restartQueued = startQueued = muteQueued = false;
    return out;
  }
  // Click = use item only when a race is running (main decides); expose edge.
  function queueUse() { useQueued = true; }
  return { attach, read, consume, queueUse, get mouseDown() { return mouseDown; } };
})();
