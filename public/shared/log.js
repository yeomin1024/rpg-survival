// VERSION: v2.0.0 — 2026-12-27 — v2 엔진 대응(로직 변경 없음)
// 구조화 로그. 형식: [STAGE] [TIMESTAMP] key=value ...
// 레벨: DEBUG < INFO < WARN < ERROR < SILENT. 서버는 LOG_LEVEL 환경변수, 브라우저는 localStorage.logLevel 로 조절.
const LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, SILENT: 4 };
let level = LEVELS.INFO;

export function setLogLevel(name) {
  const v = LEVELS[String(name || '').toUpperCase()];
  if (v !== undefined) level = v;
}

const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2)
  : typeof v === 'string' && /\s/.test(v) ? JSON.stringify(v) : String(v));

function write(lv, stage, fields) {
  if (LEVELS[lv] < level) return;
  const kv = Object.entries(fields).map(([k, v]) => `${k}=${fmt(v)}`).join(' ');
  const line = `[${stage}] [${new Date().toISOString()}] level=${lv} ${kv}`;
  (lv === 'ERROR' ? console.error : lv === 'WARN' ? console.warn : console.log)(line);
}

export const log = {
  debug: (stage, f = {}) => write('DEBUG', stage, f),
  info: (stage, f = {}) => write('INFO', stage, f),
  warn: (stage, f = {}) => write('WARN', stage, f),
  error: (stage, f = {}) => write('ERROR', stage, f),
};
