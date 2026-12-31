// VERSION: v11.0.0 — 2026-12-31 — 3D 배치도(신규): 내 배를 비스듬히 내려다보는 카메라, 칸, 범위, 끌어서 옮기는 부품
// 화면만 맡는다. 무엇을 고르고 어디에 놓을지는 dock.js 가 정하고, 놓을 수 있는지는 shared/build.js 의 규칙을 그대로 쓴다.
// 좌표는 배의 칸 좌표(x 오른쪽, z 앞)다. 배의 크기·기울기는 vis 의 행렬이 맡는다.
import * as THREE from '../vendor/three.module.min.js';
import { geo, hasSlot, topMat, partMat, PART_MODEL } from './models.js';
import { fit } from './arms.js';
import { PARTS, RULES, reachCap, footOf, midOf, isGun, ptsOf } from '../shared/data.js';
import { key, cellsOf, gensOf, inPower } from '../shared/build.js';

const TOP = 2, FOV = 30, PITCH = 0.94, V = (x, y, z) => new THREE.Vector3(x, y, z), O = new THREE.Object3D(), R2D = 180 / Math.PI;
// 칸 색: 바탕, 무기를 둘 수 있는 칸, 보호막·병사가 덮는 칸, 고른 부품, 놓을 수 있음, 없음
const TILE = { grid: ['#fff4d8', 0.24], pw: ['#38d0ff', 0.6], sh: ['#5a78ff', 0.62], sel: ['#ffe060', 0.85], ok: ['#38e85c', 0.85], no: ['#ff3020', 0.85] };

