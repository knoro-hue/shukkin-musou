/**
 * 武器ごとの技。ここだけを変えれば、動き・威力・光・技表の全てに反映される。
 * 「攻撃」は渾身の1撃。「技」は武器ごとに8種類（1〜5 通常、6〜8 特殊）で、上の段ほど強く、やる気も多く使う。
 * 9番目の必殺は specials.ts、10番目の奥義は artes.ts。光の形は render/arts.ts。
 */
import type { ArtId } from '../render/arts';
import { WEAPON_SKILLS_50, type FinishVfx } from './finish';
import { NODES } from './arms';
import { ARTES } from './artes';
import type { CraftId } from './crafts';
import { ELEMENT, type ElementId } from './elements';
import type { StageId } from './acts';
import { SPECIALS } from './specials';
import type { SwingRef } from './swings';

/** one は選んだ1人、all は全員。side は選んだ1人と、そばの相手に半分 */
export type Area = 'one' | 'side' | 'all';
/** 飛び道具の見た目。n は1回に出す数 */
export interface ShotDef {
  kind: 'bullet' | 'slug' | 'orb';
  n: number;
  /** 光や弾が届くまでの秒数 */ fly: number;
}
/** 間合いの取り方 */
export type Way =
  /** 残像を引いて、相手の真後ろ 0.8〜1.2m へ回り込む */
  | 'behind'
  /** 残像を引いて、一瞬で懐へ入る */
  | 'blink'
  /** すれ違いざまに斬り抜ける */
  | 'cross'
  /** その場から届かせる */
  | 'stay'
  /** 相手に踏み込ませ、弾いてから打つ */
  | 'counter'
  /** 横へ滑りながら撃つ */
  | 'slide'
  /** 術の後、相手の懐から安全な所へ抜ける */
  | 'phase';
