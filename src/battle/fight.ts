import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import type { FoeAct } from '../config/enemies';
import type { Spell } from '../life/orbs';
import { BUFFS, chainOf, techsOf, type BuffId, type MoveDef } from '../config/moves';
import { TEXT } from '../config/dialogue';
import { PLAYER } from '../config/tuning';
import { AILMENT, BREAK, CROWD, GUARD, JUDGE, WEIGHT, ZEAL } from '../config/turns';
import { dirTo } from '../core/math';
import type { Player } from '../player/player';
import { Director, SHOTS } from '../render/director';
import { Bolts } from './bolts';
import type { Foe } from './foe';
import { foeTurn } from './foeturn';
import { castMagic, performMoves, performSpecial } from './heroturn';
import { Judge, type Cue, type Press } from './judge';
import { forecast, nextTurn, spend, type Turn } from './order';

/** 手番の進行。1回進むごとに、戦いの時計が1コマ進む */
export type Script = Generator<void, void, void>;
export type Command =
  { kind: 'attack' | 'guard' | 'special' | 'flee' } | { kind: 'tech'; m: MoveDef } | { kind: 'magic'; s: Spell };
/** command 命令待ち、attack 攻撃のタイミング、defend 防御のタイミング、watch 見ているだけ */
export type Phase = 'command' | 'attack' | 'defend' | 'watch';
/** 画面に出す輪 */
export interface Ring {
  x: number;
  y: number;
  z: number;
  /** 1 から 0 へ縮み、0 で重なる */ k: number;
  cue: Cue;
}
/** 画面が映るまでの遅れ。見えた輪に合わせて押した時刻から引く */
const LAG = 0.018;

/** ターン制の戦い：行動順、命令、タイミングの判定、カメラをまとめて進める */
export class Fight {
  readonly judge = new Judge();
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
  /** 魔法の石ごとの、残りの手番 */ readonly cools = new Map<number, number>();
  /** 1戦の PERFECT の数 */ perfects = 0;
  /** 経過した主人公の手番 */ rounds = 0;
  /** 逃げられる戦いか */ canFlee = false;
  private turns: Turn[] = [];
  private who = new Map<Foe, number>();
  private keys = 1;
  private script: Script | null = null;
  private jobs: { at: number; run: () => void }[] = [];
  private cmd: Command | null = null;
  private late = new Map<Cue, (c: Cue) => void>();
  private frameAt = 0;
  private rate = 1;
  /** タイミングの補正（秒）。設定で変える */ shift = 0;
  onFlee = () => {};

  constructor(readonly w: World) {
    this.p = w.player;
    this.target = w.foes[0];
    w.scene.add(this.bolts.group);
    this.turns.push({ key: 0, pace: 1, wait: 0.3 });
    this.enlist();
    this.p.gauge = Math.max(this.p.gauge, ZEAL.start);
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
        : (this.p.arm.speed * this.p.nimble * (this.p.flowing ? 1.12 : 1)) / (this.buffs.haste ? BUFFS.haste.value : 1);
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
  /** 画面のコマと戦いの時計を結び付ける。now は画面の時刻（ミリ秒）、rate は進む速さ */
  mark(now: number, rate: number) {
    this.frameAt = now;
    this.rate = rate;
  }
  /** 押した。at は触れた瞬間の時刻（ミリ秒） */
  press(at: number, kind: Press = 'tap'): Cue | null {
    if (this.phase !== 'attack' && this.phase !== 'defend') return null;
    const off = Math.max(-0.12, Math.min(0.12, (at - this.frameAt) / 1000)) * this.rate,
      c = this.judge.press(
        this.clock + off - (LAG + this.shift) * this.rate,
        this.phase === 'defend' && kind === 'tap' ? 'dodge' : kind,
      );
    if (!c) return null;
    if (c.grade === 'perfect') this.perfects++;
    this.w.events.graded(c);
    this.late.get(c)?.(c);
    this.late.delete(c);
    if (c.kind === 'guard') this.onGuard(c);
    return c;
  }
  onGuard: (c: Cue) => void = () => {};
  /** この輪が押されたら run を呼ぶ（命中より遅く押した分の上乗せに使う） */
  when(c: Cue, run: (c: Cue) => void) {
    this.late.set(c, run);
  }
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
    if (c.kind === 'magic' && this.cools.get(c.s.uid)) return `あと${this.cools.get(c.s.uid)}手番で使える`;
    if (c.kind === 'special' && (p.gauge < PLAYER.gaugeMax || this.w.practice)) return 'やる気が最大になると使える';
    if (c.kind === 'flee' && !this.canFlee) return 'この相手からは逃げられない';
    return '';
  }
  cost(m: MoveDef) {
    return Math.round((m.cost * this.p.thrift) / this.p.arm.skill);
  }
  get techs() {
    return techsOf(this.p.styleId, this.p.has);
  }
  get chain() {
    return chainOf(this.p.styleId, this.p.has);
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
    this.clock += dt;
    this.judge.update(this.clock);
    const now = this.jobs.filter((j) => j.at <= this.clock);
    if (now.length) {
      this.jobs = this.jobs.filter((j) => j.at > this.clock);
      for (const j of now) j.run();
    }
    if (!this.p.isDown && !this.over) this.script ??= this.run();
    if (this.script?.next().done) this.script = null;
    if (!this.script && !this.p.isDown) this.p.model.pose(this.p.style.stance, this.w.time, 12);
    this.bolts.update(dt);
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
    this.judge.clear();
    this.onGuard = () => {};
  }

