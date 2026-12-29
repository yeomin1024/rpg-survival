// VERSION: v8.0.0 — 2026-12-29 — 무기별 사거리·장벽 보호 표시, 부스터 게이지, 무게 한도, 합성 진행, 꾸러미 레벨 제한
import { SAFE, ITEMS, ITEM_KEYS, BOXES, BUNDLE, OBJS, MOBS, MOB_KEYS, LOUNGE, partCost, PARTS, PART_KEYS, RELICS, RULES, ST, STAGE_NAMES, stageOf, LOOKS, lookAt, FUSE, fuseGold, gunRange, itemCost, offPrice, LV_COLORS, PLAYER_COLORS, need, upgradeAt, lvMul, fmtTime } from '../shared/data.js';
import { bodyName, coverOf, coverCut, occOf, openRate, key } from '../shared/build.js';
import { sfx } from './audio.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RI = { dmg: 'M8 40 24 8l16 32z', rate: 'M8 12h20l-8 12h20L16 44l6-14H8z', area: 'M24 6a18 18 0 1 0 .1 0zM24 16a8 8 0 1 1-.1 0z', hull: 'M8 8h32v32H8zM16 16v16h16V16z', armor: 'M24 5 42 12v14L24 44 6 26V12z', crit: 'M21 4h6v12h-6zM21 32h6v12h-6zM4 21h12v6H4zM32 21h12v6H32z', ram: 'M6 8 44 24 6 40l8-16z', proj: 'M4 10h22l8 6-8 6H4zM12 27h22l8 6-8 6H12z', pspd: 'M4 20h22v-9l18 13-18 13v-9H4zM4 8h12v6H4zM4 34h12v6H4z', mend: 'M18 6h12v12h12v12H30v12H18V30H6V18h12z', luck: 'M24 4l6 14 15 1-12 10 4 15-13-8-13 8 4-15L3 19l15-1z' };
const relicSvg = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${RI[k]}" fill="#54283a" fill-rule="evenodd" transform="translate(9 9) scale(.62)"/></svg>`;
export const BUY = PART_KEYS.filter((k) => PARTS[k].cost);

