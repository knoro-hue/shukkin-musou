import type { Price, ShardId } from './arms';

/**
 * 結晶盤。中心から5つの方向へ枝分かれして広がる網。灯した結晶の隣なら、どこへでも伸ばせる。
 * 隣り合う方向どうしも、横の結晶でつながる。枝の先には、戦い方を変える「能力」がある
 */
export type PathId = 'str' | 'dex' | 'vit' | 'int' | 'luck';
export type TraitId =
  | PathId
  | 'power'
  | 'hit'
  | 'grand'
  | 'crush'
  | 'keen'
  | 'burst'
  | 'swift'
  | 'weak'
  | 'life'
  | 'guard'
  | 'regen'
  | 'leech'
  | 'zeal'
  | 'fury'
  | 'haste'
  | 'calm'
  | 'tech'
  | 'elem'
  | 'money'
  | 'shard'
  | 'rare'
  | 'gem';
export type Traits = Record<TraitId, number>;
/** 名前、始めの段で上がる量、見せ方。% は割合。cut は減らす効き目 */
export const TRAITS: Record<TraitId, { name: string; base: number; unit: '%' | ''; cut?: boolean }> = {
  str: { name: '腕力', base: 8, unit: '' },
  dex: { name: '器用さ', base: 8, unit: '' },
  vit: { name: '体力', base: 8, unit: '' },
  int: { name: '知力', base: 8, unit: '' },
  luck: { name: '運', base: 8, unit: '' },
  power: { name: '攻撃力', base: 0.05, unit: '%' },
  hit: { name: '通常攻撃', base: 0.06, unit: '%' },
  grand: { name: '必殺の威力', base: 0.06, unit: '%' },
  crush: { name: '崩し', base: 0.08, unit: '%' },
  keen: { name: '会心率', base: 0.02, unit: '%' },
  burst: { name: '会心ダメージ', base: 0.08, unit: '%' },
  swift: { name: '行動速度', base: 0.02, unit: '%' },
  weak: { name: '弱点の威力', base: 0.05, unit: '%' },
  life: { name: '最大HP', base: 30, unit: '' },
  guard: { name: '被ダメージ', base: 0.015, unit: '%', cut: true },
  regen: { name: '毎番の回復', base: 0.004, unit: '%' },
  leech: { name: '体力吸収', base: 0.004, unit: '%' },
  zeal: { name: 'やる気', base: 0.06, unit: '%' },
  fury: { name: '闘気', base: 0.06, unit: '%' },
  haste: { name: 'やる気消費', base: 0.02, unit: '%', cut: true },
  calm: { name: '闘気消費', base: 0.02, unit: '%', cut: true },
  tech: { name: '技の威力', base: 0.05, unit: '%' },
  elem: { name: '属性の力', base: 0.08, unit: '%' },
  money: { name: 'お金', base: 0.06, unit: '%' },
  shard: { name: 'カケラ', base: 0.06, unit: '%' },
  rare: { name: '珍敵の出現', base: 0.1, unit: '%' },
  gem: { name: 'ジェム', base: 0.08, unit: '%' },
};
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
export const NO_TRAITS = Object.fromEntries(TRAIT_IDS.map((k) => [k, 0])) as Traits;
/** 足し合わせても、ここまでしか効かない */
export const TRAIT_MAX: Partial<Traits> = { guard: 0.6, haste: 0.6, calm: 0.5 };
/** 5つの能力値の、1あたりの効き目。鍛錬で上げた分にも、結晶盤で上げた分にも同じだけ効く */
export const POINT: Record<PathId, Partial<Traits>> = {
  str: { power: 0.015, crush: 0.005 },
  dex: { keen: 0.0015, burst: 0.004, swift: 0.003 },
  /** 最大HPは割合で増える（total.ts） */ vit: { regen: 0.0004 },
  int: { tech: 0.01, grand: 0.01, elem: 0.006, fury: 0.003, haste: 0.002, calm: 0.0015 },
  luck: { money: 0.005, shard: 0.005, rare: 0.01 },
};
/** 体力1あたりの最大HPの割合と、知力1あたりのやる気の上限 */
export const VIT_HP = 0.01;
export const INT_CAP = 0.5;
/** 量を文字にする */
export const amount = (k: TraitId, v: number) => {
  const { unit, cut } = TRAITS[k];
  return `${cut ? '−' : '+'}${unit ? `${Math.round(v * 1000) / 10}%` : Math.round(v)}`;
};
/** 能力値が n 上がると、何がどれだけ良くなるか。目立つものから2つまで */
export const meritOf = (k: PathId, n: number): string[] =>
  [
    ...(k === 'vit' ? [`最大HP+${Math.round(n * VIT_HP * 1000) / 10}%`] : []),
    ...(Object.entries(POINT[k]) as [TraitId, number][]).map(([t, v]) => TRAITS[t].name + amount(t, v * n)),
  ].slice(0, 2);

