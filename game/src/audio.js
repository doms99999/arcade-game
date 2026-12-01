// Every sound is synthesized with WebAudio — no audio files ship with the
// game. Short oscillator blips and filtered noise cover shooting, kills,
// grazes and pickups; a low gamelan-tinged pulse loop (slendro-ish pentatonic
// bass notes under a soft gong tick) runs while a wave is live. The context
// unlocks on the first user gesture, as browsers require.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let musicTimer = 0;
  let musicStep = 0;
  let musicOn = false;

  function unlock() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      context = null;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!context || muted) return;
    const t = context.currentTime;
    const osc = context.createOscillator();
    const g = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, lowpass) {
    if (!context || muted) return;
    const t = context.currentTime;
    const len = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = context.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t);
  }

  function shoot() { tone(880, 0.07, 'square', 0.05, 320); }
  function explosion(big) {
    noise(big ? 0.5 : 0.22, big ? 0.4 : 0.2, big ? 700 : 1400);
    tone(big ? 90 : 140, big ? 0.45 : 0.2, 'triangle', 0.25, 40);
  }
  function playerHit() {
    noise(0.6, 0.5, 900);
    tone(220, 0.5, 'sawtooth', 0.3, 55);
  }
  function graze() { tone(1560, 0.05, 'sine', 0.06, 2100); }
  function pickup() { tone(660, 0.09, 'sine', 0.12, 990); }
  function powerUp() {
    tone(523, 0.1, 'triangle', 0.14);
    setTimeout(() => tone(784, 0.12, 'triangle', 0.14), 70);
    setTimeout(() => tone(1046, 0.16, 'triangle', 0.14), 140);
  }
  function dash() { noise(0.14, 0.12, 2600); tone(340, 0.12, 'sine', 0.08, 720); }
  function bomb() {
    noise(0.9, 0.55, 500);
    tone(60, 0.8, 'sine', 0.5, 30);
  }
  function waveClear() {
    tone(392, 0.14, 'triangle', 0.16);
    setTimeout(() => tone(523, 0.14, 'triangle', 0.16), 110);
    setTimeout(() => tone(659, 0.22, 'triangle', 0.16), 220);
  }
  function bossAlarm() {
    tone(196, 0.3, 'sawtooth', 0.18);
    setTimeout(() => tone(196, 0.3, 'sawtooth', 0.18), 360);
  }
  function gameOver() {
    tone(330, 0.4, 'triangle', 0.2, 165);
    setTimeout(() => tone(220, 0.6, 'triangle', 0.2, 110), 300);
  }

  // Pentatonic bass pulse: C2-ish root with slendro colour tones, one note
  // every half second, plus a soft gong tick every four steps.
  const BASS_LINE = [65.4, 65.4, 98, 65.4, 73.4, 65.4, 110, 98];
  function updateMusic(dt, playing) {
    if (!context || muted) return;
    musicOn = playing;
    if (!musicOn) return;
    musicTimer -= dt;
    if (musicTimer <= 0) {
      musicTimer = 0.42;
      tone(BASS_LINE[musicStep % BASS_LINE.length], 0.34, 'triangle', 0.11);
      if (musicStep % 4 === 0) tone(130.8, 0.5, 'sine', 0.05);
      musicStep += 1;
    }
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return {
    unlock, shoot, explosion, playerHit, graze, pickup, powerUp, dash,
    bomb, waveClear, bossAlarm, gameOver, updateMusic, toggleMute,
    get muted() { return muted; },
  };
}
