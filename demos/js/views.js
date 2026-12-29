// VERSION: v0.1.0 — 2026-12-29 — 게임별 화면 (한 번 만들고 값만 갱신)
import { MINE, DOOM, MIMIC } from './config.js';
import { GoldMine } from './goldmine.js';
import { Doomsday, ITEMS, DISASTERS } from './doomsday.js';
import { Mimic } from './mimic.js';
import { burst, banner, beep, jingle } from './fx.js';

const $ = (root, sel) => root.querySelector(sel);
const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const html = (el, markup) => { if (el._m !== markup) { el._m = markup; el.innerHTML = markup; } };
const GOLD = ['#ffd65a', '#fff3b0', '#ff9f43'];

function feed(root) {
  const lines = [];
  return text => { lines.unshift(text); lines.length = Math.min(lines.length, 3); html($(root, '.feed'), lines.join('<br>')); };
}

function goldView(root, g) {
  root.innerHTML = `
    <div class="top"><div><small>가방 가치</small><div class="big" data-v></div></div><div data-cue class="big"></div></div>
    <div class="shaft" data-shaft>${Array.from({ length: MINE.maxDepth }, (_, i) => `<div class="floor"><small>${i + 1}층 ~${MINE.ore[i]}</small><span></span></div>`).join('')}</div>
    <div class="bar"><i data-move></i></div>
    <div class="panel feed"></div>
    <div class="actions"><div class="row"><button data-dig>⛏️ 캐기</button><button data-down>⬇️ 더 깊이</button><button data-out class="hot">🏃 탈출</button></div></div>`;
  const say = feed(root), floors = [...root.querySelectorAll('.floor span')];
  $(root, '[data-dig]').onclick = () => g.act('dig');
  $(root, '[data-down]').onclick = () => g.act('down');
  $(root, '[data-out]').onclick = () => g.act('out');
  say('AI 광부들이 도망가면 위험 신호일 수 있습니다.');
  const CUES = ['😌 조용함', '🪨 돌가루', '⚠️ 흔들림', '🚨 곧 무너짐', '💥 붕괴!'];
  return {
    on(e) {
      if (e.type === 'ore') beep(300 + e.v, 0.07);
      if (e.type === 'gem') { banner(`💎 거대 보석 +${e.v}`, '#7ff'); burst(80, GOLD, ['💎', '✨']); jingle([523, 659, 784, 1047, 1319]); }
      if (e.type === 'cue' && e.level) { beep(90, 0.4, 'sawtooth', 0.09); if (e.level === 3) banner('🚨 곧 무너진다!', '#ff7a5a'); }
      if (e.type === 'collapse') { banner(`💥 붕괴! ${MINE.collapseSec}초 안에 탈출`, '#ff5a4a'); burst(120, ['#8a6a4a', '#5a4030'], ['🪨']); jingle([200, 160, 120, 90]); }
      if (e.type === 'flee') say(`🏃 ${e.name}: "나 먼저 간다!"`);
      if (e.type === 'botOut') say(`✅ ${e.name} 탈출 (${e.loot})`);
      if (e.type === 'revived') banner('✨ 부활! 가방을 지켰다', '#9f9');
    },
    render() {
      const m = g.me;
      set($(root, '[data-v]'), `💰 ${g.value}  (${m.bag.length}/${g.cap})`);
      set($(root, '[data-cue]'), CUES[g.cue]);
      $(root, '[data-cue]').classList.toggle('pulse', g.cue >= 3);
      $(root, '[data-shaft]').className = `shaft ${g.cue >= 3 ? 'shake2 danger' : g.cue === 2 ? 'shake1' : ''}`;
      floors.forEach((el, i) => {
        const d = i + 1;
        const who = g.bots.filter(b => !b.done && b.depth === d).map(b => (b.leaving ? '🏃' : '👷'));
        html(el, (m.depth === d && !m.done ? `<span class="me">${m.move === 'out' ? '🏃' : '🧑‍🚒'}</span>` : '') + who.join('') + (g.cue ? '·'.repeat(g.cue * 3) : ''));
      });
      const total = m.move === 'out' ? MINE.upSec * m.depth : MINE.downSec;
      $(root, '[data-move]').style.width = m.move ? `${100 * (1 - m.moveT / total)}%` : '0';
      $(root, '[data-dig]').disabled = !!m.move;
      $(root, '[data-down]').disabled = !!m.move || m.depth >= MINE.maxDepth;
      $(root, '[data-out]').disabled = !!m.move;
      set($(root, '[data-out]'), m.move === 'out' ? '🏃 탈출 중…' : `🏃 탈출 (${(MINE.upSec * m.depth).toFixed(1)}초)`);
    },
    summary: r => r.ok ? `💰 ${r.score} 챙겨서 탈출 (광부 ${MINE.miners + 1}명 중 ${r.rank}위)` : `매몰… 💸 ${r.lost} 을 잃었습니다`,
  };
}

