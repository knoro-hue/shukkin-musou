import { audio } from '../audio/audio';
import {
  FINISH_FEEL,
  FINISH_ORDER,
  FINISH_PHASES,
  finishPhaseOf,
  lightOf,
  paletteOf,
  progressAt,
  type FinishPhase,
  type FinishPreset,
  type FinishSpan,
  type FinishVfx,
  type Palette,
} from '../config/finish';
import type { Element } from '../config/look';
import { clamp, rand } from '../core/math';
import type { P3 } from './blaze';
import { Dragon } from './dragon';
import type { Effects } from './effects';
import { CLOCK, paint, shapes } from './finishshapes';

/** 締めの光が見る、戦いの様子。位置は、形を出すその歩に読む */
export interface FinishScene {
  /** 技の属性の色 */ el: Element;
  /** 打つ側の手元 */ hand: () => P3;
  /** 当たる全員の、体の真ん中。先頭が狙った相手 */ foes: () => P3[];
}
export interface FinishPlan extends FinishSpan {
  spec: FinishVfx;
  /** いまから当たるまでの秒数 */ hit: number;
  /** 周りを暗くする深さ（0〜1） */ duck: number;
  /** 主な形を出さず、暗転・画角・反転・止めだけを受け持つ */ bare?: boolean;
  /** 段階に入った歩に呼ぶ。声・技ごとの光・字幕をつなぐ。BURST は当たる瞬間 */
  on?: Partial<Record<FinishPhase | 'BURST', () => void>>;
}
const HALF = Math.PI / 2,
  smooth = (k: number) => k * k * (3 - 2 * k),
  /** 型ごとの、手元から相手へ届くまでの最短の秒数。体で打つ技では、振り抜きの長さが優先する */
  REACH: Record<FinishPreset, number> = {
    black_dragon: 1,
    ice_pillars: 0.34,
    light_arrows: 0.4,
    slash_cross: 0.16,
    shockwave_ring: 0.16,
    void_collapse: 0.5,
  };
export const reachOf = (s: FinishVfx) => REACH[s.preset];

/**
 * 締めの光を進める、ただ1つの役。戦いと同じ時計で進み具合（0〜1）を作り、
 * 粒の収束・暗転・無音・集中線・主な形・画角・反転・止め・揺れ・残滓を、全てその値から出す。
 * 別の時計や、技からの直接の呼び出しは持たない
 */
