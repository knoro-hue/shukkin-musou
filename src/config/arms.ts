import type { GearId } from './weapons';

/** 武器の成長。種類・ランク・能力値・カケラ・派生の数値は、全てここで決める */
export type StatId = 'atk' | 'speed' | 'reach' | 'crit' | 'burst' | 'stagger' | 'knock' | 'elem' | 'gauge' | 'skill';
export type Stats = Record<StatId, number>;
export const RANK_MAX = 30;

/** 名前、説明、ランク1の値、1ランクごとの伸び、画面に出す形 */
export const STATS: Record<StatId, { name: string; note: string; base: number; grow: number; unit: '' | '%' | 'cm' }> =
  {
    atk: { name: '攻撃力', note: '全ての技の威力', base: 1, grow: 0.024, unit: '' },
    speed: { name: '速さ', note: '技を振る速さ', base: 1, grow: 0.004, unit: '' },
    reach: { name: '間合い', note: '届く距離の伸び', base: 0, grow: 0.008, unit: 'cm' },
    crit: { name: '会心率', note: '会心の一撃が出る割合', base: 0.05, grow: 0.004, unit: '%' },
    burst: { name: '会心の威力', note: '会心の一撃の倍率', base: 1.5, grow: 0.012, unit: '%' },
    stagger: { name: '崩し', note: '相手がよろける長さ', base: 1, grow: 0.01, unit: '' },
    knock: { name: '吹き飛ばし', note: '相手が飛ぶ距離', base: 1, grow: 0.006, unit: '' },
    elem: { name: '属性の力', note: '炎や雷などの効き目', base: 1, grow: 0.016, unit: '' },
    gauge: { name: 'やる気', note: 'ゲージのたまりやすさ', base: 1, grow: 0.008, unit: '' },
    skill: { name: '技の回転', note: '「技」が戻る速さ', base: 1, grow: 0.009, unit: '' },
  };
export const STAT_IDS = Object.keys(STATS) as StatId[];

/** 倒すと落とすカケラ */
export type ShardId = 'post' | 'meet' | 'cost' | 'guts' | 'top' | 'trump';
export const SHARDS: Record<ShardId, { name: string; from: string; color: string }> = {
  post: { name: '役職のカケラ', from: '木村・飯干・松浦', color: '#8a8f9c' },
  meet: { name: '会議のカケラ', from: '幹部 長田', color: '#d8553a' },
  cost: { name: '経費のカケラ', from: '幹部 尾崎', color: '#c8386e' },
  guts: { name: '根性のカケラ', from: '幹部 西村', color: '#dc8a1c' },
  top: { name: '社長のカケラ', from: '社長 永井', color: '#b8932c' },
  trump: { name: '切り札のカケラ', from: 'ジョーカー 西尾', color: '#7a38c8' },
};
export const SHARD_IDS = Object.keys(SHARDS) as ShardId[];
export type Price = { money?: number } & Partial<Record<ShardId, number>>;
/** 人物の id → 落とすカケラと個数 */
export const DROPS: Record<string, [ShardId, number]> = {
  kawabe: ['post', 3],
  noguchi: ['post', 2],
  morishita: ['post', 2],
  M: ['meet', 3],
  C: ['cost', 3],
  G: ['guts', 3],
  president: ['top', 3],
  joker: ['trump', 2],
};
/** 強敵は倒されるたびに強くなって戻る。体力と威力の伸び、上限、カケラが1個増える間隔 */
export const REMATCH = { max: 20, hp: 0.07, power: 0.03, bonusEvery: 3, bonusMax: 4 };

/** 次のランクへの費用。10・20で必要なカケラが増える */
export function rankPrice(rank: number): Price {
  const p: Price = { money: 2_000 + rank * 1_000 },
    k = (['meet', 'cost', 'guts'] as const)[rank % 3];
  if (rank >= 29) return { ...p, top: 3, trump: 1 };
  if (rank >= 20) return { ...p, post: 3, [k]: 2 };
  if (rank >= 10) return { ...p, post: 2, [k]: 1 };
  return rank >= 5 ? { ...p, post: 1 } : p;
}

