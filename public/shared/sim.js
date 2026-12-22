// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// 권위 있는 게임 시뮬레이션. DOM/네트워크를 모르며 서버와 브라우저(솔로)에서 똑같이 돈다.
import {
  TILE, MAP_N as N, TICK, RULES, CLASSES, WEAPON_ATK, ARMOR_DEF, ARMOR_HP, OPTIONS, ITEMS, RECIPES, SHOP, BUILDS, CORE_COST,
  coreUpCost, buildUpCost, baseRadius, maxTowers, enhCost, enhChance, fuseCost, gachaPrice, xpNeed, MOBS, mobHp, mobAtk,
  gearName, gearPower, gearSell, dismantle, TIERS,
} from './data.js';
import { generateMap, rng, idx, inMap, solidAt, solidObj, moveBox } from './map.js';
import { think } from './bot.js';
import { log } from './log.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const tileOf = (v) => Math.floor(v / TILE);
const mid = (t) => t * TILE + TILE / 2;
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const FAR = 65535;

export class Game {
  // slots: [{name, cls, bot}], opts: {seed, difficulty}
  constructor(slots, opts = {}) {
    this.seed = (opts.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    this.R = rng(this.seed ^ 0x9e3779b9);
    this.difficulty = opts.difficulty || 'normal';
    this.map = generateMap(this.seed);
    this.time = 0; this.tick = 0; this.nextId = 1;
    this.wave = 1; this.phase = 'prep'; this.left = RULES.firstPrep;
    this.players = []; this.mobs = []; this.shots = []; this.drops = []; this.builds = []; this.zones = [];
    this.bgrid = new Map();            // 타일 인덱스 → 건물
    this.gridVer = 1;                  // 건물 배치가 바뀔 때마다 증가 (길찾기 캐시 무효화)
    this.fields = new Map();
    this.opened = new Set();
    this.events = [];
    this.over = null; this.raidQueue = [];
    log.info('LOAD', { seed: this.seed, map: `${N}x${N}`, ruins: this.map.ruins.length, crates: this.map.crates.length, shops: this.map.shops.length });
    slots.slice(0, RULES.maxPlayers).forEach((s, i) => this.addPlayer(i, s));
    for (let i = 0; i < RULES.wildMobs; i++) this.spawnWild();
    log.info('WAVE', { wave: 1, phase: 'prep', seconds: this.left });
  }

  // ---------- 플레이어 ----------
  addPlayer(id, s) {
    const cls = CLASSES[s.cls] ? s.cls : 'warrior', sp = this.map.spawns[id];
    const p = {
      id, name: String(s.name || `유저${id + 1}`).slice(0, 10), cls, bot: !!s.bot, x: mid(sp.x), y: mid(sp.y), face: Math.PI / 2,
      lv: 1, xp: 0, gold: 60, items: { hp: 2 }, gear: [], w: this.makeGear('w', 1, cls), a: this.makeGear('a', 1),
      state: 'alive', respawn: 0, inp: { mx: 0, my: 0, aim: null, atk: false }, cd: 0, skillCd: [0, 0, 0], potCd: 0,
      slow: 0, stun: 0, buff: 0, inv: 0, dash: null, hitT: 0, kills: 0, pk: 0, freeCore: true, dirty: true, swing: 0, brain: {},
    };
    this.players.push(p);
    this.calc(p); p.hp = p.st.hp; p.mp = p.st.mp;
    log.info('SPAWN', { player: p.name, cls, bot: p.bot, x: sp.x, y: sp.y });
  }

  makeGear(slot, tier, cls) {
    const o = [], keys = Object.keys(OPTIONS);
    for (let i = 0; i < (tier >= 4 ? 2 : tier >= 2 ? 1 : 0); i++) {
      const k = keys.splice(Math.floor(this.R() * keys.length), 1)[0];
      o.push([k, Math.round(OPTIONS[k][2] * tier * (0.7 + this.R() * 0.6))]);
    }
    return { id: this.nextId++, s: slot, c: slot === 'w' ? cls : null, t: tier, p: 0, o };
  }

  calc(p) {
    const c = CLASSES[p.cls], L = p.lv - 1;
    const st = { hp: c.hp + c.per.hp * L, mp: c.mp + c.per.mp * L, atk: c.atk + c.per.atk * L, def: c.def + c.per.def * L, spd: c.spd, crit: c.crit, ls: 0 };
    let spd = 0;
    for (const g of [p.w, p.a]) {
      if (!g) continue;
      const m = 1 + 0.13 * g.p;
      if (g.s === 'w') st.atk += WEAPON_ATK[g.t] * m; else { st.def += ARMOR_DEF[g.t] * m; st.hp += ARMOR_HP[g.t] * m; }
      for (const [k, v] of g.o) if (k === 'spd') spd += v; else st[k] += v;
    }
    st.spd *= 1 + Math.min(30, spd) / 100;
    for (const k of ['hp', 'mp', 'atk', 'def', 'spd']) st[k] = Math.round(st[k]);
    const r = p.st ? p.hp / p.st.hp : 1;
    p.st = st;
    p.hp = Math.min(st.hp, Math.max(p.hp > 0 ? 1 : 0, Math.round(st.hp * r))); p.mp = Math.min(st.mp, p.mp ?? st.mp);
    p.dirty = true;
  }

  core(pid) { return this.builds.find((b) => b.k === 'core' && b.own === pid && b.hp > 0) || null; }
  inBase(p) { const c = this.core(p.id); return !!c && Math.hypot(p.x - c.x, p.y - c.y) < baseRadius(c.lv) * TILE; }
  get pvpOn() { return this.wave > 1 || this.phase === 'raid'; }

  msg(p, text, c = '') { this.events.push({ e: 'msg', to: p ? p.id : -1, text, c }); }
  fx(k, x, y, extra) { this.events.push({ e: 'fx', k, x: Math.round(x), y: Math.round(y), ...extra }); }

  setInput(pid, i) {
    const p = this.players[pid];
    if (!p) return;
    const n = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    p.inp = { mx: n(i.mx), my: n(i.my), aim: Number.isFinite(i.aim) ? i.aim : null, atk: !!i.atk };
  }

  watch(pid, id) { const p = this.players[pid]; if (p && this.players[id]) p.watch = id; }

  // ---------- 명령 (모든 값은 신뢰하지 않고 검증) ----------
  cmd(pid, m) {
    const p = this.players[pid];
    if (!p || this.over || p.state !== 'alive' || !m || typeof m !== 'object') return false;
    const fn = COMMANDS[Object.hasOwn(COMMANDS, m.c) ? m.c : ''];
    if (!fn) { log.warn('CMD', { player: p.name, unknown: String(m.c).slice(0, 20) }); return false; }
    const ok = fn(this, p, m);
    if (ok) p.dirty = true;
    return !!ok;
  }

  has(p, need) { return Object.entries(need).every(([k, v]) => (k === 'gold' ? p.gold : p.items[k] || 0) >= v); }
  pay(p, need) {
    if (!this.has(p, need)) { this.msg(p, '재료가 부족합니다', 'bad'); this.fx('deny', p.x, p.y, { to: p.id }); return false; }
    for (const [k, v] of Object.entries(need)) this.give(p, k, -v);
    return true;
  }
  give(p, k, n) {
    if (k === 'gold') p.gold += n;
    else { p.items[k] = (p.items[k] || 0) + n; if (p.items[k] <= 0) delete p.items[k]; }
    p.dirty = true;
  }

  // ---------- 건설 ----------
  canPlace(p, k, tx, ty) {
    if (!Number.isInteger(tx) || !Number.isInteger(ty) || solidAt(this.map, tx, ty) || this.bgrid.has(idx(tx, ty))) return '설치할 수 없는 자리입니다';
    if (Math.hypot(mid(tx) - p.x, mid(ty) - p.y) > 6 * TILE) return '너무 멀리 있습니다';
    if (this.map.crates.some((c, i) => c.x === tx && c.y === ty && !this.opened.has(i))) return '상자를 먼저 여세요';
    if (k !== 'trap' && [...this.players.filter((q) => q !== p && q.state === 'alive'), ...this.mobs]
      .some((e) => Math.abs(e.x - mid(tx)) < 13 && Math.abs(e.y - mid(ty)) < 13)) return '누군가 서 있습니다';
    if (this.map.shops.some((s) => Math.hypot(s.x - tx, s.y - ty) < RULES.shopGap)) return '상점 근처에는 지을 수 없습니다';
    const cores = this.builds.filter((b) => b.k === 'core');
    if (k === 'core') {
      if (this.core(p.id)) return '이미 거점이 있습니다';
      if (cores.some((c) => Math.hypot(c.tx - tx, c.ty - ty) < RULES.baseGap)) return '다른 거점과 너무 가깝습니다';
      return null;
    }
    const c = this.core(p.id);
    if (!c) return '먼저 거점을 세우세요 (B)';
    if (Math.hypot(c.tx - tx, c.ty - ty) > baseRadius(c.lv)) return '거점 범위 밖입니다';
    const mine = this.builds.filter((b) => b.own === p.id);
    if (BUILDS[k].tower && mine.filter((b) => BUILDS[b.k].tower).length >= maxTowers(c.lv)) return `포탑은 최대 ${maxTowers(c.lv)}개 (코어 강화로 증가)`;
    if (!BUILDS[k].tower && mine.filter((b) => b.k === k).length >= RULES.maxWalls) return '더 지을 수 없습니다';
    return null;
  }

  addBuild(p, k, tx, ty) {
    const hp = Math.round(BUILDS[k].hp * (p.cls === 'warrior' ? 1.25 : 1));
    const b = { id: this.nextId++, k, own: p.id, tx, ty, x: mid(tx), y: mid(ty), lv: 1, hp, mhp: hp, cd: 0, aim: 0, hitT: -99 };
    this.builds.push(b); this.bgrid.set(idx(tx, ty), b); this.gridVer++;
    this.fx('build', b.x, b.y);
    log.info('BASE', { action: 'build', player: p.name, kind: k, x: tx, y: ty });
    return b;
  }

  removeBuild(b) {
    this.builds.splice(this.builds.indexOf(b), 1);
    this.bgrid.delete(idx(b.tx, b.ty)); this.gridVer++;
  }

  destroyBuild(b, by) {
    this.removeBuild(b);
    this.fx('boom', b.x, b.y, { r: b.k === 'core' ? 60 : 20 });
    if (b.k !== 'core') return;
    const owner = this.players[b.own], killer = by >= 0 ? this.players[by] : null;
    for (const o of this.builds.filter((q) => q.own === b.own)) { this.removeBuild(o); this.fx('boom', o.x, o.y, { r: 16 }); }
    this.dropAt(b.x, b.y, { gold: 80 * b.lv + 20 * this.wave }); this.dropAt(b.x, b.y, { k: 'iron', n: 4 * b.lv }); this.dropAt(b.x, b.y, { k: 'crystal', n: 2 * b.lv });
    if (killer) { this.gainXp(killer, 60 + 20 * this.wave); this.dropAt(b.x, b.y, { k: 'enh', n: 2 }); }
    this.msg(null, `${owner.name}의 거점이 ${killer ? `${killer.name}에게 ` : ''}파괴되었습니다!`, 'warn');
    this.msg(owner, '거점이 없습니다! 지금 죽으면 게임 오버', 'bad');
    owner.dirty = true;
    log.info('BASE', { action: 'destroyed', owner: owner.name, by: killer ? killer.name : 'monster', wave: this.wave });
  }

  // ---------- 드롭 ----------
  dropAt(x, y, d) {
    let px = x, py = y;
    for (let i = 0; i < 8; i++) {
      const a = this.R() * 6.28, r = 6 + this.R() * 16, qx = x + Math.cos(a) * r, qy = y + Math.sin(a) * r;
      if (!solidAt(this.map, tileOf(qx), tileOf(qy))) { px = qx; py = qy; break; }
    }
    this.drops.push({ id: this.nextId++, x: px, y: py, ttl: 60, wait: 0.35, ...d });
  }

  rollTier(bonus = 0) {
    const r = this.R() - bonus - Math.min(0.25, this.wave * 0.018);
    const t = r < -0.16 ? 5 : r < -0.03 ? 4 : r < 0.14 ? 3 : r < 0.45 ? 2 : 1;
    return Math.min(t, 2 + Math.floor(this.wave / 3));       // 초반에 전설이 나오지 않게 상한
  }
  randomGear(forCls, bonus) {
    const cs = Object.keys(CLASSES), c = forCls && this.R() < 0.65 ? forCls : cs[Math.floor(this.R() * 3)];
    return this.makeGear(this.R() < 0.5 ? 'w' : 'a', this.rollTier(bonus), c);
  }

  mobLoot(m, p) {
    const d = MOBS[m.k], luck = p?.cls === 'archer' ? 1.2 : 1, gm = 1 + 0.12 * (m.lv - 1);
    if (this.R() < 0.75 || d.boss) this.dropAt(m.x, m.y, { gold: Math.ceil(d.gold * gm * (0.7 + this.R() * 0.6)) });
    const roll = (c) => this.R() < c * luck;
    if (roll(0.3)) this.dropAt(m.x, m.y, { k: ['wood', 'stone', 'iron'][Math.floor(this.R() * 3)], n: 1 + Math.floor(this.R() * 3) });
    if (roll(0.1)) this.dropAt(m.x, m.y, { k: this.R() < 0.65 ? 'hp' : 'mp', n: 1 });
    if (roll(0.09)) this.dropAt(m.x, m.y, { k: this.R() < 0.6 ? 'crystal' : 'enh', n: 1 });
    if (roll(0.07)) this.dropAt(m.x, m.y, { g: this.randomGear(p?.cls, 0) });
    if (d.boss) {
      for (let i = 0; i < 3; i++) this.dropAt(m.x, m.y, { g: this.randomGear(p?.cls, 0.3) });
      this.dropAt(m.x, m.y, { k: 'enh', n: 4 }); this.dropAt(m.x, m.y, { k: 'crystal', n: 6 });
    }
  }

  openCrate(p, i) {
    const c = this.map.crates[i], x = mid(c.x), y = mid(c.y);
    this.opened.add(i);
    this.fx('open', x, y);
    const n = c.big ? 4 : 3;
    for (let j = 0; j < n; j++) {
      const r = this.R();
      if (r < 0.62) this.dropAt(x, y, { k: ['wood', 'stone', 'iron', 'wood', 'stone', 'crystal'][Math.floor(this.R() * 6)], n: 2 + Math.floor(this.R() * 3) });
      else if (r < 0.74) this.dropAt(x, y, { k: this.R() < 0.6 ? 'hp' : 'mp', n: 1 });
      else if (r < 0.8) this.dropAt(x, y, { k: 'enh', n: 1 });
      else if (r < 0.87) this.dropAt(x, y, { k: ['wall', 'trap', 'arrow'][Math.floor(this.R() * 3)], n: 1 });
      else this.dropAt(x, y, { gold: 15 + Math.floor(this.R() * 25 + this.wave * 4) });
    }
    if (this.R() < (c.big ? 0.5 : 0.28)) this.dropAt(x, y, { g: this.randomGear(p.cls, c.big ? 0.12 : 0) });
    log.debug('LOOT', { player: p.name, crate: i, big: !!c.big });
  }

  pickup(p) {
    for (const d of this.drops) {
      if (d.wait > 0 || d.ttl <= 0 || Math.abs(d.x - p.x) > RULES.pickupRadius || Math.abs(d.y - p.y) > RULES.pickupRadius) continue;
      if (d.g && p.gear.length >= RULES.maxGear) {
        if ((p.fullMsg || 0) < this.time) { p.fullMsg = this.time + 4; this.msg(p, '장비 가방이 가득 찼습니다', 'bad'); }
        continue;
      }
      d.ttl = 0;
      if (d.gold) p.gold += d.gold; else if (d.g) p.gear.push(d.g); else this.give(p, d.k, d.n);
      p.dirty = true;
      this.events.push({ e: 'get', to: p.id, gold: d.gold, k: d.k, n: d.n, g: d.g });
    }
  }

  // ---------- 전투 ----------
  // 공격자 src: 플레이어 id(0~3) 또는 -1(몬스터)
  hostile(src, e) {
    if (e.isMob) return src >= 0;
    const own = e.own ?? e.id;
    if (src === own) return false;
    if (e.own === undefined && e.state !== 'alive') return false;
    return src === -1 || this.pvpOn;
  }
  *targets(src) {
    if (src >= 0) yield* this.mobs;
    for (const p of this.players) if (this.hostile(src, p)) yield p;
    for (const b of this.builds) if (this.hostile(src, b)) yield b;
  }
  rad(e) { return e.isMob ? MOBS[e.k].r : e.tx !== undefined ? 9 : 7; }

  damage(e, raw, src, o = {}) {
    if (e.hp <= 0) return 0;
    let v = raw, crit = false;
    const sp = src >= 0 && !o.tower ? this.players[src] : null;
    if (sp) {
      if (this.R() * 100 < sp.st.crit) { crit = true; v *= 1.7; }
      if (sp.buff > 0) v *= 1.3;
      if (sp.bot) v *= { easy: 0.8, normal: 0.95, hard: 1.1 }[this.difficulty] || 1;
      if (sp.cls === 'archer' && dist(sp, e) < 30) v *= 0.65;
    }
    v *= 0.9 + this.R() * 0.2;
    if (e.isMob) {
      v *= MOBS[e.k].boss && o.tower ? 0.7 : 1;
      if (o.slow) e.slow = Math.max(e.slow, o.slow);
      if (o.stun && !MOBS[e.k].boss) e.stun = Math.max(e.stun, o.stun);
      if (sp) { e.aggro = src; e.aggroT = 6; }
    } else if (e.tx !== undefined) {
      v *= src >= 0 ? 0.8 : 1;
      e.hitT = this.time;
      if (e.k === 'core' && (e.alarm || 0) < this.time) { e.alarm = this.time + 12; this.msg(this.players[e.own], '거점이 공격받고 있습니다!', 'bad'); this.fx('alarm', e.x, e.y, { to: e.own }); }
    } else {
      if (e.inv > 0) return 0;
      v *= 60 / (60 + e.st.def);
      if (src >= 0) v *= RULES.pvpMul;
      if (e.buff > 0) v *= 0.65;
      if (o.slow) e.slow = Math.max(e.slow, o.slow * 0.6);
      if (o.stun) e.stun = Math.max(e.stun, o.stun * 0.5);
      e.hitT = this.time; e.lastBy = src; e.lastByT = this.time;
    }
    v = Math.max(1, Math.round(v));
    e.hp -= v;
    if (sp && sp.st.ls && sp.hp > 0) sp.hp = Math.min(sp.st.hp, sp.hp + (v * sp.st.ls) / 100);
    this.events.push({ e: 'dmg', x: Math.round(e.x), y: Math.round(e.y - 14), v, c: crit ? 1 : 0, p: e.isMob ? 0 : e.tx !== undefined ? 2 : 1 });
    if (o.kb && e.tx === undefined && !(e.isMob && MOBS[e.k].boss)) this.move(e, Math.cos(o.ka) * o.kb, Math.sin(o.ka) * o.kb);
    if (e.hp <= 0) {
      e.hp = 0;
      if (e.isMob) this.killMob(e, src); else if (e.tx !== undefined) this.destroyBuild(e, src); else this.killPlayer(e, src);
    }
    return v;
  }

  aoe(x, y, r, dmg, src, o = {}) {
    let n = 0;
    for (const e of [...this.targets(src)]) {
      if (e.hp <= 0 || Math.hypot(e.x - x, e.y - y) > r + this.rad(e)) continue;
      if (this.damage(e, dmg, src, { ...o, ka: Math.atan2(e.y - y, e.x - x) })) n++;
    }
    return n;
  }

  killMob(m, src) {
    m.dead = true;
    this.fx('die', m.x, m.y, { m: m.k });
    const p = src >= 0 ? this.players[src] : null;
    if (p) {
      p.kills++;
      const xp = Math.round(MOBS[m.k].xp * (1 + 0.22 * (m.lv - 1)));
      this.gainXp(p, xp);
    }
    this.mobLoot(m, p);
    if (MOBS[m.k].boss) this.msg(null, `${p ? p.name : '누군가'}이(가) ${MOBS[m.k].name}를 쓰러뜨렸습니다!`, 'good');
  }

  gainXp(p, n) {
    p.xp += n; p.dirty = true;
    while (p.xp >= xpNeed(p.lv) && p.lv < 50) {
      p.xp -= xpNeed(p.lv); p.lv++;
      this.calc(p); p.hp = p.st.hp; p.mp = p.st.mp;
      this.fx('level', p.x, p.y);
      this.msg(p, `레벨 업! Lv.${p.lv}`, 'good');
      const s = CLASSES[p.cls].skills.find((k) => k.lv === p.lv);
      if (s) this.msg(p, `새 기술 해금: ${s.name}`, 'good');
      log.info('LEVEL', { player: p.name, lv: p.lv, atk: p.st.atk, def: p.st.def, hp: p.st.hp });
    }
  }

  killPlayer(p, src) {
    // 몬스터에게 마무리되어도 5초 안에 때린 유저가 있으면 그 유저의 승리로 본다
    if (src < 0 && p.lastBy >= 0 && this.time - p.lastByT < 5) src = p.lastBy;
    const killer = src >= 0 && src !== p.id ? this.players[src] : null, core = this.core(p.id), final = !core;
    this.fx('pdie', p.x, p.y);
    if (killer || final) {                          // 패배한 유저의 소지품이 바닥에 떨어진다
      for (const [k, n] of Object.entries(p.items)) this.dropAt(p.x, p.y, { k, n });
      for (const g of p.gear) this.dropAt(p.x, p.y, { g });
      const gold = final ? p.gold : Math.floor(p.gold * 0.5);
      if (gold) this.dropAt(p.x, p.y, { gold });
      p.gold -= gold; p.items = {}; p.gear = [];
      if (final) { for (const g of [p.w, p.a]) if (g) this.dropAt(p.x, p.y, { g }); p.w = p.a = null; }
    } else p.gold = Math.floor(p.gold * 0.9);
    if (killer) {
      killer.pk++; this.gainXp(killer, 40 + p.lv * 20);
      this.msg(null, `${killer.name}이(가) ${p.name}을(를) 쓰러뜨렸습니다!`, 'warn');
      this.msg(killer, '전리품을 챙기세요!', 'good');
    }
    p.hp = 0; p.dash = null; p.buff = p.slow = p.stun = 0; p.dirty = true;
    log.info('DEATH', { player: p.name, by: killer ? killer.name : 'monster', wave: this.wave, hasBase: !final, lv: p.lv });
    if (final) return this.eliminate(p);
    p.state = 'dead'; p.respawn = 5 + Math.min(10, this.wave) * 0.5;
  }

  eliminate(p) {
    p.state = 'out'; p.outWave = this.wave; p.dirty = true;
    this.msg(null, `${p.name} 탈락 — 거점 없이 쓰러졌습니다`, 'warn');
    const alive = this.players.filter((q) => q.state !== 'out');
    p.rank = alive.length + 1;
    log.info('GAMEOVER', { player: p.name, wave: this.wave, rank: p.rank, time: this.time });
    if (alive.length <= 1 && this.players.length > 1) {
      const w = alive[0];
      if (w) { w.rank = 1; this.msg(null, `${w.name} 최후의 생존자!`, 'good'); }
      this.over = { winner: w ? w.id : -1, wave: this.wave };
      for (const q of this.players) q.dirty = true;
      log.info('GAMEOVER', { winner: w ? w.name : 'none', wave: this.wave, time: this.time });
    }
  }

  // 유저가 떠났을 때 AI가 이어받는다
  setBot(pid, on) { const p = this.players[pid]; if (p) { p.bot = on; p.inp = { mx: 0, my: 0, aim: null, atk: false }; p.brain = {}; p.dirty = true; } }

  autoAim(p, range) {
    let best = null, bd = range;
    for (const e of this.targets(p.id)) {
      if (e.hp <= 0) continue;
      let d = dist(p, e) - this.rad(e);
      if (e.tx !== undefined) { if (e.k === 'trap') continue; d += 40; }   // 건물보다 움직이는 적 우선
      if (d < bd && this.los(p, e)) { bd = d; best = e; }
    }
    return best;
  }
  los(a, b) {
    const d = dist(a, b), n = Math.ceil(d / 8);
    for (let i = 1; i < n; i++) {
      const x = tileOf(a.x + ((b.x - a.x) * i) / n), y = tileOf(a.y + ((b.y - a.y) * i) / n);
      if (!inMap(x, y) || solidObj(this.map.o[idx(x, y)])) return false;
    }
    return true;
  }
  aimOf(p, range) {
    if (p.inp.aim !== null) return p.inp.aim;
    const t = this.autoAim(p, range);
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : p.face;
  }

  shoot(src, x, y, a, o) {
    this.shots.push({ id: this.nextId++, src, x, y, a, vx: Math.cos(a) * o.spd, vy: Math.sin(a) * o.spd, life: o.range / o.spd, dmg: o.dmg, k: o.k, r: o.r || 3, aoe: o.aoe || 0, o: o.o || {} });
  }

  attack(p) {
    const c = CLASSES[p.cls], a = this.aimOf(p, c.range + 10);
    p.face = a; p.cd = c.cd; p.swing = 0.25;
    this.fx(c.melee ? 'slash' : 'fire', p.x, p.y, { a: +a.toFixed(2), who: p.id });
    if (c.melee) {
      for (const e of [...this.targets(p.id)]) {
        const d = dist(p, e) - this.rad(e);
        if (e.hp > 0 && d < c.range && (d < 4 || angDiff(Math.atan2(e.y - p.y, e.x - p.x), a) < 1.15)) this.damage(e, p.st.atk, p.id, { kb: 5, ka: a });
      }
    } else this.shoot(p.id, p.x, p.y - 4, a, { spd: p.cls === 'mage' ? 210 : 300, range: c.range, dmg: p.st.atk, k: p.cls === 'mage' ? 'bolt' : 'arrow', aoe: p.cls === 'mage' ? 14 : 0, o: { kb: 3 } });
  }

  skill(p, i) {
    const s = CLASSES[p.cls].skills[i];
    if (!s) return false;
    if (p.lv < s.lv) { this.msg(p, `Lv.${s.lv}에 배우는 기술입니다`, 'bad'); return false; }
    if (p.skillCd[i] > 0 || p.stun > 0 || p.dash) return false;
    if (p.mp < s.mp) { this.msg(p, 'MP가 부족합니다', 'bad'); return false; }
    p.mp -= s.mp; p.skillCd[i] = s.cd; p.swing = 0.3;
    const atk = p.st.atk, A = this.aimOf(p, p.cls === 'warrior' ? 90 : 170);
    const mv = p.inp.mx || p.inp.my ? Math.atan2(p.inp.my, p.inp.mx) : null;
    const spot = (r) => {                          // 지정 범위 기술의 중심점
      const t = this.autoAim(p, r);
      return t ? { x: t.x, y: t.y } : { x: p.x + Math.cos(A) * r * 0.6, y: p.y + Math.sin(A) * r * 0.6 };
    };
    switch (`${p.cls}${i}`) {
      case 'warrior0': this.fx('spin', p.x, p.y, { r: 44 }); this.aoe(p.x, p.y, 40, atk * 1.8, p.id, { kb: 14 }); break;
      case 'warrior1': p.face = mv ?? A; p.dash = { a: p.face, t: 0.24, v: 380, hit: new Set(), dmg: atk * 1.5 }; this.fx('dash', p.x, p.y, { a: p.face }); break;
      case 'warrior2': p.buff = 8; this.fx('buff', p.x, p.y); break;
      case 'mage0': p.face = A; this.shoot(p.id, p.x, p.y - 4, A, { spd: 180, range: 170, dmg: atk * 2, k: 'fireball', r: 5, aoe: 38, o: { kb: 8 } }); this.fx('fire', p.x, p.y, { a: A }); break;
      case 'mage1': this.fx('frost', p.x, p.y, { r: 70 }); this.aoe(p.x, p.y, 66, atk * 1.3, p.id, { slow: 3, kb: 6 }); break;
      case 'mage2': { const q = spot(160); this.zones.push({ id: this.nextId++, k: 'meteor', ...q, r: 58, t: 0.9, src: p.id, dmg: atk * 3.6 }); break; }
      case 'archer0': p.face = A; for (let j = -2; j <= 2; j++) this.shoot(p.id, p.x, p.y - 4, A + j * 0.16, { spd: 300, range: 170, dmg: atk * 0.95, k: 'arrow', o: { kb: 4 } }); this.fx('fire', p.x, p.y, { a: A }); break;
      case 'archer1': { const a = mv ?? A + Math.PI; p.dash = { a, t: 0.26, v: 320, hit: null }; p.inv = 0.4; this.fx('dash', p.x, p.y, { a }); break; }
      case 'archer2': { const q = spot(180); this.zones.push({ id: this.nextId++, k: 'rain', ...q, r: 48, t: 3, src: p.id, dmg: atk * 0.6, tick: 0.3, next: 0 }); break; }
    }
    log.debug('SKILL', { player: p.name, skill: s.name, mp: p.mp });
    return true;
  }

  // ---------- 이동/길찾기 ----------
  solidFor(own) {
    return (x, y) => {
      if (solidAt(this.map, x, y)) return true;
      const b = this.bgrid.get(idx(x, y));
      return !!b && b.own !== own && b.k !== 'trap';
    };
  }
  move(e, dx, dy) {
    e.solid ||= this.solidFor(e.isMob ? -1 : e.id);
    return moveBox(e, dx, dy, e.solid);
  }

  // 목표까지의 거리장(Dijkstra). 적 건물은 비용이 큰 통로로 취급해 "부수고 가는" 길도 찾는다.
  field(key, tx, ty, own) {
    let f = this.fields.get(key);
    const same = f && f.tx === tx && f.ty === ty && f.ver === this.gridVer;
    if (f && (same || this.time - f.at < 0.5)) return f.d;
    f = { tx, ty, ver: this.gridVer, at: this.time, d: new Uint16Array(N * N).fill(FAR) };
    const d = f.d, buckets = [[idx(tx, ty)]];
    d[idx(tx, ty)] = 0;
    for (let c = 0; c < buckets.length; c++) {
      const q = buckets[c];
      if (!q) continue;
      for (let h = 0; h < q.length; h++) {
        const i = q[h];
        if (d[i] !== c) continue;
        for (const s of [1, -1, N, -N]) {
          const j = i + s;
          if (d[j] <= c + 1 || this.map.g[j] === 2 || solidObj(this.map.o[j])) continue;
          const b = this.bgrid.get(j), nc = c + (b && b.own !== own && b.k !== 'trap' ? 9 : 1);
          if (nc < d[j]) { d[j] = nc; (buckets[nc] ||= []).push(j); }
        }
      }
    }
    this.fields.set(key, f);
    return d;
  }

  // 거리장을 따라 한 걸음. 길을 막은 적 건물이 있으면 그 건물을 돌려준다.
  follow(e, d, step, own) {
    const tx = tileOf(e.x), ty = tileOf(e.y), here = d[idx(tx, ty)];
    let best = here, bx = tx, by = ty;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if ((!a && !b) || !inMap(tx + a, ty + b)) continue;
      const v = d[idx(tx + a, ty + b)];
      if (v >= best) continue;
      if (a && b && (e.solid?.(tx + a, ty) || e.solid?.(tx, ty + b) || e.solid?.(tx + a, ty + b))) continue;
      best = v; bx = tx + a; by = ty + b;
    }
    const block = this.bgrid.get(idx(bx, by));
    const ang = Math.atan2(mid(by) - e.y, mid(bx) - e.x);
    if (here !== 0) this.move(e, Math.cos(ang) * step, Math.sin(ang) * step);
    e.face = ang;
    return block && block.own !== own && block.k !== 'trap' ? block : null;
  }

