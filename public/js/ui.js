// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// HUD와 창(가방·제작·상점·건물). 상태는 서버가 준 me 만 믿고 다시 그린다.
import {
  CLASSES, ITEMS, RECIPES, SHOP, TIERS, TIER_COLORS, OPTIONS, BUILDS, PLAYER_COLORS, WEAPON_ATK, ARMOR_DEF, ARMOR_HP, CORE_COST, RULES,
  gearName, gearPower, gearSell, dismantle, enhCost, enhChance, fuseCost, gachaPrice, coreUpCost, buildUpCost, maxTowers,
} from '../shared/data.js';
import { icon, gearIcon, heroSprite, url } from './sprites.js';
import { sfx } from './audio.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const img = (k) => `<img alt="" src="${url(icon(k))}">`;
const gimg = (g) => `<img alt="" src="${url(gearIcon(g.s, g.c, g.t))}">`;
export const heroImg = (cls, pid = 0, t = 1) => url(heroSprite(cls, pid, t, Math.PI / 2, 0));
const nameOf = (k) => (k === 'gold' ? '골드' : ITEMS[k].name);

export class UI {
  constructor(send) { this.send = send; this.me = null; this.tab = null; this.sel = null; this.snap = null; this.panelKey = ''; this.build = null; this.wire(); }
  cmd(m) { this.send({ t: 'cmd', ...m }); }