export class Deck {
  constructor(view) {
    this.v = view; this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.g.visible = false; view.s.add(this.g); this.T = {}; this.ray = new THREE.Raycaster(); this.pan = [0, 0]; this.zoom = 1; this.in = 0;
    const s = new THREE.Shape(), a = 0.46, r = 0.1; s.moveTo(-a + r, -a); for (const [x, y, p, q] of [[a, -a, 0, 1], [a, a, -1, 0], [-a, a, 0, -1], [-a, -a, 1, 0]]) { s.lineTo(x - (p === 0 ? r * Math.sign(x) : 0), y - (q === 0 ? r * Math.sign(y) : 0)); s.quadraticCurveTo(x, y, x + p * r, y + q * r); }
    const G = new THREE.ShapeGeometry(s, 3).rotateX(-Math.PI / 2); let i = 0;
    for (const [k, [c, o]] of Object.entries(TILE)) { const m = new THREE.InstancedMesh(G, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), RULES.maxBody + 4); m.frustumCulled = false; m.count = 0; m.renderOrder = 20 + i; m.position.y = TOP + 0.03 + i++ * 0.012; this.g.add(m); this.T[k] = m; }
    // 끌 수 있다는 표시: 고른 부품 네 쪽의 화살표
    const t = new THREE.Shape(); t.moveTo(-0.3, 0); t.lineTo(0.3, 0); t.lineTo(0, 0.34); const A = new THREE.ShapeGeometry(t).rotateX(-Math.PI / 2).rotateY(Math.PI), M = new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    this.am = M; this.arrows = [0, 1, 2, 3].map((n) => { const m = new THREE.Mesh(A, M); m.rotation.y = (n * Math.PI) / 2; m.renderOrder = 30; m.position.y = TOP + 0.12; this.g.add(m); return m; }); this.ghost = new THREE.Group(); this.g.add(this.ghost);
  }
  car() { return this.v.cars.get(this.v.camId); }
  open() { this.on = true; this.pan = [0, 0]; this.zoom = 1; this.in = 0; this.far = 0; this.h = ''; this.v.first = true; }
  close() { this.on = false; this.g.visible = false; this.lift(null); this.v.cam.clearViewOffset(); this.v.resize(); this.v.first = true; const c = this.car(); if (c?.rig) c.rig.visible = true; }
  // 끄는 동안 제자리의 부품은 숨기고(hide) 손끝의 것(ghost)만 보인다. null 이면 되돌린다
  lift(q, from) {
    const v = this.v, h = from ? key(...from) : null; this.ghost.clear(); this.gk = q; if (h !== (v.hide || null)) { v.hide = h; const c = this.car(); if (c?.raw) v.setCar(v.camId, ...c.raw); }
    if (!q) return; const M = PART_MODEL[q.k], add = (g, m, y = 0.5) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; this.ghost.add(o); };
    if (hasSlot(q.k, 'base')) add(geo(q.k, 'base', q.lv, 0, PARTS[q.k].type === 'block' ? 'rl' : q.mx), partMat); for (const s of ['top', 'spin']) if (hasSlot(q.k, s)) add(geo(q.k, s, q.lv, 0, q.mx), topMat(q.k)); if (M.ball) add(geo(q.k, 'ball'), partMat);
  }
  tall(q) { return q.k === 'core' ? 1.9 : isGun(q.k) ? Math.max(1, Math.min(1.6, fit(q.k, q.lv, q.mx || '').h + 0.5)) : 1; }
  // 화면의 점 → 배 안의 빛줄기
  line(px, py) { const v = this.v, c = this.car(); if (!c) return null; this.ray.setFromCamera(new THREE.Vector2((px / v.W) * 2 - 1, 1 - (py / v.H) * 2), v.cam); return this.ray.ray.clone().applyMatrix4(this.g.matrix.clone().invert()); }
  // 배 안의 자리(h: 갑판 위 높이) → 화면의 점
  px(x, z, h = 0) { const p = V(x, TOP + h, z).applyMatrix4(this.g.matrix).project(this.v.cam); return [((p.x + 1) * this.v.W) / 2, ((1 - p.y) * this.v.H) / 2]; }
  // 갑판에서 짚은 자리 [x, z] (소수)
  at(px, py) { const r = this.line(px, py); if (!r || r.direction.y > -0.01) return null; const t = (TOP - r.origin.y) / r.direction.y; return [r.origin.x + r.direction.x * t, r.origin.z + r.direction.z * t]; }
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
    const D = B.drag, s = D || (B.sel && c.map.get(key(B.sel.x, B.sel.y, B.sel.z))), h = [D ? 1 : 0, s?.k, s?.lv, s?.x, s?.y, s?.z, D?.ok, D?.seen].join(); if (h === this.h && c.map === this.map) return; this.h = h; this.map = c.map;
    const C = cellsOf(c.map), put = (k, L) => this.put(k, L || []), from = D?.from && key(...D.from), G = gensOf(c.map).filter((g) => key(g.x, g.y, g.z) !== from), show = s && s.y !== -1 && (!D || D.seen); if (s?.k === 'gen' && D?.seen) G.push(s);
    const near = (n) => C.filter(([x, z]) => Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) <= n);
    put('grid', C); put('pw', s && (isGun(s.k) || s.k === 'gen') ? (s.k === 'gen' && !D ? near(RULES.genR) : C.filter(([x, z]) => inPower(c.map, 'gen', 1, x, z, G))) : null); put('sh', show && s.k === 'shield' ? near(RULES.bubR) : show && s.k === 'crew' ? near(1) : null);
    // 동력원·보호막을 고르면 그 범위가 부품 위로도 비쳐 보인다. 무기를 고를 때는 빈칸만 보이면 되므로 바닥에만 칠한다
    for (const [k, on, a, b] of [['pw', s?.k === 'gen', 0.45, 0.6], ['sh', true, 0.45, 0.62]]) { const m = this.T[k].material; m.depthTest = !on; m.opacity = on ? a : b; }
    const F = show ? footOf(s).map(([i, j]) => [s.x + i, s.z + j]) : null; put('sel', D ? null : F); put('ok', D && D.ok ? F : null); put('no', D && !D.ok ? F : null);
  }
  // 고른 무기의 사거리(맵 좌표): [x, z, 반지름, 색, 진하기]
  reach(B) { const c = this.car(), D = B.drag, s = D ? D.seen && D : B.sel && c?.map.get(key(B.sel.x, B.sel.y, B.sel.z)); if (!s || !isGun(s.k)) return []; const [x, z] = midOf(s), p = V(x, TOP, z).applyMatrix4(this.g.matrix); return [[p.x, p.z, reachCap(PARTS[s.k].range * B.range), '#ffffff', 0.34]]; }
  // 카메라: 배가 버튼을 뺀 화면(pad = [왼쪽, 위, 오른쪽, 아래] px) 가운데에 꽉 차게. 가로 화면에서는 뱃머리가 오른쪽
  cam(c, B, dt, an) {
    const v = this.v, { W, H } = v, [l, t, r, b] = B.pad, port = W < H, th = port ? Math.PI + 0.3 : -Math.PI / 2 - 0.36, s = Math.sin(th), k = Math.cos(th), sp = Math.sin(PITCH), cp = Math.cos(PITCH); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of cellsOf(c.map)) for (const [i, j] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const u = (x + i) * k - (z + j) * s, w = -((x + i) * s + (z + j) * k) * sp; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, w + TOP * cp); v1 = Math.max(v1, w + (TOP + 1.1) * cp); }
    const tan = Math.tan(FOV / 2 / R2D), uw = Math.max(0.3, (W - l - r) / W), uh = Math.max(0.3, (H - t - b) / H), d = Math.max((u1 - u0 + 0.6) / (2 * tan * (W / H) * uw), (v1 - v0 + 0.5) / (2 * tan * uh)) * c.sz * 1.06; this.in = Math.min(1, this.in + dt * 3); const ease = 1 + 0.5 * (1 - this.in) ** 3;
    // 사거리 보기: 고른 무기의 사거리가 화면에 다 들어올 만큼 물러난다
    const R = B.wide ? this.reach(B)[0]?.[2] : 0; if (R) this.wd = (R * 1.02 * (sp + cp * 0.25)) / (tan * uh); this.far += ((R ? 1 : 0) - this.far) * Math.min(1, dt * 7);
    // 화면을 밀 수 있는 거리: 배가 화면 밖으로 나가지 않을 만큼
    const mu = ((u1 - u0) / 2) * this.zoom, mv = ((v1 - v0) / 2) * this.zoom; this.pan[0] = Math.max(-mu, Math.min(mu, this.pan[0])); this.pan[1] = Math.max(-mv, Math.min(mv, this.pan[1])); this.unit = (H / (2 * tan * (d / this.zoom))) * c.sz;
    const u = (u0 + u1) / 2 + this.pan[0], w = ((v0 + v1) / 2 + this.pan[1] - (TOP + 0.4) * cp) / sp, x = u * k - w * s, z = -u * s - w * k, y0 = an + th, e = (d / this.zoom) * ease * (1 - this.far) + this.far * (this.wd || d);
    const L = V(x * Math.cos(an) + z * Math.sin(an), 0, -x * Math.sin(an) + z * Math.cos(an)).multiplyScalar(c.sz).add(c.g.position); L.y += (TOP + 0.4) * c.sz; v.look.copy(L);
    if (v.cam.fov !== FOV) v.cam.fov = FOV; v.cam.setViewOffset(W, H, (r - l) / 2, (b - t) / 2, W, H);
    return V(L.x + Math.sin(y0) * cp * e, L.y + sp * e, L.z + Math.cos(y0) * cp * e);
  }
  frame(c, B, now) {
    c.vis.updateWorldMatrix(true, false); this.g.matrix.copy(c.vis.matrixWorld); this.g.matrixWorldNeedsUpdate = true; this.g.visible = c.g.visible; if (c.rig) c.rig.visible = false;   // 돛은 갑판을 가리므로 접는다
    this.tiles(c, B); const D = B.drag, s = D || (B.sel?.y === 1 && c.map.get(key(B.sel.x, B.sel.y, B.sel.z))), show = s && (!D || D.seen);
    this.am.color.set(D ? (D.ok ? '#8dff9c' : '#ff6a58') : '#fff3a8'); for (const m of this.arrows) m.visible = !!show; if (show) { const [x, z] = midOf(s), e = footOf(s).length > 1 ? 1.12 : 0.62, w = e + Math.sin(now / 180) * 0.05; this.arrows.forEach((m, n) => m.position.set(x + [0, 1, 0, -1][n] * w, TOP + 0.12, z + [1, 0, -1, 0][n] * w)); }
    this.ghost.visible = !!D?.seen; if (D?.seen) { const [x, z] = midOf(D), g = this.ghost.position, f = g.y > 0 ? 0.45 : 1; g.set(g.x + (x - g.x) * f, TOP + 0.4, g.z + (z - g.z) * f); }
    else this.ghost.position.y = 0;
  }
  // 부품 위의 표시: 동력 끊김(빨강), 쓸 특성 점수(초록), 부서진 정도(막대). 글씨는 쓰지 않는다
  marks(x, B) {
    const c = this.car(); if (!c || !this.g.visible || this.far > 0.4) return; const at = (q) => { const [mx, mz] = midOf(q); return this.px(mx, mz, this.tall(q) + 0.25); };
    const dot = (a, b, col, L) => { x.beginPath(); x.arc(a, b, 10, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); x.beginPath(); L.forEach(([p, q], i) => (i ? x.lineTo(a + p, b + q) : x.moveTo(a + p, b + q))); x.closePath(); x.fillStyle = '#fff'; x.fill(); };
    B.parts.forEach(([px, y, z, k, lv, off, mx], i) => {
      if (y !== 1 || key(px, y, z) === this.v.hide) return; const hp = B.hp?.[i] ?? 100, pts = isGun(k) && ptsOf(k, lv, mx) > 0; if (hp > 85 && !off && !pts) return; const [a, b] = at({ x: px, z, k, lv, mx });
      if (hp <= 85) { x.fillStyle = '#1c2a34'; x.fillRect(a - 16, b - 3, 32, 7); x.fillStyle = hp < 35 ? '#ff4a38' : '#ffb030'; x.fillRect(a - 15, b - 2, (30 * hp) / 100, 5); }
      if (off) dot(a, b - 15, '#e0302a', [[1, -7], [-4, 1], [-1, 1], [-2, 7], [4, -1.5], [1, -1.5]]); else if (pts) dot(a, b - 15, '#2faa50', [[0, -6], [5.5, 0], [2, 0], [2, 6], [-2, 6], [-2, 0], [-5.5, 0]]);
    });
  }
}
