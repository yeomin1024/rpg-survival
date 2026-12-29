// VERSION: v8.0.0 — 2026-12-29 — 성장 5단계, 발사체(stepShots)와 히트스캔, 부스터 게이지, 무작위 무기 지급, 장벽 피해 감소, 단계별 꾸러미, 직업·필살기 삭제
// 게임 규칙 엔진. 화면·통신을 모르며 서버와 브라우저(혼자 하기)가 같은 코드를 돌린다. 모든 난수는 시드에서 나온다.
import { TICK, RULES, PARTS, WEAPONS, UTILS, PART_KEYS, RELICS, upgradeAt, ITEMS, ITEM_KEYS, BOXES, OBJS, BUNDLE, SAFE, LOUNGE, partCost, itemCost, offPrice, MOBS, MOB_KEYS, PICKUPS, DIFF, need, mobHpMul, mobAtkMul, mobTotal, speedAt, rangeAt, sizeAt, boostUse, boostMul, bodyGain, wd, isFrame, lvMul, partHp, josa,
  ST, stageOf, REFILL, FUSE, fuseGold, giftsAt, massCap, effCap, START_GUNS, gradeShots, gradeSpeed, gunRange, direct, LOOKS, lookAt } from './data.js';
import { key, whyNot, whyNotCore, linked, loose, autoSpot, baseOf, bodyOf, bodyN, bodyName, inBody, cellsOf, coreOf, coverOf, coverCut, occOf, sector } from './build.js';
import { think } from './bot.js';
import { log } from './log.js';

const TAU = Math.PI * 2, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const mulberry = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const CELL = 4, GN = (RULES.half * 2) / CELL, gi = (i) => ((i % GN) + GN) % GN, ck = (x, z) => gi(Math.floor(x / CELL)) * GN + gi(Math.floor(z / CELL));   // 격자도 양쪽 끝이 이어진다

export class Game {
  constructor(slots, { seed = (Math.random() * 1e9) | 0, difficulty = 'normal' } = {}) {
    this.seed = seed; this.R = mulberry(seed); this.diff = DIFF[difficulty] ? difficulty : 'normal'; this.D = DIFF[this.diff];
    this.time = 0; this.tick = 0; this.nid = 1; this.king = null; this.kingT = RULES.kingAt; this.kingN = 0;
    this.mobs = []; this.drops = []; this.later = []; this.events = []; this.objs = []; this.haz = []; this.shots = []; this.grid = Array.from({ length: GN * GN }, () => []); this.used = [];
    const N = Math.min(slots.length, RULES.maxPlayers), c = RULES.half * 0.72, at = Array.from({ length: N }, (_, i) => { const a = ((i + 0.5) / N) * TAU; return [r1(Math.sin(a) * c), r1(Math.cos(a) * c)]; });   // 원 둘레에 고르게
    this.players = slots.slice(0, RULES.maxPlayers).map((s, i) => this.addPlayer(i, s, at[i]));
    this.fillMap(true); for (let i = 0; i < 20; i++) this.spawn();
    log.info('INIT', { event: 'game_start', seed, difficulty: this.diff, players: this.players.map((p) => `${p.name}${p.bot ? '/AI' : ''}`).join(',') });
  }

  // ───────────── 유저와 차량
  addPlayer(id, s, [x, z]) {
    const p = { id, name: s.name, bot: !!s.bot, state: 'alive', zone: 0, x, z, a: Math.atan2(-x, -z), vx: 0, vz: 0, inp: { mx: 0, mz: 0 },
      parts: new Map(), inv: {}, relics: {}, items: { safe: 1, mine: 1 }, auto: true, build: false, gold: 60, xp: 0, n: 0, ups: 0, foot: false, jy: 0, jv: 0, safe: false, warp: 0, pvpT: -99, boxN: [0, 0], loungeT: 0, stock: [],
      shield: 0, hurtT: -99, boost: 0, bg: 100, bgT: -99, out: false, armT: 0, fixQ: [], pol: {}, safeCd: -99, slay: [], mark: 0, hits: 0, hitsT: 0, ko: 0, koT: 0, koBest: 0, kills: 0, pk: 0, cleared: 0, dealt: 0, crowns: 0, born: this.time, diedT: 0, lost: 0, layT: 5, last: null, lastT: -99, focus: null,
      ver: 0, dirty: true, seen: {}, ai: {}, watch: id };
    p.parts.body = 0; p.parts.set(key(0, 1, 0), { x: 0, y: 1, z: 0, k: 'core', lv: 1, hp: 1 });
    for (const [k, a, b, c] of baseOf(p.parts)) p.parts.set(key(a, b, c), { x: a, y: b, z: c, k, lv: 1, hp: 1 });
    this.recalc(p);
    this.giveGuns(p, 1);
    for (const q of p.parts.values()) q.hp = q.mhp;
    p.shield = p.st.shield;
    return p;
  }
  st5(p) { return stageOf(p.n + 1); }                                   // 성장 단계 0~4
  // 무작위 무기 RULES.guns 개를 무게와 상관없이 바로 단다. 근거리와 원거리가 하나 이상씩 들어간다
  giveGuns(p, lv) {
    const L = [...START_GUNS], got = [], pick = (f) => { const C = L.filter(f), k = C[Math.floor(this.R() * C.length)]; L.splice(L.indexOf(k), 1); got.push(k); };
    pick((k) => PARTS[k].mel); pick((k) => !PARTS[k].mel); while (got.length < RULES.guns) pick(() => true);
    for (const k of got) { const c = autoSpot(p.parts, k); if (c) { p.parts.set(key(...c), { x: c[0], y: c[1], z: c[2], k, lv, hp: 1 }); this.recalc(p); } else this.stockUp(p, k, lv, 1); }
    log.info('PICK', { event: 'guns_given', player: p.name, guns: got.join(','), lv, level: p.n + 1, time: this.time }); return got;
  }
  // 무기가 모두 부서졌으면 잠시 뒤 다시 받는다. 보관함에 무기가 있으면 그것부터 단다
  checkGuns(p) { if (p.state !== 'alive' || p.guns.length || p.armT > 0) return; p.armT = RULES.rearm; this.msg(p, `무기를 모두 잃었습니다. ${RULES.rearm}초 뒤 새 무기를 받습니다`, 'warn'); }
  rearm(p) {
    p.armT = 0; if (p.guns.length) return; const inv = () => Object.keys(p.inv).filter((h) => PARTS[h.split(':')[0]].dmg);
    if (inv().length && !p.auto) { this.msg(p, '보관함에 있는 무기를 달아 주세요', 'warn'); return; }
    for (const h of inv()) { const [k, lv] = h.split(':'); if (this.mount(p, k, +lv)) this.stockUp(p, k, +lv, -1); } if (p.guns.length) return;
    const L = this.giveGuns(p, ST.gunLv[this.st5(p)]); this.fx('level', p.x, p.z); this.msg(p, `새 무기 ${L.length}개: ${L.map((k) => PARTS[k].name).join(', ')}`, 'big');
  }
  // 난이도 기준: 유저마다 '이번 생에서 살아남은 분'. 다시 시작한 유저 곁에는 약한 몬스터가 나온다
  age(p) { return ((p.state === 'alive' ? this.time : p.diedT) - p.born) / 60; }
  eff(p) { return Math.min(this.age(p), effCap(p.n + 1)); }             // 몬스터 세기(분): 오래 버텨도 레벨별 상한을 넘지 않는다
  minAt(x, z) { let b = null, bd = 1e9; for (const p of this.players) if (p.state === 'alive') { if (p.zone) continue; const d = Math.hypot(wd(p.x - x), wd(p.z - z)); if (d < bd) { bd = d; b = p; } } return b ? this.eff(b) : 0; }
  // 처음부터 다시: 같은 세계의 안전한 빈자리에서 레벨 1 기본 기지로. o 로 이름을 바꿔 자리를 넘겨받을 수 있다
  respawn(id, o = {}) {
    const p = this.players[id]; if (!p || (p.state === 'alive' && !o.force)) return false;
    let x, z, n = 0; const lim = RULES.half, far = (L, r) => L.every((q) => Math.hypot(wd(q.x - x), wd(q.z - z)) > r);
    do { x = r1((this.R() * 2 - 1) * lim); z = r1((this.R() * 2 - 1) * lim); } while (++n < 80 && (Math.hypot(x, z) < 30 || !far(this.objs, 14) || !far(this.players.filter((q) => q !== p && q.state === 'alive' && !q.zone), n < 50 ? 60 : 35) || (this.king && !far([this.king], 60))));
    for (const m of this.mobs) if (!m.zone && m.k !== 'king' && !m.bundle && Math.hypot(wd(m.x - x), wd(m.z - z)) < 40) m.dead = true;     // 이전 세기의 무리를 비워 새 기지에 맞는 무리가 들어오게 한다
    const lives = (p.lives || 0) + 1, ver = p.ver, f = this.addPlayer(id, { name: o.name || p.name, bot: o.bot ?? p.bot }, [x, z]);
    Object.assign(p, f, { ver: ver + f.ver + 1, lives, dirty: true }); if (this.king?.dm) this.king.dm[id] = 0;
    for (const q of this.players) q.dirty = true;
    log.info('WORLD', { event: 'respawn', player: p.name, bot: p.bot, lives, x, z, time: this.time }); return true;
  }
  rel(p, k) { return (p.relics[k] || 0) * (RELICS[k]?.v || 0); }

  // 조립이 바뀔 때만 부른다: 떨어진 부품 분리, 무게·출력·무기 목록 재계산
  recalc(p) {
    this.collapse(p);
    const [ha, hb] = bodyOf(p.parts); p.sc = sizeAt(p.n);
    let mass = bodyN(p.parts) * 0.6, load = 0, W = 0, val = 0, heart = 1;
    const st = { size: p.sc, range: rangeAt(p.n), crit: 0.05 + this.rel(p, 'crit'), armor: this.rel(p, 'armor'), vamp: this.rel(p, 'mend'), coin: 1 + this.rel(p, 'luck'), lay: 0, acc: 1, rate: 1 + this.rel(p, 'rate'), dmg: 1 + this.rel(p, 'dmg'), area: 1 + this.rel(p, 'area'), ram: 1 + this.rel(p, 'ram'), shield: 0, repair: 0, magnet: 3.2, boost: 0, gain: 1, pspd: 1 + this.rel(p, 'pspd'), proj: Math.min(RULES.maxProj, this.rel(p, 'proj')) };
    const hull = 1 + this.rel(p, 'hull'), b = { x0: -ha, x1: ha, z0: -hb, z1: hb, y1: 1 };
    p.guns = []; p.regs = []; const all = [...p.parts.values()]; for (const q of all) if (q.k === 'heart') heart += PARTS.heart.v * (1 + (q.lv - 1) * 0.7);
    for (const q of all) {
      const d = PARTS[q.k], m = partHp(q.k, q.lv) * hull * (q.k === 'core' ? heart : 1);
      if (q.mhp && q.mhp !== m) q.hp *= m / q.mhp; else if (!q.mhp) { q.hp = m * (q.hp ?? 1); if (d.type !== 'lift') p.lost = Math.max(0, p.lost - m); }
      q.mhp = m; mass += d.m; if (q.k === 'regrow') p.regs.push(q);
      b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.z0 = Math.min(b.z0, q.z); b.z1 = Math.max(b.z1, q.z); b.y1 = Math.max(b.y1, q.y);
      if (d.type === 'lift') { load += d.load; W++; }
      else if (d.type === 'util') {
        const v = d.v * (1 + (q.lv - 1) * 0.7); val += 6 * lvMul(q.lv) ** 0.8;
        if (q.k === 'engine') { load += v; st.acc += 0.15 * q.lv; } else if (q.k === 'radar') st.crit += v; else if (q.k === 'lens') st.dmg += v; else if (q.k === 'plate') st.armor += v; else if (q.k === 'vamp') st.vamp += v; else if (q.k === 'mint') st.coin += v; else if (q.k === 'layer') st.lay += v; else if (q.k === 'battery') { st.rate += v; st.gain += 0.15 * q.lv; }
        else if (q.k === 'repair') st.repair += v; else if (q.k === 'shield') st.shield += v; else if (q.k === 'magnet') st.magnet += v; else if (q.k === 'booster') st.boost += v;
      } else if (d.type === 'weapon') {
        if (q.k === 'ram') st.ram += 0.6 * (1 + (q.lv - 1) * 0.6); else p.guns.push(q);
      } else val += d.hp / 120;
    }
    for (const q of p.guns) {
      let crew = 0, evo = false; const d = PARTS[q.k];
      for (const u of all) if (PARTS[u.k].type === 'util' && Math.max(Math.abs(wd(u.x - q.x)), Math.abs(u.y - q.y), Math.abs(wd(u.z - q.z))) === 1) {
        if (u.k === 'crew') crew += PARTS.crew.v * (1 + (u.lv - 1) * 0.5);
        if (u.k === d.evo && q.lv >= 3) evo = true;
      }
      if (evo && !q.evo && p.ver) { this.msg(p, `${josa(d.name, '이', '가')} ${d.evoName}(으)로 각성했습니다!`.replace('(으)로', josa(d.evoName, '으로', '로').slice(d.evoName.length)), 'big'); log.info('BUILD', { event: 'evolve', player: p.name, part: q.k, lv: q.lv }); }
      q.cov = coverOf(p.parts, q); q.occ = occOf(p.parts, q);
      q.evo = evo; q.rate = Math.min(1 + crew, 2) * (evo ? 1.35 : 1); q.cd ??= this.R() * d.cd;
      val += 20 * lvMul(q.lv) * q.rate * (evo ? 1.5 : 1);
    }
    const over = W ? Math.max(0, mass / load - 1) : 0;
    st.mass = mass; st.load = load; st.over = over;
    st.top = W ? speedAt(p.n) / (1 + over * 1.5) : 2.5;               // 속도는 레벨로 고정. 무게 초과만 벌점
    st.turn = clamp(6 * Math.sqrt(20 / mass), 2.4, 6);
    p.st = st; p.b = b; p.rad = (Math.max(-b.x0, b.x1, -b.z0, b.z1) + 0.5) * p.sc; p.power = Math.round(val * st.dmg * st.rate);
    p.shield = Math.min(p.shield, st.shield); p.ver++; p.dirty = true;
  }
  // 기지 안의 칸 좌표 ↔ 맵 좌표. 레벨에 따라 커진 크기(p.sc)를 함께 적용한다
  world(p, x, z) { const s = Math.sin(p.a) * p.sc, c = Math.cos(p.a) * p.sc; return [p.x + c * x + s * z, p.z - s * x + c * z]; }
  local(p, x, z) { const s = Math.sin(p.a) / p.sc, c = Math.cos(p.a) / p.sc, a = wd(x - p.x), b = wd(z - p.z); return [c * a - s * b, s * a + c * b]; }
  edge(p, x, z) { const [a, b] = this.local(p, x, z), B = p.b; return Math.hypot(Math.max(B.x0 - 0.5 - a, 0, a - B.x1 - 0.5), Math.max(B.z0 - 0.5 - b, 0, b - B.z1 - 0.5)) * p.sc; }
  core(p) { return p.co && p.parts.get(key(p.co.x, p.co.y, p.co.z)) === p.co ? p.co : (p.co = coreOf(p.parts) || p.co); }
  // 코어와 연결이 끊긴 부분은 무너져 땅에 떨어진다. 상대는 바로, 본인은 dropLock 초 뒤에 주울 수 있다
  collapse(p) {
    const L = linked(p.parts); let n = 0;
    for (const q of L.off) {
      p.parts.delete(key(q.x, q.y, q.z)); n++; if (!p.foot) p.lost += q.mhp || 0;
      if (p.foot) { this.stockUp(p, q.k, q.lv, q.f || 1); continue; }
      const [wx, wz] = this.world(p, q.x, q.z);
      for (let i = 0; i < (q.f || 1); i++) this.drop({ t: 'part', k: q.k, lv: q.lv, own: p.id, lock: this.time + RULES.dropLock, lim: p.n + RULES.lootGap }, wx, wz, 1.4); this.fx('loose', wx, wz, { k: q.k, y: q.y, who: p.id });
    }
    if (!L.body) {                                            // 받침이 사라진 코어 덩어리는 본체 위로 내려앉는다
      const G = [...p.parts.values()].filter((q) => L.ok.has(key(q.x, q.y, q.z))); for (const q of G) p.parts.delete(key(q.x, q.y, q.z));
      const free = () => G.every((q) => q.y - 1 >= 0 && !p.parts.has(key(q.x, q.y - 1, q.z)) && !inBody(p.parts, q.x, q.y - 1, q.z));
      while (free()) for (const q of G) q.y--;
      for (const q of G) p.parts.set(key(q.x, q.y, q.z), q);
      const c = coreOf(p.parts); if (c && p.ver) this.msg(p, '코어를 받치던 블록이 무너져 본체 위로 내려앉았습니다', 'bad');
    }
    if (n && p.ver) { if (!p.foot) this.msg(p, `연결이 끊긴 부품 ${n}개가 무너졌습니다. ${RULES.dropLock}초 뒤 다시 주울 수 있습니다`, 'bad'); log.info('COMBAT', { event: 'collapse', player: p.name, parts: n, time: this.time }); }
  }
  // 본체를 c 칸 넓힌다. 새 칸에 있던 부품은 알맞은 자리로 옮기고, 자리가 없으면 보관함에 넣는다. 실제로 늘어난 칸 수를 돌려준다
  growBody(p, c = 1) {
    const n0 = bodyN(p.parts), n = Math.min(RULES.maxBody, n0 + c), back = []; p.parts.body = n - 9;
    for (const [x, z] of cellsOf(p.parts).slice(n0)) { const h = key(x, 0, z), q = p.parts.get(h); if (q) { p.parts.delete(h); back.push(q); } }
    for (const q of back) { const s = autoSpot(p.parts, q.k); if (s) { [q.x, q.y, q.z] = s; p.parts.set(key(...s), q); } else this.stockUp(p, q.k, q.lv, q.f || 1); }
    this.recalc(p); if (n > n0) log.info('BUILD', { event: 'body', player: p.name, cells: n, gained: n - n0, moved: back.length }); return n - n0;
  }