  // ---------- 몬스터 ----------
  addMob(k, x, y, extra = {}) {
    const lv = this.wave, hp = mobHp(k, lv);
    const m = { id: this.nextId++, isMob: true, k, lv, x, y, hp, mhp: hp, face: 0, cd: 0, slow: 0, stun: 0, aggro: -1, aggroT: 0, wander: 0, wa: 0, swing: 0, raid: false, ...extra };
    this.mobs.push(m);
    return m;
  }
  mobKind(raid) {
    const w = this.wave + (raid ? 1 : 0), ks = Object.keys(MOBS).filter((k) => MOBS[k].from <= w && !MOBS[k].boss);
    return ks[Math.floor(this.R() * ks.length)];
  }
  spawnWild() {
    for (let i = 0; i < 20; i++) {
      const x = 3 + Math.floor(this.R() * (N - 6)), y = 3 + Math.floor(this.R() * (N - 6));
      if (!this.map.reach[idx(x, y)] || this.bgrid.has(idx(x, y))) continue;
      const q = { x: mid(x), y: mid(y) };
      if (this.players.some((p) => p.state !== 'out' && dist(p, q) < (this.time ? 260 : 130))) continue;
      if (this.builds.some((b) => b.k === 'core' && dist(b, q) < 14 * TILE)) continue;
      if (this.map.shops.some((s) => Math.hypot(s.x - x, s.y - y) < 8)) continue;
      return this.addMob(this.mobKind(false), q.x, q.y);
    }
    return null;
  }

