// VERSION: v2.1.0 — 2026-12-27 — 무쌍난무 사용
// AI 유저. 사람과 똑같은 입력과 명령(cmd)만 사용한다.
import { TILE, CLASSES, RULES, UNITS, enhCost, fuseCost, gearScore, needPower, dungeonStr, armyPower } from './data.js';

const mid = (t) => t * TILE + TILE / 2;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const DIFF = { easy: { think: 0.45, err: 0.22, war: 420 }, normal: { think: 0.28, err: 0.11, war: 300 }, hard: { think: 0.16, err: 0.04, war: 220 } };

export function think(g, p, dt) {
  const b = p.brain, D = DIFF[g.difficulty] || DIFF.normal;
  b.t = (b.t ?? g.R() * 0.3) - dt;
  if (b.t <= 0) { b.t = D.think; decide(g, p, b, D); }
  drive(g, p, b, D);
}

// 다른 구역에 있는 목표까지: 나가기 → 입구로 걷기 → 들어가기
function travel(g, p, b, gate, at) {
  if (p.z === gate.zone) { b.goal = at; return; }
  if (p.z !== 0) { leave(g, p, b); return; }
  if (dist(p, gate) < RULES.useRadius - 6) g.cmd(p.id, { c: 'enter', id: gate.id }); else b.goal = gate;
}
function leave(g, p, b) { const s = g.startOf(p.z); if (dist(p, s) < RULES.useRadius - 8) g.cmd(p.id, { c: 'exit' }); else b.goal = { x: s.x, y: s.y }; }

