// VERSION: v4.0.0 — 2026-12-28 — 레벨·돈·아이템 칸, 상점, 상자 결과 알림
import { SAFE, ITEMS, ITEM_KEYS, BOXES, BUNDLE, OBJS, MOBS, MOB_KEYS, LOUNGE, partCost, PARTS, PART_KEYS, RELICS, CLASSES, RULES, LV_COLORS, PLAYER_COLORS, GRADES, THEMES, need, lvMul, fmtTime } from '../shared/data.js';
import { bodyName } from '../shared/build.js';
import { sfx } from './audio.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RI = { dmg: 'M8 40 24 8l16 32z', rate: 'M8 12h20l-8 12h20L16 44l6-14H8z', area: 'M24 6a18 18 0 1 0 .1 0zM24 16a8 8 0 1 1-.1 0z', range: 'M6 20h24v-8l14 12-14 12v-8H6z', hull: 'M8 8h32v32H8zM16 16v16h16V16z', armor: 'M24 5 42 12v14L24 44 6 26V12z', crit: 'M21 4h6v12h-6zM21 32h6v12h-6zM4 21h12v6H4zM32 21h12v6H32z', power: 'M24 6a18 18 0 0 1 18 18H24zM24 42A18 18 0 0 1 6 24h18z', ram: 'M6 8 44 24 6 40l8-16z', proj: 'M4 10h22l8 6-8 6H4zM12 27h22l8 6-8 6H12z', body: 'M4 28h40v10H4zM10 14h28v10H10z', mend: 'M18 6h12v12h12v12H30v12H18V30H6V18h12z', luck: 'M24 4l6 14 15 1-12 10 4 15-13-8-13 8 4-15L3 19l15-1z' };
const relicSvg = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${RI[k]}" fill="#54283a" fill-rule="evenodd" transform="translate(9 9) scale(.62)"/></svg>`;
export const BUY = PART_KEYS.filter((k) => PARTS[k].cost);

