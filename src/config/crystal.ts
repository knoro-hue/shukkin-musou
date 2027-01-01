import { GIFTS, type Price, type ShardId } from './arms';
import { BOOST } from './turns';
import type { GearId } from './weapons';

/**
 * 結晶盤。中心から5つの方向へ広がる蜘蛛の巣。どの放射線も、内側から順に1つずつ灯す。
 * 外の輪は、メインストーリーを1章終えるごとに1つ開く。枝の先には、戦い方を変える「能力」がある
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
  str: { name: '闘志', base: 8, unit: '' },
  dex: { name: '器用さ', base: 8, unit: '' },
  vit: { name: '体力', base: 8, unit: '' },
  int: { name: '知力', base: 8, unit: '' },
  luck: { name: '運', base: 8, unit: '' },
  power: { name: '攻撃力', base: 0.05, unit: '%' },
  hit: { name: '通常攻撃', base: 0.06, unit: '%' },
  grand: { name: '最終奥義の威力', base: 0.06, unit: '%' },
  crush: { name: '崩し', base: 0.08, unit: '%' },
  keen: { name: '会心率', base: 0.02, unit: '%' },
  burst: { name: '会心ダメージ', base: 0.08, unit: '%' },
  swift: { name: '行動速度', base: 0.02, unit: '%' },
  weak: { name: '弱点の威力', base: 0.05, unit: '%' },
  life: { name: '最大HP', base: 30, unit: '' },
  guard: { name: '被ダメージ', base: 0.015, unit: '%', cut: true },
  regen: { name: '毎番の回復', base: 0.004, unit: '%' },
  leech: { name: '体力吸収', base: 0.004, unit: '%' },
  zeal: { name: 'リミット最大', base: 0.06, unit: '%' },
  fury: { name: 'リミット増加', base: 0.06, unit: '%' },
  haste: { name: '技の待ち', base: 0.02, unit: '%', cut: true },
  calm: { name: '奥義の必要量', base: 0.02, unit: '%', cut: true },
  tech: { name: '技の威力', base: 0.05, unit: '%' },
  elem: { name: '属性の力', base: 0.08, unit: '%' },
  money: { name: 'お金', base: 0.06, unit: '%' },
  shard: { name: 'カケラ', base: 0.06, unit: '%' },
  rare: { name: '珍敵の出現', base: 0.1, unit: '%' },
  gem: { name: '錬金の割引', base: 0.08, unit: '%' },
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
/** 体力1あたりの最大HPの割合と、知力1あたりのリミットの上限 */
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
  double: ['二連撃', '通常攻撃が、素早い2連撃になる'],
  rage: ['逆境', 'HPが半分以下の間、威力が50%上がる'],
  finisher: ['覇気', '最終奥義の威力が50%上がる'],
  breaker: ['粉砕', '体勢を崩した相手への威力が50%上がる'],
  triple: ['連撃の極み', '通常攻撃の手数が、さらに1回増える'],
  opening: ['一番槍', '戦いの最初の攻撃が、必ず会心になる'],
  spirit: ['闘魂', '会心が出るたびに、リミットが5たまる'],
  probe: ['急所突き', '弱点を突くたびに、リミットが4たまる'],
  gale: ['疾風', '自分の番が3回来るたびに、続けてもう1度動ける'],
  sure: ['心眼の極み', '通常攻撃が、必ず会心になる'],
  phoenix: ['不死鳥', '1戦に1度、倒れてもHP50%で立ち上がる'],
  breath: ['深呼吸', '戦いが始まると、HPが30%回復する'],
  drain: ['吸命', '与えたダメージの5%だけ、HPが回復する'],
  thorns: ['茨', '受けたダメージと同じだけ、相手に返す'],
  sturdy: ['金剛の極み', '1回に受けるダメージが、最大HPの25%を超えない'],
  brim: ['満ちる意欲', '戦いの最初に使う技は、待ちなしでもう一度使える'],
  arts: ['奥伝', '技の威力が40%上がる'],
  prism: ['精霊の加護', '属性の力が2倍になる'],
  ignite: ['リミット開放', '戦いが始まると、リミットが50回復する'],
  ember: ['リミットの極み', '最終奥義を使っても、リミットが50は残る'],
  rich: ['黄金', '手に入るお金が50%増える'],
  lure: ['招き猫', '珍しい敵が、2倍現れやすくなる'],
  jewel: ['錬金の極意', '猫錬金で、AとSの能力が2倍出やすくなる'],
  mine: ['採掘', '手に入るカケラが50%増える'],
  jackpot: ['黄金の極み', 'お金・カケラが、さらに1.5倍になる'],
  combo: ['闘心', '通常攻撃でたまるリミットが2倍になる'],
  insight: ['不動の構え', '防御で攻撃を受けるたびに、リミットが8たまる'],
  refund: ['余力', '技で倒すと、その技を待ちなしでもう一度使える'],
  spring: ['リミットの泉', '自分の番のたびに、リミットが5たまる'],
  feast: ['狩人', '敵を倒すたびに、HPが10%回復する'],
} satisfies Record<string, [string, string]>;

