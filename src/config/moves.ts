/**
 * 武器ごとの技。ここだけを変えれば、動き・威力・判定の回数・技表の全てに反映される。
 * 技は「ひと振り」（swings.ts）の並びで、1つの振りにつき、タイミングの判定が1回ある。
 */
import type { NodeId } from './arms';
import type { SwingRef } from './swings';

/** one は選んだ1人、all は全員。side は選んだ1人と、そばの相手に半分 */
export type Area = 'one' | 'side' | 'all';
/** 飛び道具の見た目。n は1回に出す数 */
export interface ShotDef {
  kind: 'bullet' | 'slug' | 'card' | 'orb' | 'rock';
  n: number;
  /** 光や弾が届くまでの秒数 */ fly: number;
}
export interface MoveDef {
  name: string;
  hits: SwingRef[];
  /** 1撃の威力 */ dmg: number;
  /** 1撃の中で続けて当たる回数（見た目だけ。威力は分ける） */ multi?: number;
  area: Area;
  /** 使うやる気。0 は基本の攻撃 */ cost: number;
  /** 相手の体勢を崩す強さ */ crush: number;
  /** 締めで地面を割る半径 */ ring?: number;
  word?: string;
  shot?: ShotDef;
  /** 念動。pull は引き寄せ、press は押し潰し */ field?: 'pull' | 'press';
  /** 攻撃ではなく、自分を強める */ buff?: BuffId;
  /** 武器を鍛えて解放すると使える */ need?: NodeId;
}
/** 攻撃の代わりに使う構え。turns は続く手番の数 */
export type BuffId = 'ward' | 'haste' | 'orbit';
export const BUFFS: Record<BuffId, { name: string; note: string; turns: number; value: number }> = {
  /** 受け流しの幅の倍率 */ ward: {
    name: '竜鱗の構え',
    note: '3手番、守りの判定が広がり、返しも強い',
    turns: 3,
    value: 1.5,
  },
  /** 待ち時間の倍率 */ haste: { name: '月光の印', note: '4手番、番が早く回ってくる', turns: 4, value: 0.62 },
  /** 切り返しの威力 */ orbit: {
    name: '天球儀の陣',
    note: '3手番、襲ってきた相手を星札が切る',
    turns: 3,
    value: 16,
  },
};
export interface Style {
  name: string;
  note: string;
  stance: string;
  /** 離れて戦う */ far: boolean;
  /** 振りの速さの倍率 */ quick: number;
  /** 基本の攻撃。前から順につながる */ chain: MoveDef[];
  techs: MoveDef[];
  /** 全ての判定が PERFECT のときだけ続く、追撃 */ chase: [MoveDef, MoveDef, MoveDef];
}
type Opt = Partial<MoveDef>;
const hit = (name: string, dmg: number, ref: SwingRef, o: Opt = {}): MoveDef => ({
    name,
    hits: [ref],
    dmg,
    area: 'one',
    cost: 0,
    crush: 1,
    ...o,
  }),
  tech = (name: string, cost: number, dmg: number, hits: SwingRef[], o: Opt = {}): MoveDef => ({
    name,
    hits,
    dmg,
    area: 'one',
    cost,
    crush: 2,
    ...o,
  }),
  stand = (buff: BuffId, cost: number): MoveDef => ({
    name: BUFFS[buff].name,
    hits: [],
    dmg: 0,
    area: 'one',
    cost,
    crush: 0,
    buff,
  }),
  chase = (names: [string, string, string], refs: [SwingRef, SwingRef, SwingRef], o: Opt = {}): Style['chase'] => [
    hit(names[0], 16, refs[0], { crush: 2, ...o }),
    hit(names[1], 22, refs[1], { crush: 2, ...o }),
    hit(names[2], 34, refs[2], { crush: 3, ring: 3, ...o }),
  ];

export type StyleId = 'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'legs' | 'psy';
const BULLET: ShotDef = { kind: 'bullet', n: 1, fly: 0.09 },
  SLUG: ShotDef = { kind: 'slug', n: 1, fly: 0.08 },
  CARD: ShotDef = { kind: 'card', n: 1, fly: 0.2 },
  ORB: ShotDef = { kind: 'orb', n: 1, fly: 0.24 },
  ROCK: ShotDef = { kind: 'rock', n: 1, fly: 0.3 };
