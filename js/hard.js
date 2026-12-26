/* 어려움 모드: 움직이며 공격하는 보스전 + 운전 난이도 */
(function () {
  'use strict';

  window.HARD = {
    starGoal: [18, 21, 24, 27, 30],
    speed: 1.25,
    bossHp: [90, 110, 130, 150, 180],
  };
  const FLOORS = [0.66, 0.33, 0.08];   // 이 체력에서 보스 방패: 필살기로만 깨진다
  const HEARTS = 5;
  const DROPS = ['rock', 'box', 'cone'];

  window.createHardBattle = function (api) {
    const { g, S, sprite, burst, popText, banner } = api;
    let b = null;

    function layout() {
      const W = api.W(), H = api.H(), ctrl = 130;
      const lane = Math.min(W / 3, H * 0.25);
      const rh = Math.min(H * 0.23, lane * 1.35), mh = Math.min(H * 0.3, lane * 1.6);
      return { W, H, lane, rh, mh, cx: (l) => W / 2 + (l - 1) * lane, ry: H - ctrl - rh / 2 - 26, my: 150 + mh / 2 };
    }

    function start(lv) {
      const i = lv.index, max = window.HARD.bossHp[i];
      b = {
        hard: true, i, max, hp: max, floor: 0, shield: false, power: 0, quiz: false, won: false, end: 0, shots: [], hurt: -9, punch: -9,
        t: 0, lane: 1, x: 1, hearts: HEARTS, invul: 0, guard: 0, guardCool: 0, cool: 0,
        boss: 1, bx: 1, move: 2, atk: 2.8, attacks: [], dodges: 0, dizzy: 0, down: 0,
      };
      return b;
    }

    const gauge = () => api.gauge(b.hp / b.max, b.shield ? '🛡 필살기!' : `${api.lv().monsterName} 힘`);
    const ready = () => b.power >= 5;

    function charge(n) {
      if (ready()) return;
      b.power = Math.min(5, b.power + n);
      if (ready()) { api.showSpecial(true); S.speak('필살기 준비!'); }
    }

    function raiseShield() {
      if (b.shield) return;
      b.shield = true; b.dizzy = 0; gauge(); S.sfx('bump');
      banner('보스 방패다! 필살기로 깨자!', 2.6);
    }

    function hit(n) {
      const L = layout(), x = L.cx(b.bx);
      if (b.shield) {
        popText('팅!', x, L.my, '#9fe8ff'); S.sfx('bump'); charge(0.34);
        return;
      }
      const floor = Math.ceil(b.max * FLOORS[b.floor]);
      b.hp = Math.max(floor, b.hp - n); b.hurt = b.t; S.sfx('hit');
      burst(x, L.my, 8, ['#fff', '#ffe34d', '#ff8a3d'], 260);
      popText(n > 1 ? '두 배!' : '팡!', x + (Math.random() - 0.5) * L.lane * 0.6, L.my - L.mh * 0.3, '#ffe34d');
      charge(0.17); gauge();
      if (b.hp <= floor) raiseShield();
    }

    // 필살기 (수학 문제를 맞힌 뒤)
    function special() {
      const L = layout(), x = L.cx(b.bx);
      const dmg = Math.ceil(b.max * 0.12);
      b.hurt = b.t; b.attacks = []; b.atk = 2; b.dizzy = 0;
      b.shots.push({ big: true, x: b.x, y: L.ry - L.rh * 0.3, life: 0.45 });
      burst(x, L.my, 70, ['#fff', '#ffe34d', api.color()], 620); S.sfx('hit');
      popText('콰광!', x, L.my - L.mh * 0.3, '#ffe34d');
      if (b.shield) {
        b.shield = false; b.floor++; b.hp -= dmg;
      } else {
        b.hp = Math.max(Math.ceil(b.max * FLOORS[b.floor]), b.hp - dmg);
        if (b.hp <= Math.ceil(b.max * FLOORS[b.floor])) raiseShield();
      }
      b.hp = Math.max(0, b.hp); gauge();
      if (b.hp <= 0 || b.floor >= FLOORS.length) { b.hp = 0; gauge(); api.win(); return; }
      if (b.floor === 2) banner('보스가 화났어! 조심해!', 2.2);
    }

    function input(k) {
      if (!b || b.quiz || b.won || b.down > 0) return;
      if (k === 'left') b.lane = Math.max(0, b.lane - 1);
      else if (k === 'right') b.lane = Math.min(2, b.lane + 1);
      else if (k === 'shield') {
        if (b.guardCool > 0) return;
        b.guard = 0.8; b.guardCool = 1.3; S.sfx('boost');
      } else if (k === 'punch') {
        if (b.cool > 0) return;
        b.cool = 0.22; b.punch = b.t; S.sfx('punch');
        const L = layout();
        b.shots.push({ x: b.x, y: L.ry - L.rh * 0.45 });
      }
    }

    function attack() {
      const angry = b.floor >= 2;
      if (Math.random() < 0.3) {
        b.attacks.push({ wave: true, warn: 1.1, t: 0 });
        S.speak('방패!');
      } else {
        const lanes = [b.lane];
        if (angry || (b.i >= 2 && Math.random() < 0.4)) lanes.push((b.lane + 1 + ((Math.random() * 2) | 0)) % 3);   // 한 칸은 항상 안전
        b.attacks.push({ lanes, warn: 1.05 - b.i * 0.05, t: 0, what: DROPS[(Math.random() * 3) | 0] });
        S.sfx('wrong');
      }
    }

    function hurtPlayer(L) {
      if (b.invul > 0) return;
      b.hearts--; b.invul = 1.2; S.sfx('bump');
      popText('아야!', L.cx(b.x), L.ry - L.rh * 0.4, '#ff8d8d');
      burst(L.cx(b.x), L.ry, 20, ['#ff6b6b', '#fff'], 300);
      if (b.hearts > 0) return;
      // 게임 오버 없음: 잠깐 쓰러졌다 일어나고 보스가 기운을 조금 되찾는다
      const ceil = b.floor ? Math.floor(b.max * FLOORS[b.floor - 1]) : b.max;
      b.down = 2.2; b.hearts = HEARTS; b.attacks = []; b.atk = 3.2;
      if (!b.shield) b.hp = Math.min(ceil, b.hp + Math.ceil(b.max * 0.15));
      gauge(); banner('괜찮아! 다시 힘내자!', 2.2);
    }

    function dodged() {
      b.dodges++;
      charge(0.4);
      if (b.dodges % 4 === 0 && !b.shield) {
        b.dizzy = 3; b.attacks = [];
        banner('보스가 어지러워해! 지금 공격!', 2);
      }
    }

    function update(dt) {
      if (!b || b.quiz || b.won) return;   // 문제를 푸는 동안은 멈춤
      const L = layout();
      b.t += dt;
      for (const k of ['invul', 'guard', 'guardCool', 'cool', 'dizzy', 'down']) b[k] = Math.max(0, b[k] - dt);
      b.x += (b.lane - b.x) * Math.min(1, dt * 14);

      if (!b.dizzy) {
        b.move -= dt;
        if (b.move <= 0) {
          b.boss = (b.boss + 1 + ((Math.random() * 2) | 0)) % 3;
          b.move = Math.max(1.2, 2.8 - b.i * 0.25 - b.floor * 0.3);
        }
        b.bx += (b.boss - b.bx) * Math.min(1, dt * (3 + b.floor));
        if (!b.down) {
          b.atk -= dt;
          if (b.atk <= 0) { attack(); b.atk = Math.max(1.25, 2.4 - b.i * 0.18 - b.floor * 0.2); }
        }
      }

      for (const a of b.attacks) {
        a.t += dt;
        if (a.done || a.t < a.warn + (a.wave ? 0 : 0.25)) continue;
        a.done = true;
        const got = a.wave ? b.guard <= 0 : a.lanes.includes(Math.round(b.x));
        if (a.wave) {
          if (got) hurtPlayer(L);
          else { popText('막았다!', L.cx(b.x), L.ry - L.rh * 0.6, '#9fe8ff'); S.sfx('star'); dodged(); }
        } else {
          a.lanes.forEach((l) => burst(L.cx(l), L.ry + L.rh * 0.2, 14, ['#c9a27a', '#fff'], 260));
          if (got) hurtPlayer(L); else dodged();
        }
        if (!b.attacks.length) break;
      }
      b.attacks = b.attacks.filter((a) => !a.done);

      for (const s of b.shots) {
        if (s.big) { s.life -= dt; if (s.life <= 0) s.gone = true; continue; }
        s.y -= dt * L.H * 1.5;
        if (s.y <= L.my + L.mh * 0.25) {
          s.gone = true;
          if (Math.abs(s.x - b.bx) < 0.6) hit(b.dizzy ? 2 : 1);
        }
        if (b.won) return;
      }
      b.shots = b.shots.filter((s) => !s.gone);
    }

    function draw() {
      const L = layout(), t = b.t, lv = api.lv(), robot = 'robot_' + api.botId();
      api.background();
      for (let l = 0; l < 3; l++) {   // 바닥 3칸
        g.fillStyle = l === b.lane ? '#ffffff66' : '#1b2a5e33';
        g.beginPath(); g.ellipse(L.cx(l), L.ry + L.rh * 0.48, L.lane * 0.44, L.lane * 0.12, 0, 0, 7); g.fill();
      }
      // 공격 예고
      for (const a of b.attacks) {
        const k = Math.min(1, a.t / a.warn);
        if (a.wave) {
          const y = L.my + (L.ry - L.my) * Math.max(0, (a.t - a.warn * 0.55) / (a.warn * 0.45));
          g.strokeStyle = '#ff3d6e'; g.lineWidth = 16; g.globalAlpha = 0.85;
          g.beginPath(); g.ellipse(L.W / 2, y, L.lane * 1.5 * Math.min(1, k + 0.3), L.lane * 0.22, 0, 0, Math.PI); g.stroke();
          g.globalAlpha = 1;
          if (k < 1) api.title('🛡 방패!', L.W / 2, (L.my + L.ry) / 2);
        } else {
          for (const l of a.lanes) {
            g.fillStyle = `rgba(255,40,60,${0.25 + 0.35 * Math.abs(Math.sin(t * 14))})`;
            g.beginPath(); g.ellipse(L.cx(l), L.ry + L.rh * 0.45, L.lane * 0.45 * k, L.lane * 0.15 * k, 0, 0, 7); g.fill();
            const fall = Math.max(0, (a.t - a.warn * 0.6) / (a.warn * 0.4 + 0.25));
            if (fall > 0) sprite(a.what, L.cx(l), -L.lane * 0.4 + (L.ry + L.lane * 0.4) * Math.min(1, fall), L.lane * 0.65, { rot: t * 8 });
            api.title('!', L.cx(l), L.ry - L.rh * 0.75);
          }
        }
      }
      // 보스
      const hurt = Math.max(0, 1 - (t - b.hurt) / 0.3), mx = L.cx(b.bx);
      sprite(lv.monster, mx + Math.sin(t * 60) * 10 * hurt, L.my + Math.sin(t * 2.4) * 9, L.mh, {
        sx: 1 + hurt * 0.1, sy: 1 - hurt * 0.1, rot: b.dizzy ? Math.sin(t * 8) * 0.18 : 0,
      });
      if (b.shield) {
        g.fillStyle = '#5fd4ff55'; g.strokeStyle = '#bff0ff'; g.lineWidth = 8;
        g.beginPath(); g.arc(mx, L.my, L.mh * 0.62 + Math.sin(t * 8) * 5, 0, 7); g.fill(); g.stroke();
      }
      if (b.dizzy) api.title('💫 💫', mx, L.my - L.mh * 0.55);
      // 로봇
      const lunge = Math.max(0, 1 - (t - b.punch) / 0.18), x = L.cx(b.x);
      sprite(robot, x, L.ry - lunge * 18, L.rh, {
        rot: b.down ? Math.PI / 2.3 : (b.lane - b.x) * 0.2,
        alpha: b.invul && Math.sin(t * 40) > 0 ? 0.35 : 1,
      });
      if (b.guard) {
        g.fillStyle = '#7fe0ff66'; g.strokeStyle = '#fff'; g.lineWidth = 6;
        g.beginPath(); g.arc(x, L.ry, L.rh * 0.6, 0, 7); g.fill(); g.stroke();
      }
      for (const s of b.shots) {
        if (s.big) {
          g.strokeStyle = api.color(); g.lineCap = 'round'; g.lineWidth = 46;
          g.beginPath(); g.moveTo(L.cx(s.x), s.y); g.lineTo(mx, L.my); g.stroke();
          g.strokeStyle = '#fff'; g.lineWidth = 18; g.stroke();
        } else sprite('star', L.cx(s.x), s.y, Math.min(52, L.lane * 0.45), { rot: t * 14 });
      }
      // 하트, 필살기 게이지
      g.fillStyle = '#000'; g.font = '32px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      for (let i = 0; i < HEARTS; i++) g.fillText(i < b.hearts ? '❤️' : '🤍', 14 + i * 36, 114);
      const bw = Math.min(360, L.W - 40), bx = (L.W - bw) / 2, by = L.H - 144;
      g.fillStyle = '#0008'; g.fillRect(bx, by, bw, 14);
      g.fillStyle = ready() ? `hsl(${(t * 300) % 360},100%,60%)` : '#ffd21f';
      g.fillRect(bx, by, bw * b.power / 5, 14);
    }

    return { start, update, draw, input, special };
  };
})();
