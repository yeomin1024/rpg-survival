// VERSION: v8.0.0 — 2026-12-29 — 판(edition)마다 화면 문구를 바꾸는 통로
// 화면에 글을 내보내기 직전에 tx() 를 거친다. 3D판은 그대로, 바다 2D판은 sea/theme.js 가 용어 바꿈 함수를 끼운다.
let fn = (s) => s;
export const tx = (s) => fn(s);
export const setText = (f) => { fn = f; };