  // 부품 획득: 자동 장착이면 같은 등급과 합성하거나 알맞은 자리에 단다
  give(p, k, lv, n = 1) {
    for (let i = 0; i < n; i++) if (!(p.auto && this.mount(p, k, lv))) this.stockUp(p, k, lv, 1);
    p.dirty = true;
  }
  stockUp(p, k, lv, n) { const h = `${k}:${lv}`; p.inv[h] = (p.inv[h] || 0) + n; if (p.inv[h] <= 0) delete p.inv[h]; p.dirty = true; }
  canFuse(k, lv) { const t = PARTS[k].type; return lv < RULES.maxLv && (t === 'weapon' || t === 'util'); }
  mount(p, k, lv) {
    if (this.canFuse(k, lv)) {
      const q = [...p.parts.values()].find((u) => u.k === k && u.lv === lv);
      if (q) { const r = this.addCopy(p, q); if (r === true) return true; this.msg(p, `${r}. ${PARTS[k].name} 보관함에 보관`, 'info'); return false; }
    }
    // 바퀴가 버티는 무게를 넘으면 돈으로 바퀴부터 늘린다. 그래도 무거우면 보관함에 둔다
    const d = PARTS[k], cap = d.type === 'block' ? 0.95 : 1.1, top = massCap(p.n + 1);
    if (d.type !== 'lift') {
      if (p.st.mass + d.m > top) { this.msg(p, `레벨 ${p.n + 1}의 무게 한도 ${top}을 넘어 ${josa(d.name, '을', '를')} 보관함에 넣었습니다`, 'info'); return false; }
      for (let i = 0; i < 3 && p.st.mass + d.m > p.st.load * (cap - 0.1) && p.gold >= PARTS.hover.cost; i++) { const w = autoSpot(p.parts, 'hover'); if (!w) break; p.gold -= PARTS.hover.cost; p.parts.set(key(...w), { x: w[0], y: w[1], z: w[2], k: 'hover', lv: 1, hp: 0.8 }); this.recalc(p); }
      if (p.st.mass + d.m > p.st.load * cap) { this.msg(p, `${josa(d.name, '은', '는')} 무게 초과로 보관함에 넣었습니다. 바퀴를 늘리세요`, 'info'); return false; }
    }
    const s = autoSpot(p.parts, k); if (!s) return false;
    p.parts.set(key(...s), { x: s[0], y: s[1], z: s[2], k, lv, hp: 0.8 }); this.recalc(p); return true;
  }
  // 같은 부품 하나를 q 에 보탠다. 필요한 수(FUSE.n)가 모이면 돈을 내고 등급이 오른다. 안 되면 이유를 돌려준다. q.f = 지금까지 모인 수(자신 포함)
  addCopy(p, q) {
    const c = fuseGold(p.n + 1, q.lv), n = (q.f || 1) + 1; if (n < FUSE.n[q.lv]) { q.f = n; p.dirty = true; return true; }
    if (p.gold < c) return `합성에 돈 ${c}이 필요합니다`; p.gold -= c; q.f = 1; this.levelUp(p, q, c); return true;
  }
  levelUp(p, q, gold = 0) {
    q.lv++; q.mhp = 0; q.hp = 1;
    log.info('BUILD', { event: 'fuse', player: p.name, part: q.k, lv: q.lv, gold, level: p.n + 1 });
    // 같은 등급이 하나 더 달려 있으면 이어서 합친다
    if (p.auto && this.canFuse(q.k, q.lv)) { const lv = q.lv, o = [...p.parts.values()].find((u) => u !== q && u.k === q.k && u.lv === lv), n = o?.f || 1; if (o && (1 + n < FUSE.n[lv] || p.gold >= fuseGold(p.n + 1, lv))) { p.parts.delete(key(o.x, o.y, o.z)); for (let i = 0; i < n; i++) if (q.lv !== lv || this.addCopy(p, q) !== true) this.stockUp(p, q.k, lv, 1); if (q.lv !== lv) return; } }
    this.fx('level', p.x, p.z); this.recalc(p);
  }

  // F: 가까운 것을 쓴다 — 꾸러미, 안전구역 시설
  use(p) {
    if (p.foot) {
      const at = ([x, z], r) => Math.hypot(wd(p.x - LOUNGE.cx) - x, wd(p.z - z)) < r;
      if (at(LOUNGE.shop, 5.5)) { this.toMe(p, { e: 'open', k: 'shop' }); return true; }
      if (at(LOUNGE.pads[p.id], 6)) { this.toMe(p, { e: 'open', k: 'build' }); return true; }
      return '가까운 시설이 없습니다. 상점이나 정비대 앞에서 누르세요';
    }
    { const o = this.objs.find((q) => (q.t === 'mid' || q.t === 'boss') && this.edge(p, q.x, q.z) < 4); if (o) return this.openBundle(p, o); }
    return '가까운 꾸러미가 없습니다';
  }
  enterLounge(p) {
    p.back = [p.x, p.z]; p.warp = 0; p.focus = null; p.zone = SAFE; p.foot = true; p.safe = true; p.loungeT = RULES.loungeT; p.x = LOUNGE.cx; p.z = 0; p.a = 0; p.vx = p.vz = p.jy = p.jv = 0; p.boost = 0; p.stock = this.rollShop(p); p.dirty = true;
    this.fx('portal', p.x, p.z); log.info('WORLD', { event: 'lounge_enter', player: p.name, gold: p.gold, time: this.time }); return true;
  }
  leaveLounge(p) {
    // 떠났던 자리로 돌아간다. 그 자리에 상대나 함정이 있으면 조금씩 멀리 비켜 선다
    const [x0, z0] = p.back; let x = x0, z = z0; const busy = () => this.players.some((q) => q !== p && q.state === 'alive' && !q.zone && Math.hypot(wd(q.x - x), wd(q.z - z)) < 32) || this.objs.some((o) => Math.hypot(wd(o.x - x), wd(o.z - z)) < o.r + p.rad + 2);
    for (let n = 0; n < 40 && busy(); n++) { const b = this.R() * TAU, r = 10 + n * 3; x = wd(x0 + Math.sin(b) * r); z = wd(z0 + Math.cos(b) * r); }
    p.zone = 0; p.foot = p.safe = p.build = false; p.x = x; p.z = z; p.vx = p.vz = 0; p.dirty = true;
    this.fx('portal', p.x, p.z); log.info('WORLD', { event: 'lounge_leave', player: p.name, gold: p.gold, power: p.power, time: this.time }); return true;
  }
  rollShop(p) { const L = []; for (let i = 0; i < 40 && L.length < 5; i++) { const q = this.rollPart(p, L.length < 3 ? 'weapon' : 'util'); if (!L.some((o) => o.k === q.k)) L.push({ k: q.k, lv: q.lv }); } return L; }

