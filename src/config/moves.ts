/**
 * 武器ごとの技。ここだけを変えれば、動き・威力・光・技表の全てに反映される。
 * 「攻撃」は渾身の1撃。「技」は武器ごとに5種類で、上の段ほど強く、次に使えるまでの待ちも長い。
 * 奥義は specials.ts、最終奥義は artes.ts。光の形は render/arts.ts。
 */
import type { ArtId } from '../render/arts';
import { FURY } from './turns';
import { WEAPON_FINISH, type FinishVfx } from './finish';
import { ARTES } from './artes';
import { EFFECTS, TECH_EFFECTS, effect, type EffectId } from './debuffs';
import type { CraftId } from './crafts';
import { ELEMENT, elementOf, type ElementId } from './elements';
import type { StageId } from './acts';
import { SPECIALS } from './specials';
import type { SwingRef } from './swings';

/** one は選んだ1人だけ、all は全員 */
type Area = 'one' | 'all';
/** 飛び道具の見た目。n は1回に出す数 */
export interface ShotDef {
  kind: 'bullet' | 'slug' | 'orb';
  n: number;
  /** 光や弾が届くまでの秒数 */ fly: number;
}
/** 間合いの取り方 */
type Way =
  /** 残像を引いて、相手の真後ろ 0.8〜1.2m へ回り込む */
  | 'behind'
  /** 残像を引いて、一瞬で懐へ入る */
  | 'blink'
  /** すれ違いざまに斬り抜ける */
  | 'cross'
  /** その場から届かせる */
  | 'stay';
