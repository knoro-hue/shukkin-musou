/**
 * 武器ごとの技。ここだけを変えれば、動き・威力・判定の回数・技表の全てに反映される。
 * 「攻撃」は渾身の1撃。「技」は武器ごとに10種類で、上の段ほど強く、やる気も多く使う。
 */
import type { SwingRef } from './swings';

/** one は選んだ1人、all は全員。side は選んだ1人と、そばの相手に半分 */
export type Area = 'one' | 'side' | 'all';
/** 飛び道具の見た目。n は1回に出す数 */
export interface ShotDef {
  kind: 'bullet' | 'slug' | 'card' | 'orb' | 'arrow';
  n: number;
  /** 光や弾が届くまでの秒数 */ fly: number;
}
/** 技の間合いの取り方。behind 背後へ回る、cross すれ違いざまに斬り抜ける、stay その場から光を飛ばす */
export type Way = 'behind' | 'cross' | 'stay';
/** 締めの光 */
export type Show =
  /** 全方向からの斬撃 */
  | 'storm'
  /** 空から降るもの */
  | 'spear'
  | 'needle'
  | 'arrow'
  | 'card'
  | 'meteor'
  | 'bolt'
  /** 前へ伸びるもの */
  | 'beam'
  | 'wave'
  | 'quake'
  /** その場に立つもの */
  | 'twister'
  | 'pillar'
  | 'bloom'
  /** 武器ごとの締め（config/finales.ts） */
  | 'end';
export interface MoveDef {
  name: string;
  hits: SwingRef[];
  /** 1撃の威力 */ dmg: number;
  /** 1撃の中で続けて当たる回数（手応えだけ。数字は締めに1回） */ multi?: number;
  area: Area;
  /** 使うやる気。0 は基本の攻撃 */ cost: number;
  /** 使えるようになる武器のランク */ rank: number;
  /** 相手の体勢を崩す強さ */ crush: number;
  /** 締めで地面を割る半径 */ ring?: number;
  word?: string;
  shot?: ShotDef;
  /** 術。pull は引き寄せ、press は押し潰し */ field?: 'pull' | 'press';
  /** 攻撃ではなく、自分を強める */ buff?: BuffId;
  way?: Way;
  fx?: Show;
  /** 振りの速さの倍率 */ tempo?: number;
  /** 締めで跳び上がる高さ（m） */ high?: number;
  /** 相手を宙に浮かせたまま打つ */ float?: boolean;
  /** 大魔法。本をしまい、両手を合わせて詠唱する */ grand?: boolean;
  /** 途中は斬り跡だけを残し、締めで全部まとめて弾ける */ seal?: boolean;
}
/** 攻撃の代わりに使う構え。turns は続く手番の数 */
export type BuffId = 'ward' | 'haste' | 'orbit';
export const BUFFS: Record<BuffId, { name: string; note: string; turns: number; value: number }> = {
  /** 切り返しの威力の倍率 */ ward: {
    name: '竜鱗の構え',
    note: '3手番、受け流しやすくなり、返しも強い',
    turns: 3,
    value: 1.5,
  },
  /** 待ち時間の倍率 */ haste: { name: '月光の印', note: '4手番、番が早く回ってくる', turns: 4, value: 0.62 },
  /** 切る威力 */ orbit: {
    name: '旋輪の陣',
    note: '3手番、襲ってきた相手を手裏剣が切る',
    turns: 3,
    value: 16,
  },
};
export interface Style {
  name: string;
  note: string;
  /** 離れて戦う */ far: boolean;
  /** 振りの速さの倍率 */ quick: number;
  /** 命令の「攻撃」。1撃だけ */ attack: MoveDef;
  /** 弱い順に10種類 */ techs: MoveDef[];
  /** 街で殴りかかる一撃と、受け流した後の切り返し */ open: SwingRef;
  counter: SwingRef;
}
/** 技の10段。上の段ほど、必要なランク・やる気・威力（合計）が大きい */
export const TIERS = [
  { rank: 1, cost: 12, dmg: 54 },
  { rank: 1, cost: 18, dmg: 62 },
  { rank: 1, cost: 24, dmg: 70 },
  { rank: 1, cost: 32, dmg: 80 },
  { rank: 3, cost: 40, dmg: 90 },
  { rank: 5, cost: 50, dmg: 102 },
  { rank: 8, cost: 60, dmg: 114 },
  { rank: 12, cost: 72, dmg: 126 },
  { rank: 17, cost: 86, dmg: 140 },
  { rank: 24, cost: 100, dmg: 156 },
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
  tech = (name: string, hits: SwingRef[], crush: number, o: Opt = {}): Opt => ({ name, hits, crush, ...o }),
  /** 弓。n 回、引いて放つ */
  shoot = (name: string, n: number, crush: number, o: Opt = {}): Opt =>
    tech(name, Array<SwingRef>(n).fill('loose'), crush, { way: 'stay', shot: ARROW, ...o }),
  /** 魔導書の術。片手で放つもの */
  spell = (name: string, crush: number, o: Opt = {}): Opt => tech(name, ['invoke'], crush, { way: 'stay', ...o }),
  /** 魔導書の大魔法。両手で放ち、全員に届く */
  grand = (name: string, crush: number, o: Opt = {}): Opt =>
    tech(name, ['invokeBoth'], crush, { way: 'stay', area: 'all', grand: true, ...o }),
  stand = (buff: BuffId): Opt => ({ name: BUFFS[buff].name, hits: [], crush: 0, buff }),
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
        dmg: m.buff ? 0 : Math.round(((dmg * power * all) / m.hits!.length) * 10) / 10,
      };
    });