function decide(g, p, b, D) {
  const cmd = (m) => g.cmd(p.id, m), hpr = p.hp / p.st.hp, home = g.base(p.id), here = g.gateOf(p.z);
  b.foe = null; b.goal = null;
  if (hpr < 0.45) cmd({ c: 'pot', k: 'hp' });
  if (p.mp / p.st.mp < 0.25) cmd({ c: 'pot', k: 'mp' });
  if ((b.manage = (b.manage || 0) - D.think) <= 0) { b.manage = 1.5; manage(g, p, home); }

  const foe = g.autoAim(p, 130), live = foe && !foe.isCore, force = g.force(p);
  // 1) 기지가 없으면 재건이 최우선
  if (!home && p.gold >= g.campCost(p)) {
    if (p.z) { if (live && dist(p, foe) < 60) b.foe = foe; else leave(g, p, b); return; }
    if (!live && cmd({ c: 'camp' })) return;
    if (!live) { b.goal = { x: g.zones.get(0).map.w * 8 + (p.id % 2 ? 260 : -260), y: 300 + p.id * 200 }; return; }
  }
  // 2) 위급하면 후퇴
  if (hpr < 0.3 && live && !p.items.hp && home) { if (cmd({ c: 'recall' })) return; if (p.z !== home.zone) { travel(g, p, b, home, home.core); if (b.goal) return; } }
  // 3) 침입자가 들어오면 기지 방어
  const far = home && p.z !== home.zone ? dist(p.z ? here : p, home) / p.st.spd + (p.z ? 6 : 0) : 0;
  const alarm = home && (g.time - home.core.hitT < 4 || g.players.some((q) => q !== p && q.state === 'alive' && q.z === home.zone));
  if (home && !b.war && alarm) {
    if (p.z !== home.zone) { if (p.items.recall && far > 8 && cmd({ c: 'recall' })) return; if (live && dist(p, foe) < 40 && hpr > 0.4) { b.foe = foe; return; } travel(g, p, b, home, home.core); return; }
    const t = near(home.core, g.targets(p.id, p.z), 420);
    if (t) b.foe = t; else if (dist(p, home.core) > 50) b.goal = home.core;
    return;
  }
  // 4) 눈앞의 전투와 전리품
  if (b.war && here?.own !== undefined && here.own !== p.id) {
    if (hpr < 0.3 || g.time > b.warT) { b.war = null; leave(g, p, b); return; }
    b.foe = (live && dist(p, foe) < 110 ? foe : here.core); return;
  }
  if (live && hpr > 0.3 && dist(p, foe) < (b.war ? 60 : 110)) { b.foe = foe; return; }
  const loot = near(p, g.drops.filter((d) => d.z === p.z && (!d.g || p.gear.length < RULES.maxGear)), 170);
  if (loot) { b.goal = loot; return; }

  // 5) 던전 안: 상자와 남은 적을 정리하고 나온다
  if (here?.k === 'dungeon') {
    const z = g.zones.get(p.z);
    if (hpr < 0.55 && !p.items.hp && g.time - p.hitT > 1.5 && !here.cleared) { if (g.time - p.hitT < 14) return; }
    const c = near(p, z.map.crates.map((q, i) => ({ x: mid(q.x), y: mid(q.y), i })).filter((q) => !z.opened.has(q.i)), 1e9), m = near(p, g.mobs.filter((q) => q.z === p.z), 1e9);
    if (c && (!m || dist(p, c) < dist(p, m) + 40)) { if (dist(p, c) < 30) cmd({ c: 'open' }); b.goal = c; return; }
    if (m) { b.foe = m; return; }
    leave(g, p, b); return;
  }
  if (here) { if (hpr < 0.9 || p.army.some((u) => !u.guard && u.down > 0 && u.down < 12)) return; leave(g, p, b); return; }   // 기지 안: 회복 후 출발

  // 6) 상대 기지 공격
  if (g.pvpOn && g.time >= D.war && home && g.time > (b.warNext ?? D.war + g.R() * 60) && hpr > 0.7) {
    b.warNext = g.time + 70; const bold = 1.15 + (g.time - D.war) / 500;   // 시간이 흐를수록 과감해져 교착을 막는다
    const t = near(p, g.gates.filter((q) => q.k === 'base' && q.own !== p.id && armyPower(g.guards(g.players[q.own])) < force * bold), 1e9);
    if (t && g.R() < 0.6) { b.war = t.id; b.warT = g.time + 45; }
  }
  if (b.war) { const t = g.gates.find((q) => q.id === b.war); if (!t || g.time > b.warT || hpr < 0.4) b.war = null; else { travel(g, p, b, t, null); return; } }
  // 7) 전투력에 맞는 던전 → 8) 필드 사냥
  const ok = g.gates.filter((q) => q.k === 'dungeon' && !q.cleared && needPower(dungeonStr(q.grade)) <= force * 1.15 && !g.players.some((q2) => q2 !== p && q2.z === q.zone && g.R() < 0.7));
  const best = ok.sort((m, n) => n.grade * 260 - dist(p, n) - (m.grade * 260 - dist(p, m)))[0];
  if (best && hpr > 0.6) { travel(g, p, b, best, null); return; }
  b.foe = near(p, g.mobs.filter((m) => m.z === 0 && needPower(m.s) <= Math.max(36, force * 1.2)), 1e9);
}

function drive(g, p, b, D) {
  const inp = { mx: 0, my: 0, aim: null, atk: false };
  const toward = (t) => {
    const q = { x: p.x, y: p.y, z: p.z }; g.go(q, t, 4, `b${p.id}`);
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l > 0.01) { inp.mx = (q.x - p.x) / l; inp.my = (q.y - p.y) / l; }
  };
  const f = b.foe;
  if (f && f.hp > 0 && f.z === p.z && (f.state === undefined || f.state === 'alive')) {
    const C = CLASSES[p.cls], d = dist(p, f) - g.rad(f), see = g.los(p, f), a = Math.atan2(f.y - p.y, f.x - p.x);
    if (!see || d > C.range * 0.85) toward(f);
    else if (!C.melee && d < 60 && !f.isCore) { const s = (b.side ||= g.R() < 0.5 ? 0.9 : -0.9); inp.mx = Math.cos(a + Math.PI + s); inp.my = Math.sin(a + Math.PI + s); if (g.R() < 0.01) b.side = -s; }
    if (p.mu >= 100 && d < 60) g.cmd(p.id, { c: 'musou' });
    if (see && d < C.range) {
      inp.atk = true; inp.aim = a + (g.R() - 0.5) * 2 * D.err;
      if (g.R() < 0.03) { p.inp = inp; const i = Math.floor(g.R() * 3), s = C.skills[i]; if (p.w && p.w.t >= s.t && p.mp >= s.mp && !(p.cls === 'archer' && i === 1 && d > 40)) g.cmd(p.id, { c: 'skill', i }); }
    }
  } else if (b.goal && dist(p, b.goal) > 5) toward(b.goal);
  if (inp.mx || inp.my) {                          // 제자리에 끼면 잠시 무작위로 벗어난다
    b.still = Math.hypot(p.x - (b.lx ?? 0), p.y - (b.ly ?? 0)) < 0.2 ? (b.still || 0) + 1 : 0;
    if (b.still > 25) { b.jog = 12; b.ja = g.R() * 6.28; b.still = 0; }
    if (b.jog > 0) { b.jog--; inp.mx = Math.cos(b.ja); inp.my = Math.sin(b.ja); }
  }
  b.lx = p.x; b.ly = p.y; p.inp = inp;
}

