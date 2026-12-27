import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import type { FoeAct } from '../config/enemies';
import { ITEMS, type ItemId } from '../config/items';
import { BUFFS, techsOf, type BuffId, type MoveDef } from '../config/moves';
import { CHECK } from '../config/check';
import { TEXT } from '../config/dialogue';
import { STANCES } from '../config/stance';
import { bladeOf, timeOf } from '../config/swings';
import { PLAYER } from '../config/tuning';
import { AILMENT, BOOST, BREAK, CROWD, GUARD, REACT, WEIGHT, ZEAL } from '../config/turns';
import { dirTo } from '../core/math';
import type { Player } from '../player/player';
import { Director, SHOTS } from '../render/director';
import { Bolts } from './bolts';
import type { Foe } from './foe';
import { foeTurn } from './foeturn';
import { performMove, performSpecial, recite } from './heroturn';
import { forecast, nextTurn, spend, type Turn } from './order';

/** 手番の進行。1回進むごとに、戦いの時計が1コマ進む */
export type Script = Generator<void, void, void>;
export type Command =
  { kind: 'attack' | 'guard' | 'special' | 'flee' } | { kind: 'tech'; m: MoveDef } | { kind: 'item'; id: ItemId };
/** command 命令待ち、attack 主人公が攻撃中、defend 敵が攻撃中、watch その間 */
export type Phase = 'command' | 'attack' | 'defend' | 'watch';
/** 敵の1撃への反応 */
export type React = 'parry' | 'dodge' | 'hurt';

/** ターン制の戦い：行動順、命令、カメラをまとめて進める */
export class Fight {
  readonly director = new Director();
  readonly bolts = new Bolts();
  readonly p: Player;
  /** 戦いの時計。止め絵の間は止まり、スローの間はゆっくり進む */ clock = 0;
  dt = 0;
  phase: Phase = 'watch';
  /** 狙っている相手 */ target: Foe;
  /** 手番の相手 */ actor: Foe | null = null;
  /** 主人公が打っている相手。この間、相手は元の位置へ戻らない */ private engaged = new Set<Foe>();
  /** 構えと、残りの手番 */ readonly buffs: Partial<Record<BuffId, number>> = {};
  /** 防御を選んだ */ guarding = false;
  /** 見切り・受け流しの後で、次の攻撃が必ず会心になる */ opened = false;
  /** 道具を1つ減らす。無ければ false */ onItem: (id: ItemId) => boolean = () => false;
  /** 経過した主人公の手番 */ rounds = 0;
  /** 背後へ回っている。相手はまだ気づかず、振り向かない */ lurking = false;
  /** 締めを待って宙に残る、斬り跡 */ readonly sealed: (() => void)[] = [];
  private sealT = 0;
  /** 逃げられる戦いか */ canFlee = false;
  private turns: Turn[] = [];
  private who = new Map<Foe, number>();
  private keys = 1;
  private script: Script | null = null;
  private jobs: { at: number; run: () => void }[] = [];
  private cmd: Command | null = null;
  onFlee = () => {};

  constructor(readonly w: World) {
    this.p = w.player;
    this.target = w.foes[0];
    w.scene.add(this.bolts.group);
    this.turns.push({ key: 0, pace: 1, wait: 0.3 });
    this.enlist();
    this.director.zoom = STANCES[this.p.styleId].cam;
    this.p.gauge = Math.max(this.p.gauge, ZEAL.start + (this.p.has('zeal1') ? BOOST.start : 0));
  }
  /** 行動順に、加わった相手を足す */
  private enlist() {
    for (const f of this.w.foes)
      if (!this.who.has(f)) {
        this.who.set(f, this.keys);
        this.turns.push({ key: this.keys, pace: 1, wait: 0.55 + this.keys * 0.13 + Math.random() * 0.2 });
        this.keys++;
      }
  }
  foeOf(key: number) {
    return [...this.who].find(([, k]) => k === key)?.[0] ?? null;
  }
  /** 速さを今の状態に合わせ、倒れた相手を順番から外す */
  private refresh() {
    this.enlist();
    const live = this.w.living,
      crowd = CROWD[Math.min(live.length, CROWD.length) - 1] ?? 1;
    this.turns = this.turns.filter((t) => !t.key || this.foeOf(t.key)?.alive);
    for (const t of this.turns) {
      const f = t.key ? this.foeOf(t.key)! : null;
      t.pace = f
        ? (f.pace * crowd) / (f.chillN ? AILMENT.slow : 1)
        : (this.p.arm.speed * this.p.nimble * (1 + this.p.traits.swift) * (this.p.flowing ? 1.12 : 1)) /
          (this.buffs.haste ? BUFFS.haste.value : 1);
    }
    if (!this.target.alive && live.length) this.target = this.nearest();
  }
  private nearest() {
    const p = this.p;
    return this.w.living.reduce((a, b) =>
      Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a,
    );
  }
  /** この先の順番。null は主人公 */
  order(n: number): (Foe | null)[] {
    const L = this.turns.map((q) => ({ ...q })),
      now =
        this.phase === 'command'
          ? L.find((q) => !q.key)
          : this.actor && L.find((q) => this.foeOf(q.key) === this.actor);
    // 手番の途中なら、その者を先頭に見せる
    if (now) now.wait = -1e-6;
    return forecast(L, n).map((k) => (k ? this.foeOf(k) : null));
  }
  striking(f: Foe) {
    return this.engaged.has(f);
  }
  engage(L: Foe[]) {
    this.engaged = new Set(L);
  }

