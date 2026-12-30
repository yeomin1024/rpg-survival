// VERSION: v8.1.0 — 2026-12-30 — 혼자 하기에 테스트 설정 전달, 휴대폰은 스냅샷을 2틱마다 만든다
// 연결 계층. 솔로(브라우저 안에서 엔진 실행)와 온라인(WebSocket)이 같은 메시지를 주고받는다.
import { Game } from '../shared/sim.js';
import { BOT_NAMES, CLASS_KEYS, RULES, TICK } from '../shared/data.js';
import { log } from '../shared/log.js';

export class LocalConn {
  constructor(onMsg, { name, cls, difficulty, allBots = false, seed, test, every = 1 }) {
    this.every = every; this.n = 0;                                    // every: 몇 틱마다 스냅샷을 만들지(온라인 서버는 2)
    this.onMsg = onMsg; this.paused = false; this.acc = 0; this.full = true; this.local = true;
    const at = CLASS_KEYS.indexOf(cls);
    const slots = [{ name, cls, bot: allBots }, ...BOT_NAMES.slice(1, RULES.maxPlayers).map((n, i) => ({ name: n, cls: CLASS_KEYS[(at + i + 1) % CLASS_KEYS.length], bot: true }))];
    this.game = new Game(slots, { difficulty, seed, sandbox: !allBots, test });
    queueMicrotask(() => onMsg({ t: 'start', seed: this.game.seed, you: 0, multi: false }));   // 호출자가 conn 을 받은 뒤에 시작
  }
  send(m) {
    if (m.t === 'in') this.game.setInput(0, m);
    else if (m.t === 'cmd') { if (m.c === 'watch') this.game.watch(0, m.id); else this.game.cmd(0, m); if (this.paused) this.emit(); }
  }
  update(dt) {
    if (this.paused || this.closed) return;
    this.acc = Math.min(0.2, this.acc + dt);
    while (this.acc >= TICK) {
      this.acc -= TICK; this.game.step(TICK);
      if (++this.n % this.every === 0) this.emit();
    }
  }
  emit() { const s = this.game.snapshot(0, this.full); this.full = false; this.game.flushEvents(); this.onMsg(s); }
  close() { this.closed = this.paused = true; }
}

export class WsConn {
  constructor(onMsg, onState) {
    this.onMsg = onMsg; this.onState = onState; this.dead = false; this.tries = 0; this.q = [];
    this.open();
  }
  open() {
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    ws.onopen = () => {
      this.tries = 0; this.onState('open');
      if (this.token) ws.send(JSON.stringify({ t: 'resume', code: this.code, token: this.token }));
      for (const m of this.q.splice(0)) ws.send(m);
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.token) { this.token = m.token; this.code = m.code; }
      this.onMsg(m);
    };
    ws.onclose = () => {
      if (this.dead) return;
      log.warn('NET', { event: 'closed', tries: this.tries, next: '자동 재접속' });
      if (this.tries++ < 6 && this.token) { this.onState('retry'); setTimeout(() => !this.dead && this.open(), 800 * this.tries); } else { this.dead = true; this.onState('lost'); }
    };
  }
  send(m) { const s = JSON.stringify(m); if (this.ws.readyState === 1) this.ws.send(s); else if (m.t !== 'in' && this.q.length < 20) this.q.push(s); }
  update() {}
  close() { this.dead = true; if (this.ws.readyState === 1) this.ws.send('{"t":"leave"}'); this.ws.close(); }
}

export async function hasServer() {
  try { const r = await fetch(new URL('../api/health', import.meta.url)); return r.ok && (await r.json()).ok === true; } catch { return false; }
}
