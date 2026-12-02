// All sound is synthesized with WebAudio: short blips for shots, noise
// bursts for explosions, a soft two-note pickup chime, and a low pulsing
// bass loop under the action. Nothing is loaded from a file. The context
// starts on the first user gesture; M mutes.

export function makeAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let beat = 0;

  function ensure() {
    if (ctx !== null) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
  }

  const BASS = [55, 55, 65.41, 55, 49, 49, 73.42, 82.41]; // A1 A1 C2 A1 G1 G1 D2 E2

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    shoot() { tone(880 + Math.random() * 120, 0.07, 'square', 0.05, 320); },
    enemyHit() { tone(220, 0.05, 'triangle', 0.06, 140); },
    explosion(big) {
      noise(big ? 0.5 : 0.22, big ? 0.35 : 0.18, big ? 900 : 1600);
      if (big) tone(90, 0.4, 'sine', 0.3, 34);
    },
    playerHit() {
      noise(0.45, 0.4, 700);
      tone(160, 0.35, 'sawtooth', 0.2, 40);
    },
    dash() { noise(0.16, 0.12, 2400); },
    graze() { tone(1560, 0.06, 'sine', 0.07, 2100); },
    pickup() {
      tone(660, 0.09, 'sine', 0.14);
      setTimeout(() => tone(990, 0.12, 'sine', 0.14), 60);
    },
    waveSting() {
      tone(440, 0.14, 'triangle', 0.16);
      setTimeout(() => tone(660, 0.2, 'triangle', 0.16), 110);
    },
    gameOver() {
      tone(392, 0.3, 'triangle', 0.2);
      setTimeout(() => tone(311, 0.3, 'triangle', 0.2), 220);
      setTimeout(() => tone(233, 0.55, 'triangle', 0.22), 440);
    },
    startMusic() {
      if (!ensure() || musicTimer !== null) return;
      musicTimer = setInterval(() => {
        if (muted || !ctx) return;
        tone(BASS[beat % BASS.length], 0.34, 'triangle', 0.1);
        if (beat % 2 === 0) noise(0.03, 0.02, 6000);
        beat += 1;
      }, 340);
    },
    stopMusic() {
      if (musicTimer !== null) clearInterval(musicTimer);
      musicTimer = null;
    },
  };
}