function near(p, list, max) {
  let best = null, bd = max;
  for (const e of list) { if (e.hp !== undefined && e.hp <= 0) continue; const d = dist(p, e); if (d < bd) { bd = d; best = e; } }
  return best;
}

function manage(g, p, home) {
  const cmd = (m) => g.cmd(p.id, m);
  for (const it of [...p.gear]) if ((it.s === 'a' || it.c === p.cls) && gearScore(it) > (p[it.s] ? gearScore(p[it.s]) : 0)) cmd({ c: 'equip', id: it.id });
  const keep = home ? 0 : g.campCost(p), rich = (n) => p.gold >= n + keep;
  fuse: for (const a of [p.w, p.a, ...p.gear]) for (const b of p.gear) if (a && a !== b && a.s === b.s && a.t === b.t && a.t < 5 && rich(fuseCost(a.t))) { cmd({ c: 'fuse', a: a.id, b: b.id }); break fuse; }
  if (p.gear.length > 12) cmd({ c: 'dis', id: [...p.gear].sort((a, b) => gearScore(a) - gearScore(b))[0].id });
  for (const it of [p.w, p.a]) if (it && it.p < 8 && p.items.enh >= enhCost(it.p).enh && rich(enhCost(it.p).gold)) cmd({ c: 'enh', id: it.id });
  // 병사: 자리가 있으면 바로 고용, 꽉 차면 선택권·병사를 합성
  const full = p.army.length >= RULES.maxSquad + (home ? RULES.maxGuard : 0);
  for (let t = 5; t >= 1; t--) {
    if (!p.items[`tk${t}`]) continue;
    if (!full) { const n = (k) => p.army.filter((u) => u.k === k).length, want = { sword: 0.36, bow: 0.3, magic: 0.2, heal: 0.14 }; const k = Object.keys(UNITS).sort((a, b) => n(a) / want[a] - n(b) / want[b])[0]; cmd({ c: 'recruit', tier: t, k }); break; }
    if (t < 5 && p.items[`tk${t}`] > 1 && rich(fuseCost(t))) { cmd({ c: 'tfuse', tier: t }); break; }
  }
  if (full || p.army.length > 8) for (const u of p.army) if (u.t < 5 && rich(fuseCost(u.t)) && p.army.some((v) => v !== u && v.k === u.k && v.t === u.t)) { cmd({ c: 'merge', id: u.id }); break; }
  if (full && p.army.length) { const low = p.army.reduce((a, u) => (u.t < a.t ? u : a)); for (let t = 5; t > low.t; t--) if (p.items[`tk${t}`] && p.army.length > 4) { const m = p.army.find((u) => u !== low && u.t === low.t && u.k === low.k); if (m && rich(fuseCost(low.t))) cmd({ c: 'merge', id: low.id }); break; } }
  // 부대와 기지에 절반씩 나눈다
  if (home) { const sq = g.squad(p), gd = g.guards(p); if (sq.length > gd.length + 1 && gd.length < RULES.maxGuard) cmd({ c: 'guard', id: sq[sq.length - 1].id }); else if (gd.length > sq.length + 2 && sq.length < RULES.maxSquad) cmd({ c: 'follow', id: gd[gd.length - 1].id }); }
}