/** 枝の先で身につく、戦い方の変わる能力 */
export type AbilityId = keyof typeof ABILITIES;
export const ABILITIES = {
  double: ['二連撃', '通常攻撃の判定が2回になる'],
  rage: ['逆境', 'HPが半分以下の間、威力が50%上がる'],
  finisher: ['覇気', '必殺・奥義の威力が50%上がる'],
  breaker: ['粉砕', '体勢を崩した相手への威力が50%上がる'],
  charge: ['溜め', '「防御」の次に出す攻撃・技・必殺の威力が2倍になる'],
  rampage: ['無双', '敵を倒すと、続けてもう1度動ける'],
  triple: ['連撃の極み', '通常攻撃の判定が、さらに1回増える'],
  opening: ['一番槍', '戦いの最初の攻撃が、必ず会心になる'],
  spirit: ['闘魂', '会心が出るたびに、闘気が5たまる'],
  probe: ['急所突き', '弱点を突くたびに、やる気が8たまる'],
  gale: ['疾風', '自分の番が3回来るたびに、続けてもう1度動ける'],
  pursuit: ['追い打ち', '相手の体勢を崩すと、続けてもう1度動ける'],
  spotless: ['無傷の集中', '戦いで1度も打たれていない間、威力が30%上がる'],
  sure: ['心眼の極み', '通常攻撃が、必ず会心になる'],
  phoenix: ['不死鳥', '1戦に1度、倒れてもHP50%で立ち上がる'],
  breath: ['深呼吸', '戦いが始まると、HPが30%回復する'],
  drain: ['吸命', '与えたダメージの5%だけ、HPが回復する'],
  thorns: ['茨', '受けたダメージと同じだけ、相手に返す'],
  mindshield: ['気合いの盾', '受けるダメージの40%を、HPの代わりにやる気で受ける'],
  stoic: ['仁王立ち', '受けるダメージが半分になる。代わりに、見切りと受け流しが出なくなる'],
  sturdy: ['金剛の極み', '1回に受けるダメージが、最大HPの25%を超えない'],
  brim: ['満ちる意欲', '戦いが始まると、やる気が満タンになる'],
  arts: ['奥伝', '技の威力が40%上がる'],
  prism: ['精霊の加護', '属性の力が2倍になる'],
  ignite: ['闘気開放', '戦いが始まると、闘気が50回復する'],
  overdraw: ['身を削る', 'やる気が足りない技も、足りない分をHPで払って出せる'],
  allweak: ['万象の弱点', 'どの属性の攻撃でも、必ず弱点を突いたことになる'],
  ember: ['闘気の極み', '必殺・奥義を使っても、闘気が50残る'],
  rich: ['黄金', '手に入るお金が50%増える'],
  lure: ['招き猫', '珍しい敵が、2倍現れやすくなる'],
  jewel: ['宝石商', '手に入るジェムが2倍になる'],
  mine: ['採掘', '手に入るカケラが50%増える'],
  giant: ['大物狩り', '役職者や名のある強敵との戦いで、威力が30%上がる'],
  victory: ['勝利の余韻', '戦いに勝つと、HPとやる気が30%戻る'],
  jackpot: ['黄金の極み', 'お金・カケラ・ジェムが、さらに1.5倍になる'],
  combo: ['闘心', '通常攻撃でたまる闘気が2倍になる'],
  insight: ['見切りの才', '見切り・受け流しのたびに、やる気が15たまる'],
  refund: ['余力', '技で倒すと、使ったやる気が全部戻る'],
  spring: ['闘気の泉', '自分の番のたびに、闘気が5たまる'],
  feast: ['狩人', '敵を倒すたびに、HPが10%回復する'],
} satisfies Record<string, [string, string]>;