export class FinishVFXRunner {
  private s = shapes();
  private dragon = new Dragon();
  private plan: FinishPlan | null = null;
  private scene!: FinishScene;
  private pal!: Palette;
  private el!: Element;
  /** 当たる瞬間を 0 とした秒 */ private t = 0;
  private done = -1;
  /** 仕掛けた歩。体の台本は次の歩から進むので、それに合わせて待つ */ private fresh = false;
  /** 当たりが入り、この歩で弾ける */ private due = false;
  private wait = 0;
  private hit = false;
  /** 次に粒を出すまでの秒数 */ private dust = 0;
  /** 0〜1。技の始まりから、残滓が消えるまで */ progress = 0;
  phase: FinishPhase | null = null;
  constructor(private fx: Effects) {
    this.s.group.add(this.dragon.group);
  }
  get group() {
    return this.s.group;
  }
  get on() {
    return !!this.plan;
  }
  get preset() {
    return this.plan?.spec.preset ?? null;
  }
  /** いまの技の、色の組に合わせた光の色 */
  get light(): Element | null {
    return this.plan && this.el;
  }
  /** いま描いている形の数 */
  get active() {
    const { layers, ball } = this.s;
    return layers.filter((l) => l.mesh.visible).length + +ball.visible + +this.dragon.group.visible;
  }
  /** 技の始まりに1度だけ呼ぶ。以後は update が進める */
  arm(plan: FinishPlan, scene: FinishScene) {
    this.clear();
    this.plan = plan;
    this.scene = scene;
    this.pal = paletteOf(plan.spec.palette, scene.el);
    this.el = lightOf(this.pal, scene.el);
    this.t = -plan.hit;
    this.fresh = true;
    paint(this.pal);
  }
  /** 締めの当たりが入った。数字と同じ歩で、反転・止め・揺れを出す */
  land() {
    if (!this.plan || this.hit) return;
    this.t = 0;
    this.due = true;
  }
  /** 途中で打ち切る。出ている形は、残滓の段階へ送って消す */
  cancel() {
    if (!this.plan) return;
    if (this.progress < FINISH_PHASES.STRIKE[0]) this.clear();
    else {
      this.hit = true;
      this.done = Math.max(this.done, FINISH_ORDER.indexOf('IMPACT'));
      this.t = Math.max(this.t, this.plan.impact);
    }
  }
  clear() {
    this.plan = null;
    this.phase = null;
    this.progress = 0;
    this.done = -1;
    this.wait = 0;
    this.hit = this.due = false;
    this.fx.duck = this.fx.fov = 0;
    for (const l of this.s.layers) l.clear();
    this.s.ball.visible = this.s.gloom.visible = false;
    this.dragon.hide();
  }
  /** 骨と段階の合図が済んだ後に、1歩ずつ進める。dt は戦いの時計 */
  update(dt: number) {
    const P = this.plan;
    if (!P) return;
    if (this.fresh) this.fresh = false;
    else if (!this.due) this.t += dt;
    // 当たる歩は、数字を出す側（land）が決める。来なければ、少し待ってから自分で当てる
    if (!this.hit && !this.due && this.t > -1e-4 && (this.wait += dt) < 0.1) this.t = -1e-4;
    this.progress = progressAt(this.t, P);
    this.phase = finishPhaseOf(this.progress);
    // 1歩で段階をまたいでも、合図は1つも抜かさず順に出す
    const now = FINISH_ORDER.indexOf(this.phase);
    while (this.done < now) {
      const k = FINISH_ORDER[++this.done];
      if (k === 'RECOVERY' && !this.hit) this.burst();
      this.enter(k);
      P.on?.[k]?.();
      if (this.plan !== P) return;
    }
    if (!this.hit && this.t >= 0) this.burst();
    this.draw(P, dt);
    if (this.progress >= 1) this.clear();
  }

  private enter(k: FinishPhase) {
    const { fx } = this,
      P = this.plan!;
    if (P.bare) return;
    if (k === 'HOLD') {
      fx.focus(FINISH_FEEL.hold);
      audio.hush(FINISH_FEEL.hold);
    } else if (k === 'STRIKE') {
      if (SHOWN.STRIKE.includes(P.spec.preset)) this.build();
    } else if (k === 'IMPACT') {
      if (SHOWN.IMPACT.includes(P.spec.preset)) this.build();
    } else if (k === 'RECOVERY') this.residue();
  }
  /** 当たる瞬間。反転・止め・揺れを、同じ歩に重ねる */
  private burst() {
    const { fx } = this,
      P = this.plan!,
      big = P.spec.hitStopMs / 280;
    this.hit = true;
    this.due = false;
    fx.invert(FINISH_FEEL.invert);
    fx.hitStop(P.spec.hitStopMs / 1000);
    fx.addShake(0.3 + big * 0.4);
    audio.land();
    if (P.spec.preset === 'light_arrows' && !P.bare)
      for (const f of this.scene.foes()) {
        // 着弾の、十字の鋭い閃光
        for (const a of [0, HALF]) fx.blaze.streak(f.x, f.y, f.z, 2.6 * P.spec.size, a, this.el, 0.2, 0.035);
      }
    P.on?.BURST?.();
  }