  startRaid() {
    this.phase = 'raid'; this.left = RULES.raid;
    this.raidQueue = [];
    const boss = this.wave % 5 === 0;
    for (const p of this.players) {
      if (p.state === 'out') continue;
      const n = Math.min(26, 5 + this.wave * 2);
      for (let i = 0; i < n; i++) this.raidQueue.push({ t: this.time + 1 + (i / n) * 25, pid: p.id, k: this.mobKind(true) });
      if (boss) this.raidQueue.push({ t: this.time + 8, pid: p.id, k: 'ogre' });
    }
    this.raidQueue.sort((a, b) => a.t - b.t);
    this.msg(null, `웨이브 ${this.wave} 습격 시작!${boss ? ' 오우거 군주 출현!' : ''}`, 'bad');
    this.fx('horn', 0, 0, { to: -1 });
    log.info('WAVE', { wave: this.wave, phase: 'raid', seconds: this.left, spawns: this.raidQueue.length, boss });
  }
  spawnRaider(q) {
    const p = this.players[q.pid];
    if (p.state === 'out') return;
    const c = this.core(q.pid), t = c || p, f = this.field(c ? `c${q.pid}` : `p${q.pid}`, tileOf(t.x), tileOf(t.y), -1);
    for (let i = 0; i < 60; i++) {
      const a = this.R() * 6.28, r = 15 + this.R() * 7, x = Math.round(tileOf(t.x) + Math.cos(a) * r), y = Math.round(tileOf(t.y) + Math.sin(a) * r);
      if (!inMap(x, y) || solidAt(this.map, x, y) || this.bgrid.has(idx(x, y)) || f[idx(x, y)] > 45) continue;
      this.addMob(q.k, mid(x), mid(y), { raid: true, pid: q.pid });
      this.fx('spawn', mid(x), mid(y));
      return;
    }
    log.warn('WAVE', { event: 'raid_spawn_failed', target: p.name, wave: this.wave, next: '습격 대상 주변에 빈 타일이 없음' });
  }
  endRaid() {
    const cleared = !this.raidQueue.length && !this.mobs.some((m) => m.raid);
    for (const m of this.mobs) if (m.raid) { m.dead = true; this.fx('spawn', m.x, m.y); }
    this.raidQueue = [];
    this.wave++; this.phase = 'prep'; this.left = RULES.prep;
    this.opened.clear();
    for (const m of this.mobs) {                 // 웨이브 상승 → 살아있는 모든 몬스터도 레벨 상승
      if (m.dead) continue;
      const r = m.hp / m.mhp;
      m.lv = this.wave; m.mhp = mobHp(m.k, m.lv); m.hp = Math.max(1, Math.round(m.mhp * r));
    }
    for (const p of this.players) if (p.state !== 'out') { p.gold += 40 + this.wave * 12; this.gainXp(p, 20 + this.wave * 8); }
    this.msg(null, `습격 종료! 웨이브 ${this.wave} — 몬스터 레벨 ${this.wave}, 상자 보급 완료`, 'good');
    log.info('WAVE', { wave: this.wave, phase: 'prep', seconds: this.left, cleared, mobLevel: this.wave, alive: this.players.filter((p) => p.state !== 'out').length });
  }

