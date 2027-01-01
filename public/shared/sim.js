// VERSION: v13.0.0 — 2027-01-01 — 방벽 반지름(dockR), 돈 수리(fix)와 상한 정도 기억(stow), 스킬·아이템 4칸(charge·ready·addItem), 벽 한 종류, 레벨이 맞으면 바로 치는 꾸러미(canHit), 모두 해제(strip)
// 게임 규칙 엔진. 화면·통신을 모르며 서버와 브라우저(혼자 하기)가 같은 코드를 돌린다. 모든 난수는 시드에서 나온다.
import { TICK, RULES, PARTS, WEAPONS, UTILS, PART_KEYS, STATS, ABIL, abilCost, FORMS, FORM_MUL, FORM_PAIR, formOf, ultOf, baseXp, baseCost, matXp, itemXp, addXp, needXp, canFeed, canTrait, ptsOf, parseKey, trN, ITEMS, ITEM_KEYS, BOXES, DRAWS, DRAW_P, OBJS, BUNDLE, TIERS, inTier, tierText, WALLS, wallTier, fixCost, bundleRec, reachCap, reachAt, allRound, DIRS, DIR_A, sizeAt, lightOf, CLASSES, CLASS_KEYS, MOBS, MOB_KEYS, PICKUPS, DIFF, mobHpMul, mobAtkMul, mobTotal, speedAt, rangeAt, bodyGain, SHIP_NAMES, shipStage, wd, lvMul, partHp, josa, isGun, isWall, gunMul, maxLvOf, midOf, footOf, footStep, mixOf, rollMix, subOf, partName, invKey, EL, DASHES } from './data.js';
import { key, whyNot, autoSpot, roomFor, baseOf, CORE_AT, usedN, dirOf, boxOf, bodyN, coreOf, hullLines, partAt, touching } from './build.js';
import { think } from './bot.js';
import { log } from './log.js';

const TAU = Math.PI * 2, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const TEST_FOES = RULES.maxPlayers - 1, hyp = (a, b) => Math.sqrt(a * a + b * b);   // Math.hypot 보다 빠르다. 틱마다 수만 번 부르는 곳에 쓴다
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 특성 가운데 맞은 적에게 걸리는 것: c 공격 둔화, f 지속 피해, r 방어 무시, d 무력화 확률(발사 간격과 탄 수로 나눠 초당 확률을 맞춘다)
const hexOf = (mx, per = 1) => { const c = trN(mx, 'c'), f = trN(mx, 'f'), r = trN(mx, 'r'), d = trN(mx, 'd'); return c || f || r || d ? { c: c * 0.06, f: f * 0.08, r: r * 0.08, d: Math.min(0.5, d * 0.05 * per) } : null; };
export const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const mulberry = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const CELL = 4, GN = (RULES.half * 2) / CELL, gi = (i) => ((i % GN) + GN) % GN, ck = (x, z) => gi(Math.floor(x / CELL)) * GN + gi(Math.floor(z / CELL));   // 격자도 양쪽 끝이 이어진다

export class Game {
  // sandbox: 혼자 하기에서만 켠다. 켜지 않으면 COMMANDS.test 가 모두 거절된다(온라인 방은 켜지 않는다)
  constructor(slots, { seed = (Math.random() * 1e9) | 0, difficulty = 'normal', sandbox = false, test = {}, hull = 'land' } = {}) {
    this.ship = hull === 'ship';                                       // 본체 모양: 네모(land) 또는 배(ship). 한 판의 모두에게 같다
    this.seed = seed; this.R = mulberry(seed); this.diff = DIFF[difficulty] ? difficulty : 'normal'; this.D = DIFF[this.diff];
    this.time = 0; this.tick = 0; this.nid = 1; this.king = null; this.kingT = RULES.kingAt; this.kingN = 0;
    this.mobs = []; this.drops = []; this.later = []; this.events = []; this.objs = []; this.haz = []; this.grid = Array.from({ length: GN * GN }, () => []); this.used = [];
    const N = Math.min(slots.length, RULES.maxPlayers), c = RULES.half * 0.72, at = Array.from({ length: N }, (_, i) => { const a = ((i + 0.5) / N) * TAU; return [r1(Math.sin(a) * c), r1(Math.cos(a) * c)]; });   // 원 둘레에 고르게
    this.players = slots.slice(0, RULES.maxPlayers).map((s, i) => this.addPlayer(i, s, at[i]));
    this.sandbox = sandbox; this.tested = false; this.foeStop = false; this.mobMode = 'act';
    if (sandbox) { this.setFoes(test.foes ?? TEST_FOES); this.setMoves(test); }
    this.fillMap(); for (let i = 0; i < 20; i++) this.spawn();
    log.info('INIT', { event: 'game_start', hull, seed, difficulty: this.diff, players: this.players.map((p) => `${p.name}/${p.cls}${p.bot ? '/AI' : ''}`).join(',') });
  }

  // ───────────── 유저와 차량
  addPlayer(id, s, [x, z]) {
    const cls = CLASSES[s.cls] ? s.cls : CLASS_KEYS[Math.floor(this.R() * CLASS_KEYS.length)];   // 고르지 않으면 무작위
    const p = { id, name: s.name, cls, bot: !!s.bot, state: 'alive', x, z, a: Math.atan2(-x, -z), vx: 0, vz: 0, inp: { mx: 0, mz: 0 },
      parts: new Map(), inv: {}, pt: {}, ab: {}, sp: 0, items: { safe: 1, mine: 1 }, auto: true, build: false, gold: 60, n: 0, xp: 0, safe: false, struckT: -99, dockT: 0, boxN: [0, 0],
      shield: 0, domeT: 0, chT: 0, chV: 0, dp: 0, dr: 0, dotN: 0, dotBy: null, hurtT: -99, boost: 0, fuel: 100, hold: false, burnT: -99, us: [], uk: [], uc: {}, ut: {}, ultT: 0, its: ['safe', 'mine', null, null], wear: {}, ultOn: 0, ultN: 0, hits: 0, hitsT: 0, ko: 0, koT: 0, koBest: 0, kills: 0, pk: 0, cleared: 0, dealt: 0, crowns: 0, born: this.time, diedT: 0, lost: 0, layT: 5, last: null, lastT: -99, focus: null, dashK: null, ultS: null, ultF: '', dk: 'base', ds: '', dsT: 0,
      ver: 0, dirty: true, seen: {}, ai: {}, watch: id };
    p.parts.body = 0; p.parts.ship = this.ship; { const [x, y, z] = CORE_AT; p.parts.set(key(x, y, z), { x, y, z, k: 'core', lv: 1, hp: 1 }); }
    for (const [k, a, b, c] of baseOf()) p.parts.set(key(a, b, c), { x: a, y: b, z: c, k, lv: 1, hp: 1 });
    this.recalc(p);
    { const L = [...WEAPONS], got = []; for (let i = 0; i < RULES.startGuns; i++) got.push(L.splice(Math.floor(this.R() * L.length), 1)[0]); for (const k of got) this.give(p, k, 1); log.info('BUILD', { event: 'start_guns', player: p.name, cls, guns: got.join(','), mounted: p.guns.length }); }
    for (const q of p.parts.values()) q.hp = q.mhp;
    p.shield = p.st.shield;
    return p;
  }
  // ───────────── 테스트 설정(혼자 하기 전용)
  // 상대 수 0~19. 줄이면 전리품 없이 사라지고(off), 늘리면 처음부터 다시 들어온다. 뒤 번호부터 빼므로 스냅샷의 번호가 어긋나지 않는다
  setFoes(n) {
    n = clamp(Math.round(Number(n)) || 0, 0, this.players.length - 1); const was = this.foes; this.foes = n;
    for (const p of this.players) if (p.id > 0) {
      if (p.id > n && !p.off) { p.off = true; p.state = 'dead'; p.diedT = this.time; p.focus = null; p.build = false; p.ultOn = 0; }
      else if (p.id <= n && p.off) { p.off = false; this.respawn(p.id); }
    }
    if (n !== this.players.length - 1) this.tested = true; if (was !== undefined || this.tested) log.info('WORLD', { event: 'test_foes', before: was ?? 'none', after: n, time: this.time }); return n;
  }
  // foeMove: act(평소대로) | stop(움직이지도 쏘지도 않음). mobs: act | stop | none(몬스터가 새로 나오지 않음)
  setMoves({ foeMove, mobs }) {
    const b = `${this.foeStop ? 'stop' : 'act'}/${this.mobMode}`; if (foeMove === 'act' || foeMove === 'stop') this.foeStop = foeMove === 'stop';
    if (this.foeStop) for (const p of this.players) if (p.bot && p.state === 'alive') { p.inp = { mx: 0, mz: 0 }; p.boost = 0; p.hold = false; p.focus = null; this.undock(p); }
    if (['act', 'stop', 'none'].includes(mobs)) { this.mobMode = mobs; if (mobs === 'none') { for (const m of this.mobs) m.dead = true; this.king = null; this.kingT = Math.max(this.kingT, this.time + 60); } }
    const a = `${this.foeStop ? 'stop' : 'act'}/${this.mobMode}`; if (a !== 'act/act') this.tested = true; if (a !== b) log.info('WORLD', { event: 'test_moves', before: b, after: a, time: this.time });
  }
  // 상대를 내 둘레로 불러온다. 쓰러진 상대도 다시 세운다
  gather(me) {
    let n = 0; for (const p of this.players) if (p.id !== me.id && !p.off) {
      if (p.state !== 'alive') this.respawn(p.id); this.undock(p);
      const a = me.a + (n % 8 + (n >> 3) * 0.5) * (TAU / 8), r = 17 + (n >> 3) * 11 + me.rad; p.x = wd(me.x + Math.sin(a) * r); p.z = wd(me.z + Math.cos(a) * r); p.vx = p.vz = 0; p.a = wrap(a + Math.PI); n++;
    }
    return n;
  }
  // 난이도 기준: 유저마다 '이번 생에서 살아남은 분'. 다시 시작한 유저 곁에는 약한 몬스터가 나온다
  age(p) { return ((p.state === 'alive' ? this.time : p.diedT) - p.born) / 60; }
  minAt(x, z) { let b = null, bd = 1e9; for (const p of this.players) if (p.state === 'alive') { const d = hyp(wd(p.x - x), wd(p.z - z)); if (d < bd) { bd = d; b = p; } } return b ? this.age(b) : 0; }
  // 처음부터 다시: 같은 세계의 안전한 빈자리에서 레벨 1 기본 기지로. o 로 이름·직업을 바꿔 자리를 넘겨받을 수 있다
  respawn(id, o = {}) {
    const p = this.players[id]; if (!p || (p.state === 'alive' && !o.force)) return false;
    let x, z, n = 0; const lim = RULES.half, far = (L, r) => L.every((q) => Math.hypot(wd(q.x - x), wd(q.z - z)) > r);
    do { x = r1((this.R() * 2 - 1) * lim); z = r1((this.R() * 2 - 1) * lim); } while (++n < 80 && (Math.hypot(x, z) < 30 || !far(this.objs, 14) || !far(this.players.filter((q) => q !== p && q.state === 'alive'), n < 50 ? 60 : 35) || (this.king && !far([this.king], 60))));
    for (const m of this.mobs) if (m.k !== 'king' && !m.bundle && Math.hypot(wd(m.x - x), wd(m.z - z)) < 40) m.dead = true;     // 이전 세기의 무리를 비워 새 기지에 맞는 무리가 들어오게 한다
    const lives = (p.lives || 0) + 1, ver = p.ver, f = this.addPlayer(id, { name: o.name || p.name, cls: o.cls, bot: o.bot ?? p.bot }, [x, z]);
    Object.assign(p, f, { ver: ver + f.ver + 1, lives, dirty: true }); if (this.king?.dm) this.king.dm[id] = 0;
    for (const q of this.players) q.dirty = true;
    log.info('WORLD', { event: 'respawn', player: p.name, cls: p.cls, bot: p.bot, lives, x, z, time: this.time }); return true;
  }
  // 능력치(점수로 올림) + 기지 능력(돈으로 올림) + 직업
  rel(p, k) { return (p.pt[k] || 0) * (STATS[k]?.v || 0) + (p.ab[k] || 0) * (ABIL[k]?.v || 0) + (CLASSES[p.cls].mod[k] || 0); }

