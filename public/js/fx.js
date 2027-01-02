// VERSION: v18.0.0 — 2027-01-02 — 최소 거리보다 짧은 쪽은 칠하지 않기, 한 번에 그리는 사거리 수 늘림
// 화면 전용이며 규칙에는 영향이 없다. 입자는 모두 한 번에 그린다(그리기 1회). 무늬는 코드로 만들어 그림 파일이 없다.
import * as THREE from '../vendor/three.module.min.js';
import { NA } from './reach.js';

const TAU = Math.PI * 2, R = Math.random, V3 = THREE.Vector3, tmp = new THREE.Color(), cc = new Map();
const rgb = (h) => { let c = cc.get(h); if (!c) { tmp.set(h); cc.set(h, (c = [tmp.r, tmp.g, tmp.b])); } return c; };
export const F = { glow: 0, puff: 1, star: 2, streak: 3, ring: 4, pillar: 5, beam: 6, swirl: 7 };
const CAP = 2600, RN = 72;                                              // RN: 한 번에 그리는 사거리 층 수

// 무늬 8칸(4×2): 밝기만 쓴다
function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter';
  let sd = 91; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, cell = (i, f) => { x.save(); x.beginPath(); x.rect((i % 4) * S + 2, (i >> 2) * S + 2, S - 4, S - 4); x.clip(); x.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); f(); x.restore(); };
  const rad = (a, b, q, L) => { const g = x.createRadialGradient(a, b, 0, a, b, q); for (const [p, v] of L) g.addColorStop(p, `rgba(255,255,255,${v})`); x.fillStyle = g; x.beginPath(); x.arc(a, b, q, 0, TAU); x.fill(); };
  cell(F.glow, () => rad(0, 0, 60, [[0, 1], [0.12, 0.8], [0.35, 0.3], [0.7, 0.06], [1, 0]]));
  cell(F.puff, () => { for (let i = 0; i < 34; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 34, q = 11 + r() * 15; rad(Math.cos(a) * d, Math.sin(a) * d, q, [[0, 0.26], [0.6, 0.12], [1, 0]]); } });
  cell(F.star, () => { rad(0, 0, 30, [[0, 1], [0.4, 0.5], [1, 0]]); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r() * 0.5, L = 34 + r() * 26, w = 3 + r() * 4; x.save(); x.rotate(a); const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -w); x.lineTo(L, 0); x.lineTo(0, w); x.fill(); x.restore(); } });
  const im = (i, f) => { const d = x.getImageData((i % 4) * S, (i >> 2) * S, S, S); for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) { const v = p < 2 || q < 2 || p > S - 3 || q > S - 3 ? 0 : Math.max(0, Math.min(1, f((p + 0.5) / S * 2 - 1, 1 - (q + 0.5) / S * 2))) * 255, o = (q * S + p) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255; } x.putImageData(d, (i % 4) * S, (i >> 2) * S); };
  im(F.streak, (u, v) => { const t = (v + 1) / 2, w = 0.12 + 0.5 * t; return Math.exp(-((u / w) ** 2) * 2.2) * t ** 1.6 * Math.min(1, (1 - t) * 9); });            // 위쪽이 머리, 아래로 갈수록 옅은 꼬리
  im(F.ring, (u, v) => { const d = Math.hypot(u, v); return Math.exp(-(((d - 0.82) / 0.055) ** 2)) + 0.42 * Math.exp(-(((0.82 - d) / 0.2) ** 2)) * (d < 0.82 ? 1 : 0); });
  im(F.pillar, (u, v) => { const t = (v + 1) / 2; return (Math.exp(-((u / 0.2) ** 2)) * 0.8 + Math.exp(-((u / 0.55) ** 2)) * 0.35) * (1 - t) ** 1.3 * Math.min(1, t * 12); });
  im(F.beam, (u) => Math.exp(-((u / 0.16) ** 2)) + 0.4 * Math.exp(-((u / 0.48) ** 2)) * (1 - u * u));
  im(F.swirl, (u, v) => { const d = Math.hypot(u, v), a = Math.atan2(v, u); return Math.max(0, 0.5 + 0.5 * Math.sin(a * 3 + d * 11)) ** 2 * Math.max(0, 1 - d) ** 0.7 * Math.min(1, d * 4); });
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; return t;
}

