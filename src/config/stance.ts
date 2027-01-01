import type { Limb } from '../render/crossarm';
import { BAND_MIEN } from './cutkeys';
import type { Mien } from '../render/mien';
import type { OutfitId } from './heroes';
import type { StyleId } from './moves';

/**
 * 武器ごとの持ち方・構え・しまい方。
 * 長さは人物の骨の座標での m、角度は rad。骨の座標は、前が +z、上が +y、左手側が +x。武器は柄が原点、刃先が +y。
 */
type V3 = [number, number, number];
/**
 * 握りの寸法。すべて「親指を除いた手のひらの幅」に対する割合で、幅は人物ごとにモデルから測る（render/grip.ts）。
 * 武器は hand の幅の手に合わせて形を作り、持つ人の手の幅に比例して、縦横同じ倍率で大きさを変える
 */
export const GRIP = {
  /** 武器の形を作るときの、手の幅（骨の座標での m） */ hand: 0.072,
  /** 柄の半径 */ girth: 0.25,
  /** 指の付け根から、柄の芯までの下がり */ seat: 0.12,
  /** 手1つ分の柄の長さ。鍔から柄尻まで */ length: [1.2, 1.5] as [number, number],
  /** 手と、鍔や柄尻との最小の隙間 */ gap: 0.06,
  /** 両手で持つ剣の、手と手の間隔（中心どうし） */ pair: 1.3,
  /** 長い柄の、手と手の最小の間隔 */ pole: 2.4,
  /** 親指を柄へ回す丸みの半径と、曲げた親指が人差し指の外へ出る長さ */ thumb: { bend: 0.2, out: 0.27 },
  /** 突きや薙ぎで刃を前へ倒すとき、手首が受け持つ割合。残りは手の中で柄が傾く */ cock: 0.6,
  /** 手の周りで光を弱める範囲（m）と強さ */ glare: { radius: 0.24, cut: 0.8 },
};
/** 骨に対する取り付け位置。握りでは、測った手のひらの中心からのずれ */
export interface Socket {
  p: V3;
  r: V3;
  s?: number;
}
/** しまう場所。bone の * は、武器を持つ手の側（L / R）に置き換わる */
export interface Holster extends Socket {
  bone: string;
  /** 厚い上着のとき、体から逃がす向きと量 */ clear: V3;
}
export interface Stance {
  /** 構えの姿勢。motion.ts の MAP にある名前 */ idle: string;
  /** ふだんの握り。柄の中心を手のひらに合わせる */ gripOffset?: Socket;
  /** 武器の側の、手のひらの中心に来る点。省くと原点 */ hold?: V3;
  /** 見た目の手の、指の付け根が来る点（武器の座標、右手での左右）。書くと、手のほうを武器へ寄せる */ knuckle?: V3;
  /** 突くときの握り。腕の延長に向ける */ thrustGrip?: Socket;
  /** 薙ぎで手首を返す量（0〜1）。溜めでは刃を立てて遅らせ、当たる瞬間にこの分だけ突きの握りへ寄せて刃を相手へ届かせる */ snap?: number;
  /** 反対の手を添えてよい柄の範囲 [刃と逆の端, 刃の側]。主の手からの距離 */ guide?: [number, number];
  /** 腰：前後、上下、前傾 */ hipsOffset: { z: number; y: number; pitch: number };
  /** 足の開き。1 で素材のまま */ stanceWidth: number;
  /** ひざの曲げ。1 で素材のまま、0 で伸ばし切る */ kneeBendBias: number;
  /** カメラの距離の倍率 */ cam: number;
  holster?: Holster;
}
const PI = Math.PI,
  hand = (x = 0, y = 0, z = 0, tilt = PI / 2 + 0.12): Socket => ({ p: [x, y, z], r: [tilt, 0, 0] }),
  thrust = hand(0, 0, 0, PI - 0.06);

