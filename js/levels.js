'use strict';

window.BOTS = [
  {
    id: 'police',
    name: '번쩍이',
    color: '#2f7bff',
    hello: '안녕! 번쩍이 출동 준비 끝!'
  },
  {
    id: 'fire',
    name: '활활이',
    color: '#ff4b3e',
    hello: '으라차차! 활활이가 도와줄게!'
  },
  {
    id: 'build',
    name: '쿵쿵이',
    color: '#ffb300',
    hello: '쿵쿵! 힘센 쿵쿵이 출동이야!'
  }
];

window.LEVELS = [
  {
    id: 1,
    name: '반짝 도시',
    bg: 'city',
    starGoal: 8,
    speed: 1.0,
    monster: 'm1',
    monsterName: '깡통몬',
    monsterHp: 10,
    animal: 'puppy',
    animalName: '강아지',
    intro: '강아지를 구하러 도시로 부릉!',
    battleLine: '깡통몬 등장! 별 힘으로 혼내주자!',
    outro: '야호! 강아지를 무사히 구했어!',
    quiz: { type: 'count', max: 5 }
  },
  {
    id: 2,
    name: '초록 숲속',
    bg: 'forest',
    starGoal: 10,
    speed: 1.1,
    monster: 'm2',
    monsterName: '타이어몬',
    monsterHp: 12,
    animal: 'rabbit',
    animalName: '토끼',
    intro: '숲속의 토끼 친구를 구하러 가자!',
    battleLine: '타이어몬이 굴러와! 팡팡 물리치자!',
    outro: '신난다! 토끼가 폴짝폴짝 기뻐해!',
    quiz: { type: 'count', max: 8 }
  },
  {
    id: 3,
    name: '파란 바닷가',
    bg: 'beach',
    starGoal: 11,
    speed: 1.2,
    monster: 'm3',
    monsterName: '고물문어',
    monsterHp: 16,
    animal: 'turtle',
    animalName: '거북이',
    intro: '바닷가 거북이를 도와주러 출발!',
    battleLine: '고물문어다! 힘을 모아 이겨내자!',
    outro: '최고야! 거북이가 고맙대!',
    quiz: { type: 'add', max: 7 }
  },
  {
    id: 4,
    name: '하얀 눈나라',
    bg: 'snow',
    starGoal: 13,
    speed: 1.35,
    monster: 'm4',
    monsterName: '눈덩이 냉장고몬',
    monsterHp: 20,
    animal: 'penguin',
    animalName: '펭귄',
    intro: '눈나라 펭귄을 구하러 씽씽 달리자!',
    battleLine: '으슬으슬 냉장고몬! 뜨겁게 혼내자!',
    outro: '대단해! 펭귄이 신나서 춤을 춰!',
    quiz: { type: 'add', max: 10 }
  },
  {
    id: 5,
    name: '별빛 우주',
    bg: 'space',
    starGoal: 15,
    speed: 1.5,
    monster: 'm5',
    monsterName: '우주 청소기 대왕',
    monsterHp: 24,
    animal: 'alien',
    animalName: '꼬마 외계인',
    intro: '우주 친구를 구하러 별빛 속으로!',
    battleLine: '우주 청소기 대왕! 최강 필살기다!',
    outro: '해냈어! 꼬마 외계인이 웃고 있어!',
    quiz: { type: 'sub', max: 10 }
  }
];
