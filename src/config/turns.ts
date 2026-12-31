import type { StyleId } from './moves';

/** ターン制の戦いの数値。時間は全て秒 */
/** 主人公の1撃：威力と体勢を崩す力の倍率 */
export const POWER = { dmg: 1.8, crush: 1.6 };
/** 攻撃、守りの成功ごとなどにたまる、やる気。技は使うだけでたまらない */
export const ZEAL = { attack: 18, dodge: 7, parry: 11, turn: 5, guard: 16, start: 25 };
/**
 * 闘気。奥義・ユニット奥義・最終奥義だけに使い、技のやる気とは別にたまる。
 * 技は、使ったやる気が多いほど多くたまる。強い技を出すほど、奥義が近づく
 */
export const FURY = {
  /** 奥義とユニット奥義 */ solo: 100,
  /** 最終奥義 */ arte: 200,
  attack: 20,
  tech: { base: 10, cost: 0.32 },
  /** 最大体力ぶん打たれたときの量 */ hurt: 90,
  dodge: 8,
  parry: 14,
  guard: 10,
  /** 倒した相手の値打ちに掛ける */ kill: 0.7,
};
/** 能力解放によるやる気の後押し：始めの値と上限に足す量、たまる量と消費の倍率、技で倒したときに戻る割合 */
export const BOOST = { start: 25, cap: 50, gain: 1.35, thrift: 0.82, refund: 0.5 };
/** 奥義・ユニット奥義の威力の倍率と、最終奥義の倍率。最終奥義は闘気を倍使うので、さらに重い */
export const FINISH = 5;
export const FINISH_ARTE = 15;
export const GUARD = {
  /** 防御を選んでから次の番まで：受けるダメージの倍率 */ taken: 0.5,
  /** 回復する割合 */ heal: 0.06,
  /** 敵の威力の倍率 */ might: 1.2,
};
/** 自動でかわす・受け流す確率。base はふだん、guard は防御を選んでいる間に足す分 */
export const REACT = {
  dodge: { base: 0.2, guard: 0.2 },
  parry: { base: 0.12, guard: 0.38 },
  /** 攻撃が当たる何秒前に動き出すか */ lead: 0.14,
};
/** 体勢：満ちると1手番休み、その間のダメージが増える */
export const BREAK = { mob: 8, poise: 2.5, boss: 34, joker: 36, mul: 1.35, wait: 1.15 };
/** 炎は手番の始めに減り、氷は次の番が遅れる。どちらも続く手番の数 */
export const AILMENT = { burn: 2, chill: 2, slow: 1.45, root: 0.45 };
/** 相手が多いほど、1人あたりの番は減る */
export const CROWD = [1, 0.78, 0.66, 0.58, 0.52];
/** 次の番までの待ち。攻撃を1とする */
export const WEIGHT = { attack: 1, tech: 1.1, item: 0.8, special: 1.25, guard: 0.7 };
/** 切り返しの威力 */
export const COUNTER = { dmg: 26, crush: 3 };
/** 武器ごとの、相手との間合い */
export const GAP: Record<StyleId, number> = {
  fists: 0.72,
  rulers: 1,
  harisen: 1.3,
  stapler: 5.2,
  psy: 5.2,
};
/** 素手と蹴りの間合い（m）。skin＝拳や足首から相手の体の中心まで、body＝人の体の半径、min＝近づく限度 */
export const BARE = { skin: 0.2, body: 0.45, min: 0.5 };
/** 通常攻撃の間合い（m）。step は構える所から踏み込む距離、arm は当たる瞬間に腕の分だけ離れる距離 */
export const STANCE = { step: 0.6, arm: 0.2 };
/** 走り込み、元の位置へ戻る時間 */
export const STEP = { dash: { base: 0.24, perM: 0.08, max: 0.85 }, back: 0.5, foe: 0.32, think: 0.28 };
/** 主人公の立ち位置 */
/**
 * 宙にいる間、腰を中心に体ごと相手へ傾ける。from〜full の高さ(m)で効き始め、max(rad)まで。
 * 突き・蹴り・構えた武器が、そのまま斜め下の相手へ向く
 */
export const DIVE = { from: 0.25, full: 0.9, max: 1.05, rate: 20, turn: 16 };
export const HOME = { x: 0, z: 3.4 };
/** 敵の並ぶ所。前に3人、後ろに2人。全体攻撃の引きに、5人とも収まる幅にする */
export const RANKS: readonly (readonly [number, number])[] = [
  [0, -2.6],
  [-2.1, -3.3],
  [2.1, -3.3],
  [-1.2, -4.6],
  [1.2, -4.6],
];

/** 締めの1撃で飛ばす勢い（m/秒）。fling は後ろへ大きく、launch は蹴り上げ・斬り上げで真上へ。宙では勢いが落ちにくく、床で1度弾む */
export const FLING = {
  fling: { knock: 7.2, lift: 6.8 },
  launch: { knock: 2, lift: 10.5 },
  /** 宙から床への叩き落とし */ slam: { knock: 1.6, lift: 0.1 },
  /** 宙と床での、勢いの落ちる速さ */ air: 0.5,
  floor: 5.5,
  /** 床で弾み返る割合と、弾むために必要な落ちる速さ */ bounce: 0.36,
  hard: 5,
  gravity: 24,
};

/** 大技の見せ方。溜めて止まり、一気に振り抜き、決めの形で残る */
export const GRAND = {
  /** 技の前に、構えてからカットインに入るまでと、顔のカットインの長さ（秒） */ pose: 0.12,
  cutin: 0.95,
  /** 振りかぶって止まる長さ。技の締め、攻撃、離れて撃つ技 */ hold: { tech: 0.34, attack: 0.24, far: 0.24 },
  /** 跳び上がるのにかける最短の秒数 */ rise: 0.34,
  /** 残像で一瞬に詰める秒数 */ blink: 0.2,
  /** 突きの前に身を引く距離 */ recoil: 0.7,
  /** 振り抜いた形で残る長さ */ keep: { tech: 0.36, attack: 0.26 },
  /** 背後へ回る技 */ slip: {
    /** 回り込む長さ（秒）と、途中でふくらむ半径（m） */ sec: 0.46,
    wide: 1.75,
    /** 斬る速さの倍率と、締めの前に止まる長さ（秒） */ quick: 1.35,
    hold: 0.1,
    /** 残像が残る長さ */ ghost: 0.42,
    /** 相手の中心から離れて立つ距離の範囲（m）。離れて戦う武器は gap */ near: [0.8, 1.2] as [number, number],
    gap: 1.15,
    /** 真後ろから横へずらす角度（約14度） */ off: 0.25,
    /** 当たってから相手が崩れるまで、止め絵の長さ（秒）、画面の揺れ */ late: 0.15,
    stop: 0.13,
    shake: 0.45,
  },
  /** その場から飛ばした光が届くまで */ fly: 0.2,
};
