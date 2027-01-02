// VERSION: v18.0.0 — 2027-01-02 — 아직 열리지 않은 칸 표시, 사거리를 무기마다 그 자리에서 칠하기
// 화면만 맡는다. 무엇을 고르고 어디에 놓을지는 dock.js 가 정하고, 놓을 수 있는지는 shared/build.js 의 규칙을 그대로 쓴다.
// 좌표는 배의 칸 좌표(x 오른쪽, z 앞)다. 배의 크기·기울기는 vis 의 행렬이 맡는다.
import * as THREE from '../vendor/three.module.min.js';
import { geo, hasSlot, topMat, partMat, coreTall, PART_MODEL } from './models.js';
import { fit } from './arms.js';
import { PARTS, RULES, footOf, midOf, isGun, mustPick, canUp, lvColor, shipStage, EL, trKeys, dirA, allRound } from '../shared/data.js';
import { key, cellsOf, deckOf, farOf, NO_REACH } from '../shared/build.js';
import { gunShape, heat, shades, NA } from './reach.js';
import { ultDemo } from '../shared/sim.js';
import { tx } from './text.js';
import { TRAIT, WRENCH, LOCK } from './ui.js';

const TOP = 2, FOV = 24, PITCH = 1.24, SHOW = 0.56, TURF = ['#8fc14e', '#79ab3e', '#47682a'], SHUT = ['#8a7458', '#7c684f', '#54452f'], V = (x, y, z) => new THREE.Vector3(x, y, z), O = new THREE.Object3D(), K = new THREE.Color(), MIN = 47, R2D = 180 / Math.PI;
const ring = new Map(), circle = (r) => { const k = Math.round(r * 10); if (!ring.has(k)) { const a = new Float32Array(NA + 1).fill(r); a[NA] = 0; ring.set(k, a); } return ring.get(k); };   // 둥근 범위
// 바닥은 갑판과 다른 재질(잔디)의 두 색 격자(TURF: 밝은 칸, 어두운 칸, 테두리). 아래는 그 위에 덮는 칸 색: 보호막·병사가 덮는 칸, 고른 부품, 놓을 수 있음, 없음
const TILE = { sh: ['#4a6cff', 0.5], sel: ['#ffe060', 0.8], ok: ['#eaffea', 0.8], no: ['#ff3020', 0.85] };