export interface MoveDef {
  name: string;
  /** 読み */ read?: string;
  hits: SwingRef[];
  /** 1撃の威力 */ dmg: number;
  /** 1撃の中で続けて当たる回数（手応えだけ。数字は締めに1回） */ multi?: number;
  /** 通常攻撃の連撃。1発ごとの威力の割合（二連撃・連撃の極みで増えた分）。数字も1発ごとに出る */ combo?: readonly number[];
  area: Area;
  /** 使った後、もう一度使えるまでに待つ自分の番の数。0 は基本の攻撃 */ wait: number;
  /** 相手の体勢を崩す強さ */ crush: number;
  word?: string;
  shot?: ShotDef;
  way?: Way;
  /** 途中の1撃の光 / 締めの光 */ via?: ArtId;
  art?: ArtId;
  /** 振りの速さの倍率 */ tempo?: number;
  /** 締めの前に止まる秒数。跳ぶ技では、頂点で浮いている長さ */ hold?: number;
  /** 締めの光（config/finish.ts）。技だけが持つ */ finishVfxPreset?: FinishVfx;
  /** 締めで跳び上がる高さ（m） */ high?: number;
  /** 宙の相手を打つ。相手を浮かせる高さ（m） */ float?: number;
  /** 締めで真上へ打ち上げる */ launch?: boolean;
  /** 締めで床へ叩き落とす */ slam?: boolean;
  /** 締めを打った形のまま止まる。次の振りへは決してつながない */ still?: boolean;
  /** 当たってから相手が崩れるまでの秒数 */ late?: number;
  /** 締めまでに、体ごと回る回数 */ spin?: number;
  /** 銃口を左から右へ薙ぐ角度（rad） */ fan?: number;
  /** 手付けの動きと時間割（config/crafts.ts）で見せる */ craft?: CraftId;
  /** 立ち位置ごと動く、手付けの舞台（config/acts.ts）で見せる */ stage?: StageId;
  /** 振り終えた後の、とどめの舞台 */ tail?: StageId;
  /** 術の属性と、魔導書の紫のまま見せるか */ element?: ElementId;
  dark?: boolean;
  /** 奥義の台本で見せる、技の最後の1つ */ grand?: boolean;
  /** 痺れさせ、次の番を遅らせる */ stun?: boolean;
  /** 締めで付ける効果（config/debuffs.ts） */ effect?: EffectId;
}
export interface Style {
  name: string;
  note: string;
  /** 離れて戦う */ far: boolean;
  /** 振りの速さの倍率 */ quick: number;
  /** 命令の「攻撃」。1撃だけ */ attack: MoveDef;
  /** 弱い順 */ techs: MoveDef[];
}
/** 連撃になった通常攻撃で、締めの前に入れる振り。魔導書は振らず、気弾を続けて撃つ */
const FLURRY: Record<StyleId, SwingRef[]> = {
  fists: ['lead', 'straight', 'body'],
  rulers: ['slashA', 'slashB', 'slashA'],
  harisen: ['sweepA', 'sweepB', 'sweepA'],
  stapler: ['fire', 'fire', 'fire'],
  psy: [],
};
/** 増えた分の威力（more）を足して、通常攻撃を連撃にする。元の1撃を、締めに置く */
export function flurry(id: StyleId, m: MoveDef, more: readonly number[]): MoveDef {
  if (!more.length) return m;
  const lead = FLURRY[id].slice(0, more.length);
  return { ...m, hits: [...lead, ...m.hits], combo: [...more, 1], multi: undefined };
}
type Tier = { wait: number; dmg: number };
/** 技の段。上の段ほど、待ちと威力（合計）が大きい。どれも最初から使える */
export const TIERS: readonly Tier[] = [
  { wait: 1, dmg: 66 },
  { wait: 2, dmg: 88 },
  { wait: 3, dmg: 118 },
  { wait: 4, dmg: 148 },
  { wait: 5, dmg: 188 },
];
/** 全員に届く技は、1人あたりを軽くする */
const SPREAD = 0.74;
type Opt = Partial<MoveDef>;
const hit = (name: string, dmg: number, ref: SwingRef, crush: number, o: Opt = {}): MoveDef => ({
    name,
    hits: [ref],
    dmg,
    area: 'one',
    wait: 0,
    crush,
    ...o,
  }),
  /** 技の中身。威力と待ちは、並べた段（TIERS）で決まる */
  tech = (name: string, read: string, hits: SwingRef[], crush: number, art: ArtId, o: Opt = {}): Opt => ({
    name,
    read,
    hits,
    crush,
    art,
    ...o,
  }),
  /** 魔導書の術。右を向いて読み、左手だけで放つ */
  spell = (name: string, read: string, crush: number, art: ArtId, o: Opt = {}): Opt =>
    tech(name, read, ['invoke'], crush, art, { way: 'stay', ...o }),
  /** power は武器の重さによる威力の倍率 */
  ladder = (power: number, L: Opt[]): MoveDef[] =>
    L.map((m, i) => {
      const { wait, dmg } = TIERS[i],
        area = m.area ?? 'one',
        all = area === 'all' ? SPREAD : 1;
      return {
        ...(m as MoveDef),
        wait,
        area,
        dmg: Math.round(((dmg * power * all) / m.hits!.length) * 10) / 10,
      };
    });

export type StyleId = 'fists' | 'rulers' | 'harisen' | 'stapler' | 'psy';
const BULLET: ShotDef = { kind: 'bullet', n: 1, fly: 0.09 },
  SLUG: ShotDef = { kind: 'slug', n: 1, fly: 0.08 },
  ORB: ShotDef = { kind: 'orb', n: 1, fly: 0.24 };