/** 能力の強さ。割合か、たまる量 */
export const ABILITY = {
  breaker: 1.5,
  sturdy: 0.25,
  ember: 50,
  ignite: 50,
  breath: 0.3,
  spring: 5,
  spirit: 5,
  probe: 8,
  insight: 15,
  feast: 0.1,
  charge: 2,
  spotless: 1.3,
  giant: 1.3,
  mindshield: 0.4,
  stoic: 0.5,
  victory: 0.3,
  /** やる気1が、最大HPのどれだけに当たるか。気合いの盾と、身を削るで使う */ breathOf: 0.006,
  /** 何番ごとに続けて動けるか */ gale: 3,
};

interface PathDef {
  mark: string;
  name: string;
  color: string;
  /** 主に使うカケラ */ shard: ShardId;
  /** 4つの枝で上がる能力。外側・外側・内側・内側 */ arms: [TraitId, TraitId, TraitId, TraitId];
  /** 外側の枝の途中。省くと、この方向の能力値 */ turn?: [TraitId, TraitId];
  /** 枝の先の能力4つ、いちばん奥の1つ、いちばん外の2つ */ tips: readonly AbilityId[];
}
export const PATHS: Record<PathId, PathDef> = {
  str: {
    mark: '剛',
    name: '剛力',
    color: '#ff7a5c',
    shard: 'guts',
    arms: ['hit', 'crush', 'power', 'grand'],
    tips: ['double', 'breaker', 'rage', 'finisher', 'triple', 'rampage', 'charge'],
  },
  dex: {
    mark: '技',
    name: '心眼',
    color: '#ffd45c',
    shard: 'cost',
    arms: ['keen', 'swift', 'burst', 'weak'],
    tips: ['opening', 'gale', 'spirit', 'probe', 'sure', 'spotless', 'pursuit'],
  },
  luck: {
    mark: '運',
    name: '黄金',
    color: '#66ecec',
    shard: 'post',
    arms: ['money', 'shard', 'rare', 'gem'],
    tips: ['rich', 'mine', 'lure', 'jewel', 'jackpot', 'giant', 'victory'],
  },
  int: {
    mark: '智',
    name: '闘志',
    color: '#c79bff',
    shard: 'meet',
    arms: ['zeal', 'fury', 'tech', 'elem'],
    turn: ['haste', 'calm'],
    tips: ['brim', 'ignite', 'arts', 'prism', 'ember', 'overdraw', 'allweak'],
  },
  vit: {
    mark: '体',
    name: '生命',
    color: '#6fe39a',
    shard: 'post',
    arms: ['life', 'guard', 'regen', 'leech'],
    tips: ['phoenix', 'thorns', 'breath', 'drain', 'sturdy', 'stoic', 'mindshield'],
  },
};
/** 鍛錬や一覧に並べる順 */
export const PATH_IDS: PathId[] = ['str', 'dex', 'vit', 'int', 'luck'];
/** 盤の上で、真上から右回りに並ぶ順。隣どうしが横につながる */
export const AROUND: PathId[] = ['str', 'dex', 'luck', 'int', 'vit'];
/** となりの方向との境目にある能力。AROUND の順で、その方向と次の方向の間 */
const BRIDGE: AbilityId[] = ['combo', 'insight', 'refund', 'spring', 'feast'];

