// VERSION: v1.0.0 — 2026-12-22 — 최초 작성
// AI 유저. 사람과 똑같은 입력(setInput)과 명령(cmd)만 사용하므로 규칙상 이점이 없다.
import { TILE, CLASSES, RECIPES, BUILDS, CORE_COST, RULES, coreUpCost, buildUpCost, baseRadius, maxTowers, enhCost, fuseCost, gearPower, ITEMS } from './data.js';
import { idx, solidAt } from './map.js';

const mid = (t) => t * TILE + TILE / 2, tileOf = (v) => Math.floor(v / TILE);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const DIFF = { easy: { think: 0.45, err: 0.22, war: 7 }, normal: { think: 0.28, err: 0.11, war: 4 }, hard: { think: 0.16, err: 0.04, war: 3 } };

export function think(g, p, dt) {
  const b = p.brain, D = DIFF[g.difficulty] || DIFF.normal;
  b.t = (b.t ?? g.R() * 0.3) - dt;
  if (b.t <= 0) { b.t = D.think; decide(g, p, b, D); }
  drive(g, p, b);
}

function decide(g, p, b, D) {
  const core = g.core(p.id), hpr = p.hp / p.st.hp;
  b.foe = null; b.goal = null; b.act = null;
  if (hpr < 0.45) g.cmd(p.id, { c: 'pot', k: 'hp' });
  if (p.mp / p.st.mp < 0.25) g.cmd(p.id, { c: 'pot', k: 'mp' });
  b.manage = (b.manage || 0) - D.think;
  if (b.manage <= 0) { b.manage = 1.5; manage(g, p, core); }

  // 1) 거점이 최우선: 없으면 죽는 순간 탈락
  if (!core && (p.freeCore || g.has(p, CORE_COST))) {
    if (!b.site || !freeSite(g, b.site)) b.site = g.map.ruins.filter((r) => freeSite(g, r)).sort((m, n) => dr(p, m) - dr(p, n))[0];
    if (b.site) {
      if (Math.hypot(tileOf(p.x) - b.site.cx, tileOf(p.y) - b.site.cy) < 3) g.cmd(p.id, { c: 'build', k: 'core', x: b.site.cx, y: b.site.cy });
      b.goal = { x: mid(b.site.cx), y: mid(b.site.cy) };
    }
  }

  const foe = g.autoAim(p, 125) || null, danger = foe && foe.tx === undefined;
  // 2) 위급하면 후퇴
  if (hpr < 0.3 && danger && !p.items.hp) {
    if (core && dist(p, core) > 40) { b.goal = core; b.flee = foe; return; }
  }
  // 3) 습격 시간: 거점 방어
  const baseHit = core && g.time - core.hitT < 4, raid = g.phase === 'raid';
  const travel = core ? dist(p, core) / p.st.spd * 1.6 : 0;
  if (core && (raid || baseHit || g.left < travel + 8)) {
    if (danger && dist(foe, core) < 170) { b.foe = foe; return; }
    if (danger && dist(p, foe) < 60) { b.foe = foe; return; }
    const intruder = nearest(core, [...g.mobs, ...g.players.filter((q) => g.hostile(p.id, q))], 140);
    if (intruder) { b.foe = intruder; return; }
    b.goal = dist(p, core) > 50 ? core : null;
    return;
  }
  if (b.goal) { if (danger && dist(p, foe) < 70) b.foe = foe; return; }

  // 4) 가까운 적과 전투
  if (danger && hpr > 0.35 && dist(p, foe) < 100) { b.foe = foe; return; }
  if (b.war && foe && hpr > 0.4) { b.foe = foe; return; }

  // 5) 거점 약탈: 준비가 되면 다른 유저의 거점을 노린다
  if (g.wave >= D.war && core && hpr > 0.7 && (p.items.hp || 0) >= 2 && b.warWave !== g.wave && g.left > 45) { b.warWave = g.wave; b.war = g.R() < 0.55; b.warT = g.time + 45; }
  if (b.war) {
    const t = nearest(p, g.builds.filter((q) => q.k === 'core' && q.own !== p.id), 1e9) || nearest(p, g.players.filter((q) => q.id !== p.id && q.state === 'alive'), 1e9);
    if (!t || g.time > b.warT || hpr < 0.4 || g.phase === 'raid') b.war = false; else { b.goal = t; return; }
  }
  // 6) 상점
  if (p.gold > 190 && (b.shopT || 0) < g.time) {
    const s = g.map.shops.map((q) => ({ x: mid(q.x), y: mid(q.y + 1) + 10 })).sort((m, n) => dist(p, m) - dist(p, n))[0];
    if (dist(p, s) < 36) { shop(g, p); b.shopT = g.time + 40; } else { b.goal = s; return; }
  }
  // 7) 파밍 → 8) 사냥
  const crate = nearest(p, g.map.crates.map((c, i) => ({ x: mid(c.x), y: mid(c.y), i })).filter((c) => !g.opened.has(c.i) && c.i !== b.badCrate), 700);
  const loot = nearest(p, g.drops.filter((d) => !d.g || p.gear.length < RULES.maxGear), 110);
  if (loot) { b.goal = loot; return; }
  if (crate) { if (dist(p, crate) < 26) g.cmd(p.id, { c: 'open' }); b.goal = crate; return; }
  b.foe = nearest(p, g.mobs, 1200);
}