const C1 = 'combo1',
  C2 = 'combo2',
  C3 = 'combo3';

export const STYLES: Record<StyleId, Style> = {
  fists: {
    name: '闘神拳甲',
    note: '拳だけで押し切る。手数がいちばん多い',
    stance: 'idle',
    far: false,
    quick: 1.12,
    chain: [
      hit('牙突拳', 7, 'lead'),
      hit('双牙拳', 7, 'straight'),
      hit('崩月掌', 8, 'body'),
      hit('旋風裏拳', 9, 'whirl+chopL'),
      hit('昇龍天衝', 14, 'upper', { word: 'バキッ' }),
      hit('流星連打', 12, 'lunge', { need: C1, multi: 3 }),
      hit('龍牙昇天撃', 22, 'dive', { need: C3, ring: 2.6, word: 'ズガァン' }),
    ],
    techs: [
      tech('剛正拳', 18, 46, ['lunge'], { crush: 5, word: 'ドゴォ' }),
      tech('羅刹連掌', 26, 17, ['lead', 'straight', 'body', 'palm'], { word: 'ドドドッ' }),
      tech('震天崩落拳', 34, 40, ['somer+heavy'], { area: 'all', ring: 3.4, crush: 4, word: 'ドゴォ' }),
      tech('修羅百裂掌', 48, 18, ['lead', 'straight', 'body', 'punch', 'chopL', 'upper'], {
        multi: 2,
        word: 'オォォッ',
      }),
      tech('崩天落星拳', 56, 62, ['tornado+punch', 'dive'], { need: C2, ring: 3.2, crush: 6, word: 'ドゴォォ' }),
    ],
    chase: chase(['飛燕裏拳', '落日天墜拳', '覇空昇竜陣'], ['butterfly', 'somer+heavy', 'flip+upper']),
  },
  legs: {
    name: '疾風脚甲',
    note: '蹴りだけで戦う。遠くまで届き、よく跳ぶ',
    stance: 'idle',
    far: false,
    quick: 1.08,
    chain: [
      hit('烈風脚', 9, 'front'),
      hit('旋月脚', 9, 'round'),
      hit('鋼刃蹴', 11, 'crescent'),
      hit('双翼旋脚', 15, 'whirl', { multi: 2, word: 'シュバッ' }),
      hit('連環飛燕脚', 14, 'butterfly', { need: C1, multi: 2 }),
      hit('鳳凰天翔脚', 24, 'flyKick', { need: C3, ring: 2.4, word: 'ズガァン' }),
    ],
    techs: [
      tech('天衝脚', 18, 46, ['flip'], { crush: 5, word: 'ドガッ' }),
      tech('竜巻旋蹴', 28, 30, ['scythe', 'whirl'], { area: 'all', multi: 2, word: 'ゴォォッ' }),
      tech('落鳳踵', 32, 40, ['fly', 'over'], { ring: 2.8, crush: 4, word: 'ドゴォ' }),
      tech('迅雷千裂脚', 48, 20, ['front', 'round', 'side', 'crescent', 'tornado'], { multi: 2, word: 'ダダダダッ' }),
      tech('隕星踵落とし', 56, 64, ['butterfly', 'flyKick'], { need: C2, ring: 3.4, crush: 6, word: 'ドゴォォ' }),
    ],
    chase: chase(['飛燕旋脚', '月輪踵落とし', '蒼天翔破脚'], ['tornado', 'somer', 'flyKick']),
  },
  umbrella: {
    name: '蒼竜槍',
    note: '長い突きと、受け流しの反撃',
    stance: 'sword',
    far: false,
    quick: 1,
    chain: [
      hit('蒼牙突', 9, 'stab'),
      hit('竜尾払い', 10, 'sweepA'),
      hit('竜翼返し', 11, 'back'),
      hit('驟雨三連突', 16, 'stabB', { multi: 3 }),
      hit('旋尾薙ぎ', 15, 'whirl+sweepA', { need: C1 }),
      hit('雷竜天穿', 24, 'stabDeep', { need: C3, ring: 2.2, word: 'ズバァン' }),
    ],
    techs: [
      stand('ward', 16),
      tech('昇竜撃', 20, 46, ['flip+rise'], { crush: 5, word: 'ズバッ' }),
      tech('竜巻旋槍', 30, 30, ['sweepB', 'tornado+sweepA'], { area: 'all', word: 'ブオン' }),
      tech('流星六連突', 40, 22, ['stab', 'stabB', 'stab', 'stabDeep'], { multi: 2, word: 'ズドド' }),
      tech('大輪竜舞', 54, 34, ['sweepA', 'butterfly+sweepB', 'somer+down'], {
        need: C2,
        area: 'all',
        ring: 3.4,
        crush: 4,
        word: 'ブオオン',
      }),
    ],
    chase: chase(['飛竜旋尾', '天空落竜', '蒼竜乱舞'], ['tornado+sweepB', 'somer+down', 'twist+rise']),
  },
  rulers: {
    name: '月影双剣',
    note: '両手の連撃。短いが止まらない',
    stance: 'dual',
    far: false,
    quick: 1.14,
    chain: [
      hit('影刃', 7, 'slashA'),
      hit('逆影刃', 7, 'slashA~'),
      hit('月牙', 8, 'cross'),
      hit('逆月牙', 8, 'slashB~'),
      hit('朧円舞', 14, 'whirl+sweepA', { multi: 2, word: 'シャキン' }),
      hit('三日月連斬', 14, 'back', { need: C1, multi: 3 }),
      hit('双月輪', 22, 'butterfly+sweepB', { need: C3, ring: 2.4, word: 'シャキィン' }),
    ],
    techs: [
      stand('haste', 22),
      tech('十字影斬', 18, 25, ['cross', 'back'], { word: 'ザンッ' }),
      tech('旋月乱舞', 30, 21, ['sweepA', 'whirl+sweepB', 'twist+sweepA'], { area: 'all', multi: 2, word: 'ギュン' }),
      tech('無双月華', 44, 17, ['slashA', 'slashB~', 'cross', 'back', 'sweepA', 'somer+down'], {
        multi: 2,
        word: 'ズババ',
      }),
      tech('月蝕断', 52, 60, ['tornado+cross', 'somer+down'], { need: C2, ring: 3, crush: 6, word: 'ザンッ' }),
    ],
    chase: chase(['双影旋舞', '月下反転斬', '朧月無尽'], ['butterfly+sweepA', 'somer+down', 'twist+sweepB']),
  },
  harisen: {
    name: '黒曜大剣',
    note: '広い範囲をまとめて薙ぎ払う',
    stance: 'sword',
    far: false,
    quick: 0.96,
    chain: [
      hit('闇薙ぎ', 11, 'sweepA', { area: 'side' }),
      hit('逆闇薙ぎ', 11, 'back', { area: 'side' }),
      hit('奈落断ち', 19, 'down', { word: 'ズバァン' }),
      hit('黒風連斬', 18, 'big', { need: C1, area: 'side', word: 'ザザザン' }),
      hit('終焉斬', 26, 'somer+down', { need: C3, ring: 2.8, word: 'ズバァァン' }),
    ],
    techs: [
      tech('黒炎斬', 20, 50, ['cross'], { crush: 5, word: 'ズバァン' }),
      tech('暗黒旋風', 28, 28, ['sweepB', 'whirl+sweepA'], { area: 'all', word: 'ゴォォッ' }),
      tech('冥王の波動', 36, 48, ['big'], { area: 'all', crush: 4, ring: 3.6, word: 'ビュオオ' }),
      tech('漆黒剛断', 46, 40, ['low', 'back', 'down'], {
        ring: 3,
        crush: 4,
        word: 'ズガァン',
      }),
      tech('冥星落とし', 56, 66, ['tornado+sweepA', 'somer+down'], {
        need: C2,
        ring: 3.6,
        crush: 6,
        word: 'ドゴォォン',
      }),
    ],
    chase: chase(['黒翼旋斬', '奈落反転斬', '終焉の弧月'], ['tornado+sweepB', 'somer+down', 'twist+rise']),
  },
  hammer: {
    name: '崩岳戦斧',
    note: '遅いが重い。体勢を崩す力がいちばん強い',
    stance: 'sword',
    far: false,
    quick: 0.9,
    chain: [
      hit('岩砕き', 16, 'sweepA', { crush: 2 }),
      hit('逆岩砕き', 16, 'sweepB', { crush: 2 }),
      hit('兜割り', 26, 'down', { crush: 3, word: 'ズガン' }),
      hit('猛獣連打', 24, 'low', { need: C1, crush: 2, multi: 3, word: 'ガガガッ' }),
      hit('昇岳撃', 34, 'big', { need: C3, crush: 4, ring: 2.8, word: 'ズガン' }),
    ],
    techs: [
      tech('地裂斧', 20, 56, ['down'], { crush: 7, ring: 2.4, word: 'ズガン' }),
      tech('暴風薙ぎ', 28, 32, ['big', 'whirl+sweepB'], { area: 'all', crush: 3, word: 'ブオン' }),
      tech('太古の剛撃', 38, 88, ['somer+down'], { crush: 8, ring: 3, word: 'ズドォン' }),
      tech('天墜大地斧', 46, 70, ['flip+down'], { area: 'all', crush: 6, ring: 4.2, word: 'ズッドォン' }),
      tech('大地裂震', 58, 52, ['tornado+sweepB', 'somer+down'], {
        need: C2,
        area: 'all',
        crush: 5,
        ring: 4.4,
        word: 'ドゴゴォン',
      }),
    ],
    chase: chase(['嵐斧旋回', '天翻地裂', '巨神の凱歌'], ['tornado+sweepB', 'somer+down', 'twist+rise']),
  },
  stapler: {
    name: '雷鳴魔銃',
    note: '遠くから撃つ。体勢の崩れた相手に強い',
    stance: 'gun',
    far: true,
    quick: 1,
    chain: [
      hit('魔弾', 9, 'fire', { shot: BULLET }),
      hit('追撃魔弾', 9, 'fire', { shot: BULLET }),
      hit('トリプルバースト', 15, 'fire', { shot: BULLET, multi: 3 }),
      hit('クイックドロウ', 13, 'wheel+fire', { shot: BULLET, multi: 2 }),
      hit('ペンタバースト', 18, 'fire', { need: C1, shot: BULLET, multi: 5 }),
      hit('フレアスプレッド', 24, 'flip+fire', { need: C3, area: 'side', shot: { ...BULLET, n: 5 }, word: 'バババッ' }),
    ],
    techs: [
      tech('サンダーバレット', 18, 48, ['fire'], { shot: SLUG, crush: 5, word: 'バチィ' }),
      tech('スプレッドバースト', 26, 34, ['somer+fire'], { area: 'all', shot: { ...BULLET, n: 7 }, word: 'ババッ' }),
      tech('レールカノン', 36, 82, ['fire'], { shot: SLUG, crush: 6, ring: 2.4, word: 'ズドン' }),
      tech('ガトリングサークル', 46, 17, ['fire', 'fire', 'whirl+fire', 'fire', 'twist+fire'], {
        area: 'all',
        shot: { ...BULLET, n: 2 },
        multi: 3,
        word: 'ババババ',
      }),
      tech('ハイペリオンレイ', 56, 60, ['flip+fire', 'fire'], {
        need: C2,
        shot: SLUG,
        crush: 6,
        ring: 3.2,
        word: 'ズドォン',
      }),
    ],
    chase: chase(['側転連射', '天地逆撃ち', '零距離雷霆'], ['wheel+fire', 'somer+fire', 'flip+fire'], {
      shot: BULLET,
      multi: 3,
    }),
  },
  cards: {
    name: '天宮星札',
    note: '離れた所から、曲がる札で囲む',
    stance: 'idle',
    far: true,
    quick: 1.1,
    chain: [
      hit('アルカナスロー', 8, 'toss', { shot: CARD }),
      hit('アルカナリバース', 8, 'slashB', { shot: CARD }),
      hit('トリプルアルカナ', 13, 'cross', { shot: { ...CARD, n: 3 }, multi: 3 }),
      hit('流れ星', 13, 'wheel+toss', { shot: { ...CARD, n: 3 }, multi: 3 }),
      hit('双子星の札', 14, 'toss', { need: C1, shot: { ...CARD, n: 2 }, multi: 2 }),
      hit('五芒星', 23, 'butterfly+slashA', { need: C3, area: 'side', shot: { ...CARD, n: 5 }, word: 'シュババ' }),
    ],
    techs: [
      stand('orbit', 24),
      tech('大アルカナ・月輪', 20, 46, ['toss'], { shot: CARD, crush: 5, word: 'シュルル' }),
      tech('彗星散華', 28, 17, ['wheel+slashA', 'flip+toss'], {
        area: 'all',
        shot: { ...CARD, n: 5 },
        multi: 2,
        word: 'バサァ',
      }),
      tech('大アルカナ・日輪', 42, 30, ['toss', 'cross', 'twist+toss'], {
        shot: { ...CARD, n: 3 },
        crush: 4,
        ring: 2.6,
        word: 'ギュルル',
      }),
      tech('銀河円環', 54, 36, ['whirl+sweepA', 'butterfly+sweepB'], {
        need: C2,
        area: 'all',
        shot: { ...CARD, n: 6 },
        multi: 2,
        ring: 3.2,
        word: 'バサァッ',
      }),
    ],
    chase: chase(['流星側転', '逆位置の星', '星天円舞'], ['wheel+toss', 'somer+toss', 'butterfly+slashA'], {
      shot: { ...CARD, n: 3 },
      multi: 3,
    }),
  },
  psy: {
    name: '虚空念晶',
    note: '超能力。離れた敵をまとめて押し潰す',
    stance: 'shout',
    far: true,
    quick: 1,
    chain: [
      hit('念弾', 9, 'cast', { shot: ORB }),
      hit('双念弾', 10, 'toss', { shot: { ...ORB, n: 2 }, multi: 2 }),
      hit('アストラルスフィア', 14, 'push', { shot: { ...ORB, n: 3 }, multi: 3, word: 'キィン' }),
      hit('連鎖念弾', 14, 'wheel+cast', { need: C1, shot: { ...ORB, n: 2 }, multi: 3 }),
      hit('次元断層', 26, 'spell', { need: C3, field: 'press', word: 'バキバキッ' }),
    ],
    techs: [
      tech('グラビティ', 20, 28, ['cast'], { area: 'all', field: 'pull', crush: 3, word: 'ズン' }),
      tech('瓦礫弾', 26, 22, ['toss', 'somer+toss'], { shot: { ...ROCK, n: 3 }, multi: 3, crush: 3, word: 'ガゴッ' }),
      tech('圧壊', 36, 78, ['spell'], { field: 'press', crush: 7, ring: 2.8, word: 'メキメキ' }),
      tech('テレキネシス', 46, 34, ['push', 'flip+push'], {
        area: 'all',
        shot: { ...ROCK, n: 6 },
        multi: 2,
        crush: 3,
        word: 'ゴゴゴゴ',
      }),
      tech('虚空の大渦', 56, 34, ['cast', 'push', 'spell'], {
        need: C2,
        area: 'all',
        field: 'pull',
        ring: 4,
        crush: 3,
        word: 'ゴォォォ',
      }),
    ],
    chase: chase(['残影波動', '天地反転', '虚空連星'], ['wheel+cast', 'somer+push', 'flip+cast'], {
      shot: { ...ORB, n: 3 },
      multi: 3,
    }),
  },
};

