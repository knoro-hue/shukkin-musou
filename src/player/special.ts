import { frame, shoulder } from '../render/framing';
import { audio, vibrate } from '../audio/audio';
import { PLAIN_LIGHT, type Element } from '../config/look';
import { firstHit, lastHit, SEAL, type Beat, type SpecialDef } from '../config/specials';
import { STAGES, type Stage } from '../config/acts';
import { FINALES, type Finale } from '../config/finales';
import { DIVE, FINISH, FINISH_ARTE } from '../config/turns';
import { clamp, dirTo, lerp, rand, turnTo } from '../core/math';
import { ARTS, type ArtId } from '../render/arts';
import type { World } from '../combat/world';
import type { Foe } from '../battle/foe';
import type { P3 as Spot } from '../render/blaze';
import { reachOf } from '../render/finishvfx';
import { FINISH_FEEL, lightOf, paletteOf, type FinishVfx } from '../config/finish';
import { Vector3 } from 'three';
import type { Player } from './player';

const mid = (f: Foe): Spot => ({ x: f.x, y: f.y + Math.min(1.5, f.model.height * 0.55), z: f.z });
const ease = (k: number) => k * k * (3 - 2 * k),
  HAND = new Vector3(),
  OTHER = new Vector3(),
  /** 駆け抜けてから振り向くまで(秒) */ PASS = 0.12;
/** 舞台で見せられるか。打ち上げる技は、ラスボスの機械にだけ使えない。術は、相手を選ばない */
export const onStage = (d: SpecialDef, f: Foe) =>
  !!d.stage && (!f.fixed || !!(STAGES[d.stage] as Stage).cast || !!(STAGES[d.stage] as Stage).any);
/** 奥義の進行。台本（config/specials.ts）を時刻どおりに読む */
export class Special {
  readonly el: Element;
  /** 武器ごとの締め */ private fin: Finale;
  /** 最終奥義か */ readonly arte: boolean;
  y = 0;
  private t = 0;
  private i = 0;
  private beats: Beat[];
  private jobs: { t: number; run: () => void }[] = [];
  /** 押す側。最後に打った場所 */ private sx: number;
  private sz: number;
  /** 最初の立ち位置。カメラと回り込みの角度は、ここを基準にする */ private cx: number;
  private cz: number;
  /** 回り込みの途中 */ private slide: {
    t: number;
    sec: number;
    a0: number;
    a1: number;
    r0: number;
    r1: number;
  } | null = null;
  private ghostT = 0;
  private aura = 0;
  private orb: { t0: number; t1: number; r: number } | null = null;
  /** 相手とすれ違った時刻 */ private passed = -9;
  private ended = false;
  private share: number;
  /** 途中の当たりの威力。決めの一撃で、まとめて数字にする */ private owed = 0;
  private count = 0;
  private readonly first: number;
  private readonly last: number;
  constructor(
    private p: Player,
    private w: World,
    readonly d: SpecialDef,
    private target: Foe,
    /** 締めの光と、声の鍵 */ private vfx: FinishVfx,
    private key: string,
  ) {
    // 途中の光も、締めの色の組に合わせる
    this.el = lightOf(paletteOf(vfx.palette, p.element), p.element);
    this.fin = { ...FINALES[p.styleId], ...d.fling };
    // 術は、映像で閉じた本をしまい、両手を空ける
    if (p.styleId === 'psy' && p.weapon) {
      const { held } = p.weapon;
      held.seal();
      this.at(SEAL.stow, () => held.stow());
    }
    this.first = firstHit(d);
    this.last = lastHit(d);
    p.line.begin();
    this.beats = [...this.d.beats].sort((a, b) => a.t - b.t);
    this.sx = this.cx = p.x;
    this.sz = this.cz = p.z;
    // 相手が多いほど、1人あたりは軽くする
    this.share = key.startsWith('arte') ? FINISH_ARTE : FINISH;
    // 猫と一緒に出す技は、猫が育つほど強い
    if (d.cat) this.share *= 1 + w.cat.s.lv * 0.02;
    w.fx.blaze.mood(true, this.fin.dark);
    this.arte = key.startsWith('arte');
    // 銃を顔から逃がす補正は、銃口へ寄るカメラでは筒先を下げてしまう
    if (p.weapon && p.styleId === 'stapler') p.weapon.held.strict = true;
    if (this.staged) return;
    this.arm();
    // カットインの後のためと、決めの直前をゆっくり見せる
    this.at(0.07, () => w.fx.slow(0.5, 0.45));
    this.at(lastHit(this.d) - 0.13, () => {
      w.fx.slow(0.2, 0.55);
      audio.sfx('inhale');
      audio.say(p.hero, 'end');
    });
  }
  /** 締めの光を仕掛ける。台本と同じ時計で進み、声・細い光・止めまでを同じ進み具合から出す */
  private arm() {
    const { d, w, p, vfx } = this,
      b = d.beats.find((q) => q.do === 'finish')!,
      far = vfx.strike ?? reachOf(vfx);
    w.fx.finish.arm(
      {
        spec: vfx,
        hit: this.last,
        antic: Math.max(0.4, this.last - far - FINISH_FEEL.hold - FINISH_FEEL.squeeze - 0.1),
        strike: far,
        impact: FINISH_FEEL.impact,
        rest: Math.max(FINISH_FEEL.rest, Math.min(0.8, d.time - this.last - FINISH_FEEL.impact)),
        duck: FINISH_FEEL.duck.big,
        on: {
          STRIKE: () => {
            if (this.key.startsWith('unit')) audio.say(p.hero, `${this.key}-cry`);
            else w.events.finale(d.cry ?? `${d.name}！`, `${this.key}-cry`, this.arte);
          },
          BURST: () => b.id && this.art(b.id, 0, this.t),
        },
      },
      {
        el: this.p.element,
        hand: () => this.hand(),
        foes: () => [this.target, ...this.struck.filter((f) => f !== this.target)].map(mid),
      },
    );
  }
  /** 当たる相手 */
  private get struck() {
    return this.d.area === 'one' ? [this.target].filter((f) => f.alive) : this.w.living;
  }
  get foe() {
    return this.target;
  }
  /** 舞台（battle/stage.ts）が進める */ get staged() {
    return onStage(this.d, this.target);
  }
  /** まだ決めの一撃が出ていない。この間、相手はゆっくり動く */
  get pending() {
    return !this.ended && !this.staged;
  }