export interface MoveDef {
  name: string;
  /** 読み */ read?: string;
  hits: SwingRef[];
  /** 1撃の威力 */ dmg: number;
  /** 1撃の中で続けて当たる回数（手応えだけ。数字は締めに1回） */ multi?: number;
  area: Area;
  /** 使うやる気。0 は基本の攻撃 */ cost: number;
  /** 使えるようになる武器のランク */ rank: number;
  /** 相手の体勢を崩す強さ */ crush: number;
  word?: string;
  shot?: ShotDef;
  way?: Way;
  /** 溜め・受けの光 / 途中の1撃の光 / 締めの光 */ omen?: ArtId;
  via?: ArtId;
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
  /** 痺れさせ、次の番を遅らせる */ stun?: boolean;
}
export interface Style {
  name: string;
  note: string;
  /** 離れて戦う */ far: boolean;
  /** 振りの速さの倍率 */ quick: number;
  /** 命令の「攻撃」。1撃だけ */ attack: MoveDef;
  /** 弱い順に8種類 */ techs: MoveDef[];
  /** 敵の攻撃を受け流した後の反撃。必ず、持っている武器で打つ */ counter: SwingRef;
}
/** 技の8段。上の段ほど、必要なランク・やる気・威力（合計）が大きい */
export const TIERS = [
  { rank: 1, cost: 12, dmg: 54 },
  { rank: 1, cost: 18, dmg: 62 },
  { rank: 1, cost: 24, dmg: 72 },
  { rank: 1, cost: 32, dmg: 84 },
  { rank: 3, cost: 42, dmg: 98 },
  { rank: 6, cost: 54, dmg: 114 },
  { rank: 10, cost: 68, dmg: 132 },
  { rank: 16, cost: 84, dmg: 152 },
];
/** 全員に届く技は、1人あたりを軽くする */
const SPREAD = 0.74;
type Opt = Partial<MoveDef>;
const hit = (name: string, dmg: number, ref: SwingRef, crush: number, o: Opt = {}): MoveDef => ({
    name,
    hits: [ref],
    dmg,
    area: 'one',
    cost: 0,
    rank: 1,
    crush,
    ...o,
  }),
  /** 技の中身。威力とやる気は、並べた段（TIERS）で決まる */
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
      const { rank, cost, dmg } = TIERS[i],
        area = m.area ?? 'one',
        all = area === 'all' ? SPREAD : 1;
      return {
        ...(m as MoveDef),
        rank,
        cost,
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
    name: '闘神拳甲',
    note: '拳と膝で押し切る。技の出が速い',
    far: false,
    quick: 1.12,
    attack: hit('牙突拳', 44, 'lunge', 5, { word: 'ドゴッ' }),
    techs: ladder(1, [
      tech('黒曜・崩牙', 'こくよう・ほうが', ['lead', 'straight'], 3, 'hook', {
        via: 'jab',
        tempo: 1.2,
        word: 'ドゴッ',
        stage: 'hoga',
      }),
      tech('灰燼・双連撃', 'かいじん・そうれんげき', ['body', 'chopL'], 3, 'rise', {
        via: 'dent',
        tempo: 1.1,
        word: 'ゴガッ',
        craft: 'kaijin',
      }),
      tech('断罪の鉄槌', 'だんざいのてっつい', ['dive'], 9, 'hammer', { hold: 0.15, word: 'ズドン', stage: 'tettsui' }),
      tech('蒼天昇撃', 'そうてんしょうげき', ['upper'], 6, 'soar', { launch: true, word: 'ドッゴォ', stage: 'shoten' }),
      tech('隕星・肘壊', 'いんせい・ちゅうかい', ['elbow'], 8, 'spike', {
        float: 1.5,
        high: 2.4,
        hold: 0.12,
        slam: true,
        word: 'ズガァン',
        stage: 'insei',
      }),
      tech('影歩・零距離閃', 'かげあゆみ・ぜろきょりせん', ['palm'], 8, 'pierce', {
        way: 'blink',
        word: 'ズンッ',
        stage: 'zero',
      }),
      tech('震脈波・羅刹', 'しんみゃくは・らせつ', ['palms'], 6, 'fan', {
        way: 'stay',
        area: 'all',
        launch: true,
        word: 'ズオォォ',
        stage: 'rasetsu',
      }),
      tech('絶脈・鎖骨砕', 'ぜつみゃく・さこつくだき', ['straight'], 9, 'lock', {
        way: 'blink',
        stun: true,
        word: 'バキッ',
        stage: 'zetsu',
      }),
    ]),
    counter: 'straight',
  },
  rulers: {
    name: '月影双刀',
    note: '背後を取り、目にも留まらぬ技で刻む',
    far: false,
    quick: 1.14,
    attack: hit('月牙', 43, 'cross', 4, { multi: 2, tempo: 0.92, word: 'ザンッ' }),
    techs: ladder(0.98, [
      tech('雙牙・影刈', 'そうが・かげかり', ['slashA~', 'slashA'], 3, 'neck', {
        via: 'low',
        tempo: 1.25,
        word: 'ザシュッ',
        stage: 'kagekari',
      }),
      tech('螺旋・双刃舞', 'らせん・そうじんぶ', ['slashA', 'slashB', 'cross', 'back'], 2, 'helix', {
        via: 'helix',
        tempo: 1.45,
        spin: 1,
        word: 'ザザザンッ',
        stage: 'rasen',
      }),
      tech('挟撃・顎砕', 'きょうげき・がくさい', ['xcut'], 9, 'scissor', {
        hold: 0.12,
        word: 'ガキンッ',
        stage: 'kyogeki',
      }),
      tech('緋燕・双翼揚', 'ひえん・そうよくあげ', ['wings'], 5, 'wings', {
        launch: true,
        word: 'ザァンッ',
        stage: 'hien',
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
      tech('千刃・旋風輪', 'せんじん・せんぷうりん', ['flat'], 6, 'ribbons', {
        area: 'all',
        spin: 3,
        multi: 6,
        word: 'ギュルルッ',
        stage: 'senjin',
      }),
      tech('十字・封殺陣', 'じゅうじ・ふうさつじん', ['open'], 9, 'open', {
        way: 'cross',
        omen: 'bar',
        word: 'キィンッ',
        stage: 'fusatsu',
      }),
    ]),
    counter: 'xcut',
  },
  harisen: {
    name: '黒曜の太刀',
    note: '広い範囲をまとめて薙ぎ払う',
    far: false,
    quick: 0.96,
    attack: hit('奈落断ち', 46, 'cross', 5, { area: 'side', tempo: 0.95, word: 'ズバァン' }),
    techs: ladder(1.06, [
      tech('宵闇・抜閃', 'よいやみ・ばっせん', ['flat'], 5, 'crescent', {
        hold: 0.14,
        word: 'シャッ',
        stage: 'bassen',
      }),
      tech('霜月・二段返', 'しもつき・にだんがえし', ['cross', 'back'], 4, 'recut', {
        via: 'kesa',
        tempo: 1.2,
        word: 'ズバッ',
        stage: 'shimotsuki',
      }),
      tech('黒棺・縦断', 'くろひつぎ・じゅうだん', ['down'], 10, 'coffin', {
        hold: 0.2,
        word: 'ガァンッ',
        stage: 'kokkan',
      }),
      tech('逆鱗・昇竜斬', 'げきりん・しょうりゅうざん', ['low'], 6, 'dragon', {
        launch: true,
        word: 'ズバァン',
        stage: 'gekirin',
      }),
      tech('天翔兜割', 'てんしょうかぶとわり', ['down'], 9, 'kabuto', {
        high: 5.2,
        hold: 0.15,
        still: true,
        word: 'ズドォン',
        stage: 'kabuto',
      }),
      tech('幽鬼・すり抜け閃', 'ゆうき・すりぬけせん', ['flat'], 7, 'passing', {
        way: 'cross',
        late: 0.12,
        word: 'キィィン',
        stage: 'yuki',
      }),
      tech('嵐舞・三日月払', 'らんぶ・みかづきばらい', ['sweepA'], 6, 'reap', {
        area: 'all',
        spin: 1,
        word: 'ゴォォッ',
        stage: 'mikazuki',
      }),
      tech('氷の世界', 'こおりのせかい', ['down'], 10, 'thrust', {
        word: 'ピキィン',
        stage: 'koori',
      }),
    ]),
    counter: 'flat',
  },
  stapler: {
    name: '雷鳴魔銃',
    note: '大型拳銃の片手撃ち。連射のときだけ二丁になる',
    far: true,
    quick: 1,
    attack: hit('魔弾', 44, 'fire', 4, { shot: SLUG, word: 'ズドン' }),
    techs: ladder(1, [
      tech('鉛の宣告', 'なまりのせんこく', ['fire'], 5, 'shot', { shot: SLUG, word: 'ズドン' }),
      tech('断続・双弾', 'だんぞく・そうだん', ['fire', 'fire'], 4, 'double', {
        via: 'shot',
        shot: BULLET,
        tempo: 1.3,
        word: 'ババンッ',
        stage: 'sodan',
      }),
      tech('穿骨・膝崩', 'せんこつ・ひざくずし', ['fire'], 11, 'knee', {
        shot: SLUG,
        hold: 0.2,
        stun: true,
        word: 'ドガッ',
      }),
      tech('跳弾・昇撃', 'ちょうだん・しょうげき', ['fire'], 6, 'ricochet', {
        shot: SLUG,
        launch: true,
        word: 'ギィンッ',
        stage: 'chodan',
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
      tech('扇面・掃射', 'せんめん・そうしゃ', ['fire', 'fire', 'fire', 'fire', 'fire'], 2, 'sweep', {
        via: 'sweep',
        area: 'all',
        shot: BULLET,
        fan: 1.1,
        tempo: 1.9,
        word: 'ババババッ',
        stage: 'senmen',
      }),
      tech('刹那・対撃弾', 'せつな・たいげきだん', ['fire'], 10, 'instant', {
        shot: SLUG,
        word: 'ズキュン',
        stage: 'setsuna',
      }),
    ]),
    counter: 'fire',
  },
  // 術の動きは1つだけ。右を向いて本を読み、左手だけで放つ。両手で放つのは、必殺と奥義（specials.ts、artes.ts）
  psy: {
    name: '虚空の魔導書',
    note: '術ごとに、炎・氷・雷・風・地・光を使い分ける',
    far: true,
    quick: 1,
    attack: hit('魔弾', 44, 'invoke', 4, { way: 'stay', shot: { ...ORB, n: 2 }, multi: 2, word: 'キィン' }),
    techs: ladder(1, [
      spell('虚空・微塵', 'こくう・みじん', 5, 'mote', { element: 'fire', word: 'ゴォッ', stage: 'mijin' }),
      spell('深淵読本・鎖縛', 'しんえんどくほん・さばく', 4, 'chains', {
        element: 'wind',
        stun: true,
        word: 'ズバババッ',
        stage: 'sabaku',
      }),
      spell('重圧・戒律', 'じゅうあつ・かいりつ', 11, 'gravity', {
        element: 'bolt',
        word: 'ズガァァン',
        stage: 'kairitsu',
      }),
      spell('反転・浮遊陣', 'はんてん・ふゆうじん', 5, 'reverse', {
        element: 'water',
        launch: true,
        word: 'ザシュッ',
        stage: 'fuyujin',
      }),
      spell('星霜・断片', 'せいそう・だんぺん', 8, 'plates', {
        element: 'light',
        float: 1.5,
        slam: true,
        word: 'ズドドドッ',
        stage: 'danpen',
      }),
      spell('位相・歪曲', 'いそう・わいきょく', 7, 'phase', {
        element: 'earth',
        dark: true,
        word: 'メキメキッ',
        stage: 'waikyoku',
      }),
      spell('境界・蝕領域', 'きょうかい・しょくりょういき', 7, 'domain', {
        element: 'earth',
        stage: 'shoku',
        area: 'all',
        multi: 6,
        word: 'ゴォォォッ',
      }),
      spell('禁忌・反響鏡', 'きんき・はんきょうきょう', 10, 'mirror', {
        element: 'light',
        dark: true,
        stun: true,
        word: 'ズババババッ',
        stage: 'hankyo',
      }),
    ]),
    counter: 'invoke',
  },
};
// 締めの光は、定義書の Slot の並び（config/finish.ts）から付ける
for (const [id, s] of Object.entries(STYLES))
  s.techs.forEach((m, i) => {
    m.finishVfxPreset = WEAPON_SKILLS_50[id as StyleId][i];
    // 技の弾は、放つ段階が見える長さで飛ぶ。矢になるものは、さらに長く
    if (m.shot) m.shot = { ...m.shot, fly: m.finishVfxPreset.preset === 'light_arrows' ? 0.2 : 0.14 };
  });

/** その武器のランクで使える技 */
export const techsOf = (id: StyleId, rank: number) => STYLES[id].techs.filter((m) => m.rank <= rank);

const AREA: Record<Area, string> = { one: '1人', side: '1人と隣', all: '全員' };
/** 技の特徴。いちばん目立つものから2つまで */
const traits = (m: MoveDef) =>
  [
    m.way === 'behind' && '背後・会心',
    m.way === 'counter' && '返し技',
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
  `${m.element ? `${ELEMENT[m.element].mark}属性　` : ''}${AREA[m.area]}　威力 ${Math.round(m.dmg * m.hits.length)}${traits(m)}`;
/** 技表 [使い方, 技の名前, 説明, 使えるようになるランク, 読み] */
export const moveList = (id: StyleId): [string, string, string, number, string?][] => [
  ['攻撃', STYLES[id].attack.name, describe(STYLES[id].attack), 1],
  ...STYLES[id].techs.map((m): [string, string, string, number, string?] => [
    `やる気 ${m.cost}`,
    m.name,
    describe(m),
    m.rank,
    m.read,
  ]),
  ['必殺', SPECIALS[id].name, '全員　やる気が最大で使える', 1, SPECIALS[id].read],
  ['奥義', ARTES[id].name, '全員　やる気2本分。派生で覚える', NODES.arte.rank, ARTES[id].read],
];
