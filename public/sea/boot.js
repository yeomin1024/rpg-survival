// VERSION: v9.1.0 — 2026-12-31 — 배치도 도움말
// 테마를 먼저 입히고, 고른 화면을 끼워 넣은 뒤 공용 main.js 를 부른다.
import { applyTheme } from './theme.js';

const flat = new URLSearchParams(location.search).get('view') === '2d', touch = matchMedia('(pointer:coarse)').matches;
applyTheme(flat ? 'sea2d' : 'sea3d');
if (flat) {
  const [{ View }, { thumbs2d, thumb2d }] = await Promise.all([import('./view2d.js'), import('./art.js')]);
  globalThis.__edition = {
    View, thumbs: thumbs2d, thumb: thumb2d,
    help: {
      drive: `<tr><th>조타</th><td>${touch ? '오른쪽 아래 방향패드' : 'WASD 또는 방향키'}. 누른 방향으로 바로 나아가고 뱃머리가 그쪽을 향합니다</td></tr>`,
      view: `<tr><th>시점</th><td>위에서 내려다봅니다. 위쪽이 북쪽입니다. ${touch ? '두 손가락' : '스크롤'}로 확대와 축소를 합니다.</td></tr>`,
      build: '배치도의 위쪽이 뱃머리입니다.',
    },
  };
} else {
  const [{ applyModels }, { View }, { thumbs, thumb }] = await Promise.all([import('./models3d.js'), import('./view3d.js'), import('../js/models.js')]);
  applyModels();                                                       // 화면과 부품 그림을 만들기 전에 모델을 바꾼다
  globalThis.__edition = {
    View, thumbs, thumb, hull: 'ship',
    help: {
      drive: `<tr><th>조타</th><td>${touch ? '오른쪽 아래 방향패드' : 'WASD 또는 방향키'}. 앞뒤좌우 어디로든 바로 나아가고, 뱃머리는 보는 방향을 향합니다</td></tr>`,
      build: '배치도의 위쪽이 뱃머리입니다. 부력통은 뱃전에 매달립니다. 레벨이 하나 오를 때마다 배 전체가 조금씩 커지고, 레벨 3, 5, 8, 12, 17에는 돛단배, 쌍돛 범선, 호위함, 갈레온, 제왕의 전함으로 모양이 바뀝니다.',
    },
  };
}
const alt = document.getElementById('alt'); if (alt && flat) { alt.href = 'index.html'; alt.textContent = '3D 화면으로'; }
await import('../js/main.js');
