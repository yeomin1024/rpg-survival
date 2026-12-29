// VERSION: v0.1.0 — 2026-12-29 — 구조화 로그: [STAGE] 시각 key=value
import { LOG_LEVEL } from './config.js';

const RANK = { DEBUG: 0, INFO: 1, WARN: 2, SILENT: 3 };
let level = RANK[globalThis.process?.env?.LOG_LEVEL ?? LOG_LEVEL] ?? 1;

export function setLevel(name) { level = RANK[name] ?? level; }

function emit(rank, out, stage, data) {
  if (rank < level) return;
  const kv = Object.entries(data).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' ');
  out(`[${stage}] ${new Date().toISOString()} ${kv}`);
}

export const log = {
  debug: (stage, data = {}) => emit(0, console.debug, stage, data),
  info: (stage, data = {}) => emit(1, console.log, stage, data),
  warn: (stage, data = {}) => emit(2, console.warn, stage, data),
};