export interface Node {
  id: string;
  /** 方向。境目の結晶は、右回りで手前の方向 */ path: PathId;
  /** 境目の結晶の、もう片方の方向 */ also?: PathId;
  /** 中心から何段目か（0〜8） */ tier: number;
  /** 大きさ：ふつう、大きい、能力 */ size: 0 | 1 | 2;
  name: string;
  gifts: Partial<Traits>;
  ability?: AbilityId;
  price: Price;
  /** 盤の上の場所 */ x: number;
  y: number;
  /** つながる結晶 */ links: string[];
}
/** 段ごとの、上がる量の倍率・お金・カケラ */
const GROW = [1, 1.3, 1.6, 2, 2.6, 3.4, 0, 0, 0],
  MONEY = [1_000, 2_000, 4_000, 9_000, 20_000, 42_000, 90_000, 130_000, 200_000],
  SHARD = [2, 3, 5, 9, 15, 24, 40, 52, 70],
  /** 段の中心からの距離 */ FAR = [1.9, 3.3, 4.8, 6.3, 7.9, 9.5, 11.4, 13.4, 13.4],
  /** 大きい結晶の、量と値段の倍率 */ BIG = 1.8;
/** 1つの方向の形。[名前, 段, 角度(度), 大きさ, 上がる能力（0〜3 は枝、main は能力値、turn は枝の途中）, つながる元] */
type Slot = [string, number, number, 0 | 1 | 2, string, string[]];
const SHAPE: Slot[] = [
  ['r', 0, 0, 1, 'main', ['core']],
  ['a1', 1, -17, 0, '0', ['r']],
  ['b1', 1, 17, 0, '1', ['r']],
  ['a2', 2, -19, 0, '0', ['a1']],
  ['m2', 2, 1, 0, 'main', ['a1', 'b1']],
  ['b2', 2, 19.5, 0, '1', ['b1']],
  ['a3', 3, -25, 1, '0', ['a2']],
  ['c3', 3, -8, 0, '2', ['m2']],
  ['d3', 3, 9, 0, '3', ['m2']],
  ['b3', 3, 25, 1, '1', ['b2']],
  ['a4', 4, -24, 0, 'turn0', ['a3']],
  ['c4', 4, -14, 0, '2', ['a3', 'c3']],
  ['m4', 4, 0, 1, 'main', ['c3', 'd3']],
  ['d4', 4, 14, 0, '3', ['d3', 'b3']],
  ['b4', 4, 24, 0, 'turn1', ['b3']],
  ['a5', 5, -26, 0, '0', ['a4']],
  ['c5', 5, -13, 1, '2', ['c4']],
  ['m5', 5, 1, 0, 'main', ['m4']],
  ['d5', 5, 13, 1, '3', ['d4']],
  ['b5', 5, 26, 0, '1', ['b4']],
  ['A', 6, -25, 2, 'tip0', ['a5']],
  ['C', 6, -9, 2, 'tip2', ['c5', 'm5']],
  ['D', 6, 9, 2, 'tip3', ['m5', 'd5']],
  ['B', 6, 25, 2, 'tip1', ['b5']],
  ['P', 7, -18, 2, 'tip5', ['A', 'C']],
  ['Q', 7, 18, 2, 'tip6', ['D', 'B']],
  ['Z', 8, 0, 2, 'tip4', ['C', 'D']],
];
/** 境目の結晶。[名前, 段, 大きさ, 手前の方向のつながる元, 次の方向のつながる元] */
const SEAMS: [string, number, 0 | 1 | 2, string, string][] = [
  ['s1', 2, 0, 'b2', 'a2'],
  ['s2', 4, 1, 'b4', 'a4'],
  ['s3', 6, 2, 'b5', 'a5'],
];
function priceOf(tier: number, size: number, a: ShardId, b?: ShardId): Price {
  const heavy = size === 1 ? BIG : 1,
    n = Math.round(SHARD[tier] * heavy),
    out: Price = { money: Math.round((MONEY[tier] * heavy) / 500) * 500 };
  // 始めの2段は、街の誰からでも出る霊銀だけで進める
  if (tier < 2) out.post = n;
  else {
    out.post = Math.round(n * 0.5);
    for (const s of b ? [a, b] : [a]) out[s] = (out[s] ?? 0) + Math.round(b ? n * 0.5 : n);
  }
  if (tier === 6) out.top = 2;
  if (tier === 7) Object.assign(out, { top: 3, trump: 1 });
  if (tier === 8) Object.assign(out, { top: 5, trump: 2 });
  return out;
}
export const CORE = 'core';
/** 始めから灯っている結晶 */
export const START = ['str-r', 'vit-r'];
export const NODES: Node[] = [];
export const NODE = new Map<string, Node>();
{
  const put = (q: Omit<Node, 'x' | 'y' | 'name'>, deg: number) => {
      // 機械で並べたように見えないよう、少しだけずらす
      const n = NODES.length,
        a = ((deg + Math.sin(n * 7.3) * 1.3) * Math.PI) / 180,
        r = FAR[q.tier] + Math.sin(n * 4.1) * 0.16,
        [[k, v]] = (Object.entries(q.gifts) as [TraitId, number][]).concat([['str', 0]]),
        name = q.ability ? ABILITIES[q.ability][0] : q.also ? '架け橋' : `${TRAITS[k].name}${amount(k, v)}`,
        node = { ...q, name, x: Math.sin(a) * r, y: Math.cos(a) * r };
      NODES.push(node);
      NODE.set(q.id, node);
    },
    step = 360 / AROUND.length,
    round = (k: TraitId, v: number) => (TRAITS[k].unit ? Math.round(v * 1000) / 1000 : Math.round(v)),
    gain = (k: TraitId, tier: number, size: number) => round(k, TRAITS[k].base * GROW[tier] * (size ? BIG : 1));
  AROUND.forEach((path, i) => {
    const d = PATHS[path];
    for (const [id, tier, deg, size, what, from] of SHAPE) {
      const tip = what.startsWith('tip') ? d.tips[+what[3]] : undefined,
        turn = what.startsWith('turn') ? (d.turn?.[+what[4]] ?? path) : null,
        k: TraitId = what === 'main' ? path : (turn ?? d.arms[+what]);
      put(
        {
          id: `${path}-${id}`,
          path,
          tier,
          size,
          gifts: tip ? {} : { [k]: gain(k, tier, size) },
          ability: tip,
          price: priceOf(tier, size, d.shard),
          links: from.map((f) => (f === CORE ? CORE : `${path}-${f}`)),
        },
        i * step + deg,
      );
    }
  });
  AROUND.forEach((path, i) => {
    const also = AROUND[(i + 1) % AROUND.length];
    for (const [id, tier, size, from, to] of SEAMS)
      put(
        {
          id: `${path}-${id}`,
          path,
          also,
          tier,
          size,
          gifts: size === 2 ? {} : { [path]: gain(path, tier, 0), [also]: gain(also, tier, 0) },
          ability: size === 2 ? BRIDGE[i] : undefined,
          price: priceOf(tier, size, PATHS[path].shard, PATHS[also].shard),
          links: [`${path}-${from}`, `${also}-${to}`],
        },
        (i + 0.5) * step,
      );
  });
  // つながりは、両側から引けるようにする
  for (const q of NODES) for (const id of q.links) NODE.get(id)?.links.push(q.id);
  for (const q of NODES) q.links = [...new Set(q.links)];
}
/** 線を引く組。重ならないように1度ずつ */
export const EDGES: [string, string][] = NODES.flatMap((q) =>
  q.links.filter((id) => id === CORE || id < q.id).map((id): [string, string] => [id, q.id]),
);
/** 灯すと何が起きるか */
export const giftText = (q: Node): string =>
  q.ability
    ? ABILITIES[q.ability][1]
    : (Object.entries(q.gifts) as [TraitId, number][]).map(([k, v]) => TRAITS[k].name + amount(k, v)).join('　');

/** 闇商人が売るカケラ。[種類, 数, 値段] */
export const DARK_SHARDS: [ShardId, number, number][] = [
  ['post', 30, 12_000],
  ['meet', 20, 24_000],
  ['cost', 20, 24_000],
  ['guts', 20, 24_000],
  ['top', 5, 150_000],
  ['trump', 2, 320_000],
];