type Has = (n: NodeId) => boolean;
const open = (m: MoveDef, has: Has) => !m.need || has(m.need);
/** いま使える、基本の攻撃の並びと、技 */
export const chainOf = (id: StyleId, has: Has) => STYLES[id].chain.filter((m) => open(m, has));
export const techsOf = (id: StyleId, has: Has) => STYLES[id].techs.filter((m) => open(m, has));

const AREA: Record<Area, string> = { one: '1人', side: '1人と隣', all: '全員' };
/** 技の説明。威力と判定の回数は、数値から作る */
export const describe = (m: MoveDef): string =>
  m.buff
    ? BUFFS[m.buff].note
    : `${AREA[m.area]}　威力 ${Math.round(m.dmg * m.hits.length)}　判定 ${m.hits.length}回${m.crush >= 5 ? '　崩し大' : ''}`;
/** 技表 [使い方, 技の名前] */
export function comboList(id: StyleId, has: Has = () => true): [string, string][] {
  return [
    [
      '攻撃',
      chainOf(id, has)
        .map((m) => m.name)
        .join('→'),
    ],
    ...techsOf(id, has).map((m): [string, string] => [`やる気 ${m.cost}`, `${m.name}　${describe(m)}`]),
    ['全てPERFECT', STYLES[id].chase.map((m) => m.name).join('→')],
  ];
}