export class Deck {
  constructor(view) {
    this.v = view; this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.g.visible = false; view.s.add(this.g); this.T = {}; this.ray = new THREE.Raycaster(); this.pan = [0, 0]; this.zoom = 1; this.in = 0;
    const s = new THREE.Shape(), a = 0.46, r = 0.1; s.moveTo(-a + r, -a); for (const [x, y, p, q] of [[a, -a, 0, 1], [a, a, -1, 0], [-a, a, 0, -1], [-a, -a, 1, 0]]) { s.lineTo(x - (p === 0 ? r * Math.sign(x) : 0), y - (q === 0 ? r * Math.sign(y) : 0)); s.quadraticCurveTo(x, y, x + p * r, y + q * r); }
    const G = new THREE.ShapeGeometry(s, 3).rotateX(-Math.PI / 2); let i = 0;
    for (const [k, [c, o]] of Object.entries(TILE)) { const m = new THREE.InstancedMesh(G, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), RULES.maxBody + 4); m.frustumCulled = false; m.count = 0; m.renderOrder = 20 + i; m.position.y = TOP + 0.03 + i++ * 0.012; this.g.add(m); this.T[k] = m; }
    const turf = (g, n, y) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ fog: false }), RULES.maxBody + 4); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.position.y = y; this.g.add(m); return m; };
    this.floor = turf(new THREE.BoxGeometry(1, 0.06, 1), 0, TOP); this.edge = turf(new THREE.BoxGeometry(1.2, 0.05, 1.2), 0, TOP - 0.02);
    // 고른 무기가 쏘는 쪽을 알리는 화살표. 끌면 돌아간다(onAim, dock.js turnTo)
    { const f = new THREE.Shape(); f.moveTo(-0.13, -0.55); f.lineTo(0.13, -0.55); f.lineTo(0.13, 0.05); f.lineTo(0.42, 0.05); f.lineTo(0, 0.68); f.lineTo(-0.42, 0.05); f.lineTo(-0.13, 0.05); const m = (this.aim = new THREE.Mesh(new THREE.ShapeGeometry(f).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: '#ff3a20', depthWrite: false, depthTest: false, transparent: true, fog: false, toneMapped: false, side: THREE.DoubleSide }))); m.renderOrder = 31; this.g.add(m); }
    // 끌 수 있다는 표시: 고른 부품 네 쪽의 화살표
    const t = new THREE.Shape(); t.moveTo(-0.3, 0); t.lineTo(0.3, 0); t.lineTo(0, 0.34); const A = new THREE.ShapeGeometry(t).rotateX(-Math.PI / 2).rotateY(Math.PI), M = new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    this.am = M; this.arrows = [0, 1, 2, 3].map((n) => { const m = new THREE.Mesh(A, M); m.rotation.y = (n * Math.PI) / 2; m.renderOrder = 30; m.position.y = TOP + 0.12; this.g.add(m); return m; }); this.ghost = new THREE.Group(); this.g.add(this.ghost);
  }
  car() { return this.v.cars.get(this.v.camId); }
  open() { this.on = true; this.pd = null; this.pan = [0, 0]; this.zoom = 1; this.in = 0; this.far = 0; this.sv = 0; this.h = ''; this.v.first = true; }
  close() { this.stop(); this.on = false; this.g.visible = false; this.lift(null); this.v.cam.clearViewOffset(); this.v.resize(); this.v.first = true; const c = this.car(); if (c?.rig) c.rig.visible = true; }
  // 끄는 동안 제자리의 부품은 숨기고(hide) 손끝의 것(ghost)만 보인다. null 이면 되돌린다
  lift(q, from) {
    const v = this.v, h = from ? key(...from) : null; this.ghost.clear(); this.gk = q; if (h !== (v.hide || null)) { v.hide = h; const c = this.car(); if (c?.raw) v.setCar(v.camId, ...c.raw); }
    if (!q) return; const M = PART_MODEL[q.k], add = (g, m, y = 0.5) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; this.ghost.add(o); return o; };
    if (hasSlot(q.k, 'base')) add(geo(q.k, 'base', q.lv, this.evo(q), PARTS[q.k].type === 'block' ? 'rl' : q.mx), partMat); for (const s of ['top', 'spin']) if (hasSlot(q.k, s)) add(geo(q.k, s, q.lv, 0, q.mx), topMat(q.k)).turn = s === 'top'; if (M.ball) add(geo(q.k, 'ball'), partMat);
  }
  evo(q) { const c = this.car(); return q.k === 'core' && c?.map.ship ? shipStage(c.lv) : 0; }
  tall(q) { return q.k === 'core' ? coreTall(this.evo(q)) : isGun(q.k) ? Math.max(1, Math.min(1.6, fit(q.k, q.lv, q.mx || '').h + 0.5)) : 1; }
  // 화면의 점 → 배 안의 빛줄기
  line(px, py) { const v = this.v, c = this.car(); if (!c) return null; this.ray.setFromCamera(new THREE.Vector2((px / v.W) * 2 - 1, 1 - (py / v.H) * 2), v.cam); return this.ray.ray.clone().applyMatrix4(this.g.matrix.clone().invert()); }
  // 배 안의 자리(h: 갑판 위 높이) → 화면의 점
  px(x, z, h = 0) { const p = V(x, TOP + h, z).applyMatrix4(this.g.matrix).project(this.v.cam); return [((p.x + 1) * this.v.W) / 2, ((1 - p.y) * this.v.H) / 2]; }
  // 갑판에서 짚은 자리 [x, z] (소수)
  at(px, py) { const r = this.line(px, py); if (!r || r.direction.y > -0.01) return null; const t = (TOP - r.origin.y) / r.direction.y; return [r.origin.x + r.direction.x * t, r.origin.z + r.direction.z * t]; }
  // 빨간 화살표를 짚었는지. 손끝이 굵으므로 넉넉히 받는다
  onAim(px, py) { if (!this.aim.visible) return false; const p = this.aim.position, [x, y] = this.px(p.x, p.z, p.y - TOP); return Math.hypot(px - x, py - y) < Math.max(26, this.unit * this.zoom * 0.55); }
  // 띄워 놓은 부품 q 를 짚었는지
  hitBox(px, py, q) { const r = this.line(px, py), n = footOf(q).length > 1 ? 1.5 : 0.5; return !!r && !!r.intersectBox(new THREE.Box3(V(q.x - 0.5, TOP, q.z - 0.5), V(q.x + n, TOP + 0.4 + this.tall(q) * 0.8, q.z + n)), V(0, 0, 0)); }
  // ── 스킬 움직임 보기: 엔진의 스킬을 허수아비에게 쓰는 모습(ultDemo)을 배 둘레에 그린다. 게임에는 아무 영향이 없다
  play(B, k, f, power, done) {
    const c = this.car(); if (!c) return done(); const g = c.g.position, m = this.g.matrix; this.stop();
    this.demo = { d: ultDemo({ id: this.v.camId, x: g.x, z: g.z, a: c.g.rotation.y, power, guns: B.parts.filter((q) => isGun(q[3])).map((q) => [q[0], q[1], q[2], q[3], q[4], q[6] || '']), at: (x, z) => { const p = V(x, TOP, z).applyMatrix4(m); return [p.x, p.z]; } }, k, f), t: 0, done };
  }
  stop() { this.demo = null; }
  stepDemo(now) {
    const D = this.demo, dt = Math.min(0.1, (now - (this.dn || now)) / 1000); this.dn = now; if (!D) return; if ((D.t += dt) < 0.45) return;   // 화면이 물러난 뒤에 시작한다
    if (D.end) { if ((D.end -= dt) <= 0) { this.demo = null; D.done(); } return; } const L = D.d.step(Math.max(dt, 1e-3)); if (L) this.v.events(L, () => {}); else D.end = 0.7;
  }
  // 짚은 부품. 손끝은 굵으므로 작은 부품도 칸 전체로 받는다
  hit(px, py) {
    const r = this.line(px, py), c = this.car(); if (!r) return null; let best = null, bd = Infinity; const B = new THREE.Box3(), P = V(0, 0, 0);
    for (const q of c.map.values()) {
      if (PARTS[q.k].type === 'lift') { const [x, y, z] = q.at; B.min.set(x - 0.45, y + 1.5 - 0.5, z - 0.45); B.max.set(x + 0.45, y + 1.5 + 0.5, z + 0.45); }
      else { const F = footOf(q), n = F.length > 1 ? 1.5 : 0.5; B.min.set(q.x - 0.5, TOP, q.z - 0.5); B.max.set(q.x + n, TOP + (q.k === 'core' ? 1.05 : this.tall(q) * 0.8), q.z + n)   /* 선원실은 지붕 높이까지만: 뒤의 부품을 가리지 않게 */; }
      if (r.intersectBox(B, P)) { const d = P.distanceTo(r.origin); if (d < bd) { bd = d; best = q; } }
    }
    return best;
  }
  put(k, L) { const m = this.T[k], s = k === 'ok' || k === 'no' || k === 'sel' ? 1.09 : 1; L.forEach(([x, z], i) => { O.position.set(x, 0, z); O.rotation.set(0, 0, 0); O.scale.setScalar(s); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.count = L.length; m.instanceMatrix.needsUpdate = true; }
  // B: dock.js 의 상태. sel 고른 부품, drag 끄는 부품 { k, lv, mx, x, z, ok, from }
  tiles(c, B) {
    const D = B.drag || B.put, s = D || (B.sel && c.map.get(key(B.sel.x, B.sel.y, B.sel.z))), h = [D ? 1 : 0, s?.k, s?.lv, s?.x, s?.y, s?.z, D?.ok, D?.seen].join(); if (h === this.h && c.map === this.map) return; this.h = h; this.map = c.map;
    const C = cellsOf(c.map), put = (k, L) => this.put(k, L || []), show = s && s.y !== -1 && (!D || D.seen), near = (n) => C.filter(([x, z]) => Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) <= n);
    const A = deckOf(c.map), open = C.length; if (this.cn !== open || this.cs !== c.map.ship) { this.cn = open; this.cs = c.map.ship; O.rotation.set(0, 0, 0); O.scale.setScalar(1); A.forEach(([x, z], i) => { const P = i < open ? TURF : SHUT; O.position.set(x, 0, z); O.updateMatrix(); this.floor.setMatrixAt(i, O.matrix); this.edge.setMatrixAt(i, O.matrix); this.floor.setColorAt(i, K.set(P[(x + z) & 1])); this.edge.setColorAt(i, K.set(P[2])); }); for (const m of [this.floor, this.edge]) { m.count = A.length; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }
    put('sh', show && s.k === 'shield' ? near(RULES.bubR) : show && s.k === 'crew' ? near(1) : null); this.T.sh.material.depthTest = false;   // 범위는 부품 위로도 비쳐 보인다
    const F = show ? footOf(s).map(([i, j]) => [s.x + i, s.z + j]) : null; put('sel', D ? null : F); put('ok', D && D.ok ? F : null); put('no', D && !D.ok ? F : null);
  }
  // 공격 범위(맵 좌표): 무기가 겹쳐 공격력이 오르는 곳일수록 진한 빨강, 고른 무기는 노란색
  reach(B) {
    const c = this.car(), D = B.drag || B.put; if (!c) return []; if (B.show) { const p = c.g.position; return [[p.x, p.z, 0, circle(B.show.r), '#fff2a0', 0.16], ...(this.demo ? this.demo.d.foes.map((m) => [m.x, m.z, 0, circle(m.r + 0.3), '#ff3020', 0.55]) : [])]; } const s = D ? D.seen && D : B.sel && c.map.get(key(B.sel.x, B.sel.y, B.sel.z)), a = c.g.rotation.y, p = c.g.position; if (!c.all || this.am0 !== c.map || this.ar !== B.range) { const far = (c.map.far = farOf(c.map, c.lv, B.range)); c.sh = shades(c.map).slice(0, 48).map(([q, v]) => [q, gunShape(q, far), v]); c.all = heat(c.map, far, [])[0]; this.am0 = c.map; this.ar = B.range; }
    const at = (q) => { const [x, z] = midOf(q), v = V(x, TOP, z).applyMatrix4(this.g.matrix); return [v.x, v.z, a]; }, L = c.sh.map(([q, r, v]) => [...at(q), r, '#e00d0d', v * (B.wide ? 0.85 : 0.3)]); if (s && isGun(s.k)) { L.push([...at(s), gunShape(s, c.map.far, (D ? s.dir : B.turn?.dir ?? s.dir) || 0), '#fff2a0', B.wide ? 0.26 : 0.16]); } return L;
  }
  // 카메라: 배가 버튼을 뺀 화면(pad = [왼쪽, 위, 오른쪽, 아래] px) 가운데에 꽉 차게. 뱃머리는 언제나 위쪽이라 칸이 비뚤어지지 않는다. 칸이 너무 작아질 만큼 배가 길면 크게 보이고 끌어서 민다
  cam(c, B, dt, an) {
    const v = this.v, { W, H } = v, [l, t, r, b] = (this.pd = this.pd ? this.pd.map((v, i) => v + (B.pad[i] - v) * Math.min(1, dt * 12)) : [...B.pad]), th = Math.PI, s = Math.sin(th), k = Math.cos(th), sp = Math.sin(PITCH), cp = Math.cos(PITCH); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of deckOf(c.map)) for (const [i, j] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const u = (x + i) * k - (z + j) * s, w = -((x + i) * s + (z + j) * k) * sp; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, w + TOP * cp); v1 = Math.max(v1, w + (TOP + 1.1) * cp); }
    const tan = Math.tan(FOV / 2 / R2D), lim = (px) => (H * c.sz) / (2 * tan * px), uw = Math.max(0.3, (W - l - r) / W), uh = Math.max(0.3, (H - t - b) / H), d = Math.max(lim(H / 5.4), Math.min(lim(MIN), Math.max((u1 - u0 + 0.6) / (2 * tan * (W / H) * uw), (v1 - v0 + 0.3) / (2 * tan * uh)) * c.sz)); this.in = Math.min(1, this.in + dt * 3); const ease = 1 + 0.5 * (1 - this.in) ** 3;
    // 공격 범위 크게 보기: 모든 무기의 범위와 방벽이 화면에 다 들어올 만큼 물러난다
    const R = B.wide ? Math.max(8, (B.wall || 0) + 1.2, ...(c.all || [])) : 0; if (R) this.wd = (R * 1.02 * (sp + cp * 0.25)) / (tan * uh); this.far += ((R ? 1 : 0) - this.far) * Math.min(1, dt * 7);
    // 화면을 밀 수 있는 거리: 배가 화면 밖으로 나가지 않을 만큼
    const mu = ((u1 - u0) / 2) * this.zoom, mv = ((v1 - v0) / 2) * this.zoom; this.pan[0] = Math.max(-mu, Math.min(mu, this.pan[0])); this.pan[1] = Math.max(-mv, Math.min(mv, this.pan[1])); this.unit = (H / (2 * tan * (d / this.zoom))) * c.sz;
    const u = (u0 + u1) / 2 + this.pan[0], w = ((v0 + v1) / 2 + this.pan[1] - (TOP + 0.4) * cp) / sp, x = u * k - w * s, z = -u * s - w * k, y0 = an + th, e = (d / this.zoom) * ease * (1 - this.far) + this.far * (this.wd || d);
    const L = V(x * Math.cos(an) + z * Math.sin(an), 0, -x * Math.sin(an) + z * Math.cos(an)).multiplyScalar(c.sz).add(c.g.position); L.y += (TOP + 0.4) * c.sz; v.look.copy(L);
    const pos = V(L.x + Math.sin(y0) * cp * e, L.y + sp * e, L.z + Math.cos(y0) * cp * e);
    // 스킬 보기: 싸울 때와 같은 거리·화각으로 배 뒤에서 본다(render.js 의 카메라와 같은 식, 조금 더 높게)
    this.sv += ((B.show ? 1 : 0) - this.sv) * Math.min(1, dt * 7); if (this.sv < 0.002) this.sv = 0; const w1 = this.sv; let fov = FOV;
    if (w1) { const cy = c.top * c.sz, g = c.g.position, D = (15 + cy * 0.7 + (c.hl || 1) * (c.sz || 1)) * 1.1, T = V(g.x, 2.8 + cy * 0.55, g.z); v.look.lerp(T, w1); pos.lerp(V(T.x + Math.sin(y0) * Math.cos(SHOW) * D, T.y + Math.sin(SHOW) * D, T.z + Math.cos(y0) * Math.cos(SHOW) * D), w1); fov += ((W < H ? 72 : 60) - FOV) * w1; }
    v.cam.fov = fov; v.cam.setViewOffset(W, H, (r - l) / 2, (b - t) / 2, W, H); return pos;
  }
  frame(c, B, now) {
    c.vis.updateWorldMatrix(true, false); this.g.matrix.copy(c.vis.matrixWorld); this.g.matrixWorldNeedsUpdate = true; this.g.visible = c.g.visible && !B.show; if (c.rig) c.rig.visible = false;   // 돛은 갑판을 가리므로 접는다
    this.stepDemo(now); this.tiles(c, B); const D = B.drag || B.put, s = D || (B.sel?.y === 1 && c.map.get(key(B.sel.x, B.sel.y, B.sel.z))), show = s && !B.show && (!D || D.seen);
    this.am.color.set(D ? (D.ok ? '#8dff9c' : '#ff6a58') : '#fff3a8'); for (const m of this.arrows) m.visible = !!show; if (show) { const [x, z] = midOf(s), e = footOf(s).length > 1 ? 1.12 : 0.62, w = e + Math.sin(now / 180) * 0.05; this.arrows.forEach((m, n) => m.position.set(x + [0, 1, 0, -1][n] * w, TOP + 0.12, z + [1, 0, -1, 0][n] * w)); }
    const gun = show && !B.wide && isGun(s.k) && !allRound(s.k); this.aim.visible = !!gun; if (gun) { const [x, z] = midOf(s), a = dirA(D ? s.dir : B.turn?.dir ?? s.dir), e = (footOf(s).length > 1 ? 2.1 : 1.55) + (B.turn ? 0 : Math.sin(now / 150) * 0.08); this.aim.position.set(x + Math.sin(a) * e, TOP + 0.5, z + Math.cos(a) * e); this.aim.rotation.y = a; } for (const o of this.ghost.children) if (o.turn) o.rotation.y = dirA(D?.dir);
    this.ghost.visible = !!D?.seen; if (D?.seen) { const [x, z] = midOf(D), g = this.ghost.position, f = g.y > 0 ? 0.45 : 1; g.set(g.x + (x - g.x) * f, TOP + 0.4, g.z + (z - g.z) * f); }
    else this.ghost.position.y = 0;
  }
  // 부품 위의 표시: 레벨(Lv.3), 특성 그림, 선원실의 기지 경험치, 쓸 특성 점수(초록 점), 수리할 부품(렌치)
  marks(x, B) {
    const c = this.car(); if (!c || !this.g.visible || this.far > 0.4) return; const u = this.unit * this.zoom, big = u > 54; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    // 아직 열리지 않은 칸의 자물쇠
    { const n = cellsOf(c.map).length, w = Math.min(16, u * 0.34); x.fillStyle = '#f4e6c890'; if (u > 20) for (const [a, z] of deckOf(c.map).slice(n)) { const [X, Y] = this.px(a, z, 0); x.save(); x.translate(X - w / 2, Y - w / 2); x.scale(w / 48, w / 48); x.fill((PATH.lock ??= new Path2D(LOCK)), 'evenodd'); x.restore(); } }
    B.parts.forEach(([px, y, z, k, lv, , mx], i) => {
      if (y !== 1 || key(px, y, z) === this.v.hide) return; const q = { x: px, z, k, lv, mx }, f = footOf(q).length > 1 ? 0.5 : 0, hp = B.hp?.[i] ?? 100, pts = isGun(k) && mustPick(k, lv, mx) > 0, [a, b] = this.px(px + f, z - 0.5, 0.1);
      // 레벨. 선원실은 기지 레벨과 그 아래 경험치 게이지
      const core = k === 'core', n = core ? B.lv : lv, need = core ? B.my.xn : 0, now = B.my.xp;
      if (core || canUp(k)) {
        const c = core ? '#ffe070' : lvColor(k, lv), me = B.sel && B.sel.x === px && B.sel.z === z, num = need && (me || big), h = num ? 11 : need ? 4 : 0, w = num ? Math.max(u * 0.86, 52) : u * (f ? 1.1 : 0.72), y0 = b - (num ? 7 : need ? 3 : 0);
        x.font = `700 ${big ? 13 : 11}px sans-serif`; x.lineWidth = 4; x.strokeStyle = '#14202a'; x.strokeText(`Lv.${n}`, a, y0 - 7); x.fillStyle = c; x.fillText(`Lv.${n}`, a, y0 - 7);
        if (need) { x.fillStyle = '#14202a'; x.fillRect(a - w / 2 - 1, y0, w + 2, h + 2); x.fillStyle = num ? '#2f8a3c' : '#6fe070'; x.fillRect(a - w / 2, y0 + 1, w * Math.min(1, now / need), h); if (num) { x.font = '700 9.5px sans-serif'; x.fillStyle = '#fff'; x.fillText(`${now}/${need}`, a, y0 + 1 + h / 2 + 0.5); } }
      }
      if (isGun(k)) { const T = trKeys(mx), n = T.length, w = big ? 13 : 10, [A, E] = this.px(px + f, z + (f ? 1.5 : 0.5), 0.1); T.forEach((e, j) => { const X = A + (j - (n - 1) / 2) * (w + 1), Y = E + w * 0.4; x.beginPath(); x.arc(X, Y, w / 2 + 0.5, 0, 7); x.fillStyle = EL[e].c; x.fill(); x.save(); x.translate(X - w * 0.34, Y - w * 0.34); x.scale((w * 0.68) / 48, (w * 0.68) / 48); x.fillStyle = '#14202a'; x.fill((PATH[e] ??= new Path2D(TRAIT[e])), 'evenodd'); x.restore(); }); }
      if (hp < 97) { const X = a - (f ? u * 0.8 : u * 0.3), Y = b - 21, w = 15; x.beginPath(); x.arc(X, Y, w / 2 + 1.5, 0, 7); x.fillStyle = hp <= 50 ? '#e0301f' : '#d88a1c'; x.fill(); x.save(); x.translate(X - w * 0.36, Y - w * 0.36); x.scale((w * 0.72) / 48, (w * 0.72) / 48); x.fillStyle = '#fff'; x.fill((PATH.fix ??= new Path2D(WRENCH))); x.restore(); }
      if (pts) { const X = a + (f ? u * 0.8 : u * 0.38), Y = b - 9; x.beginPath(); x.arc(X, Y, 7, 0, 7); x.fillStyle = '#2faa50'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.fillRect(X - 3.5, Y - 1, 7, 2); x.fillRect(X - 1, Y - 3.5, 2, 7); }
    });
    const D = B.put; if (D) { const f = footOf(D).length > 1 ? 0.5 : 0, [X, Y] = this.px(D.x + f, D.z + f + 0.5 + f, 1.1), t = tx(D.ok ? '한 번 더 누르면 장착' : D.why === NO_REACH ? '사거리가 배를 넘지 못하는 자리' : '놓을 수 없는 자리'); x.font = '700 13px sans-serif'; const w = x.measureText(t).width + 18, a = Math.max(w / 2 + 4, Math.min(this.v.W - w / 2 - 4, X)), y = Math.max(16, Y - 16); x.fillStyle = D.ok ? '#1c7a30' : '#a32a20'; x.beginPath(); x.roundRect(a - w / 2, y - 12, w, 24, 12); x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.fillText(t, a, y + 0.5); }
  }
}
const PATH = {};
