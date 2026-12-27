// VERSION: v3.0.0 — 2026-12-27 — 3D 차량 엔진 대응(방 관리 로직은 그대로)
// 방 하나 = 로비 + 게임 1판. 빈자리는 AI가 채우고, 끊긴 유저는 토큰으로 복귀할 수 있다.
import { randomBytes } from 'node:crypto';
import { Game } from '../public/shared/sim.js';
import { CLASSES, RULES, TICK } from '../public/shared/data.js';
import { log } from '../public/shared/log.js';

const BOT_NAMES = ['칼리온', '세이라', '드레이크', '루시안'];
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10) || '모험가';
const cleanCls = (c) => (Object.hasOwn(CLASSES, c) ? c : 'warrior');

export class Room {
  constructor(code, diff, onClose) {
    this.code = code; this.diff = ['easy', 'normal', 'hard'].includes(diff) ? diff : 'normal';
    this.onClose = onClose; this.seats = []; this.game = null; this.timer = null; this.emptyAt = 0;
  }
  send(seat, m) { if (seat.ws?.readyState === 1) seat.ws.send(JSON.stringify(m)); }
  online() { return this.seats.filter((s) => s.ws); }

  join(ws, name, cls) {
    if (this.game) return '이미 시작된 방입니다';
    if (this.seats.length >= RULES.maxPlayers) return '방이 가득 찼습니다';
    const seat = { ws, name: cleanName(name), cls: cleanCls(cls), token: randomBytes(12).toString('hex') };
    this.seats.push(seat); this.bind(ws, seat);
    log.info('ROOM', { room: this.code, event: 'join', player: seat.name, cls: seat.cls, seats: this.seats.length });
    this.lobby();
    return null;
  }
  resume(ws, token) {
    const seat = this.seats.find((s) => s.token === token);
    if (!seat) return '복귀할 자리를 찾지 못했습니다';
    seat.ws?.close(); this.bind(ws, seat); seat.ws = ws;
    log.info('ROOM', { room: this.code, event: 'resume', player: seat.name });
    if (this.game) { this.game.setBot(seat.pid, false); this.sendStart(seat); } else this.lobby();
    return null;
  }
  bind(ws, seat) { ws.room = this; ws.seat = seat; }

  leave(ws, forever) {
    const seat = ws.seat;
    if (!seat || seat.ws !== ws) return;
    seat.ws = null; ws.room = ws.seat = null;
    log.info('ROOM', { room: this.code, event: 'leave', player: seat.name, inGame: !!this.game });
    if (this.game) {
      this.game.setBot(seat.pid, true);
      this.game.msg(null, `${seat.name}의 연결이 끊겨 AI가 이어받습니다`, 'warn');
      if (forever) seat.token = null;
    } else { this.seats.splice(this.seats.indexOf(seat), 1); this.lobby(); }
    if (!this.online().length) { if (this.game) this.emptyAt = Date.now(); else this.close('empty'); }
  }

  lobby() {
    this.seats.forEach((s, i) => this.send(s, {
      t: 'lobby', code: this.code, diff: this.diff, you: i, token: s.token,
      slots: this.seats.map((q) => ({ name: q.name, cls: q.cls })),
    }));
  }

  handle(ws, m) {
    const seat = ws.seat, host = this.seats[0] === seat || !this.seats[0].ws;
    switch (m.t) {
      case 'cls': if (!this.game) { seat.cls = cleanCls(m.cls); this.lobby(); } break;
      case 'start': if (!this.game && host) this.start(); break;
      case 'in': this.game?.setInput(seat.pid, m); break;
      case 'cmd': if (m.c === 'watch') this.game?.watch(seat.pid, m.id); else this.game?.cmd(seat.pid, m); break;
      case 'again': if (this.game?.over) this.toLobby(); break;
      default: log.warn('ROOM', { room: this.code, event: 'unknown_message', type: String(m.t).slice(0, 20) });
    }
  }

  start() {
    this.seats.forEach((s, i) => { s.pid = i; });
    const slots = this.seats.map((s) => ({ name: s.name, cls: s.cls, bot: !s.ws }));
    const cs = Object.keys(CLASSES);
    while (slots.length < RULES.maxPlayers) slots.push({ name: BOT_NAMES[slots.length], cls: cs[slots.length % 3], bot: true });
    this.game = new Game(slots, { difficulty: this.diff });
    log.info('ROOM', { room: this.code, event: 'start', humans: this.online().length, bots: slots.filter((s) => s.bot).length, seed: this.game.seed });
    for (const s of this.seats) this.sendStart(s);
    let last = performance.now(), acc = 0;
    this.timer = setInterval(() => {
      const now = performance.now();
      acc = Math.min(0.25, acc + (now - last) / 1000); last = now;
      try {
        let ran = false;
        while (acc >= TICK) { this.game.step(TICK); acc -= TICK; ran = true; if (this.game.tick % 2 === 0) this.broadcast(); }
        if (ran && !this.online().length && Date.now() - this.emptyAt > 60000) this.close('abandoned');
      } catch (e) {
        log.error('ROOM', { room: this.code, event: 'tick_failed', tick: this.game.tick, seed: this.game.seed, error: e.stack, next: '시드로 재현 후 sim.js 확인' });
        for (const s of this.seats) this.send(s, { t: 'err', m: '게임 서버 오류로 방이 종료되었습니다' });
        this.close('error');
      }
    }, 1000 / 60);
  }
  sendStart(s) { this.game.players[s.pid].dirty = true; s.full = true; this.send(s, { t: 'start', seed: this.game.seed, you: s.pid, token: s.token, code: this.code, multi: true }); }
  broadcast() {
    for (const s of this.seats) if (s.ws) { if (s.ws.bufferedAmount > 262144) continue; this.send(s, this.game.snapshot(s.pid, s.full)); s.full = false; }
    this.game.flushEvents();
  }
  toLobby() {
    clearInterval(this.timer); this.game = null; this.seats = this.online();
    log.info('ROOM', { room: this.code, event: 'rematch_lobby', seats: this.seats.length });
    this.lobby();
  }
  close(reason) {
    clearInterval(this.timer); this.game = null;
    for (const s of this.seats) if (s.ws) { s.ws.room = s.ws.seat = null; }
    log.info('ROOM', { room: this.code, event: 'close', reason });
    this.onClose(this.code);
  }
}
