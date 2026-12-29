// VERSION: v0.1.0 — 2026-12-29 — 무너지는 금광 규칙 (화면과 분리)
import { MINE } from './config.js';
import { makeRng, between } from './rng.js';
import { log } from './log.js';

const NAMES = ['철수', '영희', '민수', '지우', '하늘', '보라', '태양'];

export class GoldMine {
  constructor(seed, opts = {}, cfg = MINE) {
    this.cfg = cfg;
    this.R = makeRng(seed);
    this.events = [];
    this.t = 0;
    this.instab = 0;
    this.limit = between(this.R, cfg.limit);                     // 숨은 값
    this.bias = between(this.R, [-cfg.cueNoise, cfg.cueNoise]);  // 징조 오차
    this.collapse = null;                                        // 붕괴 후 남은 초
    this.over = false;
    this.revive = !!opts.revive;
    this.cap = cfg.bag + (opts.bigBag ? cfg.bagUp : 0);
    this.me = { name: '나', depth: 1, move: null, moveT: 0, cool: 0, bag: [], done: null };
    this.bots = NAMES.slice(0, cfg.miners).map(name => ({
      name, depth: 1, loot: 0, done: null, leaving: false, moveT: 0, digT: this.R(),
      nerve: between(this.R, [0.45, 1.0]),   // 이 징조까지 버틴다
      reach: 1 + Math.floor(this.R() * cfg.maxDepth),
    }));
    log.info('INIT', { game: 'goldmine', seed, limit: +this.limit.toFixed(1), bias: +this.bias.toFixed(2), bag: this.cap, revive: this.revive });
  }

  get value() { return this.me.bag.reduce((s, o) => s + o.v, 0); }

  // 플레이어와 AI 가 볼 수 있는 유일한 위험 정보 (정확한 한계값은 모른다)
  get cue() {
    if (this.collapse !== null) return 4;
    const r = this.instab / this.limit + this.bias;
    return r >= 0.85 ? 3 : r >= 0.65 ? 2 : r >= 0.4 ? 1 : 0;
  }
  get danger() { return Math.max(0, Math.min(1, this.instab / this.limit + this.bias)); }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  act(cmd) {
    const m = this.me, c = this.cfg;
    if (this.over || m.done || m.move) return false;
    if (cmd === 'dig') {
      if (m.cool > 0) return false;
      m.cool = c.digSec;
      this.dig();
    } else if (cmd === 'down') {
      if (m.depth >= c.maxDepth) return false;
      m.move = 'down'; m.moveT = c.downSec;
    } else if (cmd === 'out') {
      m.move = 'out'; m.moveT = c.upSec * m.depth;
      log.info('DECIDE', { who: '나', action: 'escape', depth: m.depth, value: this.value, cue: this.cue });
    } else return false;
    return true;
  }

  dig() {
    const m = this.me, c = this.cfg;
    const gem = this.R() < c.gemChance + c.gemPerDepth * (m.depth - 1);
    const v = Math.round(c.ore[m.depth - 1] * between(this.R, [0.7, 1.3]) * (gem ? c.gemMult : 1));
    this.instab += c.ratePerDig;
    m.bag.push({ v, gem });
    let dropped = 0;
    if (m.bag.length > this.cap) {             // 가득 차면 가장 싼 것을 버린다
      let lo = 0;
      for (let i = 1; i < m.bag.length; i++) if (m.bag[i].v < m.bag[lo].v) lo = i;
      dropped = m.bag.splice(lo, 1)[0].v;
    }
    this.emit(gem ? 'gem' : 'ore', { v });
    if (gem) log.info('LUCK', { game: 'goldmine', depth: m.depth, value: v });
    else log.debug('DIG', { depth: m.depth, value: v, dropped });
  }

  step(dt) {
    if (this.over) return;
    const c = this.cfg, m = this.me;
    this.t += dt;
    const before = this.cue;
    const deepest = Math.max(m.done ? 1 : m.depth, 1);
    this.instab += dt * c.ratePerSec * (1 + c.ratePerDepth * (deepest - 1));
    if (this.collapse === null && this.instab >= this.limit) {
      this.collapse = c.collapseSec;
      this.emit('collapse');
      log.info('COLLAPSE', { game: 'goldmine', t: +this.t.toFixed(1), value: this.value, depth: m.depth });
    } else if (this.cue !== before) this.emit('cue', { level: this.cue });
    if (this.collapse !== null) this.collapse -= dt;

    m.cool = Math.max(0, m.cool - dt);
    if (m.move && !m.done) {
      m.moveT -= dt;
      if (m.moveT <= 0) {
        if (m.move === 'down') m.depth++;
        else this.finish(true);
        m.move = null;
      }
    }
    for (const b of this.bots) this.stepBot(b, dt);
    if (this.collapse !== null && this.collapse <= 0) this.bury();
  }

  stepBot(b, dt) {
    if (b.done) return;
    const c = this.cfg;
    if (!b.leaving && (this.collapse !== null || this.danger >= b.nerve)) {
      b.leaving = true; b.moveT = c.upSec * b.depth;
      this.emit('flee', { name: b.name });
      log.info('DECIDE', { who: b.name, action: 'escape', depth: b.depth, loot: b.loot, cue: this.cue });
    }
    if (b.leaving) {
      b.moveT -= dt;
      if (b.moveT <= 0) { b.done = 'out'; this.emit('botOut', { name: b.name, loot: b.loot }); }
      return;
    }
    b.digT -= dt;
    if (b.digT <= 0) {
      b.digT = 0.9;
      if (b.depth < b.reach && this.R() < 0.2) b.depth++;
      else b.loot += Math.round(c.ore[b.depth - 1] * between(this.R, [0.7, 1.3]));
    }
  }

  bury() {
    for (const b of this.bots) if (!b.done) b.done = 'lost';
    if (!this.me.done) {
      if (this.revive) { this.revive = false; this.emit('revived'); this.finish(true); }
      else this.finish(false);
    }
  }

  // 내 결과가 정해지면 판이 끝난다
  finish(ok) {
    const score = ok ? this.value : 0;
    this.me.done = ok ? 'out' : 'lost';
    this.over = true;
    this.result = { ok, score, lost: ok ? 0 : this.value, rank: 1 + this.bots.filter(b => b.done !== 'lost' && b.loot > score).length };
    this.emit(ok ? 'win' : 'lose');
    log.info('RESULT', { game: 'goldmine', ok, score, lost: this.result.lost, t: +this.t.toFixed(1) });
  }
}
