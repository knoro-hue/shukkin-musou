import { effect, EFFECTS, wane } from '../config/debuffs';
import { FINISH_PHASES } from '../config/finish';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import type { FoeAct } from '../config/enemies';
import { fightOnly, ITEMS, type ItemId } from '../config/items';
import { allTechs, type MoveDef } from '../config/moves';
import { ABILITY, type BoonId } from '../config/crystal';
import { CHECK } from '../config/check';
import { TEXT } from '../config/dialogue';
import { STANCES } from '../config/stance';
import { bladeOf, timeOf } from '../config/swings';
import { SEAL_TURNS } from '../config/bossarts';
import { AILMENT, BOOST, BREAK, CROWD, FURY, GUARD, WAIT, WEIGHT } from '../config/turns';
import { dirTo } from '../core/math';
import type { Player } from '../player/player';
import { pawRest, whim } from '../life/cats';
import { CAT, PAWS, type PawId } from '../config/cats';
import { Director, SHOTS } from '../render/director';
import { Bolts } from './bolts';
import type { Foe } from './foe';
import { foeTurn } from './foeturn';
import { performMove, performSpecial } from './heroturn';
import { forecast, nextTurn, spend, type Turn } from './order';

/** 手番の進行。1回進むごとに、戦いの時計が1コマ進む */
export type Script = Generator<void, void, void>;
export type Command =
  | { kind: 'attack' | 'guard' | 'flee' }
  /** 最終奥義 */
  | { kind: 'special' }
  | { kind: 'tech'; m: MoveDef }
  | { kind: 'item'; id: ItemId };
/** command 主人公の命令待ち、attack 主人公が攻撃中、defend 敵が攻撃中、watch その間 */
export type Phase = 'command' | 'attack' | 'defend' | 'watch';
/** 敵の1撃を、防御で受けたか */
export type React = 'guard' | 'hurt';

