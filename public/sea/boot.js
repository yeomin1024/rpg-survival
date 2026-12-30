// VERSION: v8.1.0 — 2026-12-30 — 바다판 시작점: 기본은 3D 화면, 주소에 ?view=2d 를 붙이면 2D 화면
// 테마를 먼저 입히고, 고른 화면을 끼워 넣은 뒤 공용 main.js 를 부른다.
import { applyTheme } from './theme.js';

const flat = new URLSearchParams(location.search).get('view') === '2d', touch = matchMedia('(pointer:coarse)').matches;
applyTheme(flat ? 'sea2d' : 'sea3d');
if (flat) {
  const [{ View }, { thumbs2d }] = await Promise.all([import('./view2d.js'), import('./art.js')]);
  globalThis.__edition = {
    View, thumbs: thumbs2d,
    help: {
      drive: `<tr><th>조타</th><td>${touch ? '화면 왼쪽을 누른 채 밀기' : 'WASD 또는 방향키'}. 누른 방향으로 바로 나아가고 뱃머리가 그쪽을 향합니다</td></tr>`,
      view: `<tr><th>시점</th><td>위에서 내려다봅니다. 위쪽이 북쪽입니다. ${touch ? '두 손가락' : '스크롤'}로 확대와 축소를 합니다.</td></tr>`,
      build: '부품을 고르고 갑판의 칸을 누르면 그 칸의 가장 낮은 빈 층에 붙습니다. 부력통은 누른 갑판 칸 밑에 붙고, 떼기는 맨 위 부품부터입니다.',
    },
  };
} else {
  const [{ applyModels }, { View }, { thumbs }] = await Promise.all([import('./models3d.js'), import('./view3d.js'), import('../js/models.js')]);
  applyModels();                                                       // 화면과 부품 그림을 만들기 전에 모델을 바꾼다
  globalThis.__edition = {
    View, thumbs,
    help: {
      drive: `<tr><th>조타</th><td>${touch ? '화면 왼쪽을 누른 채 밀기' : 'WASD 또는 방향키'}. 앞뒤좌우 어디로든 바로 나아가고, 뱃머리는 보는 방향을 향합니다</td></tr>`,
      build: '부품을 고르고 배의 원하는 면을 누르면 붙습니다. 부력통은 누른 갑판 칸 밑에 붙습니다.',
    },
  };
}
const alt = document.getElementById('alt'); if (alt && flat) { alt.href = 'index.html'; alt.textContent = '3D 화면으로'; }
await import('../js/main.js');