  // ───────────── 맵 요소: 꾸러미·함정·설치물
  addObj(t, o = {}) {
    let { x, z } = o, n = 0; const lim = RULES.half;
    if (x === undefined) do { x = (this.R() * 2 - 1) * lim; z = (this.R() * 2 - 1) * lim; } while (++n < 40 && (this.objs.some((q) => Math.hypot(wd(q.x - x), wd(q.z - z)) < 9) || this.players.some((p) => Math.hypot(wd(p.x - x), wd(p.z - z)) < 16)));
    const q = { id: this.nid++, t, x: r1(wd(x)), z: r1(wd(z)), r: { mine: 5.5, lava: 4.5, tower: 8, safe: 8, turret: 15 }[t] || 2, own: -1, ttl: 1e9, cd: 2 + this.R() * 2, n: 0, ...(o.own === undefined ? {} : { own: o.own }), ...(o.ttl ? { ttl: o.ttl } : {}) };
    if (t === 'boss') q.k = o.k || ['ogre', 'gslime', 'lich'][Math.floor(this.R() * 3)]; if (t === 'mid' || t === 'boss') { q.g = o.g ?? this.bundleStage(t); if (t === 'mid') q.k = this.pickMob(ST.bMin[q.g]); }
    this.objs.push(q); return q;
  }
  // 새 꾸러미의 단계: 지금 유저들의 단계 분포(유저 수 × 2 + 1)에 견줘 가장 모자란 단계
  bundleStage(t) { const c = [1, 1, 1, 1, 1], h = [0, 0, 0, 0, 0]; for (const p of this.players || []) c[this.st5(p)] += 2; for (const v of this.objs) if (v.t === t) h[v.g]++; let b = 0; for (let i = 1; i < 5; i++) if (h[i] / c[i] < h[b] / c[b]) b = i; return b; }
  fillMap(first) { const c = {}; for (const o of this.objs) if (o.own < 0) c[o.t] = (c[o.t] || 0) + 1; for (const [t, n] of [['mid', RULES.mids], ['boss', RULES.bosses], ['mine', RULES.mines], ['lava', RULES.lavas], ['tower', RULES.towers]]) for (let i = c[t] || 0, j = 0; i < n && (first || j < REFILL[t]); i++, j++) this.addObj(t); }
  openBundle(p, o) {
    const g = o.g, lv = p.n + 1; if (lv < ST.bLo[g] || lv > ST.bHi[g]) return `${g + 1}단계 꾸러미는 레벨 ${ST.bLo[g]}${ST.bHi[g] > 900 ? '부터' : `~${ST.bHi[g]}만`} 풀 수 있습니다`;
    this.objs.splice(this.objs.indexOf(o), 1); const D0 = this.mobs.length, min = g === 4 ? Math.max(ST.bMin[4], this.eff(p)) : ST.bMin[g], boss = o.t === 'boss', n = boss ? 14 : 12, L = [];
    const m = this.addMob(o.k, o.x, o.z, min, { elite: !boss }); m.hp = m.mhp = Math.round(m.hp * (boss ? 1.3 : 1)); m.bundle = o.t; m.bx = boss ? ST.bossXp[g] : Math.round(MOBS[o.k].xp * 8 * ST.midX[g]); m.stun = 0.8;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = 5 + this.R() * 4; L.push(this.addMob(boss ? this.pickMob(min) : this.R() < 0.6 ? 'goblin' : o.k, o.x + Math.sin(a) * r, o.z + Math.cos(a) * r, min)); }
    for (const q of L) q.stun = 0.5; for (let i = D0; i < this.mobs.length; i++) { this.mobs[i].g = g; this.mobs[i].opener = p.id; } this.fx('meteor', o.x, o.z, { r: 7 }); this.msg(p, `${BUNDLE[o.t].name}를 풀었습니다! ${MOBS[o.k].name}${boss ? '' : ' 대장'} 등장`, boss ? 'big' : 'info');
    log.info('WORLD', { event: 'bundle_open', type: o.t, stage: g + 1, level: lv, mob: o.k, player: p.name, power: p.power, rec: BUNDLE[o.t].rec(min), time: this.time }); return true;
  }
  stepObjs(dt) {
    for (const p of this.players) p.safe = p.foot;
    for (const o of this.objs) {
      if ((o.ttl -= dt) <= 0) { this.fx('die', o.x, o.z, { k: 'slime' }); continue; }
      if (o.t === 'mid' || o.t === 'boss') continue;
      const own = o.own >= 0 ? this.players[o.own] : null, min = own ? this.eff(own) : this.minAt(o.x, o.z), cars = this.players.filter((p) => p.state === 'alive' && !p.zone && Math.abs(wd(p.x - o.x)) < o.r + 6 && Math.abs(wd(p.z - o.z)) < o.r + 6);
      if (o.t === 'safe') {
        for (const p of cars) if (Math.hypot(wd(p.x - o.x), wd(p.z - o.z)) < o.r) p.safe = true;
        for (const [m] of this.near(o.x, o.z, o.r)) { const a = wd(m.x - o.x), b = wd(m.z - o.z), d = Math.hypot(a, b) || 1; m.x = o.x + (a / d) * (o.r + m.r); m.z = o.z + (b / d) * (o.r + m.r); }
      } else if (o.t === 'mine') {
        if (!cars.some((p) => p !== own && !p.safe && this.edge(p, o.x, o.z) < 0.9)) { if (!own || ![...this.near(o.x, o.z, 0.8)].length) continue; }
        o.ttl = 0; this.fx('meteor', o.x, o.z, { r: o.r }); this.areaHurt(own, o.x, o.z, o.r, 26 * mobAtkMul(min), 3, 70 * mobHpMul(min));
      } else if ((o.cd -= dt) <= 0) {
        if (o.t === 'lava') { o.cd = 0.5; for (const p of cars) if (p !== own && this.edge(p, o.x, o.z) < o.r - 1) this.hitCar(p, o.x, o.z, 6 * mobAtkMul(min) * (own ? 1 : ST.trap[this.st5(p)]), own); for (const [m] of [...this.near(o.x, o.z, o.r)]) if (own) this.hitMob(m, 10 * mobHpMul(min), own); }
        else if (o.t === 'tower') { o.cd = 3; if (!cars.some((p) => this.edge(p, o.x, o.z) < o.r)) { o.cd = 0.4; continue; } this.fx('warn', o.x, o.z, { r: o.r, t: 0.9 }); this.haz.push({ x: o.x, z: o.z, r: o.r, t: this.time + 0.9 }); this.after(0.9, () => { if (!this.objs.includes(o)) return; this.fx('frost', o.x, o.z, { r: o.r }); this.areaHurt(null, o.x, o.z, o.r, 11 * mobAtkMul(min), 2, 30 * mobHpMul(min)); }); }
        else if (o.t === 'turret') { const q = own && this.target(own, o.x, o.z, o.r); o.cd = q ? 0.18 : 0.3; if (q) { this.fx('shot', o.x, o.z, { k: 'mg', y: 1.4, tx: r1(q.x), tz: r1(q.z), who: own.id, i: '', v: 0 }); this.strike(own, q, 5 * mobHpMul(min), { dx: 0, dz: 0, x: o.x, z: o.z }); } }
      }
    }
    if (this.objs.some((o) => o.ttl <= 0)) this.objs = this.objs.filter((o) => o.ttl > 0);
  }
  // 함정 폭발: 범위 안의 모든 차량과 몬스터에게 피해
  areaHurt(own, x, z, r, dmg, hits, mobDmg) {
    for (const p of this.players) if (p !== own && p.state === 'alive' && !p.zone && this.edge(p, x, z) < r) for (let i = 0; i < hits; i++) this.hitCar(p, x + (this.R() - 0.5) * 3, z + (this.R() - 0.5) * 3, dmg * (own ? 1 : ST.trap[this.st5(p)]), own);
    for (const [m, e] of [...this.near(x, z, r)]) { const a = Math.atan2(wd(m.x - x), wd(m.z - z)); this.hitMob(m, mobDmg * (e > r / 2 ? 0.7 : 1), own, { kb: 10, dx: Math.sin(a), dz: Math.cos(a), air: true }); }
  }

  // ───────────── 몬스터
  addMob(k, x, z, min, o = {}) {
    const d = MOBS[k], el = o.elite ? 9 : 1, hp = Math.round(d.hp * mobHpMul(min) * this.D.mob * el);
    const m = { id: this.nid++, k, d, x, z, hp, mhp: hp, atk: d.atk * mobAtkMul(min) * this.D.mob * (o.elite ? 1.8 : 1), r: d.r * (o.elite ? 1.6 : 1), zone: o.zone || 0, elite: !!o.elite, cd: 0.5 + this.R(), slow: 0, stun: 0, air: 0, kx: 0, kz: 0, ramT: 0, dm: null, tg: null, seed: this.R(), min, hx: x, hz: z, wx: x, wz: z, wt: this.R() * 4, born: this.time };
    this.mobs.push(m); return m;
  }
  pickMob(min) {
    let sum = 0; const L = MOB_KEYS.filter((k) => !MOBS[k].boss && MOBS[k].from <= min);
    for (const k of L) sum += MOBS[k].w; let r = this.R() * sum;
    for (const k of L) if ((r -= MOBS[k].w) < 0) return k; return L[0];
  }
  // 필드 몬스터: 유저를 따라 생기지 않는다. 맵 아무 곳에나 무리로 자리 잡고, 화면에 보이는 곳에는 새로 나오지 않는다
  spawn() {
    const P = this.players.filter((p) => p.state === 'alive' && !p.zone), lim = RULES.half; let n = 0;
    for (const m of this.mobs) if (!m.zone && m.k !== 'king') {
      if (this.time - m.born > 150 && !m.bundle && !P.some((p) => Math.hypot(wd(p.x - m.x), wd(p.z - m.z)) < 55)) m.dead = true; else n++;   // 오래된 무리는 안 보일 때 지금 세기로 교체
    }
    for (let lack = Math.min(160, mobTotal(this.time / 60) - n); lack > 0;) {
      let x, z, t = 0; do { x = (this.R() * 2 - 1) * lim; z = (this.R() * 2 - 1) * lim; } while (++t < 12 && (P.some((p) => Math.hypot(wd(p.x - x), wd(p.z - z)) < 34)));
      if (t >= 12) return;
      const min = this.minAt(x, z), k = this.pickMob(min), c = 6 + Math.floor(this.R() * 6); lack -= c;
      for (let i = 0; i < c; i++) { const a = this.R() * TAU, r = this.R() * 6; this.addMob(this.R() < 0.75 ? k : this.pickMob(min), wd(x + Math.sin(a) * r), wd(z + Math.cos(a) * r), min); }
    }
  }
  *near(x, z, r) {
    const a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((z - r) / CELL), d = Math.floor((z + r) / CELL);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const L = this.grid[gi(i) * GN + gi(j)]; if (L.length) for (const m of L) if (!m.dead) { const e = Math.hypot(wd(m.x - x), wd(m.z - z)) - m.r; if (e < r) yield [m, e]; } }
  }

  // ───────────── 피해
  hitMob(m, dmg, p, o = {}) {
    if (m.dead) return;
    let c = false;
    if (p) {
      dmg *= p.st.dmg * (p.bot ? this.D.bot : 1); if (this.R() < p.st.crit) { dmg *= 2; c = true; }
      p.hits = this.time < p.hitsT ? p.hits + 1 : 1; p.hitsT = this.time + RULES.hitWait;
      (m.dm ??= {})[p.id] = (m.dm[p.id] || 0) + Math.min(dmg, m.hp); p.dealt += Math.min(dmg, m.hp);
    }
    dmg = Math.max(1, Math.round(dmg)); m.hp -= dmg;
    if (o.slow) m.slow = Math.max(m.slow, o.slow);
    if (!m.d.boss) { const q = m.elite ? 0.35 : 1; if (o.kb) { m.kx += o.dx * o.kb * q; m.kz += o.dz * o.kb * q; } if (o.air && !m.elite) { m.air = 0.6; m.stun = 0.7; } }
    this.events.push({ e: 'hit', x: r1(m.x), z: r1(m.z), v: dmg, c, zone: m.zone, by: p?.id ?? -1, h: r1(m.r * 2) });
    if (m.hp <= 0) this.killMob(m, p);
  }
  killMob(m, p) {
    m.dead = true; this.fx('die', m.x, m.z, { k: m.k, el: m.elite ? 1 : 0 });
    const big = m.elite || m.d.boss, over = p && m.g !== undefined && p.n + 1 > ST.bHi[m.g], xp = over ? 0 : m.bx || Math.max(1, Math.round(m.d.xp * (m.elite ? 8 : m.d.boss ? 1 : RULES.farm))), D0 = this.drops.length;
    if (p) {
      p.kills++; p.ko = this.time < p.koT ? p.ko + 1 : 1; p.koT = this.time + RULES.koWait; p.koBest = Math.max(p.koBest, p.ko);
      if (p.st.vamp > 0) this.mend(p, p.st.vamp); if (m.bundle) p.cleared++;
      if (p.ko % RULES.koStep === 0) { this.dropBox(p, p.x + 3, p.z); this.msg(p, `${p.ko}마리 연속 격파! 랜덤상자 획득`, 'big'); log.info('COMBAT', { event: 'ko_reward', player: p.name, ko: p.ko }); }
    }
    if (p) this.gainXp(p, xp);
    this.drop({ t: 'coin', v: Math.max(1, xp) }, m.x, m.z, big ? 1 : 0);
    const lk = 1 + (p ? this.rel(p, 'luck') : 0);
    if (m.d.boss) { this.dropBox(p, m.x, m.z, true); this.dropBox(p, m.x, m.z); for (let i = 0; i < 6; i++) this.drop({ t: 'coin', v: 10 }, m.x, m.z, 4); this.dropItem(m.x, m.z); }
    else if (m.elite) { this.dropBox(p, m.x, m.z); this.dropPart(p, m.x, m.z); if (this.R() < 0.4) this.dropItem(m.x, m.z); }
    else {
      const q = this.R() / lk / RULES.farm, i = p ? this.st5(p) : 2, a = 0.013 * ST.part[i], b = a + 0.006 * ST.box[i], c = b + 0.007 * ST.item[i], e = c + 0.005 * ST.heal[i];   // 일반몹: 단계별 확률로 전리품 하나
      if (q < a) this.dropPart(p, m.x, m.z); else if (q < b) this.dropBox(p, m.x, m.z); else if (q < c) this.dropItem(m.x, m.z);
      else if (q < e) this.drop({ t: 'heal' }, m.x, m.z); else if (q < e + 0.002) this.drop({ t: 'magnet' }, m.x, m.z); else if (q < e + 0.005) this.drop({ t: 'bomb' }, m.x, m.z);
    }
    if (m.g !== undefined) for (let i = D0; i < this.drops.length; i++) Object.assign(this.drops[i], { first: m.opener, ft: this.time + 20, lim: ST.bHi[m.g] - 1 });   // 꾸러미 전리품: 20초 동안 푼 유저만, 레벨을 넘긴 유저는 계속 못 줍는다
    if (m.d.split) for (let i = 0; i < 10; i++) this.addMob(m.d.split, m.x + Math.sin(i) * 3, m.z + Math.cos(i) * 3, m.min, { zone: m.zone });
    if (m.k === 'king') this.crown(m);
  }
  mend(p, v) { let w = null; for (const q of p.parts.values()) if (q.hp < q.mhp && (!w || q.hp / q.mhp < w.hp / w.mhp)) w = q; if (w) w.hp = Math.min(w.mhp, w.hp + v); }

  // 유저끼리 싸운 시각을 적고, 안전구역으로 이동하던 중이면 취소한다
  pvp(...L) { for (const q of L) { q.pvpT = this.time; if (q.warp > 0) { q.warp = 0; this.msg(q, '다른 유저와 싸워 안전구역 이동이 취소되었습니다', 'bad'); log.info('WORLD', { event: 'warp_cancel', player: q.name, by: 'pvp', time: this.time }); } } }
  // 차량이 맞으면 맞은 지점에서 가장 가까운 부품이 피해를 받는다
  hitCar(p, x, z, dmg, src, o = {}) {
    if (p.state !== 'alive' || p.safe) return;
    if (src) { if (src === p || src.safe) return; this.pvp(p, src); dmg *= RULES.pvpMul * src.st.dmg * (src.bot ? this.D.bot : 1) * clamp(1 - (src.n - p.n) * RULES.gapCut, RULES.gapMin, 1); p.last = src; p.lastT = this.time; }
    dmg *= Math.max(0.25, 1 - p.st.armor);
    p.hurtT = this.time;
    if (p.shield > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.fx('shield', p.x, p.z, { who: p.id }); if (dmg <= 0) return; }
    const [lx, lz] = this.local(p, x, z); let w = null, bd = 1e9;
    for (const q of p.parts.values()) { if (PARTS[q.k].type === 'lift') continue; const d = Math.hypot(q.x - lx, q.z - lz) + this.R() * 0.8 + (q.k === 'core' ? 1.2 : 0) + q.y * 0.15; if (d < bd) { bd = d; w = q; } }
    if (!w) return; if (w.cov && PARTS[w.k].type === 'weapon') dmg *= 1 - coverCut(w.cov);          // 장벽에 둘러싸인 무기는 피해가 준다
    w.hp -= dmg; w.hitT = this.time; const [wx, wz] = this.world(p, w.x, w.z);
    if (w.k === 'spike' && o.m && !o.m.dead) this.hitMob(o.m, dmg * 1.5 + 12 * mobHpMul(this.eff(p)), p, { kb: 5, dx: o.m.x - p.x > 0 ? 0.7 : -0.7, dz: o.m.z - p.z > 0 ? 0.7 : -0.7 });
    this.events.push({ e: 'hurt', x: r1(wx), z: r1(wz), y: w.y, v: Math.max(1, Math.round(dmg)), who: p.id, zone: p.zone, by: src ? src.id : -1 });
    if (w.hp > 0) return;
    if (w.k === 'core') return this.killCar(p, src || (this.time - (p.lastT ?? -99) < 8 ? p.last : null));
    p.parts.delete(key(w.x, w.y, w.z)); p.lost += w.mhp; { const t = ST.fixT[this.st5(p)]; if (t && PARTS[w.k].type === 'weapon') p.fixQ.push({ k: w.k, lv: w.lv, f: w.f, t: this.time + t }); } if (w.k === 'boom') { this.fx('boom', wx, wz, { r: 6 }); this.blast(p, wx, wz, 6, 55 * mobHpMul(this.eff(p)), { kb: 14, air: true }); }
    this.fx('break', wx, wz, { y: w.y, k: w.k, who: p.id });
    if (PARTS[w.k].type !== 'block') this.msg(p, `${josa(PARTS[w.k].name, '이', '가')} 부서졌습니다`, 'bad');
    this.recalc(p); if (!p.guns.length) this.checkGuns(p);
  }
  // 기지가 파괴되면 모든 재료와 아이템, 돈을 떨어뜨린다
  killCar(p, by) {
    p.state = 'dead'; p.build = false; p.warp = 0; p.diedT = this.time; const D0 = this.drops.length;
    let n = 0;
    for (const q of p.parts.values()) if (q.k !== 'core') for (let i = 0; i < (q.f || 1); i++) { n++; this.drop({ t: 'part', k: q.k, lv: q.lv }, p.x, p.z, 4); }
    for (const [h, c] of Object.entries(p.inv)) { const [k, lv] = h.split(':'); for (let i = 0; i < c; i++) { n++; this.drop({ t: 'part', k, lv: +lv }, p.x, p.z, 4); } }
    for (const [k, c] of Object.entries(p.items)) for (let i = 0; i < c; i++) { n++; this.drop({ t: 'item', k }, p.x, p.z, 5); }
    for (let i = 0, v = Math.ceil(p.gold / 10); i < 10 && p.gold > 0; i++) this.drop({ t: 'coin', v, raw: true }, p.x, p.z, 4);
    for (let i = D0; i < this.drops.length; i++) this.drops[i].lim = p.n + RULES.lootGap;
    p.inv = {}; p.items = {}; p.gold = 0; for (const [h, q] of [...p.parts]) if (q.k !== 'core') p.parts.delete(h); p.ver++;
    this.fx('meteor', p.x, p.z, { r: 8 });
    if (by && by !== p) { by.pk++; by.dirty = true; this.slain(p, by); }
    this.msg(null, by && by !== p ? `${by.name}, ${josa(p.name, '을', '를')} 격파! 모든 부품과 아이템이 쏟아졌습니다` : `${p.name}의 코어가 파괴되었습니다`, 'warn');
    p.watch = this.players.find((q) => q.state === 'alive')?.id ?? p.id; p.dirty = true;
    log.info('COMBAT', { event: 'vehicle_destroyed', player: p.name, by: by?.name || 'monster', time: this.time, power: p.power, kills: p.kills, dropped: n });
    this.recalcWatch(p);
  }
  // 유저 처치: 비슷하거나 강한 상대는 경험치를 주고, 한참 낮은 상대만 거듭 잡으면 약탈자로 표시된다
  slain(p, by) {
    const gap = by.n - p.n, bounty = p.mark > this.time, xp = gap <= 5 ? Math.round(need(p.n) * 0.15 * (bounty ? 2 : 1)) : 0;
    if (xp && by.state === 'alive') { this.gainXp(by, xp); if (bounty) by.gold += 300; this.msg(by, `${p.name} 격파: 경험치 ${xp}${bounty ? ', 약탈자 현상금 300' : ''}`, 'good'); }
    if (gap >= RULES.huntGap) { by.slay = by.slay.filter((t) => this.time - t < RULES.huntT); by.slay.push(this.time); if (by.slay.length >= RULES.huntN) { if (by.mark <= this.time) this.msg(null, `${josa(by.name, '이', '가')} 약탈자가 되었습니다. 위치가 모두에게 보이고 현상금이 걸립니다`, 'warn'); by.mark = this.time + RULES.huntT; } }
    log.info('COMBAT', { event: 'player_kill', by: by.name, victim: p.name, gap, xp, bounty, marauder: by.mark > this.time, time: this.time });
  }
  recalcWatch(d) { for (const q of this.players) if (q.state !== 'alive' && q.watch === d.id) q.watch = this.players.find((o) => o.state === 'alive')?.id ?? q.id; }
  // 폐허의 왕을 쓰러뜨려도 세계는 이어진다. 가장 큰 피해를 준 유저가 왕관과 보물을 얻고, 왕은 더 강해져 돌아온다
  crown(m) {
    let b = null; for (const p of this.players) if (p.state === 'alive' && (!b || (m.dm?.[p.id] || 0) > (m.dm?.[b.id] || 0))) b = p;
    this.king = null; this.kingN++; this.kingT = this.time + RULES.kingEvery; if (!b) return;
    b.crowns++; b.gold += 500; b.dirty = true; for (let i = 0; i < 3; i++) this.openBox(b, this.boxType(b, true));
    for (const p of this.players) if (p !== b && p.state === 'alive' && (m.dm?.[p.id] || 0) >= m.mhp * 0.05) { this.openBox(p, this.boxType(p, true)); this.msg(p, '폐허의 왕 토벌에 참여해 고급 상자를 얻었습니다', 'good'); }
    this.msg(null, `${b.name}, 폐허의 왕을 쓰러뜨리고 왕관을 얻었습니다! 왕은 더 강해져 돌아옵니다`, 'big');
    log.info('WORLD', { event: 'king_down', by: b.name, crowns: b.crowns, next: this.kingT, time: this.time });
  }

  // ───────────── 전리품과 보급 카드
  // 이 유저가 지금 주울 수 있는 전리품인가: 내 부품 잠금, 꾸러미를 푼 유저 우선, 한참 낮은 유저의 물건
  canTake(p, d) { return !(d.own === p.id && this.time < d.lock) && !(d.lim !== undefined && p.n > d.lim) && !(d.first !== undefined && d.first !== p.id && this.time < d.ft && this.players[d.first].state === 'alive'); }
  drop(o, x, z, sp = 0) {
    if (sp) { const a = this.R() * TAU, r = this.R() * sp; x += Math.cos(a) * r; z += Math.sin(a) * r; }
    if (o.t === 'coin' && this.drops.length > 260) { const q = this.drops.find((d) => d.t === 'coin' && Math.hypot(wd(d.x - x), wd(d.z - z)) < 12); if (q) { q.v += o.v; return; } }
    this.drops.push({ ...o, id: this.nid++, x: wd(x), z: wd(z), ttl: o.t === 'coin' ? 60 : 120, wait: 0.4, to: null });
  }
  collect(p, d) {
    if (d.t === 'coin') { p.gold += d.raw ? d.v : d.v * 0.8 * p.st.coin; this.toMe(p, { e: 'get', k: 'coin' }); return; }
    if (d.t === 'part') { this.give(p, d.k, d.lv); this.msg(p, `+ ${PARTS[d.k].name}${d.lv > 1 ? ` ${d.lv}등급` : ''}`, 'good'); }
    else if (d.t === 'heal') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.3); this.msg(p, '수리 키트! 모든 부품 30% 수리', 'good'); }
    else if (d.t === 'magnet') { for (const q of this.drops) if (q.t === 'coin' && !q.to && this.canTake(p, q) && Math.abs(wd(q.x - p.x)) < 60 && Math.abs(wd(q.z - p.z)) < 60) q.to = p; this.msg(p, '대형 자석! 돈을 모두 끌어옵니다', 'good'); }
    else if (d.t === 'bomb') { this.fx('meteor', p.x, p.z, { r: 22 }); this.blast(p, p.x, p.z, 22, 60 * mobHpMul(this.eff(p)), { kb: 14, air: true }); this.msg(p, '폭탄! 주위를 날려 버립니다', 'good'); }
    else if (d.t === 'item') { p.items[d.k] = (p.items[d.k] || 0) + 1; p.dirty = true; this.msg(p, `+ ${ITEMS[d.k].name}`, 'good'); }
    else if (Object.hasOwn(BOXES, d.t)) this.openBox(p, d.t);
    this.toMe(p, { e: 'get', k: d.t });
  }
  gainXp(p, v) { if (p.state !== 'alive') return; p.xp += v; while (p.xp >= need(p.n)) { p.xp -= need(p.n); p.n++; p.ups++; this.fx('level', p.x, p.z); log.info('PICK', { event: 'level_up', player: p.name, level: p.n + 1, time: this.time }); } }
  // 밀린 레벨 강화를 정해진 순서대로 적용하고 결과만 알린다
  levelBonus(p) {
    const k = upgradeAt(p.n - p.ups + 1, p.relics), w0 = p.power; p.ups--; p.relics[k] = (p.relics[k] || 0) + 1;
    const b = this.growBody(p, bodyGain(p.n - p.ups));
    const L = p.n - p.ups + 1, heal = ST.lvHeal[stageOf(L)]; for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * heal);
    this.toMe(p, { e: 'lvup', n: L, k, c: p.relics[k], b }); this.gift(p, L);
    if (lookAt(L) !== lookAt(L - 1)) { const w = LOOKS[lookAt(L)]; this.fx('evolve', p.x, p.z, { who: p.id, r: r1(p.rad) }); this.msg(p, `기지가 ${josa(w, '으로', '로')} 바뀌었습니다!`, 'big'); log.info('BUILD', { event: 'look', player: p.name, level: L, look: w, size: r2(p.sc) }); }
    log.info('PICK', { event: 'upgrade', player: p.name, time: this.time, item: k, count: p.relics[k], body_cells: bodyN(p.parts), speed: r1(p.st.top), range: r2(p.st.range), level: p.n - p.ups + 1, power_before: w0, power_after: p.power });
  }
  // 레벨업 선물(data.js GIFTS)
  gift(p, L) {
    const G = [...p.guns].sort((a, b) => b.lv - a.lv || (b.f || 1) - (a.f || 1)), a = G[0], b = G.find((q) => q.k !== a.k) || a, got = [];
    for (const w of giftsAt(L)) {
      if (Object.hasOwn(BOXES, w)) { this.openBox(p, w); got.push(w); continue; } const sub = w.startsWith('sub'), q = sub ? b : a; if (!q) continue;
      const mate = w.endsWith('mate'), k = mate ? PARTS[q.k].evo : q.k, lv = mate ? 1 : Math.min(3, Math.max(q.lv, w.endsWith('2') ? 2 : 1)); this.give(p, k, lv); got.push(`${k}:${lv}`); this.msg(p, `레벨 ${L} 선물: ${PARTS[k].name}${lv > 1 ? ` ${lv}등급` : ''}`, 'good');
    }
    if (got.length) log.info('PICK', { event: 'gift', player: p.name, level: L, got: got.join(','), time: this.time });
  }
  // 부품 하나를 뽑는다. 레벨 단계와 행운이 높을수록 높은 등급이 나온다
  rollPart(p, type, up = 0) {
    const lk = (p ? this.rel(p, 'luck') * 0.3 : 0) + ST.good[p ? this.st5(p) : 0], q = this.R(), t = type || (q < 0.36 ? 'block' : q < 0.44 ? 'lift' : q < 0.76 ? 'weapon' : 'util'), any = (L) => L[Math.floor(this.R() * L.length)];
    if (t === 'block') { const L = this.R() < 0.3 + lk ? (this.R() < lk ? ['steel', 'alloy', 'obsid', 'regrow'] : ['iron', 'spike', 'boom', 'alloy', 'regrow']) : ['frame', 'stone'], k = any(L); return { k, lv: 1, n: k === 'frame' || k === 'stone' ? 4 : 2 }; }
    if (t === 'lift') return { k: this.R() < 0.3 + lk ? 'grav' : 'hover', lv: 1, n: 2 };
    const L = t === 'weapon' ? WEAPONS : UTILS, own = p ? [...p.parts.values()].map((o) => o.k).filter((k) => L.includes(k)) : []; const G = ST.grade[p ? this.st5(p) : 0]; let lv = 1, w = this.R() * 100; while (lv < 4 && (w -= G[lv - 1]) >= 0) lv++; lv += up;
    return { k: own.length && this.R() < 0.4 ? any(own) : any(L), lv: Math.min(lv, 4), n: 1 };
  }
  rollItem() { return ITEM_KEYS[Math.floor(this.R() * ITEM_KEYS.length)]; }
  // 유저마다 지금까지 덜 나온 종류의 상자를 준다 → 기지 강화와 1회용이 늘 비슷한 수로 나온다
  boxType(p, hi) { const n = p ? p.boxN : [0, 0], i = n[0] === n[1] ? (this.R() < 0.5 ? 0 : 1) : n[0] < n[1] ? 0 : 1; n[i]++; return (hi ? ['hbox', 'hibox'] : ['box', 'ibox'])[i]; }
  dropBox(p, x, z, hi) { this.drop({ t: this.boxType(p, hi) }, x, z, 2); }
  dropPart(p, x, z) { const q = this.rollPart(p); for (let i = 0; i < q.n; i++) this.drop({ t: 'part', k: q.k, lv: q.lv }, x, z, 1.5); }
  dropItem(x, z) { this.drop({ t: 'item', k: this.rollItem() }, x, z, 1.5); }
  // 랜덤상자: 줍는 즉시 열리고 결과만 화면에 알린다
  openBox(p, t) {
    const hi = BOXES[t].hi, n = hi ? 3 : 1, L = [];
    if (t === 'box' || t === 'hbox') {                                   // 기지 강화: 차체(블록·바퀴), 무기, 유틸이 같은 확률. 고급은 하나씩 모두
      const K = ['body', 'weapon', 'util'], a = Math.floor(this.R() * 3);
      for (let i = 0; i < n; i++) { const c = K[(a + i) % 3], o = this.rollPart(p, c === 'body' ? (this.R() < 0.25 ? 'lift' : 'block') : c, hi ? 1 : 0); this.give(p, o.k, o.lv, o.n); L.push({ t: 'part', ...o }); }
    } else {                                                             // 1회용: 모든 아이템이 같은 확률. 고급은 서로 다른 3개
      const K = [...ITEM_KEYS]; for (let i = 0; i < n; i++) { const k = K.splice(Math.floor(this.R() * K.length), 1)[0]; p.items[k] = (p.items[k] || 0) + 1; L.push({ t: 'item', k, n: 1 }); }
    }
    p.dirty = true; this.toMe(p, { e: 'loot', box: t, L }); log.info('PICK', { event: 'box', player: p.name, box: t, got: L.map((o) => `${o.k || o.t}${o.lv ? `:${o.lv}` : ''}x${o.n}`).join(','), time: this.time });
  }
  // ───────────── 무기
  // o.only: 지정한 대상이 있으면 그 대상에게만 피해를 준다
  blast(p, x, z, r, dmg, o = {}) {
    for (const [m, e] of [...this.near(x, z, r)]) { if (o.only && m !== o.only) continue; const a = Math.atan2(wd(m.x - x), wd(m.z - z)); this.hitMob(m, dmg * (e > r * 0.6 ? 0.75 : 1), p, { ...o, dx: Math.sin(a), dz: Math.cos(a) }); }
    for (const q of this.players) if (q !== p && q.state === 'alive' && !q.zone && (!o.only || q === o.only) && this.edge(q, x, z) < r) for (let i = 0; i < 2; i++) this.hitCar(q, x, z, dmg * 0.5, p, o);
  }
  // 유저가 클릭해 지정한 대상. 쓰러지거나 숨거나 멀어지면 풀린다
  focusOf(p) {
    const f = p.focus; if (!f) return null; const ok = f.parts ? f.state === 'alive' && f.zone === p.zone && !f.safe : !f.dead;
    if (ok && Math.hypot(wd(f.x - p.x), wd(f.z - p.z)) < RULES.focusR) return f; p.focus = null; return null;
  }
  // q 를 주면 그 무기의 사선이 장벽에 가린 상대는 뺀다
  blocked(p, q, x, z, o) { return !!q?.occ && ((q.occ >>> sector(Math.atan2(wd(o.x - x), wd(o.z - z)) - p.a)) & 1) === 1; }
  // AI 는 10레벨 넘게 차이 나는 유저를 건드리지 않는다(얻을 것이 없거나 이길 수 없다). 상대가 자신을 클릭해 노리거나, 그 상대에게 20% 넘게 부서졌으면 싸운다.
  // 사람이 모는 기지와 피해량에는 영향이 없다
  spare(p, o) { return p.bot && Math.abs(p.n - o.n) > RULES.lootGap && o.focus !== p && !(p.last === o && this.time - p.lastT < 10 && this.wreck(p) > 0.2); }
  target(p, x, z, r, w) {
    let b = null, bd = r;
    for (const [m, e] of this.near(x, z, r)) if (e < bd && !this.blocked(p, w, x, z, m)) { bd = e; b = m; }
    for (const q of this.players) if (q !== p && q.state === 'alive' && !q.safe && q.zone === p.zone) { const e = Math.max(0, this.edge(q, x, z)); if (e < r && e - 5 < bd && !this.blocked(p, w, x, z, q) && !this.spare(p, q)) { bd = e - 5; b = q; } }
    return b;
  }
  polish(p, q) { return q.lv === RULES.maxLv ? 1 + (p.pol[q.k] || 0) * RULES.polV : 1; }
  after(t, f) { this.later.push({ t: this.time + t, f }); }
  strike(p, t, dmg, o) { if (t.parts) this.hitCar(t, o.x, o.z, dmg, p, o); else this.hitMob(t, dmg, p, o); }
  // ── 발사체: 커서 위치로 날아가 부딪혀야 맞는다. 커서가 없으면(AI, 손을 뗀 휴대폰) 지정한 대상이나 가까운 적의 앞을 겨눈다
  shoot(p, q, d) {
    const st = p.st, J = d.pj, [x, z] = this.world(p, q.x, q.z), range = gunRange(q.k, st, q.evo), v = J.v * st.pspd * gradeSpeed(q.lv), cur = !p.bot && p.inp.ax !== undefined, F = cur ? null : this.focusOf(p);
    const t = F ? ((F.parts ? this.edge(F, x, z) : Math.hypot(wd(F.x - x), wd(F.z - z)) - F.r) < range && !this.blocked(p, q, x, z, F) ? F : null) : this.target(p, x, z, range, cur ? null : q);
    if (!t && !(cur && p.inp.f)) return false;                          // 사거리 안에 적이 있거나 누르고 있을 때만 쏜다
    let ax, az; if (cur) { ax = wd(p.x + p.inp.ax - x); az = wd(p.z + p.inp.az - z); } else { ax = wd(t.x - x); az = wd(t.z - z); const f = (J.lob || 0) + Math.hypot(ax, az) / v; ax += (t.vx || 0) * f * 0.85; az += (t.vz || 0) * f * 0.85; if (p.bot) { const e = 0.05 / this.D.bot, r = (this.R() - 0.5) * 2 * e; [ax, az] = [ax + az * r, az - ax * r]; } }
    const A = Math.atan2(ax, az); if (q.occ && (q.occ >>> sector(A - p.a)) & 1) return false;       // 커서 쪽이 장벽에 가렸다
    const L = clamp(Math.hypot(ax, az), 1.5, range), ar = st.area * (q.evo ? 1.2 : 1), base = (J.n || 1) + (q.evo ? { missile: 4, drone: 3 }[q.k] || 0 : 0), n = base + (st.proj + gradeShots(q.lv)) * (J.ex || 1), dmg = d.dmg * lvMul(q.lv) * (q.evo ? 1.5 : 1) * this.polish(p, q), P = [], y = r1((q.y + 1.2) * p.sc), s0 = { p, k: q.k, w: (J.w || 0) * Math.min(2, ar), r: (d.r || 0) * ar, evo: q.evo };
    const cx = x + Math.sin(A) * L, cz = z + Math.cos(A) * L, near = !J.seek ? null : F ? [F] : [...this.near(cx, cz, J.seek)].map((e) => e[0]).concat(this.players.filter((o) => o !== p && o.state === 'alive' && !o.zone && !o.safe && !this.spare(p, o) && this.edge(o, cx, cz) < J.seek * 0.6)); q.aim = A;
    for (let i = 0; i < n; i++) {
      const s = i - (n - 1) / 2, k = i < base ? 1 : 0.7;
      if (J.lob !== undefined) {                                        // 곡사: 떨어진 곳에서만 터진다
        const b = this.R() * TAU, o = i ? J.fan * (0.5 + this.R() * 0.5) * ar : 0, tx = cx + Math.sin(b) * o, tz = cz + Math.cos(b) * o, f = J.lob + Math.hypot(tx - x, tz - z) / v; P.push([0, r2((tx - x) / f), r2((tz - z) / f), r2(f)]); this.after(f, () => p.state === 'alive' && this.burst({ ...s0, dmg: dmg * k }, tx, tz)); continue;
      }
      let a = A + s * J.fan, len = J.far ? range : L; if (J.seek) { const o = near.length ? near[Math.floor(this.R() * near.length)] : { x: cx + (this.R() - 0.5) * 6, z: cz + (this.R() - 0.5) * 6 }, u = wd(o.x - x), w = wd(o.z - z); a = Math.atan2(u, w) + (this.R() - 0.5) * 0.08; len = Math.min(range + 4, Math.hypot(u, w) + 2); }
      const o = { ...s0, id: this.nid++, x, z, ux: Math.sin(a), uz: Math.cos(a), v, left: len, dmg: dmg * k, seen: null }; this.shots.push(o); P.push([o.id, r2(o.ux * v), r2(o.uz * v), r2(len / v)]);
    }
    this.events.push({ e: 'pj', x: r1(x), z: r1(z), k: q.k, y, L: P, who: p.id, i: key(q.x, q.y, q.z), v: q.evo ? 1 : 0, a: r2(A) }); return true;
  }
  // 발사체를 한 틱 움직이고, 지나간 선에 닿은 것을 맞힌다
  stepShots(dt) {
    let dead = 0;
    for (const s of this.shots) {
      if (s.p.state !== 'alive') { s.left = 0; dead++; continue; }
      const go = Math.min(s.v * dt, s.left), far = s.k === 'ballista'; let bt = go + 1, hit = null;
      for (const [m] of this.near(s.x + s.ux * go * 0.5, s.z + s.uz * go * 0.5, go * 0.5 + s.w + 2)) {
        if (s.seen?.has(m)) continue; const a = wd(m.x - s.x), b = wd(m.z - s.z), f = clamp(a * s.ux + b * s.uz, 0, go), e = Math.hypot(a - s.ux * f, b - s.uz * f); if (e > m.r + s.w) continue;
        if (far) { (s.seen ??= new Set()).add(m); this.hitMob(m, s.dmg, s.p, { kb: 6, dx: s.ux, dz: s.uz }); } else if (f < bt) { bt = f; hit = m; }
      }
      for (const q of this.players) if (q !== s.p && q.state === 'alive' && !q.zone && Math.abs(wd(q.x - s.x)) < q.rad * 1.5 + 4 && Math.abs(wd(q.z - s.z)) < q.rad * 1.5 + 4) for (const f of [go * 0.5, go]) if (f < bt && this.edge(q, s.x + s.ux * f, s.z + s.uz * f) < s.w) { bt = f; hit = q; break; }
      const f = hit ? bt : go; s.x = wd(s.x + s.ux * f); s.z = wd(s.z + s.uz * f); s.left -= f;
      if (hit) { if (s.r || s.k === 'gravity') this.burst(s, s.x, s.z); else this.strike(s.p, hit, s.dmg, { kb: s.k === 'shotgun' ? 3 : 1, dx: s.ux, dz: s.uz, x: s.x, z: s.z }); this.events.push({ e: 'pe', x: r1(s.x), z: r1(s.z), id: s.id, hit: 1 }); s.left = 0; } else if (s.left <= 0.01 && (s.r || s.k === 'gravity')) this.burst(s, s.x, s.z);
      if (s.left <= 0.01) dead++;
    }
    if (dead) this.shots = this.shots.filter((s) => s.left > 0.01);
  }
  // 터지는 발사체가 닿은 곳
  burst(s, x, z) {
    const { p, k, r, dmg } = s, o = { kb: 9, air: true };
    if (k === 'gravity') { this.fx('hole', x, z, { r: r1(r) }); this.blast(p, x, z, r, dmg, { kb: -14, slow: 1.5 }); return; }
    if (k === 'poison') { for (let i = 0; i < 8; i++) this.after(i * 0.5, () => { if (p.state !== 'alive') return; this.fx('cloud', x, z, { r: r1(r) }); this.blast(p, x, z, r, dmg, { slow: 0.5 }); }); return; }
    this.fx('boom', x, z, { r: r1(r) }); this.blast(p, x, z, r, dmg, k === 'missile' ? { kb: 5 } : o);
  }
  // 탄막 강화: 히트스캔 무기의 추가 사격은 다른 적을 고르거나 조금 벌려 쏜다(위력 70%)
  fire(p, q) {
    const d = PARTS[q.k]; if (d.pj) return this.shoot(p, q, d); const ok = this.fireOne(p, q, 0), n = p.st.proj;
    if (ok && n > 0 && d.scan && q.k !== 'tesla') for (let i = 1; i <= n; i++) this.fireOne(p, q, i);
    return ok;
  }
  fireOne(p, q, ex) {
    const d = PARTS[q.k], st = p.st, ev = q.evo ? 1.5 : 1, np = st.proj, dmg = d.dmg * lvMul(q.lv) * this.polish(p, q) * ev * (ex ? 0.7 : 1) * (d.mel ? 1 + np * 0.25 : 1), ar = st.area * (q.evo ? 1.2 : 1), [x, z] = this.world(p, q.x, q.z), y = q.y + 1.2;
    const range = gunRange(q.k, st, q.evo), F = this.focusOf(p), only = F || undefined, foes = F ? [F] : p.bot ? this.players.filter((o) => !this.spare(p, o)) : this.players, near = (a, b, r) => { const L = [...this.near(a, b, r)]; return F ? L.filter((e) => e[0] === F) : q.occ ? L.filter((e) => !this.blocked(p, q, x, z, e[0])) : L; };
    if (q.k === 'saw' || q.k === 'drill') {                           // 드릴은 가장 가까운 하나만, 톱날은 닿은 모두
      let hit = false, one = q.k === 'drill', L0 = [...near(x, z, range)]; if (one) L0 = L0.sort((a, b) => a[1] - b[1]).slice(0, 1);
      for (const [m] of L0) { const a = Math.atan2(wd(m.x - p.x), wd(m.z - p.z)); this.hitMob(m, dmg, p, { kb: 2.5, dx: Math.sin(a), dz: Math.cos(a) }); hit = true; }
      for (const o of foes) if (o !== p && o.parts && o.state === 'alive' && !o.safe && !this.blocked(p, q, x, z, o) && this.edge(o, x, z) < range) { this.hitCar(o, x, z, dmg, p); hit = true; if (one) { L0 = [[o]]; break; } }
      if (hit && one) { const m = L0[0][0]; this.fx('shot', x, z, { k: 'drill', y: r1(y), tx: r1(m.x), tz: r1(m.z), who: p.id, i: key(q.x, q.y, q.z), v: q.evo ? 1 : 0 }); } else if (hit) this.fx('spark', x, z, { y });
      return true;
    }
    let t = F ? ((F.parts ? this.edge(F, x, z) : Math.hypot(wd(F.x - x), wd(F.z - z)) - F.r) < range && !this.blocked(p, q, x, z, F) ? F : null) : this.target(p, x, z, range, q); if (!t) return false;
    if (ex && !t.parts) { const L0 = [...near(x, z, range)]; if (L0.length > 1) t = L0[Math.floor(this.R() * L0.length)][0]; }
    const line = q.k === 'rail' || q.k === 'laser' || q.k === 'lance', fan = ex && line ? (ex % 2 ? 1 : -1) * Math.ceil(ex / 2) * 0.16 : 0, D0 = Math.hypot(wd(t.x - x), wd(t.z - z)), A0 = Math.atan2(wd(t.x - x), wd(t.z - z)) + fan, dx = Math.sin(A0) * D0, dz = Math.cos(A0) * D0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, o = { dx: ux, dz: uz, x, z }; q.aim = Math.atan2(ux, uz);
    const shot = (k, tx, tz, e = {}) => this.fx('shot', x, z, { k, y: r1(y), tx: r1(tx), tz: r1(tz), who: p.id, i: key(q.x, q.y, q.z), v: q.evo ? 1 : 0, ...e });
    if (q.k === 'mg') { shot('mg', t.x, t.z); this.strike(p, t, dmg, { ...o, kb: 1.5 }); }
    else if (line) {
      const E = range, big = q.k === 'rail' || q.k === 'lance' ? 0.6 : 0; shot(q.k, x + ux * E, z + uz * E);
      for (const [m] of [...near(x + ux * E / 2, z + uz * E / 2, E / 2)]) { const a = wd(m.x - x), b = wd(m.z - z), f = a * ux + b * uz, s = Math.abs(a * uz - b * ux); if (f > 0 && f < E && s < m.r + (0.55 + big) * ar) this.hitMob(m, dmg, p, { ...o, kb: q.k === 'laser' ? 0.3 : 6 }); }
      if (t.parts) this.hitCar(t, x, z, dmg, p);
    } else if (q.k === 'mace') {
      const tx = t.x, tz = t.z, r = d.r * ar; shot('mace', tx, tz); this.after(0.12, () => { this.fx('quake', tx, tz, { r: r1(r) }); this.blast(p, tx, tz, r, dmg, { only, kb: 8, air: true }); });
    } else if (q.k === 'fist') {
      shot('fist', t.x, t.z); this.strike(p, t, dmg, { ...o, kb: 20, air: true }); if (t.parts && !t.safe) { const w = 11 * clamp(Math.sqrt(20 / t.st.mass), 0.35, 1); t.vx += ux * w; t.vz += uz * w; }
    } else if (q.k === 'flame' || q.k === 'blade') {
      const half = q.k === 'blade' ? 1.3 : 0.5; shot(q.k, x + ux * range, z + uz * range, { r: r1(range) });
      for (const [m, e] of [...near(x, z, range)]) if (e < 1 || Math.abs(wrap(Math.atan2(wd(m.x - x), wd(m.z - z)) - q.aim)) < half) this.hitMob(m, dmg, p, { ...o, kb: q.k === 'blade' ? 5 : 0.8 });
      if (t.parts) this.hitCar(t, x, z, dmg, p);
    } else if (q.k === 'tesla') {
      const pts = [], seen = new Set(); let c = t, cx = x, cz = z;
      for (let i = 0; c && i < d.n + np * 2 + Math.floor((q.lv - 1) / 2) + (q.evo ? 5 : 0); i++) {
        seen.add(c); pts.push(r1(c.x), r1(c.z)); this.strike(p, c, dmg * 0.9 ** i, o); cx = c.x; cz = c.z; c = null; let bd = 6.5 * ar;
        for (const [m, e] of near(cx, cz, bd)) if (!seen.has(m) && e < bd) { bd = e; c = m; }
      }
      this.fx('bolt', x, z, { y: r1(y), pts, i: key(q.x, q.y, q.z), who: p.id });
    } else if (q.k === 'frost') { this.fx('frost', x, z, { r: r1(range) }); this.blast(p, x, z, range, dmg, { only, slow: q.evo ? 3.2 : 1.8 }); }
    else if (q.k === 'orbit') { this.fx('spin', x, z, { r: r1(range), who: p.id, q: 1 }); this.blast(p, x, z, range, dmg, { only, kb: 2 }); }
    return true;
  }

  // ───────────── 한 틱
  step(dt = TICK) {
    this.tick++; this.time += dt;
    for (const p of this.players) if (p.state !== 'alive' && p.bot && this.time - p.diedT > RULES.botBack) this.respawn(p.id);
    if (!this.king && this.time >= this.kingT) { this.king = this.addMob('king', 0, 45, RULES.kingAt / 60 + this.kingN * 8); this.king.mhp = this.king.hp = Math.round(MOBS.king.hp * this.D.mob * 30 * (1 + this.kingN * 1.5)); this.msg(null, '맵 중앙 부근에 폐허의 왕이 깨어났습니다! 가장 큰 피해를 준 사람이 왕관과 보물을 얻습니다', 'big'); log.info('WORLD', { event: 'king', hp: this.king.hp }); }
    if (this.haz.length) this.haz = this.haz.filter((h) => h.t > this.time);
    for (const L of this.used) L.length = 0; this.used.length = 0; for (const m of this.mobs) { const L = this.grid[ck(m.x, m.z)]; if (!L.length) this.used.push(L); L.push(m); }
    for (const p of this.players) if (p.state === 'alive') { while (p.ups > 0) this.levelBonus(p); this.stepCar(p, dt); }
    this.bump(); if (this.shots.length) this.stepShots(dt); this.stepObjs(dt);
    for (const m of this.mobs) if (!m.dead) this.stepMob(m, dt);
    if (this.later.length) { const now = this.later.filter((l) => l.t <= this.time); if (now.length) { this.later = this.later.filter((l) => l.t > this.time); for (const l of now) l.f(); } }
    this.stepDrops(dt);
    if (this.tick % 15 === 0) { this.spawn(); if (this.tick % 300 === 0) this.fillMap(); }
    this.mobs = this.mobs.filter((m) => !m.dead);
  }
  stepCar(p, dt) {
    const st = p.st;
    if (p.bot) think(this, p, dt);
    if (p.foot) return this.stepFoot(p, dt);
    if (p.warp > 0 && (p.warp -= dt) <= 0) return this.enterLounge(p);
    const g = this.st5(p); this.stepBoost(p, dt);
    if (p.armT > 0 && (p.armT -= dt) <= 0) this.rearm(p); if (p.fixQ.length && p.fixQ[0].t <= this.time) this.refit(p);
    if (this.time - p.hurtT > ST.regenWait[g]) { for (const q of p.parts.values()) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * ST.regen[g] * dt); p.shield = Math.min(st.shield, p.shield + st.shield * 0.25 * dt); }
    { const c = this.core(p); if (c.hp < c.mhp && this.time - (c.hitT ?? -99) > ST.coreWait[g]) c.hp = Math.min(c.mhp, c.hp + c.mhp * ST.coreRegen[g] * dt); }     // 코어는 직접 맞지 않으면 서서히 회복
    for (const q of p.regs) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.04 * dt);
    if (st.lay && !p.zone && (p.layT -= dt * st.lay) <= 0) { p.layT = 9; if (this.objs.reduce((a, o) => a + (o.t === 'mine' && o.own === p.id ? 1 : 0), 0) < 8) this.addObj('mine', { x: p.x - Math.sin(p.a) * (p.rad + 2.5), z: p.z - Math.cos(p.a) * (p.rad + 2.5), own: p.id, ttl: 60 }); }
    if (st.repair) this.mend(p, st.repair * dt);
    // 이동: 몸을 돌리지 않고 앞뒤좌우 어디로든 바로 움직인다. 앞면은 보는 방향(inp.a)을, 없으면 가는 방향을 향한다
    const { mx, mz } = p.inp, mag = p.build || p.warp > 0 ? 0 : Math.min(1, Math.hypot(mx, mz)), dash = p.boost > 0 && p.dash, top = st.top * (dash ? boostMul(p.n) + Math.min(0.5, st.boost) : 1);
    const face = p.build ? p.a : p.inp.a ?? (mag > 0.1 ? Math.atan2(mx, mz) : p.a); p.a = wrap(p.a + clamp(wrap(face - p.a), -st.turn * dt, st.turn * dt));
    const wx = dash ? p.dash[0] * top : mag > 0.1 ? mx * top : 0, wz = dash ? p.dash[1] * top : mag > 0.1 ? mz * top : 0, ax = wx - p.vx, az = wz - p.vz, need1 = Math.hypot(ax, az), can = (dash ? 95 : 62) * clamp(Math.sqrt(20 / st.mass), 0.4, 1.2) * st.acc * dt, u = need1 > can ? can / need1 : 1;
    p.vx += ax * u; p.vz += az * u; p.f = Math.hypot(p.vx, p.vz);
    p.x += p.vx * dt; p.z += p.vz * dt; this.wall(p, p.zone, 2);
    // 충돌: 늘 밀어내지만, 피해는 무게가 ramMass 이상일 때만 속도와 무게에 비례해 준다
    const sp = Math.hypot(p.vx, p.vz), B = p.b, heavy = st.mass >= RULES.ramMass;
    for (const [m] of [...this.near(p.x, p.z, p.rad + 1)]) {
      const [a, b] = this.local(p, m.x, m.z), mr = 0.5 + (m.r * 0.8) / p.sc, x0 = B.x0 - mr, x1 = B.x1 + mr, z0 = B.z0 - mr, z1 = B.z1 + mr;
      if (a < x0 || a > x1 || b < z0 || b > z1) continue;
      if (heavy && sp > 5 && this.time > m.ramT) {
        m.ramT = this.time + 0.35; const q = Math.atan2(wd(m.x - p.x), wd(m.z - p.z));
        this.hitMob(m, sp * 1.7 * st.ram * Math.sqrt(st.mass / 20) * (p.boost > 0 ? 1.8 : 1) * (1 + p.n * 0.06), p, { kb: sp * 1.1, dx: Math.sin(q), dz: Math.cos(q), air: sp > 10 }); this.fx('ram', m.x, m.z);
        if (m.d.boss) { p.vx *= 0.6; p.vz *= 0.6; }
      }
      let [na, nb] = [a, b]; const e = [a - x0, x1 - a, b - z0, z1 - b], i = e.indexOf(Math.min(...e)); if (i === 0) na = x0; else if (i === 1) na = x1; else if (i === 2) nb = z0; else nb = z1;
      if (m.d.boss) { const [wx, wz] = this.world(p, na, nb); p.x += (wd(m.x - wx)) * 0.5; p.z += (wd(m.z - wz)) * 0.5; } else [m.x, m.z] = this.world(p, na, nb);
    }
    if (p.safe) { if (p.build || st.mass) for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.05 * dt); return; }   // 간이 안전구역 안에서는 서로 공격하지 못한다
    if (p.warp > 0) return;                                            // 이동하는 3초 동안은 멈춰 서서 쏘지 않는다
    for (const q of p.guns) { if ((q.cd -= dt * st.rate * q.rate) > 0) continue; q.cd = this.fire(p, q) ? PARTS[q.k].cd : 0.12; if (p.state !== 'alive') return; }
  }
  // 부스터: 게이지(0~100)를 쓰며 빨라진다. 누르고 있는 동안(inp.b) 이어지고, 낮은 레벨일수록 적게 쓴다. 다 쓰면 조금 찰 때까지 쉰다
  stepBoost(p, dt) {
    if (p.inp.b && !p.out && !p.build && (p.boost > 0 || p.bg >= RULES.bgMin)) { if (p.boost <= 0) this.startBoost(p); p.boost = Math.max(p.boost, dt * 1.5); }
    if (p.boost > 0) {
      const m = Math.hypot(p.inp.mx, p.inp.mz); if (m > 0.1) p.dash = [p.inp.mx / m, p.inp.mz / m];
      p.boost -= dt; p.bgT = this.time; p.bg -= boostUse(p.n) * Math.max(0.5, 1 - p.st.boost) * dt; if (p.bg <= 0) { p.bg = 0; p.boost = 0; p.out = true; }
    } else if (this.time - p.bgT > RULES.bgWait) { p.bg = Math.min(100, p.bg + RULES.bgGain * p.st.gain * dt); if (p.bg >= RULES.bgMin * 1.5) p.out = false; }
  }
  startBoost(p) { const m = Math.hypot(p.inp.mx, p.inp.mz); p.dash = m > 0.1 ? [p.inp.mx / m, p.inp.mz / m] : [Math.sin(p.a), Math.cos(p.a)]; this.fx('boost', p.x, p.z, { who: p.id }); }
  // 부서진 무기 자동 복구(레벨 20까지)
  refit(p) {
    const o = p.fixQ.shift(), c = p.st.mass + PARTS[o.k].m <= massCap(p.n + 1) && autoSpot(p.parts, o.k);
    if (c) { p.parts.set(key(...c), { x: c[0], y: c[1], z: c[2], k: o.k, lv: o.lv, f: o.f, hp: 0.5 }); this.recalc(p); this.msg(p, `${josa(PARTS[o.k].name, '이', '가')} 복구되었습니다`, 'good'); } else this.stockUp(p, o.k, o.lv, o.f || 1);
    log.info('BUILD', { event: 'refit', player: p.name, part: o.k, lv: o.lv, mounted: !!c, time: this.time });
  }
  // 안전구역: 아바타로 걷고 뛴다. 기지는 정비대에서 저절로 수리된다
  stepFoot(p, dt) {
    const { mx, mz } = p.inp, g = Math.min(1, Math.hypot(mx, mz)), on = !p.build && g > 0.1;
    if (on) p.a = wrap(p.a + clamp(wrap(Math.atan2(mx, mz) - p.a), -14 * dt, 14 * dt));
    p.vx += ((on ? mx * 8.5 : 0) - p.vx) * Math.min(1, dt * 14); p.vz += ((on ? mz * 8.5 : 0) - p.vz) * Math.min(1, dt * 14); p.x += p.vx * dt; p.z += p.vz * dt;
    if (p.jy > 0 || p.jv > 0) { p.jv -= 26 * dt; p.jy += p.jv * dt; if (p.jy <= 0) p.jy = p.jv = 0; }
    p.x = clamp(p.x, wd(LOUNGE.cx - LOUNGE.hx), LOUNGE.cx + LOUNGE.hx); p.z = clamp(p.z, -LOUNGE.hz, LOUNGE.hz);
    for (const [x, z, r] of [[...LOUNGE.shop, 3.2], ...LOUNGE.pads.map((q) => [...q, 3.4])]) { const a = wd(p.x - LOUNGE.cx) - x, b = wd(p.z - z), d = Math.hypot(a, b) || 0.01; if (d < r) { p.x = LOUNGE.cx + x + (a / d) * r; p.z = z + (b / d) * r; } }
    for (const q of p.parts.values()) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.3 * dt); p.shield = p.st.shield;
    const t0 = p.loungeT; p.loungeT -= dt; if (t0 > 15 && p.loungeT <= 15) this.msg(p, '15초 뒤 안전구역에서 나갑니다', 'warn');
    if (p.loungeT <= 0) this.leaveLounge(p);
  }
  bump() {
    const L = this.players.filter((p) => p.state === 'alive');
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], R = Math.min(a.rad, 3 * a.sc) + Math.min(b.rad, 3 * b.sc), d = Math.hypot(wd(a.x - b.x), wd(a.z - b.z)) || 0.01; if (d > R || a.zone !== b.zone || a.foot || b.foot) continue;
      const ux = (wd(b.x - a.x)) / d, uz = (wd(b.z - a.z)) / d, v = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz, k = b.st.mass / (a.st.mass + b.st.mass), o = R - d;
      a.x -= ux * o * k; a.z -= uz * o * k; b.x += ux * o * (1 - k); b.z += uz * o * (1 - k);
      if (v > 3) {
        const hit = (p, q, m) => p.st.mass >= RULES.ramMass && this.hitCar(q, p.x, p.z, v * 7 * p.st.ram * m * (p.boost > 0 ? 1.8 : 1), p);
        hit(a, b, 1 - k); hit(b, a, k); a.vx -= ux * v * k * 1.3; a.vz -= uz * v * k * 1.3; b.vx += ux * v * (1 - k) * 1.3; b.vz += uz * v * (1 - k) * 1.3; this.fx('ram', a.x + ux * R * 0.5, a.z + uz * R * 0.5, { big: 1 });
      }
    }
  }
  wall(o, zone, r) {
    if (!zone) { o.x = wd(o.x); o.z = wd(o.z); }                       // 끝을 넘으면 반대쪽 끝에서 이어진다
  }
  // 몬스터는 유저를 쫓지 않는다. 태어난 자리 둘레(7칸)를 돌아다니고, 공격 범위에 들어온 유저만 공격한다
  stepMob(m, dt) {
    if (m.far === undefined || (m.tg && (m.tg.state !== 'alive' || m.tg.zone !== m.zone)) || (this.tick + m.id) % 10 === 0) {
      m.tg = null; let bd = m.d.boss ? 22 : m.d.shoot ? m.d.shoot + 4 : 10, far = true;
      for (const p of this.players) if (p.state === 'alive' && p.zone === m.zone) { const d = Math.hypot(wd(p.x - m.x), wd(p.z - m.z)); if (d < 60) far = false; if (d < bd) { bd = d; m.tg = p; } }
      m.far = far;
    }
    if (m.far && Math.abs(m.kx) + Math.abs(m.kz) < 0.4 && m.k !== 'king') return;                     // 아무도 못 보는 몬스터는 쉬게 해 계산을 줄인다
    m.air = Math.max(0, m.air - dt); m.slow -= dt;
    if (Math.abs(m.kx) + Math.abs(m.kz) > 0.4) { const n = Math.hypot(m.kx, m.kz); if (n > 22) { m.kx *= 22 / n; m.kz *= 22 / n; } m.x += m.kx * dt; m.z += m.kz * dt; const f = Math.exp(-6 * dt); m.kx *= f; m.kz *= f; }
    if (m.stun > 0) { m.stun -= dt; this.wall(m, m.zone, m.r); return; }
    m.cd -= dt; m.wt -= dt;
    if (m.wt <= 0) { m.wt = 2.5 + this.R() * 4; const a = this.R() * TAU, r = this.R() * 7; m.wx = m.hx + Math.sin(a) * r; m.wz = m.hz + Math.cos(a) * r; }
    const dx = wd(m.wx - m.x), dz = wd(m.wz - m.z), L = Math.hypot(dx, dz), v = L > 0.5 ? (m.d.spd * 0.45 * (m.slow > 0 ? 0.4 : 1) * (0.88 + m.seed * 0.24)) / L : 0; let a = 0, b = 0;
    for (const o of this.grid[ck(m.x, m.z)]) if (o !== m) { const u = wd(m.x - o.x), w = wd(m.z - o.z), q = u * u + w * w, R = m.r + o.r; if (q < R * R && q > 1e-4) { const t = 0.7 / Math.sqrt(q); a += u * t; b += w * t; } }
    m.x += (dx * v + clamp(a, -3, 3)) * dt; m.z += (dz * v + clamp(b, -3, 3)) * dt; this.wall(m, m.zone, m.r);
    const p = m.tg; if (!p) return; const e = this.edge(p, m.x, m.z), shoot = m.d.shoot;
    if (m.cd > 0) return;
    if (m.k === 'king' || (m.d.boss && (e > 3 || m.d.ring))) return this.bossAct(m, p, e);
    if (shoot ? e < shoot : e < m.r + 0.6) {
      m.cd = shoot ? 2.4 : 1.1;
      if (shoot) this.lob(m, p.x + p.vx * 0.5 + (this.R() - 0.5) * 2, p.z + p.vz * 0.5 + (this.R() - 0.5) * 2, 1.3, m.atk, 16);
      else { this.fx('bite', m.x, m.z, { id: m.id }); this.hitCar(p, m.x, m.z, m.atk, null, { m }); }
    }
  }
  lob(m, x, z, r, dmg, spd) {
    const t = Math.max(0.45, Math.hypot(wd(x - m.x), wd(z - m.z)) / spd);
    this.haz.push({ x, z, r, t: this.time + t }); this.fx('lob', m.x, m.z, { k: m.k, tx: r1(x), tz: r1(z), t: r2(t), r });
    this.after(t, () => { for (const p of this.players) if (p.state === 'alive' && p.zone === m.zone && this.edge(p, x, z) < r) this.hitCar(p, x, z, dmg, null); });
  }
  bossAct(m, p, e) {
    if (e > 34) { m.cd = 0.5; return; }
    const king = m.k === 'king'; m.cd = king ? 2 : 3.2; const q = this.R();
    if ((king && q < 0.35) || (m.d.ring && q < 0.5)) { const a = this.R() * TAU; for (let i = 0; i < 14; i++) for (const r of king ? [7, 13] : [8]) this.lob(m, m.x + Math.sin(a + i * TAU / 14 + r) * r, m.z + Math.cos(a + i * TAU / 14 + r) * r, 2, m.atk, 11); }
    else if (king && q < 0.55) for (let i = 0; i < 8; i++) this.addMob(this.pickMob(9), m.x + Math.sin(i) * 5, m.z + Math.cos(i) * 5, 10);
    else for (let i = 0; i < (king ? 5 : 2); i++) this.lob(m, p.x + p.vx * 0.6 + (this.R() - 0.5) * i * 5, p.z + p.vz * 0.6 + (this.R() - 0.5) * i * 5, king ? 3 : 2.4, m.atk, 15);
  }
  stepDrops(dt) {
    for (const d of this.drops) {
      d.ttl -= dt; d.wait -= dt; if (d.wait > 0) continue;
      if (d.to && d.to.state !== 'alive') d.to = null;
      if (!d.to) for (const p of this.players) if (p.state === 'alive' && !p.foot && Math.abs(wd(p.x - d.x)) < 30 && this.canTake(p, d)) { const q = Math.hypot(wd(p.x - d.x), wd(p.z - d.z)); if (q < p.st.magnet + Math.max(1.5, p.rad)) { d.to = p; d.v0 = 8; break; } }
      if (d.to) { const p = d.to, a = wd(p.x - d.x), b = wd(p.z - d.z), q = Math.hypot(a, b); d.v0 = (d.v0 || 10) + 60 * dt; if (q < 1.6 || q < d.v0 * dt) { d.ttl = 0; this.collect(p, d); } else { d.x += (a / q) * d.v0 * dt; d.z += (b / q) * d.v0 * dt; } }
    }
    this.drops = this.drops.filter((d) => d.ttl > 0);
  }

  // ───────────── 입력
  setInput(id, m) { const p = this.players[id]; if (!p || p.bot) return; const f = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0); p.inp = { mx: f(m.mx), mz: f(m.mz), ...(Number.isFinite(m.a) ? { a: wrap(m.a) } : {}), ...(Number.isFinite(m.ax) && Number.isFinite(m.az) ? { ax: clamp(m.ax, -RULES.aimMax, RULES.aimMax), az: clamp(m.az, -RULES.aimMax, RULES.aimMax) } : {}), ...(m.b ? { b: 1 } : {}), ...(m.f ? { f: 1 } : {}) }; }   // ax, az: 커서 조준점(내 기지 기준), b: 부스터, f: 누르고 쏘기
  setBot(id, on) { const p = this.players[id]; if (p) { p.bot = on; p.build = false; p.inp = { mx: 0, mz: 0 }; p.dirty = true; } }
  watch(id, t) { const p = this.players[id]; if (p && p.state !== 'alive' && this.players[t]?.state === 'alive') p.watch = t; }
  shopBuy(p, m) {
    const pay = (c) => { if (p.gold < c) return false; p.gold -= c; return true; }, k = String(m.k);
    if (m.s === 'item' && Object.hasOwn(ITEMS, k)) { if (!pay(itemCost(k, p.n + 1))) return '돈이 부족합니다'; p.items[k] = (p.items[k] || 0) + 1; }
    else if (m.s === 'box' && Object.hasOwn(BOXES, k)) { if (!pay(offPrice(BOXES[k].cost, p.n + 1))) return '돈이 부족합니다'; this.openBox(p, k); }
    else if (m.s === 'part') { const q = p.stock[m.i]; if (!q) return '이미 팔린 물건입니다'; if (!pay(offPrice(partCost(q.k, q.lv), p.n + 1))) return '돈이 부족합니다'; p.stock[m.i] = null; this.give(p, q.k, q.lv); }
    else if (m.s === 'mat' && Object.hasOwn(PARTS, k) && PARTS[k].cost) { if (!pay(offPrice(PARTS[k].cost, p.n + 1))) return '돈이 부족합니다'; this.stockUp(p, k, 1, 1); }
    else return '없는 물건입니다';
    log.info('SHOP', { event: 'buy', player: p.name, kind: m.s, item: k, left: p.gold }); return true;
  }
  calmOf(p) { return p.mark > this.time ? RULES.markCalm : ST.calm[this.st5(p)]; }
  cmd(id, m) {
    const p = this.players[id];
    if (!p || p.state !== 'alive' || !Object.hasOwn(COMMANDS, String(m.c))) return false;
    const r = COMMANDS[m.c](this, p, m);
    if (typeof r === 'string') { this.msg(p, r, 'bad'); this.toMe(p, { e: 'deny' }); log.debug('BUILD', { event: 'rejected', player: p.name, cmd: m.c, reason: r }); return false; }
    p.dirty = true; return r !== false;
  }

  // ───────────── 사건과 스냅샷
  fx(e, x, z, o = {}) { this.events.push({ e, x: r1(x), z: r1(z), ...o }); }
  msg(p, m, k = 'info') { this.events.push({ e: 'msg', m, k, to: p ? p.id : -1 }); }
  toMe(p, o) { this.events.push({ ...o, to: p.id }); }
  flushEvents() { this.events.length = 0; }
  // 곧 부서질 부품의 번호(차체 전송 순서). 없으면 0
  // 기지 전체 파괴율 0~1: 부서져 사라진 부품과 남은 부품이 잃은 체력의 비율
  wreck(p) { let h = 0, m = p.lost; for (const q of p.parts.values()) if (PARTS[q.k].type !== 'lift') { h += Math.max(0, q.hp); m += q.mhp; } return p.state === 'alive' ? clamp(1 - h / m, 0, 1) : 1; }
  lowParts(p) { let L = 0, i = 0; for (const q of p.parts.values()) { if (q.hp < q.mhp * RULES.lowHp && PARTS[q.k].type !== 'lift') (L ||= []).push(i); i++; } return L; }
  snapshot(id, full) {
    const me = this.players[id], v = me.state === 'alive' ? me : this.players[me.watch] || me, X = v.x, Z = v.z, inR = (o, r) => Math.abs(wd(o.x - X)) < r && Math.abs(wd(o.z - Z)) < r;
    if (full) me.seen = {};
    const s = { t: 'snap', time: r2(this.time), cam: v.id, kt: r1(this.kingT), P: [], M: [], D: [], B: [], ev: [] };
    for (const p of this.players) {
      const near = p.state === 'alive' && p.zone === v.zone && true, c = this.core(p);
      s.P.push([p.id, r2(p.x), r2(p.z), r2(p.a), p.state === 'alive' ? 1 : 0, r2(Math.max(0, c.hp / c.mhp)), p.power, p.zone, (p.boost > 0 ? 1 : 0) | (p.mark > this.time ? 2 : 0) | (p.shield > 1 ? 4 : 0) | (p.build ? 8 : 0) | (p.foot ? 32 : 0) | (p.safe ? 64 : 0) | (p.warp > 0 ? 128 : 0), r1(p.foot ? p.jy : p.f || 0), p.ver, p.kills, p.n + 1, near ? this.lowParts(p) : 0, near ? r2(this.wreck(p)) : 0, r2(p.sc)]);
      if (near && me.seen[p.id] !== p.ver) { me.seen[p.id] = p.ver; s.B.push([p.id, p.ver, [...p.parts.values()].map((q) => [q.x, q.y, q.z, PART_KEYS.indexOf(q.k), q.lv, q.evo ? 1 : 0]), p.parts.body]); }
    }
    for (const m of this.mobs) if (m.zone === v.zone && inR(m, 56)) s.M.push([m.id, MOB_KEYS.indexOf(m.k), r1(m.x), r1(m.z), r2(m.hp / m.mhp), (m.elite ? 1 : 0) | (m.slow > 0 ? 2 : 0) | (m.stun > 0 ? 4 : 0), r2(m.air)]);
    for (const d of this.drops) if (inR(d, 60)) s.D.push([d.id, PICKUPS.indexOf(d.t), r1(d.x), r1(d.z), d.t === 'part' ? PART_KEYS.indexOf(d.k) : d.t === 'item' ? ITEM_KEYS.indexOf(d.k) : d.v > 3 ? 1 : 0, d.own === id && this.time < d.lock ? 1 : 0]);
    s.O = v.zone ? [] : this.objs.filter((o) => inR(o, 58)).map((o) => [o.id, OBJS.indexOf(o.t), o.x, o.z, o.r, o.own, o.k ? MOB_KEYS.indexOf(o.k) : -1, o.ttl < 1e6 ? Math.ceil(o.ttl) : 0, o.g ?? -1]);
    let n = 0; for (const e of this.events) if (e.to === undefined ? (!e.zone && e.zone !== 0 ? true : e.zone === v.zone) && inR(e, e.e === 'pj' || e.e === 'pe' ? 85 : 60) && (e.e !== 'hit' || n++ < 50) : e.to === id || e.to < 0) s.ev.push(e);
    const fo = this.focusOf(me); s.my = { tg: fo ? [fo.parts ? 1 : 0, fo.id] : 0, wr: r2(this.wreck(me)), life: r1(this.age(me) * 60), cr: Math.round(this.core(me).hp), cm: Math.round(this.core(me).mhp), sh: Math.round(me.shield), sm: Math.round(me.st.shield), xp: r2(me.xp / need(me.n)), gold: Math.floor(me.gold), lt: Math.ceil(me.loungeT), wp: r1(me.warp), cw: r1(Math.max(0, this.calmOf(me) - (this.time - me.pvpT))), cq: this.calmOf(me), safe: me.safe, bg: Math.round(me.bg), out: me.out ? 1 : 0, hits: this.time < me.hitsT ? me.hits : 0, ko: this.time < me.koT ? me.ko : 0, hp: [...me.parts.values()].map((q) => Math.round((q.hp / q.mhp) * 100)) };
    if (this.king && !this.king.dead) s.king = [r1(this.king.x), r1(this.king.z), r2(this.king.hp / this.king.mhp)];
    if ((full || this.tick % 15 < 2) && !v.zone) {                      // 먼 곳은 가끔만 보낸다: K = 모든 맵 요소(초당 2번), F = 먼 몬스터(종류, x, z 를 이어 붙인 목록)
      s.K = this.objs.map((o) => [o.id, OBJS.indexOf(o.t), o.x, o.z, o.r, o.own, o.g ?? -1]);
    }
    if ((full || this.tick % 30 < 2) && !v.zone) {                      // 초당 1번. 다가가는 동안 비지 않도록 30칸 밖부터 넉넉히 보내고, 겹치는 것은 화면 쪽에서 거른다
      s.F = []; for (const m of this.mobs) if (!m.zone && !inR(m, 30) && Math.hypot(wd(m.x - X), wd(m.z - Z)) < 318) s.F.push(MOB_KEYS.indexOf(m.k) + (m.elite ? 50 : 0), Math.round(m.x), Math.round(m.z));
    }
    if (full || me.dirty) {
      me.dirty = false; const st = me.st;
      s.me = { state: me.state, n: me.n, power: me.power, inv: me.inv, relics: me.relics, items: me.items, stock: me.stock, body: me.parts.body, auto: me.auto, build: me.build, parts: [...me.parts.values()].map((q) => [q.x, q.y, q.z, q.k, q.lv, q.evo ? 1 : 0, q.f || 1]), pol: me.pol,
        st: { mass: r1(st.mass), load: st.load, cap: massCap(me.n + 1), size: r2(st.size), pspd: r2(st.pspd), top: r1(st.top), crit: r2(st.crit), armor: r2(Math.min(0.75, st.armor)), over: r2(st.over), dmg: r2(st.dmg), rate: r2(st.rate), range: r2(st.range), area: r2(st.area), proj: st.proj }, kills: me.kills, pk: me.pk, cleared: me.cleared, koBest: me.koBest, crowns: me.crowns, dealt: Math.round(me.dealt) };
      s.names = this.players.map((p) => ({ name: p.name, bot: p.bot }));
    }
    return s;
  }
}