  // 조립이 바뀔 때만 부른다: 칸 수·출력·무기 목록 재계산
  recalc(p) {
    const [bx0, bx1, bz0, bz1] = boxOf(p.parts);
    let val = 0, heart = 1; const body = bodyN(p.parts), used = usedN(p.parts);
    const st = { range: rangeAt(p.n) * (1 + this.rel(p, 'range')), crit: 0.05 + this.rel(p, 'crit'), critd: 1 + this.rel(p, 'critd'), armor: this.rel(p, 'armor'), vamp: 0, coin: 1 + this.rel(p, 'luck'), lay: 0, acc: 1, turn: 1, rate: 1 + this.rel(p, 'rate'), dmg: 1 + this.rel(p, 'dmg'), area: 1 + this.rel(p, 'area'), boss: 1 + this.rel(p, 'boss'), regen: this.rel(p, 'regen'), ram: 1 + this.rel(p, 'ram'), kb: 1 + this.rel(p, 'kb'), shield: this.rel(p, 'dome'), repair: 0, magnet: 3.2 + this.rel(p, 'magnet'), boost: this.rel(p, 'fuel'), fast: 0, ultGain: 1 };
    const hull = 1 + this.rel(p, 'hull'), b = { x0: bx0, x1: bx1, z0: bz0, z1: bz1, y1: 1 };
    p.guns = []; p.regs = []; p.bubs = []; const all = [...p.parts.values()]; for (const q of all) if (q.k === 'heart') heart += PARTS.heart.v * (1 + (q.lv - 1) * 0.7);
    for (const q of all) {
      const d = PARTS[q.k], m = partHp(q.k, q.lv, q.mx) * hull * (q.k === 'core' ? heart : 1);
      if (q.mhp && q.mhp !== m) q.hp *= m / q.mhp; else if (!q.mhp) { q.hp = m * (q.hp ?? 1); if (d.type !== 'lift') p.lost = Math.max(0, p.lost - m); }
      q.mhp = m; if (q.k === 'wall') { q.wt = WALLS[wallTier(q.lv)]; if (q.wt.regrow) p.regs.push(q); }
      b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.z0 = Math.min(b.z0, q.z); b.z1 = Math.max(b.z1, q.z); b.y1 = Math.max(b.y1, q.y);
      if (d.type === 'lift') continue;
      if (d.type === 'util') {
        const v = d.v * (1 + (q.lv - 1) * 0.7); val += 6 * lvMul(q.lv) ** 0.8;
        if (q.k === 'engine') { st.acc += v; st.turn += v; } else if (q.k === 'radar') st.crit += v; else if (q.k === 'lens') st.dmg += v; else if (q.k === 'plate') st.armor += v; else if (q.k === 'vamp') st.vamp += v; else if (q.k === 'mint') st.coin += v; else if (q.k === 'layer') st.lay += v; else if (q.k === 'battery') { st.rate += v; st.ultGain += 0.2 * q.lv; }
        else if (q.k === 'repair') st.repair += v; else if (q.k === 'shield') { q.sm = v; if (q.sh === undefined) { q.sh = p.ver ? 0 : v; q.shT = p.ver ? this.time + RULES.domeCd : 0; } q.sh = Math.min(v, q.sh); p.bubs.push(q); } else if (q.k === 'magnet') st.magnet += v; else if (q.k === 'booster') { st.boost += v; st.fast += v; }
      } else if (d.type === 'weapon') {
        q.dir = dirOf(p.parts, q); p.guns.push(q);
      } else if (q.k !== 'core') val += partHp(q.k, q.lv) / 120; else val += d.hp / 120;
    }
    for (const q of p.guns) {
      let crew = 0; const d = PARTS[q.k], mx = q.mx = q.mx?.includes(d.el) ? q.mx : d.el + (q.mx || ''); for (const u of all) if (u.k === 'crew' && touching(u, q)) crew += PARTS.crew.v * (1 + (u.lv - 1) * 0.5);
      q.form = formOf(mx); q.cd ??= this.R() * d.cd;
      // 특성: 공속 +8%, 탄 개수 = 반 위력 탄 0.25발, 범위 +8%와 터지는 탄. 공격력 특화는 gunMul 에, 맞은 적에게 걸리는 것은 hex 에 있다. 변형하면 피해 +25%
      q.rate = Math.min(1 + crew, 2) * (1 + 0.08 * trN(mx, 's')); q.pw = gunMul(q.lv, mx) * (q.form ? FORM_MUL : 1); q.bar = 0.25 * trN(mx, 'b'); q.sp = trN(mx, 'a'); q.ar = 1 + 0.08 * q.sp; q.rr = trN(mx, 'r'); q.sub = subOf(mx); q.hex = hexOf(mx, d.cd / (d.n || (q.k === 'poison' ? 8 : 1)));
      val += 20 * q.pw * q.rate * (1 + q.bar * 0.5) * (1 + q.sp * 0.08 + (trN(mx, 'c') + trN(mx, 'f') + q.rr + trN(mx, 'd')) * 0.06);
    }
    // 스킬 칸: 무기 종류마다 하나. 직접 고른 것(uk)을 그 칸에 두고, 남은 칸은 레벨이 높은 무기부터 채운다. 같은 무기가 여럿이면 레벨이 가장 높은 것의 모습을 따른다
    { const B = new Map(); for (const q of p.guns) { const b = B.get(q.k); if (!b || q.lv > b.lv || (q.lv === b.lv && q.form && !b.form)) B.set(q.k, q); } const us = Array(RULES.ultSlots).fill(null); p.uk.forEach((k, i) => { const q = B.get(k); if (q) { us[i] = { k, f: q.form }; B.delete(k); } });
      const L = [...B.values()].sort((a, b) => b.lv - a.lv); for (let i = 0; i < us.length; i++) if (!us[i] && L.length) { const q = L.shift(); us[i] = { k: q.k, f: q.form }; } p.us = us;
      const U = all.filter((q) => PARTS[q.k].type === 'util'); p.dk = (U.find((q) => q.k === p.dashK) || U.reduce((b, q) => (!b || q.lv > b.lv ? q : b), null))?.k || 'base'; }
    const H = this.ship ? hullLines(body, p.n + 1) : null, size = Math.sqrt(12 / used);
    st.cells = used; st.body = body; st.light = lightOf(used, body); st.top = speedAt(p.n) * (1 + RULES.lightTop * st.light);   // 속도는 레벨이 정하고, 빈칸이 많으면 빨라진다
    p.sz = H ? sizeAt(p.n) : 1; p.H = H; if (H) { b.x0 = 0.5 - H.B; b.x1 = H.B - 0.5; b.z0 = H.zs + 0.5; b.z1 = H.zb - 0.5; }        // 배: 충돌 범위는 보이는 선체와 같다
    st.grip = clamp(size, 0.4, 1.2) * st.acc; st.turn = clamp(6 * size, 2.4, 6) * st.turn;
    p.st = st; p.b = b; p.rad = (Math.max(-b.x0, b.x1, -b.z0, b.z1) + 0.5) * p.sz; p.poly = H ? H.poly : [[b.x0 - 0.5, b.z0 - 0.5], [b.x1 + 0.5, b.z0 - 0.5], [b.x1 + 0.5, b.z1 + 0.5], [b.x0 - 0.5, b.z1 + 0.5]]; p.br = Math.max(...p.poly.map(([x, z]) => Math.hypot(x, z))) * p.sz;
    p.reach = 0; for (const q of p.guns) { const [gx, gz] = this.gunAt(p, q); p.reach = Math.max(p.reach, this.gunReach(p, q) + Math.hypot(gx, gz) * p.sz); }   // 배 가운데에서 가장 멀리 닿는 거리
    p.power = Math.round(val * st.dmg * st.rate);
    p.shield = Math.min(p.shield, st.shield); p.ver++; p.dirty = true;
  }
  // 부품 칸 ↔ 맵 좌표. sz = 배 크기 배율(local 의 결과는 칸 단위)
  world(p, x, z) { const s = Math.sin(p.a) * p.sz, c = Math.cos(p.a) * p.sz; return [p.x + c * x + s * z, p.z - s * x + c * z]; }
  local(p, x, z) { const s = Math.sin(p.a) / p.sz, c = Math.cos(p.a) / p.sz, a = wd(x - p.x), b = wd(z - p.z); return [c * a - s * b, s * a + c * b]; }
  // 점에서 기지 겉면까지의 거리. 배는 앞이 좁아지는 선체 모양 그대로 잰다
  edge(p, x, z) {
    const [a, b] = this.local(p, x, z), B = p.b, H = p.H; if (H) return hyp(Math.max(0, Math.abs(a) - H.half(b)), Math.max(H.zs - b, 0, b - H.zb)) * p.sz;
    return hyp(Math.max(B.x0 - 0.5 - a, 0, a - B.x1 - 0.5), Math.max(B.z0 - 0.5 - b, 0, b - B.z1 - 0.5));
  }
  // 무기가 공격을 시작하는 자리(칸 단위): 차지한 칸의 가운데
  gunAt(p, q) { return midOf(q); }
  // 닿는 거리. a(맵 방향)를 주면 그쪽으로 닿는 거리: 무기가 바라보는 쪽을 벗어나면 짧아진다
  gunReach(p, q, a) { return a === undefined || allRound(q.k) ? reachCap(PARTS[q.k].range * p.st.range) : reachAt(q.k, p.st.range, wrap(a - p.a - DIR_A[q.dir])); }
  // (x, z)에 놓인 무기가 대상 t 를 쏠 수 있는지. e = 대상 겉면까지의 거리
  inReach(p, q, x, z, t, e) { const a = wd(t.x - x), b = wd(t.z - z), min = PARTS[q.k].min; return (!min || a * a + b * b > min * min) && e < (allRound(q.k) ? this.gunReach(p, q) : this.gunReach(p, q, Math.atan2(a, b))); }
  core(p) { return p.co && p.parts.get(key(p.co.x, p.co.y, p.co.z)) === p.co ? p.co : (p.co = coreOf(p.parts) || p.co); }
  // 본체를 c 칸 넓힌다. 실제로 늘어난 칸 수를 돌려준다
  growBody(p, c = 1) {
    const n0 = bodyN(p.parts), n = Math.min(RULES.maxBody, n0 + c); p.parts.body = n - RULES.baseBody;
    this.recalc(p); if (n > n0) log.info('BUILD', { event: 'body', player: p.name, cells: n, gained: n - n0 }); return n - n0;
  }
  // 치운 부품을 빈자리로 옮긴다. 자리가 없으면 보관함으로. 보관함에 넣은 수를 돌려준다
  shift(p, L) { let n = 0; for (const q of L) { const s = autoSpot(p.parts, q.k, q.lv); if (s) { [q.x, q.y, q.z] = s; p.parts.set(key(...s), q); } else { this.stow(p, q); n++; } } return n; }
  // 자동 배치: 큰 무기, 무기, 유틸은 가운데부터, 벽은 가장자리로 다시 놓는다
  arrange(p) {
    const L = [...p.parts.values()].filter((q) => q.y === 1 && q.k !== 'core'), c = this.core(p), o = (q) => (isGun(q.k) ? 0 : PARTS[q.k].type === 'util' ? 1 : 2);
    for (const q of [c, ...L]) p.parts.delete(key(q.x, q.y, q.z)); [c.x, c.y, c.z] = CORE_AT; p.parts.set(key(...CORE_AT), c);
    const n = this.shift(p, L.sort((a, b) => o(a) - o(b) || b.lv - a.lv)); this.recalc(p); log.info('BUILD', { event: 'arrange', player: p.name, parts: L.length, stored: n, time: this.time });
  }

  // 부품 획득: 자동 장착이면 알맞은 자리에 단다. 같은 부품이 있어도 합치지 않는다(경험치는 feed 명령으로만 넣는다)
  give(p, k, lv, n = 1, mx = '', xp = 0) {
    for (let i = 0; i < n; i++) if (!(p.auto && this.mount(p, k, lv, mx, xp))) this.stockUp(p, k, lv, 1, mx, xp);
    p.dirty = true;
  }
  stockUp(p, k, lv, n, mx = '', xp = 0) { const h = invKey(k, lv, mixOf(k, lv, mx), xp); p.inv[h] = (p.inv[h] || 0) + n; if (p.inv[h] <= 0) delete p.inv[h]; const W = p.wear[h]; if (W && W.length > (p.inv[h] || 0)) { W.length = p.inv[h] || 0; if (!W.length) delete p.wear[h]; } p.dirty = true; }
  // 단 부품을 떼어 보관함에 넣는다. 상한 정도를 기억해(가장 많이 상한 것부터) 떼었다 다시 달아도 공짜로 낫지 않는다
  stow(p, q) { const h = invKey(q.k, q.lv, mixOf(q.k, q.lv, q.mx), q.xp), at = key(q.x, q.y, q.z); if (p.parts.get(at) === q) p.parts.delete(at); this.stockUp(p, q.k, q.lv, 1, q.mx, q.xp); const f = q.mhp ? q.hp / q.mhp : 1; if (f < 0.995) { (p.wear[h] ||= []).push(f); p.wear[h].sort((a, b) => a - b); } }
  // 보관함에서 하나 꺼낸다. 남은 체력의 비율을 돌려준다
  unstow(p, k, lv, mx, xp) { const h = invKey(k, lv, mixOf(k, lv, mx), xp), f = p.wear[h]?.shift() ?? 1; if (p.wear[h] && !p.wear[h].length) delete p.wear[h]; this.stockUp(p, k, lv, -1, mx, xp); return f; }
  // 아이템을 얻는다. 처음 얻은 종류는 빈 칸이나 다 쓴 칸에 들어간다
  addItem(p, k, n = 1) { p.items[k] = (p.items[k] || 0) + n; if (!p.its.includes(k)) { let i = p.its.indexOf(null); if (i < 0) i = p.its.findIndex((o) => !p.items[o]); if (i >= 0) p.its[i] = k; } p.dirty = true; }
  mount(p, k, lv, mx = '', xp = 0, hp = 0.8) {
    const d = PARTS[k];
    let s = autoSpot(p.parts, k, lv), moved = []; if (!s && d.type !== 'block') { const r = roomFor(p.parts, k, lv); if (r) { s = r[0]; for (const q of r[1]) p.parts.delete(key(q.x, q.y, q.z)); moved = r[1]; } }   // 빈칸이 없으면 벽을 치운다
    if (!s) return false;
    p.parts.set(key(...s), { x: s[0], y: s[1], z: s[2], k, lv, mx: mixOf(k, lv, mx), xp, hp }); this.shift(p, moved); this.recalc(p); return true;
  }
  // 강화 대상·재료 찾기: { x, y, z } 는 단 부품, { k, lv, mx, xp } 는 보관함 부품
  part(p, r) {
    if (!r || typeof r !== 'object') return null; if (Number.isInteger(r.x)) { const q = partAt(p.parts, r.x, r.y, r.z); return q && q.k !== 'core' ? { q, k: q.k, lv: q.lv, mx: q.mx || '', xp: q.xp || 0 } : null; }
    const k = String(r.k), lv = Number(r.lv), xp = Number(r.xp) || 0; if (!Object.hasOwn(PARTS, k) || !(lv >= 1 && lv <= maxLvOf(k))) return null; const mx = mixOf(k, lv, String(r.mx || '')); return (p.inv[invKey(k, lv, mx, xp)] || 0) > 0 ? { k, lv, mx, xp } : null;
  }
  // 바뀐 레벨·특성·경험치를 부품(단 것이든 보관함이든)에 적는다. 커져서 자리가 모자라면 이유를 돌려준다
  rewrite(p, a, lv, mx, xp) {
    if (!a.q) { const f = this.unstow(p, a.k, a.lv, a.mx, a.xp), h = invKey(a.k, lv, mx, xp); this.stockUp(p, a.k, lv, 1, mx, xp); if (f < 1) (p.wear[h] ||= []).push(f); return true; }
    const q = a.q; if (footStep(a.k, lv) !== footStep(a.k, a.lv)) {
      const room = roomFor(p.parts, a.k, lv, q, true); if (!room) return `${RULES.wideLv}레벨부터 ${footOf({ k: a.k, lv }).length}칸을 차지합니다. 기지 레벨을 올려 칸을 늘리세요`;
      const [at, out] = room; for (const o of [q, ...out]) p.parts.delete(key(o.x, o.y, o.z)); [q.x, q.y, q.z] = at; q.lv = lv; p.parts.set(key(...at), q); const n = this.shift(p, out); if (out.length) this.msg(p, `커진 무기에 밀려 부품 ${out.length}개를 옮겼습니다${n ? ` (${n}개는 보관함)` : ''}`, 'info');
    }
    q.lv = lv; q.mx = mx; q.xp = xp; return true;
  }
  // 경험치 넣기: b 는 { gold } 돈, { item } 1회용 아이템, 그 밖에는 부품. 문자열을 돌려주면 거절
  feed(p, ra, b, all) {
    const a = this.part(p, ra); if (!a) return '강화할 부품이 없습니다'; if (!canFeed(a.k)) return `${josa(PARTS[a.k].name, '은', '는')} 강화되지 않습니다`; if (a.lv >= maxLvOf(a.k)) return '이미 최고 레벨입니다'; if (!b || typeof b !== 'object') return '재료를 고르세요';
    let v = 0, use, name, back = () => {}; const left = () => { let n = -a.xp; for (let l = a.lv; l < maxLvOf(a.k); l++) n += needXp(a.k, l); return n; };
    if (b.gold) { const c = Math.min(p.gold, Math.ceil(left() / RULES.goldXp), Math.floor(Number(b.gold)) || 0); v = Math.floor(c * RULES.goldXp + 1e-6); if (v < 1) return '돈이 부족합니다'; name = `gold:${c}`; use = () => { p.gold -= c; }; }
    else if (b.item) { const k = String(b.item); if (!Object.hasOwn(ITEMS, k) || !(p.items[k] > 0)) return '없는 아이템입니다'; v = itemXp(k); name = k; use = () => { if (--p.items[k] <= 0) delete p.items[k]; }; }
    else {
      const o = this.part(p, b), same = o && !o.q && !a.q && invKey(a.k, a.lv, a.mx, a.xp) === invKey(o.k, o.lv, o.mx, o.xp); if (!o) return '재료가 없습니다'; if (a.q && a.q === o.q) return '자기 자신은 재료로 쓸 수 없습니다';
      if (o.q && PARTS[o.k].type === 'lift') return '바퀴는 재료로 쓸 수 없습니다'; const h = invKey(o.k, o.lv, o.mx, o.xp), have = o.q ? 1 : p.inv[h] - (same ? 1 : 0), each = matXp(o.k, o.lv, o.xp); if (have < 1) return '자기 자신은 재료로 쓸 수 없습니다';
      const c = all ? Math.min(have, Math.ceil(left() / each)) : 1; v = each * c; name = `${h}x${c}`; if (o.q) { p.parts.delete(key(o.q.x, o.q.y, o.q.z)); back = () => p.parts.set(key(o.q.x, o.q.y, o.q.z), o.q); use = () => {}; } else use = () => this.stockUp(p, o.k, o.lv, -c, o.mx, o.xp);
    }
    const [lv, xp] = addXp(a.k, a.lv, a.xp, v), w0 = p.power, r = this.rewrite(p, a, lv, a.mx, xp); if (r !== true) { back(); return r; } use(); this.recalc(p);
    if (lv > a.lv) { this.fx('level', p.x, p.z); this.msg(p, `${partName(a.k, lv, a.mx)} 달성!`, 'good'); }
    this.toMe(p, { e: 'feed', up: lv > a.lv, k: a.k, lv, mx: a.mx, xp, v, at: a.q ? [a.q.x, a.q.y, a.q.z] : 0 });
    log.info('BUILD', { event: 'feed', player: p.name, part: invKey(a.k, a.lv, a.mx, a.xp), mat: name, xp: v, after: invKey(a.k, lv, a.mx, xp), power_before: w0, power_after: p.power, time: this.time }); return true;
  }
  // 특성 올리기: 무기 레벨이 하나 오를 때마다 받은 점수로 고른 특성을 한 단계 올린다. 조건을 채우면 모습과 필살기가 바뀐다
  trait(p, ra, e) {
    const a = this.part(p, ra); if (!a || !isGun(a.k)) return '무기에만 특성이 있습니다'; e = String(e);
    if (!canTrait(a.k, a.lv, a.mx, e)) return !Object.hasOwn(EL, e) ? '없는 특성입니다' : trN(a.mx, e) >= RULES.traitMax ? '이미 끝까지 올린 특성입니다' : ptsOf(a.k, a.lv, a.mx) < 1 ? '무기 레벨을 올리면 특성 점수를 얻습니다' : '특성 자리가 없습니다. 무기 레벨을 더 올리세요';
    const mx = a.mx + e, f0 = formOf(a.mx), f1 = formOf(mx), w0 = p.power; this.rewrite(p, a, a.lv, mx, a.xp); this.recalc(p);
    if (f1 !== f0) { this.fx('level', p.x, p.z); this.msg(p, `${josa(PARTS[a.k].name, '이', '가')} ${FORMS[f1].name}의 모습으로 바뀌었습니다! 필살기: ${FORMS[f1].ult}`, 'big'); }
    this.toMe(p, { e: 'trait', form: f1 !== f0, k: a.k, lv: a.lv, mx, xp: a.xp, at: a.q ? [a.q.x, a.q.y, a.q.z] : 0 });
    log.info('BUILD', { event: 'trait', player: p.name, part: a.k, lv: a.lv, trait: e, step: trN(mx, e), before: a.mx || 'none', after: mx, form_before: f0 || 'none', form_after: f1 || 'none', power_before: w0, power_after: p.power, time: this.time }); return true;
  }
  // 기지 경험치: 몬스터나 상대를 잡으면 얻는다. 가득 차면 저절로 레벨이 오른다
  gainXp(p, v) { if (p.state !== 'alive') return; p.xp += v; while (p.xp >= baseXp(p.n + 1)) { p.xp -= baseXp(p.n + 1); this.levelUp(p, 'xp'); } }
  // 기지 레벨업. by: xp 경험치가 가득 참 | gold 남은 경험치만큼 돈을 냄 | test. 칸이 늘고 능력치 점수 1을 받는다
  levelUp(p, by = 'gold') {
    const c = by === 'gold' ? baseCost(p.n + 1, p.xp) : 0; if (p.gold < c) return `돈이 ${Math.ceil(c - p.gold)} 부족합니다`;
    const w0 = p.power, sg0 = shipStage(p.n + 1); p.gold -= c; if (by === 'gold') p.xp = 0; p.n++; p.sp++; const b = this.growBody(p, bodyGain(p.n)), lv = p.n + 1, sg = shipStage(lv);
    if (this.ship && sg > sg0) { this.msg(p, `배가 ${josa(SHIP_NAMES[sg], '으로', '로')} 커졌습니다!`, 'big'); log.info('BUILD', { event: 'ship_stage', player: p.name, before: SHIP_NAMES[sg0], after: SHIP_NAMES[sg], level: lv, body_cells: bodyN(p.parts), time: this.time }); }
    this.fx('level', p.x, p.z); this.toMe(p, { e: 'lvup', n: lv, b });
    log.info('PICK', { event: 'level_up', player: p.name, level: lv, by, cost: c, gold_left: Math.floor(p.gold), body_cells: bodyN(p.parts), points: p.sp, size: r2(sizeAt(p.n)), speed: r1(p.st.top), range: r2(p.st.range), reach: r1(p.reach), power_before: w0, power_after: p.power, time: this.time }); return true;
  }

