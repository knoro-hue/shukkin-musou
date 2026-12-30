import type { SwingRef } from './swings';
import type { GearId } from './weapons';
import type { ShardId } from './arms';
import type { EnemyId } from './enemies';

/** エンカウント戦の数値。レベル、敵の強さ、レア敵、戦利品は、全てここで決める */
export const LEVEL = {
  max: 99,
  /** 次のレベルに必要な経験値 = base + step × (レベル−1)^pow */ base: 16,
  step: 10,
  pow: 1.35,
  /** 1レベルごとに増える体力と威力 */ hp: 5,
  power: 0.025,
};
/**
 * 敵の強さの底上げ（体力と威力の倍率）。全体の難しさは、まずここで変える。
 * mob は街の人や社員、crowd は2人以上で来るときの1人ずつ、elite はメイドさんと取り立て屋、
 * strong は上司・名前のある強敵、boss は幹部
 */
export const TOUGH = {
  mob: { hp: 2, power: 2.6 },
  crowd: { hp: 1.7, power: 2 },
  elite: { hp: 2.2, power: 1.9 },
  strong: { hp: 1.35, power: 1.25 },
  boss: { hp: 1.25, power: 1.25 },
};
/** 本筋の戦いは避けられないので、負けるたびに相手の威力を下げる。1回ごとの割合と、下限 */
export const MERCY = { step: 0.12, min: 0.5 };
/** 敵は主人公のレベルに合わせて強くなる。1レベルごとの伸び。武器や能力の育ちにも負けないようにする */
export const FOE_GROW = { hp: 0.13, power: 0.038, exp: 0.12, yen: 0.05 };

/** 倒したときの戦利品。lv は主人公のレベルとの差、yen は [下限, 上限]、shard はカケラを落とす確率、n はその個数（1個ずつ種類が決まる）、lump はカケラのかたまりを落とす確率 */
export interface Reward {
  lv: number;
  exp: number;
  yen: [number, number];
  shard: number;
  n: number;
  lump: number;
}
const r = (lv: number, exp: number, yen: [number, number], shard = 0, n = 1, lump = 0): Reward => ({
  lv,
  exp,
  yen,
  shard,
  n,
  lump,
});
export type SpoilId = EnemyId | 'boss';
export const REWARD: Record<SpoilId, Reward> = {
  walker: r(-1, 10, [300, 1200], 1, 5),
  mate: r(0, 12, [300, 1200], 1, 6),
  phone: r(0, 14, [500, 1800], 1, 6),
  tout: r(1, 18, [1200, 4000], 1, 8, 0.03),
  ghost: r(1, 18, [500, 1800], 1, 8),
  ghostPaper: r(1, 18, [500, 1800], 1, 8),
  jerk: r(1, 24, [1500, 5000], 1, 10, 0.04),
  tourist: r(0, 14, [500, 1800], 1, 5, 0.02),
  pack: r(0, 14, [500, 1800], 1, 5, 0.02),
  maid: r(4, 60, [4000, 9000], 1, 40, 0.12),
  thug: r(0, 14, [800, 2500], 1, 5),
  collector: r(2, 70, [10_000, 20_000], 1, 40, 0.15),
  // 上司は、減給と評価を引き換えにするので、月給の3〜8割を落とす
  chief: r(2, 90, [80_000, 120_000], 1, 60, 0.25),
  boss: r(3, 260, [140_000, 200_000], 1, 110, 0.5),
  joker: r(8, 600, [300_000, 300_000], 1, 110, 1),
};
/** 道をふさぐ集団を全員どかしたときの、おまけ */
export const PARTY_BONUS = r(0, 20, [2000, 5000], 1, 10, 0.12);
/** 戦利品のカケラ。天晶・星晶・覇晶は、役職者だけが落とす（arms.ts の EXTRA） */
export const COMMON_SHARDS: ShardId[] = ['post', 'meet', 'cost', 'guts'];

/** 殴った相手に加勢する人数 [最小, 最大]。書いていない敵は1人で来る */
export const FRIENDS: Partial<Record<EnemyId, [number, number]>> = {
  walker: [1, 2],
  jerk: [1, 2],
  mate: [0, 1],
  tout: [0, 1],
  chief: [0, 1],
};

export type RareId = 'gold' | 'crystal' | 'legend';
export interface Rare {
  name: string;
  /** 現れる確率 */ chance: number;
  hp: number;
  power: number;
  exp: number;
  yen: number;
  /** 必ず落とすカケラの追加と、カケラのかたまりを落とす確率 */ shard: number;
  lump: number;
  /** 覇晶とジェムも落とすか */ legend?: boolean;
  /** 主人公の番がこの回数を過ぎると逃げる。0 は逃げない */ limit: number;
  /** まとう光 */ color: number;
  line: string;
}
export const RARES: Record<RareId, Rare> = {
  gold: {
    name: '黄金の',
    chance: 0.05,
    hp: 1.1,
    power: 1,
    exp: 2,
    yen: 8,
    shard: 15,
    lump: 0.1,
    limit: 6,
    color: 0xffc22e,
    line: '逃げ足が速い。急いで倒せ！',
  },
  crystal: {
    name: '晶石の',
    chance: 0.04,
    hp: 1.8,
    power: 1.1,
    exp: 2.5,
    yen: 2,
    shard: 50,
    lump: 0.6,
    limit: 0,
    color: 0x5fd0ff,
    line: 'カケラを山ほど抱えている！',
  },
  legend: {
    name: '伝説の',
    chance: 0.012,
    hp: 3,
    power: 1.35,
    exp: 6,
    yen: 6,
    shard: 60,
    lump: 1,
    legend: true,
    limit: 0,
    color: 0xb866ff,
    line: 'ただ者ではない。覇晶を持っている！',
  },
};
/** 伝説の敵が必ず落とす、伝説の武器用の覇晶 */
export const LEGEND_LR = 1;
export const RARE_IDS = Object.keys(RARES) as RareId[];

/** 1戦で進む時刻（分）。朝に寄り道しすぎると遅刻する */
export const FIGHT_MIN = 3;
/** 斬りかかる前に引く距離の下限（m）。近すぎる相手には、溜めで一歩下がってから踏み込む */
export const LUNGE = { step: 0.85, back: 0.6, quick: 1.12 };
/** 戦いへの突入。どの武器を持っていても、刀の一閃で画面を切り裂く。武器ごとの違いは、戦いの場で構える所から出す */
export const ENCOUNTER = {
  /** 使う刀と振り */ arm: 'harisen' as GearId,
  swing: 'cross' as SwingRef,
  /** 振りかぶって止まる / 当たった瞬間に止まる / 止まってから画面が切れるまで（秒） */ hold: 0.12,
  stop: 0.1,
  keep: 0.16,
  /** 切れて閉じる / 開く / 敵の紹介（秒） */ shut: 0.5,
  open: 0.42,
  show: 1.9,
  /** 幕の裏の準備：描いておく枚数と、打ち切る上限（秒） */ warm: 2,
  wait: 6,
  /** 紹介の途中で、自分の武器を抜く時刻 */ take: 0.8,
  /** 斬る線の傾き（度）。閉じるときと開くときで交差させる */ tilt: [-24, 21],
  /** 閉じる長さのうち、線が走って画面が止まっている割合 */ freeze: 0.3,
};
/** 吹き飛んだ敵が場の端に当たったときの、追加の威力（最大体力に対する割合）と上限、必要な勢い */
export const CRASH = { rate: 0.08, max: 60, speed: 5.5 };