  stepMob(m, dt) {
    const d = MOBS[m.k];
    m.cd -= dt; m.swing -= dt; m.slow -= dt; m.aggroT -= dt;
    if (m.stun > 0) { m.stun -= dt; return; }
    const step = d.spd * (m.slow > 0 ? 0.45 : 1) * dt;
    // 대상 선정
    let t = null, bd = m.raid ? 95 : 78;
    if (m.aggro >= 0 && m.aggroT > 0 && this.players[m.aggro].state === 'alive') { t = this.players[m.aggro]; if (dist(m, t) > 260) t = null; }
    if (!t) for (const p of this.players) if (p.state === 'alive') { const q = dist(m, p); if (q < bd) { bd = q; t = p; } }
    if (t && !this.los(m, t) && !m.raid && dist(m, t) > 40) t = null;
    let goal = null;
    if (m.raid) {
      let p = this.players[m.pid];
      if (p.state === 'out') { p = this.players.find((q) => q.state !== 'out') || p; m.pid = p.id; }
      goal = this.core(m.pid) || (p.state === 'alive' ? p : null);
      if (!t || (dist(m, t) > 40 && !this.los(m, t))) t = goal;
    }
    const strike = (e) => {
      if (m.cd > 0) return;
      m.cd = d.cd; m.swing = 0.25; m.face = Math.atan2(e.y - m.y, e.x - m.x);
      const atk = mobAtk(m.k, m.lv);
      if (d.ranged) this.shoot(-1, m.x, m.y - 4, m.face, { spd: 150, range: d.range + 30, dmg: atk, k: m.k === 'imp' ? 'ember' : 'bone', aoe: m.k === 'imp' ? 16 : 0 });
      else if (d.boss) { this.fx('slam', m.x, m.y, { r: 46 }); this.aoe(m.x, m.y, 42, atk, -1, { kb: 16 }); }
      else this.damage(e, atk, -1, { kb: 3, ka: m.face });
    };
    if (t) {
      const q = dist(m, t) - this.rad(t);
      if (q < d.range && (!d.ranged || this.los(m, t))) { m.face = Math.atan2(t.y - m.y, t.x - m.x); strike(t); return; }
      const straight = t !== goal && this.los(m, t);
      let block;
      if (straight) {
        const a = Math.atan2(t.y - m.y, t.x - m.x);
        const ox = m.x, oy = m.y;
        this.move(m, Math.cos(a) * step, Math.sin(a) * step); m.face = a;
        if (Math.hypot(m.x - ox, m.y - oy) < step * 0.3) {
          block = this.bgrid.get(idx(tileOf(m.x + Math.cos(a) * 13), tileOf(m.y + Math.sin(a) * 13)));
          if (!block) this.move(m, Math.cos(a + 1.5) * step, Math.sin(a + 1.5) * step);
        }
      } else if (m.raid || dist(m, t) < 260) {
        const core = t.tx !== undefined, own = core ? t.own : t.id;
        block = this.follow(m, this.field(`${core ? 'c' : 'p'}${own}`, tileOf(t.x), tileOf(t.y), -1), step, -1);
      }
      if (block && block.k !== 'trap' && block.hp > 0 && dist(m, block) < 26 + d.r) strike(block);
      return;
    }
    m.wander -= dt;                              // 배회
    if (m.wander <= 0) { m.wander = 1 + this.R() * 3; m.wa = this.R() < 0.4 ? null : this.R() * 6.28; }
    if (m.wa !== null) { this.move(m, Math.cos(m.wa) * step * 0.5, Math.sin(m.wa) * step * 0.5); m.face = m.wa; }
  }

