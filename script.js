(() => {
  'use strict';

  const canvas = document.getElementById('asciiCanvas');
  const canvasWrap = document.getElementById('canvasWrap');
  const ctx = canvas.getContext('2d', { alpha: true });

  // Offscreen canvases
  const glowCanvas = document.createElement('canvas');
  const glowCtx = glowCanvas.getContext('2d');
  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  const underlayCanvas = document.createElement('canvas');
  const underlayCtx = underlayCanvas.getContext('2d');
  const prevUnderlayCanvas = document.createElement('canvas');
  const prevUnderlayCtx = prevUnderlayCanvas.getContext('2d');

  // UI elements
  const modeBar = document.getElementById('modeBar');
  const modeButtons = Array.from(modeBar.querySelectorAll('.mode-btn'));
  const soundToast = document.getElementById('soundToast');
  const musicBtn = document.getElementById('musicBtn');
  const prevPhotoBtn = document.getElementById('prevPhotoBtn');
  const photoLoopBtn = document.getElementById('photoLoopBtn');
  const nextPhotoBtn = document.getElementById('nextPhotoBtn');
  const progressFill = document.getElementById('progressFill');
  const clarityBtn = document.getElementById('clarityBtn');
  const tiltBtn = document.getElementById('tiltBtn');
  const glowBtn = document.getElementById('glowBtn');
  const autoBtn = document.getElementById('autoBtn');
  const densityBtn = document.getElementById('densityBtn');
  const saveBtn = document.getElementById('saveBtn');
  const uploadBtn = document.getElementById('uploadBtn');
  const fileInput = document.getElementById('fileInput');
  const dropOverlay = document.getElementById('dropOverlay');

  // 7 curated appealing styles
  const MODES = ['ascii', 'celestial', 'bloom', 'matrix', 'constellation', 'halftone', 'fireflies'];

  // Face clarity underlay levels (default: Soft)
  const CLARITY_LEVELS = [
    { label: 'Off', alpha: 0 },
    { label: 'Subtle', alpha: 0.22 },
    { label: 'Soft', alpha: 0.36 },
    { label: 'Clear', alpha: 0.52 },
  ];

  // Symbol ramps
  const RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const RAMP_LEN = RAMP.length;
  const CELESTIAL_RAMP = ['·', '∘', '◦', '⋆', '✧', '✦', '❖', '◈', '✺', '❋', '★'];
  const BLOOM_RAMP = ['·', '°', '∘', '✧', '♡', '❀', '✿', '♥', '✦'];
  const MATRIX_CHARS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789';

  // Density presets
  const DENSITIES = [
    { label: 'Medium', cols: 105 },
    { label: 'High', cols: 145 },
    { label: 'Ultra', cols: 185 },
  ];

  const DEFAULT_EYES = [
    { cx: 0.365, cy: 0.312, rx: 0.062, ry: 0.032 },
    { cx: 0.558, cy: 0.318, rx: 0.060, ry: 0.032 },
  ];

  // State — requested defaults: 3s photo, Vortex only, Music always on, Clarity Soft, Glow on, Auto Style on
  let currentMode = 'ascii';
  let densityIndex = 1; // High
  let clarityIndex = 2; // Soft
  let glowEnabled = true;
  let tiltEnabled = true;
  let autoCycle = true; // Auto Style ON by default
  let photoAutoCycle = true;
  let paused = false;

  // Gallery timing: 3 seconds per photo, smooth 1.15s velvety glide, 9s (3 photos) per style
  const PHOTO_INTERVAL = 3.0;
  const MORPH_DURATION = 1.15;
  const STYLE_INTERVAL = 9.0;

  let galleryItems = [];
  let galleryIndex = 0;
  let photoClock = 0;
  let morphClock = MORPH_DURATION;
  let hasPrevUnderlay = false;
  let activeEyes = DEFAULT_EYES;
  let activeFaceX = 0.5;
  let activeFaceY = 0.35;
  let currentImage = null;

  let width = 0;
  let height = 0;
  let dpr = 1;

  // Portrait bounding box (plus previous box for aspect-safe crossfade)
  let boxX = 0;
  let boxY = 0;
  let boxW = 0;
  let boxH = 0;
  let prevBoxX = 0;
  let prevBoxY = 0;
  let prevBoxW = 0;
  let prevBoxH = 0;
  let fontSize = 8;
  let gridCols = 145;
  let gridRows = 85;
  let cellWGlobal = 5;
  let cellHGlobal = 8;

  // Per-photo automatic exposure & soft mood aurora
  let photoAutoGain = 1.0;
  let photoAutoGamma = 0.75;
  let photoHiCompress = 1.0;
  let photoIsBW = false;
  let activeHaloTint = 'rgba(244, 182, 214, 0.12)';

  // Particles & ambient visuals
  let particles = [];
  let matrixDrops = [];
  let bgStars = [];
  let bokehMotes = [];
  let constellationPairs = [];
  let shockwaves = [];

  // Animation state
  let lastTime = performance.now();
  let elapsed = 0;
  let introClock = 0;
  let autoClock = 0;
  let windGust = 0;
  let musicPulse = 0;

  let nextBlinkAt = 3.6;
  let blinkProgress = 0;
  let blinkPhase = 0;

  const pointer = {
    x: -9999,
    y: -9999,
    vx: 0,
    vy: 0,
    nx: 0,
    ny: 0,
    down: false,
    active: false,
  };

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // =========================================================================
  // Lush Dreamy Ambient Background Music Engine (Always On + Auto-Unlock)
  // =========================================================================
  const AmbientMusic = (() => {
    let ctxAudio = null;
    let masterGain = null;
    let delayNode = null;
    let chordTimer = null;
    let arpTimer = null;
    let playing = false;
    let userMuted = false;
    let chordIndex = 0;
    let arpStep = 0;

    const CHORDS = [
      { pad: [174.61, 220.0, 261.63, 329.63], arp: [349.23, 440.0, 523.25, 659.25, 783.99, 659.25] },
      { pad: [196.0, 246.94, 293.66, 329.63], arp: [392.0, 493.88, 587.33, 659.25, 783.99, 587.33] },
      { pad: [164.81, 196.0, 246.94, 293.66], arp: [329.63, 392.0, 493.88, 587.33, 659.25, 493.88] },
      { pad: [110.0, 164.81, 246.94, 261.63], arp: [440.0, 523.25, 659.25, 783.99, 987.77, 659.25] },
    ];

    function initAudio() {
      if (ctxAudio) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctxAudio = new AC();

      masterGain = ctxAudio.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctxAudio.currentTime);

      delayNode = ctxAudio.createDelay(1.5);
      delayNode.delayTime.value = 0.42;
      const feedback = ctxAudio.createGain();
      feedback.gain.value = 0.36;
      const delayFilter = ctxAudio.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1800;

      delayNode.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delayNode);
      delayFilter.connect(masterGain);

      masterGain.connect(ctxAudio.destination);
      return true;
    }

    function playPadChord() {
      if (!playing || !ctxAudio || ctxAudio.state !== 'running') return;
      const now = ctxAudio.currentTime;
      const chord = CHORDS[chordIndex % CHORDS.length];
      chordIndex++;

      const padFilter = ctxAudio.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(620, now);
      padFilter.frequency.linearRampToValueAtTime(980, now + 2.2);
      padFilter.frequency.linearRampToValueAtTime(560, now + 4.8);
      padFilter.connect(masterGain);

      chord.pad.forEach((freq, idx) => {
        [-0.35, 0.35].forEach((detuneHz) => {
          const osc = ctxAudio.createOscillator();
          const gain = ctxAudio.createGain();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq + detuneHz, now);

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(idx === 0 ? 0.085 : 0.042, now + 1.5);
          gain.gain.setValueAtTime(idx === 0 ? 0.085 : 0.042, now + 3.1);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 5.2);

          osc.connect(gain);
          gain.connect(padFilter);
          osc.start(now);
          osc.stop(now + 5.4);
        });
      });

      musicPulse = 0.85;
    }

    function playHarpNote() {
      if (!playing || !ctxAudio || ctxAudio.state !== 'running') return;
      const now = ctxAudio.currentTime;
      const chord = CHORDS[(chordIndex - 1 + CHORDS.length) % CHORDS.length];
      const freq = chord.arp[arpStep % chord.arp.length];
      arpStep++;

      const osc = ctxAudio.createOscillator();
      const harmonic = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      const harmGain = ctxAudio.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

      harmGain.gain.setValueAtTime(0.0001, now);
      harmGain.gain.linearRampToValueAtTime(0.014, now + 0.012);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);

      gain.connect(masterGain);
      gain.connect(delayNode);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + 1.5);
      harmonic.stop(now + 0.7);

      musicPulse = Math.max(musicPulse, 0.35);
    }

    function beginLoops() {
      clearInterval(chordTimer);
      clearInterval(arpTimer);
      const now = ctxAudio.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(0.38, now + 1.4);

      playPadChord();
      chordTimer = setInterval(playPadChord, 4800);
      arpTimer = setInterval(playHarpNote, 820);
      if (soundToast) soundToast.classList.remove('visible');
    }

    function start(isAutoBoot = false) {
      if (!initAudio()) return;
      userMuted = false;
      playing = true;
      updateButton();

      if (ctxAudio.state === 'running') {
        beginLoops();
      } else {
        ctxAudio.resume().then(() => {
          if (playing && ctxAudio.state === 'running') {
            beginLoops();
          } else if (isAutoBoot && soundToast) {
            soundToast.classList.add('visible');
          }
        }).catch(() => {
          if (isAutoBoot && soundToast) soundToast.classList.add('visible');
        });
        if (isAutoBoot && ctxAudio.state !== 'running' && soundToast) {
          soundToast.classList.add('visible');
        }
      }
    }

    function stop(byUser = true) {
      if (byUser) userMuted = true;
      playing = false;
      clearInterval(chordTimer);
      clearInterval(arpTimer);
      if (soundToast) soundToast.classList.remove('visible');
      if (ctxAudio && masterGain) {
        const now = ctxAudio.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
      }
      updateButton();
    }

    function toggle() {
      if (playing && ctxAudio && ctxAudio.state === 'running') stop(true);
      else start(false);
    }

    function unlockOnGesture() {
      if (userMuted) return;
      if (!ctxAudio || ctxAudio.state !== 'running') {
        start(false);
      }
    }

    function updateButton() {
      musicBtn.textContent = playing ? '♪ Music: On' : '♪ Music: Off';
      musicBtn.classList.toggle('music-on', playing);
    }

    return { start, stop, toggle, unlockOnGesture };
  })();

  function spawnShockwave(x, y, maxR = 260, force = 16, color = 'rgba(244, 182, 214, 0.72)') {
    shockwaves.push({ x, y, r: 8, maxR, speed: 440, force, color });
  }

  function analyzePhotoTone(data, cols, rows) {
    const step = Math.max(1, Math.floor((cols * rows) / 1200));
    const lums = [];
    let sumR = 0, sumG = 0, sumB = 0, satSum = 0, cnt = 0;

    for (let i = 0; i < cols * rows; i += step) {
      const idx = i * 4;
      if (data[idx + 3] < 40) continue;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lums.push(l);

      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      satSum += mx - mn;

      if (l > 0.16 && l < 0.85) {
        sumR += r;
        sumG += g;
        sumB += b;
        cnt++;
      }
    }

    if (lums.length === 0) return;
    lums.sort((a, b) => a - b);
    const p50 = lums[Math.floor(lums.length * 0.50)];
    const p90 = lums[Math.floor(lums.length * 0.90)];
    const avgSat = satSum / lums.length;

    photoIsBW = avgSat < 0.045;
    photoAutoGain = clamp(0.46 / Math.max(0.20, p50), 0.78, 1.38);
    photoAutoGamma = p50 < 0.36 ? 0.68 : p50 > 0.62 ? 0.86 : 0.75;
    photoHiCompress = p90 > 0.80 ? 0.86 : 0.96;

    if (cnt > 10) {
      let ar = Math.round(clamp((sumR / cnt) * 255, 85, 245));
      let ag = Math.round(clamp((sumG / cnt) * 255, 75, 225));
      let ab = Math.round(clamp((sumB / cnt) * 255, 95, 245));
      if (photoIsBW) {
        ar = 215; ag = 185; ab = 225;
      }
      const root = document.documentElement.style;
      root.setProperty('--aurora-c1', `rgba(${ar}, ${ag}, ${ab}, 0.56)`);
      root.setProperty('--aurora-c2', `rgba(${Math.round(lerp(ab, 155, 0.45))}, ${Math.round(lerp(ar, 210, 0.5))}, ${Math.round(lerp(ag, 240, 0.55))}, 0.46)`);
      activeHaloTint = `rgba(${ar}, ${ag}, ${ab}, 0.13)`;
    }
  }

  function enhanceColor(r, g, b, nx = 0.5, ny = 0.5) {
    let rf = r / 255;
    let gf = g / 255;
    let bf = b / 255;

    const rawLum = 0.299 * rf + 0.587 * gf + 0.114 * bf;

    const faceDist = Math.hypot((nx - activeFaceX) / 0.34, (ny - activeFaceY) / 0.30);
    const faceBoost = faceDist < 1.0 ? 1 + (1 - faceDist) * 0.22 : 1.0;
    const edgeDist = Math.hypot((nx - 0.5) / 0.52, (ny - 0.48) / 0.52);
    const softVignette = edgeDist > 0.72 ? clamp(1 - (edgeDist - 0.72) * 0.45, 0.74, 1.0) : 1.0;

    const gain = photoAutoGain * faceBoost * softVignette;
    rf = clamp(Math.pow(rf, photoAutoGamma) * gain, 0, 1);
    gf = clamp(Math.pow(gf, photoAutoGamma) * gain, 0, 1);
    bf = clamp(Math.pow(bf, photoAutoGamma) * gain, 0, 1);

    rf = rf > 0.72 ? 0.72 + (rf - 0.72) * 0.52 * photoHiCompress : rf;
    gf = gf > 0.72 ? 0.72 + (gf - 0.72) * 0.52 * photoHiCompress : gf;
    bf = bf > 0.72 ? 0.72 + (bf - 0.72) * 0.52 * photoHiCompress : bf;

    const avg = 0.299 * rf + 0.587 * gf + 0.114 * bf;
    const sat = photoIsBW ? 0.12 : 1.14;
    rf = clamp(avg + (rf - avg) * sat, 0, 1);
    gf = clamp(avg + (gf - avg) * sat, 0, 1);
    bf = clamp(avg + (bf - avg) * sat, 0, 1);

    if (photoIsBW) {
      rf = clamp(rf * 1.05, 0, 1);
      gf = clamp(gf * 0.99, 0, 1);
      bf = clamp(bf * 1.03, 0, 1);
    }

    const R = Math.round(clamp(rf * 232 + 12, 0, 242));
    const G = Math.round(clamp(gf * 226 + 11, 0, 238));
    const B = Math.round(clamp(bf * 226 + 12, 0, 238));
    const lum = clamp(Math.pow(clamp(rawLum * gain, 0, 1), 0.82), 0, 1);

    const celR = Math.round(lerp(R, 215, 0.28));
    const celG = Math.round(lerp(G, 224, 0.28));
    const celB = Math.round(lerp(B, 255, 0.38));

    const blR = Math.round(clamp(lerp(R, 255, 0.34), 0, 255));
    const blG = Math.round(clamp(lerp(G, 182, 0.26), 0, 255));
    const blB = Math.round(clamp(lerp(B, 218, 0.32), 0, 255));

    let gR, gG, gB;
    if (lum < 0.5) {
      const t = lum / 0.5;
      gR = Math.round(lerp(110, 238, t));
      gG = Math.round(lerp(62, 168, t));
      gB = Math.round(lerp(18, 48, t));
    } else {
      const t = (lum - 0.5) / 0.5;
      gR = Math.round(lerp(238, 255, t));
      gG = Math.round(lerp(168, 240, t));
      gB = Math.round(lerp(48, 185, t));
    }

    const sR = Math.round(lerp(R, 195, 0.38));
    const sG = Math.round(lerp(G, 224, 0.38));
    const sB = Math.round(lerp(B, 255, 0.48));

    return {
      R, G, B, lum,
      color: `rgb(${R},${G},${B})`,
      dimColor: `rgb(${Math.round(R * 0.45)},${Math.round(G * 0.45)},${Math.round(B * 0.45)})`,
      celestialColor: `rgb(${celR},${celG},${celB})`,
      bloomColor: `rgb(${blR},${blG},${blB})`,
      goldColor: `rgb(${gR},${gG},${gB})`,
      starColor: `rgb(${sR},${sG},${sB})`,
    };
  }

  function initAmbientField() {
    bgStars = [];
    for (let i = 0; i < 90; i++) {
      bgStars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.5 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        speed: 1.2 + Math.random() * 2.5,
      });
    }

    bokehMotes = [];
    const palette = [
      'rgba(244, 182, 214, ',
      'rgba(165, 180, 252, ',
      'rgba(125, 211, 252, ',
      'rgba(253, 230, 138, ',
    ];
    for (let i = 0; i < 34; i++) {
      bokehMotes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 14,
        r: 1.2 + Math.random() * 3.4,
        phase: Math.random() * Math.PI * 2,
        colorPrefix: palette[i % palette.length],
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    glowCanvas.width = Math.max(1, Math.floor(width * 0.28));
    glowCanvas.height = Math.max(1, Math.floor(height * 0.28));

    initAmbientField();
    if (currentImage) buildPortrait(currentImage, 'none');
  }

  function getGridConfigForMode() {
    const baseCols = DENSITIES[densityIndex].cols;
    if (currentMode === 'celestial' || currentMode === 'bloom') {
      return { cols: Math.round(baseCols * 0.62 * clamp(boxW / 540, 0.7, 1.15)), charAspect: 0.92 };
    }
    if (currentMode === 'halftone') {
      return { cols: Math.round(baseCols * 0.62 * clamp(boxW / 540, 0.7, 1.15)), charAspect: 1.0 };
    }
    if (currentMode === 'constellation') {
      return { cols: Math.round(baseCols * 0.68 * clamp(boxW / 540, 0.7, 1.15)), charAspect: 1.0 };
    }
    if (currentMode === 'fireflies') {
      return { cols: Math.round(baseCols * 0.74 * clamp(boxW / 540, 0.7, 1.15)), charAspect: 1.0 };
    }
    return { cols: Math.round(baseCols * clamp(boxW / 540, 0.65, 1.15)), charAspect: 0.6 };
  }

  function buildUnderlay(img, preservePrevious = false) {
    const w = Math.max(1, Math.round(boxW));
    const h = Math.max(1, Math.round(boxH));

    if (preservePrevious && underlayCanvas.width > 0 && underlayCanvas.height > 0) {
      prevUnderlayCanvas.width = underlayCanvas.width;
      prevUnderlayCanvas.height = underlayCanvas.height;
      prevUnderlayCtx.clearRect(0, 0, prevUnderlayCanvas.width, prevUnderlayCanvas.height);
      prevUnderlayCtx.drawImage(underlayCanvas, 0, 0);
      hasPrevUnderlay = true;
    } else if (!preservePrevious) {
      hasPrevUnderlay = false;
    }

    underlayCanvas.width = w;
    underlayCanvas.height = h;
    underlayCtx.clearRect(0, 0, w, h);

    if (currentMode === 'matrix') {
      underlayCtx.filter = 'grayscale(1) contrast(1.22) brightness(0.95) sepia(1) hue-rotate(82deg) saturate(2.6)';
    } else if (currentMode === 'constellation' || currentMode === 'celestial') {
      underlayCtx.filter = 'contrast(1.18) brightness(0.98) saturate(0.95) hue-rotate(10deg)';
    } else if (currentMode === 'bloom') {
      underlayCtx.filter = 'contrast(1.14) brightness(1.04) saturate(1.22) sepia(0.18) hue-rotate(-14deg)';
    } else if (currentMode === 'halftone') {
      underlayCtx.filter = 'grayscale(1) contrast(1.25) brightness(0.95) sepia(1) hue-rotate(6deg) saturate(2.3)';
    } else {
      underlayCtx.filter = 'contrast(1.14) brightness(1.02) saturate(1.16)';
    }

    underlayCtx.drawImage(img, 0, 0, w, h);
    underlayCtx.filter = 'none';

    underlayCtx.globalCompositeOperation = 'destination-in';
    const mask = underlayCtx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.24, w * 0.5, h * 0.5, Math.max(w, h) * 0.58);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.74, 'rgba(255,255,255,0.78)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    underlayCtx.fillStyle = mask;
    underlayCtx.fillRect(0, 0, w, h);
    underlayCtx.globalCompositeOperation = 'source-over';
  }

  function drawUnderlay() {
    const baseAlpha = CLARITY_LEVELS[clarityIndex].alpha;
    if (baseAlpha <= 0 || !currentImage || underlayCanvas.width === 0) return;

    const introFade = clamp((introClock - 0.25) / 1.0, 0, 1);
    if (introFade <= 0.01) return;

    const gazeX = pointer.active ? clamp(pointer.nx, -1, 1) : Math.sin(elapsed * 0.42) * 0.22;
    const gazeY = pointer.active ? clamp(pointer.ny, -1, 1) : Math.cos(elapsed * 0.32) * 0.14;
    const breath = Math.sin(elapsed * 1.15) * 1.1;

    const morphT = easeInOutCubic(clamp(morphClock / MORPH_DURATION, 0, 1));

    ctx.save();
    if (hasPrevUnderlay && morphT < 0.995 && prevBoxW > 0) {
      ctx.globalAlpha = baseAlpha * (1 - morphT);
      ctx.drawImage(prevUnderlayCanvas, prevBoxX + gazeX * 1.4, prevBoxY + gazeY * 1.0 - breath, prevBoxW, prevBoxH);
    }
    ctx.globalAlpha = baseAlpha * introFade * morphT;
    ctx.drawImage(underlayCanvas, boxX + gazeX * 1.4, boxY + gazeY * 1.0 - breath, boxW, boxH);
    ctx.restore();
  }

  function drawAmbientBokeh(dt) {
    for (let i = 0; i < bokehMotes.length; i++) {
      const m = bokehMotes[i];
      if (!paused) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -20) {
          m.y = height + 20;
          m.x = Math.random() * width;
        }
        if (m.x < -20) m.x = width + 20;
        if (m.x > width + 20) m.x = -20;
      }

      const twinkle = 0.22 + 0.32 * (0.5 + 0.5 * Math.sin(elapsed * 1.8 + m.phase)) + musicPulse * 0.16;
      if (currentMode === 'bloom' || currentMode === 'celestial') {
        ctx.font = `${Math.round(m.r * 3.6)}px "Segoe UI Symbol", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = `${m.colorPrefix}${(twinkle * 0.85).toFixed(2)})`;
        ctx.fillText(currentMode === 'bloom' ? (i % 2 === 0 ? '♡' : '✿') : '✦', m.x, m.y);
      } else {
        ctx.fillStyle = `${m.colorPrefix}${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function buildPortrait(img, transition = 'scatter') {
    const prevParticles = particles;
    prevBoxX = boxX;
    prevBoxY = boxY;
    prevBoxW = boxW;
    prevBoxH = boxH;
    currentImage = img;
    const imgAspect = img.naturalWidth / img.naturalHeight;

    const padX = Math.min(width * 0.08, 60);
    const padTop = Math.max(68, Math.min(height * 0.095, 80));
    const padBottom = Math.max(96, Math.min(height * 0.135, 112));
    const availW = Math.max(200, width - padX * 2);
    const availH = Math.max(200, height - padTop - padBottom);

    if (availW / availH > imgAspect) {
      boxH = availH;
      boxW = boxH * imgAspect;
    } else {
      boxW = availW;
      boxH = boxW / imgAspect;
    }

    boxX = (width - boxW) * 0.5;
    boxY = padTop + (availH - boxH) * 0.5;
    buildUnderlay(img, transition === 'morph');

    const { cols, charAspect } = getGridConfigForMode();
    gridCols = Math.max(28, cols);
    const cellW = boxW / gridCols;
    const cellH = cellW / charAspect;
    gridRows = Math.max(20, Math.round(boxH / cellH));
    const actualCellH = boxH / gridRows;
    cellWGlobal = cellW;
    cellHGlobal = actualCellH;
    fontSize = Math.max(5.5, actualCellH * (currentMode === 'celestial' || currentMode === 'bloom' ? 1.08 : 1.12));

    sampleCanvas.width = gridCols;
    sampleCanvas.height = gridRows;
    sampleCtx.clearRect(0, 0, gridCols, gridRows);
    sampleCtx.drawImage(img, 0, 0, gridCols, gridRows);
    const data = sampleCtx.getImageData(0, 0, gridCols, gridRows).data;
    analyzePhotoTone(data, gridCols, gridRows);

    matrixDrops = [];
    for (let c = 0; c < gridCols; c++) {
      matrixDrops.push({
        head: Math.random() * gridRows,
        speed: 12 + Math.random() * 20,
        tail: 10 + Math.random() * 18,
      });
    }

    const cx = boxX + boxW * 0.5;
    const cy = boxY + boxH * 0.5;
    const maxRadius = Math.hypot(boxW, boxH) * 0.55;

    const nextParticles = [];
    const gridIndex = new Int32Array(gridCols * gridRows).fill(-1);

    for (let row = 0; row < gridRows; row++) {
      const ny = row / (gridRows - 1);
      for (let col = 0; col < gridCols; col++) {
        const nx = col / (gridCols - 1);
        const idx = (row * gridCols + col) * 4;
        if (data[idx + 3] < 20) continue;

        const cInfo = enhanceColor(data[idx], data[idx + 1], data[idx + 2], nx, ny);
        if (cInfo.lum < 0.025) continue;

        const edgeX = Math.min(nx, 1 - nx) / 0.07;
        const edgeY = Math.min(ny, 1 - ny) / 0.07;
        const edgeFade = clamp(Math.min(edgeX, edgeY), 0.15, 1);

        const charIdx = clamp(Math.floor(cInfo.lum * (RAMP_LEN - 1)), 1, RAMP_LEN - 1);
        const celIdx = clamp(Math.floor(cInfo.lum * (CELESTIAL_RAMP.length - 1)), 0, CELESTIAL_RAMP.length - 1);
        const bloomIdx = clamp(Math.floor(cInfo.lum * (BLOOM_RAMP.length - 1)), 0, BLOOM_RAMP.length - 1);

        const tx = boxX + (col + 0.5) * cellW;
        const ty = boxY + (row + 0.5) * actualCellH;

        let eyeIndex = -1;
        let eyeDist = 99;
        if (activeEyes && activeEyes.length > 0) {
          for (let e = 0; e < activeEyes.length; e++) {
            const eye = activeEyes[e];
            const dx = (nx - eye.cx) / eye.rx;
            const dy = (ny - eye.cy) / eye.ry;
            const d = Math.hypot(dx, dy);
            if (d < 1.0) {
              eyeIndex = e;
              eyeDist = d;
              break;
            }
          }
        }

        const edgeDist = Math.hypot(nx - 0.48, ny - 0.45);
        const isRightHair = nx > 0.58 && ny > 0.16 && ny < 0.86;
        const isLowerHair = ny > 0.52 && nx > 0.14 && nx < 0.85;
        let hairWeight = 0;
        if (isRightHair) hairWeight = clamp((nx - 0.55) * 2.2, 0, 1);
        else if (isLowerHair) hairWeight = clamp((ny - 0.5) * 0.9, 0, 0.55);
        else hairWeight = clamp((edgeDist - 0.34) * 1.4, 0, 0.45);

        const breathWeight = ny > 0.56 ? clamp((ny - 0.56) * 2.1, 0, 1) : 0;

        const angle = Math.atan2(ty - cy, tx - cx) + (Math.random() - 0.5) * 1.8;
        const distFromCenter = Math.hypot(tx - cx, ty - cy);
        const normDist = distFromCenter / maxRadius;
        const spawnR = (0.06 + Math.random() * 0.52) * maxRadius * (0.45 + normDist * 0.65);

        let sx = tx;
        let sy = ty;
        let delay = 0;
        if (transition === 'scatter') {
          sx = cx + Math.cos(angle) * spawnR;
          sy = cy + Math.sin(angle) * spawnR;
          delay = normDist * 0.55 + Math.random() * 0.25;
        } else if (transition === 'morph' && prevParticles.length > 0) {
          const srcP = prevParticles[Math.floor((nextParticles.length / Math.max(1, gridCols * gridRows)) * prevParticles.length) % prevParticles.length];
          sx = srcP.x + (Math.random() - 0.5) * 16;
          sy = srcP.y + (Math.random() - 0.5) * 16;
          delay = normDist * 0.22 + Math.random() * 0.14;
        }

        const pIdx = nextParticles.length;
        gridIndex[row * gridCols + col] = pIdx;

        nextParticles.push({
          col,
          row,
          tx,
          ty,
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          nx,
          ny,
          edgeFade,
          r: cInfo.R,
          g: cInfo.G,
          b: cInfo.B,
          lum: cInfo.lum,
          color: cInfo.color,
          dimColor: cInfo.dimColor,
          celestialColor: cInfo.celestialColor,
          bloomColor: cInfo.bloomColor,
          goldColor: cInfo.goldColor,
          starColor: cInfo.starColor,
          charIdx,
          celIdx,
          bloomIdx,
          matrixChar: MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)],
          phase: Math.random() * Math.PI * 2,
          orbitR: 0.8 + Math.random() * 2.4,
          orbitSpeed: 0.8 + Math.random() * 1.8,
          hairWeight,
          breathWeight,
          eyeIndex,
          eyeDist,
          delay,
        });
      }
    }

    particles = nextParticles;

    constellationPairs = [];
    if (currentMode === 'constellation') {
      const offsets = [[1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [0, 2]];
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        if (a.lum < 0.24) continue;
        if ((a.col + a.row) % 2 !== 0 && a.lum < 0.55) continue;
        for (let k = 0; k < offsets.length; k++) {
          const nc = a.col + offsets[k][0];
          const nr = a.row + offsets[k][1];
          if (nc < 0 || nc >= gridCols || nr < 0 || nr >= gridRows) continue;
          const j = gridIndex[nr * gridCols + nc];
          if (j <= i) continue;
          const b = particles[j];
          if (b.lum < 0.24) continue;
          if (Math.abs(a.lum - b.lum) < 0.22 && (i + j) % 3 === 0) {
            constellationPairs.push([i, j, (a.lum + b.lum) * 0.5]);
          }
        }
      }
    }

    if (transition === 'scatter') {
      introClock = 0;
      morphClock = MORPH_DURATION;
    } else if (transition === 'morph') {
      introClock = 0;
      morphClock = 0;
    }
  }

  function updatePhotoLoopLabel() {
    if (!photoLoopBtn) return;
    const total = Math.max(1, galleryItems.length);
    const num = galleryIndex + 1;
    photoLoopBtn.textContent = photoAutoCycle ? `3s · ${num}/${total}` : `${num}/${total}`;
    photoLoopBtn.classList.toggle('active', photoAutoCycle);
  }

  function showGalleryPhoto(index, transition = 'morph') {
    if (galleryItems.length === 0) return;
    galleryIndex = ((index % galleryItems.length) + galleryItems.length) % galleryItems.length;
    const item = galleryItems[galleryIndex];
    activeEyes = item.eyes || [];
    activeFaceX = item.faceX ?? 0.5;
    activeFaceY = item.faceY ?? 0.35;
    photoClock = 0;
    updatePhotoLoopLabel();
    buildPortrait(item.img, transition);
  }

  function setMode(mode, scatter = true) {
    if (!MODES.includes(mode)) return;
    currentMode = mode;
    autoClock = 0;
    photoClock = 0;
    modeButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
    ctx.clearRect(0, 0, width, height);
    if (currentImage) buildPortrait(currentImage, scatter ? 'morph' : 'none');
  }

  function triggerScatterBurst(originX, originY, radius = 150, strength = 22) {
    const r2 = radius * radius;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - originX;
      const dy = p.y - originY;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const force = (1 - d / radius) * strength * (0.65 + Math.random() * 0.7);
        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.4;
        p.vx += Math.cos(angle) * force;
        p.vy += Math.sin(angle) * force;
      }
    }
  }

  function updateBlink(dt) {
    if (!activeEyes || activeEyes.length === 0) {
      blinkProgress = 0;
      return;
    }
    if (blinkPhase === 0) {
      if (elapsed >= nextBlinkAt) blinkPhase = 1;
    } else if (blinkPhase === 1) {
      blinkProgress += dt * 11.5;
      if (blinkProgress >= 1) {
        blinkProgress = 1;
        blinkPhase = 2;
      }
    } else if (blinkPhase === 2) {
      blinkProgress -= dt * 7.5;
      if (blinkProgress <= 0) {
        blinkProgress = 0;
        blinkPhase = 0;
        nextBlinkAt = elapsed + 3.4 + Math.random() * 3.2;
      }
    }
  }

  function updateTilt() {
    if (!tiltEnabled) {
      canvasWrap.style.transform = 'none';
      return;
    }
    const rx = pointer.active ? -pointer.ny * 6.0 : Math.sin(elapsed * 0.5) * 1.4;
    const ry = pointer.active ? pointer.nx * 7.0 : Math.cos(elapsed * 0.4) * 1.8;
    const sc = 1 + musicPulse * 0.012;
    canvasWrap.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
  }

  function updatePhysics(dt) {
    const breath = Math.sin(elapsed * 1.15);
    const breathLift = breath * 2.0 + musicPulse * 1.8;
    const gazeX = pointer.active ? clamp(pointer.nx, -1, 1) : Math.sin(elapsed * 0.38) * 0.22;
    const gazeY = pointer.active ? clamp(pointer.ny, -1, 1) : Math.cos(elapsed * 0.28) * 0.14;

    // Vortex-only interactive swirl radius
    const interactR = Math.min(boxW, boxH) * 0.30;
    const interactR2 = interactR * interactR;

    const isMorphing = morphClock < MORPH_DURATION;
    const springK = isMorphing ? 0.072 : (currentMode === 'fireflies' ? 0.075 : 0.098);
    const damping = isMorphing ? 0.84 : (currentMode === 'fireflies' ? 0.85 : 0.82);

    for (let s = shockwaves.length - 1; s >= 0; s--) {
      const sw = shockwaves[s];
      sw.r += sw.speed * dt;
      if (sw.r > sw.maxR) shockwaves.splice(s, 1);
    }

    if (currentMode === 'matrix') {
      for (let c = 0; c < matrixDrops.length; c++) {
        const drop = matrixDrops[c];
        drop.head += drop.speed * dt;
        if (drop.head - drop.tail > gridRows) {
          drop.head = -Math.random() * 14;
          drop.speed = 12 + Math.random() * 20;
        }
      }
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      let targetX = p.tx;
      let targetY = p.ty;

      const depth = (p.lum - 0.35) * 5.0;
      targetX += gazeX * depth;
      targetY += gazeY * depth * 0.65;

      if (p.breathWeight > 0) {
        targetY -= breathLift * p.breathWeight;
        targetX += (p.nx - 0.5) * breath * 2.6 * p.breathWeight;
      }

      if (p.hairWeight > 0) {
        const wave =
          Math.sin(elapsed * 2.1 + p.ny * 8.5 + p.phase * 0.35) * 0.65 +
          Math.sin(elapsed * 3.7 - p.nx * 6.0) * 0.35;
        const amp = (2.1 + windGust * 14.0 + musicPulse * 2.4) * p.hairWeight;
        targetX += wave * amp + windGust * 9.0 * p.hairWeight;
        targetY += Math.cos(elapsed * 1.8 + p.nx * 7.0) * amp * 0.38;
      }

      if (currentMode === 'fireflies') {
        targetX += Math.cos(elapsed * p.orbitSpeed + p.phase) * p.orbitR * 1.6;
        targetY += Math.sin(elapsed * p.orbitSpeed * 1.15 + p.phase) * p.orbitR * 1.6;
      } else if (currentMode === 'constellation') {
        targetX += Math.cos(elapsed * 0.9 + p.phase) * 0.9;
        targetY += Math.sin(elapsed * 0.8 + p.phase) * 0.9;
      }

      p.eyeDim = false;
      if (p.eyeIndex !== -1 && activeEyes[p.eyeIndex]) {
        const eye = activeEyes[p.eyeIndex];
        if (p.eyeDist < 0.72) {
          targetX += gazeX * 2.2;
          targetY += gazeY * 1.4;
        }
        if (blinkProgress > 0.02) {
          const relY = (p.ny - eye.cy) / eye.ry;
          const lidLine = -1 + blinkProgress * 1.85;
          if (relY < lidLine) {
            targetY += blinkProgress * eye.ry * boxH * 0.55;
            p.eyeDim = blinkProgress > 0.35;
          }
        }
      }

      if (introClock < p.delay) {
        p.x += Math.cos(elapsed * 1.8 + p.phase) * 0.45;
        p.y += Math.sin(elapsed * 1.8 + p.phase) * 0.45;
      } else {
        const ax = (targetX - p.x) * springK;
        const ay = (targetY - p.y) * springK;
        p.vx = (p.vx + ax) * damping;
        p.vy = (p.vy + ay) * damping;

        for (let s = 0; s < shockwaves.length; s++) {
          const sw = shockwaves[s];
          const dx = p.x - sw.x;
          const dy = p.y - sw.y;
          const d = Math.hypot(dx, dy);
          const band = Math.abs(d - sw.r);
          if (band < 26 && d > 1) {
            const k = (1 - band / 26) * (1 - sw.r / sw.maxR) * sw.force * 0.32;
            p.vx += (dx / d) * k;
            p.vy += (dy / d) * k;
          }
        }

        // Silky Galaxy Vortex cursor interaction (always active!)
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < interactR2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const falloff = 1 - d / interactR;
            const swirl = falloff * (pointer.down ? 5.6 : 2.6);
            const pull = falloff * (pointer.down ? -2.0 : -0.85);
            p.vx += (-dy / d) * swirl + (dx / d) * pull;
            p.vy += (dx / d) * swirl + (dy / d) * pull;
          }
        }

        p.x += p.vx;
        p.y += p.vy;
      }
    }
  }

  function drawPortraitHalo(tint = 'rgba(244, 182, 214, 0.11)') {
    const cx = boxX + boxW * 0.5;
    const cy = boxY + boxH * 0.5;
    const r = Math.max(boxW, boxH) * 0.62;
    const halo = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    halo.addColorStop(0, tint);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
  }

  // --- Mode Renderers ---

  function drawAsciiMode(dt) {
    ctx.clearRect(0, 0, width, height);
    drawPortraitHalo(activeHaloTint);
    drawAmbientBokeh(dt);
    drawUnderlay();

    ctx.font = `600 ${fontSize.toFixed(2)}px "JetBrains Mono", "Cascadia Code", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const tick = Math.floor(elapsed * 3.5);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      let charIdx = p.charIdx;
      if (!paused && (i + tick) % 89 === 0) {
        const jitter = Math.sin(elapsed * 3.5 + p.phase) > 0 ? 1 : -1;
        charIdx = clamp(charIdx + jitter, 1, RAMP_LEN - 1);
      }
      const ch = p.eyeDim ? (blinkProgress > 0.72 ? '_' : '-') : RAMP[charIdx];
      ctx.globalAlpha = p.edgeFade;
      ctx.fillStyle = p.eyeDim ? p.dimColor : p.color;
      ctx.fillText(ch, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawCelestialMode(dt) {
    ctx.clearRect(0, 0, width, height);
    drawPortraitHalo('rgba(165, 180, 252, 0.13)');
    drawAmbientBokeh(dt);
    drawUnderlay();

    ctx.font = `${fontSize.toFixed(2)}px "Segoe UI Symbol", "Apple Symbols", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const tick = Math.floor(elapsed * 6);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.eyeDim) continue;
      let idx = p.celIdx;
      if (!paused && (i + tick) % 53 === 0) {
        idx = clamp(idx + (Math.sin(elapsed * 6 + p.phase) > 0 ? 1 : -1), 0, CELESTIAL_RAMP.length - 1);
      }
      const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 2.6 + p.phase) + musicPulse * 0.15;
      ctx.globalAlpha = clamp(p.edgeFade * twinkle, 0.1, 1);
      ctx.fillStyle = p.celestialColor;
      ctx.fillText(CELESTIAL_RAMP[idx], p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawBloomMode(dt) {
    ctx.clearRect(0, 0, width, height);
    drawPortraitHalo('rgba(244, 114, 182, 0.14)');
    drawAmbientBokeh(dt);
    drawUnderlay();

    ctx.font = `${fontSize.toFixed(2)}px "Segoe UI Symbol", "Apple Symbols", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const tick = Math.floor(elapsed * 5);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.eyeDim) continue;
      let idx = p.bloomIdx;
      if (!paused && (i + tick) % 61 === 0) {
        idx = clamp(idx + 1, 0, BLOOM_RAMP.length - 1);
      }
      const glow = 0.75 + 0.25 * Math.sin(elapsed * 2.2 + p.phase) + musicPulse * 0.15;
      ctx.globalAlpha = clamp(p.edgeFade * glow, 0.12, 1);
      ctx.fillStyle = p.bloomColor;
      ctx.fillText(BLOOM_RAMP[idx], p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawMatrixMode() {
    ctx.fillStyle = 'rgba(2, 8, 5, 0.92)';
    ctx.fillRect(0, 0, width, height);
    drawPortraitHalo('rgba(74, 222, 128, 0.1)');
    drawUnderlay();

    ctx.font = `600 ${fontSize.toFixed(2)}px "JetBrains Mono", "Cascadia Code", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const tick = Math.floor(elapsed * 14);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const drop = matrixDrops[p.col];
      const distBehindHead = drop.head - p.row;

      let rainBoost = 0;
      let isHead = false;
      if (distBehindHead >= 0 && distBehindHead < drop.tail) {
        rainBoost = 1 - distBehindHead / drop.tail;
        isHead = distBehindHead < 1.25;
      }

      if (!paused && (isHead || (i + tick) % 39 === 0)) {
        p.matrixChar = MATRIX_CHARS[(i * 7 + tick) % MATRIX_CHARS.length];
      }

      const intensity = clamp(p.lum * 0.85 + rainBoost * (0.28 + p.lum * 0.65) + musicPulse * 0.12, 0.04, 1);
      if (isHead && p.lum > 0.14) {
        ctx.fillStyle = 'rgb(215,255,230)';
      } else {
        const g = Math.round(clamp(intensity * 255, 18, 255));
        const r = Math.round(clamp(Math.pow(intensity, 2.2) * 150, 0, 180));
        const b = Math.round(clamp(intensity * 115 + rainBoost * 45, 8, 175));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }

      ctx.globalAlpha = p.edgeFade;
      const ch = p.eyeDim ? '_' : p.lum < 0.12 && rainBoost < 0.2 ? '.' : p.matrixChar;
      ctx.fillText(ch, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawConstellationMode() {
    ctx.clearRect(0, 0, width, height);
    drawPortraitHalo('rgba(147, 197, 253, 0.12)');
    drawUnderlay();

    for (let i = 0; i < bgStars.length; i++) {
      const s = bgStars[i];
      const alpha = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * s.speed + s.phase));
      ctx.fillStyle = `rgba(185, 215, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineWidth = 0.65;
    for (let k = 0; k < constellationPairs.length; k++) {
      const [i, j, avgLum] = constellationPairs[k];
      const a = particles[i];
      const b = particles[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > cellWGlobal * 3.8) continue;
      const alpha = clamp(avgLum * 0.52 * (1 - dist / (cellWGlobal * 4.2)), 0.05, 0.52);
      ctx.strokeStyle = `rgba(145, 210, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    if (pointer.active) {
      const linkR = Math.min(boxW, boxH) * 0.16;
      const linkR2 = linkR * linkR;
      ctx.lineWidth = 0.8;
      let drawn = 0;
      for (let i = 0; i < particles.length && drawn < 55; i++) {
        const p = particles[i];
        if (p.lum < 0.25) continue;
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < linkR2) {
          const alpha = (1 - Math.sqrt(d2) / linkR) * 0.55;
          ctx.strokeStyle = `rgba(180, 235, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          drawn++;
        }
      }
    }

    const maxR = Math.max(1.5, cellWGlobal * 0.44);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.eyeDim) continue;
      const twinkle = 0.78 + 0.28 * Math.sin(elapsed * 3.2 + p.phase) + musicPulse * 0.16;
      const radius = Math.max(0.55, p.lum * maxR * twinkle);

      ctx.globalAlpha = p.edgeFade;
      ctx.fillStyle = p.starColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();

      if (p.lum > 0.72 && i % 5 === 0) {
        const arm = radius * 2.4;
        ctx.strokeStyle = `rgba(230, 245, 255, ${(0.35 * twinkle).toFixed(2)})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x - arm, p.y);
        ctx.lineTo(p.x + arm, p.y);
        ctx.moveTo(p.x, p.y - arm);
        ctx.lineTo(p.x, p.y + arm);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawHalftoneMode(dt) {
    ctx.clearRect(0, 0, width, height);
    drawPortraitHalo('rgba(251, 191, 36, 0.13)');
    drawAmbientBokeh(dt);
    drawUnderlay();

    const maxR = cellWGlobal * 0.52;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.eyeDim) continue;

      const shimmer = 0.88 + 0.16 * Math.sin(elapsed * 2.4 - p.nx * 5.0 - p.ny * 4.0) + musicPulse * 0.12;
      const radius = Math.max(0.5, Math.pow(p.lum, 0.85) * maxR * shimmer);

      ctx.globalAlpha = p.edgeFade;
      ctx.fillStyle = p.goldColor;
      if (p.lum > 0.64) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - radius * 1.15);
        ctx.lineTo(p.x + radius * 1.15, p.y);
        ctx.lineTo(p.x, p.y + radius * 1.15);
        ctx.lineTo(p.x - radius * 1.15, p.y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFirefliesMode() {
    ctx.fillStyle = 'rgba(6, 5, 12, 0.25)';
    ctx.fillRect(0, 0, width, height);
    if (CLARITY_LEVELS[clarityIndex].alpha > 0 && introClock > 0.25) {
      ctx.save();
      ctx.globalAlpha = CLARITY_LEVELS[clarityIndex].alpha * 0.35;
      ctx.drawImage(underlayCanvas, boxX, boxY, boxW, boxH);
      ctx.restore();
    }

    const baseR = Math.max(1.2, cellWGlobal * 0.38);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.eyeDim) continue;

      const pulse = 0.65 + 0.45 * Math.sin(elapsed * 2.8 + p.phase) + musicPulse * 0.2;
      const r = Math.max(0.7, p.lum * baseR * pulse);

      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 2.2) {
        const boost = Math.min(1, speed / 12);
        const R = Math.round(lerp(p.r, 244, boost * 0.55));
        const G = Math.round(lerp(p.g, 195, boost * 0.55));
        const B = Math.round(lerp(p.b, 255, boost * 0.7));
        ctx.fillStyle = `rgb(${R},${G},${B})`;
      } else {
        ctx.fillStyle = p.color;
      }

      ctx.globalAlpha = p.edgeFade;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- Subtle Vortex Halo & Shockwaves ---
  function drawOverlays() {
    for (let s = 0; s < shockwaves.length; s++) {
      const sw = shockwaves[s];
      const alpha = clamp(1 - sw.r / sw.maxR, 0, 1);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = 2.2 * alpha + 0.6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (tiltEnabled && pointer.active) {
      const sheenX = boxX + (pointer.nx * 0.5 + 0.5) * boxW;
      const sheenY = boxY + (pointer.ny * 0.5 + 0.5) * boxH;
      const sheen = ctx.createRadialGradient(sheenX, sheenY, 10, sheenX, sheenY, Math.max(boxW, boxH) * 0.55);
      sheen.addColorStop(0, 'rgba(255, 220, 240, 0.08)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = sheen;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.restore();
    }
  }

  function render(now) {
    requestAnimationFrame(render);

    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (!paused) {
      elapsed += rawDt;
      introClock += rawDt;
      morphClock = Math.min(MORPH_DURATION, morphClock + rawDt);
      windGust *= Math.pow(0.18, rawDt);
      musicPulse *= Math.pow(0.12, rawDt);
      updateBlink(rawDt);

      // Automatic 3-second silky photo glide in every style
      if (photoAutoCycle && galleryItems.length > 1) {
        photoClock += rawDt;
        if (progressFill) {
          progressFill.style.width = `${clamp((photoClock / PHOTO_INTERVAL) * 100, 0, 100).toFixed(1)}%`;
        }
        if (photoClock >= PHOTO_INTERVAL) {
          showGalleryPhoto(galleryIndex + 1, 'morph');
        }
      } else if (progressFill) {
        progressFill.style.width = '0%';
      }

      // Automatic style cycling every 9 seconds (3 photos per style)
      if (autoCycle) {
        autoClock += rawDt;
        if (autoClock >= STYLE_INTERVAL) {
          const nextIdx = (MODES.indexOf(currentMode) + 1) % MODES.length;
          setMode(MODES[nextIdx], true);
        }
      }

      if (particles.length > 0) updatePhysics(rawDt);
    }

    updateTilt();

    if (particles.length === 0) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    if (currentMode === 'ascii') drawAsciiMode(rawDt);
    else if (currentMode === 'celestial') drawCelestialMode(rawDt);
    else if (currentMode === 'bloom') drawBloomMode(rawDt);
    else if (currentMode === 'matrix') drawMatrixMode();
    else if (currentMode === 'constellation') drawConstellationMode();
    else if (currentMode === 'halftone') drawHalftoneMode(rawDt);
    else if (currentMode === 'fireflies') drawFirefliesMode();

    if (glowEnabled) {
      glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
      glowCtx.filter = currentMode === 'fireflies' || currentMode === 'bloom' ? 'blur(7px)' : 'blur(5px)';
      glowCtx.drawImage(canvas, 0, 0, glowCanvas.width, glowCanvas.height);
      glowCtx.filter = 'none';

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.36 + musicPulse * 0.12;
      ctx.drawImage(glowCanvas, 0, 0, width, height);
      ctx.restore();
    }

    drawOverlays();

    pointer.vx *= 0.82;
    pointer.vy *= 0.82;
  }

  // Image loading
  function loadCustomImage(src) {
    const img = new Image();
    img.onload = () => {
      galleryItems.push({ img, label: `Custom ${galleryItems.length + 1}`, faceX: 0.5, faceY: 0.35, eyes: [] });
      showGalleryPhoto(galleryItems.length - 1, 'scatter');
    };
    img.src = src;
  }

  function preloadGallery() {
    const rawList = Array.isArray(window.PORTRAIT_GALLERY) && window.PORTRAIT_GALLERY.length > 0
      ? window.PORTRAIT_GALLERY
      : [{ label: 'Portrait 1', faceX: 0.46, faceY: 0.34, eyes: DEFAULT_EYES, src: window.DEFAULT_PORTRAIT_DATA_URL }];

    const loaded = new Array(rawList.length);

    rawList.forEach((entry, idx) => {
      const img = new Image();
      img.onload = () => {
        loaded[idx] = {
          img,
          label: entry.label || `Memory ${idx + 1}`,
          faceX: entry.faceX ?? 0.5,
          faceY: entry.faceY ?? 0.35,
          eyes: entry.eyes || [],
        };
        const curImg = currentImage;
        galleryItems = loaded.filter(Boolean);
        if (idx === 0 && !curImg) {
          showGalleryPhoto(0, 'scatter');
        } else if (curImg) {
          const foundIdx = galleryItems.findIndex((it) => it.img === curImg);
          galleryIndex = foundIdx >= 0 ? foundIdx : 0;
          updatePhotoLoopLabel();
        }
      };
      img.src = entry.src;
    });
  }

  function handleFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => loadCustomImage(e.target.result);
    reader.readAsDataURL(file);
  }

  function saveSnapshot() {
    const snap = document.createElement('canvas');
    snap.width = canvas.width;
    snap.height = canvas.height;
    const sctx = snap.getContext('2d');
    sctx.fillStyle = '#07060d';
    sctx.fillRect(0, 0, snap.width, snap.height);
    sctx.drawImage(canvas, 0, 0);
    const link = document.createElement('a');
    link.download = `portrait-${currentMode}.png`;
    link.href = snap.toDataURL('image/png');
    link.click();
  }

  // Pointer events (Vortex-only interaction + instant music unlock)
  function updatePointer(clientX, clientY) {
    const prevX = pointer.active ? pointer.x : clientX;
    const prevY = pointer.active ? pointer.y : clientY;
    pointer.x = clientX;
    pointer.y = clientY;
    pointer.vx = clamp(clientX - prevX, -40, 40);
    pointer.vy = clamp(clientY - prevY, -40, 40);
    pointer.nx = (clientX - width * 0.5) / (width * 0.5);
    pointer.ny = (clientY - height * 0.5) / (height * 0.5);
    pointer.active = true;

    const speed = Math.hypot(pointer.vx, pointer.vy);
    if (speed > 18) windGust = Math.min(1.1, windGust + speed * 0.004);
  }

  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((evt) => {
    window.addEventListener(evt, () => AmbientMusic.unlockOnGesture(), { passive: true });
  });

  if (soundToast) {
    soundToast.addEventListener('click', (e) => {
      e.stopPropagation();
      AmbientMusic.start(false);
    });
  }

  canvas.addEventListener('pointermove', (e) => updatePointer(e.clientX, e.clientY));
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true;
    updatePointer(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', () => {
    if (pointer.down && pointer.active) {
      triggerScatterBurst(pointer.x, pointer.y, Math.min(boxW, boxH) * 0.34, 24);
      spawnShockwave(pointer.x, pointer.y, 260, 14, 'rgba(244, 182, 214, 0.72)');
    }
    pointer.down = false;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.active = false;
    pointer.down = false;
  });

  // Mode buttons
  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode, true));
  });

  // Toolbar buttons
  musicBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    AmbientMusic.toggle();
  });
  prevPhotoBtn.addEventListener('click', () => showGalleryPhoto(galleryIndex - 1, 'morph'));
  nextPhotoBtn.addEventListener('click', () => showGalleryPhoto(galleryIndex + 1, 'morph'));
  photoLoopBtn.addEventListener('click', () => {
    photoAutoCycle = !photoAutoCycle;
    photoClock = 0;
    updatePhotoLoopLabel();
  });
  clarityBtn.addEventListener('click', () => {
    clarityIndex = (clarityIndex + 1) % CLARITY_LEVELS.length;
    clarityBtn.textContent = `Clarity: ${CLARITY_LEVELS[clarityIndex].label}`;
    clarityBtn.classList.toggle('active', clarityIndex > 0);
  });
  tiltBtn.addEventListener('click', () => {
    tiltEnabled = !tiltEnabled;
    tiltBtn.classList.toggle('active', tiltEnabled);
  });
  glowBtn.addEventListener('click', () => {
    glowEnabled = !glowEnabled;
    glowBtn.classList.toggle('active', glowEnabled);
  });
  autoBtn.addEventListener('click', () => {
    autoCycle = !autoCycle;
    autoClock = 0;
    autoBtn.classList.toggle('active', autoCycle);
  });
  densityBtn.addEventListener('click', () => {
    densityIndex = (densityIndex + 1) % DENSITIES.length;
    densityBtn.textContent = `Detail: ${DENSITIES[densityIndex].label}`;
    if (currentImage) buildPortrait(currentImage, 'none');
  });
  saveBtn.addEventListener('click', saveSnapshot);
  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
      fileInput.value = '';
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    if (key >= '1' && key <= String(MODES.length)) {
      setMode(MODES[Number(key) - 1], true);
    } else if (e.key === 'ArrowRight') {
      showGalleryPhoto(galleryIndex + 1, 'morph');
    } else if (e.key === 'ArrowLeft') {
      showGalleryPhoto(galleryIndex - 1, 'morph');
    } else if (key === 'm') AmbientMusic.toggle();
    else if (key === 'p') photoLoopBtn.click();
    else if (key === 'n') showGalleryPhoto(galleryIndex + 1, 'morph');
    else if (key === 'c') clarityBtn.click();
    else if (key === 't') tiltBtn.click();
    else if (key === 'g') glowBtn.click();
    else if (key === 'r' && currentImage) buildPortrait(currentImage, 'scatter');
    else if (key === 'w') windGust = 1.5;
    else if (key === 'd') densityBtn.click();
    else if (key === 'a') autoBtn.click();
    else if (key === 's') saveSnapshot();
    else if (e.code === 'Space') {
      e.preventDefault();
      paused = !paused;
    }
  });

  // Drag & drop photo swap
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropOverlay.classList.add('visible');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.remove('visible');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.remove('visible');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  window.addEventListener('resize', resize);

  const initialHash = window.location.hash.replace('#', '').toLowerCase();
  if (MODES.includes(initialHash)) {
    currentMode = initialHash;
    modeButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === currentMode));
  }

  // Boot
  resize();
  preloadGallery();
  AmbientMusic.start(true);
  requestAnimationFrame(render);
})();