/** 初戦の手ほどきの段。brace と hold は敵の番 */
export type Lesson = 'attack' | 'brace' | 'guard' | 'hold' | 'tech' | 'special';
const LESSONS: Lesson[] = ['attack', 'brace', 'guard', 'hold', 'tech', 'special'];
/** カメラがこれより近い相手は、体の内側が写るので描かない（m） */
const SIGHT = 0.9;
/** 大人数のとき、細かい形で描く人数 */
const CROWD_FINE = 2;
/** これより遠い人物（m）は、面を細かくしない */ const FAR = 6.5;
/** 行動順の中の、猫の番号 */
const PAL = -1;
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
  /** 防御を選んだ */ guarding = false;
  /** 防御で攻撃を受けた後で、次の攻撃が必ず会心になる */ opened = false;
  /** まだ1度も攻撃していない */ fresh = true;
  /** 疾風で続けて動けるまでに、数えた番 */ private beat = 0;
  /** 道具を1つ減らす。無ければ false */ onItem: (id: ItemId) => boolean = () => false;
  /** 経過した主人公の手番 */ rounds = 0;
  /** 背後へ回っている。相手はまだ気づかず、振り向かない */ lurking = false;
  /** 逃げられる戦いか */ canFlee = false;
  /** 初戦の手ほどき。決まった順に進み、終わるか、とばすと null */ lesson: Lesson | null = null;
  /** 猫が手ほどきを話している。話し終える（heard）まで、主人公も敵も動かない */ private telling = false;
  heard() {
    this.telling = false;
  }
  /** 手ほどきを始める。猫は見守る */
  teach() {
    this.lesson = 'attack';
    this.telling = true;
    this.turns = this.turns.filter((t) => t.key !== PAL);
    this.queue();
  }
  /** 次の段へ。技の待ちとリミットは、ここで整える */
  private advance() {
    if (!this.lesson) return;
    const next = LESSONS[LESSONS.indexOf(this.lesson) + 1];
    // 最後の段で倒し切れなかったら、もう一度
    if (next) {
      this.lesson = next;
      this.telling = true;
    }
    if (this.lesson === 'tech') this.waits.clear();
    if (this.lesson === 'special') this.p.fury = this.p.furyTop;
    this.queue();
  }
  /** 手ほどきの段に合わせて、次に動く者を決める */
  private queue() {
    const foe = this.lesson === 'brace' || this.lesson === 'hold';
    for (const t of this.turns) t.wait = !!t.key === foe ? 0 : 0.5;
  }
  private turns: Turn[] = [];
  private who = new Map<Foe, number>();
  private keys = 1;
  /** 猫が動いている */ private petting = false;
  /** 猫の手ごとの、残りの休み */ private tired: Partial<Record<PawId, number>> = {};
  private script: Script | null = null;
  private jobs: { at: number; run: () => void }[] = [];
  private cmd: Command | null = null;
  onFlee = () => {};
  /** 技ごとの、もう一度使えるまでの残り。武器を替えても残る。技6だけは、全部の武器で共通 */ private waits = new Map<
    string,
    number
  >();
  /** 「満ちる意欲」を、まだ使っていない */ private free = true;
  /** 敵に封じられている、残りの手番 */ readonly sealed = { tech: 0, special: 0 };
  seal(k: 'tech' | 'special') {
    this.sealed[k] = SEAL_TURNS;
  }

  constructor(readonly w: World) {
    this.p = w.player;
    this.target = w.foes[0];
    w.scene.add(this.bolts.group);
    this.turns.push({ key: 0, pace: 1, wait: 0.3 });
    if (w.cat.joins && !w.practice) this.turns.push({ key: PAL, pace: CAT.pace, wait: 0.42 });
    this.enlist();
    this.director.lead = this.p;
    this.director.crowd = () => this.w.living;
    this.director.zoom = STANCES[this.p.styleId].cam;
    this.director.bound = this.w.stage.def.theme === 'akiba' ? 99 : 8.4;
    this.p.buff = {};
    this.p.lives = this.p.fx('revive') ? 1 : 0;
    if (this.p.has('zeal1') && !w.practice)
      this.p.fury = Math.max(this.p.fury, Math.min(this.p.furyTop, this.p.fury + BOOST.start));
  }
  /** 行動順に、加わった相手を足す */
  private enlist() {
    for (const f of this.w.foes)
      if (!this.who.has(f)) {
        this.who.set(f, this.keys);
        this.turns.push({ key: this.keys, pace: 1, wait: 0.34 + this.keys * 0.14 + Math.random() * 0.2 });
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
    this.turns = this.turns.filter((t) => !t.key || (t.key === PAL ? this.w.cat.joins : this.foeOf(t.key)?.alive));
    for (const t of this.turns) {
      if (t.key === PAL) continue;
      const f = t.key ? this.foeOf(t.key)! : null;
      t.pace = f
        ? (f.pace * crowd) / Math.max(f.chillN ? AILMENT.slow : 1, f.worn('slow'), f.worn('late'))
        : this.p.arm.speed * this.p.nimble * (this.p.flowing ? 1.12 : 1) * (this.p.buff.haste ? EFFECTS.haste.k : 1);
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
  order(n: number): (Foe | 'cat' | null)[] {
    const L = this.turns.map((q) => ({ ...q })),
      now =
        this.phase === 'command'
          ? L.find((q) => !q.key)
          : this.petting
            ? L.find((q) => q.key === PAL)
            : this.actor && L.find((q) => this.foeOf(q.key) === this.actor);
    // 手番の途中なら、その者を先頭に見せる
    if (now) now.wait = -1e-6;
    return forecast(L, n).map((k) => (k === PAL ? 'cat' : k ? this.foeOf(k) : null));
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
    if (this.lesson && c.kind !== this.lesson) return TEXT.lesson.wrong;
    if ((c.kind === 'tech' || c.kind === 'special') && this.sealed[c.kind])
      return `${TEXT.sealed[c.kind]}。あと${this.sealed[c.kind]}番`;
    if (c.kind === 'tech' && this.left(c.m)) return `あと${this.left(c.m)}ターンで使える`;
    if (c.kind === 'special') {
      if (!p.arteReady || this.w.practice === 'calm') return `リミットが${p.furyCost}たまると使える`;
    }
    if (c.kind === 'flee' && !this.canFlee) return 'この相手からは逃げられない';
    return '';
  }
  /** 技の番号（0〜5）。5 は技6 */
  private rank(m: MoveDef) {
    return this.techs.indexOf(m);
  }
  private key(m: MoveDef) {
    return m.grand ? 'grand' : m.name;
  }
  /** 使った後に待つ番の数。結晶盤・武器の冴え・服で短くなる */
  cool(m: MoveDef): number {
    const { p } = this,
      cut = p.has(`cut${this.rank(m) + 1}` as BoonId) ? 1 : 0,
      k = (p.thrift * (p.has('zeal4') ? BOOST.thrift : 1)) / p.arm.skill;
    return Math.max(cut ? 0 : 1, Math.round(m.wait * k) - cut);
  }
  /** あと何番で使えるか。0 なら使える */
  left(m: MoveDef): number {
    return this.w.practice ? 0 : (this.waits.get(this.key(m)) ?? 0);
  }
  /** 全部の技の待ちを n 番縮める */
  hasten(n: number) {
    for (const [k, v] of this.waits) v > n ? this.waits.set(k, v - n) : this.waits.delete(k);
  }
  /** 待っている技の待ちを n 番延ばす。待っている技が無ければ false */
  stall(n: number): boolean {
    for (const [k, v] of this.waits) this.waits.set(k, v + n);
    return this.waits.size > 0;
  }
  get techs() {
    return allTechs(this.p.styleId);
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
    if (!this.p.isDown && !this.over) this.script ??= this.run();
    if (this.script?.next().done) this.script = null;
    if (!this.script && !this.p.isDown) this.p.model.pose(this.p.stance, this.w.time, 12);
    // 障壁は、次の自分の番まで主人公の前に張り続ける
    const { ward } = this.w.fx,
      p = this.p;
    if (ward.on && (!this.guarding || p.isDown)) ward.drop();
    ward.follow(p.x, p.y, p.z, p.dir);
  }
  /** 骨が動いた後に呼ぶ。段階に入った合図と、時刻の来た予定を出す */
  emit() {
    const eye = this.w.cam.cam.position;
    if (this.p.special) this.thin(eye.x, eye.z);
    this.p.line.emit();
    const now = this.jobs.filter((j) => j.at <= this.clock + 1e-6);
    if (now.length) {
      this.jobs = this.jobs.filter((j) => !now.includes(j));
      for (const j of now.sort((a, b) => a.at - b.at)) j.run();
    }
    this.bolts.update(this.dt);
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
  /** いま出している技の番号。詠唱と決め台詞（config/verses.ts）を引く */ verse = -1;
  /** この戦いで、もう全部の名乗りを見せた */ vowed = false;
  /** いまの技の決め台詞を、もう言った */ said = false;
  later(sec: number, run: () => void) {
    if (sec <= 0) run();
    else this.jobs.push({ at: this.clock + sec, run });
  }
  /** この歩の、骨が動いた後に出す */
  cue(run: () => void) {
    this.jobs.push({ at: this.clock, run });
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
    if (this.telling && this.lesson) {
      const foe = this.lesson === 'brace' || this.lesson === 'hold';
      this.director.play(foe ? SHOTS.foe : SHOTS.think, this.p, this.target);
      while (this.telling && this.lesson) {
        this.p.model.pose(this.guarding ? 'shieldUp' : this.p.stance, this.w.time, 14);
        yield;
      }
    }
    const t = nextTurn(this.turns);
    if (t.key === PAL) {
      yield* this.catTurn(t);
      return;
    }
    const f = t.key ? this.foeOf(t.key) : null;
    if (!f) {
      yield* this.heroTurn(t);
      return;
    }
    this.actor = f;
    const v = f.smoulder();
    if (v) this.w.events.popup(String(Math.round(v)), f.x, f.isBoss ? 3 : 2.3, f.z, 'dmg');
    if (this.w.practice) {
      yield* this.wait(0.2);
      spend(t);
    } else if (f.broken) {
      // 崩れた相手は、この手番を立て直しに使う
      this.phase = 'watch';
      this.director.play(SHOTS.foe, this.p, f);
      this.w.events.popup('立て直している', f.x, f.model.height + 0.5, f.z, 'say');
      yield* this.wait(0.75);
      f.recover();
      f.wane();
      spend(t, BREAK.wait);
    } else {
      yield* foeTurn(this, f);
      f.wane();
      spend(t);
    }
    if (this.lesson === 'brace' || this.lesson === 'hold') this.advance();
    this.phase = 'watch';
    this.actor = this.move = null;
  }

  /** 命令が選ばれるまで待つ。相手がいなくなったら false */
  private *ask(look: () => void, each: () => void): Generator<void, boolean, void> {
    const { w } = this;
    this.cmd = null;
    look();
    while (!this.cmd) {
      if (!this.target.alive) {
        if (!w.living.length) return false;
        this.target = this.nearest();
        look();
      }
      each();
      yield;
    }
    return true;
  }
  /** 猫の番。覚えた手から気まぐれに1つを使う。命令は待たない */
  private *catTurn(turn: Turn): Script {
    const { p, w, tired } = this,
      { cat } = w,
      stand = () => p.model.pose(this.guarding ? 'shieldUp' : p.stance, w.time, 14);
    for (const k of Object.keys(tired) as (keyof typeof tired)[]) if (--tired[k]! <= 0) delete tired[k];
    this.phase = 'watch';
    this.petting = true;
    if (!this.target.alive) this.target = this.nearest();
    const f = this.target,
      paw = whim(cat.id, cat.s, p.hp / p.maxHp, (k) => !tired[k]);
    if (paw) {
      const n = pawRest(cat.s, paw);
      if (n) tired[paw] = n + 1;
      w.events.move(`${cat.name}　${PAWS[paw].name}`, true);
      cat.use(paw, f);
      this.engage([f]);
      const own = paw === 'heal' || paw === 'cheer';
      this.director.play(own ? SHOTS.mend : SHOTS.pounce, own ? p : cat.body, f);
      while (cat.busy) {
        stand();
        yield;
      }
      yield* this.wait(0.3, stand);
      this.engage([]);
    } else {
      p.addFury(CAT.watch);
      w.events.popup(`見守っている　リミット+${CAT.watch}`, cat.x, 1.3, cat.z, 'say');
      yield* this.wait(0.45, stand);
    }
    this.petting = false;
    spend(turn);
  }
  private *heroTurn(turn: Turn): Script {
    const { p, w } = this;
    this.guarding = false;
    this.rounds++;
    this.hasten(1 + (p.buff.reload ? EFFECTS.reload.k : 0));
    // 結晶盤の体力：手番ごとに少し戻る
    const well = Math.min(p.maxHp - p.hp, p.maxHp * p.traits.regen);
    if (well >= 1) {
      p.heal(well);
      w.events.popup(`+${Math.round(well)}`, p.x, 1.75, p.z, 'heal');
    }
    if (p.can('spring')) p.fury = Math.max(p.fury, Math.min(p.furyTop, p.fury + ABILITY.spring));
    if (this.rounds === 1) this.rouse();
    this.phase = 'command';
    w.events.myTurn();
    const chosen = yield* this.ask(
      () => this.director.play(SHOTS.think, p, this.target, 1, this.director.on ? 0.55 : 0),
      () => {
        p.face(dirTo(p.x, p.z, this.target.x, this.target.z), 8 * this.dt);
        p.model.pose(p.stance, w.time, 14);
      },
    );
    if (!chosen) return;
    const c = this.cmd as Command,
      f = this.target;
    this.phase = 'watch';
    p.vivid = c.kind === 'tech' || c.kind === 'special';
    p.primed = 1;
    if (c.kind === 'tech' && p.buff.focus) {
      p.primed = EFFECTS.focus.k;
      delete p.buff.focus;
    }
    let weight: number = WEIGHT.attack;
    if (c.kind === 'attack') {
      w.events.tutorial('command');
      yield* performMove(this, this.attack, f, false);
    } else if (c.kind === 'tech') {
      weight = WEIGHT.tech;
      const alive = w.living.length,
        n = this.cool(c.m);
      p.addFury(FURY.tech.base + c.m.wait * FURY.tech.wait);
      w.events.tutorial('skill');
      if (c.m.grand) yield* performSpecial(this, f, 'solo');
      else yield* performMove(this, c.m, f, true);
      if (!w.practice) {
        // 次の自分の番の始めに1つ減るので、1つ多く入れる
        const beat = w.living.length < alive,
          again = (this.free && p.can('brim')) || (beat && p.can('refund')),
          rest = again ? 0 : beat && p.has('zeal5') ? Math.ceil(n * WAIT.half) : n;
        this.free = false;
        if (rest) this.waits.set(this.key(c.m), rest + 1);
        else if (n) w.events.popup(TEXT.refund, p.x, 2.6, p.z, 'perfect');
      }
    } else if (c.kind === 'item') {
      weight = WEIGHT.item;
      yield* this.consume(c.id);
    } else if (c.kind === 'special') {
      weight = WEIGHT.special;
      yield* performSpecial(this, f, 'arte');
    } else if (c.kind === 'guard') {
      weight = WEIGHT.guard;
      this.guarding = true;
      w.events.tutorial('guard');
      this.hasten(WAIT.guard);
      p.addFury(FURY.guard);
      p.heal(p.maxHp * GUARD.heal);
      w.fx.ward.raise(0x1f6cff, 0xa6e4ff);
      w.fx.blaze.light(p.x + Math.sin(p.dir), p.z + Math.cos(p.dir), 3, 0x6ab8ff, 1.2);
      w.fx.ring(p.x, p.z, 2, 0x9ad0ff, 0.5);
      this.director.play(SHOTS.parry, p, this.target);
      w.events.popup('守りを固めた', p.x, 2.5, p.z, 'word');
      audio.sfx('guard');
      audio.cue('el.light', 0.7);
      yield* this.wait(0.95, () => p.model.pose('shieldUp', w.time, 16));
    } else {
      this.onFlee();
      yield* this.wait(9);
      return;
    }
    p.primed = 1;
    wane(p.buff);
    this.phase = 'watch';
    this.engage([]);
    if (p.cheerN) p.cheerN--;
    for (const k of ['tech', 'special'] as const) if (this.sealed[k]) this.sealed[k]--;
    if (c.kind === 'attack' || c.kind === 'tech' || c.kind === 'special') this.fresh = false;
    // 疾風：間を空けずに、もう一度動く
    const gale = p.can('gale') && ++this.beat >= ABILITY.gale;
    if (gale) this.beat = 0;
    if (w.living.length && (gale || Math.random() < p.fx('again'))) {
      weight = 0;
      w.events.popup(TEXT.again, p.x, 2.7, p.z, 'perfect');
    }
    spend(turn, weight);
    if (this.lesson && w.living.length) this.advance();
  }
  /** 戦いの最初の番に、結晶盤の能力を起こす */
  private rouse() {
    const { p, w } = this,
      said: string[] = [];
    if (p.can('ignite')) {
      p.fury = Math.max(p.fury, Math.min(p.furyTop, p.fury + ABILITY.ignite));
      said.push(`リミット+${ABILITY.ignite}`);
    }
    if (p.can('breath') && p.hp < p.maxHp) {
      p.heal(p.maxHp * ABILITY.breath);
      said.push(`HP+${Math.round(p.maxHp * ABILITY.breath)}`);
    }
    if (!said.length || w.practice) return;
    said.forEach((s, i) => w.events.popup(s, p.x, 2.4 + i * 0.35, p.z, 'word'));
    w.fx.ring(p.x, p.z, 2.4, 0xffc060, 0.6);
    audio.sfx('heal');
  }
  /** 道具を使う。取り出して、口へ運ぶか手当てする */
  /** 便利道具の効き目 */
  private gadget(id: ItemId) {
    const { p, w } = this,
      { cool, self, foes } = ITEMS[id],
      { fx, events } = w;
    if (cool) {
      this.hasten(cool);
      fx.ward.raise(0x1f8cff, 0xd6f4ff);
      events.popup(`技の待ち -${cool}`, p.x, 2.6, p.z, 'word');
      audio.cue('el.ice', 0.8);
    }
    if (self) {
      // この手番の終わりに1つ減るので、その分を足しておく
      p.buff[self] = effect(self).n + 1;
      fx.ward.raise(self === 'might' ? 0xff5a2a : 0x2a8cff, self === 'might' ? 0xffd28a : 0xcdeeff);
      events.popup(effect(self).name, p.x, 2.6, p.z, 'word');
      audio.sfx('guard');
    }
    if (foes)
      for (const f of w.living) {
        f.weaken(foes, 0);
        fx.blaze.sparks(f.x, 1.2, f.z, 16, p.hue, 6);
        fx.ring(f.x, f.z, 2, foes === 'late' ? 0xffffff : 0x9aa4b0, 0.5);
        events.popup(effect(foes).name, f.x, f.model.height + 0.9, f.z, 'item');
      }
    if (foes === 'late') {
      fx.flash = 0.4;
      audio.cue('el.light', 0.9);
    } else if (foes) audio.cue('el.wind', 0.9);
  }
  private *consume(id: ItemId): Script {
    const { p, w } = this,
      d = ITEMS[id];
    if (!this.onItem(id)) return;
    w.events.move(d.name, true);
    this.director.play(SHOTS.parry, p, this.target);
    yield* this.wait(0.34, () => p.model.pose('grab', w.time, 12));
    if (fightOnly(id)) this.gadget(id);
    else p.restore(d.heal, d.fury);
    yield* this.wait(0.5, () => p.model.pose('cheer', w.time, 14));
  }
  /** 体勢が崩れた瞬間 */
  onBreak(f: Foe) {
    const { fx, events } = this.w;
    events.popup(TEXT.broke, f.x, f.model.height + 0.9, f.z, 'perfect');
    fx.blaze.sign(
      { x: f.x, y: 1.2, z: f.z },
      1.1 * Math.max(1, f.radius * 1.3),
      6,
      this.p.dir + Math.PI,
      this.p.hue,
      0.45,
    );
    fx.blaze.shards(f.x, 1.2, f.z, 14, this.p.hue, 7);
    fx.shock(f.x, 1.1, f.z);
    fx.slow(0.3, 0.35);
    fx.punch(0.5);
    audio.sfx('break');
    audio.say(f.voice, 'ouch');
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

  /** カメラが体の中へ入ってしまう相手だけを隠す。それ以外は、手前にいても消さない（1人を狙う幻影の連打の間だけは、前をふさぐ人も隠す） */
  clearView(x: number, z: number) {
    const far = (f: Foe) => Math.hypot(f.x - x, f.z - z),
      star = this.actor ?? this.target,
      ghost = this.w.fx.guard;
    /** カメラと q の間に立っているか */
    const blocks = (f: Foe, q: { x: number; z: number }) => {
      const dx = q.x - x,
        dz = q.z - z,
        k = ((f.x - x) * dx + (f.z - z) * dz) / (dx * dx + dz * dz || 1);
      return k > 0 && k < 1 && Math.hypot(f.x - x - dx * k, f.z - z - dz * k) < f.radius + 0.7;
    };
    this.w.stage.clear = 2.8;
    for (const f of this.w.foes)
      f.model.group.visible =
        f === star ||
        f.state === 'leave' ||
        this.engaged.has(f) ||
        (far(f) > SIGHT + f.radius && !(ghost.busy && (blocks(f, ghost.group.position) || blocks(f, star))));
    for (const m of [this.p, ...this.w.foes]) {
      const d = Math.hypot(m.x - x, m.z - z);
      m.model.distant = d > (m.model.distant ? FAR - 0.6 : FAR);
    }
    this.thin(x, z);
  }
  /** 大人数のときは、手前の数人と動いている相手だけを細かい形で描く */
  private thin(x: number, z: number) {
    const far = (f: Foe) => Math.hypot(f.x - x, f.z - z),
      star = this.actor ?? this.target;
    const V = this.w.fx.finish,
      // 締めの光が出ている間は、狙った相手と手前の人だけを細かく描き、その分を光へ回す
      most = V.on && V.progress > FINISH_PHASES.STRIKE[0] ? 0 : CROWD_FINE;
    if (this.w.foes.length <= most) return;
    [...this.w.foes]
      .sort((a, b) => far(a) - far(b))
      .forEach((f, i) =>
        f.model.detail(f === star || (most ? i < most || this.engaged.has(f) || far(f) < 4 : far(f) < 2.4)),
      );
  }
  end() {
    this.director.stop();
    this.bolts.clear();
    this.bolts.group.removeFromParent();
    this.jobs = [];
    this.script = null;
    for (const f of this.w.foes) {
      f.model.group.visible = true;
      f.model.detail(true);
    }
    this.p.model.distant = false;
  }
}
