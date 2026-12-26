/* 출동! 부릉봇 구조대 — 게임 본체 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), g = cv.getContext('2d');
  const BOTS = window.BOTS, LEVELS = window.LEVELS, S = window.Sound;
  const SAVE = 'buribot.save';

  let W = 0, H = 0;
  let save = { bot: BOTS[0].id, cleared: 0, hardCleared: 0, hard: false };
  try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE)) || {}); } catch (e) {}
  const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) {} };

  /* ---------- 그림 ---------- */
  const IMG = {};
  function img(name) {
    if (!IMG[name]) { IMG[name] = new Image(); IMG[name].src = `assets/img/${name}.webp`; }
    return IMG[name];
  }
  BOTS.forEach((b) => ['robot_', 'car_', 'top_'].forEach((p) => img(p + b.id)));
  ['star', 'cone', 'rock', 'box'].forEach(img);

  // 가운데(x,y) 기준, 높이 h로 그리기
  function sprite(name, x, y, h, o = {}) {
    const im = img(name);
    if (!im.complete || !im.naturalWidth) return;
    const w = h * im.naturalWidth / im.naturalHeight;
    g.save();
    g.translate(x, y);
    if (o.rot) g.rotate(o.rot);
    g.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1);
    if (o.alpha != null) g.globalAlpha = o.alpha;
    g.drawImage(im, -w / 2, -h / 2, w, h);
    g.restore();
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = document.documentElement.clientWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // 접기/펴기 대응
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize();

  /* ---------- 상태 ---------- */
  let mode = 'title';     // title, select, map, drive, transform, battle, rescue, reward
  let lv = null, run = null, t = 0;
  let timers = [];
  const later = (sec, fn) => timers.push({ at: t + sec, fn });
  let parts = [];
  // 두 번 연달아 누르기 방지: 화면이 바뀐 직후의 입력은 무시
  let quietUntil = 0;
  const hush = () => { quietUntil = performance.now() + 300; };
  const quiet = () => performance.now() < quietUntil;

  function burst(x, y, n, colors, speed = 320) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, r: 4 + Math.random() * 8,
        c: colors[(Math.random() * colors.length) | 0] });
    }
  }
  function popText(text, x, y, color = '#fff') { parts.push({ x, y, vx: 0, vy: -90, life: 0.9, text, c: color }); }

  const SHOW = {
    title: ['title'], select: ['select'], map: ['map'], drive: ['hud'], transform: [], battle: ['hud'], rescue: [], reward: ['reward'],
  };
  function go(next) {
    mode = next;
    hush();
    for (const id of ['title', 'select', 'map', 'hud', 'reward', 'transform', 'special', 'quiz', 'banner', 'pad']) {
      $(id).classList.toggle('hidden', !SHOW[next].includes(id));
    }
  }

  let bannerToken = 0;
  function banner(text, sec = 3, speak = true) {
    const token = ++bannerToken;
    const el = $('banner');
    el.textContent = text;
    el.classList.remove('hidden');
    if (speak) S.speak(text);
    later(sec, () => { if (token === bannerToken) el.classList.add('hidden'); });
  }

  const bot = () => BOTS.find((b) => b.id === save.bot) || BOTS[0];

  /* ---------- 메뉴 ---------- */
  function showSelect() {
    timers = []; parts = []; go('select'); S.music('title');
    $('bots').innerHTML = BOTS.map((b) =>
      `<button class="card" data-act="bot" data-id="${b.id}" style="box-shadow:0 8px 0 ${b.color}"><img src="assets/img/robot_${b.id}.webp" alt=""><span>${b.name}</span></button>`).join('');
    S.speak('누구랑 출동할까?');
  }

  function showMap() {
    timers = []; parts = []; run = null; go('map'); S.music('title');
    const cleared = save.hard ? save.hardCleared : save.cleared;
    const reach = Math.max(cleared, save.cleared);   // 쉬움에서 깬 곳은 어려움도 열림
    const open = Math.min(cleared, LEVELS.length - 1);
    document.body.classList.toggle('hard', save.hard);
    document.querySelectorAll('#modes button').forEach((m) => m.classList.toggle('on', (m.dataset.m === '1') === save.hard));
    $('levels').innerHTML = LEVELS.map((l, i) => {
      const locked = i > reach, done = i < cleared;
      return `<button class="card ${locked ? 'locked' : ''} ${i === open && !done ? 'current' : ''}" data-act="level" data-i="${i}">
        <div class="thumb" style="background-image:url(assets/img/bg_${l.bg}.webp)"><img src="assets/img/${done ? 'animal_' + l.animal : l.monster}.webp" alt=""></div>
        <span>${locked ? '🔒 ' : ''}${l.name}</span>${done ? `<span class="badge">${save.hard ? '👑' : '⭐'}</span>` : ''}</button>`;
    }).join('');
    S.speak('어디로 갈까?');
  }

  /* ---------- 운전 ---------- */
  function startLevel(i) {
    lv = Object.assign({ index: i, hard: save.hard }, LEVELS[i]);
    if (lv.hard) { lv.starGoal = window.HARD.starGoal[i]; lv.speed *= window.HARD.speed; }
    document.body.classList.toggle('hard', lv.hard);
    timers = []; parts = [];
    run = { lane: 1, x: 1, stars: 0, items: [], decos: [], spawn: 1.2, deco: 0, dist: 0, spin: 0, ready: false };
    for (let k = 0; k < 6; k++) addDeco(k / 6);
    ['bg_' + lv.bg, lv.monster, 'animal_' + lv.animal, `deco_${lv.bg}1`, `deco_${lv.bg}2`].forEach(img);
    go('drive'); gauge(0, `⭐ 0 / ${lv.starGoal}`);
    S.music('drive'); S.sfx('horn');
    banner(lv.intro, 3.2);
  }

  function gauge(ratio, label) {
    $('gauge').firstElementChild.style.width = `${Math.min(1, ratio) * 100}%`;
    $('gauge').lastElementChild.textContent = label;
  }

  function road() {
    const w = Math.min(W * 0.9, H * 0.66);
    const lane = w / 3;
    const carH = Math.min(lane * 1.45, H * 0.2);
    return { w, left: (W - w) / 2, lane, carH, carY: H - carH * 0.75 - 16, cx: (l) => (W - w) / 2 + lane * (l + 0.5) };
  }

  function addDeco(y) {
    run.decos.push({ y, side: run.decos.length % 2, k: 1 + ((Math.random() * 2) | 0), off: Math.random() });
  }

  function spawnRow() {
    const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
    const block = () => ['cone', 'rock', 'box'][(Math.random() * 3) | 0];
    if (!lv.hard || Math.random() < 0.62) run.items.push({ lane: lanes[0], y: -0.1, type: 'star' });
    if (!run.ready && Math.random() < (lv.hard ? 0.85 : 0.55)) run.items.push({ lane: lanes[1], y: -0.1, type: block() });
    if (!run.ready && lv.hard && Math.random() < 0.4) run.items.push({ lane: lanes[2], y: -0.1, type: block() });
  }

  function updateDrive(dt) {
    const R = road(), v = 0.34 * lv.speed * (run.spin > 0 ? 0.5 : 1);   // 화면 높이/초
    run.dist += v * dt * H;
    run.x += (run.lane - run.x) * Math.min(1, dt * 12);
    run.spin = Math.max(0, run.spin - dt);
    run.spawn -= dt;
    if (run.spawn <= 0) { spawnRow(); run.spawn = (lv.hard ? 1.1 : 0.85) / lv.speed; }
    run.deco -= dt * v;
    if (run.deco <= 0) { addDeco(-0.15); run.deco = 0.2; }
    run.decos.forEach((d) => { d.y += v * dt; });
    run.decos = run.decos.filter((d) => d.y < 1.2);

    for (const it of run.items) {
      it.y += v * dt;
      if (it.done) continue;
      const near = Math.abs(it.y * H - R.carY) < R.carH * (lv.hard && it.type !== 'star' ? 0.36 : 0.5) && Math.abs(it.lane - run.x) < 0.55;
      if (!near) continue;
      it.done = true;
      const x = R.cx(it.lane), y = it.y * H;
      if (it.type === 'star') {
        it.gone = true; run.stars++; S.sfx('star'); burst(x, y, 10, ['#fff27a', '#ffb300'], 200);
        if (!run.ready) {
          gauge(run.stars / lv.starGoal, `⭐ ${Math.min(run.stars, lv.starGoal)} / ${lv.starGoal}`);
          if (run.stars >= lv.starGoal) {
            run.ready = true;
            gauge(1, '변신 준비 완료!');
            $('transform').classList.remove('hidden');
            banner('변신 버튼을 눌러!', 2.5);
          }
        }
      } else if (!run.ready) {
        run.spin = 0.7; S.sfx('bump'); popText('쿵!', x, y);
        it.gone = true; burst(x, y, 14, ['#fff', '#ffcf6e']);
        if (lv.hard && run.stars > 0) {
          run.stars = Math.max(0, run.stars - 2);
          popText('별 -2', x, y - 60, '#ff8d8d');
          gauge(run.stars / lv.starGoal, `⭐ ${run.stars} / ${lv.starGoal}`);
        }
      }
    }
    run.items = run.items.filter((it) => !it.gone && it.y < 1.2);
  }

  const GROUND = {
    city: ['#8fd16a', '#5b6478'], forest: ['#4fae55', '#a9764a'], beach: ['#ffe09a', '#6d7f99'],
    snow: ['#eef7ff', '#8aa3c4'], space: ['#1d1b4b', '#4b4a75'],
  };

  function drawDrive() {
    const R = road(), [ground, asphalt] = GROUND[lv.bg];
    g.fillStyle = ground; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff'; g.fillRect(R.left - 12, 0, R.w + 24, H);
    g.fillStyle = asphalt; g.fillRect(R.left, 0, R.w, H);
    g.fillStyle = '#ffffffcc';
    const dash = 90, off = run.dist % dash;
    for (let i = 1; i < 3; i++) for (let y = off - dash; y < H; y += dash) g.fillRect(R.left + R.lane * i - 4, y, 8, 46);

    const margin = R.left, size = Math.max(64, Math.min(margin * 0.8, H * 0.16));
    for (const d of run.decos) {
      const inner = Math.max(size * 0.25, margin - 14 - size * 0.45);
      const x = margin < size ? margin * 0.2 : size * 0.3 + d.off * Math.max(0, inner - size * 0.3);
      sprite(`deco_${lv.bg}${d.k}`, d.side ? W - x : x, d.y * H, size);
    }
    for (const it of run.items) {
      const h = R.lane * (it.type === 'star' ? 0.55 : 0.62);
      const pulse = it.type === 'star' ? 1 + Math.sin(t * 8 + it.y * 20) * 0.08 : 1;
      sprite(it.type, R.cx(it.lane), it.y * H, h * pulse);
    }
    const x = R.cx(run.x);
    if (run.ready) {
      g.fillStyle = `hsla(${(t * 200) % 360},100%,65%,.45)`;
      g.beginPath(); g.arc(x, R.carY, R.carH * 0.68, 0, 7); g.fill();
    }
    sprite('top_' + save.bot, x, R.carY + Math.sin(t * 18) * 2, R.carH, { rot: run.spin > 0 ? (1 - run.spin / 0.7) * Math.PI * 2 : (run.lane - run.x) * 0.25 });
  }

  /* ---------- 변신 ---------- */
  let tf = 0;
  function startTransform() {
    if (mode !== 'drive' || !run.ready) return;
    go('transform'); tf = t; parts = [];
    S.music(null); S.sfx('transform'); S.speak(`${bot().name}, 변신!`);
    later(1.5, () => { burst(W / 2, H * 0.52, 90, ['#fff', '#ffe34d', bot().color], 620); S.sfx('boost'); });
    later(3.1, startBattle);
  }

  function rays(cx, cy, color) {
    g.save(); g.translate(cx, cy); g.rotate(t * 0.8); g.fillStyle = color;
    const r = Math.hypot(W, H);
    for (let i = 0; i < 12; i++) {
      g.rotate(Math.PI / 6);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(r, -r * 0.09); g.lineTo(r, r * 0.09); g.fill();
    }
    g.restore();
  }

  function drawTransform() {
    const p = t - tf, cx = W / 2, cy = H * 0.52, size = Math.min(W * 0.8, H * 0.55);
    g.fillStyle = '#141c4d'; g.fillRect(0, 0, W, H);
    rays(cx, cy, bot().color + '66');
    if (p < 1.5) {
      const k = p / 1.5;
      sprite('car_' + save.bot, cx, cy, size * 0.55, { sx: Math.cos(k * k * Math.PI * 10), rot: Math.sin(p * 30) * 0.08 * k });
    } else {
      const k = Math.min(1, (p - 1.5) / 0.35);
      sprite('robot_' + save.bot, cx, cy, size * (0.4 + 0.6 * k + Math.sin(k * Math.PI) * 0.2));
      title(`${bot().name} 변신 완료!`, cx, Math.max(70, cy - size * 0.68));
    }
    if (p > 1.4 && p < 1.75) { g.fillStyle = `rgba(255,255,255,${1 - Math.abs(p - 1.5) * 4})`; g.fillRect(0, 0, W, H); }
  }

  function title(text, x, y) {
    g.font = `900 ${Math.min(52, W * 0.085)}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#1b2a5e'; g.strokeText(text, x, y, W - 24);
    g.fillStyle = '#ffe34d'; g.fillText(text, x, y, W - 24);
  }

  /* ---------- 대결 ---------- */
  let bt = null;
  function startBattle() {
    go('battle'); parts = [];
    if (lv.hard) {
      bt = hard.start(lv); $('pad').classList.remove('hidden');
      gauge(1, `${lv.monsterName} 힘`); S.music('battle');
      banner('빨간 곳은 피하고, 보스를 쫓아가 공격!', 3.2);
      return;
    }
    bt = { hp: lv.monsterHp, power: 0, shots: [], hurt: 0, punch: 0, quiz: false, won: false, end: 0 };
    hpGauge(); S.music('battle');
    banner(lv.battleLine, 3);
    later(3.2, () => { if (mode === 'battle' && !bt.won && !bt.power) banner('몬스터를 톡톡 눌러!', 2.5); });
  }

  const hpGauge = () => gauge(bt.hp / lv.monsterHp, `${lv.monsterName} 힘`);

  // 가로(펼침)는 좌우, 세로(접힘)는 위아래 배치
  function arena() {
    if (W > H * 0.8) {
      const h = Math.min(H * 0.48, W * 0.44);
      return { rx: W * 0.27, ry: H * 0.62, mx: W * 0.72, my: H * 0.5, rh: h, mh: h * 1.05 };
    }
    const h = Math.min(H * 0.29, W * 0.72);
    return { rx: W * 0.38, ry: H * 0.66, mx: W * 0.56, my: H * 0.34, rh: h, mh: h };
  }

  function attack() {
    if (mode !== 'battle' || bt.hard || bt.quiz || bt.won) return;
    if (t - bt.punch < 0.18) return;
    const A = arena();
    bt.punch = t; S.sfx('punch');
    bt.shots.push({ k: 0, dmg: 1 });
    if (bt.power < 5) {
      bt.power++;
      if (bt.power === 5) { $('special').classList.remove('hidden'); S.speak('필살기 준비!'); }
    }
  }

  function damage(n) {
    if (bt.won) return;
    bt.hp = Math.max(0, bt.hp - n); bt.hurt = t; hpGauge();
    const A = arena();
    S.sfx('hit'); burst(A.mx, A.my, n > 1 ? 60 : 12, ['#fff', '#ffe34d', '#ff8a3d'], n > 1 ? 600 : 300);
    popText(n > 1 ? '콰광!' : ['팡!', '퍽!', '슝!'][(Math.random() * 3) | 0], A.mx + (Math.random() - 0.5) * A.mh * 0.5, A.my - A.mh * 0.35, '#ffe34d');
    if (bt.hp <= 0) win();
  }

  const rnd = (a, b) => a + ((Math.random() * (b - a + 1)) | 0);
  const starImg = (n, cls = '') => `<img class="${cls}" src="assets/img/star.webp" alt="">`.repeat(n);

  function openQuiz() {
    if (mode !== 'battle' || bt.quiz || bt.won || bt.power < 5) return;
    bt.quiz = true;
    hush();
    $('special').classList.add('hidden'); $('banner').classList.add('hidden');
    const { type, max } = lv.quiz;
    let answer, text, pic;
    if (type === 'add') {
      const a = rnd(1, max - 1), b = rnd(1, max - a);
      answer = a + b; text = `${a} 더하기 ${b}는 몇일까?`; pic = `${starImg(a)}<span>+</span>${starImg(b)}`;
    } else if (type === 'sub') {
      const a = rnd(3, max), b = rnd(1, a - 1);
      answer = a - b; text = `${a} 빼기 ${b}는 몇일까?`; pic = starImg(answer) + starImg(b, 'gone');
    } else {
      answer = rnd(2, max); text = '별은 모두 몇 개일까?'; pic = starImg(answer);
    }
    const opts = new Set([answer]);
    while (opts.size < 3) opts.add(Math.max(1, answer + rnd(-3, 3)));
    $('q-text').textContent = text;
    $('q-pic').innerHTML = pic;
    $('q-answers').innerHTML = [...opts].sort((a, b) => a - b)
      .map((n) => `<button data-act="answer" data-ok="${n === answer ? 1 : 0}">${n}</button>`).join('');
    $('quiz').classList.remove('hidden');
    S.speak(text);
  }

  function answerQuiz(btn) {
    if (!bt.quiz || bt.won) return;
    if (btn.dataset.ok !== '1') {
      btn.classList.add('no'); btn.disabled = true; S.sfx('wrong'); S.speak('다시 한 번 생각해 보자!');
      return;
    }
    bt.quiz = false; bt.power = 0;
    $('quiz').classList.add('hidden');
    S.sfx('boost'); S.speak('정답! 필살기 발사!');
    hush();
    if (bt.hard) { hard.special(); return; }
    bt.shots.push({ k: 0, dmg: 4, big: true });
  }

  function win() {
    bt.won = true; bt.end = t; bt.quiz = false; bt.shots = [];
    ['special', 'quiz', 'banner', 'pad'].forEach((id) => $(id).classList.add('hidden'));
    S.music('win'); S.sfx('rescue');
    const key = lv.hard ? 'hardCleared' : 'cleared';
    save[key] = Math.max(save[key], lv.index + 1); persist();
    later(1.4, () => {
      go('rescue'); S.speak(lv.outro);
    });
    later(4.6, showReward);
  }

  function background() {
    const bg = img('bg_' + lv.bg);
    if (bg.complete && bg.naturalWidth) {
      const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
      g.drawImage(bg, (W - bg.naturalWidth * s) / 2, H - bg.naturalHeight * s, bg.naturalWidth * s, bg.naturalHeight * s);
    } else { g.fillStyle = '#5cc3ff'; g.fillRect(0, 0, W, H); }
  }

  function drawBattle() {
    if (bt.hard && !bt.won) { hard.draw(); return; }
    const A = arena();
    background();

    const shadow = (x, y, w) => { g.fillStyle = '#0004'; g.beginPath(); g.ellipse(x, y, w, w * 0.18, 0, 0, 7); g.fill(); };
    const lunge = Math.max(0, 1 - (t - bt.punch) / 0.2);
    shadow(A.rx, A.ry + A.rh * 0.49, A.rh * 0.32);
    sprite('robot_' + save.bot, A.rx + lunge * 26, A.ry + Math.sin(t * 3) * 4, A.rh, { rot: lunge * 0.08 });

    const hurt = Math.max(0, 1 - (t - bt.hurt) / 0.3);
    if (!bt.won) {
      shadow(A.mx, A.my + A.mh * 0.49, A.mh * 0.34);
      sprite(lv.monster, A.mx + Math.sin(t * 60) * 12 * hurt, A.my + Math.sin(t * 2.2) * 10, A.mh, { sx: 1 + hurt * 0.1, sy: 1 - hurt * 0.1 });
    } else {
      const k = Math.min(1, (t - bt.end) / 1.2);
      if (k < 1) sprite(lv.monster, A.mx, A.my, A.mh * (1 - k), { rot: k * 14 });
      else {
        const hop = Math.abs(Math.sin(t * 6)) * 30;
        shadow(A.mx, A.my + A.mh * 0.35, A.mh * 0.2);
        sprite('animal_' + lv.animal, A.mx, A.my + A.mh * 0.08 - hop, A.mh * 0.55);
        title(`${lv.animalName} 구조 성공!`, W / 2, Math.max(130, H * 0.16));
      }
    }

    for (const s of bt.shots) {
      const sx = A.rx, sy = A.ry - A.rh * 0.1;   // 매번 계산: 비행 중 접기/펴기 대응
      const x = sx + (A.mx - sx) * s.k, y = sy + (A.my - sy) * s.k - Math.sin(s.k * Math.PI) * 40;
      if (s.big) {
        g.strokeStyle = bot().color; g.lineCap = 'round'; g.lineWidth = 44;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(x, y); g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 18; g.stroke();
        sprite('star', x, y, 120, { rot: t * 12 });
      } else {
        sprite('star', x, y, 54, { rot: t * 14 });
      }
    }
  }

  function updateBattle(dt) {
    if (bt.hard) { hard.update(dt); return; }
    for (const s of bt.shots) {
      s.k += dt * (s.big ? 2 : 4);
      if (s.k >= 1) { s.hit = true; damage(s.dmg); }
    }
    bt.shots = bt.shots.filter((s) => !s.hit);
  }

  /* ---------- 보상 ---------- */
  function showReward() {
    const last = lv.index === LEVELS.length - 1;
    go('reward');
    $('r-title').textContent = last ? '🏆 최고의 구조대! 🏆' : '구조 성공! ⭐';
    $('r-img').src = `assets/img/animal_${lv.animal}.webp`;
    $('r-text').textContent = last ? '모든 친구를 구했어!' : `${lv.animalName} 친구 스티커 획득!`;
    if (lv.hard) $('r-title').textContent = last ? '👑 전설의 구조대! 👑' : '어려움 성공! 👑';
    S.speak($('r-text').textContent);
  }

  /* ---------- 입력 ---------- */
  function fullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
    keepAwake();
  }
  // 앱을 잠깐 벗어나면 화면 켜짐 유지가 풀리므로 다시 요청
  function keepAwake() {
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && mode !== 'title') keepAwake(); });

  const muteIcon = () => { $('mute').textContent = S.muted ? '🔇' : '🔊'; };

  const ACT = {
    start: () => { fullscreen(); showSelect(); },
    bot: (b) => { save.bot = b.dataset.id; persist(); S.sfx('horn'); showMap(); S.speak(bot().hello); },
    select: showSelect,
    map: showMap,
    level: (b) => {
      const i = Number(b.dataset.i);
      if (i > save.cleared) { S.sfx('wrong'); S.speak('앞 친구를 먼저 구해 주자!'); return; }
      startLevel(i);
    },
    home: showMap,
    next: () => (lv.index + 1 < LEVELS.length ? startLevel(lv.index + 1) : showMap()),
    transform: startTransform,
    quiz: openQuiz,
    answer: answerQuiz,
    mute: () => { S.setMuted(!S.muted); muteIcon(); },
    mode: (b) => { save.hard = b.dataset.m === '1'; persist(); showMap(); S.speak(save.hard ? '어려움! 도전해 보자!' : '쉬움!'); },
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    S.init();
    if (b.dataset.act !== 'mute' && quiet()) return;
    if (b.dataset.act !== 'mute') S.sfx('tap');
    ACT[b.dataset.act](b);
  });

  // 화면 터치: 운전 = 누른 차선으로 이동, 대결 = 공격
  let drivePtr = null;   // 운전 중 끌기는 마지막으로 누른 손가락만 따라간다(손바닥 닿음 방지)
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    S.init();
    if (mode === 'battle' && quiet()) return;
    if (mode === 'drive') {
      drivePtr = e.pointerId;
      const R = road();
      run.lane = Math.max(0, Math.min(2, Math.floor((e.clientX - R.left) / R.lane)));
    } else if (mode === 'battle') attack();
  });
  cv.addEventListener('pointermove', (e) => {
    if (mode !== 'drive' || !e.buttons || e.pointerId !== drivePtr) return;
    const R = road();
    run.lane = Math.max(0, Math.min(2, Math.floor((e.clientX - R.left) / R.lane)));
  });
  document.addEventListener('keydown', (e) => {
    if (mode === 'drive' && e.key === 'ArrowLeft') run.lane = Math.max(0, run.lane - 1);
    if (mode === 'drive' && e.key === 'ArrowRight') run.lane = Math.min(2, run.lane + 1);
    if (mode === 'battle' && e.key === ' ') attack();
  });
  // 조작 버튼은 누르는 순간 반응
  $('pad').addEventListener('pointerdown', (e) => {
    const p = e.target.closest('[data-pad]');
    if (!p) return;
    e.preventDefault(); S.init();
    if (mode === 'battle') hard.input(p.dataset.pad);
  });
  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'shield', ' ': 'punch' };
  document.addEventListener('keydown', (e) => { if (mode === 'battle' && bt.hard && KEYS[e.key]) hard.input(KEYS[e.key]); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- 루프 ---------- */
  function step(dt) {
    t += dt;
    const due = timers.filter((x) => x.at <= t);
    timers = timers.filter((x) => x.at > t);
    due.forEach((x) => x.fn());
    if (mode === 'drive') updateDrive(dt);
    if (mode === 'battle') updateBattle(dt);
    for (const p of parts) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.text) p.vy += 500 * dt;
    }
    parts = parts.filter((p) => p.life > 0);
  }

  function draw() {
    if (mode === 'drive') drawDrive();
    else if (mode === 'transform') drawTransform();
    else if (bt && ['battle', 'rescue', 'reward'].includes(mode)) drawBattle();
    else { g.fillStyle = '#1b2a5e'; g.fillRect(0, 0, W, H); }
    for (const p of parts) {
      if (p.text) { g.globalAlpha = Math.min(1, p.life * 2); title(p.text, p.x, p.y); g.globalAlpha = 1; continue; }
      g.fillStyle = p.c; g.globalAlpha = Math.min(1, p.life * 2);
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); g.globalAlpha = 1;
    }
  }

  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
    prev = now;
    step(dt); draw();
    requestAnimationFrame(loop);
  }

  const hard = window.createHardBattle({
    g, S, sprite, burst, popText, banner, title, gauge, background, win,
    W: () => W, H: () => H, lv: () => lv, botId: () => save.bot, color: () => bot().color,
    showSpecial: (on) => $('special').classList.toggle('hidden', !on),
  });

  muteIcon();
  go('title');
  requestAnimationFrame(loop);

  // 자동 테스트용
  window.__bb = { get mode() { return mode; }, get run() { return run; }, get bt() { return bt; }, get lv() { return lv; }, step };
})();