  // --- 入力 ---
  /** 命令を選んだ。できないことなら理由を返す */
  choose(c: Command): string {
    if (this.phase !== 'command' || this.cmd) return 'いまは選べない';
    const no = this.blocked(c);
    if (no) {
      audio.sfx('guard');
      return no;
    }
    this.cmd = c;
    audio.sfx('ui');
    return '';
  }
  blocked(c: Command): string {
    const p = this.p;
    if (c.kind === 'tech' && !this.w.practice && p.gauge < this.cost(c.m)) return 'やる気が足りない';
    if (c.kind === 'special' && (p.gauge < PLAYER.gaugeMax || this.w.practice)) return 'やる気が最大になると使える';
    if (c.kind === 'flee' && !this.canFlee) return 'この相手からは逃げられない';
    return '';
  }
  cost(m: MoveDef) {
    const { p } = this;
    return Math.round((m.cost * p.thrift * (p.has('zeal4') ? BOOST.thrift : 1)) / p.arm.skill);
  }
  get techs() {
    return techsOf(this.p.styleId, this.p.arm.rank);
  }
  get attack() {
    return this.p.style.attack;
  }
  /** 狙う相手を替える。null は次の相手 */
  aim(f: Foe | null) {
    if (this.phase !== 'command') return;
    const L = this.w.living;
    f ??= L[(L.indexOf(this.target) + 1) % L.length];
    if (!f?.alive || f === this.target) return;
    this.target = f;
    this.director.play(SHOTS.think, this.p, f);
    audio.sfx('ui');
  }

  // --- 進行 ---
  update(dt: number) {
    if (dt <= 0) return;
    this.dt = dt;
    if (CHECK.now === 'loop' && !this.p.isDown) {
      this.repeat(dt);
      return;
    }
    this.clock += dt;
    if ((this.sealT -= dt) <= 0) {
      this.sealT = 0.08;
      for (const draw of this.sealed) draw();
    }
    const now = this.jobs.filter((j) => j.at <= this.clock);
    if (now.length) {
      this.jobs = this.jobs.filter((j) => j.at > this.clock);
      for (const j of now) j.run();
    }
    if (!this.p.isDown && !this.over) this.script ??= this.run();
    if (this.script?.next().done) this.script = null;
    if (!this.script && !this.p.isDown) this.p.model.pose(this.p.stance, this.w.time, 12);
    this.bolts.update(dt);
  }
  private loopT = 0;
  /** 確認用：いまの武器の攻撃と技を、1撃ずつ2回くり返して見せる。戦いは進めない */
  private repeat(dt: number) {
    const p = this.p,
      refs = [this.attack, ...this.p.style.techs].flatMap((m) => m.hits),
      len = (i: number) => {
        const q = timeOf(bladeOf(refs[i]));
        return q.lead + q.tail;
      };
    this.loopT += dt;
    let t = this.loopT,
      i = 0;
    while (t >= len(i) * 2) {
      t -= len(i) * 2;
      if (++i < refs.length) continue;
      this.loopT = t;
      i = 0;
    }
    const b = bladeOf(refs[i]),
      q = timeOf(b),
      s = (t % len(i)) - q.lead;
    p.strike(refs[i], b, s, q.read(s), q);
  }
  /** 命令待ちではなく、誰かが動いている */
  get busyTurn() {
    return this.phase !== 'command';
  }
  /** まだ動きの途中 */
  get busy() {
    return !!this.script || this.jobs.length > 0;
  }
  /** 決着がついた。残りの演出だけを進める */
  get over() {
    return !this.w.living.length;
  }
  /** いま唱えている詠唱の番号 */ verse = -1;
  later(sec: number, run: () => void) {
    if (sec <= 0) run();
    else this.jobs.push({ at: this.clock + sec, run });
  }
  *wait(sec: number, each?: (k: number) => void): Script {
    const t0 = this.clock;
    while (this.clock < t0 + sec) {
      yield;
      each?.(Math.min(1, (this.clock - t0) / sec));
    }
  }
  private *run(): Script {
    this.refresh();
    const t = nextTurn(this.turns),
      f = t.key ? this.foeOf(t.key) : null;
    if (!f) {
      yield* this.heroTurn(t);
      return;
    }
    this.actor = f;
    const v = f.smoulder();
    if (v) this.w.events.popup(String(Math.round(v)), f.x, f.isBoss ? 3 : 2.3, f.z, 'dmg');
    if (this.w.practice === 'calm') {
      yield* this.wait(0.2);
      spend(t);
    } else if (f.broken) {
      // 崩れた相手は、この手番を立て直しに使う
      this.phase = 'watch';
      this.director.play(SHOTS.foe, this.p, f);
      this.w.events.popup('立て直している', f.x, f.model.height + 0.5, f.z, 'say');
      yield* this.wait(0.75);
      f.recover();
      spend(t, BREAK.wait);
    } else {
      yield* foeTurn(this, f);
      spend(t);
    }
    this.phase = 'watch';
    this.actor = this.move = null;
  }