export const STANCES: Record<StyleId, Stance> = {
  fists: {
    idle: 'idle',
    hipsOffset: { z: 0.02, y: 0, pitch: 0.05 },
    stanceWidth: 1,
    kneeBendBias: 0.32,
    cam: 0.96,
  },
  rulers: {
    idle: 'dual',
    gripOffset: hand(),
    thrustGrip: thrust,
    snap: 0.35,
    hipsOffset: { z: 0.03, y: 0, pitch: 0.08 },
    stanceWidth: 1.15,
    kneeBendBias: 0.4,
    cam: 1,
    holster: { bone: 'hips', p: [0.15, 0.05, 0.05], r: [-2.45, 0, 0], clear: [0.045, 0, 0] },
  },
  harisen: {
    idle: 'great',
    gripOffset: hand(),
    thrustGrip: thrust,
    snap: 0.72,
    guide: [-0.2, -0.05],
    hipsOffset: { z: 0.04, y: 0, pitch: 0.06 },
    stanceWidth: 1.25,
    kneeBendBias: 0.42,
    cam: 1.08,
    holster: { bone: 'torso', p: [-0.2, 0.26, -0.17], r: [0, 0, -2.62], clear: [0, 0, -0.05] },
  },
  stapler: {
    idle: 'gun',
    gripOffset: hand(0, 0, 0, PI + 0.23),
    thrustGrip: hand(0, 0, 0, PI + 0.23),
    hold: [0, -0.03, 0.036],
    knuckle: [-0.024, -0.022, 0.028],
    hipsOffset: { z: 0.02, y: 0, pitch: 0.03 },
    stanceWidth: 1.05,
    kneeBendBias: 0.4,
    cam: 1,
    holster: { bone: 'leg*1', p: [0.035, -0.12, 0.02], r: [PI, 0, 0], clear: [0.02, 0, 0] },
  },
  psy: {
    idle: 'mind',
    // 手のひらの上に、表紙を下・紙の面を上にして載せる
    gripOffset: { p: [0.006, 0, 0], r: [0, PI, 0] },
    thrustGrip: { p: [0.006, 0, 0], r: [0, PI, 0] },
    hipsOffset: { z: 0.02, y: 0, pitch: 0 },
    stanceWidth: 1,
    kneeBendBias: 0.3,
    cam: 1.04,
    holster: { bone: 'hips', p: [0.115, -0.04, -0.06], r: [0, PI / 2, 0], s: 0.8, clear: [0.045, 0, 0] },
  },
};
/** 腰まわりにふくらみのある上着 */
export const BULKY: readonly OutfitId[] = ['coat', 'double', 'tweed'];

/** 打つときの体の使い方。時間はどれも素材の秒 */
export const CHAIN = {
  /** 腰が先に回り始める分と、腕が遅れてついてくる分。当たる瞬間には 0 に戻る */ hips: 0.05,
  arms: 0.045,
  /** 溜めで後ろ足へ、当たる瞬間に前足へ移す体重（前足までの距離に対する割合） */ back: 0.14,
  fore: 0.34,
  /** 前足へ乗ったときの沈み込み（ひざの曲げに足す） */ sink: 0.22,
};
/** 被弾でのけぞる角度の上限。腰から順に、背骨・胸・首・頭 */
export const RECOIL = { spine: 0.16, torso: 0.18, neck: 0.12, head: 0.2 };

/** 氷の刀が、先から雪に崩れ始める時点と、柄まで消え終わる時点（勝利の場面の秒） */
export const SNOWMELT = [0.2, 1.1] as const;
/** 勝った後の流れ（秒）。wait：とどめの余韻 → pose：武器を魔力に戻して消し、腕を組んで決める → 戦績の画面 */
export const VICTORY = {
  wait: 0.75,
  /** しまった武器が、鞘の位置へ落ち着くまで */ settle: 0.14,
  pose: 2.95,
  /** 武器が先から魔力に戻り始める時点と、消え終わる時点（秒） */ melt: [0.35, 0.95] as const,
  /** 腕を組み始める時点と、組み終わる時点（秒） */ cross: [0.9, 1.6] as const,
  /** 腕組みの姿を止める時点（素材の秒） */ still: 0.9,
  /** 腕組み。左手を右の腕にそっと乗せ、右手は左のひじの内側へ入れる */ arms: {
    L: { elbow: [0.02, -0.22, 0.02], wrist: [-0.02, -0.118, 0.06], point: [-0.9, -0.25, -0.5], roll: 0.3 },
    R: { elbow: [0.02, -0.22, 0], wrist: [0.04, -0.158, 0.018], point: [-1, 0.1, -0.2], roll: 0 },
  } as Record<'L' | 'R', Limb>,
  /** 添えた手の、指の曲げ（rad） */ curl: 0.4,
  /** 胸を張る傾き（rad） */ arch: 0.17,
  /** 横向きの体から、カメラへ振り返る首の向き（rad） */ glance: 0.42,
  /** 息づかい。1回の長さ（秒）と、胸の傾き（rad） */ breath: { sec: 3.8, lift: 0.02 },
  /** カメラ。斜めの遠くから回り込み、顔と胸の厚みが見える斜め前で止まる。[始まり, 終わり] */ cam: {
    yaw: [-1.6, -1.08] as const,
    dist: [4.6, 1.78] as const,
    rise: [0.35, -0.38] as const,
  },
  /**
   * 決め顔。眉を寄せ、あごを引いてにらむ。目の形は元のモデルのまま大きく残す。
   * 目つきを鋭くする部品を強くかけると、目がつぶれて別人に見える
   */ mien: {
    ...BAND_MIEN,
    brow: 0.85,
    glare: 0.35,
    narrow: 0,
    squintL: 0.06,
    squintR: 0.06,
    grin: 0,
    left: 0.1,
    right: 0.55,
    chin: 0.17,
    tilt: 0.05,
    gaze: [-5, 6],
  } as Mien,
};
export type VictoryStep = 'WAIT' | 'VICTORY_POSE' | 'RESULT_UI';
/** 勝ってからの秒数で、いまの段と、その段の進み具合（0〜1）を返す */
export function victoryAt(t: number): [VictoryStep, number] {
  const a = VICTORY.wait,
    k = (t - a) / VICTORY.pose;
  if (t < a) return ['WAIT', t / a];
  return k < 1 ? ['VICTORY_POSE', k] : ['RESULT_UI', 1];
}
