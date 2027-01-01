import { FINISH_PHASES } from '../config/finish';
import { audio, vibrate } from '../audio/audio';
import type { World } from '../combat/world';
import type { FoeAct } from '../config/enemies';
import { ITEMS, type ItemId } from '../config/items';
import { techsOf, type MoveDef } from '../config/moves';
import { ABILITY } from '../config/crystal';
import { CHECK } from '../config/check';
import { TEXT } from '../config/dialogue';
import { STANCES } from '../config/stance';
import { bladeOf, timeOf } from '../config/swings';
import { SEAL_TURNS } from '../config/bossarts';
import { AILMENT, BOOST, BREAK, CROWD, FURY, GUARD, WEIGHT, ZEAL } from '../config/turns';
import { dirTo } from '../core/math';
import type { Finisher, Player } from '../player/player';
import { pawRest } from '../life/cats';
import { CAT, PAWS, type PawId } from '../config/cats';
import { UNIT } from '../config/units';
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
  /** 奥義。want を省くと、出せるものから自動で選ぶ */
  | { kind: 'special'; want?: Finisher }
  | { kind: 'tech'; m: MoveDef }
  /** 道具。猫の番にも使えて、効き目は主人公に出る */
  | { kind: 'item'; id: ItemId }
  /** 猫の番だけの命令 */
  | { kind: 'paw'; id: PawId }
  | { kind: 'watch' };