/** 派生。combo は連続技が増え、gift は武器ごとの能力、arte は奥義 */
export type NodeId = 'combo1' | 'gift1' | 'combo2' | 'gift2' | 'combo3' | 'arte' | 'gift3';
export const NODES: Record<NodeId, { rank: number; price: Price }> = {
  combo1: { rank: 3, price: { post: 2 } },
  gift1: { rank: 5, price: { meet: 2 } },
  combo2: { rank: 8, price: { guts: 3 } },
  gift2: { rank: 11, price: { cost: 4 } },
  combo3: { rank: 14, price: { meet: 3, guts: 3 } },
  arte: { rank: 18, price: { meet: 4, cost: 4, guts: 4, top: 3 } },
  gift3: { rank: 24, price: { top: 4, trump: 1 } },
};
export const NODE_IDS = Object.keys(NODES) as NodeId[];

export type GiftId = 'flow' | 'opener' | 'thirst' | 'wave' | 'after' | 'execute' | 'aegis' | 'split';
export const GIFT = {
  /** 連勤がこの数を超えると、速さと威力が上がる */ flow: { combo: 10, atk: 1.12, speed: 1.12 },
  /** 回避してからこの秒数は、必ず会心 */ opener: 1.4,
  /** 会心で戻る体力と、たまるやる気 */ thirst: { hp: 1.5, gauge: 3 },
  /** 強の締めで飛ぶ衝撃波。元の威力に対する割合 */ wave: 0.45,
  /** 「技」の締めの爆発。割合と半径 */ after: { rate: 0.5, r: 3 },
  /** 体力がこの割合より低い相手への威力 */ execute: { at: 0.3, mul: 1.3 },
  /** 技を出している間に受けるダメージ */ aegis: 0.7,
  /** 弱の弾が1つ増えたときの、1発の威力 */ split: 0.7,
};
const NOTE: Record<GiftId, string> = {
  flow: '10連勤を超えると、速さと威力が12%上がる',
  opener: '回避した直後の一撃が、必ず会心になる',
  thirst: '会心のたびに、体力とやる気が戻る',
  wave: '強の一撃から、衝撃波が飛ぶ',
  after: '「技」の締めに、周りを巻き込む爆発',
  execute: '体力が3割を切った相手に、威力3割増し',
  aegis: '技を出している間、受けるダメージが3割減る',
  split: '弱の弾が1つ増える',
};
const gift = (id: GiftId, name: string) => ({ id, name, note: NOTE[id] });
/** 武器ごとの派生能力（gift1〜3） */
export const GIFTS: Record<GearId, { id: GiftId; name: string; note: string }[]> = {
  fists: [gift('flow', '連勤手当'), gift('opener', 'すれ違い名刺'), gift('thirst', '熱血回復')],
  umbrella: [gift('opener', '晴れ間の一突き'), gift('wave', '風雨一閃'), gift('after', '嵐返し')],
  rulers: [gift('flow', '寸分たがわず'), gift('thirst', '定規の恵み'), gift('wave', '目盛り飛ばし')],
  harisen: [gift('wave', 'ツッコミ波'), gift('after', '爆笑の渦'), gift('execute', 'とどめのオチ')],
  hammer: [gift('aegis', '不動の姿勢'), gift('after', '震度七'), gift('execute', '最終決裁印')],
  stapler: [gift('split', '二枚留め'), gift('execute', 'とじ込み処分'), gift('opener', '早撃ち')],
  cards: [gift('split', '予備の名刺'), gift('flow', '交換の達人'), gift('thirst', 'ご縁の力')],
};