  // ───────────── 정비: 배 둘레에 방벽을 세우고 그 안에서 고친다(수리는 돈으로 한다, fix). 안에서는 서로 공격하지 못하고 아무도 들어오지 못한다
  dockWait(p) { return Math.max(0, RULES.calm - (this.time - p.struckT)); }   // 정비를 시작할 수 있을 때까지 남은 시간
  dockR(p) { return Math.ceil(Math.max(p.br + RULES.dockGap, p.reach + RULES.dockOut)); }   // 방벽의 반지름: 가장 멀리 닿는 사거리까지 안에 들어온다
  // 모두 고치는 값. q 를 주면 그 부품만
  fixAll(p, q) { let c = 0; for (const o of q ? [q] : p.parts.values()) if (o.y === 1 && o.hp < o.mhp) c += fixCost(o.k, o.lv, p.n, o.hp / o.mhp); return Math.ceil(c - 1e-6); }
  // 돈을 내고 고친다. 돈이 모자라면 낸 만큼만 고루 낫는다. 문자열을 돌려주면 거절
  fix(p, q) {
    const c = this.fixAll(p, q); if (!c) return '고칠 부품이 없습니다'; const pay = Math.min(c, Math.floor(p.gold)); if (pay < 1) return '돈이 부족합니다'; const f = pay / c, w0 = this.wreck(p); let n = 0;
    for (const o of q ? [q] : p.parts.values()) if (o.hp < o.mhp) { o.hp += (o.mhp - o.hp) * f; n++; } p.gold -= pay; this.fx('level', p.x, p.z); this.msg(p, f < 1 ? `돈이 모자라 ${Math.round(f * 100)}%만 수리했습니다` : '수리했습니다', f < 1 ? 'warn' : 'good');
    log.info('BUILD', { event: 'fix', player: p.name, part: q ? q.k : 'all', parts: n, cost: pay, full_cost: c, gold_left: Math.floor(p.gold), wreck_before: r2(w0), wreck_after: r2(this.wreck(p)), time: this.time }); return true;
  }
  dock(p) {
    const w = this.dockWait(p); if (p.build) return true; if (w > 0) return `공격받은 직후에는 정비할 수 없습니다. ${Math.ceil(w)}초 동안 더 피하세요`; if (p.ultOn > 0) return '필살기를 쓰는 동안에는 정비할 수 없습니다';
    p.build = p.safe = true; p.hold = false; p.boost = 0; p.focus = null; p.vx = p.vz = p.f = 0; p.dp = p.dotN = 0; p.dockT = RULES.dockT; p.dirty = true; this.fx('dock', p.x, p.z, { who: p.id, r: r1(this.dockR(p)) });
    log.info('WORLD', { event: 'dock', player: p.name, since_hit: r1(Math.min(999, this.time - p.struckT)), wall: r1(this.dockR(p)), gold: Math.floor(p.gold), time: this.time }); return true;
  }
  undock(p) { if (!p.build) return true; p.build = p.safe = false; p.dirty = true; this.fx('undock', p.x, p.z, { who: p.id, r: r1(this.dockR(p)) }); log.info('WORLD', { event: 'undock', player: p.name, gold: Math.floor(p.gold), power: p.power, time: this.time }); return true; }
  stepDock(p, dt) {
    p.vx = p.vz = p.f = 0; p.ds = ''; p.born += dt;                       // 정비하는 시간은 생존 시간에 넣지 않는다(몬스터도 그만큼 강해지지 않는다)
    p.shield = p.st.shield; p.domeT = 0; for (const b of p.bubs) { b.sh = b.sm; b.shT = 0; } p.fuel = Math.min(100, p.fuel + RULES.boostFill * dt);
    const R = this.dockR(p); for (const [m] of [...this.near(p.x, p.z, R)]) { const a = wd(m.x - p.x), b = wd(m.z - p.z), d = hyp(a, b) || 1; m.x = wd(p.x + (a / d) * (R + m.r)); m.z = wd(p.z + (b / d) * (R + m.r)); }
    if (p.bot || this.players.filter((q) => !q.bot && !q.off).length < 2) return; const t0 = p.dockT; p.dockT -= dt; if (t0 > 15 && p.dockT <= 15) this.msg(p, '15초 뒤 방벽이 사라집니다', 'warn'); if (p.dockT <= 0) this.undock(p);
  }
  // 방벽: 다른 배를 밖으로 밀어낸다
  fence(p, L) {
    const R = this.dockR(p); for (const q of L) if (q !== p && !q.build) {
      const x = wd(q.x - p.x), z = wd(q.z - p.z), far = R + q.br; if (x > far || x < -far || z > far || z < -far) continue; const e = this.edge(q, p.x, p.z) - R; if (e >= 0) continue;
      const d = hyp(x, z), ux = d > 0.01 ? x / d : 1, uz = d > 0.01 ? z / d : 0, k = Math.min(-e, 0.8), v = q.vx * ux + q.vz * uz; q.x = wd(q.x + ux * k); q.z = wd(q.z + uz * k); if (v < 0) { q.vx -= ux * v; q.vz -= uz * v; }
    }
  }

