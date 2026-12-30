import type * as THREE from 'three';
import { Vector3 } from 'three';
import { dirTo, wrap } from '../core/math';
import type { Focus } from './camera';
import { frame, shoulder, type Body } from './framing';

interface Who {
  x: number;
  z: number;
  y: number;
  model: { height: number };
}
type Pair = [number, number];
/** 1カット。どの値も [始まり, 終わり]。yaw 0 は攻める側の真後ろ、π で真正面 */
export interface Shot {
  yaw: Pair;
  dist: Pair;
  height: Pair;
  /** 見る高さ */ look: Pair;
  /** 0 で攻める側、1 で相手を中心に写す */ on: Pair;
  fov: Pair;
  roll?: Pair;
  /** 下の命令に重ならないよう、上へ寄せる割合 */ shift?: number;
  /**
   * 何を画面に収めるか。書かなければ、主人公と相手の両方を、斜め後ろから写す。
   * hero は主人公だけ、foe は相手だけ、mark は宙の火の玉や龍など。書いたときは yaw の向きから写す
   */
  see?: readonly ('hero' | 'foe' | 'mark' | 'crowd')[];
  /** 引きを、どの武器のどの技でも同じにする。宙や遠くへ行った人は追わない */ even?: boolean;
  /** 切り替えた時に相手がいた所を、画面の真ん中に据え続ける。渦に巻かれても飛ばされても追わない */ spot?: boolean;
  /** 頭の上に空ける高さ（m）。背後の霊や、降ってくる光まで入れる */ tall?: number;
  /** 宙に浮いていても、足元の床から入れる */ root?: boolean;
  /** 床すれすれから見上げる */ low?: boolean;
  /** 主人公の背後に大きな霊が立つ場面。その体で相手が隠れないよう、横へ開く角度 */ open?: number;
  sec: number;
  /** 手持ちの揺れ */ hand?: number;
  /** そのとき、カメラ自身が昇る割合 */ lift?: number;
  /** 宙にいる人を、どこまで追って見上げるか */ rise?: number;
}
const s = (q: Partial<Shot> & Pick<Shot, 'yaw' | 'dist' | 'height'>): Shot => ({
  look: [1.05, 1.05],
  on: [0.5, 0.5],
  fov: [50, 50],
  sec: 1,
  hand: 1,
  ...q,
});
/** 構図の一覧 */
export const SHOTS = {
  /** 命令を選ぶ間。肩越しに、ゆっくり回り込む */
  think: s({
    yaw: [0.34, 0.52],
    dist: [4.7, 4.4],
    height: [2.2, 2.0],
    on: [0.45, 0.45],
    look: [0.98, 0.95],
    fov: [47, 47],
    shift: 0.06,
    sec: 9,
  }),
  /** 猫の番。足元の高さから、猫の背中ごしに相手を見上げる */
  cat: s({
    yaw: [0.12, 0.26],
    dist: [2.3, 2.15],
    height: [0.66, 0.6],
    on: [0.12, 0.12],
    look: [0.62, 0.62],
    fov: [52, 50],
    shift: 0.17,
    sec: 7,
    hand: 0.6,
  }),
  /** 猫が飛びかかる。真横の低い所から、相手の側へ流れる */
  pounce: s({
    yaw: [1.1, 1.5],
    dist: [3.4, 3],
    height: [0.5, 0.6],
    on: [0.35, 0.85],
    look: [0.85, 1.1],
    fov: [58, 50],
    roll: [0.08, 0],
    sec: 0.5,
  }),
  /** 走り込む。地面すれすれで追う */
  dash: s({
    yaw: [0.28, 0.75],
    dist: [2.5, 3.1],
    height: [0.42, 0.7],
    on: [0.05, 0.5],
    look: [0.95, 1.1],
    fov: [68, 58],
    roll: [0.1, 0],
    sec: 0.4,
  }),
  /** 技の名乗り。引いた所から、溜める姿へ一気に寄る */
  open: s({
    see: ['hero'],
    yaw: [2.75, 2.2],
    dist: [5, 1.75],
    height: [0.5, 0.95],
    on: [0.2, 0],
    look: [1.1, 1.3],
    fov: [60, 38],
    roll: [0.14, 0.02],
    sec: 0.36,
    hand: 0.6,
  }),
  /** 術の詠唱。後ろから、右を向いた横顔と本、奥に相手 */
  recite: s({
    see: ['hero'],
    yaw: [0.02, 0.2],
    dist: [3.3, 2.5],
    height: [1.05, 1.2],
    on: [0.1, 0.08],
    look: [1.2, 1.25],
    fov: [46, 40],
    sec: 1.4,
    hand: 0.5,
  }),
  /** 術の発動。右の斜め前から、相手へ伸びる左手を写す */
  cast: s({
    yaw: [0.62, 0.86],
    dist: [2, 2.3],
    height: [0.9, 1],
    on: [0.16, 0.24],
    look: [1.25, 1.2],
    fov: [52, 50],
    roll: [0.07, 0.02],
    sec: 0.6,
    hand: 0.5,
  }),
  /** 術の溜め。差し出した左手へ、じわりと寄る */
  gather: s({
    yaw: [0.72, 0.8],
    dist: [2.4, 2.05],
    height: [1.05, 1.15],
    on: [0.18, 0.16],
    look: [1.32, 1.38],
    fov: [50, 42],
    roll: [0.02, 0.05],
    sec: 0.5,
    hand: 0.3,
  }),
  /** 術の解放。手元から一気に引き、画角を広げて、飛んでいく先まで写す */
  unleash: s({
    see: ['foe'],
    yaw: [0.74, 0.46],
    dist: [1.7, 4.1],
    height: [0.95, 0.7],
    on: [0.2, 0.42],
    look: [1.3, 1.2],
    fov: [44, 68],
    roll: [0.05, -0.04],
    sec: 0.42,
    hand: 0.7,
  }),
  /** 大技のため。背中ごしに見上げ、手前の体を大きく、相手を奥に置く */
  brace: s({
    yaw: [1.05, 0.88],
    dist: [3.9, 2.4],
    height: [0.34, 0.42],
    on: [0.12, 0.1],
    look: [1.3, 1.35],
    fov: [66, 60],
    roll: [0.12, 0.05],
    sec: 0.45,
    hand: 0.5,
  }),
  /** 跳び上がって構える。同じ高さの斜め前から */
  hang: s({
    yaw: [2.5, 2.25],
    dist: [3.1, 2.45],
    height: [1.35, 1.2],
    on: [0.02, 0.04],
    look: [1.45, 1.55],
    fov: [58, 52],
    roll: [0.1, 0.04],
    sec: 0.55,
    hand: 0.5,
  }),
  /** 当たった瞬間。地面すれすれから見上げ、吹き飛ぶ相手を追う */
  impact: s({
    yaw: [1.35, 1.6],
    dist: [2.7, 4.3],
    height: [0.24, 0.5],
    on: [0.5, 0.72],
    look: [1.4, 1.2],
    fov: [72, 54],
    roll: [-0.2, -0.03],
    sec: 0.8,
    hand: 0.6,
  }),
  /** 続けて打つ間。順に切り替える */
  hits: [
    s({
      yaw: [1.15, 1.75],
      dist: [3.2, 2.7],
      height: [0.4, 0.6],
      look: [1.2, 1.12],
      fov: [60, 50],
      roll: [-0.08, 0],
      sec: 0.95,
    }),
    s({ yaw: [2.55, 2.15], dist: [3.1, 2.8], height: [0.5, 0.62], fov: [58, 52], roll: [0.1, 0.03], sec: 0.95 }),
    s({
      yaw: [0.35, 0.85],
      dist: [2.9, 2.7],
      height: [1.7, 1.35],
      on: [0.6, 0.6],
      fov: [56, 50],
      roll: [-0.07, 0],
      sec: 0.95,
    }),
    s({ yaw: [1.9, 1.2], dist: [3.9, 3.1], height: [2.7, 1.9], fov: [50, 46], sec: 0.95 }),
  ],
  /** 離れて撃つ。銃口の側と、着弾の側 */
  aim: [
    s({
      yaw: [0.38, 0.52],
      dist: [2.5, 2.3],
      height: [1.45, 1.35],
      on: [0.12, 0.12],
      look: [1.2, 1.2],
      fov: [52, 48],
      sec: 0.9,
    }),
    s({
      yaw: [2.62, 2.45],
      dist: [3, 2.8],
      height: [0.75, 0.9],
      on: [0.9, 0.9],
      fov: [58, 52],
      roll: [0.08, 0.02],
      sec: 0.9,
    }),
    s({
      yaw: [1.4, 1.1],
      dist: [2.6, 2.4],
      height: [0.8, 1],
      on: [0.08, 0.08],
      look: [1.1, 1.15],
      fov: [54, 48],
      sec: 0.9,
    }),
  ],
  /** 締めの一撃。低い所から見上げ、寄りながら画角を詰める */
  last: s({
    yaw: [2.2, 1.55],
    dist: [4.4, 2.8],
    height: [0.38, 0.5],
    look: [1.2, 1.15],
    fov: [62, 46],
    roll: [-0.13, 0.02],
    sec: 0.75,
  }),
  /** 背後へ回り込む間。地面すれすれから、相手の背中と走る主人公を見上げる */
  lurk: s({
    yaw: [1.25, 1.6],
    dist: [4, 3],
    height: [0.3, 0.38],
    on: [0.72, 0.6],
    look: [0.95, 1.15],
    fov: [62, 54],
    roll: [0.12, 0.04],
    sec: 0.6,
    hand: 0.5,
  }),
  /** 背後からの締め。2人を真横の低い所から写し、前へ崩れる先を空ける */
  stab: s({
    yaw: [1.75, 1.4],
    dist: [2.6, 3.5],
    height: [0.5, 0.42],
    on: [0.45, 0.8],
    look: [1.2, 1.05],
    fov: [50, 58],
    roll: [-0.12, -0.02],
    sec: 0.8,
    hand: 0.5,
  }),
  /** すれ違い。真横から、2人の全身と抜ける先までを広く */
  iai: s({
    yaw: [1.5, 1.62],
    dist: [5, 4.2],
    height: [0.6, 0.75],
    look: [1.05, 1.05],
    fov: [50, 46],
    roll: [-0.05, 0.03],
    sec: 0.8,
    hand: 0.5,
  }),
  /** 浮かせて刻む。見上げながら、横へ流れる */
  sky: s({
    yaw: [1.1, 1.7],
    dist: [3.6, 3.2],
    height: [0.3, 0.5],
    on: [0.5, 0.55],
    look: [1.5, 1.6],
    fov: [62, 54],
    roll: [0.12, -0.04],
    sec: 0.7,
  }),
  /** 斬撃の嵐。上から見下ろし、一気に引く */
  top: s({
    yaw: [1.2, 2.1],
    dist: [2.6, 5.2],
    height: [3, 3.4],
    on: [0.8, 0.75],
    look: [0.9, 1],
    fov: [62, 52],
    roll: [0.16, 0],
    sec: 1,
  }),
  /** 決まった後の余韻 */
  after: s({ yaw: [1.5, 1.95], dist: [3, 3.7], height: [0.5, 0.8], look: [1.1, 1], fov: [46, 50], sec: 1.1 }),
  /** 全体への技 */
  wide: s({ yaw: [0.9, 1.5], dist: [6.4, 5.2], height: [2.5, 1.5], fov: [56, 50], sec: 1.6 }),
  /**
   * 手付けの技。主人公の右側から外れず、打つ側と打たれる側の左右を最後まで入れ替えない。
   * 当たる瞬間には切り替えず、振り抜きに入る所で寄り始め、当たった後で引く
   */
  craft: {
    /** 名乗り。拳を引いた姿を、正面寄りの低い所から */ vow: s({
      see: ['hero'],
      yaw: [2.5, 2.3],
      dist: [3.1, 2.3],
      height: [0.7, 0.85],
      on: [0, 0],
      look: [1.1, 1.12],
      fov: [48, 40],
      roll: [0.06, 0.02],
      sec: 0.5,
      hand: 0.5,
    }),
    run: s({
      yaw: [1.0, 1.35],
      dist: [3.4, 2.9],
      height: [0.7, 0.85],
      on: [0.15, 0.5],
      look: [1, 1.02],
      fov: [54, 46],
      roll: [0.05, 0],
      sec: 0.6,
    }),
    /** 腹への1発。拳の入る所を、やや相手寄りの横から */ gut: s({
      yaw: [1.45, 1.66],
      dist: [3.1, 2.75],
      height: [0.8, 0.86],
      on: [0.52, 0.55],
      look: [0.92, 0.9],
      fov: [46, 42],
      roll: [-0.03, -0.05],
      sec: 0.35,
      hand: 0.5,
    }),
    /** 溜め。引いた拳を手前に入れ、低く回り込む */ coil: s({
      yaw: [1.6, 1.42],
      dist: [2.85, 3.1],
      height: [0.8, 0.5],
      on: [0.5, 0.42],
      look: [0.95, 0.96],
      fov: [44, 48],
      roll: [-0.04, 0.05],
      sec: 0.5,
      hand: 0.4,
    }),
    /** 締めの飛び膝。低い所から、昇る体を追って見上げる */ knee: s({
      yaw: [1.42, 1.56],
      dist: [3.2, 3.0],
      height: [0.5, 0.46],
      on: [0.45, 0.6],
      look: [1.0, 1.2],
      fov: [48, 42],
      roll: [0.05, -0.04],
      sec: 0.25,
      hand: 0.4,
    }),
    /** 飛んで行く相手を、決めの姿の横から見送る */ send: s({
      yaw: [1.5, 1.12],
      dist: [3.1, 3.7],
      height: [0.5, 0.7],
      on: [0.6, 0.5],
      look: [1.24, 0.95],
      fov: [44, 50],
      roll: [-0.03, 0],
      sec: 0.9,
      hand: 0.5,
    }),
  },
  /** 双刀の舞台。駆け抜けても、始めの向きを基準に、主人公の右側から写し続ける */
  blade: {
    /** 全体攻撃に共通の引き。主人公と敵の全員を、いつも同じくらいの大きさで写す */ all: s({
      see: ['crowd', 'mark', 'hero'],
      even: true,
      root: true,
      tall: 1.8,
      yaw: [0.62, 0.86],
      dist: [8.6, 8.6],
      height: [3.5, 3.5],
      look: [1, 1],
      fov: [58, 58],
      sec: 2.4,
      hand: 1,
    }),
    /** 術の全体攻撃。引きは同じまま、術の起きる所を真ん中に */ allspot: s({
      see: ['foe'],
      even: true,
      spot: true,
      yaw: [0.62, 0.86],
      dist: [8.6, 8.6],
      height: [3.5, 3.5],
      look: [1, 1],
      fov: [58, 58],
      sec: 2.4,
      hand: 1,
    }),
    /** 空へ巻き上げた全員を、同じ引きのまま追う */ allup: s({
      see: ['crowd'],
      even: true,
      yaw: [0.62, 0.86],
      dist: [8.6, 8.6],
      height: [1.4, 1.4],
      look: [1, 1],
      fov: [58, 58],
      sec: 2.4,
      hand: 1,
    }),
    /** 主人公の右後ろから、奥に相手を置いて */ rear: s({
      see: ['hero'],
      yaw: [0.52, 0.4],
      dist: [3.9, 3.4],
      height: [1.35, 1.25],
      look: [1.1, 1.1],
      fov: [54, 50],
      sec: 1.6,
      hand: 0.6,
    }),
    /** 暗転の中の技名だけを、動かさずに見せる */ plate: s({
      yaw: [1.5, 1.5],
      dist: [5, 4.95],
      height: [2.6, 2.6],
      on: [1, 1],
      look: [3.5, 3.5],
      fov: [52, 52],
      sec: 1,
      hand: 0,
    }),
    /** 四方から撃つ姿を、1枚に収めて見下ろす */ ambush: s({
      yaw: [1.1, 1.6],
      dist: [7.2, 6.4],
      height: [2.6, 2.3],
      on: [1, 1],
      look: [0.9, 1],
      fov: [54, 52],
      roll: [0.06, -0.03],
      sec: 1.2,
      hand: 1,
    }),
    /** 腕を交差した姿を、真正面から */ crossed: s({
      see: ['hero'],
      yaw: [2.86, 3.02],
      dist: [2.9, 2.2],
      height: [0.8, 0.95],
      on: [0, 0],
      look: [1.15, 1.25],
      fov: [54, 46],
      roll: [0.05, 0],
      sec: 1.2,
      hand: 0.8,
    }),
    /** 沈んで床を蹴り、飛び立つ体を追って見上げる */ takeoff: s({
      yaw: [0.75, 1.05],
      dist: [4.4, 4.9],
      height: [0.7, 0.5],
      on: [0.2, 0.3],
      look: [1.1, 1.2],
      fov: [56, 60],
      roll: [0.05, -0.03],
      sec: 0.4,
      rise: 0.95,
      lift: 0.3,
      hand: 0.6,
    }),
    /** さらに上の空から、宙の主人公ごしに、下の相手と床を見下ろす */ zenith: s({
      yaw: [0.5, 0.95],
      dist: [2.5, 2.1],
      height: [4.6, 4.0],
      on: [0.12, 0.12],
      look: [0.2, 0.5],
      fov: [62, 56],
      roll: [0.12, 0.02],
      sec: 1,
      rise: 1,
      lift: 1,
      hand: 0.8,
    }),
    /** 空の上の主人公を手前に、真下の相手と床を、ずっと上から見下ろす */ heavenly: s({
      yaw: [0.5, 0.8],
      dist: [5, 5.4],
      height: [6.4, 6],
      on: [0.3, 0.4],
      look: [0.4, 0.4],
      fov: [58, 58],
      sec: 2,
      hand: 1.2,
    }),
    /** 頭上に掲げた巨大な玉よりも、さらに上から見下ろす */ crown: s({
      yaw: [0.5, 0.8],
      dist: [16.5, 17],
      height: [21, 22],
      on: [0.3, 0.4],
      look: [0.4, 0.4],
      fov: [58, 58],
      sec: 2,
      hand: 1,
    }),
    /** 真上から、落ちていく体を追いかける */ dunk: s({
      yaw: [0.9, 1.15],
      dist: [2.9, 3.6],
      height: [4.2, 3.4],
      on: [0.3, 0.4],
      look: [0.3, 0.6],
      fov: [60, 60],
      roll: [0, -0.06],
      sec: 0.4,
      rise: 1,
      lift: 1,
      hand: 0.8,
    }),
    /** 宙に浮いた相手を、撃つ背中ごしに見上げる */ skeet: s({
      yaw: [0.42, 0.62],
      dist: [3.5, 4],
      height: [0.55, 0.6],
      on: [0.3, 0.4],
      look: [1.3, 1.3],
      fov: [60, 58],
      roll: [0.05, -0.02],
      sec: 0.9,
      rise: 0.8,
      lift: 0.05,
      hand: 0.6,
    }),
    /** 相手の脇を回り込む姿を、離れて最後まで追う */ orbit: s({
      yaw: [0.62, 1.3],
      dist: [5.2, 4.4],
      height: [1.5, 1.3],
      on: [0.34, 0.6],
      look: [1.0, 1.1],
      fov: [54, 52],
      roll: [0.03, 0],
      sec: 0.8,
      hand: 0.5,
    }),
    /** えぐれた床と、降り立った2人を、斜め上から */ crater: s({
      yaw: [0.9, 1.3],
      dist: [4.8, 5.8],
      height: [1.7, 1.9],
      on: [0.6, 0.6],
      look: [0.9, 1.35],
      fov: [58, 56],
      sec: 1.4,
      hand: 1,
    }),
    /** 分身に囲まれた相手のまわりを、速く回る */ swarm: s({
      yaw: [0.7, 2.3],
      dist: [3.9, 3.5],
      height: [0.8, 1.2],
      on: [1, 1],
      look: [1.15, 1.1],
      fov: [60, 56],
      roll: [0.08, -0.06],
      sec: 1.4,
      hand: 1.4,
    }),
    /** 命じる主人公の肩ごしに、前で殴る幻影を見上げる */ titan: s({
      see: ['hero', 'mark', 'foe'],
      low: true,
      yaw: [0.72, 1.05],
      dist: [4.4, 4.2],
      height: [0.45, 0.5],
      look: [1.6, 1.6],
      fov: [60, 56],
      roll: [0.06, -0.04],
      sec: 1.6,
      hand: 2,
    }),
    /** 殴られる相手の背中ごしに、迫る幻影の顔と、降りそそぐ拳 */ titanB: s({
      see: ['mark', 'foe'],
      low: true,
      yaw: [2.62, 2.3],
      dist: [3.6, 3.3],
      height: [0.45, 0.5],
      look: [1.6, 1.6],
      fov: [60, 56],
      roll: [-0.08, 0.03],
      sec: 1.4,
      hand: 2,
    }),
    /** 真横から、幻影と相手だけに寄る */ titanC: s({
      see: ['mark', 'foe'],
      low: true,
      yaw: [-1.35, -1.7],
      dist: [3.4, 3.2],
      height: [0.45, 0.5],
      look: [1.6, 1.6],
      fov: [56, 52],
      roll: [0.05, -0.05],
      sec: 1.6,
      hand: 2,
    }),
    /** 空へ跳んだ体と、頭上で育つ玉を、下から */ aloft: s({
      yaw: [2.3, 2.62],
      dist: [4.4, 6.2],
      height: [0.5, 0.4],
      on: [0, 0],
      look: [1.5, 2.7],
      fov: [62, 70],
      roll: [0.08, -0.03],
      sec: 1.7,
      rise: 1,
      lift: 0.45,
      hand: 1,
    }),
    /** 投げ落とす。空の背中ごしに、地上の相手まで */ hurl: s({
      yaw: [0.7, 0.95],
      dist: [8.5, 8],
      height: [2.2, 1.2],
      on: [0.35, 0.75],
      look: [3.4, 1.8],
      fov: [68, 66],
      roll: [-0.06, 0.03],
      sec: 0.6,
      hand: 1.4,
    }),
    /** 相手の足元から吹く柱を、上まで見せる */ eruption: s({
      yaw: [0.95, 1.2],
      dist: [5, 6],
      height: [0.4, 0.5],
      on: [0.85, 0.78],
      look: [2.4, 2.4],
      fov: [66, 62],
      roll: [0.05, 0],
      sec: 1.2,
      hand: 1.4,
    }),
    /** 撃つ背中と相手を、1枚に収める */ barrel: s({
      yaw: [0.56, 0.74],
      dist: [3.6, 4.6],
      height: [1.2, 1.15],
      on: [0.3, 0.5],
      look: [1.2, 1.2],
      fov: [58, 60],
      roll: [0.04, -0.02],
      sec: 0.9,
      hand: 0.8,
    }),
    /** 闇の中、相手だけを真ん中に */ bloom: s({
      see: ['foe'],
      yaw: [1.5, 1.7],
      dist: [4.4, 3.9],
      height: [1.0, 1.0],
      on: [1, 1],
      look: [1.1, 1.1],
      fov: [54, 52],
      sec: 1.2,
      hand: 0.4,
    }),
    /** 背後に浮かぶ狼や侍まで入れて、足元から見上げる */ idol: s({
      see: ['hero'],
      tall: 2.3,
      yaw: [2.8, 2.6],
      dist: [4.6, 4],
      height: [0.3, 0.35],
      on: [0, 0],
      look: [1.75, 1.95],
      fov: [60, 58],
      roll: [0.04, -0.02],
      sec: 1.4,
      hand: 1,
    }),
    /** 雲のうずまく空を、床から見上げる */ heaven: s({
      see: ['foe'],
      root: true,
      tall: 5,
      low: true,
      yaw: [0.5, 0.8],
      dist: [5.4, 5],
      height: [0.5, 0.4],
      on: [0.7, 0.8],
      look: [4.5, 9.5],
      fov: [66, 74],
      roll: [0.05, -0.03],
      sec: 1.1,
      hand: 1,
    }),
    /** 宙の猫と、その下の相手を、低い所から1枚に収める */ catsky: s({
      see: ['mark', 'foe'],
      root: true,
      low: true,
      yaw: [2.5, 2.1],
      dist: [5, 6],
      height: [0.5, 0.6],
      on: [0.9, 1],
      look: [1.6, 2],
      fov: [58, 56],
      roll: [0.05, -0.03],
      sec: 1.4,
      hand: 1,
    }),
    /** 倒れた相手に乗った猫を、横から近くで */ catpress: s({
      see: ['mark', 'foe'],
      yaw: [1.9, 1.5],
      dist: [2.4, 2.2],
      height: [1.0, 0.9],
      on: [1, 1],
      look: [0.5, 0.5],
      fov: [54, 50],
      roll: [-0.05, 0.03],
      sec: 1.2,
      hand: 1.2,
    }),
    /** 頭上の雷雲だけを、床から見上げる */ stormhead: s({
      see: ['mark'],
      low: true,
      yaw: [0.4, 0.8],
      dist: [9, 7],
      height: [0.5, 0.4],
      on: [1, 1],
      look: [12, 14],
      fov: [62, 56],
      roll: [0.08, -0.04],
      sec: 1.6,
      hand: 1,
    }),
    /** 床から突き上がる巨大な槍と、その先で貫かれた相手を、1枚に収める */ impale: s({
      see: ['foe'],
      root: true,
      tall: 3.4,
      low: true,
      yaw: [1.0, 1.4],
      dist: [6, 8],
      height: [0.4, 0.5],
      on: [0.9, 1],
      look: [1.4, 3.6],
      fov: [62, 66],
      roll: [0.07, -0.03],
      sec: 0.7,
      rise: 0.5,
      hand: 1.3,
    }),
    /** 空から床まで、落ちる雷を1枚に収める */ struck: s({
      see: ['foe'],
      root: true,
      tall: 5,
      low: true,
      yaw: [1.1, 1.3],
      dist: [7.6, 8.4],
      height: [0.4, 0.5],
      on: [0.9, 0.9],
      look: [3.5, 2.6],
      fov: [68, 60],
      roll: [-0.05, 0.02],
      sec: 0.9,
      hand: 1.4,
    }),
    /** 相手の側へ寄って、弾ける光を見せる */ near: s({
      see: ['foe'],
      yaw: [0.95, 1.35],
      dist: [4.6, 5.4],
      height: [0.7, 0.95],
      on: [0.9, 0.9],
      look: [1.25, 1.4],
      fov: [58, 56],
      roll: [0.05, -0.02],
      sec: 1,
      hand: 1,
    }),
    /** 囲まれた相手の周りを、外から回る */ siegeA: s({
      see: ['foe'],
      tall: 1.5,
      yaw: [0.7, 1.5],
      dist: [6.8, 7.6],
      height: [1.2, 1.7],
      on: [0.85, 0.85],
      look: [1.9, 1.9],
      fov: [62, 60],
      sec: 1.7,
      hand: 0.8,
    }),
    /** 辺り一面の爆発を、遠くから */ gulf: s({
      see: ['mark', 'foe'],
      root: true,
      tall: 3,
      yaw: [1.1, 1.3],
      dist: [9.5, 12.5],
      height: [1.2, 2.4],
      on: [0.6, 0.6],
      look: [2.4, 2.9],
      fov: [64, 62],
      roll: [0.05, -0.01],
      sec: 1.6,
      hand: 2,
    }),
    /** はるか頭上で育つ太陽を、足元から見上げる */ sunup: s({
      see: ['mark', 'hero'],
      low: true,
      yaw: [2.7, 2.5],
      dist: [5.2, 9],
      height: [0.35, 0.25],
      on: [0, 0],
      look: [2.0, 17],
      fov: [58, 84],
      roll: [0.06, -0.02],
      sec: 1.7,
      hand: 1.2,
    }),
    /** 空から床までを1枚に収め、落ちてくる太陽を見せる */ meteor: s({
      see: ['mark', 'foe'],
      low: true,
      yaw: [2.4, 2.3],
      dist: [9.5, 9.5],
      height: [0.3, 0.3],
      on: [0.7, 0.8],
      look: [15, 5],
      fov: [88, 80],
      roll: [-0.05, 0.03],
      sec: 0.42,
      hand: 2,
    }),
    /** 納めた鞘と、柄に掛けた手元 */ iai: s({
      see: ['hero'],
      yaw: [2.2, 1.95],
      dist: [3, 2.5],
      height: [0.7, 0.8],
      on: [0, 0],
      look: [1.05, 0.95],
      fov: [50, 46],
      roll: [0.04, 0],
      sec: 0.9,
      hand: 0.5,
    }),
    /** 主人公の頭上へ立ち上がった龍の顔を、正面の低い所から見上げる */ visage: s({
      see: ['mark', 'hero'],
      low: true,
      yaw: [2.72, 2.9],
      dist: [4.2, 3.6],
      height: [0.5, 0.5],
      look: [2.6, 2.7],
      fov: [62, 56],
      roll: [-0.05, 0.03],
      sec: 1.6,
      hand: 1.4,
    }),
    /** 名を呼ばれた龍の、にらむ顔へ寄る */ visageB: s({
      see: ['mark'],
      low: true,
      yaw: [2.86, 3.0],
      dist: [2.4, 2.1],
      height: [0.8, 0.8],
      look: [3.2, 3.2],
      fov: [54, 50],
      roll: [0.04, -0.03],
      sec: 1.3,
      hand: 1.6,
    }),
    /** 空を巡る龍を見上げる */ beast: s({
      see: ['mark', 'hero', 'foe'],
      low: true,
      yaw: [0.75, 1.15],
      dist: [7.5, 9],
      height: [0.5, 0.5],
      on: [0.3, 0.5],
      look: [4.2, 6.6],
      fov: [72, 76],
      roll: [0.06, -0.04],
      sec: 1.6,
      hand: 1.2,
    }),
    beastB: s({
      see: ['mark', 'foe'],
      low: true,
      yaw: [1.5, 1.8],
      dist: [9.4, 8.4],
      height: [0.4, 0.4],
      on: [0.6, 0.85],
      look: [7.4, 5],
      fov: [76, 70],
      roll: [-0.05, 0.05],
      sec: 1.4,
      hand: 1.4,
    }),
    /** 右腕の包帯へ、間近に寄る */ arm: s({
      see: ['hero'],
      yaw: [2.35, 2.62],
      dist: [2.1, 1.55],
      height: [1.2, 1.32],
      on: [0, 0],
      look: [1.24, 1.3],
      fov: [46, 38],
      roll: [0.05, 0],
      sec: 2,
      hand: 0.6,
    }),
    /** もやの中に、相手だけが取り残される */ fogged: s({
      yaw: [0.55, 0.85],
      dist: [4, 3.4],
      height: [1.0, 1.05],
      on: [1, 1],
      look: [1.15, 1.15],
      fov: [50, 46],
      sec: 0.7,
      hand: 1,
    }),
    /** 宙で両手に気を溜める構えを、斜め前から寄って見せる */ cradle: s({
      see: ['hero'],
      yaw: [2.35, 2.55],
      dist: [2.9, 2.2],
      height: [0.8, 0.85],
      look: [1, 1.02],
      fov: [48, 44],
      roll: [0.07, 0.02],
      sec: 1,
      rise: 1,
      lift: 1,
      hand: 0.6,
    }),
    /** 左右へ踏み込む連撃を、腰の高さの横から */ weave: s({
      yaw: [1.1, 1.9],
      dist: [3.9, 4.1],
      height: [0.9, 0.7],
      on: [0.5, 0.5],
      look: [0.85, 0.85],
      fov: [52, 50],
      roll: [-0.05, 0.05],
      sec: 1.8,
      hand: 0.8,
    }),
    /** 相手の背の、ずっと後ろから。奥から斬り抜けてきた主人公が、手前で止まる */ advent: s({
      see: ['foe', 'hero'],
      yaw: [Math.PI + 0.16, Math.PI + 0.1],
      dist: [6.4, 5.6],
      height: [0.7, 0.75],
      on: [0, 0],
      look: [0.95, 0.95],
      fov: [46, 44],
      roll: [0.04, 0],
      sec: 1.2,
      hand: 0.5,
    }),
    /** 斜めに降ってくる蹴りを、横の低い所から */ dive: s({
      yaw: [1.35, 1.6],
      dist: [5, 4],
      height: [0.5, 0.6],
      look: [1.6, 1.1],
      fov: [58, 52],
      roll: [0.12, 0.02],
      sec: 0.45,
      hand: 1,
    }),
    /** 馬乗りの2人を、頭の側の斜め横から寄って */ astride: s({
      see: ['hero'],
      tall: -0.5,
      yaw: [1.9, 2.3],
      dist: [2.7, 2.2],
      height: [1.0, 0.9],
      look: [0.5, 0.5],
      fov: [50, 46],
      roll: [-0.05, 0.05],
      sec: 1.6,
      hand: 1.4,
    }),
    /** 雷の束と、えぐれていく床を、斜め後ろの高い所から */ doom: s({
      yaw: [0.95, 1.25],
      dist: [6, 6.8],
      height: [4.6, 5.4],
      look: [1, 1.2],
      fov: [58, 60],
      roll: [-0.06, 0.03],
      sec: 1.6,
      hand: 1.8,
    }),
    /** 上がり切った空の上で、弧を描く一太刀 */ summit: s({
      yaw: [1.35, 1.75],
      dist: [5, 4.4],
      height: [0.9, 0.7],
      on: [0.5, 0.5],
      look: [1.1, 0.95],
      fov: [60, 56],
      roll: [-0.08, 0.05],
      sec: 0.8,
      rise: 1,
      lift: 1,
      hand: 0.5,
    }),
    duel: s({
      yaw: [1.2, 1.55],
      dist: [3.3, 2.9],
      height: [0.75, 0.85],
      on: [0.42, 0.52],
      look: [1.12, 1.14],
      fov: [50, 45],
      roll: [0.04, -0.03],
      sec: 0.5,
      hand: 0.4,
    }),
    /** 相手の頭上に現れた姿を、下から */ above: s({
      yaw: [2.1, 1.75],
      dist: [3.5, 2.9],
      height: [0.5, 0.6],
      on: [0.05, 0.05],
      look: [1.25, 1.2],
      fov: [58, 48],
      roll: [0.1, 0.02],
      sec: 0.7,
      rise: 1,
      lift: 0.86,
      hand: 0.5,
    }),
    /** 真下へ落ちる。落ちる体を追って、地面まで */ plunge: s({
      yaw: [1.5, 1.6],
      dist: [3.9, 3.4],
      height: [0.45, 0.4],
      on: [0.3, 0.45],
      look: [1.05, 0.95],
      fov: [58, 52],
      roll: [-0.05, 0.03],
      sec: 0.5,
      rise: 0.92,
      lift: 0.35,
      hand: 0.4,
    }),
    /** 昇る拳を、下から追う */ rise: s({
      yaw: [1.3, 1.62],
      dist: [3.5, 3.9],
      height: [0.35, 0.4],
      on: [0.4, 0.5],
      look: [1.15, 1.35],
      fov: [54, 54],
      roll: [0.06, -0.05],
      sec: 0.6,
      rise: 0.85,
      lift: 0.25,
      hand: 0.4,
    }),
    /** 溜め。引いた拳や刃を手前に、斜め前の低い所から */ wind: s({
      yaw: [2.05, 1.75],
      dist: [2.9, 2.4],
      height: [0.62, 0.7],
      on: [0.12, 0.2],
      look: [1.02, 1.05],
      fov: [50, 44],
      roll: [0.07, 0.01],
      sec: 0.9,
      hand: 0.6,
    }),
    /** 吹き飛ぶ先まで、打った背中ごしに見送る */ blown: s({
      yaw: [0.75, 0.42],
      dist: [2.7, 3.3],
      height: [1.0, 1.25],
      on: [0.05, 0.12],
      look: [1.2, 1.15],
      fov: [54, 58],
      roll: [-0.04, 0],
      sec: 0.7,
      hand: 0.6,
    }),
    /** 連打。間近で、わずかに揺れながら */ rush: s({
      yaw: [1.62, 1.2],
      dist: [2.35, 2.2],
      height: [1.05, 1.1],
      on: [0.55, 0.55],
      look: [1.22, 1.22],
      fov: [50, 46],
      roll: [-0.05, 0.05],
      sec: 0.8,
      hand: 1.6,
    }),
    /** 光を溜める両手を、斜め後ろから */ beamA: s({
      yaw: [1.95, 1.7],
      dist: [2.9, 2.2],
      height: [0.7, 0.85],
      on: [0.02, 0.02],
      look: [1.0, 1.05],
      fov: [50, 42],
      roll: [0.06, 0.0],
      sec: 1,
      hand: 0.8,
    }),
    /** 放つ。背中ごしに、光の届く先まで */ beamB: s({
      yaw: [0.62, 0.86],
      dist: [3.0, 3.8],
      height: [0.95, 0.85],
      on: [0.12, 0.3],
      look: [1.2, 1.15],
      fov: [58, 62],
      roll: [-0.05, 0.03],
      sec: 0.9,
      hand: 1.4,
    }),
    skid: s({
      yaw: [1.35, 1.7],
      dist: [3.4, 3.2],
      height: [0.45, 0.6],
      on: [0.15, 0.3],
      look: [0.95, 1],
      fov: [54, 48],
      roll: [0.04, 0],
      sec: 0.7,
      hand: 0.5,
    }),
    ground: s({
      yaw: [1.7, 1.95],
      dist: [3.6, 3.9],
      height: [0.4, 0.55],
      on: [0.35, 0.4],
      look: [0.85, 0.95],
      fov: [56, 50],
      sec: 0.9,
      hand: 0.6,
    }),
    wide: s({
      yaw: [1.35, 1.6],
      dist: [4.8, 5.4],
      height: [1.0, 1.3],
      on: [0.6, 0.65],
      look: [1.1, 1.1],
      fov: [56, 54],
      sec: 1.2,
      hand: 0.6,
    }),
    /** 鏡に囲まれた2人の周りを回る */ ring: s({
      yaw: [0.7, 1.5],
      dist: [4.4, 4],
      height: [1.7, 1.2],
      on: [0.4, 0.4],
      look: [1.3, 1.2],
      fov: [62, 56],
      sec: 1,
      hand: 0.6,
    }),
    gunA: s({
      yaw: [0.5, 0.72],
      dist: [2.7, 2.6],
      height: [1.25, 1.2],
      on: [0.16, 0.2],
      look: [1.2, 1.2],
      fov: [52, 50],
      roll: [0.04, 0],
      sec: 0.6,
      hand: 0.5,
    }),
    gunB: s({
      see: ['hero'],
      yaw: [2.5, 2.25],
      dist: [2.4, 2.05],
      height: [1.05, 1.15],
      on: [0.02, 0.02],
      look: [1.2, 1.25],
      fov: [50, 42],
      roll: [0.06, 0.01],
      sec: 0.8,
      hand: 0.5,
    }),
    /** 宙で回る体を、少し引いた下から */ whirl: s({
      yaw: [1.5, 1.85],
      dist: [4.3, 4.1],
      height: [0.55, 0.6],
      on: [0.25, 0.3],
      look: [1.1, 1.15],
      fov: [58, 54],
      roll: [0.08, -0.05],
      sec: 0.7,
      rise: 0.7,
      lift: 0.3,
      hand: 0.5,
    }),
    /** 後頭部に突きつけた銃口を、横から間近に */ head: s({
      yaw: [1.8, 1.65],
      dist: [2.5, 1.9],
      height: [1.35, 1.5],
      on: [0.5, 0.62],
      look: [1.45, 1.55],
      fov: [48, 38],
      roll: [0.04, 0],
      sec: 0.5,
      hand: 0.3,
    }),
    /** 倒れた相手と、見下ろす銃口 */ floor: s({
      yaw: [1.9, 2.15],
      dist: [2.9, 2.5],
      height: [0.35, 0.4],
      on: [0.45, 0.45],
      look: [0.8, 0.85],
      fov: [54, 46],
      roll: [0.05, 0],
      sec: 1,
      hand: 0.4,
    }),
    /** 低い所から、踏み込みを見上げる */ low: s({
      yaw: [1.25, 1.5],
      dist: [3.4, 3.1],
      height: [0.35, 0.4],
      on: [0.5, 0.6],
      look: [1.05, 1.15],
      fov: [54, 48],
      roll: [0.06, -0.02],
      sec: 0.4,
      hand: 0.4,
    }),
    side: s({
      yaw: [1.35, 1.6],
      dist: [3.3, 3.1],
      height: [0.8, 0.9],
      on: [0.5, 0.52],
      look: [1, 1],
      fov: [50, 46],
      sec: 0.5,
      hand: 0.4,
    }),
    /** すれ違い。真横から、抜ける先まで広く */ pass: s({
      yaw: [1.5, 1.72],
      dist: [4.3, 4.6],
      height: [0.55, 0.65],
      on: [0.5, 0.42],
      look: [0.95, 0.98],
      fov: [54, 50],
      roll: [-0.05, 0.02],
      sec: 0.6,
      hand: 0.4,
    }),
    /** 溜め。正面寄りの低い所から、奥に相手を置かずに寄る */ charge: s({
      see: ['hero'],
      yaw: [2.35, 2.1],
      dist: [3.2, 2.3],
      height: [0.55, 0.6],
      on: [0.02, 0.04],
      look: [0.85, 0.82],
      fov: [50, 42],
      roll: [0.07, 0.02],
      sec: 0.7,
      hand: 0.6,
    }),
    /** 見下ろして、往復の筋を見せる */ top: s({
      yaw: [1.3, 1.8],
      dist: [4.4, 4.3],
      height: [2.9, 2.6],
      on: [1, 1],
      look: [0.8, 0.8],
      fov: [56, 54],
      roll: [0.08, -0.04],
      sec: 0.6,
      hand: 0.5,
    }),
    /** 跳び上がりを、正面寄りの下から */ front: s({
      yaw: [1.9, 2.05],
      dist: [4.1, 4.2],
      height: [0.6, 0.7],
      on: [0.4, 0.4],
      look: [1.1, 1.3],
      fov: [58, 54],
      roll: [0.06, 0],
      sec: 0.5,
      rise: 0.5,
      hand: 0.4,
    }),
    over: s({
      yaw: [1.1, 1.75],
      dist: [3.7, 3.4],
      height: [1.7, 1.5],
      on: [0.5, 0.5],
      look: [0.98, 1],
      fov: [52, 50],
      roll: [-0.05, 0.04],
      sec: 0.7,
      hand: 0.4,
    }),
    /** 背を向けた決めの姿を手前に、崩れる相手を奥に */ calm: s({
      yaw: [2.5, 2.7],
      dist: [2.9, 2.7],
      height: [0.7, 0.8],
      on: [0.1, 0.1],
      look: [1.05, 1.1],
      fov: [50, 46],
      sec: 1,
      hand: 0.5,
    }),
    stab: s({
      yaw: [1.55, 1.75],
      dist: [2.9, 2.7],
      height: [0.45, 0.42],
      on: [0.5, 0.5],
      look: [0.75, 0.72],
      fov: [52, 46],
      roll: [-0.05, 0.02],
      sec: 0.7,
      hand: 0.4,
    }),
    /** 穴の破裂と、はるか先へ飛ばされる相手 */ blastoff: s({
      see: ['mark', 'foe'],
      yaw: [0.5, 0.62],
      dist: [8.5, 9.5],
      height: [2.6, 2.8],
      fov: [58, 58],
      sec: 1.4,
      hand: 2,
    }),
    /** 頭上のいくつもの穴から、相手へ降る光 */ rays: s({
      see: ['foe'],
      root: true,
      tall: 3.4,
      yaw: [0.6, 0.95],
      dist: [6.2, 6.8],
      height: [0.8, 0.9],
      fov: [58, 58],
      sec: 1.4,
      hand: 1.2,
    }),
    /** 竜巻の根元から、空を見上げる */ tower: s({
      see: ['foe'],
      root: true,
      tall: 1.5,
      yaw: [1.0, 1.35],
      dist: [6.2, 7.4],
      height: [0.45, 0.4],
      on: [0.6, 0.85],
      look: [1.6, 3.4],
      fov: [58, 70],
      roll: [0.05, -0.02],
      sec: 0.9,
      rise: 0.35,
      lift: 0,
      hand: 0.8,
    }),
    /** 巻き上げられる相手と一緒に昇る */ climb: s({
      yaw: [1.35, 1.9],
      dist: [6, 4.4],
      height: [0.4, 0.6],
      on: [1, 1],
      look: [1, 1.1],
      fov: [66, 58],
      roll: [-0.06, 0.05],
      sec: 0.8,
      rise: 1,
      lift: 0.82,
      hand: 0.8,
    }),
    /** 地上から、落ちて来る相手を見上げる */ drop: s({
      yaw: [1.35, 1.45],
      dist: [5.6, 5.2],
      height: [0.4, 0.45],
      on: [0.8, 0.6],
      look: [1, 0.95],
      fov: [58, 52],
      roll: [0.04, 0],
      sec: 1,
      rise: 1,
      lift: 0,
      hand: 0.6,
    }),
    /** 気合いの溜め。正面の足元から見上げ、じわりと寄る */ power: s({
      see: ['hero'],
      yaw: [2.75, 2.5],
      dist: [3.6, 2.7],
      height: [0.28, 0.34],
      on: [0, 0],
      look: [1.15, 1.2],
      fov: [58, 50],
      roll: [0.05, -0.03],
      sec: 1.3,
      hand: 1.4,
    }),
    /** 宙の相手へ昇る一閃 */ air: s({
      yaw: [1.35, 1.6],
      dist: [4.6, 3.9],
      height: [0.6, 0.6],
      on: [0.5, 0.55],
      look: [1, 1.1],
      fov: [58, 52],
      roll: [0.08, -0.05],
      sec: 0.5,
      rise: 1,
      lift: 0.8,
      hand: 0.5,
    }),
    /** 背を向けて降りた姿を手前に、宙に残した相手を奥に見上げる */ land: s({
      yaw: [2.75, 2.88],
      dist: [3.8, 4],
      height: [0.35, 0.35],
      on: [0, 0],
      look: [1.95, 2.25],
      fov: [66, 70],
      sec: 1.2,
      hand: 0.5,
    }),
  },
  /** 敵の手番。主人公の肩越しに、迫る相手を正面から見る */
  foe: s({
    yaw: [0.62, 0.5],
    dist: [4.3, 3.7],
    height: [1.35, 1.25],
    on: [0.34, 0.34],
    look: [1.1, 1.1],
    fov: [54, 50],
    shift: 0.06,
    sec: 1.4,
  }),
  /** 敵が大技をためる */
  menace: s({
    see: ['foe'],
    yaw: [2.7, 2.5],
    dist: [2.7, 2.2],
    height: [0.7, 0.8],
    on: [0, 0],
    look: [1.35, 1.4],
    fov: [56, 50],
    roll: [0.06, 0.02],
    sec: 0.7,
  }),
  /** 見切った・受け流した */
  parry: s({
    yaw: [1.1, 1.75],
    dist: [2.9, 2.6],
    height: [0.9, 0.95],
    look: [1.15, 1.15],
    fov: [50, 42],
    roll: [0.06, -0.02],
    sec: 0.7,
  }),
};