function doomView(root, g) {
  root.innerHTML = `
    <div class="top"><div class="big" data-t></div><div data-seat class="big"></div></div>
    <div class="panel" data-news></div>
    <div class="grid">${Object.entries(ITEMS).map(([k, [icon, name]]) => `<button data-item="${k}"><span class="icon">${icon}</span>${name} <small></small></button>`).join('')}</div>
    <h2>내 가방 <small>(누르면 버리기)</small></h2><div class="slots"></div>
    <div class="bar"><i data-move></i></div>
    <div class="panel feed"></div>
    <div class="actions"><div class="row"><button data-bunker class="hot"></button></div></div>`;
  const say = feed(root);
  say('재난이 공개되면 상점은 닫히고 벙커 문이 열립니다.');
  root.querySelectorAll('[data-item]').forEach(b => { b.onclick = () => g.act('grab', b.dataset.item); });
  $(root, '.slots').onclick = e => { const b = e.target.closest('button'); if (b) g.act('drop', +b.dataset.i); };
  $(root, '[data-bunker]').onclick = () => g.act('bunker');
  say(`벙커는 ${DOOM.seats}자리, 생존자는 ${DOOM.survivors + 1}명입니다.`);
  let second = 0;
  return {
    on(e) {
      if (e.type === 'got') beep(600, 0.1);
      if (e.type === 'soldout') say(`😱 ${ITEMS[e.item][1]} 품절!`);
      if (e.type === 'reveal') { const d = DISASTERS[e.kind]; banner(`${d.icon} ${d.name}!`, '#ff7a5a'); burst(60, ['#f55'], [d.icon]); jingle([880, 440, 880, 440]); }
      if (e.type === 'run') say(`🏃 ${e.name} 이(가) 벙커로 달린다`);
      if (e.type === 'seat') { say(`🚪 ${e.name} 벙커 입장 (${e.seated}/${DOOM.seats})`); beep(220, 0.15); }
      if (e.type === 'full') { say(`⛔ 만석! ${e.name} 못 들어감`); if (e.name === '나') banner('⛔ 벙커 만석!', '#ff5a4a'); }
    },
    render() {
      const m = g.me, t = Math.ceil(g.left);
      if (t !== second) { second = t; if (t <= 10 && t > 0) beep(t <= 3 ? 1000 : 700, 0.08); }
      set($(root, '[data-t]'), `⏱️ ${t}초`);
      $(root, '[data-t]').classList.toggle('pulse', t <= 10);
      set($(root, '[data-seat]'), `🚪 ${g.seated}/${DOOM.seats}`);
      const d = DISASTERS[g.kind];
      html($(root, '[data-news]'), g.revealed
        ? `<b>${d.icon} ${d.name}</b> — 필요: ${d.need.map(i => ITEMS[i].join(' ')).join(' + ')}<br><small>${d.need.every(i => m.bag.includes(i)) ? '✅ 물건을 다 챙겼습니다. 밖에서도 생존!' : '🚨 상점 마감! 지금 벙커로 달리세요'}</small>`
        : `${g.hint.text}<br><small>물건은 공개 전에만! 가능성: ${g.hint.of.map(k => `${DISASTERS[k].icon}${DISASTERS[k].name}`).join(' 또는 ')} · ${Math.ceil(g.left - DOOM.revealAt)}초 뒤 공개</small>`);
      root.querySelectorAll('[data-item]').forEach(b => {
        const k = b.dataset.item;
        set(b.lastElementChild, `×${g.stock[k]}`);
        b.disabled = !g.stock[k] || !!m.grab || m.bag.length >= g.cap || m.run !== null || m.seat || g.revealed;
      });
      html($(root, '.slots'), Array.from({ length: g.cap }, (_, i) => m.bag[i] ? `<button data-i="${i}">${ITEMS[m.bag[i]][0]}</button>` : '<button disabled></button>').join(''));
      $(root, '[data-move]').style.width = m.grab ? `${100 * (1 - m.grabT / DOOM.grabSec)}%` : m.run !== null ? `${100 * (1 - m.run / g.runSec)}%` : '0';
      $(root, '[data-bunker]').disabled = !g.revealed || m.run !== null || m.seat;
      set($(root, '[data-bunker]'), m.seat ? '✅ 벙커 안' : m.run !== null ? '🏃 달리는 중…' : g.revealed ? `🚪 벙커로 달리기 (${g.runSec}초)` : '🔒 벙커는 재난 공개 때 열립니다');
      $(root, '.grid').classList.toggle('shake1', t <= 5 && !g.over);
    },
    summary: r => (r.ok ? `생존! 점수 ${r.score}` : '멸망에 휩쓸렸습니다') + (r.duck ? ' · 🦆 이번 정답은 오리!' : '') + (r.revived ? ' · ✨부활 사용' : '') + ` · 맞춘 물건 ${r.hit.length}/2`,
  };
}

