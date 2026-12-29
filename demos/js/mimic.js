// VERSION: v0.1.0 — 2026-12-29 — 상자 하나는 괴물 규칙 (AI 는 거짓말을 한다)
import { MIMIC } from './config.js';
import { makeRng, between, shuffle, pickOne } from './rng.js';
import { log } from './log.js';

const BOTS = [
  { name: '정직한 철수', lie: 0.1, nerve: 3 },
  { name: '능청 영희', lie: 0.5, nerve: 4 },
  { name: '사기꾼 민수', lie: 0.85, nerve: 2 },
];

export class Mimic {
  constructor(seed, opts = {}, cfg = MIMIC) {
    this.cfg = cfg;
    this.R = makeRng(seed);
    this.events = [];
    this.over = false;
    const kinds = shuffle(this.R, Array.from({ length: cfg.boxes }, (_, i) =>
      i < cfg.mimics ? 'mimic' : i < cfg.mimics + cfg.golds ? 'gold' : 'coin'));
    this.boxes = kinds.map(kind => ({ kind, open: false, coins: kind === 'coin' ? Math.round(between(this.R, cfg.coins)) : kind === 'gold' ? cfg.goldCoins : 0 }));
    this.players = [{ name: '나', me: true }, ...BOTS].map(p => ({ ...p, pot: 0, bank: 0, out: false, banked: false, knows: {}, opened: 0, lies: 0, truths: 0 }));
    // 각자 상자 하나(확장 구매 시 나는 둘)의 정체만 안다
    const order = shuffle(this.R, this.boxes.map((_, i) => i));
    let n = 0;
    this.players.forEach(p => {
      const count = p.me && opts.peek ? 2 : 1;
      for (let k = 0; k < count; k++) { const i = order[n++]; p.knows[i] = this.boxes[i].kind; }
    });
    this.claims = [];
    this.revive = !!opts.revive;
    this.turn = 0;
    this.timer = cfg.turnSec;
    log.info('INIT', { game: 'mimic', seed, mimics: cfg.mimics, boxes: cfg.boxes, peek: !!opts.peek, revive: this.revive });
    for (let i = 1; i < this.players.length; i++) this.botClaim(i);
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  get me() { return this.players[0]; }
  get current() { return this.players[this.turn]; }

  claim(pi, box, safe) {
    const p = this.players[pi];
    this.claims.push({ by: pi, box, safe, checked: false });
    this.emit('claim', { name: p.name, box, safe });
    log.info('CLAIM', { who: p.name, box: box + 1, says: safe ? 'safe' : 'mimic' });
  }

  botClaim(pi) {
    const p = this.players[pi];
    const box = +Object.keys(p.knows)[0];
    const safe = p.knows[box] !== 'mimic';
    this.claim(pi, box, this.R() < p.lie ? !safe : safe);
  }

  // AI 가 보는 정보: 자기가 아는 상자 + 남의 말 + 들통난 거짓말. 상자 속은 보지 않는다.
  risk(pi, box) {
    const p = this.players[pi];
    if (p.knows[box]) return p.knows[box] === 'mimic' ? 1 : 0;
    const closed = this.boxes.filter(b => !b.open).length;
    const found = this.boxes.filter(b => b.open && b.kind === 'mimic').length;
    let r = (this.cfg.mimics - found) / Math.max(1, closed);
    for (const c of this.claims) {
      if (c.box !== box || c.by === pi) continue;
      const s = this.players[c.by];
      const trust = (s.truths + 1) / (s.truths + s.lies + 2);
      r += (c.safe ? -1 : 1) * (trust - 0.5) * 0.5 + (c.safe ? -0.05 : 0.1);
    }
    return Math.max(0, Math.min(1, r));
  }

  act(cmd, box) {
    if (this.over || this.turn !== 0 || this.me.out || this.me.banked) return false;
    if (cmd === 'open') { if (!this.boxes[box] || this.boxes[box].open) return false; this.open(box); }
    else if (cmd === 'bank') this.bankNow(this.me);
    else return false;
    this.next();
    return true;
  }

  // 차례를 쓰지 않는 발언 (한 판에 상자마다 한 번)
  say(box, safe) {
    if (this.over || !this.boxes[box] || this.boxes[box].open || this.claims.some(c => c.by === 0 && c.box === box)) return false;
    this.claim(0, box, safe);
    return true;
  }

  open(i) {
    const p = this.current, b = this.boxes[i], c = this.cfg;
    b.open = true; p.opened++;
    for (const cl of this.claims) {
      if (cl.box !== i || cl.checked) continue;
      cl.checked = true;
      const truth = cl.safe === (b.kind !== 'mimic');
      this.players[cl.by][truth ? 'truths' : 'lies']++;
      if (!truth) this.emit('busted', { name: this.players[cl.by].name, box: i });
    }
    if (b.kind !== 'mimic') {
      p.pot += b.coins;
      this.emit(b.kind, { name: p.name, me: !!p.me, box: i, coins: b.coins });
    } else if (this.R() < c.tameChance) {
      p.pot += c.tameCoins;
      this.emit('tame', { name: p.name, me: !!p.me, box: i, coins: c.tameCoins });
    } else if (p.me && this.revive) {
      this.revive = false;
      this.emit('revived', { box: i });
    } else {
      const lost = p.pot; p.pot = 0; p.out = true;
      this.emit('eaten', { name: p.name, me: !!p.me, box: i, lost });
    }
    log.info('OPEN', { who: p.name, box: i + 1, kind: b.kind, pot: p.pot, out: p.out });
  }

  bankNow(p) {
    p.bank = p.pot; p.pot = 0; p.banked = true;
    this.emit('bank', { name: p.name, coins: p.bank });
    log.info('DECIDE', { who: p.name, action: 'bank', coins: p.bank });
  }

  botTurn() {
    const pi = this.turn, p = this.players[pi];
    const closed = this.boxes.map((_, i) => i).filter(i => !this.boxes[i].open);
    const risks = closed.map(i => this.risk(pi, i));
    const low = Math.min(...risks);
    const box = pickOne(this.R, closed.filter((_, k) => risks[k] <= low + 0.02));
    if (p.opened >= p.nerve || (p.pot > 0 && low > 0.34)) this.bankNow(p);
    else this.open(box);
    this.next();
  }

  next() {
    const active = p => !p.out && !p.banked;
    if (!active(this.me) || this.boxes.every(b => b.open)) return this.finish();
    do this.turn = (this.turn + 1) % this.players.length; while (!active(this.current));
    this.timer = this.turn === 0 ? this.cfg.turnSec : this.cfg.aiSec;
  }

  step(dt) {
    if (this.over || (this.timer -= dt) > 0) return;
    if (this.turn !== 0) return this.botTurn();
    const closed = this.boxes.map((_, i) => i).filter(i => !this.boxes[i].open);
    const i = pickOne(this.R, closed);
    this.emit('timeout', { box: i });
    this.act('open', i);
  }

  // 내가 빠지면 남은 AI 는 지금 가진 돈으로 철수한 것으로 보고 순위를 정한다
  finish() {
    if (this.over) return;
    this.over = true;
    for (const p of this.players) if (!p.out && !p.banked) this.bankNow(p);
    const score = this.me.bank;
    this.result = { ok: !this.me.out && score > 0, eaten: this.me.out, score, rank: 1 + this.players.filter(p => p.bank > score).length };
    this.emit(this.result.ok ? 'win' : 'lose');
    log.info('RESULT', { game: 'mimic', ok: this.result.ok, score, rank: this.result.rank });
  }
}