  private *heroTurn(turn: Turn): Script {
    const { p, w } = this;
    this.guarding = false;
    this.rounds++;
    for (const [k, v] of this.cools) this.cools.set(k, Math.max(0, v - 1));
    for (const k of Object.keys(this.buffs) as BuffId[]) if (--this.buffs[k]! <= 0) delete this.buffs[k];
    p.addGauge(ZEAL.turn);
    this.cmd = null;
    this.phase = 'command';
    w.events.myTurn();
    this.director.play(SHOTS.think, p, this.target);
    while (!this.cmd) {
      if (!this.target.alive) {
        if (!w.living.length) return;
        this.target = this.nearest();
        this.director.play(SHOTS.think, p, this.target);
      }
      p.face(dirTo(p.x, p.z, this.target.x, this.target.z), 8 * this.dt);
      p.model.pose(p.style.stance, w.time, 14);
      yield;
    }
    const c = this.cmd as Command,
      f = this.target;
    this.phase = 'watch';
    w.events.tutorial('command');
    let weight: number = WEIGHT.attack;
    if (c.kind === 'attack') yield* performMoves(this, this.chain, f, false);
    else if (c.kind === 'tech') {
      weight = WEIGHT.tech;
      if (!w.practice) p.gauge = Math.max(0, p.gauge - this.cost(c.m));
      w.events.tutorial('skill');
      if (c.m.buff) yield* this.raise(c.m.buff);
      else yield* performMoves(this, [c.m], f, true);
    } else if (c.kind === 'magic') {
      weight = WEIGHT.magic;
      yield* castMagic(this, c.s, f);
    } else if (c.kind === 'special') {
      weight = WEIGHT.special;
      yield* performSpecial(this, f);
    } else if (c.kind === 'guard') {
      weight = WEIGHT.guard;
      this.guarding = true;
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
    this.judge.clear();
    this.phase = 'watch';
    this.engage([]);
    if (w.living.length && w.cat.offer(this.target.alive ? this.target : this.nearest())) {
      this.director.play(SHOTS.after, p, this.target);
      while (w.cat.busy) {
        p.model.pose(p.style.stance, w.time, 14);
        yield;
      }
    }
    spend(turn, weight);
  }
  /** 構え・加速・星札の陣 */
  private *raise(id: BuffId): Script {
    const { p, w } = this;
    this.buffs[id] = BUFFS[id].turns + 1;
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
    fx.blaze.dome(f.x, 1.1, f.z, 1.9 * Math.max(1, f.radius * 1.4), this.p.element, 0.4);
    fx.shock(f.x, 1.1, f.z);
    fx.slow(0.3, 0.35);
    fx.punch(0.5);
    audio.sfx('break');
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

  /** いま縮んでいる輪。近い順に3つまで */
  rings(): Ring[] {
    const at = this.phase === 'defend' ? this.p : this.target,
      y = at === this.p ? 1.15 : Math.min(2.4, this.target.model.height * 0.58) + this.target.y;
    return this.judge.cues
      .filter((c) => !c.over && !c.grade && c.at - this.clock < JUDGE.lead)
      .sort((a, b) => a.at - b.at)
      .slice(0, 3)
      .map((cue) => ({ x: at.x, y, z: at.z, k: Math.max(0, (cue.at - this.clock) / JUDGE.lead), cue }));
  }
  /** カメラのすぐ前に割り込んだ、関係のない相手を隠す */
  clearView(x: number, z: number) {
    const far = (f: Foe) => Math.hypot(f.x - x, f.z - z),
      star = this.actor ?? this.target,
      close = this.phase === 'command' ? 0 : Math.min(far(star), Math.hypot(this.p.x - x, this.p.z - z) + 1.5) * 0.8;
    for (const f of this.w.foes)
      f.model.group.visible =
        f === star || f.state === 'leave' || this.engaged.has(f) || far(f) > Math.max(1.9 + f.radius, close);
  }
  end() {
    this.director.stop();
    this.bolts.clear();
    this.bolts.group.removeFromParent();
    this.judge.clear();
    this.jobs = [];
    this.script = null;
    for (const f of this.w.foes) f.model.group.visible = true;
  }
}
