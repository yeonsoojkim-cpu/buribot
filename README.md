# 출동! 부릉봇 구조대

## 바로 하기
https://yeonsoojkim-cpu.github.io/buribot/

## 난이도
지도 화면에서 고른다. **쉬움**은 톡톡 눌러 공격, **어려움**은 ◀▶로 피하며 공격하고 🛡로 막고, 보스 방패는 필살기로만 깨진다. 수치는 `js/hard.js` 위쪽에서 바꾼다.

## PC 서버로 하기 (같은 Wi-Fi)
1. PC와 휴대폰을 같은 Wi-Fi에 연결한다.
2. PC에서 `start.bat`을 더블클릭한다. 방화벽 창이 뜨면 "개인 네트워크"만 허용.
3. 검은 창에 나온 주소(예: http://192.168.x.x:8717)를 휴대폰 Chrome에 입력.

## 개발
- 그림 다시 만들기: ComfyUI(8188) 실행 후 `C:\AI\ComfyUI\python_embeded\python.exe tools\gen.py [이름] --force`
- 자동 플레이 테스트: `bun tools/e2e.js`
- 스테이지·대사 수정: `js/levels.js`
