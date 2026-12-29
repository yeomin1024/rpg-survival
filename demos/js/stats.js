// VERSION: v0.1.0 — 2026-12-29 — 판 수·성공·재시작·가짜 상점 클릭 기록 (이 브라우저에만 저장)
import { log } from './log.js';

const KEY = 'demo-stats-v1';
const blank = () => ({ rounds: 0, wins: 0, retries: 0, best: 0, shop: {} });
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch (e) { log.warn('STATS', { load: 'failed', reason: e.message }); }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { log.warn('STATS', { save: 'failed', reason: e.message }); }
}
export const stats = game => (data[game] ??= blank());
export function record(game, result) {
  const s = stats(game);
  s.rounds++; s.wins += result.ok ? 1 : 0; s.best = Math.max(s.best, result.score);
  save(); log.info('STATS', { game, rounds: s.rounds, wins: s.wins, retries: s.retries, best: s.best });
}
export function retry(game) { stats(game).retries++; save(); }
export function shopClick(game, item) {
  const s = stats(game);
  s.shop[item] = (s.shop[item] ?? 0) + 1;
  save(); log.info('SHOP', { game, item, clicks: s.shop[item], payment: 'none' });
}
export function reset() { data = {}; save(); }
export const dump = () => JSON.stringify(data);
