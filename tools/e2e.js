// bun tools/e2e.js  — 헤드리스 Chrome으로 5스테이지 전체 플레이 + 스크린샷
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const shots = join(root, 'assets/raw/shots');
mkdirSync(shots, { recursive: true });
const server = Bun.spawn(['python', join(root, 'serve.py')], { stdout: 'ignore', stderr: 'ignore' });
const chrome = Bun.spawn(['C:/Program Files/Google/Chrome/Application/chrome.exe', '--headless=new', '--remote-debugging-port=9333',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'bb-'))}`, '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stderr: 'ignore' });

let tab;
for (let i = 0; i < 50 && !tab; i++) {
  await Bun.sleep(200);
  try { tab = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => x.type === 'page'); } catch {}
}
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) pending.get(m.id)(m);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
};
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description + ' in ' + expr);
  return r.result.result.value;
};
const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
const shot = async (name) => { await Bun.sleep(350); const r = await send('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
const tapAt = async (x, y) => {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await Bun.sleep(30);
};
// 실제 터치로 버튼 누르기. 가려져 있거나 화면 밖이면 실패.
const tap = async (sel) => {
  await Bun.sleep(350); // 두 번 누르기 방지 시간
  const p = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; e.scrollIntoView({block:'nearest'});
    const r=e.getBoundingClientRect(); const x=r.x+r.width/2, y=r.y+r.height/2; const h=document.elementFromPoint(x,y);
    return {x,y,ok:!!h&&(h===e||e.contains(h))}})()`);
  if (!p || !p.ok) throw new Error('cannot tap ' + sel + ' in mode ' + await js('__bb.mode'));
  await tapAt(p.x, p.y);
};
const waitMode = async (m) => {
  for (let i = 0; i < 100; i++) { if (await js('__bb.mode') === m) return; await js('for(let i=0;i<10;i++)__bb.step(0.03)'); await Bun.sleep(20); }
  throw new Error('timeout waiting ' + m + ', at ' + await js('__bb.mode'));
};