function mimicView(root, g) {
  root.innerHTML = `
    <div class="top"><div class="big" data-turn></div><div class="big" data-t></div></div>
    <div class="panel" data-players></div>
    <div class="grid">${g.boxes.map((_, i) => `<button class="box" data-box="${i}"></button>`).join('')}</div>
    <div class="panel feed"></div>
    <div class="actions"><div class="row"><button data-open class="hot">📦 열기</button><button data-bank class="gold">💰 철수</button></div>
    <div class="row"><button data-safe>🗣️ "안전해"</button><button data-bad>🗣️ "괴물이야"</button></div></div>
    <small>상자를 고른 뒤 열거나, 차례와 상관없이 다른 사람을 속여 보세요. 👁️ 표시는 나만 아는 정보입니다.</small>`;
  const say = feed(root), boxes = [...root.querySelectorAll('[data-box]')];
  let sel = null;
  boxes.forEach((b, i) => { b.onclick = () => { if (!g.boxes[i].open) sel = i; }; });
  $(root, '[data-open]').onclick = () => { if (sel !== null && g.act('open', sel)) sel = null; };
  $(root, '[data-bank]').onclick = () => g.act('bank');
  $(root, '[data-safe]').onclick = () => { if (sel !== null) g.say(sel, true); };
  $(root, '[data-bad]').onclick = () => { if (sel !== null) g.say(sel, false); };
  const RESULT = { coin: '🪙', gold: '👑', mimic: '👹' };
  return {
    on(e) {
      const n = e.box + 1;
      if (e.type === 'claim') say(`🗣️ ${e.name}: "${n}번은 ${e.safe ? '안전해' : '괴물이야'}"`);
      if (e.type === 'busted') { say(`🤥 ${e.name} 거짓말 들통! (${n}번)`); beep(150, 0.3, 'sawtooth'); }
      if (e.type === 'coin') { say(`🪙 ${e.name} ${n}번 +${e.coins}`); beep(700, 0.1); }
      if (e.type === 'gold') { banner(`👑 ${e.name} 왕의 보물 +${e.coins}`, '#ffd65a'); burst(100, GOLD, ['🪙', '👑']); jingle([523, 659, 784, 1047]); }
      if (e.type === 'tame') { banner(`🐾 ${e.name} 괴물 길들이기 +${e.coins}`, '#9f9'); burst(100, GOLD, ['👹', '💖']); jingle([392, 523, 659, 1047, 1319]); }
      if (e.type === 'eaten') { banner(`👹 ${e.name} 잡아먹힘!`, '#ff5a4a'); burst(70, ['#c33'], ['👹', '🦷']); jingle([180, 130, 90]); }
      if (e.type === 'revived') banner('✨ 부활! 괴물을 뿌리쳤다', '#9f9');
      if (e.type === 'bank') say(`💰 ${e.name} 철수 (${e.coins})`);
      if (e.type === 'timeout') banner('⌛ 시간 초과! 아무거나 열림', '#ffb08a');
    },
    render() {
      const mine = g.turn === 0 && !g.over;
      set($(root, '[data-turn]'), mine ? '👉 내 차례' : `⏳ ${g.current.name}`);
      set($(root, '[data-t]'), mine ? `${Math.ceil(g.timer)}초` : '');
      $(root, '[data-t]').classList.toggle('pulse', mine && g.timer <= 3);
      html($(root, '[data-players]'), g.players.map(p => `${p.out ? '💀' : p.banked ? '💰' : '🙂'} ${p.name} <b>${p.banked ? p.bank : p.pot}</b>${p.lies ? ` · 거짓말 ${p.lies}` : ''}`).join('<br>'));
      boxes.forEach((el, i) => {
        const b = g.boxes[i], known = g.me.knows[i];
        const claims = g.claims.filter(c => c.box === i).map(c => `${c.by ? g.players[c.by].name.split(' ')[1] : '나'}${c.safe ? '✅' : '👹'}`).join(' ');
        html(el, `<span class="icon">${b.open ? RESULT[b.kind] : '📦'}</span>${i + 1}${!b.open && known ? ` 👁️${RESULT[known]}` : ''}<span class="claims">${b.open ? '' : claims}</span>`);
        el.className = `box${b.open ? ' open' : ''}${sel === i && !b.open ? ' danger' : ''}`;
      });
      const can = sel !== null && !g.boxes[sel]?.open;
      $(root, '[data-open]').disabled = !mine || !can;
      $(root, '[data-bank]').disabled = !mine;
      $(root, '[data-safe]').disabled = $(root, '[data-bad]').disabled = !can || g.claims.some(c => c.by === 0 && c.box === sel);
    },
    summary: r => r.ok ? `💰 ${r.score} 확보 (4명 중 ${r.rank}위)` : !r.eaten ? '빈손으로 철수했습니다' : `괴물에게 당했습니다 (4명 중 ${r.rank}위)`,
  };
}

