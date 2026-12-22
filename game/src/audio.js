'use strict';
/* Audio: tiny WebAudio synth, created only after a user gesture. Engine hum
   tracks player speed; blips for pickup/boost/hit/countdown/finish. */
KR.Audio = (function () {
  let ctx = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 55;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
    engine.start();
    return true;
  }
  function blip(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(speedRatio, racing) {
      if (!ctx || !engineGain) return;
      const target = muted || !racing ? 0 : 0.016 + Math.abs(speedRatio) * 0.02;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engine.frequency.setTargetAtTime(52 + Math.abs(speedRatio) * 128, ctx.currentTime, 0.08);
    },
    pickup() { blip(660, 0.12, 'square', 0.05, 990); },
    boost() { blip(220, 0.4, 'sawtooth', 0.07, 880); },
    hit() { blip(320, 0.3, 'square', 0.07, 90); },
    shield() { blip(520, 0.25, 'sine', 0.07, 780); },
    count(final) { blip(final ? 880 : 440, final ? 0.45 : 0.16, 'square', 0.08); },
    lap() { blip(587, 0.14, 'square', 0.06); setTimeout(() => blip(880, 0.2, 'square', 0.06), 130); },
    finish() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'square', 0.07), i * 150)); },
  };
})();