/** 能力値といっしょに身につく、おまけの力。zeal はリミットと技の待ちの後押し、cut は技ごとの待ちの短縮、gift は武器ごとに違う能力（arms.ts の GIFTS） */
export type BoonId = 'zeal1' | 'zeal2' | 'zeal3' | 'zeal4' | 'zeal5' | 'gift1' | 'gift2' | 'gift3' | Cut;
/** 技1〜技6の待ちを1ターン縮める */
export type Cut = 'cut1' | 'cut2' | 'cut3' | 'cut4' | 'cut5' | 'cut6';
const ZEALS: Record<string, [string, string]> = {
  zeal1: ['リミットの火種', `戦いが始まるたびに、リミットが${BOOST.start}たまる`],
  zeal2: ['リミット循環', `リミットが、${Math.round((BOOST.gain - 1) * 100)}%多くたまる`],
  zeal3: ['限界突破', `リミットの最大値が${BOOST.cap}増える`],
  zeal4: ['無駄なき太刀筋', `「技」の待ちが${Math.round((1 - BOOST.thrift) * 100)}%短くなる`],
  zeal5: ['勝鬨', '「技」で倒すと、その技の待ちが半分になる'],
};
/** 名前と説明。武器の目覚めは、いま持っている武器の能力を見せる */
export function boonText(b: BoonId, g: GearId): [string, string] {
  if (ZEALS[b]) return ZEALS[b];
  if (b.startsWith('cut')) return [`技${b[3]} 短縮`, `全部の武器で、技${b[3]}の待ちが1ターン短くなる`];
  const q = GIFTS[g][+b[4] - 1];
  return [q.name, `${q.note}（武器ごとに違う能力）`];
}
/** どの結晶に付くか */
const BOONS: Record<string, BoonId> = {
  'int-1': 'zeal1',
  'int-3': 'zeal2',
  'int-4': 'zeal3',
  'int-10': 'zeal4',
  'int-11': 'zeal5',
  'str-3': 'gift1',
  'dex-4': 'gift2',
  'dex-11': 'gift3',
  'str-10': 'cut1',
  'vit-10': 'cut2',
  'luck-10': 'cut3',
  'luck-4': 'cut4',
  'vit-4': 'cut5',
  'str-11': 'cut6',
};

/** 能力の強さ。割合か、たまる量 */
export const ABILITY = {
  breaker: 1.5,
  sturdy: 0.25,
  ember: 50,
  ignite: 50,
  breath: 0.3,
  spring: 5,
  spirit: 5,
  probe: 4,
  insight: 8,
  feast: 0.1,
  /** 何番ごとに続けて動けるか */ gale: 3,
};