export const GAMES = {
  goldmine: {
    title: '⛏️ 무너지는 금광', desc: '캐다가 무너지기 전에 탈출. 욕심낼수록 위험합니다.',
    make: (seed, opts) => new GoldMine(seed, opts), view: goldView,
    shop: { bigBag: `🎒 배낭 +${MINE.bagUp}칸`, revive: '✨ 1회 부활' },
    odds: [`거대 보석(가치 ${MINE.gemMult}배): 1층 ${(MINE.gemChance * 100).toFixed(1)}%, 층마다 +${(MINE.gemPerDepth * 100).toFixed(1)}%p`, '붕괴 시점은 판마다 무작위이며 징조에는 오차가 있습니다.'],
  },
  doomsday: {
    title: '☄️ 30초 뒤 지구 멸망', desc: '힌트만 보고 물건을 챙긴 뒤, 모자란 벙커 자리로 달리세요.',
    make: (seed, opts) => new Doomsday(seed, opts), view: doomView,
    shop: { shoes: '👟 빠른 신발', revive: '✨ 1회 부활' },
    odds: [`고무오리가 정답(벙커 밖에서도 생존, 보너스)일 확률 ${DOOM.duckChance * 100}%`, '힌트가 가리키는 두 재난은 확률이 같습니다.'],
  },
  mimic: {
    title: '📦 상자 하나는 괴물', desc: 'AI 와 번갈아 상자 열기. AI 는 거짓말을 합니다.',
    make: (seed, opts) => new Mimic(seed, opts), view: mimicView,
    shop: { peek: '👁️ 상자 1개 더 엿보기', revive: '✨ 1회 부활' },
    odds: [`상자 ${MIMIC.boxes}개: 괴물 ${MIMIC.mimics}, 왕의 보물 ${MIMIC.golds}, 나머지 동전`, `괴물을 열었을 때 길들일 확률 ${MIMIC.tameChance * 100}%`],
  },
};
