// VERSION: v8.4.0 — 2026-12-30 — 전체 화면(신규): 켜고 끄기, 켤 수 없는 기기를 위한 안내
// 전체 화면은 누른 순간에만 켤 수 있고 기기나 앱이 거절할 수 있다. 거절되면 게임은 그대로 계속한다.
import { log } from '../shared/log.js';

const D = globalThis.document;
export const canFull = (d = D) => !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
export const isFull = (d = D) => !!(d.fullscreenElement || d.webkitFullscreenElement);
// 홈 화면 아이콘으로 열었는지. 이때는 이미 주소줄이 없다
export const isApp = () => !!globalThis.navigator?.standalone || ['standalone', 'fullscreen'].some((m) => matchMedia(`(display-mode:${m})`).matches && !isFull());
export async function setFull(on, d = D) {
  if (on === isFull(d)) return true; const e = d.documentElement;
  try { if (on) { if (!canFull(d)) throw new Error('unsupported'); await (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen()); } else await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen()); log.info('RENDER', { event: 'fullscreen', on }); return true; }
  catch (x) { log.warn('RENDER', { event: 'fullscreen_refused', on, error: x.message, next: '홈 화면에 추가해 여는 방법을 안내' }); return false; }
}
// framed: 다른 앱이나 페이지 안에서 열렸는지, ios: 아이폰·아이패드
export function howTo({ framed, ios }) {
  if (framed) return '<p class="note">지금은 게임이 다른 앱 안에서 열려 있어 위쪽 줄을 게임이 없앨 수 없습니다. 게임 주소를 브라우저에서 바로 열고 홈 화면에 추가하면 줄 없이 할 수 있습니다.</p>';
  return `<p class="note">이 브라우저에서는 버튼으로 전체 화면을 켤 수 없습니다. 홈 화면에 추가하면 줄 없이 열립니다.</p><ol class="steps">${(ios ? ['Safari에서 이 주소를 엽니다.', '공유 버튼을 누르고 "홈 화면에 추가"를 고릅니다.', '홈 화면에 생긴 아이콘으로 엽니다.'] : ['브라우저 메뉴를 엽니다.', '"홈 화면에 추가" 또는 "앱 설치"를 고릅니다.', '홈 화면에 생긴 아이콘으로 엽니다.']).map((t) => `<li>${t}</li>`).join('')}</ol>`;
}
export const here = () => ({ framed: globalThis.parent !== globalThis, ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) });
export const onFull = (f) => { for (const n of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(n, () => f(isFull())); };
