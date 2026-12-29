// VERSION: v0.1.0 — 2026-12-29 — 30초 뒤 지구 멸망 규칙
import { DOOM } from './config.js';
import { makeRng, between, pickOne } from './rng.js';
import { log } from './log.js';

export const ITEMS = {
  tube: ['🛟', '튜브'], lantern: ['🔦', '손전등'], helmet: ['⛑️', '안전모'], shovel: ['⛏️', '삽'],
  blanket: ['🧣', '담요'], heater: ['🔥', '난로'], bat: ['🏏', '방망이'], food: ['🥫', '통조림'],
  battery: ['🔋', '배터리'], duck: ['🦆', '고무오리'],
};
export const DISASTERS = {
  flood:  { icon: '🌊', name: '대홍수', need: ['tube', 'food'] },
  meteor: { icon: '☄️', name: '운석 충돌', need: ['helmet', 'shovel'] },
  frost:  { icon: '❄️', name: '대한파', need: ['blanket', 'heater'] },
  zombie: { icon: '🧟', name: '좀비 떼', need: ['bat', 'food'] },
  dark:   { icon: '🌑', name: '대정전', need: ['lantern', 'battery'] },
};
// 힌트 하나는 재난 두 가지를 가리킨다
export const HINTS = [
  { text: '📻 "하늘이 심상치 않습니다…"', of: ['meteor', 'frost'] },
  { text: '📻 "물가에서 떨어지세요…"', of: ['flood', 'frost'] },
  { text: '📻 "밤에 나가지 마세요…"', of: ['zombie', 'dark'] },
  { text: '📻 "식량을 확보하세요…"', of: ['flood', 'meteor'] },
  { text: '📻 "지진계가 요동칩니다…"', of: ['meteor', 'dark'] },
];
const NAMES = ['철수', '영희', '민수', '지우', '하늘', '보라', '태양', '구름'];

export class Doomsday {
  constructor(seed, opts = {}, cfg = DOOM) {
    this.cfg = cfg;
    this.R = makeRng(seed);
    this.events = [];
    this.left = cfg.seconds;
    this.over = false;
    this.hint = pickOne(this.R, HINTS);
    this.kind = pickOne(this.R, this.hint.of);
    this.duck = this.R() < cfg.duckChance;
    this.revealed = false;
    this.stock = Object.fromEntries(Object.keys(ITEMS).map(k => [k, k === 'duck' ? cfg.duckStock : cfg.stock]));
    this.revive = !!opts.revive;
    this.cap = cfg.bag;
    this.runSec = opts.shoes ? cfg.fastRunSec : cfg.runSec;
    this.me = { bag: [], grab: null, grabT: 0, run: null, seat: false };
    this.bots = NAMES.slice(0, cfg.survivors).map(name => ({
      name, delay: between(this.R, cfg.aiDelay), run: null, seat: false, grabT: 2 + this.R() * 4,
    }));
    this.seated = 0;
    log.info('INIT', { game: 'doomsday', seed, disaster: this.kind, duck: this.duck, bag: this.cap, revive: this.revive });
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  act(cmd, arg) {
    const m = this.me;
    if (this.over || m.run !== null || m.seat) return false;
    if (cmd === 'grab') {
      if (this.revealed || m.grab || m.bag.length >= this.cap || !this.stock[arg]) return false;
      m.grab = arg; m.grabT = this.cfg.grabSec;
    } else if (cmd === 'drop') {
      if (this.revealed || !(arg >= 0 && arg < m.bag.length)) return false;
      this.stock[m.bag.splice(arg, 1)[0]]++;
    } else if (cmd === 'bunker') {
      if (!this.revealed) return false;
      m.run = this.runSec; m.grab = null;
      log.info('DECIDE', { who: '나', action: 'bunker', left: +this.left.toFixed(1), bag: m.bag, seated: this.seated });
    } else return false;
    return true;
  }

  arrive(who, name) {
    who.run = null;
    if (this.seated >= this.cfg.seats) { this.emit('full', { name }); return; }
    who.seat = true; this.seated++;
    this.emit('seat', { name, seated: this.seated });
    log.info('BUNKER', { who: name, seated: this.seated, seats: this.cfg.seats });
  }

  step(dt) {
    if (this.over) return;
    const m = this.me;
    this.left = Math.max(0, this.left - dt);
    if (!this.revealed && this.left <= this.cfg.revealAt) {
      this.revealed = true;
      m.grab = null;
      this.emit('reveal', { kind: this.kind });
      log.info('REVEAL', { disaster: this.kind, need: DISASTERS[this.kind].need });
    }
    if (m.grab && (m.grabT -= dt) <= 0) {
      if (this.stock[m.grab] > 0) { this.stock[m.grab]--; m.bag.push(m.grab); this.emit('got', { item: m.grab }); }
      else this.emit('soldout', { item: m.grab });
      m.grab = null;
    }
    if (m.run !== null && (m.run -= dt) <= 0) this.arrive(m, '나');
    for (const b of this.bots) this.stepBot(b, dt);
    if (this.left <= 0) this.finish();
  }

  stepBot(b, dt) {
    if (b.seat) return;
    if (b.run !== null) { if ((b.run -= dt) <= 0) this.arrive(b, b.name); return; }
    if (this.revealed) {
      if (b.delay !== null && (b.delay -= dt) <= 0) { b.delay = null; b.run = this.cfg.runSec; this.emit('run', { name: b.name }); }
      return;
    }
    if ((b.grabT -= dt) <= 0) {
      b.grabT = 2.5 + this.R() * 3;
      // 힌트만 보고 고른다 (실제 재난을 미리 알지 못한다)
      const want = pickOne(this.R, this.hint.of.flatMap(k => DISASTERS[k].need));
      if (this.stock[want] > 0) this.stock[want]--;
    }
  }

  finish() {
    const m = this.me;
    const need = DISASTERS[this.kind].need;
    const hit = need.filter(i => m.bag.includes(i));
    const duck = this.duck && m.bag.includes('duck');
    let ok = m.seat || hit.length === need.length || duck;
    let revived = false;
    if (!ok && this.revive) { ok = revived = true; this.revive = false; }
    const score = ok ? (m.seat ? 100 : 200) + hit.length * 150 + (duck ? 500 : 0) : 0;
    this.over = true;
    this.result = { ok, score, hit, duck, seat: m.seat, revived };
    this.emit(ok ? 'win' : 'lose');
    log.info('RESULT', { game: 'doomsday', ok, score, seat: m.seat, matched: hit, duck, revived });
  }
}
