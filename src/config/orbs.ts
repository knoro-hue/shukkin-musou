import type { ElementId } from './elements';

/**
 * 魔晶石。武器の穴にはめると、魔法・支援・能力が使えるようになる。
 * 隣り合う2つの穴はつながっていて、支援の石は、つながった相手の魔法だけを強くする。
 */
export type SpellId = 'fire' | 'ice' | 'bolt' | 'wind' | 'earth' | 'light' | 'cure';
export type LinkId = 'all' | 'twin' | 'drain' | 'swift';
export type TraitId = 'power' | 'keen' | 'life' | 'zeal' | 'haste' | 'guard';
export type OrbId = SpellId | LinkId | TraitId;
type Three<T> = [T, T, T];
export interface OrbDef {
  kind: 'magic' | 'link' | 'trait';
  /** 石の名前。魔法は、レベルごとの技の名前を spell に持つ */ name: string;
  note: string;
  /** 店の値段 */ price: number;
  /** レベルごとの効き目。魔法では1発の威力か、回復する体力 */ value: Three<number>;
  spell?: Three<string>;
  /** 届く半径 / 次に使えるまで / 何発か */
  r?: Three<number>;
  cd?: number;
  hits?: Three<number>;
  el?: ElementId;
}
const magic = (
  el: ElementId,
  name: string,
  note: string,
  price: number,
  spell: Three<string>,
  value: Three<number>,
  r: Three<number>,
  cd: number,
  hits: Three<number>,
): OrbDef => ({ kind: 'magic', el, name, note, price, spell, value, r, cd, hits });

export const ORBS: Record<OrbId, OrbDef> = {
  fire: magic(
    'fire',
    '炎の魔晶石',
    '足元から火柱を上げ、燃やす',
    14_000,
    ['ファイア', 'ファイアストーム', 'インフェルノ'],
    [30, 48, 72],
    [1.9, 2.5, 3.2],
    7,
    [1, 1, 1],
  ),
  ice: magic(
    'water',
    '氷の魔晶石',
    '氷柱を落とし、相手の番を遅らせる',
    14_000,
    ['ブリザード', 'アイスランス', 'アブソリュートゼロ'],
    [14, 16, 18],
    [1.7, 2.1, 2.6],
    7,
    [2, 3, 4],
  ),
  bolt: magic(
    'bolt',
    '雷の魔晶石',
    '稲妻を落とす。早くまた使える',
    16_000,
    ['サンダー', 'ライトニング', 'ジャッジメントボルト'],
    [26, 21, 23],
    [1.5, 1.8, 2.2],
    6,
    [1, 2, 3],
  ),
  wind: magic(
    'wind',
    '風の魔晶石',
    '竜巻で引き寄せ、切り刻む',
    16_000,
    ['エアロ', 'トルネード', 'テンペスト'],
    [8, 10, 12],
    [2.4, 3, 3.8],
    8,
    [4, 5, 6],
  ),
  earth: magic(
    'earth',
    '地の魔晶石',
    '岩を落として、体勢を崩しやすくする',
    22_000,
    ['ストーン', 'アースクエイク', 'メテオ'],
    [38, 60, 92],
    [2, 2.8, 3.8],
    10,
    [1, 1, 1],
  ),
  light: magic(
    'light',
    '光の魔晶石',
    '光の柱で焼き、体力を少し吸う',
    28_000,
    ['ホーリー', 'ホーリーレイ', 'ホーリーノヴァ'],
    [15, 18, 21],
    [2, 2.5, 3.2],
    9,
    [2, 3, 4],
  ),
  cure: {
    kind: 'magic',
    name: '癒しの魔晶石',
    note: '自分の体力を回復する',
    price: 24_000,
    spell: ['キュア', 'ハイキュア', 'エクスキュア'],
    value: [22, 38, 60],
    cd: 18,
  },
  all: {
    kind: 'link',
    name: '拡散の支援石',
    note: 'つながった魔法が、周りの敵全員に届く',
    price: 30_000,
    value: [0.6, 0.75, 0.9],
  },
  twin: {
    kind: 'link',
    name: '連唱の支援石',
    note: 'つながった魔法を、続けてもう一度放つ',
    price: 36_000,
    value: [0.5, 0.65, 0.8],
  },
  drain: {
    kind: 'link',
    name: '吸命の支援石',
    note: 'つながった魔法で与えた分、体力が戻る',
    price: 26_000,
    value: [0.08, 0.12, 0.18],
  },
  swift: {
    kind: 'link',
    name: '速唱の支援石',
    note: 'つながった魔法が、早くまた使える',
    price: 26_000,
    value: [0.75, 0.65, 0.55],
  },
  power: { kind: 'trait', name: '剛力の能力石', note: '攻撃力が上がる', price: 20_000, value: [0.06, 0.1, 0.15] },
  keen: { kind: 'trait', name: '鷹の目の能力石', note: '会心率が上がる', price: 20_000, value: [0.04, 0.07, 0.11] },
  life: { kind: 'trait', name: '生命の能力石', note: '最大体力が増える', price: 18_000, value: [10, 20, 35] },
  zeal: {
    kind: 'trait',
    name: '闘志の能力石',
    note: 'やる気がたまりやすくなる',
    price: 18_000,
    value: [0.1, 0.18, 0.28],
  },
  haste: {
    kind: 'trait',
    name: '刻の能力石',
    note: '技のやる気が減り、魔法が早く戻る',
    price: 22_000,
    value: [0.1, 0.18, 0.28],
  },
  guard: {
    kind: 'trait',
    name: '守護の能力石',
    note: '受けるダメージが減る',
    price: 22_000,
    value: [0.05, 0.09, 0.14],
  },
};
export const ORB_IDS = Object.keys(ORBS) as OrbId[];
export const KIND_NAME = { magic: '魔法', link: '支援', trait: '能力' } as const;

export const SOCKET = {
  /** 穴が増えるランク。並びの2つずつがつながる */ at: [1, 1, 6, 12, 18, 25],
  /** 次のレベルに要る経験（累計） */ xp: [0, 25, 90],
  /** 倒した相手でもらえる経験：ふつうの相手、強敵 */ mob: 1,
  boss: 12,
  /** 強敵が石を落とす確率 */ drop: 0.35,
  /** 同じ石を持てる数と、全部で持てる数 */ same: 4,
  max: 48,
};
/** 魔法を放つ：届く距離、放つ瞬間、全体の長さ、2度目までの間、待ち時間を手番に直すときの1手番、拡散が届く距離と人数 */
export const CASTING = { range: 12, at: 0.2, time: 0.46, again: 0.38, turn: 5, spreadR: 11, spreadMax: 5 };