function drive(g, p, b) {
  const inp = { mx: 0, my: 0, aim: null, atk: false };
  const toward = (x, y) => {                       // 거리장을 따라 이동 방향 결정
    const d = g.field(`b${p.id}`, tileOf(x), tileOf(y), p.id), probe = { x: p.x, y: p.y, isMob: false, id: p.id };
    probe.solid = p.solid ||= g.solidFor(p.id);
    const block = g.follow(probe, d, 4, p.id);
    const l = Math.hypot(probe.x - p.x, probe.y - p.y);
    if (l > 0.01) { inp.mx = (probe.x - p.x) / l; inp.my = (probe.y - p.y) / l; }
    if (block && dist(p, block) < 30) { inp.atk = true; inp.aim = Math.atan2(block.y - p.y, block.x - p.x); }
  };
  const f = b.foe;
  if (f && f.hp > 0 && (f.state === undefined || f.state === 'alive')) {
    const C = CLASSES[p.cls], d = dist(p, f) - g.rad(f), see = g.los(p, f), a = Math.atan2(f.y - p.y, f.x - p.x);
    if (!see || d > C.range * 0.85) toward(f.x, f.y);
    else if (!C.melee && d < 55 && f.tx === undefined) { const s = b.side ||= g.R() < 0.5 ? 0.9 : -0.9; inp.mx = Math.cos(a + Math.PI + s); inp.my = Math.sin(a + Math.PI + s); if (g.R() < 0.01) b.side = -s; }
    if (see && d < C.range) {
      const D = DIFF[g.difficulty] || DIFF.normal;
      inp.atk = true; inp.aim = a + (g.R() - 0.5) * 2 * D.err;
      if (g.R() < 0.03) { p.inp = inp; const i = Math.floor(g.R() * 3); if (p.lv >= C.skills[i].lv && p.mp >= C.skills[i].mp && !(p.cls === 'archer' && i === 1 && d > 40)) g.cmd(p.id, { c: 'skill', i }); }
    }
  } else if (b.goal && dist(p, b.goal) > 6) toward(b.goal.x, b.goal.y);
  // 제자리에 끼면 잠시 무작위로 벗어난다
  if (inp.mx || inp.my) {
    b.still = Math.hypot(p.x - (b.lx ?? 0), p.y - (b.ly ?? 0)) < 0.2 ? (b.still || 0) + 1 : 0;
    if (b.still > 25) { b.jog = 12; b.ja = g.R() * 6.28; b.still = 0; }
    if (b.jog > 0) { b.jog--; inp.mx = Math.cos(b.ja); inp.my = Math.sin(b.ja); }
  }
  b.lx = p.x; b.ly = p.y;
  p.inp = inp;
}