/** 種類。能力値への足し引きと、形の色替え。1つ目が基本の品 */
export interface Kind {
  name: string;
  note: string;
  price: Price;
  /** 福引の★5だけで手に入る */ prize?: boolean;
  mod: Partial<Stats>;
  tint: Record<number, number>;
}
const k = (name: string, note: string, price: Price, mod: Kind['mod'], tint: Kind['tint'] = {}): Kind => ({
  name,
  note,
  price,
  mod,
  tint,
});
const base = (name: string): Kind => k(name, 'くせのない基本の品', {}, {});
const prize = (name: string, note: string, mod: Kind['mod'], tint: Kind['tint'] = {}): Kind => ({
  ...k(name, note, {}, mod, tint),
  prize: true,
});
export const KINDS: Record<GearId, Kind[]> = {
  fists: [
    base('素手'),
    k('鉄の腕時計', '重い一撃。少し遅い', { money: 18_000 }, { atk: 0.16, stagger: 0.25, speed: -0.06 }),
    k('組みひもの腕輪', '速くて会心が出やすい', { money: 42_000, post: 4 }, { speed: 0.12, crit: 0.1, knock: -0.2 }),
    prize('金の腕章', '威力・速さ・やる気がそろって高い', { atk: 0.14, speed: 0.08, gauge: 0.3 }),
  ],
  umbrella: [
    base('置き傘'),
    k(
      '番傘',
      '重く、崩しと吹き飛ばしに優れる',
      { money: 24_000 },
      { atk: 0.14, stagger: 0.3, knock: 0.25, speed: -0.07 },
      { 0x2c4a78: 0xa83224, 0x3a62a0: 0xc8503a, 0xc8ccd4: 0x5a3c22, 0xe8c040: 0x2a2018 },
    ),
    k(
      '折りたたみ傘',
      '短いが、とても速い',
      { money: 52_000, post: 4 },
      { speed: 0.15, crit: 0.08, reach: -0.18 },
      { 0x2c4a78: 0x2c7a58, 0x3a62a0: 0x46a07a, 0x8a5a34: 0x23262c },
    ),
    prize(
      '千年蛇の目傘',
      '間合いと属性に優れた名品',
      { atk: 0.12, reach: 0.25, elem: 0.4 },
      { 0x2c4a78: 0x5a1c8a, 0x3a62a0: 0x8a3cc8, 0xc8ccd4: 0xf0c84a, 0xe8c040: 0xffffff },
    ),
  ],
  rulers: [
    base('鋼尺二刀'),
    k(
      '竹尺二刀',
      '軽くて速い。やる気もたまる',
      { money: 28_000 },
      { speed: 0.12, gauge: 0.25, atk: -0.05 },
      { 0xdfe8f0: 0xd8b060, 0x30404e: 0x5a3a18, 0x2a3a4a: 0x4a3018 },
    ),
    k(
      '黒檀の雲形定規',
      '会心の威力が高い',
      { money: 60_000, cost: 3 },
      { burst: 0.45, crit: 0.06, skill: -0.1 },
      { 0xdfe8f0: 0x2a2030, 0x30404e: 0xe8c040, 0x2a3a4a: 0x7a1c2c },
    ),
    prize(
      '水晶の三角定規',
      '会心の率も威力も高い',
      { crit: 0.14, burst: 0.4, atk: 0.06 },
      { 0xdfe8f0: 0x8ae8ff, 0x30404e: 0xffffff, 0x2a3a4a: 0x2c5ad0 },
    ),
  ],
  harisen: [
    base('特大ハリセン'),
    k(
      '鉄板ハリセン',
      '重い。相手がよく飛ぶ',
      { money: 32_000 },
      { atk: 0.17, knock: 0.4, speed: -0.08 },
      { 0xffffff: 0xb8c0cc, 0xf0e6d0: 0x8a94a2, 0xd83a2a: 0x2a3038 },
    ),
    k(
      '金箔ハリセン',
      '会心とやる気に優れる',
      { money: 68_000, guts: 3 },
      { gauge: 0.35, crit: 0.1 },
      { 0xffffff: 0xffe27a, 0xf0e6d0: 0xe0a830, 0xd83a2a: 0x7a1424 },
    ),
    prize(
      '大御所のハリセン',
      '軽々と振れて、会場ごと飛ばす',
      { atk: 0.14, knock: 0.5, speed: 0.06 },
      { 0xffffff: 0xff9ac0, 0xf0e6d0: 0xe8508a, 0xd83a2a: 0xf0c84a },
    ),
  ],
  hammer: [
    base('業務用ピコピコハンマー'),
    k(
      '風船ハンマー',
      '軽くて速い。遠くへ飛ばす',
      { money: 40_000 },
      { speed: 0.16, knock: 0.5, atk: -0.06 },
      { 0xe83c2c: 0x3ca0e8, 0xffd23c: 0xf4f8ff },
    ),
    k(
      '社印の大槌',
      'さらに重い。当たれば崩れる',
      { money: 88_000, top: 2 },
      { atk: 0.24, stagger: 0.4, speed: -0.09 },
      { 0xe83c2c: 0x6a2418, 0xffd23c: 0xd8a83a },
    ),
    prize(
      '鐘つきの大槌',
      '重い一撃なのに、遅くならない',
      { atk: 0.22, stagger: 0.5 },
      { 0xe83c2c: 0x2c8a6a, 0xffd23c: 0xf0d070 },
    ),
  ],
  stapler: [
    base('ホチキス銃'),
    k(
      '針なしホチキス銃',
      '属性の力が強い',
      { money: 34_000 },
      { elem: 0.5, speed: 0.06, atk: -0.05 },
      { 0xd8402c: 0x2c9a68, 0xffd23c: 0xffffff },
    ),
    k(
      '電動ホチキス銃',
      '射程と会心に優れる',
      { money: 76_000, cost: 3 },
      { reach: 0.3, crit: 0.12, gauge: -0.1 },
      { 0xd8402c: 0x2a3040, 0x3a4450: 0x58d0f0, 0xffd23c: 0x58d0f0 },
    ),
    prize(
      '黄金ホチキス銃',
      '射程・会心・属性の三拍子',
      { reach: 0.25, crit: 0.1, elem: 0.35 },
      { 0xd8402c: 0xf0c030, 0x3a4450: 0x7a1c2c, 0xffd23c: 0xffffff },
    ),
  ],
  cards: [
    base('名刺手裏剣'),
    k(
      '金属名刺',
      '重くて崩しやすい',
      { money: 26_000 },
      { atk: 0.14, stagger: 0.35, speed: -0.05 },
      { 0xffffff: 0xaab4c0, 0xc81e28: 0x23262c },
    ),
    k(
      '箔押し名刺',
      '「技」が早く戻り、属性も強い',
      { money: 58_000, meet: 3 },
      { skill: 0.3, elem: 0.3 },
      { 0xffffff: 0x20242c, 0xc81e28: 0xf0c84a },
    ),
    prize(
      '役員の黒名刺',
      '技がすぐ戻り、威力も高い',
      { atk: 0.12, skill: 0.35, crit: 0.08 },
      { 0xffffff: 0x14141c, 0xc81e28: 0xb060ff },
    ),
  ],
};
/** 系統ごとの得意な伸び（1ランクの伸びに掛ける） */
export const APTITUDE: Record<GearId, Partial<Stats>> = {
  fists: { speed: 1.5, gauge: 1.4 },
  umbrella: { reach: 1.6, skill: 1.3 },
  rulers: { speed: 1.5, crit: 1.5 },
  harisen: { knock: 2, gauge: 1.3 },
  hammer: { atk: 1.15, stagger: 1.8, speed: 0.6 },
  stapler: { crit: 1.4, elem: 1.3 },
  cards: { elem: 1.5, skill: 1.4 },
};