try {
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  for (const [label, w, h, levels] of [['open', 750, 832, 5], ['folded', 360, 840, 1]]) {
    await size(w, h);
    await send('Page.navigate', { url: 'http://127.0.0.1:8717/index.html' });
    await Bun.sleep(1200);
    await js('localStorage.clear()'); await send('Page.reload'); await Bun.sleep(1200);
    await shot(label + '-1title'); await tap('[data-act=start]');
    await shot(label + '-2select'); await tap('[data-id=fire]');
    await shot(label + '-3map'); await tap('[data-i="0"]');
    for (let i = 0; i < levels; i++) {
      await waitMode('drive');
      // 차선 터치 확인
      await tapAt(w * 0.82, h * 0.6);
      if (await js('__bb.run.lane') !== 2) throw new Error('lane tap failed');
      for (let n = 0; n < 600 && !(await js('__bb.run.ready')); n++) {
        await js(`(()=>{const r=__bb.run; const s=r.items.filter(i=>i.type==='star'&&!i.done).sort((a,b)=>b.y-a.y)[0]; if(s) r.lane=s.lane; for(let i=0;i<4;i++)__bb.step(0.03)})()`);
        if (n === 30 && i === 0) await shot(label + '-4drive');
        if (n === 30 && i > 0) await shot(`${label}-4drive${i}`);
      }
      await shot(label + '-5ready'); await tap('#transform');
      await js('for(let i=0;i<70;i++)__bb.step(0.03)'); await shot(label + '-6transform');
      await waitMode('battle');
      let quizShot = false, taps = 0;
      while (await js('__bb.mode') === 'battle' && taps < 100) {
        const st = await js('({quiz:__bb.bt.quiz, power:__bb.bt.power, won:__bb.bt.won})');
        if (st.won) break;
        if (st.quiz) {
          if (!quizShot) { await shot(`${label}-8quiz${i}`); quizShot = true; await tap('#q-answers [data-ok="0"]'); }
          await tap('#q-answers [data-ok="1"]');
        } else if (st.power >= 5) await tap('#special');
        else { await tapAt(w / 2, h * 0.45); taps++; }
        await js('for(let i=0;i<10;i++)__bb.step(0.03)');
        if (taps === 3) await shot(`${label}-7battle${i}`);
      }
      await waitMode('rescue'); await js('for(let i=0;i<20;i++)__bb.step(0.03)'); await shot(`${label}-9rescue${i}`);
      await waitMode('reward'); await shot(`${label}-9reward${i}`);
      console.log(label, 'level', i + 1, 'cleared, taps', taps);
      if (i < levels - 1) await tap('[data-act=next]');
    }
    await tap('#reward [data-act=map]'); await shot(label + '-map-after');
    console.log(label, 'save', await js('localStorage.getItem("buribot.save")'));
  }

  /* ---- 어려움 모드 ---- */
  const bot = (useSpecial) => `(()=>{const b=__bb.bt; if(__bb.mode!=='battle'||b.won||b.quiz) return;
    const tapPad=(k)=>document.querySelector('[data-pad='+k+']').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    const bad=new Set(); b.attacks.forEach(a=>{ if(a.wave){ if(a.t>a.warn-0.25) tapPad('shield') } else a.lanes.forEach(l=>bad.add(l)) });
    let want=Math.round(b.bx); if(bad.has(want)) want=[0,1,2].find(l=>!bad.has(l));
    if(want<b.lane) tapPad('left'); else if(want>b.lane) tapPad('right');
    tapPad('punch'); })()`;
  for (const [label, w, h, levels] of [['open', 750, 832, 5], ['folded', 360, 840, 1]]) {
    await size(w, h); await send('Page.reload'); await Bun.sleep(1200);
    await js('localStorage.setItem("buribot.save", JSON.stringify({bot:"fire",cleared:5}))'); await send('Page.reload'); await Bun.sleep(1200);
    await tap('[data-act=start]'); await tap('[data-id=police]'); await tap('[data-m="1"]');
    await shot('hard-' + label + '-map'); await tap('[data-i="0"]');
    for (let i = 0; i < levels; i++) {
      await waitMode('drive');
      let driveSec = 0;
      for (let n = 0; n < 2000 && !(await js('__bb.run.ready')); n++) {
        await js(`(()=>{const r=__bb.run; const H=innerHeight, cw=Math.min(innerWidth*0.9,H*0.66)/3, ch=Math.min(cw*1.45,H*0.2), cy=(H-ch*0.75-16)/H, m=ch*0.45/H;
          const bad=new Set(r.items.filter(i=>!i.done&&i.type!=='star'&&i.y>cy-m-0.08&&i.y<cy+m).map(i=>i.lane));
          const s=r.items.filter(i=>i.type==='star'&&!i.done&&i.y<cy+m).sort((a,b)=>b.y-a.y)[0]; let want=s?s.lane:r.lane; if(bad.has(want)) want=[1,0,2].find(l=>!bad.has(l))??want; r.lane=want; for(let i=0;i<4;i++)__bb.step(0.03)})()`);
        driveSec += 0.12;
      }
      await tap('#transform'); await waitMode('battle');
      let sec = 0, specials = 0;
      if (i === 0) { // 필살기를 안 쓰면 이길 수 없어야 한다
        for (let n = 0; n < 700; n++) { await js(bot() + ';__bb.step(0.03);__bb.step(0.03);__bb.step(0.03)'); }
        const st = await js('({hp:__bb.bt.hp,max:__bb.bt.max,won:__bb.bt.won,shield:__bb.bt.shield})');
        console.log(label, 'no-special 63s:', JSON.stringify(st));
        if (st.won || !st.shield) throw new Error('boss should be shielded without special');
        await shot(`hard-${label}-shield`);
      }
      for (let n = 0; n < 3000; n++) {
        const st = await js('({won:__bb.bt.won,quiz:__bb.bt.quiz,power:__bb.bt.power,atk:__bb.bt.attacks.length,mode:__bb.mode})');
        if (st.won || st.mode !== 'battle') break;
        if (st.quiz) { await tap('#q-answers [data-ok="1"]'); specials++; }
        else if (st.power >= 5) await tap('#special');
        else { await js(bot() + ';__bb.step(0.03);__bb.step(0.03);__bb.step(0.03)'); sec += 0.09; if (n === 45 || (st.atk && n > 60 && n < 64)) await shot(`hard-${label}-fight${i}`); }
      }
      await waitMode('reward'); await shot(`hard-${label}-reward${i}`);
      console.log(label, 'HARD level', i + 1, 'drive', driveSec.toFixed(0) + 's', 'boss', sec.toFixed(0) + 's', 'specials', specials);
      if (i < levels - 1) await tap('[data-act=next]');
    }
    if (label === 'folded') { // 하트가 다 닳아도 게임이 계속되는지
      await tap('[data-act=next]'); await waitMode('drive');
      await js('__bb.run.stars=__bb.lv.starGoal-1'); for (let n = 0; n < 500 && !(await js('__bb.run.ready')); n++) await js('(()=>{const r=__bb.run;const s=r.items.find(i=>i.type==="star"&&!i.done);if(s)r.lane=s.lane;__bb.step(0.03)})()');
      await tap('#transform'); await waitMode('battle');
      await js('__bb.bt.hearts=1; for(let i=0;i<600&&!__bb.bt.down;i++)__bb.step(0.03)');
      const st = await js('({down:__bb.bt.down,hearts:__bb.bt.hearts,mode:__bb.mode})'); console.log('knockdown', JSON.stringify(st));
      if (!(st.down > 0 && st.hearts === 5)) throw new Error('knockdown recovery failed');
    }
    console.log(label, 'save', await js('localStorage.getItem("buribot.save")'));
  }
} catch (e) { console.log('FAIL', e.message); process.exitCode = 1; }
console.log('errors:', errors);
ws.close(); chrome.kill(); server.kill();