  // ---------- 틱 ----------
  step(dt = TICK) {
    this.time += dt; this.tick++;
    if (!this.over) {
      this.left -= dt;
      if (this.phase === 'raid') {
        while (this.raidQueue.length && this.raidQueue[0].t <= this.time) this.spawnRaider(this.raidQueue.shift());
        if (this.left <= 0 || (!this.raidQueue.length && !this.mobs.some((m) => m.raid))) this.endRaid();
      } else if (this.left <= 0) this.startRaid();
    }
    for (const p of this.players) this.stepPlayer(p, dt);
    for (const m of this.mobs) if (!m.dead) this.stepMob(m, dt);
    this.stepShots(dt); this.stepBuilds(dt); this.stepZones(dt);
    for (const d of this.drops) { d.ttl -= dt; d.wait -= dt; }
    this.drops = this.drops.filter((d) => d.ttl > 0);
    this.mobs = this.mobs.filter((m) => !m.dead);
    if (this.tick % 30 === 0) { let wild = 0; for (const m of this.mobs) if (!m.raid) wild++; if (wild < RULES.wildMobs) this.spawnWild(); }
  }

  stepPlayer(p, dt) {
    if (p.state === 'out') return;
    if (p.state === 'dead') {
      p.respawn -= dt;
      if (p.respawn > 0) return;
      const c = this.core(p.id);
      if (!c) return this.eliminate(p);          // 부활 대기 중 거점 파괴
      p.state = 'alive'; p.x = c.x; p.y = c.y + 4; p.hp = p.st.hp; p.mp = p.st.mp; p.inv = 2.5; p.dirty = true; p.lastBy = undefined;
      this.fx('level', p.x, p.y);
      log.info('SPAWN', { player: p.name, reason: 'respawn', x: c.tx, y: c.ty });
      return;
    }
    if (p.bot && !this.over) think(this, p, dt);
    p.cd -= dt; p.potCd -= dt; p.slow -= dt; p.inv -= dt; p.swing -= dt; p.buff -= dt;
    for (let i = 0; i < 3; i++) p.skillCd[i] -= dt;
    const base = this.inBase(p), calm = this.time - p.hitT > 5;
    p.hp = Math.min(p.st.hp, p.hp + p.st.hp * dt * (base ? (calm ? 0.06 : 0.015) : calm ? 0.012 : 0));
    p.mp = Math.min(p.st.mp, p.mp + p.st.mp * dt * (base ? 0.05 : 0.025));
    if (p.dash) {
      const D = p.dash;
      this.move(p, Math.cos(D.a) * D.v * dt, Math.sin(D.a) * D.v * dt);
      if (D.hit) for (const e of [...this.targets(p.id)]) if (e.hp > 0 && !D.hit.has(e) && dist(p, e) < 18 + this.rad(e)) { D.hit.add(e); this.damage(e, D.dmg, p.id, { stun: 1.2, kb: 10, ka: D.a }); }
      if ((D.t -= dt) <= 0) p.dash = null;
    } else if (p.stun > 0) p.stun -= dt;
    else {
      const { mx, my } = p.inp, l = Math.hypot(mx, my);
      if (l > 0.1) {
        const k = (p.st.spd * (p.slow > 0 ? 0.55 : 1) * (p.swing > 0 ? 0.6 : 1) * dt) / Math.max(1, l);
        this.move(p, mx * k, my * k);
        if (p.swing <= 0) p.face = Math.atan2(my, mx);
      }
      if (p.inp.atk && p.cd <= 0) this.attack(p);
    }
    this.pickup(p);
  }

