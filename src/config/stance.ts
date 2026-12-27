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
  /** 槍と斧の、手と手の最小の間隔 */ pole: 2.4,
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
  /** 勝ったときの姿勢 */ win: string;
  /** ふだんの握り。柄の中心を手のひらに合わせる */ gripOffset?: Socket;
  /** 武器の側の、手のひらの中心に来る点。省くと原点 */ hold?: V3;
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
    win: 'cheer',
    hipsOffset: { z: 0.02, y: 0, pitch: 0.05 },
    stanceWidth: 1,
    kneeBendBias: 0.32,
    cam: 0.96,
  },
  legs: {
    idle: 'idle',
    win: 'cheer',
    hipsOffset: { z: 0, y: 0, pitch: 0 },
    stanceWidth: 0.92,
    kneeBendBias: 0.26,
    cam: 1,
  },
  umbrella: {
    idle: 'spear',
    win: 'fold',
    gripOffset: hand(),
    thrustGrip: thrust,
    snap: 0.85,
    guide: [-0.42, 0.62],
    hipsOffset: { z: 0.04, y: 0, pitch: 0.08 },
    stanceWidth: 1.35,
    kneeBendBias: 0.42,
    cam: 1.12,
    holster: { bone: 'torso', p: [0.17, -0.2, -0.17], r: [0, 0, 0.5], clear: [0, 0, -0.05] },
  },
  rulers: {
    idle: 'dual',
    win: 'fold',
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
    win: 'fold',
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
  hammer: {
    idle: 'axe',
    win: 'cheer',
    gripOffset: hand(),
    thrustGrip: thrust,
    snap: 0.7,
    guide: [-0.17, 0.62],
    hipsOffset: { z: 0.05, y: 0, pitch: 0.08 },
    stanceWidth: 1.2,
    kneeBendBias: 0.45,
    cam: 1.08,
    holster: { bone: 'torso', p: [0.17, -0.18, -0.18], r: [0, 0, 0.5], clear: [0, 0, -0.05] },
  },
  stapler: {
    idle: 'gun',
    win: 'fold',
    gripOffset: hand(0, 0, 0, PI + 0.23),
    thrustGrip: hand(0, 0, 0, PI + 0.23),
    hold: [0, -0.03, 0.036],
    hipsOffset: { z: 0.02, y: 0, pitch: 0.03 },
    stanceWidth: 1.05,
    kneeBendBias: 0.4,
    cam: 1,
    holster: { bone: 'leg*1', p: [0.11, -0.12, 0.02], r: [PI, 0, 0], clear: [0.045, 0, 0] },
  },
  cards: {
    idle: 'deck',
    win: 'cheer',
    gripOffset: hand(-0.022, -0.01, 0.018),
    thrustGrip: hand(-0.022, -0.01, 0.018),
    hipsOffset: { z: 0.02, y: 0, pitch: 0.03 },
    stanceWidth: 1,
    kneeBendBias: 0.35,
    cam: 1,
    holster: { bone: 'hips', p: [0.13, 0.02, 0.06], r: [0, PI / 2, 0], s: 0.55, clear: [0.04, 0, 0] },
  },
  bow: {
    idle: 'archer',
    win: 'fold',
    gripOffset: hand(0, 0, 0, PI / 2),
    thrustGrip: hand(0, 0, 0, PI / 2),
    hipsOffset: { z: 0.01, y: 0, pitch: 0.02 },
    stanceWidth: 1.2,
    kneeBendBias: 0.32,
    cam: 1.02,
    holster: { bone: 'torso', p: [-0.06, -0.04, -0.19], r: [0, -PI / 2, 0.4], s: 0.92, clear: [0, 0, -0.05] },
  },
  psy: {
    idle: 'mind',
    win: 'fold',
    gripOffset: { p: [0.004, 0, 0], r: [0, 0, 0] },
    thrustGrip: { p: [0.004, 0, 0], r: [0, 0, 0] },
    hipsOffset: { z: 0.02, y: 0, pitch: 0 },
    stanceWidth: 1,
    kneeBendBias: 0.3,
    cam: 1.04,
    holster: { bone: 'hips', p: [0.185, -0.02, -0.07], r: [0, PI / 2, 0], s: 0.8, clear: [0.045, 0, 0] },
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

/** 勝った後の流れ（秒）。wait：とどめの余韻 → sheathe：しまう → pose：決めの姿勢 → 戦績の画面 */
export const VICTORY = {
  wait: 0.75,
  sheathe: 0.95,
  /** しまう動きのうち、武器が手から離れる時点（0〜1） */ swap: 0.65,
  /** 手から離れた武器が、鞘の位置へ落ち着くまで */ settle: 0.14,
  pose: 1.35,
  /** 笑顔：目を細める量と口の開き */ smile: { eyes: 0.8, mouth: 0.32 },
};
export type VictoryStep = 'WAIT' | 'VICTORY_SHEATHE' | 'VICTORY_POSE' | 'RESULT_UI';
/** 勝ってからの秒数で、いまの段と、その段の進み具合（0〜1）を返す。しまう物がなければ SHEATHE を飛ばす */
export function victoryAt(t: number, armed: boolean): [VictoryStep, number] {
  const sheathe = armed ? VICTORY.sheathe : 0,
    a = VICTORY.wait,
    b = a + sheathe,
    c = b + VICTORY.pose;
  if (t < a) return ['WAIT', t / a];
  if (t < b) return ['VICTORY_SHEATHE', (t - a) / sheathe];
  return t < c ? ['VICTORY_POSE', (t - b) / VICTORY.pose] : ['RESULT_UI', 1];
}