/** command 主人公の命令待ち、cat 猫の命令待ち、attack 主人公が攻撃中、defend 敵が攻撃中、watch その間 */
export type Phase = 'command' | 'cat' | 'attack' | 'defend' | 'watch';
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
  /** 手ほどきを始める。猫は見守る */
  teach() {
    this.lesson = 'attack';
    this.turns = this.turns.filter((t) => t.key !== PAL);
    this.queue();
  }
  /** 次の段へ。使う分のやる気と闘気は、ここで満たす */
  private advance() {
    if (!this.lesson) return;
    const next = LESSONS[LESSONS.indexOf(this.lesson) + 1];
    // 奥義で倒し切れなかったら、もう一度奥義
    if (next) this.lesson = next;
    if (this.lesson === 'tech') this.p.gauge = this.p.gaugeTop;
    if (this.lesson === 'special') this.p.fury = Math.max(this.p.fury, this.p.furyCost('solo'));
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
  /** 猫の手ごとの、残りの休み */ private tired: Partial<Record<PawId | 'unit', number>> = {};
  private script: Script | null = null;
  private jobs: { at: number; run: () => void }[] = [];
  private cmd: Command | null = null;
  onFlee = () => {};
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
    this.p.lives = this.p.fx('revive') ? 1 : 0;
    this.p.gauge = Math.max(this.p.gauge, ZEAL.start + (this.p.has('zeal1') ? BOOST.start : 0));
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
        ? (f.pace * crowd) / (f.chillN ? AILMENT.slow : 1)
        : this.p.arm.speed * this.p.nimble * (this.p.flowing ? 1.12 : 1);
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
          : this.phase === 'cat'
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
    const cat = this.phase === 'cat';
    if ((!cat && this.phase !== 'command') || this.cmd) return 'いまは選べない';
    // 道具だけは、猫の番にも使える
    if (c.kind !== 'item' && cat !== (c.kind === 'paw' || c.kind === 'watch'))
      return cat ? 'いまは猫の番' : 'いまは自分の番';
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
    if (this.lesson && (c.kind !== this.lesson || (c.kind === 'special' && c.want && c.want !== 'solo')))
      return TEXT.lesson.wrong;
    if ((c.kind === 'tech' || c.kind === 'special') && this.sealed[c.kind])
      return `${TEXT.sealed[c.kind]}。あと${this.sealed[c.kind]}番`;
    if (c.kind === 'tech' && !this.w.practice && p.gauge < this.cost(c.m)) return 'やる気が足りない';
    if (c.kind === 'special') {
      if (p.fury < p.furyCost('solo') || this.w.practice === 'calm') return `闘気が${p.furyCost('solo')}たまると使える`;
      if (c.want === 'arte' && !p.arteReady) return `闘気が${p.furyCost('arte')}たまると使える`;
      if (c.want === 'unit' && !this.w.cat.joins) return '猫がそばにいない';
      if (c.want === 'unit' && this.rest('unit')) return `猫があと${this.rest('unit')}番休むと使える`;
    }
    if (c.kind === 'paw' && this.rest(c.id)) return `あと${this.rest(c.id)}番休む`;
    if (c.kind === 'paw' && c.id === 'heal' && p.hp >= p.maxHp) return '体力は減っていない';
    if (c.kind === 'flee' && !this.canFlee) return 'この相手からは逃げられない';
    return '';
  }
  /** その手が使えるまでに、猫が休む番の数 */
  rest(k: PawId | 'unit') {
    return this.tired[k] ?? 0;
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
    if (this.phase !== 'command' && this.phase !== 'cat') return;
    const L = this.w.living;
    f ??= L[(L.indexOf(this.target) + 1) % L.length];
    if (!f?.alive || f === this.target) return;
    this.target = f;
    if (this.phase === 'cat') this.director.play(SHOTS.cat, this.w.cat.body, f);
    else this.director.play(SHOTS.think, this.p, f);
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
    return this.phase !== 'command' && this.phase !== 'cat';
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
      spend(t, BREAK.wait);
    } else {
      yield* foeTurn(this, f);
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
  /** 猫の番。覚えた手から1つを選んで使う */
  private *catTurn(turn: Turn): Script {
    const { p, w, tired } = this,
      { cat } = w,
      stand = () => p.model.pose(this.guarding ? 'shieldUp' : p.stance, w.time, 14);
    for (const k of Object.keys(tired) as (keyof typeof tired)[]) if (--tired[k]! <= 0) delete tired[k];
    this.phase = 'cat';
    w.events.myTurn();
    if (!(yield* this.ask(() => this.director.play(SHOTS.cat, cat.body, this.target, 1), stand))) return;
    const c = this.cmd as Command,
      f = this.target;
    this.phase = 'watch';
    if (c.kind === 'paw') {
      const n = pawRest(cat.s, c.id);
      if (n) tired[c.id] = n + 1;
      w.events.move(PAWS[c.id].name, true);
      cat.use(c.id, f);
      this.engage([f]);
      const own = c.id === 'heal' || c.id === 'cheer';
      this.director.play(own ? SHOTS.mend : SHOTS.pounce, own ? p : cat.body, f);
      while (cat.busy) {
        stand();
        yield;
      }
      yield* this.wait(0.3, stand);
      this.engage([]);
    } else if (c.kind === 'item') {
      const d = ITEMS[c.id];
      if (this.onItem(c.id)) {
        w.events.move(`${cat.name}の${d.name}`, true);
        this.director.play(SHOTS.mend, p, f);
        cat.give(f, () => p.restore(d.heal, d.zeal));
        while (cat.busy) {
          stand();
          yield;
        }
        yield* this.wait(0.3, stand);
      }
    } else {
      p.addGauge(CAT.watch);
      w.events.popup(`見守っている　やる気+${CAT.watch}`, cat.x, 1.3, cat.z, 'say');
      yield* this.wait(0.45, stand);
    }
    spend(turn);
  }
  private *heroTurn(turn: Turn): Script {
    const { p, w } = this;
    this.guarding = false;
    this.rounds++;
    p.addGauge(ZEAL.turn);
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
    let weight: number = WEIGHT.attack;
    if (c.kind === 'attack') {
      w.events.tutorial('command');
      yield* performMove(this, this.attack, f, false);
    } else if (c.kind === 'tech') {
      weight = WEIGHT.tech;
      const cost = w.practice ? 0 : this.cost(c.m),
        alive = w.living.length;
      p.gauge = Math.max(0, p.gauge - cost);
      p.addFury(FURY.tech.base + c.m.cost * FURY.tech.cost);
      w.events.tutorial('skill');
      yield* performMove(this, c.m, f, true);
      if (w.living.length < alive && (p.has('zeal5') || p.can('refund'))) {
        p.gauge = Math.max(p.gauge, Math.min(p.gaugeTop, p.gauge + cost * (p.can('refund') ? 1 : BOOST.refund)));
        w.events.popup(TEXT.refund, p.x, 2.6, p.z, 'perfect');
      }
    } else if (c.kind === 'item') {
      weight = WEIGHT.item;
      yield* this.consume(c.id);
    } else if (c.kind === 'special') {
      weight = WEIGHT.special;
      if (c.want === 'unit') {
        // 猫は、次の番の分まで力を使う
        this.tired.unit = UNIT.rest;
        const pal = this.turns.find((q) => q.key === PAL);
        if (pal) pal.wait += UNIT.wait / pal.pace;
      }
      yield* performSpecial(this, f, c.want);
    } else if (c.kind === 'guard') {
      weight = WEIGHT.guard;
      this.guarding = true;
      w.events.tutorial('guard');
      p.addGauge(ZEAL.guard * p.arm.gauge);
      p.addFury(FURY.guard);
      p.heal(p.maxHp * GUARD.heal);
      w.fx.ward.raise(0x1f6cff, 0xa6e4ff);
      w.fx.blaze.light(p.x + Math.sin(p.dir), p.z + Math.cos(p.dir), 3, 0x6ab8ff, 1.2);
      w.fx.ring(p.x, p.z, 2, 0x9ad0ff, 0.5);
      this.director.play(SHOTS.parry, p, this.target);
      w.events.popup('守りを固めた', p.x, 2.5, p.z, 'word');
      audio.sfx('guard');
      audio.cue('el.light', 0.7);
      vibrate(25);
      yield* this.wait(0.95, () => p.model.pose('shieldUp', w.time, 16));
    } else {
      this.onFlee();
      yield* this.wait(9);
      return;
    }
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
  /** 戦いの最初の番に、結晶盤の能力で気力を起こす */
  private rouse() {
    const { p, w } = this,
      said: string[] = [];
    if (p.can('ignite')) {
      p.fury = Math.max(p.fury, Math.min(p.furyTop, p.fury + ABILITY.ignite));
      said.push(`闘気+${ABILITY.ignite}`);
    }
    if (p.can('brim')) {
      p.gauge = Math.max(p.gauge, p.gaugeTop);
      said.push('やる気 満タン');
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