  stepShots(dt) {
    for (const s of this.shots) {
      s.life -= dt;
      const n = Math.ceil((Math.hypot(s.vx, s.vy) * dt) / 6);
      for (let i = 0; i < n && s.life > 0; i++) {
        s.x += (s.vx * dt) / n; s.y += (s.vy * dt) / n;
        const tx = tileOf(s.x), ty = tileOf(s.y + 3);
        let hit = null, stop = !inMap(tx, ty) || solidObj(this.map.o[idx(tx, ty)]);
        if (!stop) for (const e of this.targets(s.src)) {
          if (e.hp <= 0 || e.k === 'trap') continue;
          if (Math.abs(e.x - s.x) < this.rad(e) + s.r && Math.abs(e.y - 4 - s.y) < this.rad(e) + s.r + 2) { hit = e; break; }
        }
        if (!hit && !stop) continue;
        s.life = 0;
        if (s.aoe) { this.fx('boom', s.x, s.y, { r: s.aoe }); this.aoe(s.x, s.y, s.aoe, s.dmg, s.src, s.o); }
        else if (hit) this.damage(hit, s.dmg, s.src, { ...s.o, ka: s.a });
        else this.fx('tick', s.x, s.y);
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  stepBuilds(dt) {
    for (const b of [...this.builds]) {
      if (b.hp <= 0) continue;
      const D = BUILDS[b.k], owner = this.players[b.own];
      b.cd -= dt;
      if (b.k === 'core') { if (this.time - b.hitT > 8) b.hp = Math.min(b.mhp, b.hp + b.mhp * 0.01 * dt); continue; }
      if (b.cd > 0 || b.k === 'wall') continue;
      const core = this.core(b.own), dmg = D.dmg * (1 + 0.55 * (b.lv - 1)) * (1 + 0.15 * ((core?.lv || 1) - 1)) * (1 + 0.05 * (owner.lv - 1)) * (owner.cls === 'mage' ? 1.2 : 1);
      if (b.k === 'totem') {
        b.cd = 1;
        let used = false;
        const heal = 0.02 + 0.01 * b.lv;
        if (owner.state === 'alive' && dist(owner, b) < D.range && owner.hp < owner.st.hp) { owner.hp = Math.min(owner.st.hp, owner.hp + owner.st.hp * heal); used = true; }
        for (const o of this.builds) if (o.own === b.own && o.hp < o.mhp && dist(o, b) < D.range) { o.hp = Math.min(o.mhp, o.hp + o.mhp * heal * 0.5); used = true; }
        if (used) this.fx('heal', b.x, b.y, { r: D.range });
        continue;
      }
      let t = null, bd = b.k === 'trap' ? 14 : D.range;
      for (const e of this.targets(b.own)) {
        if (e.tx !== undefined || e.hp <= 0) continue;
        const q = dist(b, e);
        if (q < bd) { bd = q; t = e; }
      }
      if (!t) { b.cd = 0.1; continue; }
      b.cd = D.cd; b.aim = Math.atan2(t.y - b.y, t.x - b.x);
      if (b.k === 'trap') { this.fx('trap', b.x, b.y); this.damage(t, dmg, b.own, { tower: true, slow: 1 }); if ((b.hp -= 5) <= 0) this.removeBuild(b); continue; }
      // 포탑은 자기 구조물 너머로 쏘므로 벽을 무시하고 즉시 맞는 유도탄을 쓴다
      this.fx('shot', b.x, b.y - 16, { k2: b.k, x2: Math.round(t.x), y2: Math.round(t.y - 4) });
      const o = { tower: true, slow: D.slow || 0 };
      if (D.aoe) this.aoe(t.x, t.y, D.aoe, dmg, b.own, o); else this.damage(t, dmg, b.own, o);
    }
  }

  stepZones(dt) {
    for (const z of this.zones) {
      z.t -= dt;
      if (z.k === 'meteor' && z.t <= 0) { this.fx('meteor', z.x, z.y, { r: z.r }); this.aoe(z.x, z.y, z.r, z.dmg, z.src, { kb: 14, stun: 0.6 }); }
      if (z.k === 'rain' && (z.next -= dt) <= 0) { z.next = z.tick; this.aoe(z.x, z.y, z.r, z.dmg, z.src, { slow: 0.5 }); }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }

  // ---------- 스냅샷 ----------
  // 화면 주변만 담는다. pid 의 개인 정보(me)는 바뀐 경우에만 포함.
  snapshot(pid, full = false) {
    const p = this.players[pid];
    let v = p;
    if (p.state === 'out') v = this.players[p.watch] && this.players[p.watch].state !== 'out' ? this.players[p.watch] : this.players.find((q) => q.state !== 'out') || p;
    const see = (e, m = 0) => Math.abs(e.x - v.x) < 400 + m && Math.abs(e.y - v.y) < 360 + m, r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;
    const s = {
      t: 'snap', now: r2(this.time), ph: this.phase, left: Math.ceil(this.left), w: this.wave, pvp: this.pvpOn, v: v.id, over: this.over,
      P: this.players.filter((q) => q.state === 'alive' && see(q)).map((q) => [q.id, r1(q.x), r1(q.y), r2(q.face), Math.ceil(q.hp), q.st.hp, q.lv, (q.swing > 0 ? 1 : 0) | (q.buff > 0 ? 2 : 0) | (q.slow > 0 ? 4 : 0) | (q.stun > 0 ? 8 : 0) | (q.inv > 0 ? 16 : 0) | (q.dash ? 32 : 0), q.w?.t || 1, q.a?.t || 1]),
      M: this.mobs.filter((m) => !m.dead && see(m)).map((m) => [m.id, r1(m.x), r1(m.y), r2(m.face), m.hp, m.mhp, m.lv, (m.swing > 0 ? 1 : 0) | (m.slow > 0 ? 4 : 0) | (m.stun > 0 ? 8 : 0) | (m.raid ? 64 : 0), m.k]),
      J: this.shots.filter((q) => see(q)).map((q) => [q.id, r1(q.x), r1(q.y), r2(q.a), q.k]),
      B: this.builds.filter((b) => see(b)).map((b) => [b.id, b.k, b.own, b.tx, b.ty, b.lv, Math.ceil(b.hp), b.mhp, r2(b.aim)]),
      D: this.drops.filter((d) => see(d)).map((d) => [d.id, Math.round(d.x), Math.round(d.y), d.gold ? 'gold' : d.g ? `g${d.g.t}${d.g.s}` : d.k]),
      Z: this.zones.filter((z) => see(z)).map((z) => [z.id, z.k, Math.round(z.x), Math.round(z.y), z.r, r2(z.t)]),
      ev: this.events.filter((e) => (e.to === undefined ? see(e) : e.to === -1 || e.to === pid)),
    };
    if (full || this.tick % 15 < 2) {
      s.o = [...this.opened];
      s.S = this.players.map((q) => { const c = this.core(q.id); return { id: q.id, name: q.name, cls: q.cls, lv: q.lv, bot: q.bot, st: q.state, k: q.kills, pk: q.pk, rank: q.rank, c: c ? [c.tx, c.ty, c.lv, Math.ceil((c.hp / c.mhp) * 100)] : null }; });
    }
    const c = this.core(pid);
    s.my = { hp: Math.ceil(p.hp), mp: Math.floor(p.mp), cd: p.skillCd.map((x) => Math.max(0, r1(x))), pot: Math.max(0, r1(p.potCd)), st: p.state, rs: Math.ceil(p.respawn), base: this.inBase(p) };
    if (full || p.dirty) {
      s.me = { id: pid, cls: p.cls, lv: p.lv, xp: p.xp, need: xpNeed(p.lv), gold: p.gold, items: p.items, gear: p.gear, w: p.w, a: p.a, st: p.st, core: c ? c.lv : 0, free: p.freeCore, towers: this.builds.filter((b) => b.own === pid && BUILDS[b.k].tower).length, rank: p.rank, outWave: p.outWave, kills: p.kills, pk: p.pk };
      p.dirty = false;
    }
    return s;
  }
  flushEvents() { this.events = []; }
}

// ---------- 명령 처리기 ----------
const findGear = (p, id) => (p.w?.id === id ? p.w : p.a?.id === id ? p.a : p.gear.find((g) => g.id === id));
const dropGear = (p, id) => { const i = p.gear.findIndex((g) => g.id === id); return i < 0 ? null : p.gear.splice(i, 1)[0]; };
const atShop = (g, p) => g.map.shops.some((s) => Math.hypot(mid(s.x) - p.x, mid(s.y) - p.y) < RULES.shopRadius);
const count = (n) => (Number.isInteger(n) && n > 0 && n <= 99 ? n : 1);
const myBuild = (g, p, id) => g.builds.find((b) => b.id === id && b.own === p.id && dist(b, p) < 7 * TILE);
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);

const COMMANDS = {
  skill: (g, p, m) => g.skill(p, m.i),
  pot(g, p, m) {
    if (!['hp', 'mp'].includes(m.k) || p.potCd > 0) return false;
    if (!p.items[m.k]) { g.msg(p, `${ITEMS[m.k].name}이 없습니다`, 'bad'); return false; }
    if (m.k === 'hp' ? p.hp >= p.st.hp : p.mp >= p.st.mp) return false;
    g.give(p, m.k, -1); p.potCd = 4;
    if (m.k === 'hp') p.hp = Math.min(p.st.hp, p.hp + p.st.hp * 0.45); else p.mp = Math.min(p.st.mp, p.mp + p.st.mp * 0.6);
    g.fx('potion', p.x, p.y, { k2: m.k });
    return true;
  },
  recall(g, p) {
    const c = g.core(p.id);
    if (!c || !p.items.recall) { g.msg(p, c ? '귀환석이 없습니다' : '돌아갈 거점이 없습니다', 'bad'); return false; }
    if (g.time - p.hitT < 3) { g.msg(p, '전투 중에는 쓸 수 없습니다', 'bad'); return false; }
    g.give(p, 'recall', -1); g.fx('spawn', p.x, p.y); p.x = c.x; p.y = c.y + 4; g.fx('level', p.x, p.y);
    return true;
  },
  open(g, p) {
    let best = -1, bd = RULES.useRadius;
    g.map.crates.forEach((c, i) => { const d = Math.hypot(mid(c.x) - p.x, mid(c.y) - p.y); if (!g.opened.has(i) && d < bd) { bd = d; best = i; } });
    if (best < 0) return false;
    g.openCrate(p, best);
    return true;
  },
  build(g, p, m) {
    if (!own(BUILDS, m.k)) return false;
    const err = g.canPlace(p, m.k, m.x, m.y);
    if (err) { g.msg(p, err, 'bad'); return false; }
    if (m.k === 'core') {
      if (p.freeCore) p.freeCore = false; else if (!g.pay(p, CORE_COST)) return false;
      g.msg(p, '거점 완성! 이제 죽어도 여기서 부활합니다', 'good');
    } else { if (!p.items[m.k]) return false; g.give(p, m.k, -1); }
    g.addBuild(p, m.k, m.x, m.y);
    return true;
  },
  bup(g, p, m) {
    const b = myBuild(g, p, m.id);
    if (!b || b.lv >= 5 || b.k === 'trap') return false;
    if (!g.pay(p, b.k === 'core' ? coreUpCost(b.lv) : buildUpCost(b.k, b.lv))) return false;
    b.lv++; const add = Math.round(BUILDS[b.k].hp * 0.6 * (p.cls === 'warrior' ? 1.25 : 1)); b.mhp += add; b.hp += add;
    g.fx('level', b.x, b.y); log.info('BASE', { action: 'upgrade', player: p.name, kind: b.k, lv: b.lv });
    return true;
  },
  brep(g, p, m) {
    const b = myBuild(g, p, m.id);
    if (!b || b.hp >= b.mhp || !g.pay(p, { stone: 2 })) return false;
    b.hp = Math.min(b.mhp, b.hp + b.mhp * 0.5); g.fx('build', b.x, b.y);
    return true;
  },
  bdel(g, p, m) {
    const b = myBuild(g, p, m.id);
    if (!b || b.k === 'core') return false;
    if (b.hp > b.mhp * 0.6) g.give(p, b.k, 1);
    g.removeBuild(b); g.fx('build', b.x, b.y);
    return true;
  },
  equip(g, p, m) {
    const it = p.gear.find((q) => q.id === m.id);
    if (!it) return false;
    if (it.s === 'w' && it.c !== p.cls) { g.msg(p, `${CLASSES[it.c].name} 전용 무기입니다`, 'bad'); return false; }
    dropGear(p, it.id);
    if (p[it.s]) p.gear.push(p[it.s]);
    p[it.s] = it; g.calc(p);
    log.debug('EQUIP', { player: p.name, item: gearName(it), atk: p.st.atk, def: p.st.def });
    return true;
  },
  enh(g, p, m) {
    const it = findGear(p, m.id);
    if (!it || it.p >= RULES.maxPlus || !g.pay(p, enhCost(it.p))) return false;
    const before = it.p, ok = g.R() < enhChance(it.p);
    if (ok) { it.p++; g.calc(p); }
    g.events.push({ e: 'forge', to: p.id, ok, text: ok ? `강화 성공! ${gearName(it)}` : `강화 실패… ${gearName(it)} (장비는 유지)` });
    log.info('CRAFT', { action: 'enhance', player: p.name, item: gearName(it), before, after: it.p, chance: enhChance(before), atk: p.st.atk, def: p.st.def });
    return true;
  },
  fuse(g, p, m) {
    const a = findGear(p, m.a), b = p.gear.find((q) => q.id === m.b);
    if (!a || !b || a === b || a.s !== b.s || a.t !== b.t || a.t >= 5) { g.msg(p, '같은 종류·같은 등급 장비 2개가 필요합니다', 'bad'); return false; }
    if (!g.pay(p, { gold: fuseCost(a.t) })) return false;
    dropGear(p, b.id);
    const r = g.makeGear(a.s, a.t + 1, a.s === 'w' ? p.cls : null);
    r.p = Math.max(a.p, b.p) >> 1;
    // 합성 결과는 재료 자리(착용 중이면 착용 칸)에 그대로 들어간다
    if (p[a.s] === a) { p[a.s] = r; g.calc(p); } else p.gear[p.gear.indexOf(a)] = r;
    g.events.push({ e: 'forge', to: p.id, ok: true, text: `합성 성공! [${TIERS[r.t]}] ${gearName(r)}` });
    log.info('CRAFT', { action: 'fuse', player: p.name, from: a.t, to: r.t, item: gearName(r) });
    return true;
  },
  dis(g, p, m) {
    const it = dropGear(p, m.id);
    if (!it) return false;
    for (const [k, n] of Object.entries(dismantle(it))) { g.give(p, k, n); g.events.push({ e: 'get', to: p.id, k, n }); }
    return true;
  },
  craft(g, p, m) {
    const r = RECIPES.find((q) => q.out === m.k);
    if (!r || !g.pay(p, r.need)) return false;
    g.give(p, r.out, r.n); g.events.push({ e: 'get', to: p.id, k: r.out, n: r.n });
    log.debug('CRAFT', { action: 'craft', player: p.name, item: r.out, n: r.n });
    return true;
  },
  buy(g, p, m) {
    if (!atShop(g, p)) return false;
    if (m.k === 'gw' || m.k === 'ga') {
      if (p.gear.length >= RULES.maxGear) { g.msg(p, '장비 가방이 가득 찼습니다', 'bad'); return false; }
      if (!g.pay(p, { gold: gachaPrice(g.wave) })) return false;
      const it = g.makeGear(m.k[1], Math.max(2, g.rollTier(0.1)), p.cls);
      p.gear.push(it); g.events.push({ e: 'get', to: p.id, g: it });
      return true;
    }
    if (!SHOP.includes(m.k)) return false;
    const n = count(m.n);
    if (!g.pay(p, { gold: ITEMS[m.k].buy * n })) return false;
    g.give(p, m.k, n); g.events.push({ e: 'get', to: p.id, k: m.k, n });
    return true;
  },
  sell(g, p, m) {
    if (!atShop(g, p)) return false;
    let gold = 0;
    if (m.id !== undefined) { const it = dropGear(p, m.id); if (!it) return false; gold = gearSell(it); }
    else { const n = count(m.n); if (!own(ITEMS, m.k) || (p.items[m.k] || 0) < n) return false; g.give(p, m.k, -n); gold = ITEMS[m.k].sell * n; }
    p.gold += gold; g.events.push({ e: 'get', to: p.id, gold });
    return true;
  },
};
export { gearPower, atShop, mid, tileOf, dist };
