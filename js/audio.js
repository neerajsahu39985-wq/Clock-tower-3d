(function () {
  let audioCtx = null;
  let muted = false;
  let bgmTimer = null;
  let bgmStep = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, endFreq, dur, type, vol) {
    if (muted || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function connectDest(node, pan) {
    if (typeof pan === 'number' && Math.abs(pan) > 0.02 && audioCtx.createStereoPanner) {
      const p = audioCtx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p); p.connect(audioCtx.destination);
    } else {
      node.connect(audioCtx.destination);
    }
  }

  function playNoise(dur, vol, filterFreq, pan) {
    if (muted || !audioCtx) return;
    const len = Math.floor(audioCtx.sampleRate * dur);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filt = audioCtx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = filterFreq || 1200;
    const g = audioCtx.createGain();
    const t = audioCtx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt); filt.connect(g); connectDest(g, pan);
    src.start(t);
  }

  const BGM_BASS = [110, 110, 130.8, 110, 98, 98, 146.8, 130.8];
  const BGM_ARP  = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 659.25];

  function startLobbyBgm() {
    ensureAudio();
    if (bgmTimer) return;
    bgmTimer = setInterval(() => {
      if (muted || !audioCtx || audioCtx.state !== 'running') return;
      const idx = bgmStep % BGM_BASS.length;
      playTone(BGM_BASS[idx], BGM_BASS[idx] * 0.96, 0.28, 'triangle', 0.055);
      if (bgmStep % 2 === 0) {
        playTone(BGM_ARP[idx], BGM_ARP[idx] * 1.01, 0.22, 'sine', 0.032);
      }
      bgmStep++;
    }, 340);
  }

  function stopLobbyBgm() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  window.GameAudio = {
    ensure: ensureAudio,
    toggleMute() { muted = !muted; return muted; },
    startLobbyBgm,
    stopLobbyBgm,
    shoot(wpn) {
      if (wpn === 'deagle') {
        playNoise(0.16, 0.34, 980);
        playTone(155, 42, 0.16, 'sawtooth', 0.28);
        playTone(460, 120, 0.09, 'triangle', 0.16);
      } else if (wpn === 'm1887') {
        playNoise(0.22, 0.36, 520);
        playTone(115, 32, 0.2, 'sawtooth', 0.28);
        playTone(290, 70, 0.12, 'square', 0.14);
      } else if (wpn === 'awm') {
        playNoise(0.28, 0.34, 650);
        playTone(135, 34, 0.26, 'sawtooth', 0.26);
        playTone(420, 90, 0.14, 'triangle', 0.16);
      } else if (wpn === 'mp40') {
        playNoise(0.055, 0.16, 2200 + Math.random() * 500);
        playTone(260 + Math.random() * 40, 90, 0.05, 'square', 0.09);
      } else {
        playNoise(0.09, 0.22, 1600 + Math.random() * 400);
        playTone(170 + Math.random() * 25, 55, 0.08, 'sawtooth', 0.14);
      }
    },
    switchWpn() { playTone(380, 560, 0.08, 'triangle', 0.1); },
    scope(on) { playTone(on ? 520 : 680, on ? 740 : 420, 0.07, 'sine', 0.08); },
    alok() {
      [262, 330, 392, 523, 659].forEach((f, i) => {
        setTimeout(() => playTone(f, f * 1.05, 0.32, 'sine', 0.14), i * 65);
      });
      playTone(110, 55, 0.45, 'triangle', 0.22);
    },
    enemyShoot(pan = 0, volScale = 1) { playNoise(0.08, 0.08 * volScale, 920, pan); playTone(120, 48, 0.07, 'square', 0.04 * volScale); },
    enemyStep(pan = 0, volScale = 1) { playNoise(0.045, 0.065 * volScale, 340, pan); },
    hit() { playTone(620, 260, 0.06, 'triangle', 0.11); },
    headshot() {
      playNoise(0.055, 0.22, 3400);
      playTone(1750, 2650, 0.12, 'sine', 0.24);
      setTimeout(() => playTone(2200, 1850, 0.16, 'triangle', 0.18), 45);
      playTone(190, 65, 0.16, 'triangle', 0.20);
    },
    knock() {
      playTone(340, 140, 0.18, 'sawtooth', 0.16);
      setTimeout(() => playTone(520, 390, 0.14, 'triangle', 0.14), 60);
    },
    revive() {
      [392, 523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, f * 1.03, 0.22, 'sine', 0.15), i * 65));
    },
    countdown(isFight) {
      if (isFight) {
        playTone(523, 784, 0.22, 'triangle', 0.2);
        setTimeout(() => playTone(784, 1046, 0.26, 'sine', 0.18), 80);
      } else {
        playTone(440, 440, 0.11, 'sine', 0.14);
      }
    },
    kill() { playTone(520, 780, 0.14, 'triangle', 0.16); setTimeout(() => playTone(780, 1040, 0.18, 'sine', 0.14), 70); },
    gloo() { playTone(280, 95, 0.34, 'sawtooth', 0.18); playTone(960, 1650, 0.26, 'sine', 0.15); playNoise(0.28, 0.14, 2400); },
    med() { playTone(440, 660, 0.22, 'sine', 0.13); setTimeout(() => playTone(660, 880, 0.28, 'sine', 0.13), 120); setTimeout(() => playTone(880, 1180, 0.35, 'sine', 0.15), 250); },
    hurt() { playTone(135, 52, 0.16, 'sawtooth', 0.18); },
    jump() { playTone(150, 310, 0.14, 'sine', 0.09); },
    booyah() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, f * 1.01, 0.45, 'triangle', 0.18), i * 110)); },
    wave() { playTone(220, 440, 0.35, 'triangle', 0.16); setTimeout(() => playTone(330, 554, 0.4, 'sine', 0.13), 160); },
    plane() { playNoise(1.6, 0.14, 240); playTone(92, 68, 1.5, 'sawtooth', 0.08); },
    airdropLand() { playTone(160, 48, 0.35, 'triangle', 0.22); playNoise(0.25, 0.15, 420); },
    loot() { [587, 784, 988, 1319].forEach((f, i) => setTimeout(() => playTone(f, f * 1.02, 0.26, 'sine', 0.16), i * 70)); },
    throwNade() { playTone(320, 560, 0.12, 'sine', 0.12); },
    boom() {
      playNoise(0.55, 0.42, 300);
      playTone(105, 24, 0.52, 'sawtooth', 0.34);
      playTone(62, 22, 0.6, 'triangle', 0.3);
    },
    streak(n) {
      const notes = n >= 3 ? [523, 659, 784, 1046, 1318] : [523, 659, 880];
      notes.forEach((f, i) => setTimeout(() => playTone(f, f * 1.03, 0.22, 'triangle', 0.17), i * 60));
    },
    coin() { playTone(980, 1480, 0.12, 'sine', 0.12); },
    buy() { [659, 880, 1175].forEach((f, i) => setTimeout(() => playTone(f, f, 0.18, 'triangle', 0.15), i * 60)); },
    jeepHorn() { playTone(165, 160, 0.2, 'sawtooth', 0.16); playTone(205, 200, 0.2, 'sawtooth', 0.14); },
    roadkill() { playNoise(0.28, 0.32, 340); playTone(120, 38, 0.25, 'sawtooth', 0.28); },
    fireball() { playNoise(0.32, 0.24, 480); playTone(240, 68, 0.3, 'sawtooth', 0.2); },
    emote() { [523, 659, 784, 659, 1046, 1175].forEach((f, i) => setTimeout(() => playTone(f, f * 1.04, 0.16, 'triangle', 0.16), i * 85)); },
    zombie() { playTone(145, 78, 0.36, 'sawtooth', 0.12); },
    chuteOpen() { playNoise(0.4, 0.18, 600); playTone(220, 120, 0.3, 'sine', 0.12); },
    reload() {
      playTone(420, 260, 0.08, 'triangle', 0.12);
      setTimeout(() => playTone(620, 880, 0.1, 'triangle', 0.14), 220);
    },
    step() { playNoise(0.045, 0.045, 380 + Math.random() * 140); },
    smoke() { playNoise(0.75, 0.18, 1600); playTone(260, 120, 0.35, 'sine', 0.08); },
    chrono() { playTone(320, 740, 0.32, 'sine', 0.18); setTimeout(() => playTone(640, 980, 0.28, 'triangle', 0.14), 80); },
    dash() { playNoise(0.22, 0.2, 2400); playTone(420, 1180, 0.22, 'sawtooth', 0.14); },
    radio() { playTone(1240, 1480, 0.06, 'square', 0.08); setTimeout(() => playTone(1480, 1240, 0.06, 'square', 0.07), 70); }
  };
})();
