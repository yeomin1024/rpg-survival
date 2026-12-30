// VERSION: v8.2.0 — 2026-12-30 — 방마다 본체 모양(네모·배)
// 방 하나 = 로비 + 끝나지 않는 세계 하나. 진행 중에도 AI 자리로 참가할 수 있다. 빈자리는 AI가 채우고, 끊긴 유저는 토큰으로 복귀할 수 있다.
import { randomBytes } from 'node:crypto';
import { Game } from '../public/shared/sim.js';
import { BOT_NAMES, CLASSES, RULES, TICK } from '../public/shared/data.js';
import { log } from '../public/shared/log.js';

const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10) || '모험가';
const cleanCls = (c) => (Object.hasOwn(CLASSES, c) ? c : 'warrior');

export class Room {
  constructor(code, diff, onClose, hull) {
    this.hull = hull === 'ship' ? 'ship' : 'land';                     // 방을 만든 사람의 판을 따른다
    this.code = code; this.diff = ['easy', 'normal', 'hard'].includes(diff) ? diff : 'normal';
    this.onClose = onClose; this.seats = []; this.game = null; this.timer = null; this.emptyAt = 0;
  }
  send(seat, m) { if (seat.ws?.readyState === 1) seat.ws.send(JSON.stringify(m)); }
  online() { return this.seats.filter((s) => s.ws); }

  join(ws, name, cls) {
    if (!this.game && this.seats.length >= RULES.maxPlayers) return '방이 가득 찼습니다';
    const seat = { ws, name: cleanName(name), cls: cleanCls(cls), token: randomBytes(12).toString('hex') };
    if (this.game) {                                                     // AI가 맡은 자리를 레벨 1부터 이어받는다
      const p = this.game.players.find((q) => q.bot && !this.seats.some((s) => s.pid === q.id && s.token)); if (!p) return '방이 가득 찼습니다';
      this.seats = this.seats.filter((s) => s.pid !== p.id); seat.pid = p.id; this.seats.push(seat); this.bind(ws, seat);
      this.game.respawn(p.id, { name: seat.name, cls: seat.cls, bot: false, force: true }); this.game.msg(null, `${seat.name} 참가`, 'info');
      log.info('ROOM', { room: this.code, event: 'join_running', player: seat.name, cls: seat.cls, slot: p.id }); this.sendStart(seat); return null;
    }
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
      case 'cmd': if (m.c === 'watch') this.game?.watch(seat.pid, m.id); else if (m.c === 'respawn') this.game?.respawn(seat.pid); else this.game?.cmd(seat.pid, m); break;
      default: log.warn('ROOM', { room: this.code, event: 'unknown_message', type: String(m.t).slice(0, 20) });
    }
  }

  start() {
    this.seats.forEach((s, i) => { s.pid = i; });
    const slots = this.seats.map((s) => ({ name: s.name, cls: s.cls, bot: !s.ws }));
    const cs = Object.keys(CLASSES);
    while (slots.length < RULES.maxPlayers) slots.push({ name: BOT_NAMES[slots.length], cls: cs[slots.length % 3], bot: true });
    this.game = new Game(slots, { difficulty: this.diff, hull: this.hull });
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
  close(reason) {
    clearInterval(this.timer); this.game = null;
    for (const s of this.seats) if (s.ws) { s.ws.room = s.ws.seat = null; }
    log.info('ROOM', { room: this.code, event: 'close', reason });
    this.onClose(this.code);
  }
}