  private *heroTurn(turn: Turn): Script {
    const { p, w } = this;
    this.guarding = false;
    this.rounds++;
    for (const k of Object.keys(this.buffs) as BuffId[]) if (--this.buffs[k]! <= 0) delete this.buffs[k];
    p.addGauge(ZEAL.turn);
    // 霊泉の魔晶石
    const well = Math.min(p.maxHp - p.hp, p.maxHp * p.traits.regen);
    if (well >= 1) {
      p.heal(well);
      w.events.popup(`+${Math.round(well)}`, p.x, 2.4, p.z, 'item');
    }
    this.cmd = null;
    this.phase = 'command';
    w.events.myTurn();
    this.director.play(SHOTS.think, p, this.target, 1, this.director.on ? 0.55 : 0);
    while (!this.cmd) {
      if (!this.target.alive) {
        if (!w.living.length) return;
        this.target = this.nearest();
        this.director.play(SHOTS.think, p, this.target);
      }
      p.face(dirTo(p.x, p.z, this.target.x, this.target.z), 8 * this.dt);
      p.model.pose(p.stance, w.time, 14);
      yield;
    }
    const c = this.cmd as Command,
      f = this.target;
    this.phase = 'watch';
    p.vivid = c.kind === 'tech' || c.kind === 'special';
    let weight: number = WEIGHT.attack;
    if (c.kind === 'attack') {
      w.events.tutorial('command');
      yield* performMove(this, this.attack, f, false);
    } else if (c.kind === 'tech') {
      weight = WEIGHT.tech;
      const cost = w.practice ? 0 : this.cost(c.m),
        alive = w.living.length;
      p.gauge = Math.max(0, p.gauge - cost);
      w.events.tutorial('skill');
      if (c.m.buff) yield* this.raise(c.m.buff);
      else yield* performMove(this, c.m, f, true);
      if (w.living.length < alive && p.has('zeal5')) {
        p.addGauge(cost * BOOST.refund);
        w.events.popup(TEXT.refund, p.x, 2.6, p.z, 'perfect');
      }
    } else if (c.kind === 'item') {
      weight = WEIGHT.item;
      yield* this.consume(c.id);
    } else if (c.kind === 'special') {
      weight = WEIGHT.special;
      yield* performSpecial(this, f);
    } else if (c.kind === 'guard') {
      weight = WEIGHT.guard;
      this.guarding = true;
      w.events.tutorial('guard');
      p.addGauge(ZEAL.guard * p.arm.gauge);
      p.heal(p.maxHp * GUARD.heal);
      w.fx.ring(p.x, p.z, 2, 0x9ad0ff, 0.5);
      w.events.popup('守りを固めた', p.x, 2.5, p.z, 'word');
      audio.sfx('guard');
      yield* this.wait(0.55, () => p.model.pose('parry', 0.2, 16));
    } else {
      this.onFlee();
      yield* this.wait(9);
      return;
    }
    this.phase = 'watch';
    this.engage([]);
    if (w.living.length && w.cat.offer(this.target.alive ? this.target : this.nearest())) {
      this.director.play(SHOTS.after, p, this.target);
      while (w.cat.busy) {
        p.model.pose(p.stance, w.time, 14);
        yield;
      }
    }
    // 双星の魔晶石：間を空けずに、もう一度動く
    if (w.living.length && Math.random() < p.traits.again) {
      weight = 0;
      w.events.popup(TEXT.again, p.x, 2.7, p.z, 'perfect');
    }
    spend(turn, weight);
  }
  /** 道具を使う。取り出して、口へ運ぶか手当てする */
  private *consume(id: ItemId): Script {
    const { p, w } = this,
      d = ITEMS[id];
    if (!this.onItem(id)) return;
    w.events.move(d.name, true);
    this.director.play(SHOTS.parry, p, this.target);
    yield* this.wait(0.34, () => p.model.pose('grab', w.time, 12));
    p.restore(d.heal, d.zeal);
    yield* this.wait(0.5, () => p.model.pose('cheer', w.time, 14));
  }
  /** 構え・加速・旋輪の陣 */
  private *raise(id: BuffId): Script {
    const { p, w } = this;
    this.buffs[id] = BUFFS[id].turns + 1;
    recite(this);
    this.director.play(SHOTS.parry, p, this.target);
    audio.sfx('charge');
    w.fx.blaze.circle(p.x, 0, p.z, 1.9, p.element, 1.1, 2);
    yield* this.wait(0.3, () => p.model.pose('cheer', w.time, 16));
    audio.sfx('perfect');
    w.fx.blaze.pillar(p.x, p.z, 0.9, 4, p.element, 0.8);
    w.fx.punch(0.3);
    w.events.popup(BUFFS[id].name, p.x, 2.6, p.z, 'word');
    yield* this.wait(0.6, () => p.model.pose('cheer', w.time, 16));
  }