const take = (g, p, k, lv) => { const h = `${k}:${lv}`; if ((p.inv[h] || 0) > 0) { g.stockUp(p, k, lv, -1); return true; } const c = Object.hasOwn(PARTS, k) && lv === 1 && PARTS[k].cost; if (c && p.gold >= c) { p.gold -= c; return true; } return false; };
const COMMANDS = {
  // 짧게 누르면 0.7초 부스터. 누르고 있으면 setInput 의 b 로 이어진다
  boost(g, p) { if (p.foot) { if (p.jy > 0) return false; p.jv = 9.5; return true; } if (p.bg < RULES.bgMin || p.out || p.boost > 0 || p.build || p.warp > 0) return false; p.boost = 0.7; g.startBoost(p); },
  use: (g, p) => g.use(p),
  // 안전구역으로 이동(T). 다른 유저와 ST.calm초 동안 싸우지 않았을 때만, warpT초 뒤에 옮겨진다. 안에서 누르면 떠났던 자리로 나온다
  warp(g, p) {
    if (p.foot) return g.leaveLounge(p);
    if (p.warp > 0) { p.warp = 0; g.msg(p, '안전구역 이동을 취소했습니다', 'info'); return true; }
    const w = g.calmOf(p) - (g.time - p.pvpT); if (w > 0) return `다른 유저와 싸운 직후에는 이동할 수 없습니다. ${Math.ceil(w)}초 뒤에 다시 누르세요`;
    p.warp = RULES.warpT; p.boost = 0; g.fx('warp', p.x, p.z, { who: p.id }); log.info('WORLD', { event: 'warp_start', player: p.name, wait: RULES.warpT, time: g.time }); return true;
  },
  // 클릭한 몬스터나 기지를 공격 대상으로 지정. 빈 곳을 클릭하면 풀린다
  target(g, p, m) {
    if (p.zone) return false; const id = Number(m.id), t = m.k === 'mob' ? g.mobs.find((q) => q.id === id && !q.dead) : m.k === 'car' && Number.isInteger(id) && id !== p.id ? g.players[id] : null; p.focus = t || null; const ok = g.focusOf(p);
    log.info('COMBAT', { event: 'focus', player: p.name, target: ok ? ok.name || ok.k : 'none', time: g.time }); return !!ok || m.k === 'none';
  },
  buy(g, p, m) { return p.foot ? g.shopBuy(p, m) : '상점은 안전구역에 있습니다'; },
  sell(g, p, m) { const h = `${m.k}:${Number(m.lv)}`; if (!p.foot || !Object.hasOwn(p.inv, h)) return false; const v = Math.floor(partCost(m.k, Number(m.lv)) * RULES.sell); g.stockUp(p, m.k, Number(m.lv), -1); p.gold += v; log.info('SHOP', { event: 'sell', player: p.name, item: h, gold: v }); return true; },
  item(g, p, m) {
    const k = String(m.k); if (!Object.hasOwn(ITEMS, k) || !(p.items[k] > 0)) return false;
    if (p.zone && k !== 'repair') return '필드에서만 쓸 수 있습니다';
    const at = (d) => { const s = Math.sin(p.a), c = Math.cos(p.a); return { x: p.x + s * d, z: p.z + c * d, own: p.id }; }, back = -(p.rad + 2.5);
    if (k === 'repair') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.4); g.fx('level', p.x, p.z); }
    else if (k === 'safe') { const w = p.safeCd - g.time; if (w > 0) return `간이 안전구역은 ${Math.ceil(w)}초 뒤에 다시 쓸 수 있습니다`; p.safeCd = g.time + ST.safeCd[g.st5(p)]; g.addObj('safe', { ...at(0), ttl: ST.safeT[g.st5(p)] }); } else if (k === 'lava') g.addObj('lava', { ...at(back - 3), ttl: 25 }); else if (k === 'turret') g.addObj('turret', { ...at(back), ttl: 30 });
    else if (k === 'mine') for (const d of [-0.5, 0, 0.5]) { const s = p.a + d; g.addObj('mine', { x: p.x + Math.sin(s) * back * 1.2, z: p.z + Math.cos(s) * back * 1.2, own: p.id, ttl: 90 }); }
    else if (k === 'bundle') { const o = at(p.rad + 5); g.addObj('boss', { x: o.x, z: o.z, own: p.id, g: g.st5(p) }); }
    if (--p.items[k] <= 0) delete p.items[k]; g.msg(p, `${ITEMS[k].name} 사용`, 'good'); log.info('ITEM', { event: 'use', player: p.name, item: k, x: p.x, z: p.z, time: g.time });
  },
  build(g, p, m) { p.build = !!m.on; p.vx *= 0.3; p.vz *= 0.3; },
  auto(g, p, m) { p.auto = !!m.on; },
  // 코어 옮기기: 본체 크기의 정육면체 안에서만
  place(g, p, m) {
    if (m.k === 'core') { const c = g.core(p), why = whyNotCore(p.parts, m.x, m.y, m.z); if (why) return why; p.parts.delete(key(c.x, c.y, c.z)); c.x = m.x; c.y = m.y; c.z = m.z; p.parts.set(key(c.x, c.y, c.z), c); for (const o of loose(p.parts)) { p.parts.delete(key(o.x, o.y, o.z)); g.stockUp(p, o.k, o.lv, o.f || 1); } g.recalc(p); g.fx('place', p.x, p.z); return true; }
    const { k, x, y, z } = m, lv = Number(m.lv) || 1; if (!Object.hasOwn(PARTS, String(k)) || lv < 1 || lv > RULES.maxLv) return '알 수 없는 부품입니다';
    const on = p.parts.get(key(x, y, z));
    if (on && on.k === k && on.lv === lv && g.canFuse(k, lv)) { const c = fuseGold(p.n + 1, lv); if ((on.f || 1) + 1 >= FUSE.n[lv] && p.gold < c) return `합성에 돈 ${c}이 필요합니다`; if (!take(g, p, k, lv)) return '부품이 부족합니다'; const a = p.auto; p.auto = false; g.addCopy(p, on); p.auto = a; return true; }
    // 5등급 연마: 같은 무기 3등급 하나와 돈으로 그 종류의 5등급 피해를 올린다
    if (on && on.k === k && on.lv === RULES.maxLv && lv === 3 && PARTS[k].dmg) { const n = p.pol[k] || 0, c = Math.round(RULES.polGold * RULES.polUp ** n); if (n >= RULES.polMax) return '연마는 10번까지입니다'; if (p.gold < c) return `연마에 돈 ${c}이 필요합니다`; if (!take(g, p, k, lv)) return '부품이 부족합니다'; p.gold -= c; p.pol[k] = n + 1; g.msg(p, `${PARTS[k].name} 연마 +${n + 1}`, 'good'); log.info('BUILD', { event: 'polish', player: p.name, part: k, n: n + 1, gold: c }); return true; }
    const why = whyNot(p.parts, k, x, y, z); if (why) return why; if (PARTS[k].type !== 'lift' && p.st.mass + PARTS[k].m > massCap(p.n + 1)) return `레벨 ${p.n + 1}의 무게 한도는 ${massCap(p.n + 1)}입니다`;
    if (!take(g, p, k, lv)) return PARTS[k].cost ? '돈이 부족합니다' : '보관함에 없는 부품입니다';
    p.parts.set(key(x, y, z), { x, y, z, k, lv, hp: RULES.placeHp }); g.recalc(p); g.fx('place', p.x, p.z);
  },
  remove(g, p, m) {
    if (PARTS[p.parts.get(key(m.x, m.y, m.z))?.k]?.type === 'lift' && [...p.parts.values()].filter((q) => PARTS[q.k].type === 'lift').length <= 4) return '바퀴는 최소 4개가 있어야 합니다. 새 장치를 먼저 다세요';
    const h = key(m.x, m.y, m.z), q = p.parts.get(h); if (!q || q.k === 'core') return q ? '코어는 뗄 수 없습니다' : false;
    if (q.hp < q.mhp * 0.35) return '많이 부서진 부품은 수리된 뒤에 뗄 수 있습니다';
    p.parts.delete(h); const off = loose(p.parts); g.stockUp(p, q.k, q.lv, q.f || 1);
    for (const o of off) { p.parts.delete(key(o.x, o.y, o.z)); g.stockUp(p, o.k, o.lv, o.f || 1); }
    g.recalc(p); if (off.length) g.msg(p, `이어진 부품 ${off.length}개도 보관함으로 옮겼습니다`, 'info');
  },
  // 보관함 부품을 모두 알맞은 자리에
  mountAll(g, p) {
    let n = 0; const ord = { block: 0, lift: 1, weapon: 2, util: 3 };
    for (const h of Object.keys(p.inv).sort((a, b) => ord[PARTS[a.split(':')[0]].type] - ord[PARTS[b.split(':')[0]].type])) { const [k, lv] = h.split(':'); while ((p.inv[h] || 0) > 0 && g.mount(p, k, +lv)) { g.stockUp(p, k, +lv, -1); n++; } }
    g.msg(p, n ? `부품 ${n}개를 달았습니다` : '달 수 있는 자리가 없습니다', n ? 'good' : 'bad');
  },
  // 부서진 기본 블록·바퀴를 돈으로 복구(레벨 20까지 무료)
  rebuild(g, p, m) {
    let n = 0; for (let r = 0; r < 3; r++) for (const [k, x, y, z] of baseOf(p.parts)) if (!whyNot(p.parts, k, x, y, z) && (ST.freeFix[g.st5(p)] || take(g, p, k, 1))) { p.parts.set(key(x, y, z), { x, y, z, k, lv: 1, hp: RULES.placeHp }); n++; }
    if (n) g.recalc(p); if (!m.quiet) g.msg(p, n ? `차체 ${n}칸을 복구했습니다` : '복구할 곳이 없거나 돈이 부족합니다', n ? 'good' : 'info'); return n > 0;
  },
};
export { isFrame };