export type StyleId =
  'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'legs' | 'psy' | 'bow';
const BULLET: ShotDef = { kind: 'bullet', n: 1, fly: 0.09 },
  SLUG: ShotDef = { kind: 'slug', n: 1, fly: 0.08 },
  CARD: ShotDef = { kind: 'card', n: 1, fly: 0.2 },
  ORB: ShotDef = { kind: 'orb', n: 1, fly: 0.24 },
  ARROW: ShotDef = { kind: 'arrow', n: 1, fly: 0.12 };

export const STYLES: Record<StyleId, Style> = {
  fists: {
    name: '闘神拳甲',
    note: '拳だけで押し切る。技の出が速い',
    far: false,
    quick: 1.12,
    attack: hit('牙突拳', 44, 'lunge', 5, { word: 'ドゴッ' }),
    techs: ladder(1, [
      tech('剛正拳', ['straight'], 5, { word: 'ドゴォ' }),
      tech('鎧通し', ['palm'], 8, { fx: 'bloom', word: 'ズンッ' }),
      tech('羅刹連掌', ['lead', 'straight', 'body', 'palm'], 2, { tempo: 1.35, word: 'ドドドッ' }),
      tech('震天崩落拳', ['somer+punch'], 4, { area: 'all', fx: 'quake', ring: 3.4, word: 'ドゴォ' }),
      tech('影踏み裏拳', ['whirl+chopL'], 6, { way: 'behind', word: 'バキッ' }),
      tech('昇龍天衝', ['upper', 'flip+upper'], 4, { float: true, fx: 'pillar', word: 'ドッゴォ' }),
      tech('修羅百裂掌', ['lead', 'straight', 'body', 'punch', 'chopL', 'upper'], 2, {
        tempo: 1.6,
        multi: 3,
        float: true,
        word: 'オォォッ',
      }),
      tech('覇王気功波', ['palm'], 5, { way: 'stay', area: 'all', multi: 5, fx: 'beam', word: 'ズオォォ' }),
      tech('崩天落星拳', ['tornado+punch', 'dive'], 6, { high: 2.4, fx: 'end', ring: 3.4, word: 'ドゴォォ' }),
      tech('天地神明拳', ['lead', 'straight', 'chopL', 'upper', 'lunge'], 4, {
        seal: true,
        tempo: 1.35,
        multi: 5,
        fx: 'end',
        word: 'ズガァァン',
      }),
    ]),
    open: 'lunge',
    counter: 'butterfly',
  },
  legs: {
    name: '疾風脚甲',
    note: '蹴りだけで戦う。遠くまで届き、よく跳ぶ',
    far: false,
    quick: 1.08,
    attack: hit('烈風脚', 45, 'round', 4, { word: 'シュバッ' }),
    techs: ladder(1, [
      tech('天衝脚', ['flip'], 5, { word: 'ドガッ' }),
      tech('烈風三段', ['front', 'round', 'side'], 2, { tempo: 1.3, word: 'ダダダッ' }),
      tech('竜巻旋蹴', ['scythe', 'whirl'], 2, { area: 'all', multi: 2, fx: 'twister', word: 'ゴォォッ' }),
      tech('落鳳踵', ['fly', 'over'], 4, { ring: 2.8, word: 'ドゴォ' }),
      tech('影渡り', ['crescent'], 6, { way: 'behind', word: 'ズバッ' }),
      tech('疾風十文字', ['round', 'whirl', 'crescent'], 3, { way: 'cross', tempo: 1.2, word: 'シュバババッ' }),
      tech('迅雷千裂脚', ['front', 'round', 'side', 'crescent', 'tornado'], 2, {
        tempo: 1.5,
        multi: 2,
        float: true,
        fx: 'bolt',
        word: 'バリバリッ',
      }),
      tech('真空鎌鼬', ['scythe', 'tornado'], 3, {
        way: 'stay',
        area: 'all',
        multi: 2,
        fx: 'wave',
        word: 'ビュオオ',
      }),
      tech('隕星踵落とし', ['butterfly', 'flyKick'], 7, { high: 2.2, fx: 'end', ring: 3.6, word: 'ドゴォォ' }),
      tech('鳳凰天翔脚', ['flip', 'butterfly', 'tornado', 'flyKick'], 5, {
        tempo: 1.2,
        multi: 2,
        float: true,
        high: 1.6,
        fx: 'end',
        word: 'ズガァァン',
      }),
    ]),
    open: 'round',
    counter: 'tornado',
  },
  umbrella: {
    name: '蒼竜槍',
    note: '長い突きと、受け流しの反撃',
    far: false,
    quick: 1,
    attack: hit('蒼牙突', 44, 'stabDeep', 4, { word: 'ズバッ' }),
    techs: ladder(1, [
      stand('ward'),
      tech('昇竜撃', ['flip+rise'], 5, { word: 'ズバッ' }),
      tech('蒼牙三段', ['stab', 'stabB', 'stabDeep'], 2, { tempo: 1.3, word: 'ズドドッ' }),
      tech('竜巻旋槍', ['sweepB', 'tornado+sweepA'], 2, { area: 'all', fx: 'twister', word: 'ブオン' }),
      tech('背面穿ち', ['stabDeep'], 6, { way: 'behind', word: 'ズンッ' }),
      tech('天竜落とし', ['somer+down'], 8, { high: 3, fx: 'pillar', ring: 2.8, word: 'ズドォン' }),
      tech('流星六連突', ['stab', 'stabB', 'stab', 'stabB', 'stab', 'stabDeep'], 2, {
        tempo: 1.7,
        multi: 2,
        fx: 'spear',
        word: 'ズドドド',
      }),
      tech('大輪竜舞', ['sweepA', 'butterfly+sweepB', 'somer+down'], 3, {
        area: 'all',
        fx: 'storm',
        ring: 3.4,
        word: 'ブオオン',
      }),
      tech('蒼竜の咆哮', ['stabDeep'], 5, { way: 'stay', area: 'all', multi: 6, fx: 'beam', word: 'ゴォォォ' }),
      tech('神槍・万竜雨', ['stab', 'stabB', 'twist+rise', 'stabDeep'], 5, {
        seal: true,
        tempo: 1.3,
        multi: 5,
        float: true,
        fx: 'spear',
        ring: 3.6,
        word: 'ズバァァン',
      }),
    ]),
    open: 'cross',
    counter: 'tornado+sweepB',
  },
  rulers: {
    name: '月影双刀',
    note: '背後を取り、目にも留まらぬ技で刻む',
    far: false,
    quick: 1.14,
    attack: hit('月牙', 43, 'cross', 4, { multi: 2, tempo: 0.92, word: 'ザンッ' }),
    techs: ladder(0.98, [
      stand('haste'),
      tech('十字影斬', ['cross', 'back'], 3, { word: 'ザザンッ' }),
      tech('バックスタッブ', ['stabB'], 6, { way: 'behind', word: 'ドスッ' }),
      tech('旋月乱舞', ['sweepA', 'whirl+sweepB', 'twist+sweepA'], 2, {
        area: 'all',
        multi: 2,
        fx: 'twister',
        word: 'ギュン',
      }),
      tech('五月雨斬り', ['slashA', 'slashB', 'cross', 'back', 'slashA', 'slashB'], 2, {
        tempo: 1.6,
        multi: 2,
        fx: 'needle',
        word: 'ズバババ',
      }),
      tech('霞抜け', ['cross', 'back', 'flat'], 3, { way: 'cross', tempo: 1.25, multi: 2, word: 'キィン' }),
      tech('ファイナルレター', ['slashA', 'slashB', 'cross', 'slashA~', 'stabB'], 4, {
        seal: true,
        tempo: 1.35,
        multi: 4,
        fx: 'bloom',
        word: 'パリィン',
      }),
      tech('月蝕断', ['tornado+cross', 'somer+down'], 6, { high: 2.4, fx: 'pillar', ring: 3, word: 'ザンッ' }),
      tech('無双月華', ['slashA', 'slashB', 'cross', 'twist+sweepA', 'somer+down'], 3, {
        area: 'all',
        tempo: 1.3,
        multi: 2,
        fx: 'wave',
        word: 'ズババァン',
      }),
      tech('アトミック斬', ['whirl+sweepA', 'slashB', 'slashA', 'back', 'cross', 'back', 'somer+down'], 4, {
        tempo: 1.7,
        multi: 5,
        float: true,
        fx: 'storm',
        ring: 3.6,
        word: 'ズババババァン',
      }),
    ]),
    open: 'cross',
    counter: 'butterfly+sweepA',
  },
  harisen: {
    name: '黒曜の太刀',
    note: '広い範囲をまとめて薙ぎ払う',
    far: false,
    quick: 0.96,
    attack: hit('奈落断ち', 46, 'cross', 5, { area: 'side', tempo: 0.95, word: 'ズバァン' }),
    techs: ladder(1.06, [
      tech('黒炎斬', ['back'], 5, { word: 'ズバァン' }),
      tech('兜断ち', ['down'], 8, { word: 'ガァン' }),
      tech('暗黒旋風', ['sweepB', 'whirl+sweepA'], 2, { area: 'all', fx: 'storm', word: 'ゴォォッ' }),
      tech('冥王の波動', ['big'], 4, { way: 'stay', area: 'all', fx: 'wave', word: 'ビュオオ' }),
      tech('影喰らい', ['sweepA'], 6, { way: 'behind', word: 'ズバッ' }),
      tech('漆黒剛断', ['low', 'back', 'down'], 4, { ring: 3, word: 'ズガァン' }),
      tech('断罪一閃', ['flat'], 9, { way: 'cross', multi: 3, fx: 'bloom', word: 'キィィン' }),
      tech('冥星落とし', ['tornado+sweepA', 'somer+down'], 6, {
        high: 2.4,
        fx: 'end',
        ring: 3.6,
        word: 'ドゴォォン',
      }),
      tech('奈落十文字', ['cross', 'back', 'sweepB', 'down'], 5, {
        seal: true,
        multi: 5,
        tempo: 1.2,
        fx: 'storm',
        word: 'ズババァン',
      }),
      tech('終焉の黒陽', ['low', 'big', 'somer+down'], 6, {
        area: 'all',
        high: 2.8,
        multi: 2,
        fx: 'end',
        ring: 4.2,
        word: 'ドゴォォォン',
      }),
    ]),
    open: 'cross',
    counter: 'tornado+sweepB',
  },
  hammer: {
    name: '崩岳戦斧',
    note: '遅いが重い。体勢を崩す力がいちばん強い',
    far: false,
    quick: 0.9,
    attack: hit('兜割り', 52, 'down', 7, { word: 'ズガン' }),
    techs: ladder(1.16, [
      tech('地裂斧', ['down'], 8, { ring: 2.4, word: 'ズガン' }),
      tech('岩砕き', ['sweepA', 'sweepB'], 5, { word: 'ガガッ' }),
      tech('暴風薙ぎ', ['sweepB', 'whirl+sweepA'], 3, { area: 'all', fx: 'twister', word: 'ブオン' }),
      tech('太古の剛撃', ['somer+down'], 10, { high: 1.9, ring: 3, word: 'ズドォン' }),
      tech('地走り', ['down'], 5, { way: 'stay', area: 'all', fx: 'quake', word: 'ゴゴゴォ' }),
      tech('背面崩し', ['big'], 12, { way: 'behind', word: 'ドゴッ' }),
      tech('天墜大地斧', ['flip+down'], 7, { area: 'all', high: 2.4, fx: 'pillar', ring: 4.2, word: 'ズッドォン' }),
      tech('大地裂震', ['low', 'tornado+sweepB', 'somer+down'], 5, {
        multi: 2,
        fx: 'quake',
        ring: 4,
        word: 'ドゴゴォン',
      }),
      tech('雷神の鉄槌', ['tornado+sweepB', 'somer+down'], 6, {
        area: 'all',
        high: 3,
        fx: 'bolt',
        ring: 3.6,
        word: 'バリバリィ',
      }),
      tech('巨神崩界', ['sweepA', 'sweepB', 'tornado+sweepA', 'somer+down'], 8, {
        high: 2.8,
        fx: 'meteor',
        ring: 4.4,
        word: 'ズドォォン',
      }),
    ]),
    open: 'cross',
    counter: 'tornado+sweepB',
  },
  stapler: {
    name: '雷鳴魔銃',
    note: '遠くから撃つ。体勢の崩れた相手に強い',
    far: true,
    quick: 1,
    attack: hit('魔弾', 44, 'fire', 4, { shot: SLUG, word: 'ズドン' }),
    techs: ladder(1, [
      tech('サンダーバレット', ['fire'], 5, { shot: SLUG, fx: 'bolt', word: 'バチィ' }),
      tech('ラピッドファイア', ['fire', 'fire', 'fire'], 2, { shot: BULLET, tempo: 1.2, multi: 3, word: 'バババッ' }),
      tech('スプレッドバースト', ['somer+fire'], 3, { area: 'all', shot: { ...BULLET, n: 7 }, word: 'ババッ' }),
      tech('レールカノン', ['fire'], 7, { shot: SLUG, ring: 2.4, word: 'ズドン' }),
      tech('零距離射撃', ['fire'], 8, { way: 'behind', shot: SLUG, fx: 'bloom', word: 'ドガァン' }),
      tech('星屑の雨', ['flip+fire'], 4, { area: 'all', shot: BULLET, multi: 4, fx: 'needle', word: 'ズドドド' }),
      tech('ガトリングサークル', ['fire', 'whirl+fire', 'fire', 'twist+fire'], 2, {
        area: 'all',
        shot: { ...BULLET, n: 2 },
        multi: 3,
        word: 'ババババ',
      }),
      tech('ハイペリオンレイ', ['wheel+fire', 'fire'], 5, { shot: SLUG, multi: 3, fx: 'beam', word: 'ズオォォ' }),
      tech('審判の雷霆', ['wheel+fire', 'somer+fire'], 5, {
        area: 'all',
        shot: { ...BULLET, n: 5 },
        fx: 'bolt',
        ring: 3,
        word: 'バリバリィ',
      }),
      tech('終末の円舞曲', ['fire', 'whirl+fire', 'twist+fire', 'somer+fire', 'fire'], 5, {
        seal: true,
        shot: BULLET,
        multi: 5,
        fx: 'end',
        ring: 3.6,
        word: 'ズドォォン',
      }),
    ]),
    open: 'fire',
    counter: 'wheel+fire',
  },
  cards: {
    name: '黒鋼手裏剣',
    note: '離れた所から、曲がる星で囲む',
    far: true,
    quick: 1.1,
    attack: hit('三連手裏剣', 43, 'toss', 4, { shot: { ...CARD, n: 3 }, multi: 3, word: 'シュルル' }),
    techs: ladder(0.98, [
      stand('orbit'),
      tech('月輪手裏剣', ['toss'], 5, { shot: CARD, fx: 'bloom', word: 'シュルル' }),
      tech('散華投げ', ['wheel+slashA', 'flip+toss'], 2, {
        area: 'all',
        shot: { ...CARD, n: 5 },
        multi: 2,
        word: 'シュババ',
      }),
      tech('双燕', ['toss', 'slashB'], 3, { shot: { ...CARD, n: 4 }, multi: 3, word: 'シュババ' }),
      tech('影渡し', ['slashA'], 7, { way: 'behind', shot: CARD, fx: 'storm', word: 'ズバッ' }),
      tech('日輪車', ['toss', 'slashA', 'twist+toss'], 4, {
        shot: { ...CARD, n: 3 },
        fx: 'pillar',
        ring: 2.6,
        word: 'ギュルル',
      }),
      tech('星時雨', ['wheel+toss'], 4, {
        area: 'all',
        shot: { ...CARD, n: 5 },
        multi: 4,
        fx: 'card',
        word: 'ズドドド',
      }),
      tech('円環乱舞', ['whirl+slashA', 'butterfly+slashB'], 3, {
        area: 'all',
        shot: { ...CARD, n: 6 },
        multi: 3,
        fx: 'twister',
        word: 'ギュオオ',
      }),
      tech('影縫い連星', ['toss', 'slashB', 'slashA', 'twist+toss'], 5, {
        seal: true,
        shot: { ...CARD, n: 3 },
        multi: 4,
        fx: 'storm',
        word: 'パリィン',
      }),
      tech('終幕・千手星', ['whirl+slashA', 'butterfly+slashB', 'flip+toss'], 5, {
        shot: { ...CARD, n: 8 },
        multi: 4,
        float: true,
        fx: 'end',
        ring: 3.8,
        word: 'ズガガガン',
      }),
    ]),
    open: 'slashB',
    counter: 'wheel+toss',
  },
  // 弓を引く動きは1つ。引く長さ（tempo）と、射る回数・矢の数・光で違いを出す
  bow: {
    name: '破邪の長弓',
    note: '引き絞った矢が、遠くまで突き抜ける',
    far: true,
    quick: 1,
    attack: hit('一矢', 45, 'loose', 4, { way: 'stay', shot: ARROW, word: 'シュッ' }),
    techs: ladder(1, [
      shoot('貫き矢', 1, 6, { fx: 'bloom', word: 'ズバッ' }),
      shoot('二連射', 2, 4, { tempo: 1.35, word: 'シュシュッ' }),
      shoot('散らし矢', 1, 4, { area: 'all', shot: { ...ARROW, n: 5 }, multi: 2, word: 'シュババ' }),
      shoot('強弓・岩穿ち', 1, 9, { tempo: 0.8, ring: 2.6, fx: 'quake', word: 'ドゴォ' }),
      tech('背渡りの矢', ['loose'], 8, { way: 'behind', shot: ARROW, fx: 'storm', word: 'ズドッ' }),
      shoot('三日月射ち', 3, 4, { tempo: 1.4, float: true, shot: { ...ARROW, n: 2 }, word: 'シュパパッ' }),
      shoot('天墜の矢', 1, 6, { area: 'all', multi: 4, fx: 'arrow', word: 'ズドドド' }),
      shoot('光条一矢', 1, 12, { tempo: 0.75, multi: 5, fx: 'beam', word: 'ズオォォ' }),
      shoot('驟雨連射', 3, 5, {
        area: 'all',
        tempo: 1.5,
        shot: { ...ARROW, n: 5 },
        multi: 4,
        fx: 'arrow',
        word: 'ザアァァ',
      }),
      shoot('終弓・暁星', 2, 9, { tempo: 0.9, seal: true, multi: 5, fx: 'end', ring: 3.6, word: 'シュパァァン' }),
    ]),
    open: 'loose',
    counter: 'loose',
  },
  // 術の動きは2つだけ。本を片手に片手で放つか、大魔法（grand）は本をしまって両手で放つ
  psy: {
    name: '虚空の魔導書',
    note: '本を片手に詠唱し、離れた敵を術で押し潰す',
    far: true,
    quick: 1,
    attack: hit('魔弾', 44, 'invoke', 4, { way: 'stay', shot: { ...ORB, n: 2 }, multi: 2, word: 'キィン' }),
    techs: ladder(1, [
      spell('念衝波', 6, { shot: { ...ORB, n: 3 }, multi: 3, word: 'ドンッ' }),
      spell('グラビティ', 3, { area: 'all', field: 'pull', fx: 'twister', word: 'ズン' }),
      spell('虚空弾', 6, { shot: { ...ORB, n: 5 }, multi: 4, fx: 'bloom', word: 'ガゴッ' }),
      spell('圧壊', 8, { field: 'press', ring: 2.8, word: 'メキメキ' }),
      spell('虚空門', 8, { field: 'press', fx: 'wave', word: 'ズドン' }),
      spell('念縛・宙吊り', 12, { float: true, multi: 3, field: 'press', fx: 'pillar', word: 'ギギギッ' }),
      grand('テレキネシス', 6, { float: true, multi: 4, field: 'pull', fx: 'bloom', word: 'ゴゴゴゴ' }),
      grand('招雷', 6, { multi: 4, field: 'press', fx: 'bolt', word: 'バリバリィ' }),
      grand('虚空の大渦', 12, { multi: 4, field: 'pull', fx: 'twister', ring: 4, word: 'ゴォォォ' }),
      grand('星間崩落', 16, { float: true, multi: 3, field: 'press', fx: 'end', ring: 4.4, word: 'ズドォォン' }),
    ]),
    open: 'invoke',
    counter: 'invoke',
  },
};

/** その武器のランクで使える技 */
export const techsOf = (id: StyleId, rank: number) => STYLES[id].techs.filter((m) => m.rank <= rank);

const AREA: Record<Area, string> = { one: '1人', side: '1人と隣', all: '全員' };
/** 技の説明。威力と特徴は、数値から作る */
export const describe = (m: MoveDef): string =>
  m.buff
    ? BUFFS[m.buff].note
    : `${AREA[m.area]}　威力 ${Math.round(m.dmg * m.hits.length)}${m.way === 'behind' ? '　背後・必ず会心' : m.crush >= 6 ? '　崩し大' : ''}`;
/** 技表 [使い方, 技の名前, 説明, 使えるようになるランク] */
export const moveList = (id: StyleId): [string, string, string, number][] => [
  ['攻撃', STYLES[id].attack.name, describe(STYLES[id].attack), 1],
  ...STYLES[id].techs.map((m): [string, string, string, number] => [`やる気 ${m.cost}`, m.name, describe(m), m.rank]),
];
