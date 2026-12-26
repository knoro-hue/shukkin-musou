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
export const SHARDS: Record<ShardId, { name: string; from: string }> = {
  post: { name: '霊銀のカケラ', from: '木村・飯干・松浦' },
  meet: { name: '風晶のカケラ', from: '幹部 長田' },
  cost: { name: '雷晶のカケラ', from: '幹部 尾崎' },
  guts: { name: '炎晶のカケラ', from: '幹部 西村' },
  top: { name: '天晶のカケラ', from: '社長 永井' },
  trump: { name: '星晶のカケラ', from: 'ジョーカー 西尾' },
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
/** 強敵は倒されるたびにレベルが1つ上がって戻る。その上限と、カケラが1個増える間隔 */
export const REMATCH = { max: 20, bonusEvery: 3, bonusMax: 4 };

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
  fists: [gift('flow', '闘気循環'), gift('opener', '後の先'), gift('thirst', '龍脈の息吹')],
  umbrella: [gift('opener', '竜眼'), gift('wave', '竜牙飛ばし'), gift('after', '逆鱗爆破')],
  rulers: [gift('flow', '月光加速'), gift('thirst', '月の雫'), gift('wave', '影刃飛ばし')],
  harisen: [gift('wave', '黒炎波'), gift('after', '冥王の怒り'), gift('execute', '断罪の刃')],
  hammer: [gift('aegis', '不動の戦気'), gift('after', '地脈噴出'), gift('execute', '処刑人の斧')],
  stapler: [gift('split', '双発機構'), gift('execute', '終末の魔弾'), gift('opener', '神速装填')],
  cards: [gift('split', '双札'), gift('flow', '星の巡り'), gift('thirst', '星の加護')],
  legs: [gift('opener', '縮地'), gift('flow', '風神の追い風'), gift('after', '烈風炸裂')],
  psy: [gift('split', '並列思念'), gift('aegis', '念動障壁'), gift('after', '虚空の残響')],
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
    base('闘神拳甲'),
    k(
      '玄武の重拳甲',
      '重い一撃。少し遅い',
      { money: 18_000 },
      { atk: 0.16, stagger: 0.25, speed: -0.06 },
      { 0x8a3420: 0x2a3038, 0xd8dee8: 0x7a8492 },
    ),
    k(
      '白虎の爪甲',
      '速くて会心が出やすい',
      { money: 42_000, post: 4 },
      { speed: 0.12, crit: 0.1, knock: -0.2 },
      { 0x8a3420: 0xe8ecf4, 0xd8dee8: 0x3c4a60 },
    ),
    prize(
      '天帝の黄金拳甲',
      '威力・速さ・やる気がそろって高い',
      { atk: 0.14, speed: 0.08, gauge: 0.3 },
      { 0x8a3420: 0xf0c030, 0xd8dee8: 0xffffff, 0xffd060: 0xe03040 },
    ),
  ],
  umbrella: [
    base('蒼竜槍'),
    k(
      '紅蓮の重槍',
      '重く、崩しと吹き飛ばしに優れる',
      { money: 24_000 },
      { atk: 0.14, stagger: 0.3, knock: 0.25, speed: -0.07 },
      { 0x2c4a78: 0x8a1c18, 0x3a62a0: 0xd8502a, 0xc8ccd4: 0xf0d8c8 },
    ),
    k(
      '翠風の短槍',
      '短いが、とても速い',
      { money: 52_000, post: 4 },
      { speed: 0.15, crit: 0.08, reach: -0.18 },
      { 0x2c4a78: 0x1c6a4c, 0x3a62a0: 0x46c08a, 0x8a5a34: 0x23262c },
    ),
    prize(
      '神槍・天穿',
      '間合いと属性に優れた名品',
      { atk: 0.12, reach: 0.25, elem: 0.4 },
      { 0x2c4a78: 0x4a1c8a, 0x3a62a0: 0xa050e8, 0xc8ccd4: 0xf8e08a, 0xe8c040: 0xffffff },
    ),
  ],
  rulers: [
    base('月影双剣'),
    k(
      '風切の双剣',
      '軽くて速い。やる気もたまる',
      { money: 28_000 },
      { speed: 0.12, gauge: 0.25, atk: -0.05 },
      { 0xdfe8f0: 0x9ae8c0, 0x30404e: 0x1c5a3c, 0x2a3a4a: 0x24443a },
    ),
    k(
      '朧夜の双剣',
      '会心の威力が高い',
      { money: 60_000, cost: 3 },
      { burst: 0.45, crit: 0.06, skill: -0.1 },
      { 0xdfe8f0: 0x2a2030, 0x30404e: 0xe8c040, 0x2a3a4a: 0x7a1c2c },
    ),
    prize(
      '神剣・双月',
      '会心の率も威力も高い',
      { crit: 0.14, burst: 0.4, atk: 0.06 },
      { 0xdfe8f0: 0x8ae8ff, 0x30404e: 0xffffff, 0x2a3a4a: 0x2c5ad0 },
    ),
  ],
  harisen: [
    base('黒曜大剣'),
    k(
      '鋼鉄の断罪剣',
      '重い。相手がよく飛ぶ',
      { money: 32_000 },
      { atk: 0.17, knock: 0.4, speed: -0.08 },
      { 0x1e1a28: 0x7a8492, 0x9aa0b4: 0xe0e6ee, 0xd8304a: 0x2a3038 },
    ),
    k(
      '黄金の聖剣',
      '会心とやる気に優れる',
      { money: 68_000, guts: 3 },
      { gauge: 0.35, crit: 0.1 },
      { 0x1e1a28: 0xf0e4c0, 0x9aa0b4: 0xf0c040, 0xd8304a: 0x3c9cf0 },
    ),
    prize(
      '魔剣・冥王',
      '軽々と振れて、辺りごと薙ぎ払う',
      { atk: 0.14, knock: 0.5, speed: 0.06 },
      { 0x1e1a28: 0x3a0a18, 0x9aa0b4: 0xe03050, 0xd8304a: 0xffd24a },
    ),
  ],
  hammer: [
    base('崩岳戦斧'),
    k(
      '疾風の軽戦斧',
      '軽くて速い。遠くへ飛ばす',
      { money: 40_000 },
      { speed: 0.16, knock: 0.5, atk: -0.06 },
      { 0x8a94a2: 0xb0e8d8, 0xc04020: 0x30c890, 0x6a4a30: 0x2a5a4a },
    ),
    k(
      '古竜の大戦斧',
      'さらに重い。当たれば崩れる',
      { money: 88_000, top: 2 },
      { atk: 0.24, stagger: 0.4, speed: -0.09 },
      { 0x8a94a2: 0x5a3040, 0xe0a030: 0xd8a83a, 0xc04020: 0xff5020 },
    ),
    prize(
      '神斧・地母神',
      '重い一撃なのに、遅くならない',
      { atk: 0.22, stagger: 0.5 },
      { 0x8a94a2: 0x2c8a6a, 0xe0a030: 0xf0d070, 0xc04020: 0xb0ffd0 },
    ),
  ],
  stapler: [
    base('雷鳴魔銃'),
    k(
      '翠晶の魔銃',
      '属性の力が強い',
      { money: 34_000 },
      { elem: 0.5, speed: 0.06, atk: -0.05 },
      { 0x30d8f0: 0x50f0a0, 0x2c3a58: 0x1c4a3a },
    ),
    k(
      '蒼雷の長銃',
      '射程と会心に優れる',
      { money: 76_000, cost: 3 },
      { reach: 0.3, crit: 0.12, gauge: -0.1 },
      { 0x2c3a58: 0x2a3040, 0x30d8f0: 0x3c8cff, 0xd8a030: 0xd0d8e4 },
    ),
    prize(
      '神銃・黄金郷',
      '射程・会心・属性の三拍子',
      { reach: 0.25, crit: 0.1, elem: 0.35 },
      { 0x2c3a58: 0xf0c030, 0xa8b4c4: 0x7a1c2c, 0x30d8f0: 0xffffff },
    ),
  ],
  cards: [
    base('天宮星札'),
    k(
      '黒鉄の星札',
      '重くて崩しやすい',
      { money: 26_000 },
      { atk: 0.14, stagger: 0.35, speed: -0.05 },
      { 0x24306a: 0x3a4048, 0xf0d890: 0xaab4c0 },
    ),
    k(
      '金冠の星札',
      '「技」が早く戻り、属性も強い',
      { money: 58_000, meet: 3 },
      { skill: 0.3, elem: 0.3 },
      { 0x24306a: 0x6a1c2c, 0xf0d890: 0xf0c84a },
    ),
    prize(
      '神札・極夜',
      '技がすぐ戻り、威力も高い',
      { atk: 0.12, skill: 0.35, crit: 0.08 },
      { 0x24306a: 0x0c0c14, 0xf0d890: 0xb060ff, 0xfff0b0: 0xe0c0ff },
    ),
  ],
  legs: [
    base('疾風脚甲'),
    k(
      '玄鋼の脚甲',
      '重い蹴り。相手がよく飛ぶ',
      { money: 30_000 },
      { atk: 0.15, knock: 0.35, speed: -0.06 },
      { 0x3c7a68: 0x4a4f5a, 0x9adcc0: 0xc0c8d4 },
    ),
    k(
      '羽衣の脚甲',
      'とても速く、会心も出やすい',
      { money: 64_000, guts: 3 },
      { speed: 0.13, crit: 0.09, stagger: -0.1 },
      { 0x3c7a68: 0xe8ecf4, 0x9adcc0: 0xf0c84a },
    ),
    prize(
      '神脚・鳳凰',
      '速さと威力を両立した名品',
      { atk: 0.13, speed: 0.1, knock: 0.3 },
      { 0x3c7a68: 0xb8301c, 0x9adcc0: 0xffc040 },
    ),
  ],
  psy: [
    base('虚空念晶'),
    k(
      '紅玉の念晶',
      '威力と崩しに優れる',
      { money: 36_000 },
      { atk: 0.14, stagger: 0.35, gauge: -0.1 },
      { 0x8a5cff: 0xe8304c, 0xd8c8ff: 0xffc0c8 },
    ),
    k(
      '蒼氷の念晶',
      '「技」が早く戻り、属性も強い',
      { money: 82_000, meet: 3 },
      { skill: 0.3, elem: 0.35 },
      { 0x8a5cff: 0x2c9cf0, 0xd8c8ff: 0xd0f4ff },
    ),
    prize(
      '神晶・原初',
      '威力・間合い・属性の三拍子',
      { atk: 0.13, reach: 0.2, elem: 0.35 },
      { 0x8a5cff: 0xf0c030, 0xd8c8ff: 0xffffff },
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
  legs: { speed: 1.3, knock: 1.6 },
  psy: { elem: 1.6, stagger: 1.4 },
};