export const STYLES: Record<StyleId, Style> = {
  fists: {
    name: '闘神の革拳',
    note: '拳と膝で押し切る。技の出が速い',
    far: false,
    quick: 1.12,
    attack: hit('牙突拳', 44, 'lunge', 5, { word: 'ドゴッ' }),
    techs: ladder(1, [
      tech('灰燼・双連撃', 'かいじん・そうれんげき', ['body', 'chopL'], 3, 'rise', {
        via: 'dent',
        tempo: 1.1,
        word: 'ゴガッ',
        craft: 'kaijin',
      }),
      tech('断罪の鉄槌', 'だんざいのてっつい', ['dive'], 9, 'hammer', {
        area: 'all',
        hold: 0.15,
        word: 'ズドン',
        stage: 'tettsui',
      }),
      tech('蒼天昇撃', 'そうてんしょうげき', ['upper'], 6, 'soar', { launch: true, word: 'ドッゴォ', stage: 'shoten' }),
      tech('瞬歩・剛拳', 'しゅんぽ・ごうけん', ['palm'], 8, 'pierce', {
        way: 'blink',
        word: 'ズンッ',
        stage: 'zero',
      }),
      tech('絶脈・鎖骨砕', 'ぜつみゃく・さこつくだき', ['straight'], 9, 'lock', {
        way: 'blink',
        stun: true,
        word: 'バキッ',
        stage: 'zetsu',
      }),
    ]),
  },
  rulers: {
    name: '月影双刀',
    note: '背後を取り、目にも留まらぬ技で刻む',
    far: false,
    quick: 1.14,
    attack: hit('月牙', 43, 'cross', 4, { multi: 2, tempo: 0.92, word: 'ザンッ' }),
    techs: ladder(0.98, [
      tech('螺旋・双刃舞', 'らせん・そうじんぶ', ['slashA', 'slashB', 'cross', 'back'], 2, 'helix', {
        via: 'helix',
        tempo: 1.45,
        spin: 1,
        word: 'ザザザンッ',
        stage: 'rasen',
      }),
      tech('千刃・旋風輪', 'せんじん・せんぷうりん', ['flat'], 6, 'ribbons', {
        area: 'all',
        spin: 3,
        multi: 6,
        word: 'ギュルルッ',
        stage: 'senjin',
      }),
      tech('夜叉・空中乱斬', 'やしゃ・くうちゅうらんざん', ['slashA', 'slashB', 'xcut'], 3, 'talon', {
        via: 'whirl',
        float: 1.5,
        high: 1.7,
        tempo: 1.4,
        hold: 0.1,
        slam: true,
        still: true,
        word: 'ズバァン',
        stage: 'yasha',
      }),
      tech('双影・背後襲', 'そうえい・はいごしゅう', ['slashA', 'slashA~'], 5, 'backstab', {
        via: 'scratch',
        way: 'behind',
        late: 0.15,
        word: 'ザシュッ',
        tail: 'todome',
      }),
      tech('十殺陣', 'じゅっさつじん', ['open'], 9, 'open', {
        way: 'cross',
        word: 'キィンッ',
        stage: 'fusatsu',
      }),
    ]),
  },
  harisen: {
    name: '黒曜の太刀',
    note: '広い範囲をまとめて薙ぎ払う',
    far: false,
    quick: 0.96,
    attack: hit('奈落断ち', 46, 'cross', 5, { tempo: 0.95, word: 'ズバァン' }),
    techs: ladder(1.06, [
      tech('燕返し', 'つばめがえし', ['cross'], 5, 'crescent', {
        hold: 0.14,
        word: 'シャッ',
        stage: 'tsubame',
      }),
      tech('鏡花水月・霞', 'きょうかすいげつ・かすみ', ['flat'], 7, 'passing', {
        area: 'all',
        way: 'cross',
        late: 0.12,
        word: 'キィィン',
        stage: 'yuki',
      }),
      tech('天翔兜割', 'てんしょうかぶとわり', ['down'], 9, 'kabuto', {
        high: 5.2,
        hold: 0.15,
        still: true,
        word: 'ズドォン',
        stage: 'kabuto',
      }),
      tech('嵐舞・三日月払', 'らんぶ・みかづきばらい', ['sweepA'], 6, 'reap', {
        spin: 1,
        word: 'ゴォォッ',
        stage: 'mikazuki',
      }),
      tech('氷の世界', 'こおりのせかい', ['down'], 10, 'thrust', {
        word: 'ピキィン',
        stage: 'koori',
      }),
    ]),
  },
  stapler: {
    name: '雷鳴魔銃',
    note: '大型拳銃の片手撃ち。連射のときだけ二丁になる',
    far: true,
    quick: 1,
    attack: hit('魔弾', 44, 'fire', 4, { shot: SLUG, word: 'ズドン' }),
    techs: ladder(1, [
      tech('3連装・咆哮', 'さんれんそう・ほうこう', ['fire', 'fire', 'fire'], 3, 'double', {
        via: 'shot',
        shot: BULLET,
        tempo: 1.3,
        word: 'ドドドンッ',
        stage: 'sanren',
      }),
      tech('扇面・掃射', 'せんめん・そうしゃ', ['fire', 'fire', 'fire', 'fire', 'fire'], 2, 'sweep', {
        via: 'sweep',
        area: 'all',
        shot: BULLET,
        fan: 1.1,
        tempo: 1.9,
        word: 'ババババッ',
        stage: 'senmen',
      }),
      tech('蒼穹・撃墜弾', 'そうきゅう・げきついだん', ['fire', 'fire'], 4, 'shootdown', {
        via: 'shot',
        shot: BULLET,
        float: 1.6,
        slam: true,
        tempo: 1.3,
        word: 'ズドォン',
        stage: 'soukyu',
      }),
      tech('影滑り・制圧射', 'かげすべり・せいあつしゃ', ['fire', 'fire', 'fire'], 3, 'burst', {
        via: 'burst',
        shot: BULLET,
        way: 'behind',
        tempo: 1.9,
        word: 'タタタンッ',
        stage: 'kage',
      }),
      tech('刹那・対撃弾', 'せつな・たいげきだん', ['fire'], 10, 'instant', {
        shot: SLUG,
        word: 'ズキュン',
        stage: 'setsuna',
      }),
    ]),
  },
  // 術の動きは1つだけ。右を向いて本を読み、左手だけで放つ。両手で放つのは、奥義と最終奥義（specials.ts、artes.ts）
  psy: {
    name: '虚空の魔導書',
    note: '術ごとに、炎・氷・雷・風・地・光を使い分ける',
    far: true,
    quick: 1,
    attack: hit('魔弾', 44, 'invoke', 4, { way: 'stay', shot: { ...ORB, n: 2 }, multi: 2, word: 'キィン' }),
    techs: ladder(1, [
      spell('ファイアーボール', 'ふぁいあーぼーる', 5, 'mote', { element: 'fire', word: 'ゴォッ', stage: 'mijin' }),
      spell('ライトニング', 'らいとにんぐ', 11, 'gravity', {
        element: 'bolt',
        word: 'ズガァァン',
        stage: 'kairitsu',
      }),
      spell('ブリザード', 'ぶりざーど', 5, 'reverse', {
        element: 'water',
        launch: true,
        word: 'ザシュッ',
        stage: 'fuyujin',
      }),
      spell('シャイニングレイ', 'しゃいにんぐれい', 8, 'plates', {
        element: 'light',
        float: 1.5,
        slam: true,
        word: 'ズドドドッ',
        stage: 'danpen',
      }),
      spell('ブラックホール', 'ぶらっくほーる', 7, 'domain', {
        element: 'dark',
        stage: 'shoku',
        area: 'all',
        multi: 6,
        word: 'ゴォォォッ',
      }),
    ]),
  },
};
// 締めの光は、定義書の Slot の並び（config/finish.ts）から付ける
for (const [id, s] of Object.entries(STYLES))
  s.techs.forEach((m, i) => {
    m.finishVfxPreset = WEAPON_FINISH[id as StyleId][i];
    m.effect = TECH_EFFECTS[id as StyleId][i];
    // 技の弾は、放つ段階が見える長さで飛ぶ。矢になるものは、さらに長く
    if (m.shot) m.shot = { ...m.shot, fly: m.finishVfxPreset.preset === 'light_arrows' ? 0.2 : 0.14 };
  });