interface PathDef {
  mark: string;
  name: string;
  color: string;
  /** 主に使うカケラ */ shard: ShardId;
  /** 4つの枝で上がる能力。外側・外側・内側・内側 */ arms: [TraitId, TraitId, TraitId, TraitId];
  /** 外側の枝の途中。省くと、この方向の能力値 */ turn?: [TraitId, TraitId];
  /** 枝の先の能力4つと、いちばん奥の1つ */ tips: [AbilityId, AbilityId, AbilityId, AbilityId, AbilityId];
}
export const PATHS: Record<PathId, PathDef> = {
  str: {
    mark: '闘',
    name: '闘志',
    color: '#ff7a5c',
    shard: 'guts',
    arms: ['hit', 'crush', 'power', 'grand'],
    tips: ['double', 'breaker', 'rage', 'finisher', 'triple'],
  },
  dex: {
    mark: '技',
    name: '心眼',
    color: '#ffd45c',
    shard: 'cost',
    arms: ['keen', 'swift', 'burst', 'weak'],
    tips: ['opening', 'gale', 'spirit', 'probe', 'sure'],
  },
  luck: {
    mark: '運',
    name: '黄金',
    color: '#66ecec',
    shard: 'post',
    arms: ['money', 'shard', 'rare', 'gem'],
    tips: ['rich', 'mine', 'lure', 'jewel', 'jackpot'],
  },
  int: {
    mark: '智',
    name: '叡智',
    color: '#c79bff',
    shard: 'meet',
    arms: ['zeal', 'fury', 'tech', 'elem'],
    turn: ['haste', 'calm'],
    tips: ['brim', 'ignite', 'arts', 'prism', 'ember'],
  },
  vit: {
    mark: '体',
    name: '生命',
    color: '#6fe39a',
    shard: 'post',
    arms: ['life', 'guard', 'regen', 'leech'],
    tips: ['phoenix', 'thorns', 'breath', 'drain', 'sturdy'],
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
  /** 値段と上がる量の段（0〜7） */ tier: number;
  /** 蜘蛛の巣の何本目の放射線（0〜9、真上から右回り）と、内から何番目の輪（1〜7） */ spoke: number;
  ring: number;
  /** 大きさ：ふつう、大きい、能力 */ size: 0 | 1 | 2;
  name: string;
  gifts: Partial<Traits>;
  ability?: AbilityId;
  /** おまけの力 */ boon?: BoonId;
  price: Price;
  /** 盤の上の場所 */ x: number;
  y: number;
  /** つながる結晶 */ links: string[];
}
/** 段ごとの、上がる量の倍率・お金・カケラ */
const GROW = [1, 1.3, 1.6, 2, 2.6, 3.4, 0, 0],
  MONEY = [1_000, 2_000, 4_000, 9_000, 20_000, 42_000, 90_000, 200_000],
  SHARD = [2, 3, 5, 9, 15, 24, 40, 70],
  /** 大きい結晶の、量と値段の倍率 */ BIG = 1.8;
/**
 * 盤は、蜘蛛の巣。10本の放射線と、同じ間隔の輪が交わる所に、結晶を1つずつ置く。隣り合う結晶は、すべてつながる
 *   GAP は輪の間隔。内側の BARE 本は、結晶を置かない糸だけの輪
 */
export const WEB = { spokes: 10, rings: 7, gap: 1.9, bare: 2 };
export const radiusOf = (ring: number) => (ring + WEB.bare) * WEB.gap;
/** 結晶を組み立てる部品：[段, 大きさ, 上がる能力（0〜3 は枝、main は能力値、turn は枝の途中、tip は能力）] */
const BITS: Record<string, [number, 0 | 1 | 2, string]> = {
  a1: [1, 0, '0'],
  a2: [2, 0, '0'],
  a3: [3, 1, '0'],
  a4: [4, 0, 'turn0'],
  a5: [5, 0, '0'],
  A: [6, 2, 'tip0'],
  r: [0, 1, 'main'],
  c3: [3, 0, '2'],
  c4: [4, 0, '2'],
  m4: [4, 1, 'main'],
  c5: [5, 1, '2'],
  C: [6, 2, 'tip2'],
  Z: [7, 2, 'tip4'],
  m2: [2, 0, 'main'],
  d3: [3, 0, '3'],
  d4: [4, 0, '3'],
  b4: [4, 0, 'turn1'],
  m5: [5, 0, 'main'],
  d5: [5, 1, '3'],
  D: [6, 2, 'tip3'],
  b1: [1, 0, '1'],
  b2: [2, 0, '1'],
  b3: [3, 1, '1'],
  b5: [5, 0, '1'],
  B: [6, 2, 'tip1'],
};
/** となりの方向との架け橋の、段と大きさ。両方の能力値が上がる */
const SEAMS: Record<string, [number, 0 | 1 | 2]> = { s1: [2, 0], s2: [4, 1], s3: [6, 2] };
/** 1つの方向は、放射線2本。内側の輪から外側へ。1つの結晶に、部品をいくつかまとめる */
const SPOKES: string[][][] = [
  [['r', 'a1'], ['a2', 's1'], ['a3', 'c3'], ['c4', 'm4', 'a4'], ['A', 'a5'], ['C', 'm5'], ['Z']],
  [['b1', 'm2'], ['b2', 'd3'], ['b3', 'd4', 'b4'], ['s2', 'c5'], ['B', 'b5'], ['D', 'd5'], ['s3']],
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
  if (tier === 7) Object.assign(out, { top: 5, trump: 2 });
  return out;
}
export const CORE = 'core';
/** 始めから灯っている結晶 */
export const START = ['str-1', 'vit-1'];
export const NODES: Node[] = [];
export const NODE = new Map<string, Node>();
/** 140個だった頃の結晶の値段。古い保存で灯していた分を返すために使う。始めから灯っていた2つは返さない */
export const OLD_WEB = new Map<string, Price>();
{
  const at = new Map<string, Node>(),
    round = (k: TraitId, v: number) => (TRAITS[k].unit ? Math.round(v * 1000) / 1000 : Math.round(v)),
    gain = (k: TraitId, tier: number, size: number) => round(k, TRAITS[k].base * GROW[tier] * (size ? BIG : 1));
  AROUND.forEach((path, i) => {
    const d = PATHS[path],
      also = AROUND[(i + 1) % AROUND.length];
    SPOKES.forEach((line, n) =>
      line.forEach((bits, j) => {
        const gifts: Partial<Traits> = {},
          price: Price = {},
          add = (k: TraitId, v: number) => (gifts[k] = round(k, (gifts[k] ?? 0) + v));
        let ability: AbilityId | undefined,
          tier = 0,
          size: 0 | 1 | 2 = 0,
          bridge = false;
        for (const id of bits) {
          const seam = SEAMS[id],
            [t, z] = seam ?? BITS[id],
            cost = priceOf(t, z, d.shard, seam && PATHS[also].shard);
          OLD_WEB.set(`${path}-${id}`, cost);
          for (const [k, v] of Object.entries(cost) as [keyof Price, number][]) price[k] = (price[k] ?? 0) + v;
          tier = Math.max(tier, t);
          size = Math.max(size, z) as typeof size;
          if (seam) {
            if (z === 2) {
              ability = BRIDGE[i];
              bridge = true;
            } else for (const k of [path, also]) add(k, gain(k, t, 0));
            continue;
          }
          const what = BITS[id][2];
          if (what.startsWith('tip')) ability = d.tips[+what[3]];
          else {
            const k: TraitId =
              what === 'main' ? path : what.startsWith('turn') ? (d.turn?.[+what[4]] ?? path) : d.arms[+what];
            add(k, gain(k, t, z));
          }
        }
        const spoke = i * SPOKES.length + n,
          ring = j + 1,
          id = `${path}-${n * 7 + ring}`,
          a = ((spoke - 0.5) / WEB.spokes) * Math.PI * 2,
          r = radiusOf(ring),
          L = Object.entries(gifts) as [TraitId, number][],
          name = ability ? ABILITIES[ability][0] : `${TRAITS[L[0][0]].name}${amount(...L[0])}${L[1] ? ' ほか' : ''}`,
          node: Node = {
            id,
            path,
            also: bridge ? also : undefined,
            tier,
            spoke,
            ring,
            size,
            name,
            gifts,
            ability,
            boon: BOONS[id],
            price,
            x: Math.sin(a) * r,
            y: Math.cos(a) * r,
            links: [],
          };
        NODES.push(node);
        NODE.set(id, node);
        at.set(`${spoke}/${ring}`, node);
      }),
    );
  });
  for (const id of ['str-r', 'vit-r']) OLD_WEB.set(id, {});
  // 縦（放射線）と横（輪）の、隣どうしをつなぐ
  for (const q of NODES) {
    const n = WEB.spokes;
    if (q.ring === 1) q.links.push(CORE);
    for (const [s, r] of [
      [q.spoke, q.ring - 1],
      [q.spoke, q.ring + 1],
      [(q.spoke + 1) % n, q.ring],
      [(q.spoke + n - 1) % n, q.ring],
    ]) {
      const o = at.get(`${s}/${r}`);
      if (o) q.links.push(o.id);
    }
  }
}
/** 線を引く組。重ならないように1度ずつ */
export const EDGES: [string, string][] = NODES.flatMap((q) =>
  q.links.filter((id) => id === CORE || id < q.id).map((id): [string, string] => [id, q.id]),
);
/** 灯すと何が起きるか */
export const giftText = (q: Node): string =>
  [
    ...(q.ability ? [ABILITIES[q.ability][1]] : []),
    ...(Object.entries(q.gifts) as [TraitId, number][]).map(([k, v]) => TRAITS[k].name + amount(k, v)),
  ].join('　');

/** 闇商人が売るカケラ。[種類, 数, 値段] */
export const DARK_SHARDS: [ShardId, number, number][] = [
  ['post', 30, 12_000],
  ['meet', 20, 24_000],
  ['cost', 20, 24_000],
  ['guts', 20, 24_000],
  ['top', 5, 150_000],
  ['trump', 2, 320_000],
];