export class Fx {
  // v: 화면(View). 바닥 높이와 품질, 파편용 네모 입자를 빌려 쓴다
  constructor(v) {
    this.v = v; this.L = []; this.S = []; this.W = []; this.sea = false; this.n = 0;
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.A = [at('iP', 4), at('iD', 4), at('iQ', 4), at('iC', 4)];
    this.u = { t: { value: atlas() }, fog: { value: new THREE.Vector2(90, 300) } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      // iP 자리+크기, iD 방향+길이(양수 = 늘인 줄기, 0 = 늘 화면을 봄, 음수 = 바닥에 누움), iQ 회전·무늬·지워짐·진하기, iC 색+빛 더하기(1)/덮기(0)
      vertexShader: `attribute vec4 iP, iD, iQ, iC; varying vec2 vU; varying vec4 vC; varying vec3 vQ;
        void main(){ vec2 p = position.xy; float s = sin(iQ.x), c = cos(iQ.x); vec4 m;
          if (iD.w > 0.0) { m = viewMatrix * vec4(iP.xyz, 1.0); vec3 d = normalize((viewMatrix * vec4(iD.xyz, 0.0)).xyz), e = cross(d, normalize(m.xyz)); e = length(e) < 0.02 ? vec3(1.0, 0.0, 0.0) : normalize(e); m.xyz += d * p.y * iD.w * 0.5 + e * p.x * iP.w * 0.5; }
          else if (iD.w < 0.0) { vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c) * iP.w * 0.5; m = viewMatrix * vec4(iP.x + q.x, iP.y, iP.z + q.y, 1.0); }
          else { m = viewMatrix * vec4(iP.xyz, 1.0); m.xy += vec2(p.x * c - p.y * s, p.x * s + p.y * c) * iP.w * 0.5; }
          gl_Position = projectionMatrix * m; vU = (vec2(mod(iQ.y, 4.0), floor(iQ.y / 4.0)) + vec2(p.x, -p.y) * 0.484 + 0.5) / vec2(4.0, 2.0); vC = iC; vQ = vec3(iQ.zw, length(m.xyz)); }`,
      fragmentShader: `uniform sampler2D t; uniform vec2 fog; varying vec2 vU; varying vec4 vC; varying vec3 vQ;
        void main(){ float a = texture2D(t, vU).r; a = smoothstep(vQ.x * 0.75, vQ.x * 0.75 + 1.0 - vQ.x * 0.55, a) * vQ.y * (1.0 - smoothstep(fog.x, fog.y, vQ.z)); if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vC.a)); }`,
    });
    const M = (this.m = new THREE.Mesh(g, m)); M.frustumCulled = false; M.renderOrder = 6; v.s.add(M); this.models(); this.reach();
  }
  // 날아가는 탄의 모양
  models() {
    const paint = (g, f) => { const P = g.attributes.position, C = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const c = rgb(f(P.getX(i), P.getY(i), P.getZ(i))); C.set(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.deleteAttribute('uv'); return g; };
    const lathe = (L, n = 10) => new THREE.LatheGeometry(L.map(([r, y]) => new THREE.Vector2(r, y)), n).rotateX(Math.PI / 2), mat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#8a8a8a', shininess: 60, side: THREE.DoubleSide });
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.04, 0.5, 0.16, 0.05, 0, 0, 0.1, -0.5, -0.16, 0.05, 0, 0.1, 0.06, 0.22, 1, 0.34, 0.02, 0.1, 0.06, -0.12, -0.1, 0.06, 0.22, -1, 0.34, 0.02, -0.1, 0.06, -0.12]), 3)); wing.setIndex([0, 1, 3, 1, 2, 3, 4, 5, 6, 7, 9, 8]); wing.computeVertexNormals(); wing.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(20), 2));
    const G = {
      ball: paint(new THREE.SphereGeometry(0.5, 14, 10), () => '#23272e'),
      rocket: paint(lathe([[0, -0.7], [0.13, -0.7], [0.17, -0.6], [0.17, 0.3], [0.13, 0.5], [0.05, 0.66], [0, 0.7]]), (x, y, z) => (z > 0.28 ? '#d8432c' : z < -0.55 ? '#2c333b' : z > 0.1 && z < 0.2 ? '#e9c860' : '#c9d2d8')),
      spear: paint(lathe([[0, -1.3], [0.05, -1.3], [0.05, 0.6], [0.17, 0.62], [0.09, 0.95], [0, 1.35]], 7), (x, y, z) => (z > 0.55 ? '#e6eef4' : '#8a5a30')),
      gull: paint(wing, (x, y, z) => (Math.abs(x) > 0.8 ? '#3a444e' : z > 0.4 ? '#ffb030' : '#f8fbff')),
    };
    this.I = {}; for (const k in G) { const q = new THREE.InstancedMesh(G[k], mat, 160); q.count = 0; q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.v.s.add(q); this.I[k] = q; }
  }
  clear() { this.L.length = 0; this.S.length = 0; for (const w of this.W) { this.v.s.remove(w.m); w.m.material.dispose(); } this.W.length = 0; }
  // 거리와 품질에 맞춘 개수
  k(n, x, z) { const l = this.v.look, d = Math.hypot(x - l.x, z - l.z), q = [0.5, 0.75, 1][this.v.ql] * (d < 34 ? 1 : d < 60 ? 0.6 : 0.3); return Math.max(1, Math.round(n * q)); }
  gy(x, z) { return this.v.floatAt(x, z) + this.v.gy; }

  // 입자 하나. s 크기 [처음, 끝], c 색 목록(시간 순), a 진하기, add 빛 더하기, g 중력, drag 공기 저항, wait 늦게 나타남, len 줄기 길이(음수면 바닥에 누움)
  add(o) { if (this.L.length >= this.v.Q.parts * 1.35) return; o.life ??= 0.5; o.t = -(o.wait || 0); o.rot ??= R() * TAU; o.f ??= F.puff; this.L.push(o); }
  glow(x, y, z, s, c, life = 0.12, a = 1) { this.add({ x, y, z, s: [s, s * 0.7], c: [c], life, a, add: 1, f: F.glow }); }
  flat(x, z, s, c, life, f = F.ring, a = 0.9, o = {}) { this.add({ x, y: this.gy(x, z) + 0.05, z, s, c: [c], life, a, add: 1, f, len: -1, ...o }); }
  sparks(x, y, z, n, sp, c = '#ffd070', o = {}) { for (let i = this.k(n, x, z); i > 0; i--) { const a = R() * TAU, u = sp * (0.35 + R() * 0.65), e = o.up ?? 0.8; this.add({ x, y, z, vx: Math.cos(a) * u, vy: (R() * e + 0.15) * sp, vz: Math.sin(a) * u, g: o.g ?? 17, drag: 1, s: [o.w || 0.16, 0.05], len: o.len || 0.85, c: ['#ffffff', c, c], life: (o.life || 0.45) * (0.6 + R() * 0.7), add: 1, f: F.streak, a: 1 }); } }
  smoke(x, y, z, n, s, c, o = {}) { for (let i = this.k(n, x, z); i > 0; i--) { const a = R() * TAU, u = (o.sp || 1) * R(), d = (o.at || 0.2) * R(); this.add({ x: x + Math.cos(a) * d, y: y + R() * d, z: z + Math.sin(a) * d, vx: Math.cos(a) * u + (o.vx || 0), vy: (o.up ?? 1.3) * (0.6 + R() * 0.6), vz: Math.sin(a) * u + (o.vz || 0), drag: o.drag ?? 1.6, s: [s * 0.5, s * (1.1 + R() * 0.5)], c, life: (o.life || 1) * (0.7 + R() * 0.6), a: o.a ?? 0.55, add: o.add || 0, vr: (R() - 0.5) * 1.6, er: o.er ?? 0.75, wait: (o.wait || 0) * R() }); } }
  // 바다에서는 물기둥과 물방울, 육지에서는 흙먼지
  splash(x, z, s) {
    const y = this.gy(x, z), sea = this.sea, c = sea ? ['#ffffff', '#e6f7fb', '#a8dbe4'] : ['#d8c49a', '#a89068', '#8a7452'];
    for (let i = this.k(7, x, z); i > 0; i--) { const a = R() * TAU, u = s * (0.3 + R() * 0.9); this.add({ x: x + Math.cos(a) * s * 0.25, y, z: z + Math.sin(a) * s * 0.25, vx: Math.cos(a) * u, vy: (3.4 + R() * 3.6) * Math.sqrt(s) * (sea ? 1 : 0.55), vz: Math.sin(a) * u, g: sea ? 12 : 5, drag: 0.6, s: [s * 0.3, s * (0.65 + R() * 0.4)], c, life: 0.55 + R() * 0.35, a: 0.85, add: 0, vr: R() - 0.5, er: 0.8 }); }
    if (sea) for (let i = this.k(8, x, z); i > 0; i--) { const a = R() * TAU, u = s * (1.4 + R() * 1.8); this.add({ x, y: y + 0.2, z, vx: Math.cos(a) * u, vy: 4 + R() * 5 * Math.sqrt(s), vz: Math.sin(a) * u, g: 15, s: [0.2, 0.08], len: 0.45, c: ['#ffffff', '#c8eef6'], life: 0.7, a: 0.9, add: 0.3, f: F.streak }); }
    this.flat(x, z, [s * 0.8, s * 3.4], sea ? '#d8f6ff' : '#c8b088', 0.7, F.ring, 0.55);
  }
  muzzle(p, d, s, hot = '#ffb040', o = {}) {
    const [x, y, z] = p, [a, b] = d; this.glow(x, y, z, 2.6 * s, hot, 0.1, 0.9); this.add({ x: x + a * 0.2, y, z: z + b * 0.2, s: [1.9 * s, 2.5 * s], c: ['#fff6d8'], life: 0.075, a: 1, add: 1, f: F.star });
    for (let i = this.k(4, x, z); i > 0; i--) { const u = (6 + R() * 8) * s, w = (R() - 0.5) * 2.4 * s; this.add({ x, y, z, vx: a * u + b * w, vy: (R() - 0.4) * 1.6 * s, vz: b * u - a * w, drag: 7, s: [0.4 * s, 1.2 * s], c: ['#fff4cc', hot, '#a8340e'], life: 0.14 + R() * 0.1, a: 1, add: 0.9, er: 0.5, vr: 4 }); }
    if (!o.clean) { for (let i = this.k(4, x, z); i > 0; i--) { const u = (2 + R() * 6) * s; this.add({ x: x + a * 0.3, y, z: z + b * 0.3, vx: a * u + (R() - 0.5) * s, vy: 0.5 + R() * 0.7, vz: b * u + (R() - 0.5) * s, drag: 3.2, s: [0.5 * s, (1.5 + R() * 0.8) * s], c: ['#f0e8da', '#b4aea6', '#8c8884'], life: 0.7 + R() * 0.5, a: 0.5, er: 0.85, vr: R() - 0.5 }); } this.sparks(x, y, z, 3, 6 * s, hot, { life: 0.25, len: 0.5 }); }
  }
  // 폭발: 섬광 → 불덩이 → 검은 연기, 바닥 충격파, 불똥, 물기둥
  boom(x, y, z, r, o = {}) {
    const q = Math.min(r, 9), hot = o.c || ['#fff8dc', '#ffc048', '#f0641c', '#5a1c10']; this.glow(x, y + 0.4, z, q * 3.4, hot[1], 0.2, 0.95); this.add({ x, y: y + 0.5, z, s: [q * 1.6, q * 2.5], c: ['#ffffff', hot[1]], life: 0.12, a: 1, add: 1, f: F.star });
    this.flat(x, z, [q * 2.6, q * 3.2], hot[1], 0.32, F.glow, 0.75); this.flat(x, z, [q * 0.7, r * 2.35], '#fff2d0', 0.36, F.ring, 0.95); this.flat(x, z, [q * 0.4, r * 1.8], hot[1], 0.5, F.ring, 0.5);
    for (let i = this.k(10, x, z); i > 0; i--) { const a = R() * TAU, u = q * (0.8 + R() * 1.6), d = R() * q * 0.25; this.add({ x: x + Math.cos(a) * d, y: y + R() * q * 0.25, z: z + Math.sin(a) * d, vx: Math.cos(a) * u, vy: q * (0.25 + R() * 0.9), vz: Math.sin(a) * u, drag: 4.2, s: [q * 0.42, q * (0.75 + R() * 0.45)], c: hot, life: 0.3 + R() * 0.28, a: 1, add: 0.82, er: 0.8, vr: (R() - 0.5) * 4 }); }
    if (!o.clean) this.smoke(x, y + 0.5, z, 7, q * 0.95, ['#7a6656', '#453e3c', '#2e2c2e'], { sp: q * 0.7, up: 1.9, at: q * 0.35, life: 1.25, a: 0.62, wait: 0.12, er: 0.85 });
    this.sparks(x, y + 0.4, z, 13, 5 + q * 1.8, hot[1], { life: 0.6, len: 1.1, w: 0.18 }); if (y < 2.4 && !o.dry) this.splash(x, z, q * 0.42);
  }
  // 두 점을 잇는 빛줄기. 바깥빛과 흰 속심 두 겹
  beam(a, b, w, c, life, core = '#ffffff') { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, o = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, dx: d[0] / L, dy: d[1] / L, dz: d[2] / L, len: L * 1.02, fix: 1, f: F.beam, add: 1, life }; this.add({ ...o, s: [w * 5, w * 2.6], c: [c], a: 0.8 }); if (core) this.add({ ...o, s: [w * 1.5, w * 0.6], c: [core], a: 1 }); }
  // 번개: 꺾인 줄기에 잔가지가 뻗는다
  bolt(a, b, c = '#7ad0ff') {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.min(8, Math.round(L / 1.4))), j = Math.min(0.75, L * 0.12); let p = a;
    for (let i = 1; i <= n; i++) { const t = i / n, q = i === n ? b : [a[0] + (b[0] - a[0]) * t + (R() - 0.5) * 2 * j, a[1] + (b[1] - a[1]) * t + (R() - 0.5) * 2 * j, a[2] + (b[2] - a[2]) * t + (R() - 0.5) * 2 * j]; this.beam(p, q, 0.11, c, 0.13 + R() * 0.09); if (i < n && R() < 0.35) this.beam(q, [q[0] + (R() - 0.5) * 2.6, q[1] + (R() - 0.3) * 1.8, q[2] + (R() - 0.5) * 2.6], 0.05, c, 0.1, null); p = q; }
    this.glow(b[0], b[1], b[2], 2.1, c, 0.16, 0.9); this.sparks(b[0], b[1], b[2], 3, 5, c, { life: 0.25, len: 0.5 });
  }
  // 휘두른 자리에 남는 초승달. half 는 벌어진 각의 절반
  slash(x, y, z, a, r, half, c, life = 0.24, o = {}) {
    if (this.W.length > 24) return; const g = new THREE.RingGeometry(r * (o.in ?? 0.45), r, 36, 1, Math.PI / 2 - half, half * 2).rotateX(-Math.PI / 2), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const b = Math.atan2(P.getX(i), -P.getZ(i)); U.setXY(i, b / (half * 2) + 0.5, (Math.hypot(P.getX(i), P.getZ(i)) / r - (o.in ?? 0.45)) / (1 - (o.in ?? 0.45))); P.setZ(i, -P.getZ(i)); }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(c) } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float t; uniform vec3 c; varying vec2 u; void main(){ float h = min(1.0, t * 2.2) * 1.25, k = smoothstep(h - 0.95, h, u.x) * (1.0 - smoothstep(h, h + 0.03, u.x)) , e = pow(u.y, 1.7) * (1.0 - smoothstep(0.94, 1.0, u.y)); float a = k * e * (1.0 - smoothstep(0.45, 1.0, t)); gl_FragColor = vec4(mix(c, vec3(1.0), pow(u.y, 6.0) * k * 0.7), a);\n#include <colorspace_fragment>\n}` }));
    m.position.set(x, y, z); m.rotation.y = a; m.renderOrder = 7; this.v.s.add(m); this.W.push({ m, t: 0, life });
  }

  // ── 날아가는 탄. b 도착점, t 시간, arc 포물선, kind 모양, tr 꼬리 종류, end 도착했을 때
  shot(a, b, t, o) { if (this.S.length > 420) return; const g = o.arc ? 14 : 0; this.S.push({ x: a[0], y: a[1], z: a[2], vx: (b[0] - a[0]) / t, vy: (b[1] - a[1]) / t + (g * t) / 2, vz: (b[2] - a[2]) / t, g, t, w: 0, ...o }); }
  trail(q, dt) {
    q.w -= dt; const go = q.w <= 0, V = Math.hypot(q.vx, q.vy, q.vz) || 1, d = [q.vx / V, q.vy / V, q.vz / V], c = q.c; let n = 0; if (go) { n = 1; q.w = [0.05, 0.034, 0.024][this.v.ql]; }
    if (q.tr === 'tracer') { this.put(q.x - d[0] * 0.9, q.y - d[1] * 0.9, q.z - d[2] * 0.9, 0.34 * q.s, F.streak, 0, c, 1, 1, ...d, 2.3 * q.s); this.put(q.x, q.y, q.z, 0.75 * q.s, F.glow, 0, c, 0.8, 1); }
    else if (q.tr === 'shell') { this.put(q.x, q.y, q.z, 1.5 * q.s, F.glow, 0, c, 0.55, 1); if (n) this.add({ x: q.x, y: q.y, z: q.z, vx: d[0], vy: 0.3, vz: d[2], s: [0.35 * q.s, 0.95 * q.s], c: ['#ffcf80', '#a8a098', '#7a7674'], life: 0.5, a: 0.5, er: 0.8 }); }
    else if (q.tr === 'rocket') { const e = 0.8 * q.s; this.put(q.x - d[0] * e * 1.3, q.y - d[1] * e * 1.3, q.z - d[2] * e * 1.3, 0.75 * q.s, F.streak, 0, c, 1, 1, ...d, 1.7 * q.s); this.put(q.x - d[0] * e, q.y - d[1] * e, q.z - d[2] * e, 1.3 * q.s, F.glow, 0, c, 0.8, 1); if (n) this.add({ x: q.x - d[0] * e, y: q.y - d[1] * e, z: q.z - d[2] * e, vx: (R() - 0.5) * 0.8, vy: 0.4, vz: (R() - 0.5) * 0.8, s: [0.35 * q.s, 1.15 * q.s], c: ['#ffd8a0', '#e4e0da', '#b8b4b0'], life: 0.75, a: 0.5, er: 0.85 }); }
    else if (q.tr === 'spear') { this.put(q.x - d[0] * 1.6, q.y - d[1] * 1.6, q.z - d[2] * 1.6, 0.42, F.streak, 0, c, 0.75, 1, ...d, 3.6); }
    else if (q.tr === 'orb') { this.put(q.x, q.y, q.z, 2.1 * q.s, F.glow, 0, c, 0.95, 1); this.put(q.x, q.y, q.z, 0.95 * q.s, F.swirl, q.t * 14, '#ffffff', 0.9, 1); if (n) this.add({ x: q.x, y: q.y, z: q.z, vx: (R() - 0.5) * 1.5, vy: R() - 0.3, vz: (R() - 0.5) * 1.5, s: [0.6 * q.s, 0.15 * q.s], c: [c], life: 0.45, a: 0.8, add: q.dim ? 0.2 : 0.9, er: 0.4 }); }
    else if (q.tr === 'gull' && n && R() < 0.3) this.add({ x: q.x, y: q.y, z: q.z, vy: -0.4, s: [0.16, 0.12], c: ['#ffffff'], life: 0.5, a: 0.7, er: 0.2 });
  }

  // ── 사거리: 방향마다 거리가 다른 모양(reach.js)의 안쪽만 옅게 칠한다(테두리 없음). 물결을 따라 눕도록 고리로 나눈다
  reach() {
    const M = 7, P = [], I = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= NA; i++) P.push(i, j / M, 0);
    for (let j = 0; j < M; j++) { const a = j * (NA + 1), b = a + NA + 1; for (let i = 0; i < NA; i++) I.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i); }
    const g = (this.rg = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); this.rA = [4, 4].map((k, i) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(RN * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(i ? 'iC' : 'iP', a); return a; });
    const t = (this.rT = new THREE.DataTexture(new Float32Array((NA + 1) * RN), NA + 1, RN, THREE.RedFormat, THREE.FloatType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; this.rS = [];
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { w: { value: 0 }, q: { value: t } }, vertexShader: `uniform float w; uniform sampler2D q; attribute vec4 iP, iC; varying vec4 c; void main(){ int i = int(position.x + 0.5); float a = position.x * ${(TAU / NA).toFixed(8)} + iP.w, v = texelFetch(q, ivec2(i == ${NA} ? 0 : i, gl_InstanceID), 0).r, r = mix(min(v, texelFetch(q, ivec2(${NA}, gl_InstanceID), 0).r), v, position.y); c = iC; vec2 p = iP.xz + vec2(sin(a), cos(a)) * r; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, iP.y + (${this.v.waveGLSL()}), p.y, 1.0); }`, fragmentShader: 'varying vec4 c; void main(){ gl_FragColor = c;\n#include <colorspace_fragment>\n}' }));
    m.frustumCulled = false; m.renderOrder = 3; g.instanceCount = 0; this.rm = m; this.v.s.add(m);
  }
  // L: [[x, z, 배가 향한 각도, 모양, 색, 진하기]]
  setReach(L) {
    const [P, C] = this.rA, n = Math.min(RN, L.length); for (let i = 0; i < n; i++) { const [x, z, yaw, sh, c, a] = L[i], q = rgb(c); P.setXYZW(i, x, this.v.gy + 0.2, z, yaw); C.setXYZW(i, q[0], q[1], q[2], a); if (this.rS[i] !== sh) { this.rS[i] = sh; this.rT.image.data.set(sh, i * (NA + 1)); this.rT.needsUpdate = true; } }
    P.needsUpdate = C.needsUpdate = true; this.rg.instanceCount = n; this.rm.visible = n > 0; this.rm.material.uniforms.w.value = this.v.wt || 0;
  }
  // 불붙은 부품: 불꽃과 연기. hot 0~1 이 클수록 크게 탄다
  flame(x, y, z, s, hot) {
    this.add({ x: x + (R() - 0.5) * 0.5 * s, y, z: z + (R() - 0.5) * 0.5 * s, vx: (R() - 0.5) * 0.5, vy: (1.3 + R() * 1.3) * s, vz: (R() - 0.5) * 0.5, drag: 0.6, s: [(0.8 + hot * 0.5) * s, 0.2 * s], c: ['#ffc848', '#ff8a1c', '#ea4412', '#5a2016'], life: 0.5 + R() * 0.35, a: 1, add: 0.45, er: 0.6, vr: 3 });
    if (R() < 0.3) this.add({ x, y: y + 0.6 * s, z, vx: (R() - 0.5) * 0.4, vy: 1.7 * s, vz: (R() - 0.5) * 0.4, drag: 0.5, s: [0.5 * s, 1.3 * s], c: ['#6a5a54', '#3a3638', '#2a282c'], life: 1, a: 0.45, er: 0.85, vr: 1 });
  }

  // 이번 프레임에만 보이는 무늬를 바로 적는다
  put(x, y, z, s, f, rot, c, a, add, dx = 0, dy = 0, dz = 0, len = 0, er = 0) { const i = this.n; if (i >= CAP) return; this.n++; const [P, D, Q, C] = this.A.map((q) => q.array), o = i * 4, k = typeof c === 'string' ? rgb(c) : c; P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = s; D[o] = dx; D[o + 1] = dy; D[o + 2] = dz; D[o + 3] = len; Q[o] = rot; Q[o + 1] = f; Q[o + 2] = er; Q[o + 3] = a; C[o] = k[0]; C[o + 1] = k[1]; C[o + 2] = k[2]; C[o + 3] = add; }
  // 떨어진 물건: 빛기둥과 바닥 빛. big 이면 귀한 물건
  loot(x, y, z, c, t, big) { const p = 0.5 + 0.5 * Math.sin(t * 4 + x); this.put(x, y + 0.1, z, big ? 3 + p * 0.5 : 1.5, F.glow, 0, c, big ? 0.75 : 0.45, 1, 0, 0, 0, -1); if (!big) return; this.put(x, y + 3.9, z, 1.5, F.pillar, 0, c, 0.75 + p * 0.25, 1, 0, 1, 0, 7.8); const e = (t * 0.7 + x * 0.13) % 1; this.put(x, y + 0.12, z, 1.4 + e * 3, F.ring, 0, c, (1 - e) * 0.9, 1, 0, 0, 0, -1); this.put(x, y + 0.95, z, 2.3, F.glow, 0, c, 0.4, 1); }

  frame(dt, t) {
    this.u.fog.value.set(this.v.s.fog.near, this.v.s.fog.far); const L = this.L, col = [0, 0, 0]; let m = 0; const late = [];
    for (const q of L) {
      q.t += dt; if (q.t >= q.life) continue; L[m++] = q; if (q.t < 0) continue; if (q.vx !== undefined) { const f = q.drag ? Math.exp(-q.drag * dt) : 1; q.vx *= f; q.vz *= f; q.vy = (q.vy - (q.g || 0) * dt) * f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.g && q.y < 0 && q.vy < 0 && q.t > 0.1) { q.t = q.life; continue; } } else if (q.vy) q.y += q.vy * dt;
      if (q.add > 0.5) late.push(q); else this.write(q, dt, col);
    }
    L.length = m; for (const q of late) if (q.t < q.life) this.write(q, dt, col);                 // 연기를 먼저, 빛을 나중에 그려 불꽃이 묻히지 않게 한다
    const n = { ball: 0, rocket: 0, spear: 0, gull: 0 }, O = Fx.O; let k = 0;
    for (const q of this.S) {
      q.t -= dt; if (q.t <= 0) { q.end?.(q); continue; } this.S[k++] = q; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; this.trail(q, dt);
      if (q.kind && n[q.kind] < 160) { O.position.set(q.x, q.y, q.z); O.quaternion.setFromUnitVectors(Fx.Z, Fx.D.set(q.vx, q.vy, q.vz).normalize()); O.scale.setScalar(q.s || 1); if (q.kind === 'gull') { O.rotation.set(0, Math.atan2(q.vx, q.vz), 0); O.scale.y = q.s * (0.6 + 1.6 * Math.sin(t * 26 + q.x)); } O.updateMatrix(); this.I[q.kind].setMatrixAt(n[q.kind]++, O.matrix); }
    }
    this.S.length = k; for (const h in this.I) this.v.up(this.I[h], n[h]);
    this.W = this.W.filter((w) => { w.t += dt; w.m.material.uniforms.t.value = w.t / w.life; if (w.t < w.life) return true; this.v.s.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose(); return false; });
    this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.drawn = this.n; this.n = 0;
  }
  write(q, dt, col) {
    const u = q.t / q.life, e = 1 - (1 - u) * (1 - u), s = q.s[0] + (q.s[1] - q.s[0]) * e, C = q.c, h = u * (C.length - 1), i = Math.min(C.length - 1, h | 0), a = rgb(C[i]), b = rgb(C[Math.min(C.length - 1, i + 1)]), w = h - i; for (let j = 0; j < 3; j++) col[j] = a[j] + (b[j] - a[j]) * w;
    if (q.vr) q.rot += q.vr * dt; let x = 0, y = 0, z = 0, len = q.len || 0; if (q.fix) { x = q.dx; y = q.dy; z = q.dz; } else if (len > 0) { const v = Math.hypot(q.vx, q.vy, q.vz) || 1; x = q.vx / v; y = q.vy / v; z = q.vz / v; }
    this.put(q.x, q.y, q.z, s, q.f, q.rot, col, (q.a ?? 1) * (q.er ? 1 - u * u * u : 1 - u * u), q.add || 0, x, y, z, len, q.er ? u * q.er : 0);
  }
}
Fx.O = new THREE.Object3D(); Fx.Z = new V3(0, 0, 1); Fx.D = new V3();
