// VERSION: v8.0.0 — 2026-12-29 — 바다 2D판 시작점(신규)
// 테마를 먼저 입히고, 2D 화면을 끼워 넣은 뒤 공용 main.js 를 부른다.
import { applyTheme } from './theme.js';
import { View } from './view2d.js';
import { thumbs2d } from './art.js';

applyTheme();
const touch = matchMedia('(pointer:coarse)').matches;
globalThis.__edition = {
  View, thumbs: thumbs2d,
  help: {
    drive: `<tr><th>조타</th><td>${touch ? '화면 왼쪽을 누른 채 밀기' : 'WASD 또는 방향키'}. 누른 방향으로 바로 나아가고 뱃머리가 그쪽을 향합니다</td></tr>`,
    view: `<tr><th>시점</th><td>위에서 내려다봅니다. 위쪽이 북쪽입니다. ${touch ? '두 손가락' : '스크롤'}로 확대와 축소를 합니다.</td></tr>`,
    build: '부품을 고르고 갑판의 칸을 누르면 그 칸의 가장 낮은 빈 층에 붙습니다. 부력통은 누른 갑판 칸 밑에 붙고, 떼기는 맨 위 부품부터입니다.',
  },
};
await import('../js/main.js');