  // ───────────── 맵 요소: 꾸러미·함정·설치물
  addObj(t, o = {}) {
    let { x, z } = o, n = 0; const lim = RULES.half;
    if (x === undefined) do { x = (this.R() * 2 - 1) * lim; z = (this.R() * 2 - 1) * lim; } while (++n < 40 && (this.objs.some((q) => Math.hypot(wd(q.x - x), wd(q.z - z)) < 9) || this.players.some((p) => Math.hypot(wd(p.x - x), wd(p.z - z)) < 16)));
    const q = { id: this.nid++, t, x: r1(wd(x)), z: r1(wd(z)), r: { mine: 5.5, lava: 4.5, tower: 8, safe: 8, turret: 15 }[t] || 2, own: -1, ttl: 1e9, cd: 2 + this.R() * 2, n: 0, ...(o.own === undefined ? {} : { own: o.own }), ...(o.ttl ? { ttl: o.ttl } : {}) };
    if (BUNDLE[t]) { q.g = o.g ?? this.pickTier(); q.k = o.k || (t === 'boss' ? ['ogre', 'gslime', 'lich'][Math.floor(this.R() * 3)] : this.pickMob(TIERS[q.g].min)); }
    this.objs.push(q); return q;
  }
  fillMap() { const c = {}; for (const o of this.objs) if (o.own < 0) c[o.t] = (c[o.t] || 0) + 1; for (const [t, n] of [['mid', RULES.mids], ['boss', RULES.bosses], ['mine', RULES.mines], ['lava', RULES.lavas], ['tower', RULES.towers]]) for (let i = c[t] || 0; i < n; i++) this.addObj(t); }
  pickTier() { let r = this.R(); for (let i = 0; i < TIERS.length; i++) if ((r -= TIERS[i].w) < 0) return i; return 0; }
  // 꾸러미를 지키는 몬스터를 깨운다. 기지 레벨이 단계의 범위(inTier)에 드는 유저가 쏘면 바로 나온다. 대장을 돌려준다
  canHit(p, o) { return inTier(o.g, p.n + 1); }
  openBundle(p, o) {
    this.objs.splice(this.objs.indexOf(o), 1); const min = TIERS[o.g].min, boss = o.t === 'boss', n = boss ? 14 : 12, L = [];
    const m = this.addMob(o.k, o.x, o.z, min, { elite: !boss }); m.hp = m.mhp = Math.round(m.hp * (boss ? 1.3 : 1)); m.bundle = o.t; m.stun = 0.8;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = 5 + this.R() * 4; L.push(this.addMob(boss ? this.pickMob(min) : this.R() < 0.6 ? 'goblin' : o.k, o.x + Math.sin(a) * r, o.z + Math.cos(a) * r, min)); }
    for (const q of L) q.stun = 0.5; this.fx('meteor', o.x, o.z, { r: 7 }); this.msg(p, `${BUNDLE[o.t].name}의 ${MOBS[o.k].name}${boss ? '' : ' 대장'} 등장!`, boss ? 'big' : 'info'); for (const q of this.players) if (q.focus === o) q.focus = m;
    log.info('WORLD', { event: 'bundle_open', type: o.t, tier: o.g + 1, mob: o.k, player: p.name, level: p.n + 1, range: tierText(o.g), power: p.power, rec: bundleRec(o.t, o.g), time: this.time }); return m;
  }
  stepObjs(dt) {
    for (const p of this.players) p.safe = p.build;
    for (const o of this.objs) {
      if ((o.ttl -= dt) <= 0) { this.fx('die', o.x, o.z, { k: 'slime' }); continue; }
      if (o.t === 'mid' || o.t === 'boss') continue;
      const own = o.own >= 0 ? this.players[o.own] : null, min = own ? this.age(own) : this.minAt(o.x, o.z), cars = this.players.filter((p) => p.state === 'alive' && Math.abs(wd(p.x - o.x)) < o.r + 6 && Math.abs(wd(p.z - o.z)) < o.r + 6);
      if (o.t === 'safe') {
        for (const p of cars) if (Math.hypot(wd(p.x - o.x), wd(p.z - o.z)) < o.r) p.safe = true;
        for (const [m] of this.near(o.x, o.z, o.r)) { const a = wd(m.x - o.x), b = wd(m.z - o.z), d = Math.hypot(a, b) || 1; m.x = o.x + (a / d) * (o.r + m.r); m.z = o.z + (b / d) * (o.r + m.r); }
      } else if (o.t === 'mine') {
        if (!cars.some((p) => p !== own && !p.safe && this.edge(p, o.x, o.z) < 0.9)) { if (!own || ![...this.near(o.x, o.z, 0.8)].length) continue; }
        o.ttl = 0; this.fx('meteor', o.x, o.z, { r: o.r }); this.areaHurt(own, o.x, o.z, o.r, 26 * mobAtkMul(min), 3, 70 * mobHpMul(min));
      } else if ((o.cd -= dt) <= 0) {
        if (o.t === 'lava') { o.cd = 0.5; for (const p of cars) if (p !== own && this.edge(p, o.x, o.z) < o.r - 1) this.hitCar(p, o.x, o.z, 6 * mobAtkMul(min), own); for (const [m] of [...this.near(o.x, o.z, o.r)]) if (own) this.hitMob(m, 10 * mobHpMul(min), own); }
        else if (o.t === 'tower') { o.cd = 3; if (!cars.some((p) => this.edge(p, o.x, o.z) < o.r)) { o.cd = 0.4; continue; } this.fx('warn', o.x, o.z, { r: o.r, t: 0.9 }); this.haz.push({ x: o.x, z: o.z, r: o.r, t: this.time + 0.9 }); this.after(0.9, () => { if (!this.objs.includes(o)) return; this.fx('frost', o.x, o.z, { r: o.r }); this.areaHurt(null, o.x, o.z, o.r, 11 * mobAtkMul(min), 2, 30 * mobHpMul(min)); }); }
        else if (o.t === 'turret') { const q = own && this.target(own, o.x, o.z, o.r); o.cd = q ? 0.18 : 0.3; if (q) { this.fx('shot', o.x, o.z, { k: 'mg', y: 1.4, tx: r1(q.x), tz: r1(q.z), who: own.id, i: '', v: 0 }); this.strike(own, q, 5 * mobHpMul(min), { dx: 0, dz: 0, x: o.x, z: o.z }); } }
      }
    }
    if (this.objs.some((o) => o.ttl <= 0)) this.objs = this.objs.filter((o) => o.ttl > 0);
  }
  // 함정 폭발: 범위 안의 모든 차량과 몬스터에게 피해
  areaHurt(own, x, z, r, dmg, hits, mobDmg) {
    for (const p of this.players) if (p !== own && p.state === 'alive' && this.edge(p, x, z) < r) for (let i = 0; i < hits; i++) this.hitCar(p, x + (this.R() - 0.5) * 3, z + (this.R() - 0.5) * 3, dmg, own);
    for (const [m, e] of [...this.near(x, z, r)]) { const a = Math.atan2(wd(m.x - x), wd(m.z - z)); this.hitMob(m, mobDmg * (e > r / 2 ? 0.7 : 1), own, { kb: 10, dx: Math.sin(a), dz: Math.cos(a), air: true }); }
  }

  // ───────────── 몬스터
  addMob(k, x, z, min, o = {}) {
    const d = MOBS[k], el = o.elite ? 9 : 1, hp = Math.round(d.hp * mobHpMul(min) * this.D.mob * el);
    const m = { id: this.nid++, k, d, x, z, hp, mhp: hp, atk: d.atk * mobAtkMul(min) * this.D.mob * (o.elite ? 1.8 : 1), r: d.r * (o.elite ? 1.6 : 1), elite: !!o.elite, cd: 0.5 + this.R(), slow: 0, stun: 0, air: 0, kx: 0, kz: 0, ramT: 0, dm: null, tg: null, seed: this.R(), min, hx: x, hz: z, wx: x, wz: z, wt: this.R() * 4, born: this.time };
    this.mobs.push(m); return m;
  }
  pickMob(min) {
    let sum = 0; const L = MOB_KEYS.filter((k) => !MOBS[k].boss && MOBS[k].from <= min);
    for (const k of L) sum += MOBS[k].w; let r = this.R() * sum;
    for (const k of L) if ((r -= MOBS[k].w) < 0) return k; return L[0];
  }
  // 필드 몬스터: 유저를 따라 생기지 않는다. 맵 아무 곳에나 무리로 자리 잡고, 화면에 보이는 곳에는 새로 나오지 않는다
  spawn() {
    if (this.mobMode === 'none') return;
    const P = this.players.filter((p) => p.state === 'alive'), lim = RULES.half; let n = 0;
    for (const m of this.mobs) if (m.k !== 'king') {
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
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const L = this.grid[gi(i) * GN + gi(j)]; if (L.length) for (const m of L) if (!m.dead) { const e = hyp(wd(m.x - x), wd(m.z - z)) - m.r; if (e < r) yield [m, e]; } }
  }

  // ───────────── 피해
  hitMob(m, dmg, p, o = {}) {
    if (m.dead) return;
    let c = false;
    if (p) {
      if (!o.dot) {
        const cr = p.st.crit + (p.ds === 'radar' ? 0.3 : 0); dmg *= p.st.dmg * (p.ds === 'lens' ? 1.25 : 1) * (p.bot ? this.D.bot : 1) * (m.d.boss || m.elite ? p.st.boss : 1); if (this.R() < cr) { dmg *= 1 + p.st.critd + Math.max(0, cr - 1); c = true; }   // 100%를 넘은 치명타 확률은 치명타 피해가 된다
        if (o.hex) this.hex(m, p, o.hex, dmg); if (o.kb > 0) o = { ...o, kb: o.kb * p.st.kb };
      }
      p.hits = this.time < p.hitsT ? p.hits + 1 : 1; p.hitsT = this.time + RULES.hitWait;
      if (!o.dot) this.charge(p, RULES.ultHit * p.st.ultGain);
      (m.dm ??= {})[p.id] = (m.dm[p.id] || 0) + Math.min(dmg, m.hp); p.dealt += Math.min(dmg, m.hp);
    }
    dmg = Math.max(o.dot ? 0 : 1, dmg); m.hp -= dmg;                                    // 빠른 연사의 작은 피해가 반올림으로 커지거나 줄지 않게 소수를 그대로 뺀다
    if (o.slow) m.slow = Math.max(m.slow, o.slow);
    if (!m.d.boss) { const q = m.elite ? 0.35 : 1; if (o.kb) { m.kx += o.dx * o.kb * q; m.kz += o.dz * o.kb * q; } if (o.air && !m.elite) { m.air = 0.6; m.stun = Math.max(m.stun, 0.7 * (o.cc ?? 1)); } }
    this.events.push({ e: 'hit', x: r1(m.x), z: r1(m.z), v: Math.round(dmg), c, by: p?.id ?? -1, h: r1(m.r * 2) });
    if (m.hp <= 0) this.killMob(m, p);
  }
  // 스킬 충전: 한 번에 한 칸씩 찬다. 차던 칸을 마저 채우고, 다음에는 쓴 지 오래된 칸을 채운다(칸이 늘어도 총 충전량은 같다)
  charge(p, v) {
    if (p.ultOn > 0) return; let b = null, bc = -1; for (const s of p.us) { if (!s) continue; const c = p.uc[s.k] || 0; if (c < 100 && (c > bc || (c === bc && (p.ut[s.k] || 0) < (p.ut[b.k] || 0)))) { b = s; bc = c; } }
    if (b) p.uc[b.k] = Math.min(100, bc + v);
  }
  // 지금 쓸 수 있는 스킬 칸. i 를 주면 그 칸만 본다. 없으면 -1
  ready(p, i) { if (p.ultOn > 0 || p.build || p.safe || this.time < p.ultT) return -1; return Number.isInteger(i) ? (p.us[i] && p.uc[p.us[i].k] >= 100 ? i : -1) : p.us.findIndex((s) => s && p.uc[s.k] >= 100); }
  // 특성 효과를 건다. 둔화는 가장 강한 것 하나만, 지속 피해는 준 피해의 일부를 모아 3초에 나눠, 무력화는 풀린 뒤 offWait 초 동안 다시 걸리지 않는다
  hex(t, p, h, dmg) {
    if (h.c) { t.chV = this.time < t.chT ? Math.max(t.chV, h.c) : h.c; t.chT = this.time + 2; }
    if (h.f) { t.dp = (t.dp || 0) + dmg * h.f; t.dr = t.dp / 3; t.dotBy = p; if (!t.dotN) t.dotN = 0.5; }
    if (h.d && this.R() < h.d) {
      if (!t.parts) { if (this.time > (t.offT || 0)) { const s = RULES.offT * (t.d.boss ? 0.5 : 1); t.cd = Math.max(t.cd, s); t.offT = this.time + s + RULES.offWait; this.fx('zap', t.x, t.z, { r: r1(t.r) }); } }
      else { const L = t.guns.filter((q) => this.time > (q.jamT || 0) + RULES.offWait); if (L.length) { const q = L[Math.floor(this.R() * L.length)]; q.jamT = this.time + RULES.offT; const [x, z] = this.world(t, ...midOf(q)); this.fx('zap', x, z, { r: 1, who: t.id }); log.debug('COMBAT', { event: 'jam', player: t.name, part: q.k, by: p.name, time: this.time }); } }
    }
  }
  // 지속 피해: 0.5초마다
  stepDot(t, dt) {
    if ((t.dotN -= dt) > 0) return; const v = Math.min(t.dp, t.dr * 0.5), by = t.dotBy; t.dp -= v; t.dotN = t.dp > 0.05 ? 0.5 : 0; if (!t.dotN) t.dp = 0; if (v <= 0) return;
    if (t.parts) { const a = this.R() * TAU; this.hitCar(t, t.x + Math.sin(a) * t.rad, t.z + Math.cos(a) * t.rad, v, by, { dot: true }); } else this.hitMob(t, v, by, { dot: true });
  }
  killMob(m, p) {
    m.dead = true; this.fx('die', m.x, m.z, { k: m.k, el: m.elite ? 1 : 0 });
    const big = m.elite || m.d.boss, pay = Math.max(1, Math.round(m.d.xp * (m.elite ? 8 : m.d.boss ? 1 : RULES.farm)));
    if (p) {
      p.kills++; p.ko = this.time < p.koT ? p.ko + 1 : 1; p.koT = this.time + RULES.koWait; p.koBest = Math.max(p.koBest, p.ko);
      if (p.st.vamp > 0) this.mend(p, p.st.vamp); if (m.bundle) p.cleared++;
      if (p.ko % RULES.koStep === 0) { this.dropBox(p, p.x + 3, p.z); this.msg(p, `${p.ko}마리 연속 격파! 랜덤상자 획득`, 'big'); log.info('COMBAT', { event: 'ko_reward', player: p.name, ko: p.ko }); }
    }
    if (p) this.gainXp(p, pay * RULES.shipXp); this.drop({ t: 'coin', v: pay }, m.x, m.z, big ? 1 : 0);
    const lk = 1 + (p ? this.rel(p, 'luck') : 0);
    if (m.d.boss) { this.dropBox(p, m.x, m.z, true); this.dropBox(p, m.x, m.z); for (let i = 0; i < 6; i++) this.drop({ t: 'coin', v: 10 }, m.x, m.z, 4); this.dropItem(m.x, m.z); }
    else if (m.elite) { this.dropBox(p, m.x, m.z); this.dropPart(p, m.x, m.z); if (this.R() < 0.4) this.dropItem(m.x, m.z); }
    else {
      const q = this.R() / lk / RULES.farm;                                 // 일반몹: 일정 확률로 전리품 하나
      if (q < 0.013) this.dropPart(p, m.x, m.z); else if (q < 0.019) this.dropBox(p, m.x, m.z); else if (q < 0.026) this.dropItem(m.x, m.z);
      else if (q < 0.031) this.drop({ t: 'heal' }, m.x, m.z); else if (q < 0.033) this.drop({ t: 'magnet' }, m.x, m.z); else if (q < 0.036) this.drop({ t: 'bomb' }, m.x, m.z);
    }
    if (m.d.split) for (let i = 0; i < 10; i++) this.addMob(m.d.split, m.x + Math.sin(i) * 3, m.z + Math.cos(i) * 3, m.min);
    if (m.k === 'king') this.crown(m);
  }
  mend(p, v) { let w = null; for (const q of p.parts.values()) if (q.hp < q.mhp && (!w || q.hp / q.mhp < w.hp / w.mhp)) w = q; if (w) w.hp = Math.min(w.mhp, w.hp + v); }

  // 차량이 맞으면 맞은 지점에서 가장 가까운 부품이 피해를 받는다
  hitCar(p, x, z, dmg, src, o = {}) {
    if (p.state !== 'alive' || p.ultOn > 0 || p.safe || p.god) return;
    if (src) { if (src === p || src.safe) return; p.struckT = this.time; if (!o.dot) dmg *= RULES.pvpMul * src.st.dmg * (src.ds === 'lens' ? 1.25 : 1) * (src.bot ? this.D.bot : 1) * (o.ult ? RULES.ultPvp : 1) * clamp(1 - (src.n - p.n) * RULES.gapCut, RULES.gapMin, 1); if (!o.dot) this.charge(src, RULES.ultPvpHit); p.last = src; p.lastT = this.time; }
    const cut = o.hex?.r || 0; dmg *= (o.dot ? 1 : 1 - Math.min(0.75, p.st.armor) * (1 - cut)) * (p.ds === 'shield' ? 0.5 : 1);   // 관통은 방어력과 보호막을 일부 무시한다
    if (src && o.hex) this.hex(p, src, o.hex, dmg);
    p.hurtT = this.time; this.charge(p, dmg * 0.04);
    if (p.shield > 0) { const a = Math.min(p.shield, dmg * (1 - cut)); p.shield -= a; dmg -= a; this.fx('shield', p.x, p.z, { who: p.id }); if (p.shield <= 0) { p.shield = 0; p.domeT = this.time + RULES.domeCd; log.debug('COMBAT', { event: 'dome_down', player: p.name, wait: RULES.domeCd, time: this.time }); } if (dmg <= 0) return; }
    const [lx, lz] = this.local(p, x, z); let w = null, bd = 1e9;
    for (const q of p.parts.values()) { if (PARTS[q.k].type === 'lift') continue; const [qx, qz] = midOf(q), d = Math.max(0, Math.hypot(qx - lx, qz - lz) - footStep(q.k, q.lv) * 0.5) + this.R() * 0.8 + (q.k === 'core' ? 1.6 : 0); if (d < bd) { bd = d; w = q; } }
    if (!w) return;
    // 보호막 부품: 둘레 bubR 칸 안의 부품이 받을 피해를 정해진 양까지 대신 막는다
    for (const b of p.bubs) if (b.sh > 0 && footOf(w).some(([i, j]) => Math.max(Math.abs(w.x + i - b.x), Math.abs(w.z + j - b.z)) <= RULES.bubR)) { const a = Math.min(b.sh, dmg * (1 - cut)), [bx, bz] = this.world(p, b.x, b.z); b.sh -= a; dmg -= a; this.fx('bub', bx, bz, { r: r1((RULES.bubR + 0.5) * p.sz), who: p.id, i: [b.x, b.z], off: b.sh <= 0 ? 1 : 0 }); if (b.sh <= 0) { b.sh = 0; b.shT = this.time + RULES.domeCd; } if (dmg <= 0) return; }
    w.hp -= dmg; w.hitT = this.time; const [wx, wz] = this.world(p, w.x, w.z);
    if (w.wt?.spike && o.m && !o.m.dead) this.hitMob(o.m, (dmg * 1.5 + 12 * mobHpMul(this.age(p))) * (1 + 0.1 * (w.lv - 1)), p, { kb: 5, dx: o.m.x - p.x > 0 ? 0.7 : -0.7, dz: o.m.z - p.z > 0 ? 0.7 : -0.7 });
    this.events.push({ e: 'hurt', x: r1(wx), z: r1(wz), y: w.y, v: Math.max(1, Math.round(dmg)), who: p.id, by: src ? src.id : -1 });
    if (w.hp > 0) return;
    if (w.k === 'core') return this.killCar(p, src || (this.time - (p.lastT ?? -99) < 8 ? p.last : null));
    p.parts.delete(key(w.x, w.y, w.z)); p.lost += w.mhp; if (w.wt?.boom) { this.fx('boom', wx, wz, { r: 6 }); this.blast(p, wx, wz, 6, 55 * mobHpMul(this.age(p)) * (1 + 0.1 * (w.lv - 1)), { kb: 14, air: true }); }
    this.fx('break', wx, wz, { y: w.y, k: w.k, who: p.id });
    if (PARTS[w.k].type !== 'block') this.msg(p, `${josa(PARTS[w.k].name, '이', '가')} 부서졌습니다`, 'bad');
    this.recalc(p);
  }
  // 기지가 파괴되면 모든 재료와 아이템, 돈을 떨어뜨린다
  killCar(p, by) {
    p.state = 'dead'; p.build = false; p.ultOn = 0; p.diedT = this.time;
    let n = 0;
    for (const q of p.parts.values()) if (q.k !== 'core' && PARTS[q.k].type !== 'lift') { n++; this.drop({ t: 'part', k: q.k, lv: q.lv, mx: q.mx, xp: q.xp }, p.x, p.z, 4); }
    for (const [h, c] of Object.entries(p.inv)) { const o = parseKey(h); for (let i = 0; i < c; i++) { n++; this.drop({ t: 'part', ...o }, p.x, p.z, 4); } }
    for (const [k, c] of Object.entries(p.items)) for (let i = 0; i < c; i++) { n++; this.drop({ t: 'item', k }, p.x, p.z, 5); }
    for (let i = 0, v = Math.ceil(p.gold / 10); i < 10 && p.gold > 0; i++) this.drop({ t: 'coin', v, raw: true }, p.x, p.z, 4);
    p.inv = {}; p.items = {}; p.gold = 0; for (const [h, q] of [...p.parts]) if (q.k !== 'core') p.parts.delete(h); p.ver++;
    this.fx('meteor', p.x, p.z, { r: 8 });
    if (by && by !== p) { const v = Math.round(baseXp(p.n + 1) * RULES.carXp); by.pk++; by.dirty = true; log.info('PICK', { event: 'kill_xp', player: by.name, victim: p.name, level: p.n + 1, xp: v, time: this.time }); this.gainXp(by, v); }
    this.msg(null, by && by !== p ? `${by.name}, ${josa(p.name, '을', '를')} 격파! 모든 부품과 아이템이 쏟아졌습니다` : `${p.name}의 선원실이 파괴되었습니다`, 'warn');
    p.watch = this.players.find((q) => q.state === 'alive')?.id ?? p.id; p.dirty = true;
    log.info('COMBAT', { event: 'vehicle_destroyed', player: p.name, by: by?.name || 'monster', time: this.time, power: p.power, kills: p.kills, dropped: n });
    this.recalcWatch(p);
  }
  recalcWatch(d) { for (const q of this.players) if (q.state !== 'alive' && q.watch === d.id) q.watch = this.players.find((o) => o.state === 'alive')?.id ?? q.id; }
  // 폐허의 왕을 쓰러뜨려도 세계는 이어진다. 가장 큰 피해를 준 유저가 왕관과 보물을 얻고, 왕은 더 강해져 돌아온다
  crown(m) {
    let b = null; for (const p of this.players) if (p.state === 'alive' && (!b || (m.dm?.[p.id] || 0) > (m.dm?.[b.id] || 0))) b = p;
    this.king = null; this.kingN++; this.kingT = this.time + RULES.kingEvery; if (!b) return;
    b.crowns++; b.gold += 500; b.dirty = true; for (let i = 0; i < 3; i++) this.openBox(b, this.boxType(b, true));
    this.msg(null, `${b.name}, 폐허의 왕을 쓰러뜨리고 왕관을 얻었습니다! 왕은 더 강해져 돌아옵니다`, 'big');
    log.info('WORLD', { event: 'king_down', by: b.name, cls: b.cls, crowns: b.crowns, next: this.kingT, time: this.time });
  }

  // ───────────── 전리품과 보급 카드
  drop(o, x, z, sp = 0) {
    if (sp) { const a = this.R() * TAU, r = this.R() * sp; x += Math.cos(a) * r; z += Math.sin(a) * r; }
    if (o.t === 'coin' && this.drops.length > 260) { const q = this.drops.find((d) => d.t === 'coin' && Math.hypot(wd(d.x - x), wd(d.z - z)) < 12); if (q) { q.v += o.v; return; } }
    this.drops.push({ ...o, id: this.nid++, x: wd(x), z: wd(z), ttl: o.t === 'coin' ? 60 : 120, wait: 0.4, to: null });
  }
  collect(p, d) {
    if (d.t === 'coin') { p.gold += d.raw ? d.v : d.v * RULES.coinMul * p.st.coin * (p.ds === 'mint' ? 1.5 : 1); this.toMe(p, { e: 'get', k: 'coin' }); return; }
    if (d.t === 'part') { this.give(p, d.k, d.lv, 1, d.mx, d.xp); this.msg(p, `+ ${partName(d.k, d.lv, mixOf(d.k, d.lv, d.mx))}`, 'good'); }
    else if (d.t === 'heal') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.3); this.msg(p, '수리 키트! 모든 부품 30% 수리', 'good'); }
    else if (d.t === 'magnet') { for (const q of this.drops) if (q.t === 'coin' && !q.to && Math.abs(wd(q.x - p.x)) < 60 && Math.abs(wd(q.z - p.z)) < 60) q.to = p; this.msg(p, '대형 자석! 돈을 모두 끌어옵니다', 'good'); }
    else if (d.t === 'bomb') { this.fx('meteor', p.x, p.z, { r: 22 }); this.blast(p, p.x, p.z, 22, 60 * mobHpMul(this.age(p)), { kb: 14, air: true }); this.msg(p, '폭탄! 주위를 날려 버립니다', 'good'); }
    else if (d.t === 'item') { this.addItem(p, d.k); this.msg(p, `+ ${ITEMS[d.k].name}`, 'good'); }
    else if (Object.hasOwn(BOXES, d.t)) this.openBox(p, d.t);
    this.toMe(p, { e: 'get', k: d.t });
  }
  // 부품 하나를 뽑는다. 시간이 지나고 행운이 높을수록 높은 등급이 나온다
  rollPart(p, type, up = 0) {
    const lk = (p ? this.rel(p, 'luck') * 0.3 : 0) + Math.min(0.6, (p ? this.age(p) : 0) * 0.035), q = this.R(), t = type || (q < 0.42 ? 'block' : q < 0.75 ? 'weapon' : 'util'), any = (L) => L[Math.floor(this.R() * L.length)];
    if (t === 'block') { const hi = this.R() < 0.3 + lk, [a, b] = hi ? (this.R() < lk ? [8, 12] : [4, 6]) : [1, 2]; return { k: 'wall', lv: a + Math.floor(this.R() * (b - a + 1)), n: hi ? 2 : 4, mx: '' }; }   // 벽: 흔한 것 Lv.1~2 네 개, 좋은 것 Lv.4~6 두 개, 드물게 Lv.8~12
    const L = t === 'weapon' ? WEAPONS : UTILS, own = p ? [...p.parts.values()].map((o) => o.k).filter((k) => L.includes(k)) : []; let lv = 1 + up; if (this.R() < 0.06 + lk) lv++; if (this.R() < lk * 0.5) lv++;
    const k = own.length && this.R() < 0.4 ? any(own) : any(L); if (t === 'weapon') lv = 1 + (lv - 1) * 2 + Math.floor(this.R() * this.R() * 3);   // 무기는 1~9레벨
    lv = Math.min(lv, t === 'weapon' ? 9 : 4, maxLvOf(k)); return { k, lv, n: 1, mx: rollMix(k, lv, () => this.R()) };   // 레벨이 붙은 무기는 특성이 무작위로 정해져 있다
  }
  // 상점의 뽑기 하나. 부품은 종류(무기, 유틸, 벽) → 레벨 → 부품 차례로 뽑는다
  draw(p, k) {
    const d = DRAWS[k], any = (L) => L[Math.floor(this.R() * L.length)], L = [];
    if (d.t === 'item') { const K = [...d.from]; for (let i = 0; i < d.n; i++) { const o = K.splice(Math.floor(this.R() * K.length), 1)[0]; this.addItem(p, o); L.push({ t: 'item', k: o, n: 1 }); } }
    else {
      const q = this.R(), t = q < DRAW_P.weapon ? 'weapon' : q < DRAW_P.weapon + DRAW_P.util ? 'util' : 'block', o = any(t === 'weapon' ? WEAPONS : t === 'util' ? UTILS : ['wall']), lv = Math.min(maxLvOf(o), t === 'util' ? d.u : d.lv[0] + Math.floor(this.R() * (d.lv[1] - d.lv[0] + 1))), n = t === 'block' ? 2 : 1, mx = rollMix(o, lv, () => this.R());
      this.stockUp(p, o, lv, n, mx); L.push({ t: 'part', k: o, lv, n, mx });
    }
    p.dirty = true; this.toMe(p, { e: 'loot', box: k, L }); return L;
  }
  rollItem() { return ITEM_KEYS[Math.floor(this.R() * ITEM_KEYS.length)]; }
  // 유저마다 지금까지 덜 나온 종류의 상자를 준다 → 기지 강화와 1회용이 늘 비슷한 수로 나온다
  boxType(p, hi) { const n = p ? p.boxN : [0, 0], i = n[0] === n[1] ? (this.R() < 0.5 ? 0 : 1) : n[0] < n[1] ? 0 : 1; n[i]++; return (hi ? ['hbox', 'hibox'] : ['box', 'ibox'])[i]; }
  dropBox(p, x, z, hi) { this.drop({ t: this.boxType(p, hi) }, x, z, 2); }
  dropPart(p, x, z) { const q = this.rollPart(p); for (let i = 0; i < q.n; i++) this.drop({ t: 'part', k: q.k, lv: q.lv, mx: q.mx }, x, z, 1.5); }
  dropItem(x, z) { this.drop({ t: 'item', k: this.rollItem() }, x, z, 1.5); }
  // 랜덤상자: 줍는 즉시 열리고 결과만 화면에 알린다
  openBox(p, t) {
    const hi = BOXES[t].hi, n = hi ? 3 : 1, L = [];
    if (t === 'box' || t === 'hbox') {                                   // 기지 강화: 벽, 무기, 유틸이 같은 확률. 고급은 하나씩 모두
      const K = ['block', 'weapon', 'util'], a = Math.floor(this.R() * 3);
      for (let i = 0; i < n; i++) { const c = K[(a + i) % 3], o = this.rollPart(p, c, hi ? 1 : 0); this.give(p, o.k, o.lv, o.n, o.mx); L.push({ t: 'part', ...o }); }
    } else {                                                             // 1회용: 모든 아이템이 같은 확률. 고급은 서로 다른 3개
      const K = [...ITEM_KEYS]; for (let i = 0; i < n; i++) { const k = K.splice(Math.floor(this.R() * K.length), 1)[0]; this.addItem(p, k); L.push({ t: 'item', k, n: 1 }); }
    }
    p.dirty = true; this.toMe(p, { e: 'loot', box: t, L }); log.info('PICK', { event: 'box', player: p.name, box: t, got: L.map((o) => `${o.k || o.t}${o.lv ? `:${o.lv}` : ''}x${o.n}`).join(','), time: this.time });
  }
  // ───────────── 무기
  // o.only: 지정한 대상이 있으면 그 대상에게만 피해를 준다
  blast(p, x, z, r, dmg, o = {}) {
    for (const [m, e] of [...this.near(x, z, r)]) { if (o.only && m !== o.only) continue; const a = Math.atan2(wd(m.x - x), wd(m.z - z)); this.hitMob(m, dmg * (e > r * 0.6 ? 0.75 : 1), p, { ...o, dx: Math.sin(a), dz: Math.cos(a) }); }
    for (const q of this.players) if (q !== p && q.state === 'alive' && (!o.only || q === o.only) && this.edge(q, x, z) < r) for (let i = 0; i < 2; i++) this.hitCar(q, x, z, dmg * 0.5, p, o);
  }
  // 유저가 클릭해 지정한 대상. 쓰러지거나 숨거나 멀어지면 풀린다
  focusOf(p) {
    const f = p.focus; if (!f) return null; const ok = f.parts ? f.state === 'alive' && !f.safe : BUNDLE[f.t] ? this.objs.includes(f) && this.canHit(p, f) : !f.dead;
    if (ok && Math.hypot(wd(f.x - p.x), wd(f.z - p.z)) < RULES.focusR) return f; p.focus = null; return null;
  }
  // 가장 가까운 대상. g(무기)를 주면 그 무기가 그 방향으로 닿는 대상만
  target(p, x, z, r, g = null) {
    let b = null, bd = r;
    for (const [m, e] of this.near(x, z, r)) if (e < bd && (!g || this.inReach(p, g, x, z, m, e))) { bd = e; b = m; }
    for (const q of this.players) if (q !== p && q.state === 'alive' && !q.safe && Math.abs(wd(q.x - x)) < r + q.br) { const e = Math.max(0, this.edge(q, x, z)); if (e < r && e - 5 < bd && (!g || this.inReach(p, g, x, z, q, e))) { bd = e - 5; b = q; } }
    // 다른 대상이 없으면 레벨이 맞는 꾸러미를 친다. AI 는 노리고 간 것(ai.isle)만
    if (g && !b) for (const o of this.objs) { if (!BUNDLE[o.t] || (p.bot && p.ai.isle !== o) || !this.canHit(p, o)) continue; const a = wd(o.x - x), c = wd(o.z - z), e = hyp(a, c) - o.r; if (e < bd && this.inReach(p, g, x, z, o, e)) { bd = e; b = o; } }
    return b;
  }
  after(t, f) { this.later.push({ t: this.time + t, f }); }
  strike(p, t, dmg, o) { if (t.parts) this.hitCar(t, o.x, o.z, dmg, p, o); else this.hitMob(t, dmg, p, o); }
  // 추가 탄: 탄 개수 특성(위력 50%, 소수점은 확률). 다른 적을 고르거나 조금 벌려 쏜다
  fire(p, q) {
    const ok = this.fireOne(p, q, 0), k = q.k; if (!ok || !q.bar || k === 'missile' || k === 'drone' || k === 'tesla') return ok;
    const c = Math.floor(q.bar) + (this.R() < q.bar % 1 ? 1 : 0); for (let i = 1; i <= c; i++) this.fireOne(p, q, i, 0.5);
    return ok;
  }
  fireOne(p, q, ex, mul = 1) {
    const cc = RULES.ccMul, d = PARTS[q.k], st = p.st, bar = q.bar || 0, hex = q.hex, dmg = d.dmg * q.pw * mul * Math.max(1, (TICK * st.rate * q.rate) / d.cd), ar = st.area * q.ar, [x, z] = this.world(p, ...this.gunAt(p, q)), y = q.y + 1.2;
    const range = this.gunReach(p, q);
    let F = this.focusOf(p), only = F || undefined; const near = (a, b, r) => { let L = [...this.near(a, b, r)]; if (!allRound(q.k) && a === x && b === z) L = L.filter(([m, e]) => this.inReach(p, q, x, z, m, e)); return F ? L.filter((e) => e[0] === F) : L; };
    let t = F ? (this.inReach(p, q, x, z, F, F.parts ? this.edge(F, x, z) : Math.hypot(wd(F.x - x), wd(F.z - z)) - F.r) ? F : null) : this.target(p, x, z, range, q); if (!t) return false;
    if (BUNDLE[t.t]) { const m = this.openBundle(p, t); if (F === t) F = only = m; t = m; }                     // 꾸러미를 쏘면 지키던 대장이 나와 바로 맞는다
    if (ex && !t.parts) { const L0 = [...near(x, z, range)]; if (L0.length > 1) t = L0[Math.floor(this.R() * L0.length)][0]; }
    const line = q.k === 'ballista' || q.k === 'rail' || q.k === 'laser', fan = ex && line ? (ex % 2 ? 1 : -1) * Math.ceil(ex / 2) * 0.16 : 0, D0 = Math.hypot(wd(t.x - x), wd(t.z - z)), A0 = Math.atan2(wd(t.x - x), wd(t.z - z)) + fan, dx = Math.sin(A0) * D0, dz = Math.cos(A0) * D0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, o = { dx: ux, dz: uz, x, z, cc, hex }; q.aim = Math.atan2(ux, uz);
    const shot = (k, tx, tz, e = {}) => this.fx('shot', x, z, { k, y: r1(y), tx: r1(tx), tz: r1(tz), who: p.id, i: key(q.x, q.y, q.z), v: q.form ? 1 : 0, l: q.lv, m: q.sub || 0, ...e });
    // 범위 속성을 섞은 단일 공격 무기는 맞은 자리가 조금 터진다
    const burst = (x, z) => { if (q.sp && d.el !== 'a') { const r = 1.2 + q.sp * 0.25; if (d.cd > 0.3 || this.R() < 0.35) this.fx('pop', x, z, { r: r1(r) }); this.blast(p, x, z, r, dmg * q.sp * 0.1, { only, cc }); } if (q.rr && !line && !F) through(x, z); };
    // 관통: 맞은 적 뒤로 단계마다 1.6칸, 한 마리씩 더 꿰뚫는다(위력 절반)
    const through = (x, z) => { const E = 2 + q.rr * 1.6, H = []; for (const [m] of this.near(x + ux * E / 2, z + uz * E / 2, E / 2 + 1)) { const a = wd(m.x - x), b = wd(m.z - z), f = a * ux + b * uz; if (m !== t && f > 0 && f < E && Math.abs(a * uz - b * ux) < m.r + 0.6) H.push([f, m]); } H.sort((a, b) => a[0] - b[0]).slice(0, q.rr).forEach(([, m]) => this.hitMob(m, dmg * 0.5, p, { ...o, kb: cc })); if (H.length && (d.cd > 0.3 || this.R() < 0.3)) this.fx('pierce', x, z, { tx: r1(x + ux * E), tz: r1(z + uz * E) }); };
    if (q.k === 'mg') { shot('mg', t.x, t.z); this.after(L / 60, () => { this.strike(p, t, dmg, { ...o, kb: 1.5 * cc }); burst(t.x, t.z); }); }
    else if (q.k === 'cannon' || q.k === 'mortar') { const f = q.k === 'mortar' ? 0.7 + L / 32 : L / 26, tx = t.x + (t.vx || 0) * f, tz = t.z + (t.vz || 0) * f; shot(q.k, tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: r1(d.r * ar) }); this.blast(p, tx, tz, d.r * ar, dmg, { only, kb: 9 * cc, air: true, cc, hex }); burst(tx, tz); }); }
    else if (line) {
      const E = this.gunReach(p, q, A0), big = q.k === 'rail' ? 0.6 : 0, V = q.k === 'ballista' ? 55 : 400; shot(q.k, x + ux * E, z + uz * E);
      const H = []; for (const [m] of near(x + ux * E / 2, z + uz * E / 2, E / 2)) { const a = wd(m.x - x), b = wd(m.z - z), f = a * ux + b * uz, s = Math.abs(a * uz - b * ux); if (f > 0 && f < E && s < m.r + (0.55 + big) * ar) H.push([f, m]); }
      H.sort((a, b) => a[0] - b[0]).forEach(([f, m], i) => this.after(f / V, () => this.hitMob(m, dmg * Math.max(0.2, Math.min(1, 0.75 + 0.05 * q.rr) ** i), p, { ...o, kb: (q.k === 'laser' ? 0.3 : 6) * cc })));   // 꿰뚫을 때마다 25% 약해진다
      if (t.parts || q.sp) this.after(L / V, () => { if (t.parts) this.hitCar(t, x, z, dmg, p, o); burst(t.x, t.z); });
    } else if (q.k === 'tesla') {
      const pts = [], seen = new Set(); let c = t, cx = x, cz = z;
      for (let i = 0; c && i < d.n + Math.floor(bar * 2) + q.rr; i++) {
        seen.add(c); pts.push(r1(c.x), r1(c.z)); this.strike(p, c, dmg * Math.min(1, 0.9 + 0.02 * q.rr) ** i, o); cx = c.x; cz = c.z; c = null; let bd = 6.5 * ar;
        for (const [m, e] of near(cx, cz, bd)) if (!seen.has(m) && e < bd) { bd = e; c = m; }
      }
      this.fx('bolt', x, z, { y: r1(y), pts, i: key(q.x, q.y, q.z), who: p.id, l: q.lv, m: q.sub || 0 });
    } else if (q.k === 'missile') {
      const L2 = [...near(x, z, range)].map((e) => e[0]), n = d.n + Math.round(bar * 3);
      for (let i = 0; i < n; i++) { const m = t.parts && i % 2 === 0 ? t : L2.length ? L2[Math.floor(this.R() * L2.length)] : t, f = 0.5 + i * 0.07 + Math.hypot(wd(m.x - x), wd(m.z - z)) / 40, tx = m.x, tz = m.z; shot('missile', tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: r1(d.r * ar) }); this.blast(p, tx, tz, d.r * ar, dmg, { only, kb: 5 * cc, hex }); if (!i) burst(tx, tz); }); }
    } else if (q.k === 'drone') {
      const L2 = [...near(x, z, range)].map((e) => e[0]), n = d.n + Math.round(bar * 2.5);
      for (let i = 0; i < n; i++) { const m = t.parts && i % 2 === 0 ? t : L2.length ? L2[Math.floor(this.R() * L2.length)] : t, f = 0.15 + i * 0.09 + Math.hypot(wd(m.x - x), wd(m.z - z)) / 38; shot('drone', m.x, m.z, { t: r2(f) }); this.after(f, () => { this.strike(p, m, dmg, { ...o, kb: cc }); if (!i) burst(m.x, m.z); }); }
    } else if (q.k === 'poison') {
      const f = L / 24, tx = t.x, tz = t.z, r = d.r * ar, sx = ex ? (this.R() - 0.5) * r * 2 : 0; shot('poison', tx + sx, tz, { t: r2(f) });
      for (let i = 0; i < 8; i++) this.after(f + i * 0.5, () => { if (p.state !== 'alive') return; this.fx('cloud', tx + sx, tz, { r: r1(r) }); this.blast(p, tx + sx, tz, r, dmg, { only, slow: 0.5, hex }); });
    } else if (q.k === 'gravity') {
      const f = L / 30, tx = t.x, tz = t.z, r = d.r * ar; shot('gravity', tx, tz, { t: r2(f) });
      this.after(f, () => { this.fx('hole', tx, tz, { r: r1(r) }); this.blast(p, tx, tz, r, dmg, { only, kb: -14 * cc, slow: 1.5 * cc, hex }); burst(tx, tz); });
    }
    return true;
  }
  // 필살기: 무기마다 다르고(ULTS), 변형한 무기는 변형의 필살기(FORMS)를 쓴다. 쓰는 동안 무적이고, 끝나면 둘레가 크게 터진다
  stepUlt(p, dt) {
    const base = 9 + p.power * 0.14, k = p.ultS;
    if ((p.ultOn -= dt) <= 0) { p.ultOn = 0; p.ultT = this.time + RULES.ultGap; this.fx('meteor', p.x, p.z, { r: 15 }); this.blast(p, p.x, p.z, 15, base * 4, { kb: 16, air: true, ult: true }); return; }
    const F = FORMS[p.ultF]; if ((p.ultN -= dt) > 0) return; p.ultN = F ? F.g || 9 : { cannon: 0.3, poison: 0.5, gravity: 0.3, missile: 0.2, tesla: 0.3 }[k] || 0.15;
    const o = { kb: 5, ult: true }, { x, z } = p, T0 = RULES.ultTime - p.ultOn, shot = (w, tx, tz, e = {}) => this.fx('shot', x, z, { k: w, y: 2, tx: r1(tx), tz: r1(tz), who: p.id, i: '', v: 1, l: 20, m: 0, ...e });
    const foes = (r) => { const L = [...this.near(x, z, r)].map((e) => e[0]); for (const q of this.players) if (q !== p && q.state === 'alive' && !q.safe && this.edge(q, x, z) < r) L.push(q, q); return L; }, pick = (L) => L[Math.floor(this.R() * L.length)], rnd = (r) => { const a = this.R() * TAU, d = this.R() * r; return { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }; };
    const line = (a, len, w, dmg, o1 = o) => { const ux = Math.sin(a), uz = Math.cos(a), on = (q, r) => { const c = wd(q.x - x), d = wd(q.z - z), f = c * ux + d * uz; return f > 0 && f < len && Math.abs(c * uz - d * ux) < r + w; }; for (const [m] of [...this.near(x + ux * len / 2, z + uz * len / 2, len / 2 + 2)]) if (on(m, m.r)) this.hitMob(m, dmg, p, { ...o1, dx: ux, dz: uz }); for (const q of this.players) if (q !== p && q.state === 'alive' && on(q, q.rad * 0.6)) this.hitCar(q, x, z, dmg, p, o1); };
    if (F) return this.formUlt(p, F, base, T0, { foes, pick, rnd, line, shot, o });
    if (k === 'cannon') { const L = foes(24); for (let i = 0; i < 4; i++) { const t = L.length ? pick(L) : rnd(16), tx = t.x, tz = t.z; shot('cannon', tx, tz, { t: 0.45 }); this.after(0.45, () => { this.fx('boom', tx, tz, { r: 5 }); this.blast(p, tx, tz, 5, base * 1.5, { ...o, air: true }); }); } }
    else if (k === 'ballista') { const a = this.R() * TAU; for (let i = 0; i < 8; i++) { const b = a + (i * TAU) / 8; shot('ballista', x + Math.sin(b) * 20, z + Math.cos(b) * 20); line(b, 20, 1, base * 1.1); } }
    else if (k === 'rail') { const a = p.a; shot('rail', x + Math.sin(a) * 32, z + Math.cos(a) * 32); line(a, 32, 3, base * 1.7); }
    else if (k === 'laser') for (let i = 0; i < 4; i++) { const a = T0 * 1.5 + (i * TAU) / 4; shot('laser', x + Math.sin(a) * 18, z + Math.cos(a) * 18); line(a, 18, 1.4, base * 1.1); }
    else if (k === 'mg') { for (let i = 0; i < 8; i++) { const a = T0 * 2.3 + (i * TAU) / 8; shot('mg', x + Math.sin(a) * 15, z + Math.cos(a) * 15); } this.blast(p, x, z, 12, base * 0.8, o); }
    else if (k === 'missile') { const L = foes(26); for (let i = 0; i < 6; i++) { const t = L.length ? pick(L) : rnd(20), tx = t.x, tz = t.z, f = 0.5 + i * 0.05; shot('missile', tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: 3 }); this.blast(p, tx, tz, 3, base * 0.9, o); }); } }
    else if (k === 'drone') { const L = foes(24); for (let i = 0; i < 6 && L.length; i++) { const t = pick(L); shot('drone', t.x, t.z, { t: 0.35 }); this.after(0.35, () => this.strike(p, t, base * 0.9, { ...o, x, z, dx: 0, dz: 0 })); } }
    else if (k === 'tesla') { const L = foes(16).slice(0, 14); for (const t of L) { this.fx('bolt', x, z, { y: 3, pts: [r1(t.x), r1(t.z)], i: '', who: p.id, l: 20, m: 0 }); this.strike(p, t, base * 1.3, { ...o, x, z, dx: 0, dz: 0 }); } }
    else if (k === 'poison') { for (let i = 0; i < 5; i++) this.after(i * 0.5, () => { this.fx('cloud', x, z, { r: 13 }); this.blast(p, x, z, 13, base * 0.75, { ult: true, slow: 0.6 }); }); }
    else if (k === 'gravity') { this.fx('hole', x, z, { r: 15 }); this.blast(p, x, z, 15, base * 1.2, { ult: true, kb: -9, slow: 0.8 }); }
    else for (let i = 0; i < 3; i++) { const q = rnd(15); this.fx('star', q.x, q.z, { r: 5 }); this.after(0.3, () => this.blast(p, q.x, q.z, 5, base * 1.1, o)); }
  }
  // 변형 필살기: 방식(t)과 수치는 data.js 의 FORMS 에 있다. volley(난사)는 stepCar 에서 발사 속도를 올린다
  formUlt(p, F, base, T0, { foes, pick, rnd, line, shot, o }) {
    const { x, z } = p, v = base * F.m, hex = F.tr ? hexOf(F.tr) : null, O = { ...o, kb: F.kb || 5, slow: F.slow, hex };
    if (F.heal) for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * F.heal);
    if (F.t === 'rain') { const L = foes(24), c = F.aim && this.target(p, x, z, 24); for (let i = 0; i < F.n; i++) { const t = c || (L.length ? pick(L) : rnd(16)), f = 0.4 + i * 0.05, tx = t.x + (c ? 0 : (this.R() - 0.5) * 2), tz = t.z; shot(F.w, tx, tz, { t: r2(f) }); this.after(f, () => { this.fx('boom', tx, tz, { r: F.r }); this.blast(p, tx, tz, F.r, v, { ...O, air: true }); }); } }
    else if (F.t === 'line') { const c = F.aim && this.target(p, x, z, F.r), a0 = c ? Math.atan2(wd(c.x - x), wd(c.z - z)) : F.aim ? p.a : F.spin ? T0 * F.spin : this.R() * TAU; for (let i = 0; i < F.n; i++) { const a = a0 + (i * TAU) / F.n; shot(F.w, x + Math.sin(a) * F.r, z + Math.cos(a) * F.r); line(a, F.r, F.wd, v, O); } }
    else if (F.t === 'bolt') { const L = foes(F.r); for (let i = 0; i < F.n && L.length; i++) { const t = L.splice(Math.floor(this.R() * L.length), 1)[0]; this.fx('bolt', x, z, { y: 3, pts: [r1(t.x), r1(t.z)], i: '', who: p.id, l: 20, m: 'd' }); this.strike(p, t, v, { ...O, x, z, dx: 0, dz: 0 }); } }
    else if (F.t === 'pool') { const L = foes(22); for (let i = 0; i < F.n; i++) { const t = L.length ? pick(L) : rnd(14), tx = t.x, tz = t.z; for (let j = 0; j < 4; j++) this.after(j * 0.4, () => { this.fx('cloud', tx, tz, { r: F.r }); this.blast(p, tx, tz, F.r, v, O); }); } }
    else if (F.t === 'field' || F.t === 'wave') { const r = r1(F.t === 'wave' ? 5 + (F.r - 5) * Math.min(1, (T0 % 1.5) / 1.2) : F.r); this.fx(F.w, x, z, { r, who: p.id }); this.blast(p, x, z, r, v, O); }
  }
  // 돌진 스킬: 돌진하는 동안의 효과(DASHES). 속도·피해·치명타 같은 배율은 쓰는 곳에서 p.ds 를 본다
  stepDash(p, dt) {
    const k = p.ds, T = p.parts; if (k === 'repair') for (const q of T.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.03 * dt); else if (k === 'heart') { const c = this.core(p); c.hp = Math.min(c.mhp, c.hp + c.mhp * 0.05 * dt); }
    if ((p.dsT -= dt) > 0) return; p.dsT = 0.3; const base = 9 + p.power * 0.14, back = p.rad + 2, bx = p.x - (p.vx / (p.f || 1)) * back, bz = p.z - (p.vz / (p.f || 1)) * back, mine = (t) => this.objs.reduce((a, o) => a + (o.t === t && o.own === p.id ? 1 : 0), 0);
    if (k === 'engine') { this.fx('fire', bx, bz, { r: 3 }); for (let i = 0; i < 4; i++) this.after(i * 0.4, () => p.state === 'alive' && this.blast(p, bx, bz, 3, base * 0.5, {})); }
    else if (k === 'layer') { p.dsT = 0.6; if (mine('mine') < 8) this.addObj('mine', { x: bx, z: bz, own: p.id, ttl: 40 }); }
    else if (k === 'battery' || k === 'vamp') { const t = this.target(p, p.x, p.z, p.rad + 11); if (t) { this.fx('bolt', p.x, p.z, { y: 2, pts: [r1(t.x), r1(t.z)], i: '', who: p.id, l: 4, m: k === 'vamp' ? 'p' : 0 }); this.strike(p, t, base * (k === 'vamp' ? 0.7 : 1.1), { x: p.x, z: p.z, dx: 0, dz: 0 }); if (k === 'vamp') this.mend(p, base * 0.6); } }
    else if (k === 'plate') { let n = 0; for (const [m] of [...this.near(p.x, p.z, p.rad + 4)]) { const a = Math.atan2(wd(m.x - p.x), wd(m.z - p.z)); this.hitMob(m, base * 0.4, p, { kb: 16, dx: Math.sin(a), dz: Math.cos(a) }); n++; } if (n) this.fx('spin', p.x, p.z, { r: r1(p.rad + 4), who: p.id }); }
  }

  // ───────────── 한 틱
  step(dt = TICK) {
    this.tick++; this.time += dt;
    for (const p of this.players) if (p.state !== 'alive' && p.bot && !p.off && this.time - p.diedT > RULES.botBack) this.respawn(p.id);
    if (!this.king && this.time >= this.kingT && this.mobMode !== 'none') { this.king = this.addMob('king', 0, 45, RULES.kingAt / 60 + this.kingN * 8); this.king.mhp = this.king.hp = Math.round(MOBS.king.hp * this.D.mob * 30 * (1 + this.kingN * 1.5)); this.msg(null, '맵 중앙 부근에 폐허의 왕이 깨어났습니다! 가장 큰 피해를 준 사람이 왕관과 보물을 얻습니다', 'big'); log.info('WORLD', { event: 'king', hp: this.king.hp }); }
    if (this.haz.length) this.haz = this.haz.filter((h) => h.t > this.time);
    for (const L of this.used) L.length = 0; this.used.length = 0; for (const m of this.mobs) { const L = this.grid[ck(m.x, m.z)]; if (!L.length) this.used.push(L); L.push(m); }
    for (const p of this.players) if (p.state === 'alive') { if (p.dp > 0) this.stepDot(p, dt); if (p.state === 'alive') this.stepCar(p, dt); }
    this.bump(); this.stepObjs(dt);
    for (const m of this.mobs) if (!m.dead) this.stepMob(m, dt);
    if (this.later.length) { const now = this.later.filter((l) => l.t <= this.time); if (now.length) { this.later = this.later.filter((l) => l.t > this.time); for (const l of now) l.f(); } }
    this.stepDrops(dt);
    if (this.tick % 15 === 0) { this.spawn(); if (this.tick % 300 === 0) this.fillMap(); }
    this.mobs = this.mobs.filter((m) => !m.dead);
  }
  stepCar(p, dt) {
    const st = p.st;
    const still = p.bot && this.foeStop; if (p.bot && !still) think(this, p, dt);
    if (p.build) return this.stepDock(p, dt);
    if (this.time - p.hurtT > RULES.regenWait) { for (const q of p.parts.values()) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * RULES.regen * dt); if (this.time >= p.domeT) p.shield = Math.min(st.shield, p.shield + st.shield * 0.25 * dt); for (const b of p.bubs) if (b.sh > 0) b.sh = Math.min(b.sm, b.sh + b.sm * 0.25 * dt); }
    // 보호막은 깨지면 domeCd 초 뒤에 가득 찬 채로 다시 켜진다
    if (p.domeT && this.time >= p.domeT) { p.domeT = 0; p.shield = st.shield; } for (const b of p.bubs) if (b.shT && this.time >= b.shT) { b.shT = 0; b.sh = b.sm; const [x, z] = this.world(p, b.x, b.z); this.fx('bub', x, z, { r: r1((RULES.bubR + 0.5) * p.sz), who: p.id, i: [b.x, b.z], off: 0 }); }
    if (st.regen) for (const q of p.parts.values()) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + st.regen * dt);
    { const c = this.core(p); if (c.hp < c.mhp && this.time - (c.hitT ?? -99) > RULES.coreWait) c.hp = Math.min(c.mhp, c.hp + c.mhp * RULES.coreRegen * dt); }     // 선원실은 직접 맞지 않으면 서서히 회복
    for (const q of p.regs) if (q.hp < q.mhp) q.hp = Math.min(q.mhp, q.hp + q.mhp * RULES.wallHeal * dt);
    if (st.lay && !still && (p.layT -= dt * st.lay) <= 0) { p.layT = 9; if (this.objs.reduce((a, o) => a + (o.t === 'mine' && o.own === p.id ? 1 : 0), 0) < 8) this.addObj('mine', { x: p.x - Math.sin(p.a) * (p.rad + 2.5), z: p.z - Math.cos(p.a) * (p.rad + 2.5), own: p.id, ttl: 60 }); }
    if (st.repair) this.mend(p, st.repair * dt);
    // 이동: 몸을 돌리지 않고 앞뒤좌우 어디로든 바로 움직인다. 앞면은 보는 방향(inp.a)을, 없으면 가는 방향을 향한다
    const { mx, mz } = p.inp, mag = Math.min(1, Math.hypot(mx, mz)), dash = this.stepBoost(p, mag, dt), top = st.top * (dash ? (RULES.boostMul + st.fast * 0.5) * (p.dk === 'booster' ? 1.35 : 1) : 1); p.ds = dash ? p.dk : ''; if (dash) this.stepDash(p, dt);
    const face = p.inp.a ?? (mag > 0.1 ? Math.atan2(mx, mz) : p.a); p.a = wrap(p.a + clamp(wrap(face - p.a), -st.turn * dt, st.turn * dt));
    const wx = dash ? p.dash[0] * top : mag > 0.1 ? mx * top : 0, wz = dash ? p.dash[1] * top : mag > 0.1 ? mz * top : 0, ax = wx - p.vx, az = wz - p.vz, need1 = Math.hypot(ax, az), can = (dash ? 95 : 62) * st.grip * dt, u = need1 > can ? can / need1 : 1;
    p.vx += ax * u; p.vz += az * u; p.f = Math.hypot(p.vx, p.vz);
    p.x += p.vx * dt; p.z += p.vz * dt; this.wall(p);
    // 충돌: 늘 밀어내지만, 피해는 차지한 칸이 ramCells 이상일 때만 속도와 칸 수에 비례해 준다
    const sp = Math.hypot(p.vx, p.vz), B = p.b, heavy = st.cells >= RULES.ramCells;
    for (const [m] of [...this.near(p.x, p.z, p.rad + 1)]) {
      const [a, b] = this.local(p, m.x, m.z), mr = (m.r * 0.8) / p.sz, hw = p.H && p.H.half(b), x0 = (p.H ? -hw : B.x0 - 0.5) - mr, x1 = (p.H ? hw : B.x1 + 0.5) + mr, z0 = B.z0 - 0.5 - mr, z1 = B.z1 + 0.5 + mr;
      if (a < x0 || a > x1 || b < z0 || b > z1) continue;
      if (heavy && sp > 5 && this.time > m.ramT) {
        m.ramT = this.time + 0.35; const q = Math.atan2(wd(m.x - p.x), wd(m.z - p.z));
        this.hitMob(m, sp * 1.7 * st.ram * Math.sqrt(st.cells / 10) * (p.boost > 0 ? 1.8 : 1) * (1 + p.n * 0.06), p, { kb: sp * 1.1, dx: Math.sin(q), dz: Math.cos(q), air: sp > 10 }); this.fx('ram', m.x, m.z);
        if (m.d.boss) { p.vx *= 0.6; p.vz *= 0.6; }
      }
      let [na, nb] = [a, b]; const e = [a - x0, x1 - a, b - z0, z1 - b], i = e.indexOf(Math.min(...e)); if (i === 0) na = x0; else if (i === 1) na = x1; else if (i === 2) nb = z0; else nb = z1;
      if (m.d.boss) { const [wx, wz] = this.world(p, na, nb); p.x += (wd(m.x - wx)) * 0.5; p.z += (wd(m.z - wz)) * 0.5; } else [m.x, m.z] = this.world(p, na, nb);
    }
    if (p.ultOn > 0) this.stepUlt(p, dt);
    if (p.safe) { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.05 * dt); return; }   // 간이 안전구역 안에서는 서로 공격하지 못한다
    if (still) return;
    const quick = (p.ds === 'crew' ? 1.4 : 1) * (this.time < p.chT ? 1 - p.chV : 1) * (p.ultOn > 0 && FORMS[p.ultF]?.t === 'volley' ? FORMS[p.ultF].x : 1); for (const q of p.guns) { if (q.jamT > this.time) continue; if ((q.cd -= dt * st.rate * q.rate * quick) > 0) continue; const over = q.cd; q.cd = this.fire(p, q) ? Math.max(0, PARTS[q.k].cd + over) : 0.12; if (p.state !== 'alive') return; }
  }
  // 돌진 게이지: 누르는 동안 움직이는 방향으로 빨라지며 줄고, 쉬면 찬다. 가볍거나 부스터가 있으면 덜 쓰고 빨리 찬다. 바닥나면 boostMin 까지 차야 다시 쓴다
  stepBoost(p, mag, dt) {
    const st = p.st; p.boost -= dt; if (p.hold && p.fuel > 0) p.boost = Math.max(p.boost, dt * 1.5); const on = p.boost > 0 && p.dash;
    if (on) {
      if (mag > 0.1) { const m = Math.hypot(p.inp.mx, p.inp.mz); p.dash = [p.inp.mx / m, p.inp.mz / m]; }
      p.burnT = this.time; p.fuel -= (RULES.boostUse * (1 - RULES.lightUse * st.light) * dt) / (1 + st.boost); if (p.fuel <= 0) { p.fuel = p.boost = 0; p.hold = false; }
    } else if (this.time - p.burnT > RULES.boostWait) p.fuel = Math.min(100, p.fuel + RULES.boostFill * (1 + RULES.lightFill * st.light) * (1 + st.boost) * dt);
    return on;
  }
  // 두 기지의 겉모양(볼록 다각형)이 겹친 깊이와 밀어낼 방향. 안 겹치면 null (분리축 검사)
  overlap(a, b) {
    const X = wd(b.x - a.x), Z = wd(b.z - a.z), out = (p, ox, oz) => { const s = Math.sin(p.a) * p.sz, c = Math.cos(p.a) * p.sz; return p.poly.map(([x, z]) => [ox + c * x + s * z, oz - s * x + c * z]); }, A = out(a, 0, 0), B = out(b, X, Z); let o = 1e9, ux = 0, uz = 0;
    for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length]; let nx = q[1] - p[1], nz = p[0] - q[0]; const l = hyp(nx, nz); if (l < 1e-6) continue; nx /= l; nz /= l;
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const v of A) { const d = v[0] * nx + v[1] * nz; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (const v of B) { const d = v[0] * nx + v[1] * nz; if (d < b0) b0 = d; if (d > b1) b1 = d; }
      const f = a1 - b0, r = b1 - a0; if (f <= 0 || r <= 0) return null; if (f < o) { o = f; ux = nx; uz = nz; } if (r < o) { o = r; ux = -nx; uz = -nz; }
    }
    return [o, ux, uz];
  }
  // 기지끼리는 겹치지 않는다: 겹친 만큼 칸 수에 반비례해 서로 밀어낸다. 여럿이 몰렸을 때를 위해 세 번 되풀이하고, 부딪힌 피해는 첫 번째에만 준다
  bump() {
    const L = this.players.filter((p) => p.state === 'alive');
    for (const p of L) if (p.build) this.fence(p, L);
    // 꾸러미(보물섬)도 통과하지 못한다
    for (const p of L) if (!p.build && p.state === 'alive') for (const o of this.objs) {
      if (!BUNDLE[o.t]) continue; const x = wd(p.x - o.x), z = wd(p.z - o.z), r = p.br + 4; if (x > r || x < -r || z > r || z < -r) continue; const e = this.edge(p, o.x, o.z) - RULES.solid[o.t]; if (e >= 0) continue;
      const d = hyp(x, z) || 1, ux = d > 0.01 ? x / d : 1, uz = z / d, v = p.vx * ux + p.vz * uz; p.x -= ux * e; p.z -= uz * e; if (v < 0) { p.vx -= ux * v; p.vz -= uz * v; }
    }
    for (let n = 0; n < 3; n++) {
      let any = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j]; if (a.state !== 'alive' || b.state !== 'alive' || a.build || b.build || hyp(wd(a.x - b.x), wd(a.z - b.z)) > a.br + b.br) continue; const h = this.overlap(a, b); if (!h) continue; any = true;
        const [o, ux, uz] = h, v = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz, k = b.st.cells / (a.st.cells + b.st.cells), e = o + 0.02;
        a.x -= ux * e * k; a.z -= uz * e * k; b.x += ux * e * (1 - k); b.z += uz * e * (1 - k);
        if (n) continue;
        if (v > 3) {
          const hit = (p, q, m) => p.st.cells >= RULES.ramCells && this.hitCar(q, p.x, p.z, v * 7 * p.st.ram * m * (p.boost > 0 ? 1.8 : 1), p), cx = a.x + ux * Math.min(a.rad, hyp(wd(b.x - a.x), wd(b.z - a.z)) / 2), cz = a.z + uz * Math.min(a.rad, hyp(wd(b.x - a.x), wd(b.z - a.z)) / 2);
          hit(a, b, 1 - k); hit(b, a, k); { const ka = k * 1.3 * b.st.kb, kc = (1 - k) * 1.3 * a.st.kb; a.vx -= ux * v * ka; a.vz -= uz * v * ka; b.vx += ux * v * kc; b.vz += uz * v * kc; } this.fx('ram', cx, cz, { big: 1 });
        } else if (v > 0) { a.vx -= ux * v * k; a.vz -= uz * v * k; b.vx += ux * v * (1 - k); b.vz += uz * v * (1 - k); }      // 살살 닿으면 파고드는 속도만 없앤다
      }
      if (!any) break;
    }
  }
  wall(o) { o.x = wd(o.x); o.z = wd(o.z); }                              // 끝을 넘으면 반대쪽 끝에서 이어진다
  // 몬스터는 유저를 쫓지 않는다. 태어난 자리 둘레(7칸)를 돌아다니고, 공격 범위에 들어온 유저만 공격한다
  stepMob(m, dt) {
    if (m.dp > 0) { this.stepDot(m, dt); if (m.dead) return; }
    if (m.far === undefined || (m.tg && (m.tg.state !== 'alive' || m.tg.build)) || (this.tick + m.id) % 10 === 0) {
      m.tg = null; let bd = m.d.boss ? 22 : m.d.shoot ? m.d.shoot + 4 : 10, far = true;
      for (const p of this.players) if (p.state === 'alive') { const d = hyp(wd(p.x - m.x), wd(p.z - m.z)); if (d < 60) far = false; if (d < bd && !p.build) { bd = d; m.tg = p; } }
      m.far = far;
    }
    if (m.far && Math.abs(m.kx) + Math.abs(m.kz) < 0.4 && m.k !== 'king') return;                     // 아무도 못 보는 몬스터는 쉬게 해 계산을 줄인다
    m.air = Math.max(0, m.air - dt); m.slow -= dt;
    if (Math.abs(m.kx) + Math.abs(m.kz) > 0.4) { const n = Math.hypot(m.kx, m.kz); if (n > 22) { m.kx *= 22 / n; m.kz *= 22 / n; } m.x += m.kx * dt; m.z += m.kz * dt; const f = Math.exp(-6 * dt); m.kx *= f; m.kz *= f; }
    if (m.stun > 0) { m.stun -= dt; this.wall(m); return; }
    if (this.mobMode === 'stop') { this.wall(m); return; }
    m.cd -= this.time < m.chT ? dt * (1 - m.chV) : dt; m.wt -= dt;
    if (m.wt <= 0) { m.wt = 2.5 + this.R() * 4; const a = this.R() * TAU, r = this.R() * 7; m.wx = m.hx + Math.sin(a) * r; m.wz = m.hz + Math.cos(a) * r; }
    const dx = wd(m.wx - m.x), dz = wd(m.wz - m.z), L = Math.hypot(dx, dz), v = L > 0.5 ? (m.d.spd * 0.45 * (m.slow > 0 ? 0.4 : 1) * (0.88 + m.seed * 0.24)) / L : 0; let a = 0, b = 0;
    for (const o of this.grid[ck(m.x, m.z)]) if (o !== m) { const u = wd(m.x - o.x), w = wd(m.z - o.z), q = u * u + w * w, R = m.r + o.r; if (q < R * R && q > 1e-4) { const t = 0.7 / Math.sqrt(q); a += u * t; b += w * t; } }
    m.x += (dx * v + clamp(a, -3, 3)) * dt; m.z += (dz * v + clamp(b, -3, 3)) * dt; this.wall(m);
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
    this.after(t, () => { for (const p of this.players) if (p.state === 'alive' && this.edge(p, x, z) < r) this.hitCar(p, x, z, dmg, null); });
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
      if (!d.to) for (const p of this.players) if (p.state === 'alive' && Math.abs(wd(p.x - d.x)) < 30) { const q = Math.hypot(wd(p.x - d.x), wd(p.z - d.z)); if (q < p.st.magnet + 1.5 + (p.ds === 'magnet' ? 18 : 0) || (q < p.br + 2 && this.edge(p, d.x, d.z) < 1.5)) { d.to = p; d.v0 = 8; break; } }
      if (d.to) { const p = d.to, a = wd(p.x - d.x), b = wd(p.z - d.z), q = Math.hypot(a, b); d.v0 = (d.v0 || 10) + 60 * dt; if (q < 1.6 || q < d.v0 * dt) { d.ttl = 0; this.collect(p, d); } else { d.x += (a / q) * d.v0 * dt; d.z += (b / q) * d.v0 * dt; } }
    }
    this.drops = this.drops.filter((d) => d.ttl > 0);
  }

  // ───────────── 입력
  setInput(id, m) { const p = this.players[id]; if (!p || p.bot) return; const f = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0); p.inp = { mx: f(m.mx), mz: f(m.mz), ...(Number.isFinite(m.a) ? { a: wrap(m.a) } : {}) }; }
  setBot(id, on) { const p = this.players[id]; if (p) { p.bot = on; p.build = false; p.inp = { mx: 0, mz: 0 }; p.dirty = true; } }
  watch(id, t) { const p = this.players[id]; if (p && p.state !== 'alive' && this.players[t]?.state === 'alive') p.watch = t; }
  shopBuy(p, m) {
    const k = String(m.k), d = Object.hasOwn(DRAWS, k) && DRAWS[k]; if (!d) return '없는 물건입니다'; if (p.gold < d.cost) return '돈이 부족합니다';
    const g0 = Math.floor(p.gold); p.gold -= d.cost; const L = this.draw(p, k); log.info('SHOP', { event: 'draw', player: p.name, draw: k, cost: d.cost, gold_before: g0, gold_after: Math.floor(p.gold), got: L.map((o) => `${o.k}${o.lv ? `:${o.lv}` : ''}${o.mx ? `:${o.mx}` : ''}x${o.n}`).join(','), time: this.time }); return true;
  }
  cmd(id, m) {
    const p = this.players[id];
    if (!p || p.state !== 'alive' || !Object.hasOwn(COMMANDS, String(m.c))) return false;
    const r = !p.build && DOCKED.has(m.c) ? '정비 중에만 할 수 있습니다' : COMMANDS[m.c](this, p, m);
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
  // 체력이 절반 이하인 부품: [번호, 남은 %, 번호, 남은 %, …]. 화면에서 체력바와 불로 보인다
  hurtParts(p) { let L = 0, i = 0; for (const q of p.parts.values()) { if (q.hp <= q.mhp * 0.5 && PARTS[q.k].type !== 'lift') (L ||= []).push(i, Math.max(1, Math.round((q.hp / q.mhp) * 100))); i++; } return L; }
  snapshot(id, full) {
    const me = this.players[id], v = me.state === 'alive' ? me : this.players[me.watch] || me, X = v.x, Z = v.z, inR = (o, r) => Math.abs(wd(o.x - X)) < r && Math.abs(wd(o.z - Z)) < r;
    if (full) me.seen = {};
    const s = { t: 'snap', time: r2(this.time), cam: v.id, kt: r1(this.kingT), P: [], M: [], D: [], B: [], ev: [] };
    for (const p of this.players) {
      if (p.off) continue;                                              // 테스트 설정에서 뺀 상대. 늘 뒤 번호라 P[번호] 가 그대로 맞는다
      const near = p.state === 'alive', c = this.core(p);
      s.P.push([p.id, r2(p.x), r2(p.z), r2(p.a), p.state === 'alive' ? 1 : 0, r2(Math.max(0, c.hp / c.mhp)), p.power, 0, (p.boost > 0 ? 1 : 0) | (p.ultOn > 0 ? 2 : 0) | (p.shield > 1 ? 4 : 0) | (p.build ? 8 : 0) | (p.safe ? 64 : 0) | (this.time < p.chT ? 256 : 0) | (p.dp > 0 ? 512 : 0), r1(p.f || 0), p.ver, p.kills, p.n + 1, near ? this.lowParts(p) : 0, near ? r2(this.wreck(p)) : 0, r1(p.reach), r2(p.st.range), p.build ? r1(this.dockR(p)) : 0, near && inR(p, 50) ? this.hurtParts(p) : 0]);
      if (near && me.seen[p.id] !== p.ver) { me.seen[p.id] = p.ver; s.B.push([p.id, p.ver, [...p.parts.values()].map((q) => [q.x, q.y, q.z, PART_KEYS.indexOf(q.k), q.lv, 0, q.mx || '', q.dir || 0]), p.parts.body]); }
    }
    for (const m of this.mobs) if (inR(m, 56)) s.M.push([m.id, MOB_KEYS.indexOf(m.k), r1(m.x), r1(m.z), r2(m.hp / m.mhp), (m.elite ? 1 : 0) | (m.slow > 0 ? 2 : 0) | (m.stun > 0 ? 4 : 0) | (this.time < m.chT ? 8 : 0) | (m.dp > 0 ? 16 : 0), r2(m.air)]);
    for (const d of this.drops) if (inR(d, 60)) s.D.push([d.id, PICKUPS.indexOf(d.t), r1(d.x), r1(d.z), d.t === 'part' ? PART_KEYS.indexOf(d.k) : d.t === 'item' ? ITEM_KEYS.indexOf(d.k) : d.v > 3 ? 1 : 0, 0, d.lv || 1, d.mx || '']);
    s.O = this.objs.filter((o) => inR(o, 58)).map((o) => [o.id, OBJS.indexOf(o.t), o.x, o.z, o.r, o.own, o.k ? MOB_KEYS.indexOf(o.k) : -1, o.ttl < 1e6 ? Math.ceil(o.ttl) : 0, o.g ?? 0]);
    let n = 0; for (const e of this.events) if (e.to === undefined ? inR(e, 60) && (e.e !== 'hit' || n++ < 50) : e.to === id || e.to < 0) s.ev.push(e);
    const fo = this.focusOf(me), need = baseXp(me.n + 1); s.my = { tg: fo ? [fo.parts ? 1 : BUNDLE[fo.t] ? 2 : 0, fo.id] : 0, wr: r2(this.wreck(me)), life: r1(this.age(me) * 60), cr: Math.round(this.core(me).hp), cm: Math.round(this.core(me).mhp), sh: Math.round(me.shield), sm: Math.round(me.st.shield), xp: Math.floor(me.xp), xn: need, lc: baseCost(me.n + 1, me.xp), gold: Math.floor(me.gold), dw: Math.ceil(this.dockWait(me) * 10) / 10, dt: me.build && this.players.filter((q) => !q.bot && !q.off).length > 1 ? Math.ceil(me.dockT) : 0, safe: me.safe, ult: me.us.map((u) => (u ? Math.floor(me.uc[u.k] || 0) : 0)), uw: me.ultOn > 0 ? 9 : Math.max(0, Math.ceil(me.ultT - this.time)), fx: me.build ? this.fixAll(me) : 0, bg: Math.round(me.fuel), hits: this.time < me.hitsT ? me.hits : 0, ko: this.time < me.koT ? me.ko : 0, hp: [...me.parts.values()].map((q) => Math.round((q.hp / q.mhp) * 100)) };
    if (this.king && !this.king.dead) s.king = [r1(this.king.x), r1(this.king.z), r2(this.king.hp / this.king.mhp)];
    if (full || this.tick % 15 < 2) {                      // 먼 곳은 가끔만 보낸다: K = 모든 맵 요소(초당 2번), F = 먼 몬스터(종류, x, z 를 이어 붙인 목록)
      s.K = this.objs.map((o) => [o.id, OBJS.indexOf(o.t), o.x, o.z, o.r, o.own, -1, 0, o.g ?? 0]);
    }
    if (full || this.tick % 30 < 2) {                      // 초당 1번. 다가가는 동안 비지 않도록 30칸 밖부터 넉넉히 보내고, 겹치는 것은 화면 쪽에서 거른다
      s.F = []; for (const m of this.mobs) if (!inR(m, 30) && Math.hypot(wd(m.x - X), wd(m.z - Z)) < 318) s.F.push(MOB_KEYS.indexOf(m.k) + (m.elite ? 50 : 0), Math.round(m.x), Math.round(m.z));
    }
    if (full || me.dirty) {
      me.dirty = false; const st = me.st;
      s.me = { cls: me.cls, state: me.state, n: me.n, power: me.power, inv: me.inv, items: me.items, body: me.parts.body, auto: me.auto, build: me.build, parts: [...me.parts.values()].map((q) => [q.x, q.y, q.z, q.k, q.lv, 0, q.mx || '', q.xp || 0, q.dir || 0]), us: me.us.map((u) => (u ? [u.k, u.f] : 0)), its: me.its, dk: me.dk, sp: me.sp, pt: me.pt, ab: me.ab,
        st: { cells: st.cells, body: st.body, top: r1(st.top), crit: r2(st.crit), armor: r2(Math.min(0.75, st.armor)), light: r2(st.light), dmg: r2(st.dmg), rate: r2(st.rate), range: r2(st.range), area: r2(st.area), critd: r2(st.critd), regen: r1(st.regen), boss: r2(st.boss), ram: r2(st.ram), kb: r2(st.kb), shield: Math.round(st.shield) }, kills: me.kills, pk: me.pk, cleared: me.cleared, koBest: me.koBest, crowns: me.crowns, dealt: Math.round(me.dealt) };
      s.ship = this.ship ? 1 : 0; s.names = this.players.map((p) => ({ name: p.name, cls: p.cls, bot: p.bot }));
    }
    return s;
  }
}