/**
 * 戦いのカメラ。場面ごとに「何を見せるか」（Shot.see）を決め、それが必ず画面に入る距離と向きを求める。
 * ふだんは斜め後ろから主人公と相手を、溜めでは主人公を、術を放った後は相手を真ん中に、空の大技では火の玉や龍を写す
 */
export class Director {
  private q: Shot | null = null;
  private a!: Who;
  private b!: Who;
  private t = 0;
  private axis = 0;
  private clock = 0;
  readonly focus: Focus = { x: 0, y: 1, z: 0, dist: 4, height: 1.5, yaw: 0, hard: true };
  get on() {
    return !!this.q;
  }
  /** 場にいる敵の全員。戦いがつなぐ */ crowd: () => readonly Who[] = () => [];
  /** 主人公。相手を先に渡された構図でも、必ずこの人の後ろから写す */ lead: Who | null = null;
  /** 画面の縦横比 */ aspect = 390 / 844;
  /** 武器の長さに合わせた、距離の倍率 */ zoom = 1;
  /** カメラを置ける、戦いの場の中心からの距離（m）。室内では、机やガラスの手前で止める */ bound = 99;
  /** 切り替わった直後か */ fresh = false;
  /** すれ違っても、向きの基準を変えない */ hold = false;
  /** 構図を使わず、目の場所と見る先を直に決める（龍の背に乗るなど） */
  ride: ((eye: THREE.Vector3, at: THREE.Vector3) => void) | null = null;
  private eye = new Vector3();
  private see = new Vector3();
  /** 宙の見せ場（火の玉・龍・穴）。光の側が毎コマ置く。r は半径 */
  mark: { x: number; y: number; z: number; r: number } | null = null;
  private stay = { x: 0, z: 0 };
  /** なめらかに追っている、いまの構図 */
  private now = { x: 0, y: 1, z: 0, dist: 5, height: 1.8, yaw: 0, fov: 50, pitch: 0.24 };
  private snap = true;
  /** いま画面に収めている人と物。検査でも使う */
  subjects(q = this.q): Body[] {
    if (!q) return [];
    if (q.spot) return [{ ...this.stay, y: 0, h: 5, w: 2 }];
    const body = (o: Who): Body => {
        const y = Math.max(0, o.y),
          h = o.model.height + (q.tall ?? 0);
        if (q.even && q.root) return { x: o.x, y: 0, z: o.z, h };
        return q.root ? { x: o.x, y: 0, z: o.z, h: y + h } : { x: o.x, y, z: o.z, h };
      },
      m = this.mark,
      L = (q.see ?? ['hero', 'foe']).flatMap((k): Body[] =>
        k === 'hero'
          ? [body(this.a)]
          : k === 'foe'
            ? [body(this.b)]
            : k === 'crowd'
              ? this.crowd().map(body)
              : m
                ? [{ x: m.x, y: Math.max(0, m.y - m.r), z: m.z, h: m.r * 2, w: q.even ? m.r * 0.75 : m.r }]
                : [],
      );
    return L.length ? L : [body(this.a), body(this.b)];
  }
  private turn(q: Shot, k: number) {
    return (
      this.axis +
      Math.PI +
      (q.see
        ? q.yaw[0] + (q.yaw[1] - q.yaw[0]) * k
        : (q.open ?? shoulder(Math.hypot(this.b.x - this.a.x, this.b.z - this.a.z))))
    );
  }
  /** 構図を移す。向きが近ければ滑らかにつなぎ、大きく回り込むときと、写すものが入れ替わるときは切り替える */
  play(shot: Shot, a: Who, b: Who, _side = 1, _blend = 0, axis?: number) {
    if (b === this.lead && a !== b) [a, b] = [b, a];
    const was = this.q;
    this.snap = !was;
    this.q = shot;
    this.a = a;
    this.b = b;
    this.stay = { x: b.x, z: b.z };
    this.t = 0;
    this.fresh = this.snap;
    this.hold = axis !== undefined;
    // 駆け抜けて前後が入れ替わる技では、始めの向きを基準にし続ける
    if (axis !== undefined) this.axis = axis;
    else if (this.snap || shot.shift !== undefined) this.axis = dirTo(a.x, a.z, b.x, b.z);
    if (
      was &&
      (Math.abs(wrap(this.turn(shot, 0) - this.now.yaw)) > 1.1 ||
        (!!shot.see?.includes('hero') && !was.see) ||
        !!shot.even !== !!was.even)
    )
      this.snap = this.fresh = true;
  }
  stop() {
    this.q = this.mark = null;
  }
  /** dt は実時間。遅い見せ場でも、カメラは止まらない */
  update(dt: number): Focus | null {
    const q = this.q;
    if (!q) return null;
    this.t += dt;
    this.clock += dt;
    const k = Math.min(1, this.t / q.sec),
      e = 1 - (1 - k) ** 2.4,
      v = (p: Pair) => p[0] + (p[1] - p[0]) * e,
      f = this.focus,
      n = this.now,
      { a, b } = this,
      d = Math.hypot(b.x - a.x, b.z - a.z),
      menu = q.shift !== undefined;
    if (d > 0.6 && !this.hold) {
      const w = wrap(dirTo(a.x, a.z, b.x, b.z) - this.axis);
      // 相手の向こうへ抜けたときは、後ろへ回り込み直さない
      if (Math.abs(w) < 1.7) this.axis += w * (1 - Math.exp(-3 * dt));
    }
    const lean = Math.atan2(v(q.height) - v(q.look), v(q.dist)),
      // 2人を写すときは、上から見下ろす構図だけ、その角度を生かす
      pitch = q.see ? Math.max(-0.22, Math.min(1.05, lean)) : lean > 0.45 ? Math.min(1.05, lean) : 0.24,
      fov = Math.max(q.see ? 40 : 46, Math.min(q.low ? 66 : 58, v(q.fov))),
      yaw = this.turn(q, e),
      who = this.subjects();
    // 1人を写すときは、その構図の寄りのまま。2人のときは、引いて見せる構図だけ、その広さを残す
    const min =
      (q.see ? v(q.dist) * 1.12 : Math.max(3.6, q.dist[1] >= 5 ? v(q.dist) * 1.15 : 0)) * (q.even ? 1 : this.zoom);
    const rate = (x: number) => (this.snap ? 1 : 1 - Math.exp(-x * dt));
    n.yaw += wrap(yaw - n.yaw) * rate(7);
    n.fov += (fov - n.fov) * rate(7);
    const max = q.even ? min * 1.12 : Math.max(q.see?.includes('mark') ? 40 : 24, min),
      fit = (p: number) => frame(who, n.yaw, p, n.fov, this.aspect, { min, menu, max });
    let tilt = pitch;
    // 床すれすれの目の高さから、全体が入る見上げの角度を求める
    if (q.low)
      for (let i = 0; i < 5; i++) {
        const c = fit(tilt);
        tilt = Math.max(-1.1, Math.atan2(0.7 - c.y, Math.hypot(c.dist, c.height - c.y)));
      }
    n.pitch += (tilt - n.pitch) * rate(7);
    const to = fit(n.pitch);
    for (const i of ['x', 'y', 'z', 'height'] as const) n[i] += (to[i] - n[i]) * rate(11);
    // 引くのは速く、寄るのはゆっくり。飛ばされた相手を見失わない
    n.dist += (to.dist - n.dist) * rate(to.dist > n.dist ? 13 : 4);
    this.snap = false;

    const c = this.clock,
      h = q.hand ?? 0;
    f.x = n.x + Math.sin(c * 1.7) * 0.02 * h;
    f.z = n.z + Math.sin(c * 1.3 + 1) * 0.02 * h;
    f.y = n.y + Math.sin(c * 2.1) * 0.012 * h;
    f.yaw = n.yaw;
    f.dist = n.dist;
    f.height = Math.max(0.35, n.height);
    f.fov = n.fov;
    if (this.bound < 99) {
      const far = f.dist;
      while (f.dist > 2.4 && Math.hypot(f.x + Math.sin(f.yaw) * f.dist, f.z + Math.cos(f.yaw) * f.dist) > this.bound)
        f.dist -= 0.1;
      // 寄った分だけ画角を広げ、写る広さを保つ
      if (f.dist < far)
        f.fov = Math.min(86, (Math.atan((Math.tan((f.fov * Math.PI) / 360) * far) / f.dist) * 360) / Math.PI);
    }
    f.shift = 0;
    f.roll = q.roll ? v(q.roll) * 0.3 : 0;
    if (this.ride) {
      const E = this.eye,
        S = this.see;
      this.ride(E, S);
      [f.x, f.y, f.z] = [S.x, S.y, S.z];
      f.dist = Math.max(0.05, Math.hypot(E.x - S.x, E.z - S.z));
      f.yaw = Math.atan2(E.x - S.x, E.z - S.z);
      f.height = E.y;
      f.fov = 82;
      f.roll = Math.sin(this.clock * 3) * 0.12;
    }
    return f;
  }
}