  /** 打ち出す場所。手の先 */
  private palm(): Spot {
    const p = this.p;
    return { x: p.x + Math.sin(p.dir) * 0.72, y: this.y + 1.3, z: p.z + Math.cos(p.dir) * 0.72 };
  }
  private at(t: number, run: () => void) {
    this.jobs.push({ t, run });
  }
  /** 光と当たりは、この歩の骨が動いた後に出す。刃先や手のひらの、いまある場所から出る */
  private show(run: () => void) {
    this.w.fight?.cue(() => {
      if (!this.gone) run();
    });
  }
  /** 手元。拳は右手、術は両手の間、そのほかは体の前 */
  private hand(): Spot {
    const { model, styleId } = this.p;
    if (styleId !== 'psy' && styleId !== 'fists') return this.palm();
    model.group.updateMatrixWorld(true);
    model.bone.handR.localToWorld(HAND.set(0, -0.09, 0));
    if (styleId === 'psy') HAND.lerp(model.bone.handL.localToWorld(OTHER.set(0, -0.09, 0)), 0.5);
    return { x: HAND.x, y: HAND.y, z: HAND.z };
  }
  /** 技ごとの光を1つ出す */
  private art(id: ArtId, n: number, t: number) {
    const { p, w, target: T } = this;
    ARTS[id]({
      fx: w.fx,
      el: this.el,
      hand: this.hand(),
      dir: dirTo(p.x, p.z, T.x, T.z),
      to: mid(T),
      all: this.struck.length ? this.struck.map(mid) : [mid(T)],
      n,
      fly: 0,
      later: (sec, run) => this.at(t + sec, run),
    });
  }
  /** 全員に当てる。途中は手応えだけで、体力は決めの一撃で一度に減る */
  private hurt(dmg: number, last: boolean, small = false, late?: number) {
    let any = false;
    this.count++;
    this.owed += dmg;
    const p = this.p,
      T = this.target,
      F = this.fin,
      // 真横へ飛ばすときは、押す側を横へずらす
      a = dirTo(p.x, p.z, T.x, T.z) - (F.side ? 1.35 : 0);
    for (const f of this.struck) {
      const total = last ? this.owed * this.share * p.might * p.bite(f) * p.fatal * (1 + p.traits.grand) : 0;
      if (
        f.takeHit(
          p.infuse({
            dmg: total,
            sx: last && F.side ? f.x - Math.sin(a) : last ? this.sx : p.x,
            sz: last && F.side ? f.z - Math.cos(a) : last ? this.sz : p.z,
            knock: last ? F.knock : 0.4,
            lift: last ? F.lift : undefined,
            crush: last ? 7 + Math.min(6, this.count * 0.3) : 0,
            down: last,
            heavy: last,
            delay: late,
          }),
        ) !== 'hit'
      )
        continue;
      any = true;
      f.model.flash(0xffffff, last ? 0.3 : 0.1);
      // 締めの光は FinishVFXRunner が受け持つ。ここでは小さな火花だけ
      this.w.fx.blaze.hit(f.x, 1.2 + f.y, f.z, false, this.el);
      if (!last) continue;
      p.afterglow(f, total, this.count);
      p.smite(f);
      if (F.numb) f.chill();
      if (F.slam) this.slam(f);
      this.w.addCombo();
      this.w.events.popup(String(Math.max(1, Math.round(f.taken))), f.x, f.isBoss ? 2.8 : 2.2, f.z, 'dmg big sum');
    }
    if (any) {
      if (!last && !small) this.w.fx.hitStop(0.025);
      audio.sfx(last ? 'heavy' : 'hit');
    }
    if (!last) this.w.fx.addShake(0.16);
  }