// 정비(방벽 안)에서만 받는 명령
export const DOCKED = new Set(['fix', 'strip', 'feed', 'trait', 'stat', 'abil', 'buy', 'place', 'move', 'turn', 'remove', 'arrange', 'mountAll']);
const COMMANDS = {
  boost(g, p, m) {
    if (m.on === false) { p.hold = false; return true; }
    if (p.fuel < RULES.boostMin || p.build || p.boost > 0) return false; { const m = Math.hypot(p.inp.mx, p.inp.mz); p.dash = m > 0.1 ? [p.inp.mx / m, p.inp.mz / m] : [Math.sin(p.a), Math.cos(p.a)]; } p.boost = m.on ? 0.15 : 0.7; p.hold = m.on === true; g.fx('boost', p.x, p.z, { who: p.id });
  },
  // 스킬: i = 칸 번호(0~3). 주지 않으면 다 찬 칸 가운데 첫 번째
  ult(g, p, m) {
    const i = g.ready(p, m.i); if (i < 0) return false; const { k, f } = p.us[i]; p.uc[k] = 0; p.ut[k] = g.time; p.ultOn = RULES.ultTime; p.ultN = 0; p.ultS = k; p.ultF = f;
    g.msg(p, `${ultOf(k, f).name}!`, 'big'); g.fx('level', p.x, p.z); log.info('COMBAT', { event: 'ultimate', player: p.name, slot: i + 1, skill: k, form: f || 'none', time: g.time, power: p.power });
  },
  // 칸에 넣을 것 고르기: s = ult 스킬 칸 i 에 단 무기 k 의 스킬 | item 아이템 칸 i 에 가진 아이템 k | dash 돌진 스킬(단 유틸 k). 이미 다른 칸에 있으면 서로 바꾼다
  skill(g, p, m) {
    const k = String(m.k), i = Number(m.i), slot = (n) => Number.isInteger(i) && i >= 0 && i < n; let b;
    if (m.s === 'item') { if (!slot(RULES.itemSlots) || !Object.hasOwn(ITEMS, k)) return false; b = p.its[i]; const j = p.its.indexOf(k); if (j >= 0) p.its[j] = b; p.its[i] = k; }
    else if (m.s === 'ult') { if (!slot(RULES.ultSlots)) return false; if (!p.guns.some((q) => q.k === k)) return '달려 있는 무기의 스킬만 고를 수 있습니다'; p.uk = p.us.map((u) => u?.k); b = p.uk[i]; const j = p.uk.indexOf(k); if (j >= 0) p.uk[j] = b; p.uk[i] = k; g.recalc(p); }
    else if (m.s === 'dash') { if (![...p.parts.values()].some((q) => q.k === k && PARTS[k].type === 'util')) return '달려 있는 유틸의 스킬만 고를 수 있습니다'; b = p.dk; p.dashK = k; g.recalc(p); }
    else return false;
    log.info('BUILD', { event: 'skill', player: p.name, slot: `${m.s}${m.s === 'dash' ? '' : i + 1}`, before: b || 'none', after: k, time: g.time }); return true;
  },
  // 돈으로 수리: 자리를 주면 그 부품만, 주지 않으면 모두
  fix(g, p, m) { if (!Number.isInteger(m.x)) return g.fix(p); const q = partAt(p.parts, m.x, 1, m.z); return q ? g.fix(p, q) : '고칠 부품이 없습니다'; },
  // 모두 해제: 선원실만 남기고 부품을 모두 보관함에 넣는다
  strip(g, p) { const L = [...p.parts.values()].filter((q) => q.y === 1 && q.k !== 'core'); if (!L.length) return '뗄 부품이 없습니다'; for (const q of L) g.stow(p, q); g.recalc(p); g.msg(p, `부품 ${L.length}개를 떼어 보관함에 넣었습니다`, 'good'); log.info('BUILD', { event: 'strip', player: p.name, parts: L.length, time: g.time }); return true; },
  feed: (g, p, m) => g.feed(p, m.a, m.b, !!m.all),
  trait: (g, p, m) => g.trait(p, m.a, m.e),
  level: (g, p) => g.levelUp(p),
  // 능력치 점수 쓰기
  stat(g, p, m) {
    const k = String(m.k), n = p.pt[k] || 0; if (!Object.hasOwn(STATS, k)) return false; if (p.sp < 1) return '능력치 점수가 없습니다. 기지 레벨을 올리면 1점씩 받습니다'; if (n >= (STATS[k].max ?? Infinity)) return '이미 끝까지 올렸습니다';
    const w = p.power; p.sp--; p.pt[k] = n + 1; g.recalc(p); log.info('PICK', { event: 'stat', player: p.name, item: k, count: n + 1, left: p.sp, power_before: w, power_after: p.power, time: g.time }); return true;
  },
  // 기지 능력을 돈으로 올린다
  abil(g, p, m) {
    const k = String(m.k), n = p.ab[k] || 0; if (!Object.hasOwn(ABIL, k)) return false; if (n >= (ABIL[k].max ?? Infinity)) return '이미 끝까지 올렸습니다'; const c = abilCost(k, n); if (p.gold < c) return '돈이 부족합니다';
    p.gold -= c; p.ab[k] = n + 1; g.recalc(p); if (k === 'dome' && g.time >= p.domeT) p.shield = Math.min(p.st.shield, p.shield + ABIL.dome.v); log.info('PICK', { event: 'ability', player: p.name, item: k, count: n + 1, cost: c, gold_left: Math.floor(p.gold), before: r2(n * ABIL[k].v), after: r2((n + 1) * ABIL[k].v), time: g.time }); return true;
  },
  // 클릭한 몬스터, 기지, 꾸러미를 공격 대상으로 지정. 빈 곳을 클릭하면 풀린다
  target(g, p, m) {
    const id = Number(m.id), t = m.k === 'mob' ? g.mobs.find((q) => q.id === id && !q.dead) : m.k === 'car' && Number.isInteger(id) && id !== p.id ? g.players[id] : m.k === 'obj' ? g.objs.find((q) => q.id === id && BUNDLE[q.t]) : null; if (t && BUNDLE[t.t] && !g.canHit(p, t)) return `${josa(BUNDLE[t.t].name, '은', '는')} 기지 ${tierText(t.g)}만 공격할 수 있습니다`; p.focus = t || null; const ok = g.focusOf(p);
    log.info('COMBAT', { event: 'focus', player: p.name, target: ok ? ok.name || ok.k : 'none', time: g.time }); return !!ok || m.k === 'none';
  },
  buy: (g, p, m) => g.shopBuy(p, m),
  item(g, p, m) {
    const k = String(m.k); if (!Object.hasOwn(ITEMS, k) || !(p.items[k] > 0)) return false;
    if (p.build && k !== 'repair') return '정비를 끝내고 쓰세요';
    const at = (d) => { const s = Math.sin(p.a), c = Math.cos(p.a); return { x: p.x + s * d, z: p.z + c * d, own: p.id }; }, back = -(p.rad + 2.5);
    if (k === 'repair') { for (const q of p.parts.values()) q.hp = Math.min(q.mhp, q.hp + q.mhp * 0.4); g.fx('level', p.x, p.z); }
    else if (k === 'safe') g.addObj('safe', { ...at(0), ttl: 20 }); else if (k === 'lava') g.addObj('lava', { ...at(back - 3), ttl: 25 }); else if (k === 'turret') g.addObj('turret', { ...at(back), ttl: 30 });
    else if (k === 'mine') for (const d of [-0.5, 0, 0.5]) { const s = p.a + d; g.addObj('mine', { x: p.x + Math.sin(s) * back * 1.2, z: p.z + Math.cos(s) * back * 1.2, own: p.id, ttl: 90 }); }
    else if (k === 'bundle') { const o = at(p.rad + 5); let q = 0; while (!inTier(q, p.n + 1)) q++; while (q < TIERS.length - 1 && inTier(q + 1, p.n + 1) && p.power >= bundleRec('boss', q + 1)) q++; g.addObj('boss', { x: o.x, z: o.z, own: p.id, g: q }); }
    if (--p.items[k] <= 0) { delete p.items[k]; const r = ITEM_KEYS.find((o) => p.items[o] && !p.its.includes(o)), i = p.its.indexOf(k); if (r && i >= 0) p.its[i] = r; }   /* 다 쓴 칸은 칸에 없던 아이템이 잇는다 */ g.msg(p, `${ITEMS[k].name} 사용`, 'good'); log.info('ITEM', { event: 'use', player: p.name, item: k, x: p.x, z: p.z, time: g.time });
  },
  // 테스트 설정: 혼자 하기에서만. a = 동작 이름
  test(g, p, m) {
    if (!g.sandbox) return '테스트 설정은 혼자 하기에서만 쓸 수 있습니다';
    const k = String(m.k), n = clamp(Math.floor(Number(m.n)) || 1, 1, 50), a = String(m.a), say = (t) => g.msg(p, t, 'good');
    if (a === 'part') {
      if (!Object.hasOwn(PARTS, k) || k === 'core' || PARTS[k].type === 'lift') return '알 수 없는 부품입니다';
      const L = clamp(Math.floor(Number(m.lv)) || 1, 1, maxLvOf(k)), m0 = mixOf(k, L, FORMS[m.mx] ? [...m.mx].map((e) => e.repeat(m.mx.length > 1 ? FORM_PAIR : RULES.traitMax)).join('') : EL[m.mx] ? m.mx.repeat(RULES.traitMax) : ''), mx = m.mx ? m0 : rollMix(k, L, () => g.R()), sum = () => Object.values(p.inv).reduce((x, y) => x + y, 0), s0 = sum(); g.give(p, k, L, n, mx); const left = Math.max(0, sum() - s0);
      say(`${partName(k, L, mx)} ${n}개 획득. ${left ? `${left}개는 보관함에 있습니다` : '바로 달았습니다'}`);
    } else if (a === 'item') { if (!Object.hasOwn(ITEMS, k)) return '알 수 없는 아이템입니다'; g.addItem(p, k, Math.min(n, 99 - (p.items[k] || 0))); say(`${ITEMS[k].name} ${n}개 획득`); }
    else if (a === 'box') { if (!Object.hasOwn(BOXES, k)) return '알 수 없는 상자입니다'; g.openBox(p, k); }
    else if (a === 'gold') { p.gold += 1000; say('돈 1000 획득'); }
    else if (a === 'level') { g.levelUp(p, 'test'); say(`Lv.${p.n + 1}`); }
    else if (a === 'ult') { for (const u of p.us) if (u) p.uc[u.k] = 100; p.ultT = 0; say('스킬을 모두 채웠습니다'); }
    else if (a === 'heal') { for (const q of p.parts.values()) q.hp = q.mhp; p.shield = p.st.shield; say('모든 부품을 수리했습니다'); }
    else if (a === 'god') { p.god = !!m.on; say(p.god ? '무적을 켰습니다' : '무적을 껐습니다'); }
    else if (a === 'foes') { say(`상대 ${g.setFoes(m.n)}명`); }
    else if (a === 'foeMove') { g.setMoves({ foeMove: m.v }); say(g.foeStop ? '상대가 멈춥니다' : '상대가 움직입니다'); }
    else if (a === 'mobs') { g.setMoves({ mobs: m.v }); say({ act: '몬스터가 움직입니다', stop: '몬스터가 멈춥니다', none: '몬스터를 모두 없앴습니다' }[g.mobMode]); }
    else if (a === 'gather') { const c = g.gather(p); if (!c) return '상대가 없습니다. 상대 수를 늘리세요'; say(`상대 ${c}명을 불러왔습니다`); }
    else return '알 수 없는 테스트 동작입니다';
    if (!['foes', 'foeMove', 'mobs'].includes(a)) g.tested = true;
    p.dirty = true; log.info('ITEM', { event: 'test', act: a, item: m.k ?? m.v ?? '', n: m.n ?? '', lv: m.lv ?? '', power: p.power, time: g.time }); return true;
  },
  // 정비 시작과 끝. 다른 유저에게 calm 초 동안 공격받지 않아야 시작할 수 있다
  build: (g, p, m) => (m.on ? g.dock(p) : g.undock(p)),
  auto(g, p, m) { p.auto = !!m.on; },
  // 보관함 부품을 놓는다
  place(g, p, m) {
    const { k, x, y, z } = m, xp = Number(m.xp) || 0, lv = Number(m.lv) || 1; if (!Object.hasOwn(PARTS, String(k)) || k === 'core' || PARTS[k].type === 'lift' || !Number.isInteger(lv) || lv < 1 || lv > maxLvOf(k)) return '알 수 없는 부품입니다';
    const mx = mixOf(k, lv, String(m.mx || '')), why = whyNot(p.parts, k, x, y, z, lv); if (why) return why;
    if (!(p.inv[invKey(k, lv, mx, xp)] > 0)) return '보관함에 없는 부품입니다'; const hp = g.unstow(p, k, lv, mx, xp);
    p.parts.set(key(x, y, z), { x, y, z, k, lv, mx, xp, hp }); g.recalc(p); g.fx('place', p.x, p.z);
  },
  // 단 부품(선원실 포함)을 다른 칸으로 옮긴다. 체력은 그대로다. 같은 크기의 부품이 있으면 서로 자리를 바꾼다
  move(g, p, m) {
    const q = partAt(p.parts, m.x, m.y, m.z), { tx: x, tz: z } = m; if (!q || q.y !== 1) return '옮길 부품이 없습니다'; if (![x, z].every(Number.isInteger)) return '본체를 벗어났습니다';
    const o = partAt(p.parts, x, 1, z), swap = o && o !== q && footStep(o.k, o.lv) === footStep(q.k, q.lv), to = swap ? [o.x, 1, o.z] : [x, 1, z];
    if (!swap) { const why = whyNot(p.parts, q.k, ...to, q.lv, q); if (why) return why; }
    const a = [q.x, 1, q.z]; p.parts.delete(key(...a)); if (swap) { p.parts.delete(key(...to)); [o.x, o.y, o.z] = a; p.parts.set(key(...a), o); }
    [q.x, q.y, q.z] = to; p.parts.set(key(...to), q);
    g.recalc(p); g.fx('place', p.x, p.z); return true;
  },
  // 무기가 바라보는 쪽을 90도 돌린다: 앞 → 오른쪽 → 뒤 → 왼쪽
  turn(g, p, m) {
    const q = partAt(p.parts, m.x, m.y, m.z); if (!q || !isGun(q.k)) return '무기만 돌릴 수 있습니다'; if (allRound(q.k)) return '사방으로 쏘는 무기는 돌릴 필요가 없습니다';
    const b = q.dir; q.f = (b + 3) % 4; g.recalc(p); g.fx('place', p.x, p.z); log.info('BUILD', { event: 'turn', player: p.name, part: q.k, before: DIRS[b], after: DIRS[q.f], time: g.time }); return true;
  },
  remove(g, p, m) {
    const q = partAt(p.parts, m.x, m.y, m.z); if (!q || q.y !== 1) return false;
    if (q.k === 'core') return '선원실은 뗄 수 없습니다';
    g.stow(p, q); g.recalc(p);
  },
  arrange(g, p) { g.arrange(p); g.msg(p, '부품을 다시 배치했습니다', 'good'); return true; },
  // 보관함 부품을 모두 알맞은 자리에
  mountAll(g, p) {
    let n = 0; const ord = { weapon: 0, util: 1, block: 2 };
    for (const h of Object.keys(p.inv).sort((a, b) => ord[PARTS[a.split(':')[0]].type] - ord[PARTS[b.split(':')[0]].type] || b.split(':')[1] - a.split(':')[1])) { const { k, lv, mx, xp } = parseKey(h); while ((p.inv[h] || 0) > 0 && g.mount(p, k, lv, mx, xp, p.wear[h]?.[0] ?? 1)) { g.unstow(p, k, lv, mx, xp); n++; } }
    g.msg(p, n ? `부품 ${n}개를 달았습니다` : '달 수 있는 자리가 없습니다', n ? 'good' : 'bad');
  },
};