export class UI {
  constructor(cmd) {
    this.cmd = cmd; this.th = {}; this.feedN = 0;
    $('items').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) this.cmd({ c: 'item', k: b.dataset.k }); };
    $('cards').onclick = (e) => { const b = e.target.closest('button'); if (!b || performance.now() - this.cardAt < 350) return; if (b.dataset.re) this.cmd({ c: 'reroll' }); else this.pick(+b.dataset.i); };
  }
  reset() { this.me = null; this.cardKey = ''; $('feed').innerHTML = ''; $('cards').hidden = true; $('banner').className = ''; $('loot').innerHTML = ''; $('shop').hidden = true; this.hk = this.ik = ''; }
  pick(i) { if (!this.me?.cards?.[i] || performance.now() - this.cardAt < 350) return; sfx('item'); this.cmd({ c: 'pick', i }); }
  partText(k, lv) {
    const d = PARTS[k], n = d.type === 'weapon' && d.dmg ? `피해 ${Math.round(d.dmg * lvMul(lv))}, 초당 ${(1 / d.cd).toFixed(1)}회. ` : '';
    return `${d.d}. ${n}무게 ${d.m}${d.evo ? `. 3등급부터 ${PARTS[d.evo].name} 옆에 두면 ${d.evoName}(으)로 각성` : ''}`.replace(/(.)\(으\)로/, (m, c) => { const j = (c.charCodeAt(0) - 0xac00) % 28; return c + (j && j !== 8 ? '으로' : '로'); });
  }
  full(me, names) { this.me = me; if (names) this.names = names; this.cards(); this.items(); if (!$('shop').hidden) this.shop(); }
  items() { const L = ITEM_KEYS.filter((k) => this.me.items[k]), h = JSON.stringify(this.me.items); if (h === this.ik) return; this.ik = h; this.itemList = L; $('items').innerHTML = L.map((k, i) => `<button data-k="${k}" title="${ITEMS[k].name}: ${ITEMS[k].d}"><img src="${this.th[`i_${k}`]}" alt="${ITEMS[k].name}"><sup>${this.me.items[k]}</sup><kbd>${i + 4}</kbd></button>`).join(''); }
  useItem(i) { const k = this.itemList?.[i]; if (k) this.cmd({ c: 'item', k }); }
  cards() {
    const c = this.me.state === 'alive' && this.me.cards, box = $('cards'), key = c ? JSON.stringify(c) + this.me.picks : ''; if (key === this.cardKey) return; const fresh = !this.cardKey; this.cardKey = key; box.hidden = !c; if (!c) return;
    this.cardAt = fresh ? performance.now() : 0; box.className = this.solo ? '' : 'live'; if (fresh) sfx('level');
    const own = new Map(); for (const p of this.me.parts) own.set(`${p[3]}:${p[4]}`, 1);
    box.innerHTML = `<h2>${`레벨 ${this.me.n + 1 - this.me.picks}! 강화를 고르세요`}${this.me.picks ? ` (${this.me.picks}번 더)` : ''}</h2><div>${c.map((q, i) => { const r = q.t === 'relic', d = r ? RELICS[q.k] : PARTS[q.k], n = r ? this.me.relics[q.k] || 0 : 0, fuse = !r && ['weapon', 'util'].includes(d.type) && own.has(`${q.k}:${q.lv}`) && q.lv < RULES.maxLv;
      return `<button class="card" data-i="${i}" style="--c:${r ? '#e08a5a' : LV_COLORS[q.lv - 1]}">${r ? relicSvg(q.k) : `<img src="${this.th[q.k]}" alt="">`}<b>${d.name}${q.n > 1 ? ` ×${q.n}` : ''}</b><em>${r ? q.k === 'body' ? `${bodyName(this.me.body)} → ${bodyName(this.me.body + 1)}` : n ? `현재 ${n}단계` : '새 강화' : fuse ? `합성: ${q.lv + 1}등급이 됩니다` : q.lv > 1 ? `${q.lv}등급 ${{ weapon: '무기', util: '유틸' }[d.type]}` : { weapon: '무기', util: '유틸', wheel: '바퀴', block: '블록' }[d.type]}</em><small>${r ? d.d : this.partText(q.k, q.lv)}</small></button>`; }).join('')}</div>${this.solo ? `<button class="re" data-re="1">다시 뽑기 (돈 ${RULES.rerollCost})</button>` : ''}`;
  }
  update(s) {
    const m = s.my, me = this.me; if (!me) return; const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }, bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = t; };
    bar('#xp', m.xp, `레벨 ${me.n + 1}, 경험치 ${Math.floor(m.xp * need(me.n))} / ${need(me.n)}`); bar('.bar.hp', m.cr / m.cm, `코어 ${Math.max(0, m.cr)} / ${m.cm}`); document.querySelector('.bar.sh').hidden = !m.sm; if (m.sm) bar('.bar.sh', m.sh / m.sm, `보호막 ${m.sh}`);
    set('who', `${this.names[this.you]?.name || ''} (${CLASSES[me.cls].name})`); const pw = `전투력 <b>${me.power}</b>, 돈 ${m.gold}`; if (this.pw !== pw) $('pow').innerHTML = this.pw = pw;
    const st = me.st; set('load', st.over > 0 ? '무게 초과! 바퀴를 늘리세요' : `무게 ${st.mass} / ${st.load}, 최고 속도 ${st.top}`); $('load').className = st.over > 0 ? 'warn' : '';
    document.querySelector('#clock b').textContent = fmtTime(s.time); document.querySelector('#clock span').textContent = s.king ? `폐허의 왕 체력 ${Math.ceil(s.king[2] * 100)}%` : m.lt > 0 && s.P[this.you][7] === SAFE ? `안전구역 ${fmtTime(m.lt)} 남음` : !s.pvp ? `보호 시간 ${fmtTime(RULES.safe - s.time)}` : `폐허의 왕까지 ${fmtTime(RULES.kingAt - s.time)}`;
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; $('score').innerHTML = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]).map((p) => `<li class="${p[4] ? '' : 'dead'}" style="--c:${PLAYER_COLORS[p[0]]}"><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>${!p[4] || !p[7] ? '' : p[7] === SAFE ? '안전구역 ' : '던전 '}Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = Object.values(me.inv).reduce((a, b) => a + b, 0), sup = document.querySelector('#qbuild sup'); sup.hidden = !inv; sup.textContent = inv; $('qbuild').classList.toggle('off', !m.safe); $('qult').hidden = s.P[this.you][7] === SAFE; const bt = s.P[this.you][7] === SAFE ? '점프' : '돌진', be = $('qboost').querySelector('b'); if (be.textContent !== bt) be.textContent = bt;
    $('qult').firstElementChild.style.transform = `scaleY(${1 - m.ult / 100})`; $('qult').classList.toggle('on', m.ult >= 100); $('qboost').firstElementChild.style.transform = `scaleY(${Math.min(1, m.bc / 5)})`;
    const hot = m.hits > 9 || m.ko > 9; $('hits').hidden = !hot; if (hot) { const h = `${m.hits > 9 ? `<b>${m.hits}</b> 연타` : ''}<span>${m.ko}마리 연속 격파</span>`; if (h !== this.hk) $('hits').innerHTML = this.hk = h; }
  }
  gate(s, G) {
    const p = s.P[this.you], z = p[7]; let t = ''; if (p[4]) { if (z === SAFE) { const at = ([x, y], r) => Math.hypot(p[1] - LOUNGE.cx - x, p[2] - y) < r; t = at(LOUNGE.exit, 4) ? '필드로 나가기' : at(LOUNGE.shop, 5.5) ? '상점 열기' : at(LOUNGE.pads[this.you], 6) ? '기지 정비하기' : ''; } else if (z) { const g = G.find((q) => q.id === z); if (g && Math.hypot(p[1] - g.cx, p[2] + RULES.arenaR - 5) < 6) t = '밖으로 나가기'; } else if (!s.king && Math.hypot(p[1], p[2]) < 7) t = '안전구역 들어가기: 기지 정비, 상점'; else { const o = s.O.find((q) => BUNDLE[OBJS[q[1]]] && Math.hypot(q[2] - p[1], q[3] - p[2]) < 5.5); if (o) t = `${BUNDLE[OBJS[o[1]]].name} 풀기: ${MOBS[MOB_KEYS[o[6]]].name}`; const g = G.find((q) => !q.c && Math.hypot(q.x - p[1], q.z - p[2]) < 6); if (g) t = `${GRADES[g.g].name} ${THEMES[g.th].name} 들어가기: 몬스터 ${g.n}, 보상 고급 랜덤상자${g.who.length ? `, 안에 ${g.who.map((i) => this.names[i]?.name).join(', ')}` : ''}`; } }
    if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').textContent = t && !matchMedia('(pointer:coarse)').matches ? `F  ${t}` : t; }
  }
  event(e) {
    if (e.e === 'loot') return this.loot(e);
    if (e.e === 'msg') {
      if (!$('build').hidden) { $('binfo').textContent = e.m; return; }
      const li = document.createElement('li'); li.className = e.k; li.textContent = e.m; $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 5000);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = e.m; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 랜덤상자 결과
  loot(e) {
    const d = document.createElement('div'); d.className = e.box === 'hbox' ? 'hi' : ''; d.innerHTML = `<b>${BOXES[e.box].name}</b><p>${e.L.map((q) => (q.t === 'part' ? `<span style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.th[q.k]}" alt="">${PARTS[q.k].name}${q.lv > 1 ? ` ${q.lv}등급` : ''}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">${q.t === 'gold' ? '돈' : '경험치'} ${q.n}</span>`)).join('')}</p>`;
    $('loot').prepend(d); while ($('loot').children.length > 2) $('loot').lastChild.remove(); setTimeout(() => d.remove(), 3600); sfx('forge');
  }
  shop() {
    const me = this.me, g = this.gold ?? 0, row = (a, img, n, d, c) => `<button ${a} ${g < c ? 'class="no"' : ''}><img src="${img}" alt=""><b>${n}</b><small>${d}</small><em>${c}</em></button>`, sc = $('shop').firstElementChild?.scrollTop || 0;
    $('shop').innerHTML = `<section class="frame"><header><h2>상점</h2><b>돈 ${g}</b><button data-s="close" class="big">닫기</button></header>
<h3>오늘의 부품</h3><div>${me.stock.map((q, i) => (q ? row(`data-s="part" data-i="${i}"`, this.th[q.k], `${PARTS[q.k].name}${q.lv > 1 ? ` ${q.lv}등급` : ''}`, this.partText(q.k, q.lv), partCost(q.k, q.lv)) : '<p class="sold">팔림</p>')).join('')}</div>
<h3>상자와 1회용 아이템</h3><div>${Object.keys(BOXES).map((k) => row(`data-s="box" data-k="${k}"`, this.th[k], BOXES[k].name, k === 'box' ? '바로 열려 결과를 알려 준다' : '3개가 나오고 등급이 더 높다', BOXES[k].cost)).join('')}${ITEM_KEYS.map((k) => row(`data-s="item" data-k="${k}"`, this.th[`i_${k}`], `${ITEMS[k].name}${me.items[k] ? ` (${me.items[k]})` : ''}`, ITEMS[k].d, ITEMS[k].cost)).join('')}</div>
<h3>재료</h3><div>${BUY.map((k) => row(`data-s="mat" data-k="${k}"`, this.th[k], `${PARTS[k].name} (${me.inv[`${k}:1`] || 0})`, PARTS[k].d, PARTS[k].cost)).join('')}</div>
${Object.keys(me.inv).length ? `<h3>보관함 팔기</h3><div>${Object.entries(me.inv).map(([h, n]) => { const [k, lv] = h.split(':'); return `<button data-s="sell" data-k="${k}" data-lv="${lv}"><img src="${this.th[k]}" alt=""><b>${PARTS[k].name}${lv > 1 ? ` ${lv}등급` : ''} (${n})</b><small>한 개 팔기</small><em>+${Math.floor(partCost(k, +lv) * RULES.sell)}</em></button>`; }).join('')}</div>` : ''}</section>`; $('shop').firstElementChild.scrollTop = sc;
  }
  // ── 조립 화면
  build(B) {
    const me = this.me, st = me.st; if (!me) return;
    $('bstat').innerHTML = `<h2>기지 정비</h2><p>전투력<b>${me.power}</b></p><p>본체<b>${bodyName(me.body)}</b></p><p>무게<b>${st.mass} / ${st.load}</b></p><p>최고 속도<b>${st.top}</b></p><p>무기 피해<b>×${st.dmg}</b></p><p>발사 속도<b>×${st.rate}</b></p><p>사거리<b>×${st.range}</b></p><p>발사탄수<b>+${st.proj}</b></p><p>돈<b>${B.gold}</b></p>${st.over > 0 ? '<p class="w">바퀴가 버티는 무게를 넘어 느려집니다. 바퀴를 더 달아 주세요.</p>' : ''}${Math.abs(st.pull) > 0.05 ? `<p class="w">${st.pull > 0 ? '왼쪽' : '오른쪽'}으로 쏠립니다. 양쪽 바퀴 수와 무게를 맞추세요.</p>` : ''}`;
    $('btools').innerHTML = `<button data-b="close" class="big">완료</button><button data-b="remove" aria-pressed="${B.tool === 'remove'}">부품 떼기</button><button data-b="mountAll">모두 자동 장착</button><button data-b="rebuild">기본 블록 복구</button><button data-b="auto" aria-pressed="${me.auto}">자동 장착 ${me.auto ? '켬' : '끔'}</button>`;
    const L = Object.entries(me.inv).map(([h, n]) => { const [k, lv] = h.split(':'); return { k, lv: +lv, n }; }).sort((a, b) => b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); for (const k of BUY) if (!me.inv[`${k}:1`]) L.push({ k, lv: 1, n: 0, cost: PARTS[k].cost }); L.push({ k: 'core', lv: 1, n: 0, core: 1 });
    if (!B.sel || !L.some((q) => q.k === B.sel.k && q.lv === B.sel.lv)) B.sel = L[0]; const s = B.sel, sc = $('bparts').scrollLeft;
    $('binfo').textContent = B.tool === 'remove' ? '떼어낼 부품을 누르세요. 뗀 부품은 보관함으로 갑니다.' : `${PARTS[s.k].name}${s.lv > 1 ? ` ${s.lv}등급` : ''}: ${this.partText(s.k, s.lv)}`;
    $('bparts').innerHTML = L.map((q) => `<button class="pt${q.cost && B.gold < q.cost ? ' no' : ''}" data-k="${q.k}" data-lv="${q.lv}" aria-pressed="${q.k === s.k && q.lv === s.lv && B.tool !== 'remove'}" style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.th[q.k]}" alt="">${PARTS[q.k].name}<sup>${q.core ? '옮기기' : q.cost ? `돈 ${q.cost}` : q.n}</sup></button>`).join(''); $('bparts').scrollLeft = sc;
  }
}
