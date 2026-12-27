// VERSION: v3.0.0 — 2026-12-27 — 멈춘 상태(조립·카드 선택)에서도 명령을 처리
// 연결 계층. 솔로(브라우저 안에서 엔진 실행)와 온라인(WebSocket)이 같은 메시지를 주고받는다.
import { Game } from '../shared/sim.js';
import { CLASS_KEYS, TICK } from '../shared/data.js';
import { log } from '../shared/log.js';

export class LocalConn {
  constructor(onMsg, { name, cls, difficulty, allBots = false, seed }) {
    this.onMsg = onMsg; this.paused = false; this.acc = 0; this.full = true; this.local = true;
    const names = ['칼리온', '세이라', '드레이크', '루시안'], others = CLASS_KEYS.filter((c) => c !== cls);
    const slots = [{ name, cls, bot: allBots }, ...[others[0], others[1], CLASS_KEYS[Math.floor(Math.random() * 3)]].map((c, i) => ({ name: names[i + 1], cls: c, bot: true }))];
    this.game = new Game(slots, { difficulty, seed });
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
      this.emit();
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
  try { const r = await fetch('api/health'); return r.ok && (await r.json()).ok === true; } catch { return false; }
}