  /** 体勢が崩れた瞬間 */
  onBreak(f: Foe) {
    const { fx, events } = this.w;
    events.popup(TEXT.broke, f.x, f.model.height + 0.9, f.z, 'perfect');
    fx.blaze.dome(f.x, 1.1, f.z, 1.9 * Math.max(1, f.radius * 1.4), this.p.hue, 0.4);
    fx.shock(f.x, 1.1, f.z);
    fx.slow(0.3, 0.35);
    fx.punch(0.5);
    audio.sfx('break');
    audio.say(f.voice, 'hurt');
  }
  /** 次の番を遅らせる */
  delay(part: number) {
    const t = this.turns.find((q) => !q.key);
    if (t) t.wait += part;
  }
  /** 敵が出している技 */ move: FoeAct | null = null;
  announce(a: FoeAct, f: Foe) {
    this.move = a;
    this.w.events.act(f.name, a.name, !!a.heavy);
  }

  /** 敵の1撃に、自動でどう反応するか。大技は受け流せない */
  react(a: FoeAct): React {
    const of = (q: { base: number; guard: number }) => q.base * this.p.nimble + (this.guarding ? q.guard : 0),
      r = Math.random(),
      parry = a.heavy ? 0 : of(REACT.parry);
    return r < parry ? 'parry' : r < parry + of(REACT.dodge) ? 'dodge' : 'hurt';
  }
  /** カメラのすぐ前に割り込んだ、関係のない相手を隠す */
  clearView(x: number, z: number) {
    const far = (f: Foe) => Math.hypot(f.x - x, f.z - z),
      star = this.actor ?? this.target,
      close = this.phase === 'command' ? 0 : Math.min(far(star), Math.hypot(this.p.x - x, this.p.z - z) + 1.5) * 0.8;
    this.w.stage.clear = 2.8;
    for (const f of this.w.foes)
      f.model.group.visible =
        f === star ||
        f.state === 'leave' ||
        (this.engaged.has(f) && far(f) > 1.5 + f.radius) ||
        far(f) > Math.max(1.9 + f.radius, close);
  }
  end() {
    this.director.stop();
    this.bolts.clear();
    this.bolts.group.removeFromParent();
    this.jobs = [];
    this.script = null;
    for (const f of this.w.foes) f.model.group.visible = true;
  }
}
