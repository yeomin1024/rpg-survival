// VERSION: v0.1.0 — 2026-12-29 — 메뉴, 판 진행, 가짜 상점, 기록 화면
import { VERSION } from './config.js';
import { GAMES } from './views.js';
import { log, setLevel } from './log.js';
import { stats, record, retry, shopClick, reset, dump } from './stats.js';

const app = document.getElementById('app');
const owned = {};           // 다음 판에 쓸 가짜 구매품 (게임별)
let current = null;         // { id, game, view, last }

const seedNow = () => crypto.getRandomValues(new Uint32Array(1))[0];

function menu() {
  current = null;
  app.innerHTML = `<h1>한 판 더 실험실</h1><p>AI 와 함께 하는 1분짜리 데모 3개. "한 판 더"를 누르고 싶은 게임을 찾아보세요.</p>
    ${Object.entries(GAMES).map(([id, g]) => `<button class="card" data-g="${id}"><b>${g.title}</b><small>${g.desc}</small></button>`).join('')}
    <h2>플레이 기록 <small>(이 기기에만 저장)</small></h2>
    <table><tr><th>게임</th><th>판</th><th>성공</th><th>한 판 더</th><th>최고</th><th>상점 클릭</th></tr>
    ${Object.entries(GAMES).map(([id, g]) => { const s = stats(id); return `<tr><td>${g.title.split(' ')[0]}</td><td>${s.rounds}</td><td>${s.wins}</td><td>${s.retries}</td><td>${s.best}</td><td>${Object.values(s.shop).reduce((a, b) => a + b, 0)}</td></tr>`; }).join('')}</table>
    <div class="row"><button data-copy>📋 기록 복사</button><button data-reset>🗑️ 기록 지우기</button></div>
    <p data-out></p><small>데모 v${VERSION} · 실제 결제 없음</small>`;
  app.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => lobby(b.dataset.g); });
  const out = app.querySelector('[data-out]');
  app.querySelector('[data-copy]').onclick = () => Promise.resolve(navigator.clipboard?.writeText(dump()))
    .then(() => { out.textContent = navigator.clipboard ? '복사했습니다.' : dump(); }, () => { out.textContent = dump(); });
  let armed = false;
  app.querySelector('[data-reset]').onclick = e => {
    if (!armed) { armed = true; e.target.textContent = '한 번 더 누르면 삭제'; return; }
    reset(); menu();
  };
}

// 상점과 확률 표시. 첫 판 전에만 보이고, 결과 화면에도 상점이 있다.
function shopHtml(id) {
  const g = GAMES[id];
  return `<h2>상점 <small>(시험용 · 돈이 나가지 않음 · 다음 판에 적용)</small></h2>
    <div class="row">${Object.entries(g.shop).map(([k, label]) => `<button class="gold" data-buy="${k}">${label}<br><small>${owned[id]?.[k] ? '✅ 담음' : '가짜 구매'}</small></button>`).join('')}</div>
    <div class="panel"><small>확률 안내<br>${g.odds.join('<br>')}</small></div>`;
}
function bindShop(id) {
  app.querySelectorAll('[data-buy]').forEach(b => { b.onclick = () => {
    (owned[id] ??= {})[b.dataset.buy] = true;
    shopClick(id, b.dataset.buy);
    b.querySelector('small').textContent = '✅ 담음';
  }; });
}

function lobby(id) {
  const g = GAMES[id];
  app.innerHTML = `<h1>${g.title}</h1><p>${g.desc}</p><div class="row"><button class="hot" data-start>▶ 시작</button><button data-menu>메뉴</button></div>${shopHtml(id)}`;
  app.querySelector('[data-start]').onclick = () => start(id);
  app.querySelector('[data-menu]').onclick = menu;
  bindShop(id);
}

function start(id) {
  const opts = owned[id] ?? {};
  delete owned[id];
  const game = GAMES[id].make(seedNow(), opts);
  app.innerHTML = `<div class="top"><b>${GAMES[id].title}</b><button data-menu>나가기</button></div><div data-stage></div>`;
  app.querySelector('[data-menu]').onclick = menu;
  const view = GAMES[id].view(app.querySelector('[data-stage]'), game);
  current = { id, game, view, last: null };
  view.render();
  scrollTo(0, 0);
}

function end({ id, game, view }) {
  record(id, game.result);
  current = null;
  const stage = app.querySelector('[data-stage]');
  stage.querySelectorAll('button').forEach(b => { b.disabled = true; });
  setTimeout(() => {
    if (!stage.isConnected) return;    // 그 사이 나갔으면 결과를 띄우지 않는다
    const r = game.result, s = stats(id);
    app.innerHTML = `<div class="result"><h1>${r.ok ? '🎉 성공' : '💀 실패'}</h1><p class="big">${view.summary(r)}</p><p>최고 기록 ${s.best} · ${s.rounds}판째</p></div>
      <div class="row"><button class="hot" data-again>🔁 한 판 더</button><button data-menu>메뉴</button></div>${shopHtml(id)}`;
    app.querySelector('[data-again]').onclick = () => { retry(id); start(id); };
    app.querySelector('[data-menu]').onclick = menu;
    bindShop(id);
    scrollTo(0, 0);
  }, 1600);
}

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - prev) / 1000);   // 탭을 벗어나면 시간이 건너뛰지 않는다
  prev = now;
  const c = current;
  if (c) {
    c.game.step(dt);
    for (const e of c.game.events.splice(0)) c.view.on(e);
    c.view.render();
    if (c.game.over) end(c);
  }
  requestAnimationFrame(frame);
}

window.__demo = () => current;
window.setLogLevel = setLevel;
log.info('INIT', { app: 'demos', version: VERSION, games: Object.keys(GAMES) });
menu();
requestAnimationFrame(frame);