  /** 主な形を置く。ここから先は、時計の値だけで動く */
  private build() {
    const { s, scene, fx } = this,
      { spec } = this.plan!,
      hand = scene.hand(),
      foes = scene.foes(),
      T = foes[0],
      z = spec.size,
      dir = Math.atan2(T.x - hand.x, T.z - hand.z),
      each = Math.max(1, Math.ceil(spec.n / foes.length));
    switch (spec.preset) {
      case 'black_dragon':
        this.dragon.aim(hand, T, z);
        for (const k of [0, 1, 2])
          s.rings.add(
            [hand.x, hand.y, hand.z, 0.7 + k * 0.4],
            [Math.sin(dir), 0, Math.cos(dir), -1 + k * 0.05],
            [0.4, 0.07, k, 0],
          );
        audio.sfx('heavy', 'psy');
        break;
      case 'ice_pillars':
        for (const f of foes)
          for (let i = 0; i < each; i++) {
            // 中心の1本は高く、周りは外へ傾く
            const a = (i / Math.max(1, each - 1)) * 6.283 + rand(-0.25, 0.25),
              r = i ? rand(0.55, 1.25) * z : 0.1,
              h = (i ? rand(1.0, 1.9) : 2.7) * z;
            s.pillars.add(
              [f.x + Math.sin(a) * r, 0, f.z + Math.cos(a) * r, h],
              [a, i ? rand(0.25, 0.6) : 0.12, i ? ((each - i) / each) * 0.72 : 0.8, rand(0, 9)],
              [(i ? rand(0.16, 0.27) : 0.34) * z, 0, 0, 0],
            );
          }
        break;
      case 'light_arrows': {
        const up = spec.tilt ?? 0,
          floor = up < 0,
          far = 7.5;
        foes.forEach((f, q) => {
          for (let i = 0; i < each; i++) {
            const last = i === each - 1,
              a = (i / each) * 6.283 + q,
              w = last ? 0 : 0.5 * z,
              to: [number, number, number] = [
                f.x + Math.cos(a) * w,
                f.y + (last ? 0 : rand(-0.45, 0.45)),
                f.z + Math.sin(a) * w,
              ],
              // 0 は手元から、上向きは床の下から、そのほかは手前の空から
              from: [number, number, number] =
                up === 0
                  ? [
                      hand.x + Math.cos(dir) * rand(-0.7, 0.7),
                      hand.y + rand(-0.1, 0.8),
                      hand.z - Math.sin(dir) * rand(-0.7, 0.7),
                    ]
                  : floor
                    ? [to[0] + Math.cos(a) * 0.8, -1.4, to[2] + Math.sin(a) * 0.8]
                    : [
                        to[0] - Math.sin(dir) * Math.cos(up) * far + Math.cos(a) * 1.6,
                        to[1] + Math.sin(up) * far,
                        to[2] - Math.cos(dir) * Math.cos(up) * far + Math.sin(a) * 1.6,
                      ];
            // 床からの矢は、相手を貫いて上へ抜ける
            if (floor) to[1] += rand(0.3, 1.1);
            const len = 0.42,
              at = last ? 1 - len : (i / each) * (1 - len),
              size = (last ? 0.95 : 0.7) * z;
            s.arrows.add([...from, size], [...to, at], [len, rand(0, 9), 0, 0]);
            for (const g of [0, Math.PI]) s.ribbons.add([...from, size], [...to, at], [len, 0, 0.16 * z, g + i]);
          }
          s.rings.add(
            [f.x, f.y, f.z, 1.7 * z],
            [floor ? 0 : Math.sin(dir), floor ? 1 : 0.25, floor ? 0 : Math.cos(dir), 0],
            [0.32, 0.05, 0, 0],
          );
        });
        break;
      }
      case 'slash_cross': {
        const mid = spec.tilt ?? 0,
          fan = spec.fan ?? 0,
          wind = this.el.kind === 'wind';
        for (const f of foes)
          for (let i = 0; i < each; i++) {
            const k = each > 1 ? i / (each - 1) - 0.5 : 0,
              // 平行に近い線は、縦にずらして並べる
              off = fan < 0.6 && each > 1 ? k * 0.7 * z : each > 2 ? rand(-0.25, 0.25) * z : 0;
            s.slashes.add(
              [f.x, f.y + off, f.z, mid + k * fan],
              [
                1.9 * z * (1 - Math.abs(k) * 0.15),
                (0.075 - Math.min(0.04, each * 0.003)) * Math.sqrt(z) * (wind ? 0.3 : 0.7),
                (i * 0.14) / each,
                i % 2 ? -0.07 : 0.07,
              ],
            );
            // 風は、線ではなく、飛び抜ける空気の刃が切る
            if (wind && i < 6) fx.sever(f.x, f.y + off, f.z, dir + k * 0.5, mid + k * fan, 1.05 * Math.sqrt(z), 15);
          }
        break;
      }
      case 'shockwave_ring': {
        const lay = !!spec.flat;
        for (let i = 0; i < spec.n; i++) {
          // 打った向きへ、体を抜けて進みながら広がる
          const go = lay ? 0 : i * 0.62;
          if (this.el.kind !== 'light') {
            // 空気の圧が、体を抜けて走る
            if (lay) fx.air.ring(T.x, 0.12 + i * 0.1, T.z, 0, (2.3 + i * 0.5) * z, 0.45, 1.2, true);
            else
              fx.air.ring(
                T.x + Math.sin(dir) * go,
                T.y,
                T.z + Math.cos(dir) * go,
                dir,
                (0.85 + i * 0.32) * z,
                0.4,
                1.3,
              );
            continue;
          }
          s.rings.add(
            [
              T.x + Math.sin(dir) * go,
              lay ? 0.12 + i * 0.1 : T.y,
              T.z + Math.cos(dir) * go,
              (lay ? 2.3 + i * 0.5 : 0.85 + i * 0.32) * z,
            ],
            [lay ? 0 : Math.sin(dir), lay ? 1 : 0.04, lay ? 0 : Math.cos(dir), i * 0.045],
            [0.4, (0.13 - i * 0.012) * z, i, 0],
          );
        }
        if (this.el.kind !== 'light') {
          fx.air.shock(T.x, T.y, T.z, 2.2 * z, 0.5, 1.2);
          fx.ring(T.x, T.z, 2.6 * z);
          if (spec.crack) fx.blaze.crack(T.x, T.z, 2 * z, this.el, 2);
          break;
        }
        if (!lay && spec.n > 4) s.rings.add([T.x, 0.1, T.z, 3 * z], [0, 1, 0, 0.03], [0.45, 0.12, 0, 0]);
        if (spec.crack) s.cracks.add([T.x, 0.04, T.z, 2.5 * z], [rand(0, 1), 0, 13, 0]);
        break;
      }
      case 'void_collapse':
        this.swell(T, z);
        break;
    }
    fx.blaze.light(T.x, T.z, 3.5 * z, this.pal.rim, 0.8);
  }
  /** 虚空の球と、その外を回る歪んだ輪 */
  private swell(T: P3, z: number) {
    const { s } = this;
    s.ball.visible = s.gloom.visible = true;
    s.bob.uC.value.set(T.x, T.y, T.z);
    s.bob.uR.value = 0;
    for (const [i, n] of (
      [
        [0.2, 1, 0.3],
        [0.9, 0.5, -0.2],
        [-0.6, 0.7, 0.6],
      ] as const
    ).entries())
      s.rings.add([T.x, T.y, T.z, (1.16 + i * 0.16) * z], [...n, 0], [1, 0.05, i * 2, 1]);
  }