  /** 打ち上げた相手を、宙から床へ叩きつける */
  private slam(f: Foe) {
    this.at(this.t + 0.3, () => {
      if (!f.plunge()) return;
      this.w.fx.blaze.streak(f.x, 1.4, f.z, 3, 1.57, this.el, 0.2);
      this.at(this.t + 0.08, () => {
        this.w.fx.blaze.crack(f.x, f.z, 1.6, this.el, 1.3);
        this.w.fx.blaze.smoke(f.x, 0.2, f.z, 8, this.el, 1, 1.2, 1);
        this.w.fx.addShake(0.4);
        audio.cue('land');
      });
    });
  }
  private run(b: Beat) {
    const p = this.p,
      w = this.w,
      T = this.target,
      B = w.fx.blaze,
      el = this.el,
      mid = 1.2;
    switch (b.do) {
      case 'circle':
        B.circle(p.x, 0, p.z, b.r, el, b.sec, 1.6);
        audio.sfx('charge');
        break;
      case 'aura':
        this.aura = b.t + b.sec;
        break;
      case 'orb':
        this.orb = { t0: b.t, t1: b.t + b.sec, r: b.r };
        audio.sfx('inhale');
        break;
      case 'dash': {
        const a = p.dir;
        B.slash(T.x, mid, T.z, a + Math.PI / 2, 2.5, 1.5, rand(-1, 1), el, 0.24, 0.72);
        audio.sfx('swing');
        this.hurt(b.dmg, false);
        break;
      }
      case 'rain':
        for (let i = 0; i < b.n; i++)
          this.at(b.t + i * b.gap, () => {
            const a = rand(0, 6.28),
              // 体を狙う連射は、足元へ散らさない
              r = b.body ? rand(0, 0.3) : i % 3 ? rand(0.4, 3) : 0.2,
              y = b.body ? rand(0.8, 1.65) : 0.2,
              x = T.x + Math.cos(a) * r,
              z = T.z + Math.sin(a) * r,
              q = this.palm(),
              from: [number, number, number] = b.body
                ? [q.x, q.y + 0.08, q.z]
                : [p.x + rand(-0.4, 0.4), this.y + 1.3, p.z + rand(-0.4, 0.4)];
            B.flare(from[0], from[1], from[2], 0.7, el, 0.1);
            audio.sfx('shoot');
            B.drop('needle', from, [x, y, z], b.body ? 0.12 : 0.22, b.size, el, () => {
              if (this.gone) return;
              B.flare(x, b.body ? y : 0.5, z, (b.body ? 0.7 : 1.2) * b.size, el, 0.2);
              B.sparks(x, b.body ? y : 0.3, z, 7, el, 8, 1.3);
              audio.sfx('hit');
              this.hurt(b.dmg / b.n, false, true);
            });
          });
        break;
      case 'twister':
        B.twister(T.x, T.z, b.r, 9, el, b.sec);
        audio.sfx('inhale');
        for (let i = 0; i < b.n; i++)
          this.at(b.t + 0.1 + (i / b.n) * b.sec * 0.9, () => {
            this.hurt(b.dmg / b.n, false, true);
            B.smoke(T.x, 0.3, T.z, 5, el, b.r * 0.6, 1.4, 4);
            const a = i * 1.7;
            B.slash(T.x, 0.7 + i * 0.35, T.z, a, 2.6, 2.8, 0.2, el, 0.4, 0.75);
          });
        break;
      case 'jab': {
        const a = dirTo(p.x, p.z, T.x, T.z),
          y = 1.05 + (this.count % 3) * 0.2;
        B.ring(T.x, y, T.z, a, 0.55, el, 0.2);
        B.flare(T.x, y, T.z, 0.7, el, 0.12);
        audio.sfx('hit');
        this.hurt(b.dmg, false);
        break;
      }
      case 'gather': {
        // 一定の間隔で、外から手元へ吸い込まれる
        const n = Math.ceil(b.sec / 0.12);
        for (let i = 0; i < n; i++)
          this.at(b.t + i * 0.12, () => {
            const h = this.hand();
            B.converge(h.x, h.y, h.z, 4 + Math.round((8 * i) / n), 2.2, el);
          });
        audio.sfx('charge');
        break;
      }
      case 'focus':
        w.fx.focus(b.sec);
        break;
      case 'invert':
        w.fx.invert(b.sec);
        break;
      case 'hush':
        audio.hush(b.sec);
        break;
      case 'art':
        this.art(b.id, b.n ?? 0, b.t);
        if (b.dmg) {
          audio.sfx('swing');
          this.hurt(b.dmg, false);
        }
        break;
      case 'finish':
        this.w.fx.finish.land();
        this.finish(b.t, b.dmg, 4, b.late);
        break;
      case 'realm':
        w.fx.realm.open(b.kind, T.x, T.z, el);
        w.realm = true;
        w.fx.flash = 0.85;
        w.fx.punch(0.8);
        audio.sfx('stamp');
        audio.sfx('perfect');
        this.at(b.t + b.sec, () => this.closeRealm());
        break;
    }
  }
  /** 決めの一撃。画角が開き、止まり、ゆっくり動く */
  private finish(t: number, dmg: number, r: number, late?: number) {
    const { w, target: T } = this;
    this.hurt(dmg, true, false, late);
    w.hitProps(T.x, T.z, r * 0.6, 60);
    vibrate([40, 30, 120]);
    w.fx.shock(T.x, 1.2, T.z);
    this.ended = true;
    w.fx.slow(0.22, this.fin.slow);
    if (!this.d.cat) this.at(t + 0.2, () => w.cat.finish());
    w.events.popup(this.d.word, T.x, 4, T.z, 'word');
    this.at(t + 0.32, () => w.fx.blaze.mood(false));
  }
  /** 体の移動と持ち替え。骨より先に済ませる */
  private move(b: Beat) {
    const { p, w, target: T } = this;
    if (b.do === 'dash') {
      // 相手をはさんで反対側へ抜ける
      const a = dirTo(p.x, p.z, T.x, T.z) + rand(-0.7, 0.7),
        r = T.radius + 1.5;
      w.fx.blaze.ghost(p.model, 0.4);
      p.x = T.x + Math.sin(a) * r;
      p.z = T.z + Math.cos(a) * r;
      w.stage.move(p, p.radius);
      this.sx = p.x;
      this.sz = p.z;
      this.passed = b.t;
      p.dir = a;
    } else if (b.do === 'step') {
      const base = dirTo(T.x, T.z, this.cx, this.cz),
        a0 = dirTo(T.x, T.z, p.x, p.z);
      // 近い側から回る。真正面から真裏へは、左から
      let d = (base + b.a - a0) % (Math.PI * 2);
      if (d > Math.PI + 0.01) d -= Math.PI * 2;
      if (d < -Math.PI - 0.01) d += Math.PI * 2;
      this.slide = {
        t: b.t,
        sec: b.sec,
        a0,
        a1: b.pass ? a0 : a0 + d,
        r0: Math.hypot(p.x - T.x, p.z - T.z),
        r1: b.pass ? -b.r : b.r,
      };
      // 抜けた後は、振り返らずに終わる
      if (b.pass) this.passed = this.d.time;
      this.ghostT = 0;
      audio.sfx('swing');
    } else if (b.do === 'stow') p.weapon?.held.stow();
    else if (b.do === 'take') p.weapon?.held.take();
  }
  private closeRealm() {
    if (!this.w.realm) return;
    this.w.realm = false;
    this.w.fx.realm.close();
    this.w.fx.flash = 0.8;
    audio.sfx('break');
  }
  /** 1こま進める。終わったら true */
  update(t: number, dt: number): boolean {
    const p = this.p,
      w = this.w,
      d = this.d,
      T = this.target,
      B = w.fx.blaze;
    this.t = t;
    // 段階は、最初の当たり → 決めの一撃 → 余韻 で進む
    p.line.step(t - this.last, this.last - this.first, d.time - this.last);
    while (this.i < this.beats.length && this.beats[this.i].t <= t) {
      const b = this.beats[this.i++];
      this.move(b);
      this.show(() => this.run(b));
    }
    // 動かした先で次の予定が増えることがある
    const due = this.jobs.filter((j) => j.t <= t);
    this.jobs = this.jobs.filter((j) => j.t > t);
    if (due.length) this.show(() => due.sort((a, b) => a.t - b.t).forEach((j) => j.run()));
    // 姿勢
    let q = d.pose[0];
    for (const k of d.pose) if (k[0] <= t) q = k;
    p.model.pose(q[1], q[2] + (t - q[0]) * q[3], 30);
    p.model.brace.low = d.low && t >= d.low[0] && t < d.low[1] ? 1 : 0;
    // 位置
    if (d.fly && t >= d.fly[0][0]) {
      const F = d.fly,
        a = dirTo(T.x, T.z, this.cx, this.cz),
        L0 = Math.hypot(this.cx - T.x, this.cz - T.z),
        far = (f: (typeof F)[number]) => (f[2] === undefined ? L0 : f[2] + T.radius);
      let i = 0;
      while (i < F.length - 1 && F[i + 1][0] <= t) i++;
      const A = F[i],
        Z = F[Math.min(F.length - 1, i + 1)],
        k = Z === A ? 1 : clamp((t - A[0]) / (Z[0] - A[0]), 0, 1),
        e = Z[1] < A[1] ? k * k : 1 - (1 - k) ** 2,
        L = lerp(far(A), far(Z), e);
      this.y = lerp(A[1], Z[1], e);
      p.x = T.x + Math.sin(a) * L;
      p.z = T.z + Math.cos(a) * L;
      w.stage.move(p, p.radius);
      if (Z[1] !== A[1] && k < 1 && (this.ghostT -= dt) <= 0) {
        this.ghostT = 0.05;
        this.show(() => B.ghost(p.model, 0.35));
      }
      if (this.y > 0.5 && k < 1 && Z[1] < A[1]) B.streak(p.x, this.y + 1.6, p.z, 2.2, 1.57, this.el, 0.12);
    }
    const S = this.slide;
    if (S) {
      const k = Math.min(1, (t - S.t) / S.sec),
        e = ease(k),
        a = lerp(S.a0, S.a1, e),
        L = lerp(S.r0, S.r1, e);
      p.x = T.x + Math.sin(a) * L;
      p.z = T.z + Math.cos(a) * L;
      w.stage.move(p, p.radius);
      if (S.r1 < 0) p.dir = S.a0 + Math.PI;
      if ((this.ghostT -= dt) <= 0) {
        this.ghostT = S.sec / 4;
        this.show(() => B.ghost(p.model, 0.4));
      }
      if (k >= 1) {
        this.slide = null;
        this.sx = p.x;
        this.sz = p.z;
        // 斬り抜けた勢いのまま、相手を前へ飛ばす
        if (S.r1 < 0) {
          this.sx = this.cx;
          this.sz = this.cz;
        }
      }
    }
    // すれ違った直後だけは駆け抜けた向きのまま。宙にいる間は、必ず相手を向く
    if (Math.hypot(T.x - p.x, T.z - p.z) > 0.3) {
      const a = dirTo(p.x, p.z, T.x, T.z);
      if (this.y > 0.2 || t > this.passed + PASS) p.dir = turnTo(p.dir, a, DIVE.turn * 1.6 * dt);
    }
    if (t < this.aura) B.aura(p.x, this.y, p.z, PLAIN_LIGHT, 0.7, 2);
    if (this.orb && t >= this.orb.t0 && t < this.orb.t1) {
      const o = this.orb,
        k = (t - o.t0) / (o.t1 - o.t0),
        x = p.x + Math.sin(p.dir) * 0.62,
        z = p.z + Math.cos(p.dir) * 0.62,
        y = this.y + 1.15;
      if (Math.floor(t * 14) !== Math.floor((t - dt) * 14)) B.flare(x, y, z, 0.4 + o.r * k, this.el, 0.16);
      for (let i = 0; i < 2; i++) {
        const a = rand(0, 6.28),
          e = rand(-1, 1),
          r = 2.2;
        B.puff(
          x + Math.cos(a) * r,
          y + e * r,
          z + Math.sin(a) * r,
          [-Math.cos(a) * r * 3.2, -e * r * 3.2, -Math.sin(a) * r * 3.2],
          0.3,
          0.05,
          this.el.b,
          3,
          0,
          0,
          0,
          0,
        );
      }
      w.fx.addShake(0.08 * k);
    }
    this.camera(t);
    if (t >= d.time) {
      this.end();
      return true;
    }
    return false;
  }
  private camera(t: number) {
    const C = this.d.cam,
      p = this.p,
      T = this.target;
    let i = 0;
    while (i < C.length - 1 && C[i + 1][0] <= t) i++;
    const A = C[i],
      Z = C[Math.min(C.length - 1, i + 1)],
      cutNext = Z[6] === 1,
      k = Z === A || cutNext ? 0 : ease(clamp((t - A[0]) / (Z[0] - A[0]), 0, 1)),
      m = (n: number) => lerp(A[n] as number, Z[n] as number, k);
    // 台本の5番目は、どちらを写すか。0 に近ければ主人公だけ、1 に近ければ相手だけ、間なら2人を斜め後ろから
    const base = dirTo(this.cx, this.cz, T.x, T.z) + Math.PI,
      gap = Math.hypot(T.x - p.x, T.z - p.z),
      who = A[5] as number,
      one = who < 0.12 || who > 0.7,
      yaw = base + (one ? m(1) : shoulder(gap)),
      hero = { x: p.x, y: Math.max(0, this.y), z: p.z, h: p.model.height },
      foe = { x: T.x, y: Math.max(0, T.y), z: T.z, h: T.model.height },
      q = frame(
        one ? [who < 0.12 ? hero : foe] : [hero, foe],
        yaw,
        one ? clamp(Math.atan2(m(3) - m(4), m(2)), -0.2, 0.9) : 0.24,
        54,
        this.w.cam.cam.aspect,
        { min: one ? m(2) * 1.12 : Math.max(3.6, m(2) >= 5 ? m(2) : 0) },
      );
    this.w.cam.shot = { ...q, yaw, fov: 54 };
    // 写す相手や向きが変わる所は、滑らせずに切り替える
    if (t < 0.02 || (A[6] === 1 && t - A[0] < 0.02)) this.w.cam.cut();
  }
  private gone = false;
  /** 途中でやめるときも、必ず後片付けをする */
  end() {
    if (this.gone) return;
    this.gone = true;
    this.ended = true;
    this.jobs = [];
    this.p.line.end();
    if (this.p.weapon) this.p.weapon.held.strict = false;
    this.p.model.brace.low = 0;
    this.closeRealm();
    this.w.fx.finish.cancel();
    this.w.fx.blaze.mood(false);
    if (this.d.cat) this.w.cat.leave();
    this.w.cam.shot = null;
    if (this.w.living.length) this.p.weapon?.held.take();
    this.y = 0;
  }
}