export class UI {
  constructor(cmd) {
    this.cmd = cmd; this.th = {}; this.feedN = 0;
    $('items').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) this.cmd({ c: 'item', k: b.dataset.k }); };
  }
  reset() { this.me = null; $('feed').innerHTML = ''; $('banner').className = ''; $('loot').innerHTML = ''; $('shop').hidden = true; this.hk = this.ik = ''; }
  partText(k, lv) {
    const d = PARTS[k], n = d.type === 'weapon' && d.dmg ? `${this.kind(k)}, 체력 ${Math.round(d.hp * RULES.lvHp ** (lv - 1))}, 피해 ${Math.round(d.dmg * lvMul(lv))}, 초당 ${(1 / d.cd).toFixed(1)}회. ` : '';
    return `${d.d}. ${n}무게 ${d.m}${d.evo ? `. 3등급부터 ${PARTS[d.evo].name} 옆에 두면 ${d.evoName}(으)로 각성` : ''}`.replace(/(.)\(으\)로/, (m, c) => { const j = (c.charCodeAt(0) - 0xac00) % 28; return c + (j && j !== 8 ? '으로' : '로'); });
  }
  kind(k) { const d = PARTS[k]; return d.pj ? `발사체${d.pj.lob !== undefined ? '(곡사)' : ''}, 탄속 ${Math.round(d.pj.v * (this.me?.st.pspd || 1))}${d.pj.n ? `, ${d.pj.n}발` : ''}` : d.mel ? '근거리(즉시 맞음)' : '히트스캔(즉시 맞음)'; }
  // 정비 화면에서 달린 부품을 가리켰을 때의 설명
  partInfo(q, map) {
    const d = PARTS[q.k], st = this.me.st, p = this.me.parts.find((o) => o[0] === q.x && o[1] === q.y && o[2] === q.z), f = p?.[6] || 1, pol = q.lv >= RULES.maxLv && this.me.pol[q.k] ? ` 연마 +${this.me.pol[q.k]}` : '', T = [`${q.evo ? d.evoName : d.name}${q.lv > 1 ? ` ${q.lv}등급` : ''}${pol}`];
    if (d.dmg) { const n = coverOf(map, q), o = Math.round(openRate(occOf(map, q)) * 100); T.push(this.kind(q.k), `사거리 ${gunRange(q.k, st, q.evo).toFixed(1)}칸`, d.aura || d.pj?.lob !== undefined ? '장벽에 사거리가 가리지 않음' : `쏠 수 있는 방향 ${o}%`, `둘레 장벽 ${n}칸, 받는 피해 -${Math.round(coverCut(n) * 100)}%`); }
    if (['weapon', 'util'].includes(d.type) && q.lv < RULES.maxLv) { const c = fuseGold(this.me.n + 1, q.lv); T.push(`다음 등급까지 ${f}/${FUSE.n[q.lv]}개${c ? `, 돈 ${c}` : ''}`); }
    return T.join('. ');
  }
  full(me, names) { this.me = me; if (names) this.names = names; this.items(); if (!$('shop').hidden) this.shop(); }
  items() { const L = ITEM_KEYS.filter((k) => this.me.items[k]), h = JSON.stringify(this.me.items); if (h === this.ik) return; this.ik = h; this.itemList = L; $('items').innerHTML = L.map((k, i) => `<button data-k="${k}" title="${ITEMS[k].name}: ${ITEMS[k].d}"><img src="${this.th[`i_${k}`]}" alt="${ITEMS[k].name}"><sup>${this.me.items[k]}</sup><kbd>${i + 1}</kbd></button>`).join(''); }
  useItem(i) { const k = this.itemList?.[i]; if (k) this.cmd({ c: 'item', k }); }
  update(s) {
    const m = s.my, me = this.me; if (!me) return; const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }, bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = t; };
    bar('#xp', m.xp, `레벨 ${me.n + 1}, 경험치 ${Math.floor(m.xp * need(me.n))} / ${need(me.n)}, 다음 강화: ${RELICS[upgradeAt(me.n + 1, me.relics)].name}`); bar('.bar.hp', m.cr / m.cm, `코어 ${Math.max(0, m.cr)} / ${m.cm}`); bar('.bar.wr', m.wr, `기지 파괴율 ${Math.round(m.wr * 100)}%`); document.querySelector('.bar.sh').hidden = !m.sm; if (m.sm) bar('.bar.sh', m.sh / m.sm, `보호막 ${m.sh}`);
    set('who', `${this.names[this.you]?.name || ''} (${LOOKS[lookAt(me.n + 1)]})`); const pw = `전투력 <b>${me.power}</b>, 돈 ${m.gold}`; if (this.pw !== pw) $('pow').innerHTML = this.pw = pw;
    const st = me.st; set('load', st.over > 0 ? '무게 초과! 바퀴를 늘리세요' : `무게 ${Math.floor(st.mass)}/${Math.min(st.load, st.cap)}, 돌진 피해 ${st.mass >= RULES.ramMass ? '가능' : `${RULES.ramMass}부터`}`); $('load').className = st.over > 0 ? 'warn' : '';
    document.querySelector('#clock b').textContent = fmtTime(m.life); document.querySelector('#clock span').textContent = s.king ? `폐허의 왕 체력 ${Math.ceil(s.king[2] * 100)}%` : m.lt > 0 && s.P[this.you][7] === SAFE ? `안전구역 ${fmtTime(m.lt)} 남음` : `폐허의 왕까지 ${fmtTime(Math.max(0, s.kt - s.time))}`;
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; const L = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]), top = L.slice(0, 5); if (!top.some((p) => p[0] === this.you)) top[4] = s.P[this.you]; $('score').innerHTML = `<li class="n"><span>생존</span><b>${L.filter((p) => p[4]).length} / ${L.length}</b></li>` + top.map((p) => `<li class="${p[4] ? '' : 'dead'}" style="--c:${PLAYER_COLORS[p[0]]}"><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>${!p[4] || !p[7] ? '' : '안전구역 '}Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = Object.values(me.inv).reduce((a, b) => a + b, 0), sup = document.querySelector('#qbuild sup'); sup.hidden = !inv; sup.textContent = inv; { const q = $('qwarp'), t = s.P[this.you][7] === SAFE ? '나가기' : '안전구역', b = q.querySelector('b'); if (b.textContent !== t) b.textContent = t; q.firstElementChild.style.transform = `scaleY(${m.wp > 0 ? m.wp / RULES.warpT : s.P[this.you][7] === SAFE ? 0 : m.cw / m.cq})`; } const bt = s.P[this.you][7] === SAFE ? '점프' : '부스터', be = $('qboost').querySelector('b'); if (be.textContent !== bt) be.textContent = bt;
    $('qboost').firstElementChild.style.transform = `scaleY(${1 - m.bg / 100})`; $('qboost').classList.toggle('off', !!m.out); bar('.bar.bg', m.bg / 100, m.out ? `부스터 충전 중 ${m.bg}%` : `부스터 ${m.bg}%`);
    const hot = m.hits > 9 || m.ko > 9; $('hits').hidden = !hot; if (hot) { const h = `${m.hits > 9 ? `<b>${m.hits}</b> 연타` : ''}<span>${m.ko}마리 연속 격파</span>`; if (h !== this.hk) $('hits').innerHTML = this.hk = h; }
  }
  gate(s) {
    const p = s.P[this.you], z = p[7]; let t = ''; if (p[4]) { if (z === SAFE) { const at = ([x, y], r) => Math.hypot(p[1] - LOUNGE.cx - x, p[2] - y) < r; t = at(LOUNGE.shop, 5.5) ? '상점 열기' : at(LOUNGE.pads[this.you], 6) ? '기지 정비하기' : ''; } else if (s.my.wp > 0) t = `안전구역으로 이동 중 ${Math.ceil(s.my.wp)}초, 누르면 취소`; else { const o = s.O.find((q) => BUNDLE[OBJS[q[1]]] && Math.hypot(q[2] - p[1], q[3] - p[2]) < 5.5); if (o) { const g = o[8], L = p[12]; t = L < ST.bLo[g] || L > ST.bHi[g] ? `${g + 1}단계 꾸러미: 레벨 ${ST.bLo[g]}${ST.bHi[g] > 900 ? '부터' : `~${ST.bHi[g]}만`} 풀 수 있음` : `${g + 1}단계 ${BUNDLE[OBJS[o[1]]].name} 풀기: ${MOBS[MOB_KEYS[o[6]]].name}`; } } }
    if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').textContent = t && !matchMedia('(pointer:coarse)').matches ? `${s.my.wp > 0 ? 'T' : 'F'}  ${t}` : t; }
  }
  event(e) {
    if (e.e === 'loot') return this.loot(e);
    if (e.e === 'lvup') return this.pop('up', `<b>레벨 ${e.n}</b><p><span style="--c:#ffe08a">${relicSvg(e.k)}${RELICS[e.k].name} ${e.c}단계</span>${e.b ? `<span style="--c:#8fe8ff">본체 +${e.b}칸</span>` : ''}</p><small>${RELICS[e.k].d}</small>`, 'level');
    if (e.e === 'msg') {
      if (!$('build').hidden) { $('binfo').textContent = e.m; return; }
      const li = document.createElement('li'); li.className = e.k; li.textContent = e.m; $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 5000);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = e.m; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 랜덤상자 결과
  loot(e) {
    this.pop(BOXES[e.box].hi ? 'hi' : '', `<b>${BOXES[e.box].name}</b><p>${e.L.map((q) => (q.t === 'part' ? `<span style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.th[q.k]}" alt="">${PARTS[q.k].name}${q.lv > 1 ? ` ${q.lv}등급` : ''}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">${q.t === 'gold' ? '돈' : '경험치'} ${q.n}</span>`)).join('')}</p>`, 'forge');
  }
  pop(cls, html, snd) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; $('loot').prepend(d); while ($('loot').children.length > 2) $('loot').lastChild.remove(); setTimeout(() => d.remove(), 3600); sfx(snd); }
  shop() {
    const me = this.me, g = this.gold ?? 0, row = (a, img, n, d, c) => `<button ${a} ${g < c ? 'class="no"' : ''}><img src="${img}" alt=""><b>${n}</b><small>${d}</small><em>${c}</em></button>`, sc = $('shop').firstElementChild?.scrollTop || 0;
    $('shop').innerHTML = `<section class="frame"><header><h2>상점</h2><b>돈 ${g}${ST.sale[stageOf(me.n + 1)] ? `, ${STAGE_NAMES[stageOf(me.n + 1)]} 할인 ${ST.sale[stageOf(me.n + 1)] * 100}%` : ''}</b><button data-s="close" class="big">닫기</button></header>
<h3>오늘의 부품</h3><div>${me.stock.map((q, i) => (q ? row(`data-s="part" data-i="${i}"`, this.th[q.k], `${PARTS[q.k].name}${q.lv > 1 ? ` ${q.lv}등급` : ''}`, this.partText(q.k, q.lv), offPrice(partCost(q.k, q.lv), me.n + 1)) : '<p class="sold">팔림</p>')).join('')}</div>
<h3>상자와 1회용 아이템</h3><div>${Object.keys(BOXES).map((k) => row(`data-s="box" data-k="${k}"`, this.th[k], BOXES[k].name, BOXES[k].d, offPrice(BOXES[k].cost, me.n + 1))).join('')}${ITEM_KEYS.map((k) => row(`data-s="item" data-k="${k}"`, this.th[`i_${k}`], `${ITEMS[k].name}${me.items[k] ? ` (${me.items[k]})` : ''}`, ITEMS[k].d, itemCost(k, me.n + 1))).join('')}</div>
<h3>재료</h3><div>${BUY.map((k) => row(`data-s="mat" data-k="${k}"`, this.th[k], `${PARTS[k].name} (${me.inv[`${k}:1`] || 0})`, PARTS[k].d, offPrice(PARTS[k].cost, me.n + 1))).join('')}</div>
${Object.keys(me.inv).length ? `<h3>보관함 팔기</h3><div>${Object.entries(me.inv).map(([h, n]) => { const [k, lv] = h.split(':'); return `<button data-s="sell" data-k="${k}" data-lv="${lv}"><img src="${this.th[k]}" alt=""><b>${PARTS[k].name}${lv > 1 ? ` ${lv}등급` : ''} (${n})</b><small>한 개 팔기</small><em>+${Math.floor(partCost(k, +lv) * RULES.sell)}</em></button>`; }).join('')}</div>` : ''}</section>`; $('shop').firstElementChild.scrollTop = sc;
  }
  // ── 조립 화면
  build(B) {
    const me = this.me, st = me.st; if (!me) return;
    $('bstat').innerHTML = `<h2>기지 정비</h2><p>전투력<b>${me.power}</b></p><p>외형<b>${LOOKS[lookAt(me.n + 1)]}</b></p><p>본체<b>${bodyName(me.body)}, 크기 ×${st.size}</b></p><p>무게<b>${st.mass} / ${st.load}</b></p><p>레벨 무게 한도<b>${st.cap}</b></p><p>최고 속도<b>${st.top}</b></p><p>무기 피해<b>×${st.dmg}</b></p><p>발사 속도<b>×${st.rate}</b></p><p>사거리<b>×${st.range}</b></p><p>치명타 / 방어<b>${Math.round(st.crit * 100)}% / ${Math.round(st.armor * 100)}%</b></p><p>기지 파괴율<b>${Math.round((B.wr || 0) * 100)}%</b></p><p>탄막 / 탄속<b>+${st.proj} / ×${st.pspd}</b></p><p>돌진 피해<b>${st.mass >= RULES.ramMass ? '가능' : `무게 ${RULES.ramMass}부터`}</b></p><p>돈<b>${B.gold}</b></p>${st.over > 0 ? '<p class="w">바퀴가 버티는 무게를 넘어 느려집니다. 더 달아 주세요.</p>' : ''}`;
    const M = new Map(me.parts.map(([x, y, z, k, lv, evo]) => [key(x, y, z), { x, y, z, k, lv, evo }])), W = [...M.values()].filter((q) => PARTS[q.k].dmg).sort((a, b) => gunRange(b.k, st, b.evo) - gunRange(a.k, st, a.evo));
    $('brange').innerHTML = `<h3>무기별 사거리</h3>${W.map((q) => { const o = Math.round(openRate(occOf(M, q)) * 100), n = coverOf(M, q); return `<p><span>${q.evo ? PARTS[q.k].evoName : PARTS[q.k].name}${q.lv > 1 ? ` ${q.lv}` : ''}</span><b>${gunRange(q.k, st, q.evo).toFixed(0)}칸${o < 100 ? ` <em>${100 - o}% 가림</em>` : ''}${n ? ` <i>보호 ${Math.round(coverCut(n) * 100)}%</i>` : ''}</b></p>`; }).join('') || '<p>달린 무기가 없습니다</p>'}`;
    $('btools').innerHTML = `<button data-b="close" class="big">완료</button><button data-b="remove" aria-pressed="${B.tool === 'remove'}">부품 떼기</button><button data-b="range" aria-pressed="${B.range !== false}">사거리 표시 ${B.range !== false ? '켬' : '끔'}</button><button data-b="mountAll">모두 자동 장착</button><button data-b="rebuild">기본 블록 복구${ST.freeFix[stageOf(me.n + 1)] ? ' (무료)' : ''}</button><button data-b="auto" aria-pressed="${me.auto}">자동 장착 ${me.auto ? '켬' : '끔'}</button>`;
    const L = Object.entries(me.inv).map(([h, n]) => { const [k, lv] = h.split(':'); return { k, lv: +lv, n }; }).sort((a, b) => b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); for (const k of BUY) if (!me.inv[`${k}:1`]) L.push({ k, lv: 1, n: 0, cost: PARTS[k].cost }); L.push({ k: 'core', lv: 1, n: 0, core: 1 });
    if (!B.sel || !L.some((q) => q.k === B.sel.k && q.lv === B.sel.lv)) B.sel = L[0]; const s = B.sel, sc = $('bparts').scrollLeft;
    $('binfo').textContent = B.tool === 'remove' ? '떼어낼 부품을 누르세요. 뗀 부품은 보관함으로 갑니다.' : `${PARTS[s.k].name}${s.lv > 1 ? ` ${s.lv}등급` : ''}: ${this.partText(s.k, s.lv)}`;
    $('bparts').innerHTML = L.map((q) => `<button class="pt${q.cost && B.gold < q.cost ? ' no' : ''}" data-k="${q.k}" data-lv="${q.lv}" aria-pressed="${q.k === s.k && q.lv === s.lv && B.tool !== 'remove'}" style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.th[q.k]}" alt="">${PARTS[q.k].name}<sup>${q.core ? '옮기기' : q.cost ? `돈 ${q.cost}` : q.n}</sup></button>`).join(''); $('bparts').scrollLeft = sc;
  }
}