  private draw(P: FinishPlan, dt: number) {
    const { fx, s } = this,
      { spec } = P,
      F = FINISH_FEEL,
      t = this.t,
      run = P.strike + F.squeeze,
      uF = clamp((t + run) / run, 0, 1),
      uX = clamp((t - P.impact) / P.rest, 0, 1);
    CLOCK.uF.value = uF;
    CLOCK.uH.value = t;
    CLOCK.uX.value = uX;
    CLOCK.uT.value = t + 20;
    // 当たる直前に縮み、当たって戻る量
    const grip = t < 0 ? clamp(1 + this.t / F.squeeze, 0, 1) : 0;
    // 背景は溜めで沈み、残滓とともに戻る。画角は放つ間だけ開く
    const p = this.progress,
      back = 1 - smooth(clamp((p - FINISH_PHASES.RECOVERY[0]) / 0.14, 0, 1));
    fx.duck = P.duck * smooth(clamp(p / FINISH_PHASES.HOLD[0], 0, 1)) * back;
    fx.fov = (fx.shakeOn ? 1 : 0.4) * spec.fovKick * smooth(clamp((this.t + run) / 0.12, 0, 1)) * back;
    if (!P.bare && this.phase === 'ANTICIPATION' && (this.dust -= dt) <= 0) {
      this.dust = 0.05;
      const h = this.scene.hand(),
        n = 3 + Math.round(7 * p);
      fx.blaze.converge(h.x, h.y, h.z, n, 2.2, this.el);
    }
    if (P.bare) return;
    if (spec.preset === 'void_collapse' || spec.preset === 'black_dragon') {
      const T = this.scene.foes()[0],
        dragon = spec.preset === 'black_dragon';
      if (this.t < 0 && T) s.bob.uC.value.set(T.x, T.y, T.z);
      if (dragon) {
        // 相手を呑み、中心へ縮み、黒い塊になって膨らむ
        if (t < 0) this.dragon.draw(smooth(Math.min(1, uF * 1.06)), grip, CLOCK.uT.value);
        else this.dragon.hide();
        const on = t >= 0;
        s.ball.visible = s.gloom.visible = on;
        s.bob.uR.value = on ? spec.size * (0.75 + 1.35 * (1 - (1 - clamp(t / 0.2, 0, 1)) ** 3)) : 0;
      } else {
        const k = clamp(t / (P.impact * 0.8), 0, 1);
        // 外へは散らさず、中心へ吸い込まれて消える
        s.bob.uR.value = spec.size * (1 - (1 - uF) ** 2) * (1 - grip * 0.25) * (1 - k * k * (3 - 2 * k)) * 1.15;
        if (t >= 0 && k < 0.8 && (this.dust -= dt) <= 0) {
          this.dust = 0.04;
          fx.blaze.converge(s.bob.uC.value.x, s.bob.uC.value.y, s.bob.uC.value.z, 4, 1.8 * spec.size, this.el);
        }
        s.ball.visible = s.gloom.visible = s.bob.uR.value > 0.02;
      }
    }
  }
  /** 属性ごとの残滓。形が欠けて消える間、これだけが残る */
  private residue() {
    const B = this.fx.blaze,
      { dust, rim, deep, main } = this.pal,
      z = this.plan!.spec.size;
    for (const f of this.scene.foes().slice(0, 3)) {
      const each = (n: number, run: (x: number, y: number, z: number) => void) => {
        for (let i = 0; i < n; i++) {
          const a = rand(0, 6.283),
            r = rand(0.1, 1.1) * z;
          run(f.x + Math.cos(a) * r, Math.max(0.1, f.y + rand(-0.9, 0.7)), f.z + Math.sin(a) * r);
        }
      };
      if (dust === 'soot') {
        // 黒い煤と、わずかな火の粉が昇る
        each(16, (x, y, q) =>
          B.puff(
            x,
            y,
            q,
            [rand(-0.3, 0.3), rand(0.7, 1.9), rand(-0.3, 0.3)],
            rand(0.5, 1),
            rand(0.05, 0.13),
            deep,
            1,
            2,
            0.8,
            -0.6,
            0.6,
          ),
        );
        each(9, (x, y, q) =>
          B.puff(
            x,
            y,
            q,
            [rand(-0.4, 0.4), rand(1.2, 2.8), rand(-0.4, 0.4)],
            rand(0.4, 0.9),
            0.025,
            rim,
            1.4,
            0,
            0,
            -0.5,
            0.8,
          ),
        );
      } else if (dust === 'ice') {
        // 角張った氷片が落ち、冷気が床を這う
        each(16, (x, y, q) =>
          B.puff(
            x,
            y,
            q,
            [rand(-2.4, 2.4), rand(0.8, 3.4), rand(-2.4, 2.4)],
            rand(0.5, 0.9),
            rand(0.07, 0.18),
            Math.random() < 0.5 ? rim : main,
            1,
            2,
            0.35,
            8,
            1.2,
          ),
        );
        each(6, (x, _, q) =>
          B.puff(
            x,
            0.2,
            q,
            [rand(-0.9, 0.9), 0.15, rand(-0.9, 0.9)],
            rand(0.5, 0.8),
            rand(0.5, 0.8),
            rim,
            0.75,
            1,
            0.5,
            0,
            1.4,
          ),
        );
      } else if (dust === 'mote')
        each(18, (x, y, q) =>
          B.puff(
            x,
            y,
            q,
            [rand(-0.5, 0.5), rand(0.3, 1.5), rand(-0.5, 0.5)],
            rand(0.5, 1),
            rand(0.02, 0.04),
            rim,
            1.2,
            0,
            0,
            -0.3,
            1.2,
          ),
        );
      else B.sparks(f.x, f.y, f.z, 14, this.el, 6, 0.9);
    }
  }
}
/** 形を出し始める段階。体で打つ型は、刃や拳が届いてから出す */
const SHOWN: Record<'STRIKE' | 'IMPACT', FinishPreset[]> = {
  STRIKE: ['black_dragon', 'ice_pillars', 'light_arrows', 'void_collapse'],
  IMPACT: ['slash_cross', 'shockwave_ring'],
};
