// VERSION: v12.0.0 — 2027-01-01 — 테스트 도우미: 정비 중에만 되는 명령을 정비 상태에서 보낸다
import { DOCKED } from '../public/shared/sim.js';
export const docked = (g) => { const f = g.cmd.bind(g); g.cmd = (i, m) => { const p = g.players[i], b = p.build; if (DOCKED.has(m?.c)) p.build = true; const r = f(i, m); if (DOCKED.has(m?.c)) p.build = b; return r; }; return g; };