/** 技の最後の1つ。奥義の台本（specials.ts）で見せ、必ず会心になる。hits は持たず、dmg は合計 */
export const GRAND_TIER: Tier = { wait: 7, dmg: 360 };
/** 最終奥義の威力。全員に届き、必ず会心になる。台本（artes.ts）の手数へ割り振る */
export const ARTE_DMG = 1000;
export const GRAND_TECH = Object.fromEntries(
  Object.keys(STYLES).map((id) => {
    const d = SPECIALS[id as StyleId],
      { wait, dmg } = GRAND_TIER,
      area = d.area ?? 'all';
    return [
      id,
      {
        name: d.name,
        read: d.read,
        hits: [],
        wait,
        area,
        dmg: Math.round(dmg * (area === 'all' ? SPREAD : 1)),
        crush: 11,
        element: d.element,
        dark: d.dark,
        grand: true,
      } satisfies MoveDef,
    ];
  }),
) as unknown as Record<StyleId, MoveDef>;
/** その武器の全部の技。弱い順で、最後が奥義 */
export const allTechs = (id: StyleId): MoveDef[] => [...STYLES[id].techs, GRAND_TECH[id]];

const AREA: Record<Area, string> = { one: '単体', all: '全体' };
/** 技の特徴。いちばん目立つものから2つまで */
const traits = (m: MoveDef) =>
  [
    m.grand && '必ず会心',
    m.way === 'behind' && '背後・会心',
    m.launch && '打ち上げ',
    m.slam && '叩き落とし',
    m.stun && '硬直',
    m.crush >= 8 && '崩し大',
  ]
    .filter(Boolean)
    .slice(0, 2)
    .map((t) => `　${t}`)
    .join('');