const dr = (p, r) => Math.hypot(mid(r.cx) - p.x, mid(r.cy) - p.y);
const freeSite = (g, r) => !g.builds.some((c) => c.k === 'core' && Math.hypot(c.tx - r.cx, c.ty - r.cy) < RULES.baseGap) && !g.bgrid.has(idx(r.cx, r.cy)) && !solidAt(g.map, r.cx, r.cy);
function nearest(p, list, max) {
  let best = null, bd = max;
  for (const e of list) { if (e.hp !== undefined && e.hp <= 0) continue; const d = dist(p, e); if (d < bd) { bd = d; best = e; } }
  return best;
}

function manage(g, p, core) {
  const cmd = (m) => g.cmd(p.id, m), has = (n) => g.has(p, n);
  for (const it of [...p.gear]) if ((it.s === 'a' || it.c === p.cls) && gearPower(it) > (p[it.s] ? gearPower(p[it.s]) : 0)) cmd({ c: 'equip', id: it.id });
  fuse: for (const a of [p.w, p.a, ...p.gear]) for (const b of p.gear) {
    if (a && a !== b && a.s === b.s && a.t === b.t && a.t < 5 && p.gold > fuseCost(a.t) + 40) { cmd({ c: 'fuse', a: a.id, b: b.id }); break fuse; }
  }
  if (p.gear.length > 12) cmd({ c: 'dis', id: [...p.gear].sort((a, b) => gearPower(a) - gearPower(b))[0].id });
  for (const it of [p.w, p.a]) if (it && it.p < 7 && has(enhCost(it.p))) cmd({ c: 'enh', id: it.id });
  if (!core) return;
  const mine = g.builds.filter((b) => b.own === p.id), towers = mine.filter((b) => BUILDS[b.k].tower);
  const keepCore = (need) => Object.entries(need).every(([k, v]) => (p.items[k] || 0) - v >= (CORE_COST[k] || 0) * 0.5);
  if (core.lv < 5 && has(coreUpCost(core.lv))) cmd({ c: 'bup', id: core.id });
  if (towers.length + stock(p) < maxTowers(core.lv)) for (const k of ['arrow', 'cannon', 'ice', 'totem']) {
    const r = RECIPES.find((q) => q.out === k);
    if (has(r.need) && keepCore(r.need)) { cmd({ c: 'craft', k }); break; }
  }
  if (!p.items.wall && mine.length < 25) { const r = RECIPES[0]; if (has(r.need) && keepCore(r.need)) cmd({ c: 'craft', k: 'wall' }); }
  if (dist(p, core) > 5 * TILE) return;
  const hurt = mine.find((b) => b.hp < b.mhp * 0.5 && dist(b, p) < 6 * TILE);
  if (hurt) cmd({ c: 'brep', id: hurt.id });
  const up = towers.sort((a, b) => a.lv - b.lv)[0];
  if (up && up.lv < 5 && towers.length >= maxTowers(core.lv) && has(buildUpCost(up.k, up.lv))) cmd({ c: 'bup', id: up.id });
  for (const k of ['arrow', 'cannon', 'ice', 'totem', 'wall', 'trap']) {
    if (!p.items[k] || (BUILDS[k].tower && towers.length >= maxTowers(core.lv))) continue;
    const ring = BUILDS[k].tower ? 2.5 : 4.5;
    for (let i = 0; i < 10; i++) {
      const a = g.R() * 6.28, x = Math.round(core.tx + Math.cos(a) * ring), y = Math.round(core.ty + Math.sin(a) * ring);
      if (Math.hypot(x - core.tx, y - core.ty) <= baseRadius(core.lv) && !g.canPlace(p, k, x, y)) { cmd({ c: 'build', k, x, y }); return; }
    }
  }
}
const stock = (p) => ['arrow', 'cannon', 'ice', 'totem'].reduce((s, k) => s + (p.items[k] || 0), 0);

function shop(g, p) {
  const buy = (k, n = 1) => g.cmd(p.id, { c: 'buy', k, n });
  while ((p.items.hp || 0) < 4 && p.gold >= ITEMS.hp.buy + 60) if (!buy('hp')) break;
  const core = g.core(p.id);
  if (core && stock(p) < 2 && p.gold >= 210) buy(g.R() < 0.6 ? 'arrow' : 'cannon');
  if (p.gold > 260) buy(g.R() < 0.6 ? 'gw' : 'ga');
  if (p.gold > 150) buy('enh', 1);
}
