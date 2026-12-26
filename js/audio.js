/* 부릉봇 구조대 — 소리 (WebAudio 합성 + ko-KR 음성). 외부 파일 없음. */
(function () {
  'use strict';

  var KEY = 'buribot.muted';
  var ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  var muted = false;
  var wanted = null;      // 원하는 곡 이름
  var playing = null;     // { gain, song, step, time }
  var timer = null;
  var voice = null;

  try { muted = window.localStorage.getItem(KEY) === '1'; } catch (e) {}

  /* ---------- 자작 멜로디 ----------
     한 칸 = 8분음표, '-' = 앞 음 늘이기, '.' = 쉼 */
  var SONGS = {
    title: {
      bpm: 108, loop: true, wave: 'triangle',
      lead: 'G4 . C5 E5 D5 - C5 . A4 . C5 A4 G4 - - . ' +
            'F4 . A4 C5 E5 - D5 . C5 A4 B4 D5 C5 - - .',
      bass: 'C3 . G3 . C3 . G3 . F3 . C3 . C3 . G3 . ' +
            'F3 . C3 . A2 . E3 . D3 . G2 . C3 . G3 .'
    },
    drive: {
      bpm: 132, loop: true, wave: 'square', hat: true,
      lead: 'D4 F#4 A4 . B4 A4 F#4 . G4 B4 D5 . C#5 B4 A4 . ' +
            'D5 . B4 G4 A4 F#4 D4 . E4 G4 B4 A4 D5 - . .',
      bass: 'D3 D3 A2 D3 D3 D3 A2 D3 G2 G2 D3 G2 A2 A2 E3 A2 ' +
            'G2 G2 D3 G2 D3 D3 A2 D3 E3 E3 A2 A2 D3 A2 D3 .'
    },
    battle: {
      bpm: 124, loop: true, wave: 'square', hat: true,
      lead: 'A4 . A4 C5 . A4 E5 - D5 . C5 D5 . C5 B4 - ' +
            'A4 . A4 C5 . E5 G5 - F5 E5 D5 C5 B4 . E5 .',
      bass: 'A2 A3 A2 A3 A2 A3 A2 A3 F2 F3 F2 F3 G2 G3 G2 G3 ' +
            'A2 A3 A2 A3 C3 C4 C3 C4 D3 D4 D3 D4 E3 E4 E3 E4'
    },
    win: {
      bpm: 120, loop: true, wave: 'triangle',
      lead: 'C5 E5 G5 . E5 G5 C6 - A5 . F5 A5 G5 - - . ' +
            'F5 . D5 F5 E5 . C5 E5 D5 E5 F5 B4 C5 - - .',
      bass: 'C3 . E3 . G3 . E3 . F3 . A3 . C3 . G3 . ' +
            'D3 . F3 . C3 . E3 . G2 . B2 . C3 . . .'
    }
  };

  var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function freq(n) {
    var sharp = n.charAt(1) === '#';
    var midi = 12 * (Number(n.slice(sharp ? 2 : 1)) + 1) + SEMI[n.charAt(0)] + (sharp ? 1 : 0);
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // 문자열 → 칸 배열: 시작 칸에만 {f, len}
  function parse(str) {
    var t = str.trim().split(/\s+/), out = [], last = null;
    for (var i = 0; i < t.length; i++) {
      if (t[i] === '.') { out.push(null); last = null; }
      else if (t[i] === '-') { out.push(null); if (last) last.len++; }
      else { last = { f: freq(t[i]), len: 1 }; out.push(last); }
    }
    return out;
  }

  Object.keys(SONGS).forEach(function (k) {
    SONGS[k].leadN = parse(SONGS[k].lead);
    SONGS[k].bassN = parse(SONGS[k].bass);
  });

  /* ---------- 합성 도구 ---------- */
  function tone(dest, type, f0, f1, t, dur, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
    o.onended = function () { o.disconnect(); g.disconnect(); };
  }

  function noise(dest, filter, f0, f1, t, dur, vol) {
    var s = ctx.createBufferSource(), bq = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    bq.type = filter;
    bq.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) bq.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bq); bq.connect(g); g.connect(dest);
    s.start(t); s.stop(t + dur + 0.02);
    s.onended = function () { s.disconnect(); bq.disconnect(); g.disconnect(); };
  }

  function arp(notes, type, gap, dur, vol, t) {
    for (var i = 0; i < notes.length; i++) {
      var f = freq(notes[i]);
      tone(sfxBus, type, f, f, t + i * gap, dur, vol);
    }
  }

  var SFX = {
    tap: function (t) { tone(sfxBus, 'sine', 660, 990, t, 0.08, 0.3); },
    star: function (t) { arp(['E6', 'B6'], 'sine', 0.07, 0.18, 0.22, t); },
    bump: function (t) {
      tone(sfxBus, 'sine', 180, 60, t, 0.22, 0.45);
      noise(sfxBus, 'lowpass', 600, 150, t, 0.15, 0.25);
    },
    boost: function (t) {
      noise(sfxBus, 'bandpass', 300, 3000, t, 0.5, 0.3);
      tone(sfxBus, 'triangle', 220, 880, t, 0.45, 0.2);
    },
    transform: function (t) {
      for (var i = 0; i < 6; i++) {
        tone(sfxBus, 'square', 150 + i * 90, 300 + i * 160, t + i * 0.13, 0.11, 0.1);
        noise(sfxBus, 'highpass', 3000, 3000, t + i * 0.13, 0.04, 0.12);
      }
      arp(['C5', 'E5', 'G5', 'C6'], 'triangle', 0.07, 0.5, 0.2, t + 0.8);
    },
    punch: function (t) {
      noise(sfxBus, 'lowpass', 1800, 200, t, 0.12, 0.4);
      tone(sfxBus, 'sine', 220, 70, t, 0.13, 0.4);
    },
    hit: function (t) {
      tone(sfxBus, 'square', 520, 180, t, 0.16, 0.15);
      noise(sfxBus, 'bandpass', 2200, 800, t, 0.1, 0.25);
    },
    win: function (t) {
      arp(['C5', 'E5', 'G5'], 'triangle', 0.11, 0.2, 0.28, t);
      arp(['C6'], 'triangle', 0, 0.6, 0.28, t + 0.36);
      arp(['E5', 'G5'], 'sine', 0, 0.6, 0.15, t + 0.36);
    },
    // 벌주는 소리가 아니라 "다시 해 보자" 느낌
    wrong: function (t) { arp(['E4', 'C4'], 'sine', 0.14, 0.2, 0.25, t); },
    horn: function (t) {
      for (var i = 0; i < 2; i++) {
        tone(sfxBus, 'square', 392, 392, t + i * 0.22, 0.17, 0.09);
        tone(sfxBus, 'square', 494, 494, t + i * 0.22, 0.17, 0.09);
      }
    },
    rescue: function (t) { arp(['G5', 'A5', 'C6', 'E6', 'G6'], 'sine', 0.09, 0.35, 0.22, t); }
  };

  /* ---------- 음악 스케줄러 ---------- */
  function hidden() {
    return typeof document !== 'undefined' && document.hidden;
  }

  function stopTrack() {
    if (timer !== null) { clearInterval(timer); timer = null; }
    if (!playing) return;
    var g = playing.gain, t = ctx.currentTime;
    playing = null;
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.12);
    setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 400);
  }

  function tick() {
    try {
      if (!playing) return;
      var p = playing, s = p.song, dur = 30 / s.bpm, now = ctx.currentTime;
      if (p.time < now) p.time = now + 0.05;   // 밀렸으면 몰아치지 않고 건너뜀
      while (p.time < now + 0.3) {
        var i = p.step % s.leadN.length;
        var l = s.leadN[i], b = s.bassN[p.step % s.bassN.length];
        var lv = s.wave === 'square' ? 0.09 : 0.24;
        if (l) tone(p.gain, s.wave, l.f, l.f, p.time, dur * l.len * 0.92, lv);
        if (b) tone(p.gain, 'triangle', b.f, b.f, p.time, dur * b.len * 0.85, 0.22);
        if (s.hat && i % 2 === 1) noise(p.gain, 'highpass', 6000, 6000, p.time, 0.03, 0.07);
        p.time += dur;
        p.step++;
      }
    } catch (e) {}
  }

  // wanted 상태에 실제 재생을 맞춘다
  function sync() {
    if (!ctx) return;
    var song = !muted && !hidden() && wanted ? SONGS[wanted] : null;
    if (playing && playing.song === song) return;
    stopTrack();
    if (!song) return;
    var g = ctx.createGain();
    g.connect(musicBus);
    playing = { gain: g, song: song, step: 0, time: ctx.currentTime + 0.15 };
    tick();
    timer = setInterval(tick, 80);
  }

  function resume() {
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !hidden()) {
      var p = ctx.resume();
      if (p && p.then) p.then(sync, function () {});
    }
  }

  /* ---------- 음성 ---------- */
  function synth() {
    return window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  }

  function pickVoice() {
    try {
      var list = synth().getVoices().filter(function (v) { return /^ko([-_]|$)/i.test(v.lang); });
      var local = list.filter(function (v) { return v.localService; });   // 오프라인 음성 우선
      voice = local[0] || list[0] || voice;
    } catch (e) {}
  }

  function duck(on) {
    try {
      if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.2 : 0.55, ctx.currentTime, 0.08);
    } catch (e) {}
  }

  var speakToken = 0;

  function hush() {
    speakToken++;
    try { if (synth()) synth().cancel(); } catch (e) {}
    duck(false);
  }

  var current = null;   // 끝나기 전에 GC 되지 않게 붙잡아 둠

  /* ---------- 공개 API ---------- */
  var Sound = {
    init: function () {
      try {
        if (!ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          var c = new AC();
          var comp = c.createDynamicsCompressor();
          comp.connect(c.destination);
          master = c.createGain();
          master.gain.value = muted ? 0 : 0.5;
          master.connect(comp);
          musicBus = c.createGain();
          musicBus.gain.value = 0.55;
          musicBus.connect(master);
          sfxBus = c.createGain();
          sfxBus.gain.value = 0.8;
          sfxBus.connect(master);
          noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          ctx = c;
        }
        resume();
        sync();
      } catch (e) {}
    },

    music: function (name) {
      try {
        wanted = SONGS.hasOwnProperty(name) ? name : null;
        sync();
      } catch (e) {}
    },

    sfx: function (name) {
      try {
        if (!ctx || muted || hidden() || !SFX.hasOwnProperty(name)) return;
        resume();
        SFX[name](ctx.currentTime + 0.005);
      } catch (e) {}
    },

    speak: function (text) {
      try {
        var s = synth();
        if (!s) return;
        var token = ++speakToken;
        s.cancel();
        duck(false);
        if (muted || hidden() || !text) return;
        if (!voice) pickVoice();
        var u = new window.SpeechSynthesisUtterance(String(text));
        u.lang = 'ko-KR';
        if (voice) u.voice = voice;
        u.rate = 0.95;
        u.pitch = 1.15;
        u.volume = 0.9;
        u.onstart = function () { if (current === u) duck(true); };
        u.onend = u.onerror = function () { if (current === u) duck(false); };
        current = u;
        // Android Chrome은 cancel 직후의 speak를 버리는 경우가 있어 잠깐 뒤에 말한다
        setTimeout(function () {
          try { if (token === speakToken) { s.resume(); s.speak(u); } } catch (e) {}
        }, 60);
      } catch (e) {}
    },

    setMuted: function (value) {
      try {
        muted = !!value;
        try { window.localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
        if (muted) hush();
        if (master) master.gain.setValueAtTime(muted ? 0 : 0.5, ctx.currentTime);
        sync();
      } catch (e) {}
    }
  };

  Object.defineProperty(Sound, 'muted', {
    enumerable: true,
    get: function () { return muted; },
    set: function (v) { Sound.setMuted(v); }
  });

  try {
    document.addEventListener('visibilitychange', function () {
      try {
        if (document.hidden) {
          hush();
          sync();
          if (ctx) {
            var p = ctx.suspend();
            if (p && p.catch) p.catch(function () {});
          }
        } else {
          resume();
          sync();
        }
      } catch (e) {}
    });
    // 전화 등으로 끊긴 뒤에는 터치해야 다시 켜지는 경우가 있음
    ['pointerdown', 'pointerup', 'touchend'].forEach(function (type) {
      document.addEventListener(type, function () {
        try { resume(); } catch (e) {}
      }, true);
    });
    if (synth()) {
      pickVoice();
      if (synth().addEventListener) synth().addEventListener('voiceschanged', pickVoice);
    }
  } catch (e) {}

  window.Sound = Sound;
})();