  wire() {
    document.querySelectorAll('[data-i]').forEach((e) => { e.src = url(icon(e.dataset.i)); });
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const { act, id, k, n } = b.dataset;
      sfx('ui');
      const A = {
        close: () => this.close(), tab: () => this.open(k), sel: () => { this.sel = +id; this.draw(); },
        equip: () => this.cmd({ c: 'equip', id: +id }), enh: () => this.cmd({ c: 'enh', id: +id }), dis: () => this.cmd({ c: 'dis', id: +id }), fuse: () => this.cmd({ c: 'fuse', a: +id, b: +n }),
        sellg: () => this.cmd({ c: 'sell', id: +id }), sell: () => this.cmd({ c: 'sell', k, n: +n }), buy: () => this.cmd({ c: 'buy', k, n: +n || 1 }), craft: () => this.cmd({ c: 'craft', k }),
        pot: () => this.cmd({ c: 'pot', k }), recall: () => { this.cmd({ c: 'recall' }); this.close(); }, place: () => { this.close(); this.setBuild(k); },
        bup: () => this.cmd({ c: 'bup', id: +id }), brep: () => this.cmd({ c: 'brep', id: +id }), bdel: () => { this.cmd({ c: 'bdel', id: +id }); this.close(); },
      };
      A[act]?.();
    });
    $('bbar').addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) this.setBuild(b.dataset.b === 'x' ? null : b.dataset.b); });
    $('quick').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-q]'); if (b) { e.preventDefault(); this.quick(b.dataset.q); } });
  }
  quick(q) { if (+q < 3) this.cmd({ c: 'skill', i: +q }); else if (q === 'recall') this.cmd({ c: 'recall' }); else this.cmd({ c: 'pot', k: q }); }

  start(names, you) {
    this.names = names; this.you = you; this.me = null; this.sel = null; this.close(); this.setBuild(null); $('feed').textContent = ''; $('quick').textContent = '';
  }

  // ---------- 매 스냅샷 ----------
  update(s) {
    this.snap = s;
    if (s.S) { this.score = s.S; this.drawScore(); }
    if (s.me) { const lv = this.me?.lv; this.me = s.me; if (lv !== s.me.lv || !$('quick').children.length) this.drawQuick(); $('gold').textContent = `골드 ${s.me.gold.toLocaleString()}`; if (this.tab) this.draw(); if (this.building) this.drawBuild(); }
    const me = this.me;
    if (!me) return;
    const set = (c, v, m, t) => { const e = document.querySelector(`#status .${c}`); e.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, v / m))})`; if (t) e.lastChild.textContent = `${v} / ${m}`; };
    set('hp', s.my.hp, me.st.hp, 1); set('mp', s.my.mp, me.st.mp, 1); set('xp', me.xp, me.need);
    $('who').textContent = `Lv.${me.lv} ${CLASSES[me.cls].name}`;
    const w = $('wave'), raid = s.ph === 'raid';
    w.className = raid ? 'raid' : ''; w.firstChild.textContent = `웨이브 ${s.w} · ${raid ? '습격 중' : '정비 시간'}`; w.lastChild.textContent = `${Math.floor(Math.max(0, s.left) / 60)}:${String(Math.max(0, s.left) % 60).padStart(2, '0')}`;
    for (const b of $('quick').children) {
      const q = b.dataset.q, sk = +q < 3 ? CLASSES[me.cls].skills[q] : null, cd = sk ? s.my.cd[q] : q === 'recall' ? 0 : s.my.pot, max = sk ? sk.cd : 4;
      b.querySelector('s').style.height = `${Math.min(100, (cd / max) * 100)}%`; b.querySelector('u').textContent = cd > 0 ? Math.ceil(cd) : '';
      b.classList.toggle('off', sk ? me.lv < sk.lv || s.my.mp < sk.mp : !me.items[q]);
      if (!sk) b.querySelector('em').textContent = me.items[q] || 0;
    }
    const d = $('dead');
    d.hidden = s.my.st !== 'dead'; if (!d.hidden) d.textContent = `쓰러졌습니다. ${s.my.rs}초 뒤 거점에서 부활`;
  }
  drawScore() {
    const out = this.score[this.you]?.st === 'out';
    $('score').innerHTML = this.score.map((p) => `<li class="${p.st === 'out' ? 'out' : ''}" style="--c:${PLAYER_COLORS[p.id]}"><span>${esc(p.name)}${p.id === this.you ? ' (나)' : p.bot ? ' AI' : ''} Lv.${p.lv}</span>${out && p.st !== 'out' ? `<button data-w="${p.id}">관전</button>` : `<b>${p.st === 'out' ? '탈락' : p.c ? `거점 ${p.c[3]}%` : '거점 없음'}</b>`}</li>`).join('');
    for (const b of $('score').querySelectorAll('[data-w]')) b.onpointerdown = () => this.cmd({ c: 'watch', id: +b.dataset.w });
  }
  drawQuick() {
    const me = this.me, f = $('face').getContext('2d'); f.clearRect(0, 0, 22, 22); f.drawImage(heroSprite(me.cls, me.id, me.a?.t || 1, Math.PI / 2, 0), -2, -4);
    $('quick').innerHTML = [...CLASSES[me.cls].skills.map((s, i) => [i, `${me.cls}${i}`, i + 1, `${s.name} (Lv.${s.lv}, MP ${s.mp}): ${s.desc}`]), ['hp', 'hp', 'Q', 'HP 물약'], ['mp', 'mp', 'E', 'MP 물약'], ['recall', 'recall', 'T', '귀환석: 거점으로 이동']]
      .map(([q, ic, key, t]) => `<button class="slot" data-q="${q}" title="${t}" aria-label="${t}">${img(ic)}<s></s><u></u><kbd>${key}</kbd><em></em></button>`).join('');
  }

  feed(text, c = '', big = false) {
    const f = $('feed'), li = document.createElement('li'); li.textContent = text; li.className = c; f.append(li);
    while (f.children.length > 6) f.firstChild.remove();
    setTimeout(() => li.remove(), 6000);
    if (big) { const b = $('banner'); b.textContent = text; b.className = c; void b.offsetWidth; b.classList.add('on'); }
  }
  event(e) {
    if (e.e === 'msg') this.feed(e.text, e.c, /습격 시작|습격 종료|파괴되었|탈락|생존자|거점 완성|게임 오버/.test(e.text));
    else if (e.e === 'get') { this.feed(`+ ${e.gold ? `${e.gold} 골드` : e.g ? `[${TIERS[e.g.t]}] ${gearName(e.g)}` : `${nameOf(e.k)} ${e.n}`}`, e.g && e.g.t > 2 ? 'warn' : ''); sfx(e.gold ? 'gold' : e.g ? 'gear' : 'item'); }
    else if (e.e === 'forge') { this.feed(e.text, e.ok ? 'good' : 'bad'); sfx(e.ok ? 'forge' : 'fail'); }
  }

  // ---------- 건설 모드 ----------
  setBuild(k) {
    const me = this.me;
    if (k === undefined || k === '') k = me && !me.core ? 'core' : Object.keys(me?.items || {}).find((i) => ITEMS[i].build) || null;
    this.building = k !== null; this.build = k;
    $('bbar').hidden = !this.building; if (this.building) this.drawBuild();
  }
  openBuild() { if (this.building) return this.setBuild(null); const me = this.me; if (!me) return; this.setBuild(''); if (!this.build) { this.building = false; $('bbar').hidden = true; this.feed('지을 것이 없습니다. 가방의 제작 탭이나 상점에서 구하세요', 'bad'); } }
  drawBuild() {
    const me = this.me, L = me.core ? Object.keys(ITEMS).filter((k) => ITEMS[k].build && me.items[k]) : ['core'];
    if (!L.includes(this.build)) { if (!L.length) return this.setBuild(null); this.build = L[0]; }
    const k = this.build, help = k === 'core' ? `거점 코어 ${me.free ? '(첫 설치 무료)' : `(${Object.entries(CORE_COST).map(([a, b]) => `${nameOf(a)} ${b}`).join(', ')})`} — 폐허 안쪽이 방어에 유리합니다` : `${ITEMS[k].name} — ${ITEMS[k].desc}${BUILDS[k].tower ? ` · 포탑 ${me.towers}/${maxTowers(me.core)}` : ''}`;
    $('bbar').innerHTML = `<p>${help}. 공격 버튼이나 클릭으로 설치</p>${L.map((i) => `<button class="slot ${i === k ? 'sel' : ''}" data-b="${i}" aria-label="${BUILDS[i].name}">${img(i)}<em>${i === 'core' ? '' : me.items[i]}</em></button>`).join('')}<button data-b="x">끝내기</button>`;
  }

  // ---------- 창 ----------
  open(tab, extra) { if (!this.me || this.snap?.my.st === 'out') return; this.setBuild(null); this.tab = tab; if (extra !== undefined) this.bid = extra; this.near = tab === 'shop' || (this.near && tab !== 'bld'); $('panel').hidden = false; this.draw(); $('panel').querySelector('.body').scrollTop = 0; }
  toggle(tab) { if (this.tab) this.close(); else this.open(tab); }
  close() { this.tab = null; this.near = false; $('panel').hidden = true; }

  draw() {
    const P = $('panel'), tabs = this.tab === 'bld' ? [['bld', '건물']] : [['bag', '가방'], ['craft', '제작'], ...(this.near ? [['shop', '상점']] : [])];
    P.querySelector('nav').innerHTML = tabs.map(([k, n]) => `<button data-act="tab" data-k="${k}" aria-selected="${k === this.tab}">${n}</button>`).join('');
    P.querySelector('.body').innerHTML = this[`v_${this.tab}`]();
  }
  cost(need) { const me = this.me; return Object.entries(need).map(([k, n]) => { const h = k === 'gold' ? me.gold : me.items[k] || 0; return `<span class="${h < n ? 'lack' : ''}">${nameOf(k)} ${h}/${n}</span>`; }).join(' · '); }
  can(need) { return Object.entries(need).every(([k, n]) => (k === 'gold' ? this.me.gold : this.me.items[k] || 0) >= n); }
  desc(g) {
    const m = 1 + 0.13 * g.p;
    return [g.s === 'w' ? `공격력 +${Math.round(WEAPON_ATK[g.t] * m)}` : `방어력 +${Math.round(ARMOR_DEF[g.t] * m)}, 최대 HP +${Math.round(ARMOR_HP[g.t] * m)}`, ...g.o.map(([k, v]) => `${OPTIONS[k][0]} +${v}${OPTIONS[k][1]}`)].join('<br>');
  }

  v_bag() {
    const me = this.me, all = [me.w, me.a, ...me.gear].filter(Boolean), s = all.find((g) => g.id === this.sel) || all[0], st = me.st;
    const eq = (g, n) => (g ? `<button class="it eq" data-act="sel" data-id="${g.id}" style="--c:${TIER_COLORS[g.t]}" aria-pressed="${g === s}">${gimg(g)}<span>${n}<br><b style="color:${TIER_COLORS[g.t]}">${gearName(g)}</b></span></button>` : `<div class="note">${n} 없음</div>`);
    let card = '';
    if (s) {
      const worn = s === me.w || s === me.a, cur = s.s === 'w' ? me.w : me.a, d = Math.round(gearPower(s) - (cur ? gearPower(cur) : 0)), ec = enhCost(s.p);
      const mate = me.gear.filter((g) => g !== s && g.s === s.s && g.t === s.t).sort((a, b) => gearPower(a) - gearPower(b))[0], wrong = s.s === 'w' && s.c !== me.cls;
      card = `<div class="card"><b style="color:${TIER_COLORS[s.t]}">[${TIERS[s.t]}] ${gearName(s)}</b><br>${s.s === 'w' ? `${CLASSES[s.c].name} 무기` : '공용 방어구'}${worn ? ' · 착용 중' : wrong ? ' · 내 직업은 착용 불가' : ` · 현재 장비 대비 ${d >= 0 ? '+' : ''}${d}`}<br>${this.desc(s)}
        ${worn || wrong ? '' : `<button class="big" data-act="equip" data-id="${s.id}">장착</button>`}
        ${s.p < RULES.maxPlus ? `<button data-act="enh" data-id="${s.id}" ${this.can(ec) ? '' : 'disabled'}>강화 +${s.p + 1} (성공 ${Math.round(enhChance(s.p) * 100)}%)<br>${this.cost(ec)}</button>` : ''}
        ${s.t < 5 ? (mate ? `<button data-act="fuse" data-id="${s.id}" data-n="${mate.id}" ${me.gold >= fuseCost(s.t) ? '' : 'disabled'}>${gearName(mate)}와 합성 → ${TIERS[s.t + 1]}<br>${this.cost({ gold: fuseCost(s.t) })}</button>` : `<p class="note">합성: ${TIERS[s.t]} ${s.s === 'w' ? '무기' : '방어구'}가 하나 더 있으면 ${TIERS[s.t + 1]} 등급이 됩니다</p>`) : ''}
        ${worn ? '' : `<button data-act="dis" data-id="${s.id}">분해 → ${Object.entries(dismantle(s)).map(([k, n]) => `${nameOf(k)} ${n}`).join(', ')}</button>${this.near ? `<button data-act="sellg" data-id="${s.id}">판매 → ${gearSell(s)} 골드</button>` : ''}`}</div>`;
    }
    const use = { hp: 'pot', mp: 'pot', recall: 'recall' };
    return `<div class="cols"><div>${eq(me.w, '무기')}${eq(me.a, '방어구')}<h3>장비 ${me.gear.length}/${RULES.maxGear}</h3><div class="grid">${me.gear.map((g) => `<button class="it ${g.s === 'w' && g.c !== me.cls ? 'no' : ''}" data-act="sel" data-id="${g.id}" title="${gearName(g)}" style="--c:${TIER_COLORS[g.t]}" aria-pressed="${g === s}">${gimg(g)}${g.p ? `<em>+${g.p}</em>` : ''}${(g.s === 'a' || g.c === me.cls) && gearPower(g) > gearPower((g.s === 'w' ? me.w : me.a) || { s: g.s, t: 0, p: 0, o: [] }) ? '<small>UP</small>' : ''}</button>`).join('') || '<span class="note" style="grid-column:1/-1">상자와 몬스터에게서 장비를 얻으세요</span>'}</div>
      <h3>소지품</h3><div class="grid">${Object.entries(me.items).map(([k, n]) => `<button class="it" ${use[k] ? `data-act="${use[k]}" data-k="${k}"` : ITEMS[k].build ? `data-act="place" data-k="${k}"` : 'data-act="none"'} title="${ITEMS[k].name}: ${ITEMS[k].desc}">${img(k)}<em>${n}</em></button>`).join('')}</div></div>
      <div>${card}<div class="stats"><span>공격 ${st.atk}</span><span>방어 ${st.def}</span><span>이동 ${st.spd}</span><span>치명 ${st.crit}%</span><span>흡혈 ${st.ls}%</span><span>처치 ${me.kills}</span></div></div></div>`;
  }
  v_craft() { return `<div class="list">${RECIPES.map((r) => `<div>${img(r.out)}<span><b>${ITEMS[r.out].name}${r.n > 1 ? ` x${r.n}` : ''}</b> 보유 ${this.me.items[r.out] || 0}<br>${ITEMS[r.out].desc}<br>${this.cost(r.need)}</span><button data-act="craft" data-k="${r.out}" ${this.can(r.need) ? '' : 'disabled'}>제작</button></div>`).join('')}</div>`; }
  v_shop() {
    const me = this.me, g = me.gold, gp = gachaPrice(this.snap.w);
    return `<h3>구매 · 보유 ${g} 골드</h3><div class="list">${[['gw', '무기 뽑기', '고급 이상, 내 직업 무기'], ['ga', '방어구 뽑기', '고급 이상 방어구']].map(([k, n, d]) => `<div><img alt="" src="${url(gearIcon(k[1], me.cls, 5))}"><span><b>${n}</b><br>${d}</span><button data-act="buy" data-k="${k}" ${g >= gp ? '' : 'disabled'}>${gp}G</button></div>`).join('')}${SHOP.map((k) => `<div>${img(k)}<span><b>${ITEMS[k].name}</b> 보유 ${me.items[k] || 0}<br>${ITEMS[k].desc}</span><button data-act="buy" data-k="${k}" ${g >= ITEMS[k].buy ? '' : 'disabled'}>${ITEMS[k].buy}G</button></div>`).join('')}</div>
      <h3>판매 (장비는 가방 탭에서)</h3><div class="list">${Object.entries(me.items).map(([k, n]) => `<div>${img(k)}<span><b>${ITEMS[k].name}</b> ${n}개</span><button data-act="sell" data-k="${k}" data-n="1">+${ITEMS[k].sell}G</button></div>`).join('') || '<p class="note">팔 물건이 없습니다</p>'}</div>`;
  }
  v_bld() {
    const b = this.snap.B.find((q) => q[0] === this.bid);
    if (!b) return '<p>건물이 사라졌습니다</p>';
    const [id, k, , , , lv, hp, mhp] = b, up = k === 'core' ? coreUpCost(lv) : buildUpCost(k, lv);
    return `<div class="card"><b>${BUILDS[k].name} Lv.${lv}</b><br>내구도 ${hp} / ${mhp}${k === 'core' ? `<br>포탑 ${this.me.towers}/${maxTowers(lv)} · 강화하면 범위와 포탑 수, 포탑 공격력이 늘어납니다` : ''}
      ${lv < 5 && k !== 'trap' ? `<button class="big" data-act="bup" data-id="${id}" ${this.can(up) ? '' : 'disabled'}>Lv.${lv + 1}로 강화</button><p class="note">${this.cost(up)}</p>` : ''}
      <button data-act="brep" data-id="${id}" ${hp < mhp && this.can({ stone: 2 }) ? '' : 'disabled'}>수리 50% (돌 2)</button>${k === 'core' ? '' : `<button data-act="bdel" data-id="${id}">철거${hp > mhp * 0.6 ? '하고 회수' : ''}</button>`}</div>`;
  }
}