/** 技の説明。威力と特徴は、数値から作る */
export const describe = (m: MoveDef): string =>
  `${AREA[m.area]}　威力 ${Math.round(m.dmg * (m.hits.length || 1))}${m.effect ? `　${EFFECTS[m.effect].name}` : ''}${traits(m)}`;
/** 戦いの一覧に出す、威力と届く範囲 */
export const reach = (m: MoveDef): string =>
  `威力${Math.round(m.dmg * (m.hits.length || 1))}　${m.area === 'all' ? '全体' : '単体'}`;
/** 戦いの一覧に出す、効果の名前 */
export const brief = (m: MoveDef): string => (m.effect ? EFFECTS[m.effect].name : '必ず会心');
/** 長押しで出す、技の詳しい説明 [見出し, 中身] */
export const detail = (id: StyleId, m: MoveDef): [string, string][] => [
  ['属性', `${ELEMENT[m.element ?? elementOf(id)].mark}　${ELEMENT[m.element ?? elementOf(id)].note}`],
  ['威力', `${Math.round(m.dmg * (m.hits.length || 1))}　${m.area === 'all' ? '全体' : '単体'}`],
  ...(m.effect ? [[EFFECTS[m.effect].name, effect(m.effect).note] as [string, string]] : []),
  ...(traits(m) ? [['特徴', traits(m).trim()] as [string, string]] : []),
];
/** 技表 [使い方, 技の名前, 説明, 読み, 属性] */
export const moveList = (id: StyleId): [string, string, string, string?, ElementId?][] => [
  ['攻撃', STYLES[id].attack.name, describe(STYLES[id].attack)],
  ...allTechs(id).map((m): [string, string, string, string?, ElementId?] => [
    `待ち ${m.wait}`,
    m.name,
    describe(m),
    m.read,
    m.element,
  ]),
  [
    '最終奥義',
    ARTES[id].name,
    `威力${ARTE_DMG}　${ARTES[id].area === 'one' ? '単体' : '全体'}　リミット${FURY.arte}で使える`,
    ARTES[id].read,
  ],
];
