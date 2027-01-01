// VERSION: v14.0.0 — 2027-01-01 — 능력치 삭제에 맞춤
import { mkdirSync } from 'node:fs'; const S = `${process.env.OUT || '/tmp/rpg-shots'}/`, URL0 = process.env.URL || 'http://localhost:3000'; mkdirSync(S, { recursive: true });
import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const V = { ls: { viewport: { width: 820, height: 380 }, hasTouch: true, isMobile: true }, pc: { viewport: { width: 1280, height: 720 } } };
const one = async (n) => {
  const c = await b.newContext(V[n]); await c.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ q: 'mid', mobs: 'act', foeMove: 'stop', foes: 4 }))); const p = await c.newPage(), E = []; p.on('pageerror', (e) => E.push(e.message + (e.stack || '').split('\n')[1])); p.on('console', (m) => /error|shader|THREE/i.test(m.text()) && !/GPU stall/.test(m.text()) && E.push(m.text().slice(0, 300)));
  const shot = async (i, q, w = 500) => { if (q) await p.click(q, { timeout: 5000 }); await p.waitForTimeout(w); await p.screenshot({ path: `${S}n_${n}${i}.png` }); };
  try {
    await p.goto(`${URL0}/sea/`); await p.waitForFunction(() => window.__game?.().snap, null, { timeout: 15000 }); await p.evaluate(() => document.getElementById('solo').click()); await p.waitForFunction(() => window.__game().conn.game?.players.length, null, { timeout: 20000 }); await p.waitForTimeout(900);
    await shot('0');                                                     // 시작한 모습
    const r = await p.evaluate(async (pc) => {
      const g = window.__game().conn.game, B = await import('/shared/build.js'), D = await import('/shared/data.js'), me = g.players[0], put = (k, lv, mx = '') => { const s = B.autoSpot(me.parts, k, lv); if (s) me.parts.set(B.key(...s), { x: s[0], y: s[1], z: s[2], k, lv, mx: D.mixOf(k, lv, mx), xp: 9, hp: 1, cd: 0 }); };
      me.god = true; for (let i = 1; i < (pc ? 9 : 5); i++) { me.parts.body += D.bodyGain(i); me.n++; } me.gold = 1500; g.stockUp(me, 'mg', 1, 2, 's'); g.stockUp(me, 'engine', 1, 1); g.stockUp(me, 'laser', 6, 1, 'rssap', 40); g.stockUp(me, 'wall', 4, 6); for (const k of ['lava', 'repair', 'turret']) g.addItem(me, k, 2); g.stockUp(me, 'missile', 3, 1, 'bb');
      put('shield', 1); for (const [k, lv, x] of [['rail', 10, 'ssspppc'], ['cannon', 5, 'prrr'], ['mortar', 4, 'aff'], ['mg', 7, 'sbbb'], ['ballista', 3, 'rr'], ['laser', 2], ['wall', 1], ['wall', 4], ['wall', 7], ['wall', 10], ['wall', 13], ['wall', 16], ['wall', 1]]) put(k, lv, x); g.recalc(me); for (const q of me.parts.values()) q.hp = q.mhp;
      const L = [...me.parts.values()].filter((q) => q.y === 1 && q.k !== 'core'); L[0].hp = L[0].mhp * 0.45; L[2].hp = L[2].mhp * 0.3; L[4].hp = L[4].mhp * 0.2; me.us.forEach((u, i) => { if (u) me.uc[u.k] = [100, 62, 20, 0][i]; }); me.dirty = true; g.test = 1; { const o = g.addObj('mid', { x: me.x + 11, z: me.z + 7, g: 4 }); o.keep = 1; }
      const f = g.players[1]; f.x = me.x + 16; f.z = me.z + 12; for (const q of f.parts.values()) q.hp = q.mhp * 0.4; g.addMob('goblin', me.x - 9, me.z + 6, 0); g.addMob('wolf', me.x - 12, me.z + 2, 0); return { body: me.parts.body, parts: me.parts.size, reach: me.reach };
    }, n === 'pc');
    await shot('1', null, 1800);                                          // 싸우는 화면: 불, 체력바, 방향별 사거리
    await p.evaluate(() => { const g = window.__game().conn.game, me = g.players[0]; me.struckT = -99; for (const q of me.parts.values()) q.hp = Math.max(q.hp, q.mhp * 0.3); }); await p.keyboard.press('b'); await p.waitForFunction(() => !document.getElementById('build').hidden, null, { timeout: 8000 }); await shot('2', null, 1600);
    const tap = async (re) => { const a = await p.evaluate((re) => { const { view, ui } = window.__game(), q = ui.me.parts.filter((q) => q[1] === 1 && new RegExp(re).test(q[3])).sort((a, b) => b[4] - a[4])[0], D = q[4] >= 10 && /rail|cannon/.test(q[3]) ? 0.5 : 0; return view.deck.px(q[0] + D, q[2] + D, 0.5); }, re); await p.mouse.click(...a); };
    await tap('^cannon$'); await shot('3'); await p.click('[data-b="sheet:up"]'); await p.click('[data-b="trait:r"]'); await shot('4'); await p.click('#bsheet .x'); await shot('5', '#bwide', 1500); await p.click('#bwide'); await p.waitForTimeout(900); await p.evaluate(() => { const { view } = window.__game(); view.deck.zoom = 0.6; }); await p.waitForTimeout(500); await tap('^wall$'); await shot('6', '[data-b="sheet:up"]'); await p.evaluate(() => { window.__game().view.deck.zoom = 1; }); await p.click('#bsheet .x'); await tap('^shield$'); await shot('7'); await tap('^core$'); await shot('8', '[data-b="sheet:up"]'); await p.click('#bsheet .x'); await p.click('[data-b="tab:weapon"]');
    await p.click('[data-b="sheet:shop"]'); await p.click('[data-b="buy:p2"]'); await shot('9'); await p.click('#bsheet .x'); await shot('a', '[data-p="ult:1"]'); await shot('b', '[data-p="item:3"]'); await p.click('[data-p="item:3"]'); await shot('c', '[data-b=close]', 900); console.log(n, JSON.stringify(r));
  } catch (e) { console.log(n, 'FAIL', e.message.slice(0, 300)); await shot('x').catch(() => {}); }
  console.log(n, 'err', [...new Set(E)].slice(0, 5)); await c.close();
};
await Promise.all((process.argv[2] || 'ls,pc').split(',').map(one)); await b.close();
