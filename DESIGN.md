# 출동! 부릉봇 구조대 — 설계 계약서

오리지널 IP. 기존 만화/장난감(카봇, 또봇, 트랜스포머 등)의 이름·캐릭터·노래를 쓰지 않는다.

## 대상
- 어린이(유아~초등 저학년), 갤럭시 Z 폴드7 (펼침: 거의 정사각형 / 접힘: 매우 세로로 긴 화면), Android Chrome.
- 한글 UI, 글자는 크고 짧게, 모든 안내는 음성(TTS)으로도 읽어준다.
- 게임 오버 없음. 실패해도 벌점 없이 계속. 터치 타깃 최소 72px. 광고/결제/외부 링크/네트워크 요청 없음.

## 흐름
타이틀 → 로봇 고르기 → 지도(스테이지 5개) → ① 운전(차 모드, 3차선, 터치로 차선 이동, 별 모으기) → ② 변신(게이지가 차면 큰 버튼) → ③ 대결(고철 몬스터를 터치 공격 + 간단한 숫자 퀴즈로 필살기) → ④ 동물 친구 구조 → 스티커 보상.

## 기술
빌드 없는 순수 HTML/CSS/JS (ES 모듈 아님, `<script>` 전역). Canvas 2D + DOM 버튼. 파일:
`index.html`, `style.css`, `js/levels.js`, `js/audio.js`, `js/game.js`, `assets/img/*.webp`

## 인터페이스 (반드시 지킬 것)

### js/audio.js → `window.Sound`
- `Sound.init()` : 첫 터치에서 호출 (AudioContext 시작). 여러 번 호출해도 안전.
- `Sound.music(name)` : 'title' | 'drive' | 'battle' | 'win' | null(정지). 같은 곡 재호출은 무시. 자작 멜로디를 WebAudio로 합성, 반복 재생.
- `Sound.sfx(name)` : 'tap','star','bump','boost','transform','punch','hit','win','wrong','horn','rescue'
- `Sound.speak(text)` : speechSynthesis ko-KR, 이전 발화 취소 후 읽기. 지원 안 되면 조용히 무시.
- `Sound.setMuted(bool)`, `Sound.muted` (localStorage 키 `buribot.muted`)
- 탭이 숨겨지면(visibilitychange) 소리 정지, 돌아오면 재개.
- 외부 파일/네트워크 사용 금지. 어떤 메서드도 예외를 던지지 않는다. 볼륨은 아이 귀에 부드럽게.

### js/levels.js → `window.BOTS`, `window.LEVELS`
```js
window.BOTS = [ {id:'police', name:'번쩍이', color:'#2f7bff', hello:'...'},
                {id:'fire',   name:'활활이', color:'#ff4b3e', hello:'...'},
                {id:'build',  name:'쿵쿵이', color:'#ffb300', hello:'...'} ];
window.LEVELS = [ /* 5개 */ {
  id:1, name:'반짝 도시',
  bg:'city',        // city, forest, beach, snow, space (이 순서 고정)
  starGoal: 8,      // 변신 게이지에 필요한 별 (8~15)
  speed: 1.0,       // 1.0 ~ 1.5
  monster:'m1',     // m1=깡통몬(깡통), m2=타이어몬(타이어), m3=고물문어(파이프 문어), m4=눈덩이 냉장고몬, m5=우주 청소기 대왕
  monsterName:'깡통몬',
  monsterHp: 10,    // 8~24, 터치 1번=1, 퀴즈 정답=4
  animal:'puppy',   // puppy, rabbit, turtle, penguin, alien (스테이지 순서대로)
  animalName:'강아지',
  intro:'...', battleLine:'...', outro:'...',   // 7세용 쉬운 존댓말 아닌 다정한 말, 각 25자 이내
  quiz:{type:'count', max:5}  // type: 'count'(개수 세기) | 'add'(덧셈, 합이 max 이하) | 'sub'
} ];
```
