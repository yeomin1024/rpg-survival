// VERSION: v9.0.0 — 2026-12-31 — 간소한 아이콘 상태줄, 아이템 창, 조합 강화와 스킬 고르기
import { SAFE, SHIP_NAMES, shipStage, ITEMS, ITEM_KEYS, BOXES, BUNDLE, bundleRec, bundleCap, sizeAt, shopCd, OBJS, MOBS, MOB_KEYS, LOUNGE, partCost, PARTS, PART_KEYS, RELICS, CLASSES, RULES, LV_COLORS, PLAYER_COLORS, need, upgradeAt, fmtTime, isGun, gunMul, enhRate, maxLvOf, partMass, partName, partHp, footOf, mixOf, mixN, comboOf, invKey, EL, EL_KEYS, ULTS, DASHES } from '../shared/data.js';
import { bodyName } from '../shared/build.js';
import { sfx } from './audio.js';
import { tx } from './text.js';

export const $ = (i) => document.getElementById(i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RI = { dmg: 'M8 40 24 8l16 32z', rate: 'M8 12h20l-8 12h20L16 44l6-14H8z', area: 'M24 6a18 18 0 1 0 .1 0zM24 16a8 8 0 1 1-.1 0z', hull: 'M8 8h32v32H8zM16 16v16h16V16z', armor: 'M24 5 42 12v14L24 44 6 26V12z', crit: 'M21 4h6v12h-6zM21 32h6v12h-6zM4 21h12v6H4zM32 21h12v6H32z', ram: 'M6 8 44 24 6 40l8-16z', proj: 'M4 10h22l8 6-8 6H4zM12 27h22l8 6-8 6H12z', mend: 'M18 6h12v12h12v12H30v12H18V30H6V18h12z', luck: 'M24 4l6 14 15 1-12 10 4 15-13-8-13 8 4-15L3 19l15-1z' };
// 상태줄 아이콘: 전투력, 돈, 무게 초과, 남은 시간
const SI = { pow: 'M30 4 14 26h9l-5 18 18-24H26z', gold: 'M24 5a19 19 0 1 0 .1 0zM24 12a12 12 0 1 1-.1 0zM21 17h6v14h-6z', load: 'M24 4a7 7 0 0 0-6.7 9H11L5 42h38l-6-29h-6.300A7 7 0 0 0 24 4zM24 8a3 3 0 1 1-.1 0z', time: 'M24 4a20 20 0 1 0 .1 0zM24 10a14 14 0 1 1-.1 0zM22 14h4v9l7 5-3 3-8-6z' };
const si = (k, v, t, c = '') => `<span class="${k}${c}" title="${t}"><svg viewBox="0 0 48 48" aria-label="${t}"><path d="${SI[k]}" fill="currentColor" fill-rule="evenodd"/></svg>${v}</span>`;
const relicSvg = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${RI[k]}" fill="#54283a" fill-rule="evenodd" transform="translate(9 9) scale(.62)"/></svg>`;
export const BUY = PART_KEYS.filter((k) => PARTS[k].cost);

export class UI {
  constructor(cmd) {
    this.cmd = cmd; this.th = {}; this.feedN = 0; this.thumb = null;
    $('items').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { this.cmd({ c: 'item', k: b.dataset.k }); this.bag(false); } };
  }
  // 부품 그림: 등급과 조합에 따라 다른 모습. 그릴 수 없는 화면(2D판)은 기본 그림
  img(k, lv = 1, mx = '') { return (isGun(k) && lv > 1 && this.thumb?.(k, lv, mx)) || this.th[k]; }
  // 아이템 창: 버튼 하나로 열고, 고르면 쓰고 닫힌다
  bag(on = $('items').hidden) { $('items').hidden = !on; $('qitem').setAttribute('aria-expanded', on); if (on) sfx('ui'); }
  reset() { this.me = null; $('feed').innerHTML = ''; $('banner').className = ''; $('loot').innerHTML = ''; $('shop').hidden = true; $('items').hidden = true; this.hk = this.ik = this.st = this.skk = ''; }
  partText(k, lv, mx = '') {
    const d = PARTS[k], q = { k, lv, mx: mixOf(k, lv, mx) }, foot = footOf(q).length; if (!isGun(k)) return `${d.d}. 무게 ${d.m}${DASHES[k] ? `. 돌진 스킬 ${DASHES[k].name}: ${DASHES[k].d}` : ''}`;
    const rate = (1 + 0.1 * mixN(q, 's')) / d.cd, dmg = d.dmg * gunMul(lv) * (1 + 0.1 * mixN(q, 'p')), mix = EL_KEYS.map((e) => [e, [...q.mx].filter((c) => c === e).length]).filter((e) => e[1]).map(([e, n]) => `${EL[e].name} ${n}`).join(', ');
    return `${EL[d.el].name} 특화. ${d.d}. 피해 ${dmg < 10 ? dmg.toFixed(1) : Math.round(dmg)}, 초당 ${rate.toFixed(1)}회, 체력 ${Math.round(partHp(k, lv))}, 무게 ${partMass(k, lv).toFixed(1)}${foot > 1 ? `, ${foot}칸` : ''}${mix ? `. 섞은 속성: ${mix}` : ''}. 필살기 ${ULTS[k].name}. 3등급부터 ${PARTS[d.evo].name} 옆에 두면 각성(${d.evoName})`;
  }
  full(me, names) { this.me = me; if (names) this.names = names; this.items(); if (!$('shop').hidden) this.shop(); }
  items() {
    const L = ITEM_KEYS.filter((k) => this.me.items[k]), h = JSON.stringify(this.me.items); if (h === this.ik) return; this.ik = h; this.itemList = L; const n = L.reduce((a, k) => a + this.me.items[k], 0), sup = document.querySelector('#qitem sup'); sup.hidden = !n; sup.textContent = n; $('qitem').querySelector('img').src = this.th[`i_${L[0] || ITEM_KEYS[0]}`]; $('qitem').classList.toggle('none', !n);
    $('items').innerHTML = tx(L.length ? L.map((k, i) => `<button data-k="${k}" title="${ITEMS[k].d}"><img src="${this.th[`i_${k}`]}" alt=""><b>${ITEMS[k].name}</b><sup>${this.me.items[k]}</sup><kbd>${i + 1}</kbd></button>`).join('') : '<p>가진 아이템이 없습니다. 상자와 상점에서 얻습니다.</p>');
  }
  useItem(i) { const k = this.itemList?.[i]; if (k) { this.cmd({ c: 'item', k }); this.bag(false); } }
  update(s) {
    if (s.names) this.ship = !!s.ship; const m = s.my, me = this.me; if (!me) return; const bar = (q, v, t) => { const b = document.querySelector(q); b.firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; b.lastElementChild.textContent = tx(t); };
    bar('#xp', m.xp, `레벨 ${me.n + 1}`); const hall = s.P[this.you][7] === SAFE, st = me.st;
    { const h = si('pow', me.power, '전투력') + si('gold', m.gold, '돈') + (st.over > 0 ? si('load', '초과', `무게 ${Math.floor(st.mass)} / ${st.load}. 바퀴를 늘리세요`, ' warn') : '') + (hall && m.lt > 0 ? si('time', fmtTime(m.lt), '안전구역에 머물 수 있는 시간') : ''); if (h !== this.st) $('stat').innerHTML = tx(this.st = h); }
    const sk = s.P.map((p) => [p[4], p[6], p[7], p[12]].join()).join('|'); if (sk !== this.sk) { this.sk = sk; const L = [...s.P].sort((a, b) => b[4] - a[4] || b[6] - a[6]), top = L.slice(0, 3); if (!top.some((p) => p[0] === this.you)) top[3] = s.P[this.you]; $('score').innerHTML = `<li class="n"><span>${tx('생존')}</span><b>${L.filter((p) => p[4]).length} / ${L.length}</b></li>` + top.map((p) => `<li class="${p[4] ? '' : 'dead'}${p[0] === this.you ? ' me' : ''}" style="--c:${PLAYER_COLORS[p[0]]}"><i></i><span>${esc(this.names[p[0]]?.name || '')}${p[0] === this.you ? ' (나)' : ''}</span><b>${!p[4] || !p[7] ? '' : tx('안전구역 ')}Lv.${p[12]} ${p[6]}</b></li>`).join(''); }
    const inv = Object.values(me.inv).reduce((a, b) => a + b, 0), sup = document.querySelector('#menu sup'); if (sup.hidden !== !inv || +sup.textContent !== inv) { sup.hidden = !inv; sup.textContent = inv; }
    { const q = $('qwarp'), cd = hall ? 0 : Math.max(m.cw, m.sc), t = tx(hall ? '나가기' : m.sc > 0 ? `안전구역 ${Math.ceil(m.sc)}초` : '안전구역'), b = q.querySelector('b'); if (b.textContent !== t) b.textContent = t; q.firstElementChild.style.transform = `scaleX(${m.wp > 0 ? m.wp / RULES.warpT : cd ? Math.min(1, Math.max(m.cw / RULES.calm, m.sc / (shopCd(me.n) || 1))) : 0})`; }
    // 스킬 버튼: 단 부품에 따라 그림과 이름이 바뀐다
    const kk = `${me.sk}/${me.dk}/${hall}`; if (kk !== this.skk) { this.skk = kk; const put = (id, k, d, dk) => { const b = $(id), im = b.querySelector('img'); im.hidden = !k; if (k) im.src = this.th[k]; b.querySelector('b').textContent = tx(d.name); b.title = tx(`${d.name}: ${d.d}${dk}`); }; put('qult', me.sk, ULTS[me.sk], ' (R)'); put('qboost', hall || me.dk === 'base' ? '' : me.dk, hall ? { name: '점프', d: '뛰어오른다' } : DASHES[me.dk], ' (Space)'); }
    $('qult').hidden = $('qitem').hidden = hall; if (hall && !$('items').hidden) this.bag(false); $('qult').firstElementChild.style.transform = `scaleY(${1 - m.ult / 100})`; $('qult').classList.toggle('on', m.ult >= 100); { const g = hall ? 100 : m.bg; $('qboost').firstElementChild.style.transform = `scaleY(${1 - g / 100})`; $('qboost').classList.toggle('low', g < RULES.boostMin); }
    const hot = m.hits > 9 || m.ko > 9; $('hits').hidden = !hot; if (hot) { const h = `${m.hits > 9 ? `<b>${m.hits}</b> 연타` : ''}<span>${m.ko}마리 연속 격파</span>`; if (h !== this.hk) $('hits').innerHTML = this.hk = h; }
  }
  gate(s) {
    const p = s.P[this.you], z = p[7]; let t = '', no = 0; if (p[4]) { if (z === SAFE) { const at = ([x, y], r) => Math.hypot(p[1] - LOUNGE.cx - x, p[2] - y) < r; t = at(LOUNGE.shop, 5.5) ? '상점 열기' : at(LOUNGE.pads[this.you], 6) ? '기지 정비하기' : ''; } else if (s.my.wp > 0) t = `안전구역으로 이동 중 ${Math.ceil(s.my.wp)}초, 누르면 취소`; else { const o = s.my.bu && s.O.find((q) => q[0] === s.my.bu[0]); if (o) { const b = OBJS[o[1]]; t = s.my.bu[1] ? `전투력 ${bundleCap(b, o[8])}까지만 풀 수 있음` : `${o[8] + 1}단계 ${BUNDLE[b].name} 풀기: ${MOBS[MOB_KEYS[o[6]]].name}`; no = s.my.bu[1]; } } }
    if (t !== this.gt) { this.gt = t; $('gate').hidden = !t; $('gate').classList.toggle('no', !!no); $('gate').textContent = tx(t && !no && !matchMedia('(pointer:coarse)').matches ? `${s.my.wp > 0 ? 'T' : 'F'}  ${t}` : t); }
  }
  event(e) {
    if (e.e === 'loot') return this.loot(e);
    if (e.e === 'lvup') return this.pop('up', `<b>레벨 ${e.n}</b><p><span style="--c:#ffe08a">${relicSvg(e.k)}${RELICS[e.k].name} ${e.c}단계</span>${e.b ? `<span style="--c:#8fe8ff">본체 +${e.b}칸</span>` : ''}</p><small>${RELICS[e.k].d}</small>`, 'level');
    if (e.e === 'msg') {
      const text = tx(e.m);
      if (!$('build').hidden) { $('binfo').textContent = text; return; }
      const li = document.createElement('li'); li.className = e.k; li.textContent = text; $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 5000);
      if (e.k === 'big' || e.k === 'warn') { const b = $('banner'); b.textContent = text; b.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 2600); if (e.k === 'warn') sfx('horn'); }
    } else if (e.e === 'fuse') sfx(e.ok ? 'forge' : 'deny'); else if (e.e === 'get') sfx(e.k === 'coin' ? 'gold' : 'gear'); else if (e.e === 'deny') sfx('deny');
  }
  // 랜덤상자 결과
  loot(e) {
    this.pop(BOXES[e.box].hi ? 'hi' : '', `<b>${BOXES[e.box].name}</b><p>${e.L.map((q) => (q.t === 'part' ? `<span style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.img(q.k, q.lv)}" alt="">${partName(q.k, q.lv)}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : q.t === 'item' ? `<span style="--c:#7fd0c0"><img src="${this.th[`i_${q.k}`]}" alt="">${ITEMS[q.k].name}${q.n > 1 ? ` ×${q.n}` : ''}</span>` : `<span style="--c:#ffd860"><img src="${this.th.coin}" alt="">${q.t === 'gold' ? '돈' : '경험치'} ${q.n}</span>`)).join('')}</p>`, 'forge');
  }
  pop(cls, html, snd) { const d = document.createElement('div'); d.className = cls; d.innerHTML = tx(html); $('loot').prepend(d); while ($('loot').children.length > 2) $('loot').lastChild.remove(); setTimeout(() => d.remove(), 3600); sfx(snd); }
  shop() {
    const me = this.me, g = this.gold ?? 0, row = (a, img, n, d, c) => `<button ${a} ${g < c ? 'class="no"' : ''}><img src="${img}" alt=""><b>${n}</b><small>${d}</small><em>${c}</em></button>`, sc = $('shop').firstElementChild?.scrollTop || 0;
    $('shop').innerHTML = tx(`<section class="frame"><header><h2>상점</h2><b>돈 ${g}</b><button data-s="close" class="big">닫기</button></header>
<h3>오늘의 부품</h3><div>${me.stock.map((q, i) => (q ? row(`data-s="part" data-i="${i}"`, this.img(q.k, q.lv), partName(q.k, q.lv, mixOf(q.k, q.lv)), this.partText(q.k, q.lv), partCost(q.k, q.lv)) : '<p class="sold">팔림</p>')).join('')}</div>
<h3>상자와 1회용 아이템</h3><div>${Object.keys(BOXES).map((k) => row(`data-s="box" data-k="${k}"`, this.th[k], BOXES[k].name, BOXES[k].d, BOXES[k].cost)).join('')}${ITEM_KEYS.map((k) => row(`data-s="item" data-k="${k}"`, this.th[`i_${k}`], `${ITEMS[k].name}${me.items[k] ? ` (${me.items[k]})` : ''}`, ITEMS[k].d, ITEMS[k].cost)).join('')}</div>
<h3>재료</h3><div>${BUY.map((k) => row(`data-s="mat" data-k="${k}"`, this.th[k], `${PARTS[k].name} (${me.inv[`${k}:1`] || 0})`, PARTS[k].d, PARTS[k].cost)).join('')}</div>
${Object.keys(me.inv).length ? `<h3>보관함 팔기</h3><div>${Object.entries(me.inv).map(([h, n]) => { const [k, lv, mx = ''] = h.split(':'); return `<button data-s="sell" data-k="${k}" data-lv="${lv}" data-mx="${mx}"><img src="${this.img(k, +lv, mx)}" alt=""><b>${partName(k, +lv, mx)} (${n})</b><small>한 개 팔기</small><em>+${Math.floor(partCost(k, +lv) * RULES.sell)}</em></button>`; }).join('')}</div>` : ''}</section>`); $('shop').firstElementChild.scrollTop = sc;
  }
  // ── 조립 화면
  build(B) {
    const me = this.me, st = me.st; if (!me) return;
    $('bstat').innerHTML = tx(`<h2>기지 정비</h2><p>전투력<b>${me.power}</b></p>${this.ship ? `<p>배<b>${SHIP_NAMES[shipStage(me.n + 1)]}, 크기 ×${sizeAt(me.n).toFixed(2)}</b></p>` : ''}<p>본체<b>${bodyName(me.body)}</b></p><p>무게<b>${st.mass} / ${st.load}</b></p><p>최고 속도<b>${st.top}</b></p><p>가벼움 보너스<b>${st.light > 0 ? `속도 +${Math.round(st.light * RULES.lightTop * 100)}%` : `무게 ${st.lim} 미만부터`}</b></p><p>무기 피해<b>×${st.dmg}</b></p><p>발사 속도<b>×${st.rate}</b></p><p>사거리<b>×${st.range}</b></p><p>치명타 / 방어<b>${Math.round(st.crit * 100)}% / ${Math.round(st.armor * 100)}%</b></p><p>기지 파괴율<b>${Math.round((B.wr || 0) * 100)}%</b></p><p>발사탄수<b>+${st.proj}</b></p><p>들이받기 피해<b>${st.mass >= RULES.ramMass ? '가능' : `무게 ${RULES.ramMass}부터`}</b></p><p>돈<b>${B.gold}</b></p>${st.over > 0 ? '<p class="w">바퀴가 버티는 무게를 넘어 느려집니다. 더 달아 주세요.</p>' : ''}`);
    const T = (t) => `aria-pressed="${B.tool === t}"`, mode = B.tool === 'fuse' ? 'fuse' : B.tool === 'skill' ? 'skill' : 'part';
    $('btools').innerHTML = tx(`<button data-b="close" class="big">완료</button><button data-b="fuse" ${T('fuse')}>강화</button><button data-b="skill" ${T('skill')}>스킬</button><button data-b="remove" ${T('remove')}>부품 떼기</button><button data-b="mountAll">모두 장착</button><button data-b="rebuild">블록 복구</button><button data-b="auto" aria-pressed="${me.auto}">자동 장착 ${me.auto ? '켬' : '끔'}</button>`);
    $('bfuse').hidden = mode !== 'fuse'; const sc = B.mode === mode ? $('bparts').scrollLeft : 0; B.mode = mode; this[`${mode}Tray`](B); $('bparts').scrollLeft = sc;
  }
  tray(html) { if (html !== this.bh) { this.bh = html; $('bparts').innerHTML = tx(html); } }
  partTray(B) {
    const me = this.me, L = Object.entries(me.inv).map(([h, n]) => { const [k, lv, mx = ''] = h.split(':'); return { k, lv: +lv, mx, n }; }).sort((a, b) => b.lv - a.lv || PART_KEYS.indexOf(a.k) - PART_KEYS.indexOf(b.k)); for (const k of BUY) if (!me.inv[`${k}:1`]) L.push({ k, lv: 1, mx: '', n: 0, cost: PARTS[k].cost }); L.push({ k: 'core', lv: 1, mx: '', n: 0, core: 1 });
    const same = (q) => B.sel && q.k === B.sel.k && q.lv === B.sel.lv && q.mx === B.sel.mx; if (!L.some(same)) B.sel = L[0]; const s = B.sel;
    $('binfo').textContent = tx(B.tool === 'remove' ? '떼어낼 부품을 누르세요. 뗀 부품은 보관함으로 갑니다.' : `${partName(s.k, s.lv, s.mx)}: ${this.partText(s.k, s.lv, s.mx)}`);
    this.tray(L.map((q) => `<button class="pt${q.cost && B.gold < q.cost ? ' no' : ''}" data-k="${q.k}" data-lv="${q.lv}" data-mx="${q.mx}" aria-pressed="${same(q) && B.tool !== 'remove'}" style="--c:${LV_COLORS[q.lv - 1]}"><img src="${this.img(q.k, q.lv, q.mx)}" alt="">${partName(q.k, 1, q.mx)}<sup>${q.core ? '옮기기' : q.cost ? `돈 ${q.cost}` : q.n}</sup>${q.lv > 1 ? `<i class="lv">${q.lv}</i>` : ''}</button>`).join(''));
  }
  // 조합 강화: 기반과 재료를 고르면 성공 확률과 결과 모습을 먼저 보여 준다. 고른 것은 { x, y, z }(단 부품) 또는 { k, lv, mx }(보관함)
  pick(r) { const me = this.me; if (!r) return null; if (r.x !== undefined) { const q = me.parts.find((q) => q[0] === r.x && q[1] === r.y && q[2] === r.z); return q ? { k: q[3], lv: q[4], mx: q[6] || '' } : null; } return me.inv[invKey(r.k, r.lv, r.mx)] ? r : null; }
  fuseTray(B) {
    const me = this.me, id = (r) => (r ? (r.x !== undefined ? `${r.x},${r.y},${r.z}` : invKey(r.k, r.lv, r.mx)) : ''); if (!this.pick(B.a)) B.a = null; if (!this.pick(B.b)) B.b = null;
    const up = (k) => ['weapon', 'util'].includes(PARTS[k].type), All = me.parts.filter((q) => up(q[3])).map((q) => ({ x: q[0], y: q[1], z: q[2], k: q[3], lv: q[4], mx: q[6] || '', on: 1 })).concat(Object.entries(me.inv).map(([h, n]) => { const [k, lv, mx = ''] = h.split(':'); return { k, lv: +lv, mx, n }; }).filter((q) => up(q.k)));
    const a = this.pick(B.a), b = this.pick(B.b), ok = (q) => (!a ? q.lv < maxLvOf(q.k) : (id(q) !== id(B.a) || q.n > 1) && (isGun(a.k) ? isGun(q.k) : q.k === a.k)), L = All.filter(ok).sort((p, q) => (a ? p.lv - q.lv || (p.on || 0) - (q.on || 0) : q.lv - p.lv || (q.on || 0) - (p.on || 0)));
    const box = (q, t, w) => `<button class="slot" data-f="${w}" ${q ? `style="--c:${isGun(q.k) ? EL[PARTS[q.k].el].c : LV_COLORS[q.lv - 1]}"` : ''}>${q ? `<img src="${this.img(q.k, q.lv, q.mx)}" alt=""><span>${partName(q.k, q.lv, q.mx)}</span>` : `<em>${t}</em>`}</button>`;
    const r = a && b && { k: a.k, lv: a.lv + 1, mx: isGun(a.k) ? a.mx + PARTS[b.k].el : '' }, ch = r ? Math.round(enhRate(a.lv, b.lv) * 100) : 0, f0 = a && footOf(a).length, f1 = r && footOf(r).length;
    $('bfuse').innerHTML = tx(`${box(a, '강화할 부품', 'a')}<b>+</b>${box(b, '재료', 'b')}<b>=</b>${box(r, '결과', 'r')}<button data-f="go" class="big" ${r ? '' : 'disabled'}>강화${r ? `<br>성공 ${ch}%` : ''}</button>`);
    $('binfo').textContent = tx(!a ? '강화할 무기나 유틸을 고르세요. 배에 단 부품을 눌러도 됩니다.'.replace('배에', this.ship ? '배에' : '기지에') : !b ? (L.length ? (isGun(a.k) ? '재료로 쓸 무기를 고르세요. 재료의 속성에 따라 성능과 모습이 달라집니다.' : '같은 유틸을 재료로 고르세요.') : '재료로 쓸 부품이 없습니다. 상자와 상점에서 더 모으세요.') : `${isGun(a.k) ? `${EL[PARTS[a.k].el].name} + ${EL[PARTS[b.k].el].name} = ${comboOf(r.k, r.mx)}. ${EL[PARTS[b.k].el].d}. ` : ''}${f1 > f0 ? `${f1}칸을 차지하게 됩니다. ` : ''}${ch < 100 ? '실패하면 재료만 사라집니다.' : '반드시 성공합니다.'}`);
    this.tray(L.map((q) => `<button class="pt" data-r='${JSON.stringify(q.on ? { x: q.x, y: q.y, z: q.z } : { k: q.k, lv: q.lv, mx: q.mx })}' aria-pressed="${id(q) === id(B.b)}" style="--c:${isGun(q.k) ? EL[PARTS[q.k].el].c : LV_COLORS[q.lv - 1]}"><img src="${this.img(q.k, q.lv, q.mx)}" alt="">${partName(q.k, 1, q.mx)}<sup>${q.on ? '장착' : q.n}</sup>${q.lv > 1 ? `<i class="lv">${q.lv}</i>` : ''}</button>`).join(''));
  }
  // 스킬: 단 무기의 필살기와 단 유틸의 돌진 가운데 하나씩 고른다
  skillTray() {
    const me = this.me, on = [...new Set(me.parts.map((q) => q[3]))], L = [...on.filter((k) => ULTS[k]).map((k) => ['ult', k, ULTS[k], k === me.sk]), ...on.filter((k) => DASHES[k]).map((k) => ['dash', k, DASHES[k], k === me.dk])];
    $('binfo').textContent = tx('필살기는 단 무기에서, 돌진은 단 유틸에서 하나씩 고릅니다.'); this.tray(L.map(([s, k, d, sel]) => `<button class="sk" data-sk="${s}" data-k="${k}" aria-pressed="${sel}"><img src="${this.th[k]}" alt=""><b>${s === 'ult' ? '필살기' : '돌진'}: ${d.name}</b><small>${d.d}</small></button>`).join('') || '<p>단 무기나 유틸이 없습니다.</p>');
  }
}
