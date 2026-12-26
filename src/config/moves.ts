/**
 * 武器ごとの技とつながり。ここだけを変えれば、動き・威力・コンボ・技表の全てに反映される。
 * 時刻は秒、距離は m、角度は rad。
 */
import type { NodeId } from './arms';
export type Key = 'l' | 'h' | 's' | 'd' | 'c' | 'm';
/** 主人公の飛び道具 */
export interface ShotDef {
  kind: 'bullet' | 'slug' | 'card' | 'bigcard' | 'orb' | 'rock' | 'gust' | 'thing';
  /** 1回に出す数と、広がりの半角 */
  n: number;
  spread: number;
  speed: number;
  range: number;
  r: number;
  /** 貫通する */ pierce?: boolean;
  /** 端まで飛んで戻る */ back?: boolean;
  /** 敵へ曲がる強さ */ homing?: number;
  /** 敵の飛び道具を消す */ sweep?: boolean;
}
export interface MoveDef {
  name: string;
  /** 元の動き [名前, 読み始め, 当たる瞬間, 当たった後の速さ] */
  clip: [string, number, number, number];
  /** 腰から下だけ別の動きにするとき。足さばきを変えて、同じ腕の動きでも別の技に見せる */
  legs?: [string, number, number, number];
  /** 全身の動き（宙返りなど）。腕だけ clip の動きを重ねる */
  body?: [string, number, number, number];
  /** 撃った反動の大きさ */ kick?: number;
  /** 左右を入れ替える / 突きの握り / 体ごと回る回数 / 跳ぶ高さ */
  flip?: boolean;
  thrust?: boolean;
  spin?: number;
  hop?: number;
  /** 発生 / 次の技へつなげる時刻 / 全体 */
  hitAt: number;
  cancelAt: number;
  total: number;
  dmg: number;
  reach: number;
  /** 正面からの半角。PI なら全周 */
  half: number;
  knock: number;
  stagger: number;
  /** 連続ヒットの回数と間隔。dmg は1回分 */
  hits?: number;
  gap?: number;
  /** 踏み込める最大距離。負なら後ろへ下がる */
  step?: number;
  /** 盾を崩す重い一撃 */
  breaks?: boolean;
  down?: boolean;
  word?: string;
  ring?: number;
  shot?: ShotDef;
  /** 離れた相手の足元で起こす念動。pull は中心へ引き寄せる */
  field?: { r: number; pull?: boolean };
  /** 使う弾の数 */ ammo?: number;
  /** 次につながる技。無ければ、技の終わりを待って最初に戻る */
  l?: string;
  h?: string;
  /** 武器を鍛えて解放すると出せる */ need?: NodeId;
}
export interface SkillDef {
  name: string;
  note: string;
  /** 次に使えるまで */ cd: number;
  kind: 'move' | 'guard' | 'haste' | 'orbit';
  /** 出す技。guard では反撃の技 */
  move?: string;
  /** 効果時間 */ time?: number;
}
export interface Style {
  name: string;
  note: string;
  stance: string;
  /** 自動で狙う距離 */ range: number;
  moves: Record<string, MoveDef>;
  /** 最初の弱・強、溜め、回避からの攻撃 */
  start: { l: string; h: string; c: string; d: string };
  skill: SkillDef;
  /** 弾数と装填の秒数 */
  mag?: { size: number; reload: number };
}

const P = Math.PI;
type Opt = Partial<Omit<MoveDef, 'name' | 'clip'>>;
/** 軽い技と重い技の土台。違うところだけを書く */
const lt = (name: string, clip: MoveDef['clip'], o: Opt): MoveDef => ({
  name,
  clip,
  hitAt: 0.09,
  cancelAt: 0.2,
  total: 0.38,
  dmg: 8,
  reach: 2.1,
  half: 1.1,
  knock: 2,
  stagger: 0.4,
  step: 2.6,
  ...o,
});
const hv = (name: string, clip: MoveDef['clip'], o: Opt): MoveDef => ({
  name,
  clip,
  hitAt: 0.17,
  cancelAt: 0.42,
  total: 0.62,
  dmg: 24,
  reach: 2.5,
  half: 1.4,
  knock: 9,
  stagger: 0.8,
  step: 2.6,
  breaks: true,
  down: true,
  ...o,
});

export type StyleId =
  'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'legs' | 'psy' | 'bulky' | 'bat';
const A: MoveDef['clip'] = ['slashA', 0.06, 0.233, 1.1],
  B: MoveDef['clip'] = ['slashB', 0.05, 0.233, 1.3];
/** 大技の連続動作から切り出した薙ぎ払い・返し・突き上げ・叩きつけ */
const SWEEP: MoveDef['clip'] = ['hvCombo', 0.27, 0.46, 1.1],
  BACK: MoveDef['clip'] = ['hvCombo', 0.94, 1.13, 1.1],
  CLEAVE: MoveDef['clip'] = ['hvCombo', 1.62, 1.8, 1.1],
  SLAM: MoveDef['clip'] = ['hvCombo', 2.33, 2.61, 0.9];
const RISE: MoveDef['clip'] = ['slashC', 0.0, 0.18, 1],
  DROP: MoveDef['clip'] = ['slashC', 0.5, 0.665, 0.6],
  CHOP: MoveDef['clip'] = ['chop', -0.28, 0.13, 0.5],
  OVER: MoveDef['clip'] = ['heavy', 0.2, 0.43, 1.1];
const CROSS: MoveDef['clip'] = ['cross', 0.15, 0.3, 1.8],
  JAB: MoveDef['clip'] = ['jab', 0.07, 0.2, 1.8],
  HOOK: MoveDef['clip'] = ['hook', 0.09, 0.27, 1.1],
  KICK: MoveDef['clip'] = ['kick', 0.18, 0.42, 1.4],
  FRONT: MoveDef['clip'] = ['kickFront', 0.2, 0.42, 1.5],
  ROUND: MoveDef['clip'] = ['kickRound', 0.18, 0.42, 1.5],
  SIDE: MoveDef['clip'] = ['kickSide', 0.18, 0.42, 1.5],
  CAST: MoveDef['clip'] = ['shoot', 0, 0.16, 0.8],
  PUSH: MoveDef['clip'] = ['push', 0, 0.12, 0.25],
  RUSH: MoveDef['clip'] = ['sdash', 0.22, 0.62, 1.2];
/** 足さばき：踏み込み・逆足・深い踏み込み・しゃがみ・跳躍 */
const F1: MoveDef['clip'] = A,
  F2: MoveDef['clip'] = B,
  DEEP: MoveDef['clip'] = ['slashC', 0.5, 0.665, 0.05],
  KNEEL: MoveDef['clip'] = ['hvCombo', 2.4, 2.75, 0.05],
  HOLD = (c: MoveDef['clip']): MoveDef['clip'] => [c[0], c[1], c[2], 0.12];
/** 体操の実演から取った、宙返り・側宙・側転・飛び蹴り・旋回・地をはう旋脚 */
const FLIP: MoveDef['clip'] = ['kickFlip', 0.02, 0.15, 0.95],
  SOMER: MoveDef['clip'] = ['flipSide', 0.04, 0.33, 0.8],
  OVERTOP: MoveDef['clip'] = ['kickOver', 0.05, 0.37, 0.8],
  WHEEL: MoveDef['clip'] = ['wheel', 0.1, 0.42, 1],
  FLY: MoveDef['clip'] = ['kickFly', 0.12, 0.58, 1],
  WHIRL: MoveDef['clip'] = ['kickSpin', 0.03, 0.29, 0.8],
  TWIST: MoveDef['clip'] = ['twist', 0.06, 0.37, 1],
  SCYTHE: MoveDef['clip'] = ['kickSweep', 0.08, 0.38, 1],
  /** 宙返りを見せる分の間 */ ACRO = { hitAt: 0.24, cancelAt: 0.46, total: 0.76 };
const FIRE: MoveDef['clip'] = ['gunShot', 0, 0.03, 1],
  TOSS: MoveDef['clip'] = ['throw', 0.18, 0.345, 0.8];

export const STYLES: Record<StyleId, Style> = {
  fists: {
    name: '闘神拳甲',
    note: '拳だけで押し切る。手数がいちばん多い',
    stance: 'idle',
    range: 5,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('牙突拳', CROSS, { hitAt: 0.07, cancelAt: 0.15, total: 0.32, reach: 1.7, dmg: 7, l: 'l2', h: 'h2' }),
      l2: lt('双牙拳', JAB, { hitAt: 0.07, cancelAt: 0.15, total: 0.32, reach: 1.7, dmg: 7, l: 'l3', h: 'h3' }),
      l3: lt('崩月掌', HOOK, {
        flip: true,
        hitAt: 0.09,
        cancelAt: 0.2,
        total: 0.38,
        reach: 1.8,
        dmg: 9,
        half: 1.3,
        knock: 3,
        l: 'l4',
        h: 'h4',
      }),
      l4: lt('昇龍天衝', HOOK, {
        ...ACRO,
        body: FLIP,
        hop: 0.5,

        reach: 1.9,
        dmg: 17,
        half: 1.3,
        knock: 9,
        stagger: 0.7,
        down: true,
        word: 'バキッ',
        h: 'h1',
      }),
      h1: hv('剛正拳', CROSS, { legs: DEEP, hitAt: 0.16, reach: 2, dmg: 25, half: 0.9, h: 'h2' }),
      h2: hv('旋風裏拳', HOOK, {
        ...ACRO,
        body: WHIRL,
        flip: true,

        reach: 2.1,
        half: P,
        dmg: 20,
        down: false,
        l: 'l3',
        h: 'h3',
      }),
      h3: hv('羅刹連掌', CROSS, {
        legs: HOLD(F2),
        hits: 4,
        gap: 0.08,
        hitAt: 0.12,
        cancelAt: 0.42,
        total: 0.6,
        reach: 2.1,
        half: 0.9,
        dmg: 8,
        knock: 8,
        word: 'ドドドッ',
        h: 'h4',
      }),
      h4: hv('震天崩落拳', OVER, {
        ...ACRO,
        body: SOMER,
        hop: 0.55,

        reach: 2.6,
        half: 1.9,
        dmg: 34,
        knock: 11,
        ring: 2.4,
        word: 'ドゴォ',
      }),
      c: hv('金剛闘気拳', CROSS, {
        legs: DEEP,
        hitAt: 0.14,
        reach: 2.6,
        half: 1.5,
        dmg: 48,
        step: 3.6,
        knock: 14,
        ring: 3,
        word: 'ドゴォ',
      }),
      d: lt('疾風寸勁', RUSH, {
        hitAt: 0.16,
        total: 0.46,
        reach: 2.1,
        dmg: 14,
        step: 4,
        knock: 6,
        l: 'l2',
        h: 'h3',
      }),
      s: hv('修羅百裂掌', CROSS, {
        legs: DEEP,
        hits: 9,
        gap: 0.065,
        hitAt: 0.1,
        cancelAt: 0.66,
        total: 0.86,
        dmg: 6.5,
        reach: 2.2,
        half: 1.1,
        step: 5,
        knock: 12,
        word: 'オォォッ',
      }),
    },
    skill: { name: '修羅百裂掌', note: '踏み込んで拳の嵐。盾も崩す', cd: 6, kind: 'move', move: 's' },
  },

  legs: {
    name: '疾風脚甲',
    note: '蹴りだけで戦う。遠くまで届き、よく跳ぶ',
    stance: 'idle',
    range: 5.4,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('烈風脚', FRONT, {
        hitAt: 0.1,
        cancelAt: 0.21,
        total: 0.4,
        reach: 2.2,
        dmg: 9,
        half: 0.8,
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('旋月脚', ROUND, {
        hitAt: 0.11,
        cancelAt: 0.23,
        total: 0.42,
        reach: 2.2,
        dmg: 10,
        half: 1.5,
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('鋼刃蹴', FLY, {
        ...ACRO,

        reach: 2.5,
        half: 0.7,
        dmg: 12,
        knock: 5,
        l: 'l4',
        h: 'h4',
      }),
      l4: lt('双翼旋脚', WHIRL, {
        ...ACRO,
        hop: 0.4,

        hits: 2,
        gap: 0.1,

        reach: 2.4,
        half: P,
        dmg: 10,
        knock: 9,
        stagger: 0.7,
        down: true,
        word: 'シュバッ',
        h: 'h1',
      }),
      h1: hv('天衝脚', FLIP, {
        ...ACRO,
        hop: 0.5,

        reach: 2.3,
        dmg: 26,
        half: 0.9,
        knock: 7,
        word: 'ドガッ',
        h: 'h2',
      }),
      h2: hv('穿空蹴', SIDE, {
        hitAt: 0.16,
        total: 0.56,
        reach: 2.7,
        half: 0.7,
        dmg: 25,
        step: 3.6,
        knock: 13,
        down: false,
        l: 'l2',
        h: 'h3',
      }),
      h3: hv('竜巻旋蹴', SCYTHE, {
        ...ACRO,

        hits: 3,
        gap: 0.12,

        reach: 2.5,
        half: P,
        dmg: 11,
        knock: 11,
        word: 'ゴォォッ',
        h: 'h4',
      }),
      h4: hv('落鳳踵', OVERTOP, {
        ...ACRO,
        hop: 0.45,

        reach: 2.6,
        half: 1.8,
        dmg: 38,
        knock: 11,
        ring: 2.8,
        word: 'ドゴォ',
      }),
      c: hv('風神裂空脚', FLY, {
        ...ACRO,
        hop: 0.4,
        spin: 1,

        reach: 2.9,
        half: P,
        dmg: 50,
        step: 4,
        knock: 16,
        ring: 3,
        word: 'ズバァン',
      }),
      d: lt('疾風滑脚', SIDE, {
        hitAt: 0.13,
        total: 0.46,
        reach: 2.5,
        half: 0.8,
        dmg: 15,
        step: 4.4,
        knock: 6,
        l: 'l2',
        h: 'h3',
      }),
      s: hv('迅雷千裂脚', FRONT, {
        hits: 8,
        gap: 0.07,
        hitAt: 0.12,
        cancelAt: 0.66,
        total: 0.88,
        dmg: 7.5,
        reach: 2.6,
        half: 1,
        step: 5.5,
        knock: 13,
        word: 'ダダダダッ',
      }),
    },
    skill: { name: '迅雷千裂脚', note: '踏み込んで蹴りの嵐。盾も崩す', cd: 6.5, kind: 'move', move: 's' },
  },

  psy: {
    name: '虚空念晶',
    note: '超能力。離れた敵を引き寄せ、押し潰す',
    stance: 'shout',
    range: 10,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('念弾', CAST, {
        hitAt: 0.09,
        cancelAt: 0.2,
        total: 0.4,
        step: 0,
        reach: 0,
        dmg: 8,
        shot: { kind: 'orb', n: 1, spread: 0, speed: 15, range: 10, r: 0.24, homing: 4 },
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('双念弾', TOSS, {
        hitAt: 0.09,
        cancelAt: 0.21,
        total: 0.4,
        step: 0,
        reach: 0,
        dmg: 5,
        shot: { kind: 'orb', n: 2, spread: 0.3, speed: 15, range: 10, r: 0.24, homing: 4 },
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('アストラルスフィア', PUSH, {
        hitAt: 0.12,
        cancelAt: 0.32,
        total: 0.52,
        step: 0,
        reach: 0,
        dmg: 7,
        knock: 5,
        stagger: 0.7,
        down: true,
        shot: { kind: 'orb', n: 3, spread: 0.6, speed: 14, range: 10, r: 0.26, homing: 5 },
        word: 'キィン',
        h: 'h4',
      }),
      h1: hv('グラビティ', CAST, {
        hitAt: 0.17,
        total: 0.6,
        step: 0,
        reach: 0,
        dmg: 18,
        knock: 5,
        stagger: 1,
        down: false,
        field: { r: 3.2, pull: true },
        word: 'ズン',
        h: 'h2',
      }),
      h2: hv('念動衝', PUSH, {
        hitAt: 0.13,
        total: 0.54,
        step: 0,
        reach: 2.6,
        half: 1.3,
        dmg: 22,
        knock: 16,
        word: 'ドンッ',
        l: 'l2',
        h: 'h3',
      }),
      h3: hv('瓦礫弾', TOSS, {
        ...ACRO,
        body: SOMER,
        hop: 0.5,

        hits: 3,
        gap: 0.11,

        step: 0,
        reach: 0,
        dmg: 11,
        knock: 7,
        shot: { kind: 'rock', n: 1, spread: 0, speed: 17, range: 11, r: 0.4, homing: 3 },
        word: 'ガゴッ',
        h: 'h4',
      }),
      h4: hv('圧壊', CAST, {
        hop: 0.4,
        hitAt: 0.24,
        cancelAt: 0.5,
        total: 0.74,
        step: 0,
        reach: 0,
        dmg: 40,
        knock: 6,
        stagger: 1.2,
        field: { r: 3 },
        word: 'メキメキ',
      }),
      c: hv('超重力崩壊', CAST, {
        hitAt: 0.16,
        total: 0.72,
        step: 0,
        reach: 0,
        dmg: 50,
        knock: 9,
        stagger: 1.2,
        field: { r: 4, pull: true },
        word: 'ズゥゥン',
      }),
      d: lt('転移念弾', CAST, {
        ...ACRO,
        body: WHEEL,

        step: 0,
        reach: 0,
        dmg: 7,
        shot: { kind: 'orb', n: 2, spread: 0.5, speed: 17, range: 10, r: 0.24, homing: 6 },
        l: 'l2',
        h: 'h3',
      }),
      s: hv('テレキネシス', PUSH, {
        hits: 2,
        gap: 0.2,
        hitAt: 0.18,
        cancelAt: 0.56,
        total: 0.86,
        step: 0,
        reach: 0,
        dmg: 13,
        knock: 9,
        shot: { kind: 'rock', n: 6, spread: P, speed: 13, range: 13, r: 0.42, homing: 8 },
        word: 'ゴゴゴゴ',
      }),
    },
    skill: { name: 'テレキネシス', note: '瓦礫を浮かべ、まとめて敵へぶつける', cd: 9, kind: 'move', move: 's' },
  },

  umbrella: {
    name: '蒼竜槍',
    note: '長い突きと、受け流しの反撃',
    stance: 'sword',
    range: 5.4,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('蒼牙突', CROSS, { legs: HOLD(F1), thrust: true, reach: 2.7, half: 0.5, dmg: 9, l: 'l2', h: 'h2' }),
      l2: lt('竜尾払い', A, { hitAt: 0.1, reach: 2.4, half: 1.4, dmg: 9, l: 'l3', h: 'h3' }),
      l3: lt('竜翼返し', B, { hitAt: 0.1, reach: 2.4, half: 1.4, dmg: 10, l: 'l4', h: 'h4' }),
      l4: lt('驟雨三連突', CROSS, {
        legs: HOLD(F2),
        thrust: true,
        hits: 3,
        gap: 0.09,
        hitAt: 0.09,
        cancelAt: 0.42,
        total: 0.6,
        reach: 2.7,
        half: 0.6,
        dmg: 7,
        knock: 3,
        h: 'h1',
      }),
      h1: hv('天竜落牙', DROP, {
        ...ACRO,
        body: SOMER,
        hop: 0.55,
        reach: 2.7,
        half: 0.9,
        dmg: 27,
        word: 'ズバッ',
        h: 'h3',
      }),
      h2: hv('昇竜撃', RISE, { hitAt: 0.14, reach: 2.4, half: 1.1, dmg: 22, knock: 5, l: 'l3', h: 'h3' }),
      h3: hv('竜巻旋槍', SWEEP, {
        ...ACRO,
        body: WHIRL,

        reach: 2.7,
        half: P,
        dmg: 24,
        knock: 10,
        word: 'ブオン',
        h: 'h4',
      }),
      h4: hv('流星六連突', CROSS, {
        legs: DEEP,
        thrust: true,
        hits: 6,
        gap: 0.075,
        hitAt: 0.12,
        cancelAt: 0.7,
        total: 0.85,
        reach: 2.9,
        half: 0.6,
        dmg: 8,
        knock: 3,
        down: false,
        word: 'ズドド',
      }),
      c: hv('竜閃一穿', CROSS, {
        legs: RUSH,
        thrust: true,
        hitAt: 0.13,
        total: 0.66,
        reach: 3.2,
        half: 0.7,
        dmg: 50,
        step: 5.5,
        knock: 11,
        word: 'スパァン',
      }),
      d: lt('潜竜突', CROSS, {
        legs: RUSH,
        thrust: true,
        hitAt: 0.14,
        total: 0.46,
        reach: 2.8,
        half: 0.6,
        dmg: 15,
        step: 4,
        knock: 5,
        l: 'l2',
        h: 'h3',
      }),
      s: hv('逆鱗返し', SWEEP, {
        spin: 1,
        hitAt: 0.1,
        total: 0.6,
        reach: 3.2,
        half: P,
        dmg: 40,
        knock: 13,
        ring: 3,
        word: 'ゴオッ',
      }),
    },
    skill: { name: '竜鱗の構え', note: '竜の障壁で受け、強く打ち返す', cd: 5, kind: 'guard', move: 's', time: 0.75 },
  },

  rulers: {
    name: '月影双剣',
    note: '両手の連撃。短いが止まらない',
    stance: 'dual',
    range: 5,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('影刃', A, { hitAt: 0.07, cancelAt: 0.14, total: 0.32, dmg: 6, reach: 1.9, l: 'l2', h: 'h2' }),
      l2: lt('逆影刃', A, {
        flip: true,
        hitAt: 0.07,
        cancelAt: 0.14,
        total: 0.32,
        dmg: 6,
        reach: 1.9,
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('月牙', B, { hitAt: 0.07, cancelAt: 0.14, total: 0.32, dmg: 7, reach: 1.9, l: 'l4', h: 'h4' }),
      l4: lt('逆月牙', B, {
        flip: true,
        hitAt: 0.07,
        cancelAt: 0.15,
        total: 0.32,
        dmg: 7,
        reach: 1.9,
        l: 'l5',
        h: 'h4',
      }),
      l5: lt('朧円舞', SWEEP, {
        ...ACRO,
        body: WHIRL,

        hits: 2,
        gap: 0.09,

        dmg: 9,
        reach: 2.2,
        half: P,
        knock: 7,
        stagger: 0.7,
        down: true,
        word: 'シャキン',
        h: 'h1',
      }),
      h1: hv('十字影斬', BACK, { hits: 2, gap: 0.08, hitAt: 0.13, total: 0.54, dmg: 12, reach: 2.2, h: 'h2' }),
      h2: hv('瞬影斬', BACK, {
        ...ACRO,
        body: WHEEL,

        dmg: 19,
        reach: 2.2,
        step: 4,
        down: false,
        l: 'l3',
        h: 'h3',
      }),
      h3: hv('旋月乱舞', SWEEP, {
        ...ACRO,
        cancelAt: 0.52,
        body: TWIST,
        hop: 0.4,

        hits: 4,
        gap: 0.1,

        dmg: 8,
        reach: 2.4,
        half: P,
        knock: 6,
        word: 'ギュン',
        h: 'h4',
      }),
      h4: hv('断影落', SLAM, { ...ACRO, body: SOMER, hop: 0.55, dmg: 30, reach: 2.4, half: 1.2, word: 'ザンッ' }),
      c: hv('無双月華', BACK, {
        hits: 7,
        gap: 0.075,
        hitAt: 0.12,
        cancelAt: 0.72,
        total: 0.9,
        dmg: 9,
        reach: 2.4,
        half: 1.5,
        knock: 4,
        word: 'ズババ',
      }),
      d: lt('抜影', SWEEP, {
        spin: 1,
        hits: 2,
        gap: 0.08,
        hitAt: 0.1,
        total: 0.42,
        dmg: 8,
        reach: 2.2,
        half: P,
        step: 4,
        l: 'l3',
        h: 'h3',
      }),
    },
    skill: { name: '月光の印', note: 'しばらく攻撃が速くなる', cd: 16, kind: 'haste', time: 7 },
  },

  harisen: {
    name: '黒曜大剣',
    note: '広い範囲をまとめて薙ぎ払う',
    stance: 'sword',
    range: 5.2,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('闇薙ぎ', A, {
        hitAt: 0.12,
        cancelAt: 0.25,
        total: 0.42,
        dmg: 11,
        reach: 2.3,
        half: 1.6,
        knock: 4,
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('逆闇薙ぎ', B, {
        hitAt: 0.12,
        cancelAt: 0.25,
        total: 0.42,
        dmg: 11,
        reach: 2.3,
        half: 1.6,
        knock: 4,
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('奈落断ち', OVER, {
        ...ACRO,
        body: SOMER,
        hop: 0.5,

        dmg: 20,
        reach: 2.4,
        half: 1.1,
        knock: 7,
        stagger: 0.9,
        down: true,
        word: 'ズバァン',
        h: 'h1',
      }),
      h1: hv('黒炎斬', CHOP, {
        hitAt: 0.22,
        total: 0.68,
        dmg: 30,
        reach: 2.6,
        half: 1.5,
        knock: 16,
        word: 'ズバァン',
        h: 'h3',
      }),
      h2: hv('冥府返し', RISE, { hitAt: 0.15, dmg: 24, reach: 2.4, half: 1.4, knock: 6, l: 'l3', h: 'h3' }),
      h3: hv('暗黒旋風', SWEEP, {
        ...ACRO,
        body: WHIRL,

        hits: 2,
        gap: 0.16,

        dmg: 15,
        reach: 2.8,
        half: P,
        knock: 13,
        word: 'ゴォォッ',
      }),
      c: hv('漆黒剛断', CHOP, {
        hitAt: 0.16,
        dmg: 52,
        reach: 3,
        half: 1.7,
        knock: 22,
        ring: 3,
        word: 'ズガァン',
      }),
      d: lt('影走り', B, {
        hitAt: 0.13,
        total: 0.46,
        dmg: 16,
        reach: 2.4,
        half: 1.5,
        step: 4,
        knock: 8,
        l: 'l3',
        h: 'h3',
      }),
      s: hv('冥王の波動', CHOP, {
        hitAt: 0.18,
        total: 0.7,
        dmg: 30,
        reach: 1.6,
        half: 1.2,
        knock: 15,
        step: 0,
        shot: { kind: 'gust', n: 1, spread: 0, speed: 13, range: 9, r: 1.3, pierce: true, sweep: true },
        word: 'ビュオオ',
      }),
    },
    skill: { name: '冥王の波動', note: '闇の波で、敵と飛び道具をまとめて飛ばす', cd: 7, kind: 'move', move: 's' },
  },

  hammer: {
    name: '崩岳戦斧',
    note: '遅いが重い。溜めるほど強い',
    stance: 'sword',
    range: 5.2,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('岩砕き', A, {
        hitAt: 0.2,
        cancelAt: 0.36,
        total: 0.58,
        dmg: 18,
        reach: 2.5,
        half: 1.4,
        knock: 6,
        stagger: 0.6,
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('逆岩砕き', B, {
        hitAt: 0.2,
        cancelAt: 0.36,
        total: 0.58,
        dmg: 18,
        reach: 2.5,
        half: 1.4,
        knock: 6,
        stagger: 0.6,
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('兜割り', CHOP, {
        hitAt: 0.26,
        cancelAt: 0.48,
        total: 0.72,
        dmg: 32,
        reach: 2.5,
        half: 1.1,
        knock: 10,
        stagger: 1,
        down: true,
        word: 'ズガン',
        h: 'h4',
      }),
      h1: hv('地裂斧', OVER, {
        hitAt: 0.3,
        cancelAt: 0.56,
        total: 0.82,
        dmg: 40,
        reach: 2.7,
        half: 1.1,
        ring: 1.8,
        word: 'ズガン',
        h: 'h2',
      }),
      h2: hv('暴風薙ぎ', SWEEP, {
        hitAt: 0.26,
        cancelAt: 0.5,
        total: 0.76,
        dmg: 34,
        reach: 2.9,
        half: 1.9,
        knock: 14,
        word: 'ブオン',
        h: 'h3',
      }),
      h3: hv('旋回大薙ぎ', CLEAVE, {
        ...ACRO,
        body: WHIRL,

        dmg: 36,
        reach: 2.9,
        half: P,
        knock: 14,
        word: 'ブオン',
        h: 'h4',
      }),
      h4: hv('崩岳落とし', SLAM, {
        ...ACRO,
        body: SOMER,
        hop: 0.55,

        dmg: 58,
        reach: 3,
        half: 2,
        knock: 12,
        ring: 3.4,
        word: 'ズドォン',
      }),
      c: hv('太古の剛撃', OVER, {
        hitAt: 0.2,
        cancelAt: 0.52,
        total: 0.84,
        dmg: 86,
        reach: 3,
        half: 1.7,
        knock: 16,
        ring: 4,
        word: 'ズドォン',
      }),
      d: lt('獣走撃', BACK, {
        hitAt: 0.2,
        total: 0.56,
        dmg: 24,
        reach: 2.6,
        half: 1.5,
        step: 3.6,
        knock: 9,
        l: 'l2',
        h: 'h3',
      }),
      s: hv('天墜大地斧', SLAM, {
        hop: 2.6,
        hitAt: 0.55,
        cancelAt: 0.85,
        total: 1.1,
        dmg: 66,
        reach: 3.8,
        half: P,
        knock: 15,
        ring: 5,
        step: 4.5,
        word: 'ズッドォン',
      }),
    },
    skill: { name: '天墜大地斧', note: '高く跳び、大地ごと叩き割る', cd: 9, kind: 'move', move: 's' },
  },

  stapler: {
    name: '雷鳴魔銃',
    note: '遠くから撃つ。弾切れに注意',
    stance: 'gun',
    range: 12,
    mag: { size: 14, reload: 1.05 },
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('魔弾', FIRE, {
        kick: 0.7,
        legs: HOLD(F1),
        hitAt: 0.04,
        cancelAt: 0.13,
        total: 0.3,
        step: 0,
        reach: 0,
        dmg: 8,
        ammo: 1,
        shot: { kind: 'bullet', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('追撃魔弾', FIRE, {
        kick: 0.8,
        legs: HOLD(F2),
        hitAt: 0.04,
        cancelAt: 0.13,
        total: 0.3,
        step: 0,
        reach: 0,
        dmg: 8,
        ammo: 1,
        shot: { kind: 'bullet', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('トリプルバースト', FIRE, {
        kick: 1,
        legs: DEEP,
        hitAt: 0.05,
        hits: 3,
        gap: 0.07,
        cancelAt: 0.32,
        total: 0.46,
        step: 0,
        reach: 0,
        dmg: 8,
        knock: 4,
        stagger: 0.6,
        ammo: 3,
        shot: { kind: 'bullet', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        h: 'h4',
      }),
      h1: hv('サンダーバレット', FIRE, {
        kick: 2,
        legs: DEEP,
        hitAt: 0.16,
        total: 0.6,
        step: 0,
        reach: 0,
        dmg: 28,
        ammo: 2,
        shot: { kind: 'slug', n: 1, spread: 0, speed: 24, range: 13, r: 0.3 },
        word: 'バチィ',
        h: 'h2',
      }),
      h2: hv('リコイルショット', FIRE, {
        ...ACRO,
        body: FLIP,
        hop: 0.45,
        kick: 1.4,

        step: -3.2,
        reach: 0,
        dmg: 20,
        down: false,
        ammo: 2,
        shot: { kind: 'slug', n: 1, spread: 0, speed: 24, range: 13, r: 0.3 },
        l: 'l2',
        h: 'h3',
      }),
      h3: hv('ストックブレイク', HOOK, {
        hitAt: 0.13,
        total: 0.5,
        reach: 2,
        half: 1.7,
        dmg: 22,
        knock: 13,
        word: 'ガンッ',
        l: 'l1',
        h: 'h4',
      }),
      h4: hv('スプレッドバースト', FIRE, {
        ...ACRO,
        body: SOMER,
        hop: 0.5,
        kick: 1.8,
        spin: 1,

        step: 0,
        reach: 0,
        dmg: 12,
        knock: 6,
        ammo: 4,
        shot: { kind: 'bullet', n: 7, spread: 0.55, speed: 24, range: 8, r: 0.18 },
        word: 'ババッ',
      }),
      c: hv('レールカノン', FIRE, {
        kick: 2.8,
        legs: KNEEL,
        hitAt: 0.1,
        total: 0.66,
        step: -0.8,
        reach: 0,
        dmg: 56,
        knock: 12,
        ammo: 4,
        shot: { kind: 'slug', n: 1, spread: 0, speed: 34, range: 16, r: 0.5, pierce: true },
        word: 'ズドン',
      }),
      d: lt('クイックドロウ', FIRE, {
        ...ACRO,
        body: WHEEL,
        kick: 1,

        hits: 2,
        gap: 0.08,

        step: 0,
        reach: 0,
        dmg: 9,
        ammo: 2,
        shot: { kind: 'bullet', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        l: 'l2',
        h: 'h4',
      }),
      s: hv('ガトリングサークル', FIRE, {
        kick: 0.8,
        legs: DEEP,
        spin: 2,
        hitAt: 0.12,
        hits: 6,
        gap: 0.09,
        cancelAt: 0.72,
        total: 0.85,
        step: 0,
        reach: 0,
        dmg: 11,
        knock: 7,
        shot: { kind: 'bullet', n: 6, spread: P, speed: 20, range: 8, r: 0.2 },
        word: 'ババババ',
      }),
    },
    skill: { name: 'ガトリングサークル', note: '回りながら全方向へ撃つ', cd: 9, kind: 'move', move: 's' },
  },

  cards: {
    name: '天宮星札',
    note: '弾切れなし。中距離で曲がる',
    stance: 'idle',
    range: 9,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('アルカナスロー', TOSS, {
        hitAt: 0.09,
        cancelAt: 0.19,
        total: 0.38,
        step: 0,
        reach: 0,
        dmg: 7,
        shot: { kind: 'card', n: 1, spread: 0, speed: 17, range: 8, r: 0.2, homing: 2 },
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('アルカナリバース', B, {
        hitAt: 0.09,
        cancelAt: 0.19,
        total: 0.38,
        step: 0,
        reach: 0,
        dmg: 7,
        shot: { kind: 'card', n: 1, spread: 0, speed: 17, range: 8, r: 0.2, homing: 2 },
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('トリプルアルカナ', A, {
        hitAt: 0.11,
        cancelAt: 0.28,
        total: 0.48,
        step: 0,
        reach: 0,
        dmg: 7,
        knock: 4,
        stagger: 0.6,
        shot: { kind: 'card', n: 3, spread: 0.24, speed: 17, range: 8, r: 0.2, homing: 1.5 },
        h: 'h4',
      }),
      h1: hv('大アルカナ・月輪', TOSS, {
        hitAt: 0.18,
        total: 0.6,
        step: 0,
        reach: 0,
        dmg: 15,
        down: false,
        shot: { kind: 'bigcard', n: 1, spread: 0, speed: 13, range: 7, r: 0.55, pierce: true, back: true },
        word: 'シュルル',
        h: 'h2',
      }),
      h2: hv('星刃', SWEEP, {
        ...ACRO,
        body: WHIRL,

        reach: 2.2,
        half: 1.7,
        dmg: 24,
        knock: 12,
        word: 'シュパッ',
        l: 'l2',
        h: 'h3',
      }),
      h3: hv('彗星散華', A, {
        ...ACRO,
        body: WHEEL,

        step: -3.4,
        reach: 0,
        dmg: 9,
        down: false,
        shot: { kind: 'card', n: 5, spread: 0.5, speed: 17, range: 8, r: 0.2, homing: 1 },
        h: 'h4',
      }),
      h4: hv('星屑乱舞', RISE, {
        ...ACRO,
        body: TWIST,
        hop: 0.4,

        hits: 2,
        gap: 0.14,

        step: 0,
        reach: 0,
        dmg: 9,
        shot: { kind: 'card', n: 6, spread: 0.6, speed: 18, range: 8, r: 0.2, homing: 1 },
        word: 'バサァ',
      }),
      c: hv('大アルカナ・日輪', TOSS, {
        hitAt: 0.12,
        total: 0.66,
        step: 0,
        reach: 0,
        dmg: 30,
        knock: 10,
        shot: { kind: 'bigcard', n: 3, spread: 0.45, speed: 15, range: 9, r: 0.6, pierce: true, back: true },
        word: 'ギュルル',
      }),
      d: lt('流れ星', A, {
        ...ACRO,
        body: WHEEL,

        step: 0,
        reach: 0,
        dmg: 8,
        shot: { kind: 'card', n: 3, spread: 0.35, speed: 18, range: 8, r: 0.2, homing: 2 },
        l: 'l2',
        h: 'h3',
      }),
    },
    skill: { name: '天球儀の陣', note: '星札が周りを回り、近づく敵を切る', cd: 12, kind: 'orbit', time: 6 },
  },

  // --- その場で拾う物 ---
  bulky: {
    name: '大きな拾い物',
    note: '重い。最後は投げつける',
    stance: 'sword',
    range: 5.2,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('叩きつけ', CHOP, {
        hitAt: 0.2,
        cancelAt: 0.36,
        total: 0.6,
        dmg: 19,
        reach: 2.3,
        knock: 6,
        stagger: 0.6,
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('横殴り', B, {
        hitAt: 0.18,
        cancelAt: 0.34,
        total: 0.58,
        dmg: 19,
        reach: 2.3,
        half: 1.5,
        knock: 7,
        stagger: 0.6,
        l: 'l3',
        h: 'h2',
      }),
      l3: lt('脳天落とし', OVER, {
        hitAt: 0.24,
        cancelAt: 0.46,
        total: 0.7,
        dmg: 30,
        reach: 2.4,
        knock: 10,
        stagger: 1,
        down: true,
        word: 'ガシャ',
        h: 'h1',
      }),
      h1: hv('ぶん回し', SWEEP, {
        spin: 2,
        hits: 2,
        gap: 0.18,
        hitAt: 0.22,
        total: 0.8,
        cancelAt: 0.56,
        dmg: 20,
        reach: 2.6,
        half: P,
        knock: 13,
        word: 'ブオン',
      }),
      h2: hv('かち上げ', RISE, { hitAt: 0.2, dmg: 30, knock: 8 }),
      c: hv('グランドクラッシュ', SLAM, {
        hop: 0.8,
        hitAt: 0.26,
        total: 0.85,
        dmg: 60,
        reach: 2.7,
        half: 1.8,
        ring: 3,
        word: 'ドガシャ',
      }),
      d: lt('走り殴り', B, { hitAt: 0.16, total: 0.54, dmg: 24, reach: 2.4, step: 3.6, knock: 9, l: 'l3', h: 'h1' }),
      s: hv('投げつける', TOSS, {
        hitAt: 0.16,
        total: 0.6,
        step: 0,
        reach: 0,
        dmg: 60,
        knock: 15,
        shot: { kind: 'thing', n: 1, spread: 0, speed: 17, range: 12, r: 0.6 },
      }),
    },
    skill: { name: '投げつける', note: '手元から無くなる', cd: 0.1, kind: 'move', move: 's' },
  },
  bat: {
    name: '手頃な拾い物',
    note: '振りやすい。最後は投げつける',
    stance: 'sword',
    range: 5,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('はたき', A, { hitAt: 0.1, cancelAt: 0.22, total: 0.4, dmg: 12, reach: 2.2, l: 'l2', h: 'h2' }),
      l2: lt('返しはたき', B, { hitAt: 0.1, cancelAt: 0.22, total: 0.4, dmg: 12, reach: 2.2, l: 'l3', h: 'h1' }),
      l3: lt('面', DROP, {
        hitAt: 0.14,
        cancelAt: 0.32,
        total: 0.54,
        dmg: 21,
        reach: 2.3,
        knock: 8,
        stagger: 0.8,
        down: true,
        word: 'ボコン',
        h: 'h1',
      }),
      h1: hv('豪打', CHOP, { hitAt: 0.2, dmg: 32, knock: 16, word: 'バキィン' }),
      h2: hv('足払い', BACK, { hitAt: 0.15, dmg: 24, half: 1.8, l: 'l3', h: 'h1' }),
      c: hv('渾身豪打', CHOP, { hitAt: 0.16, dmg: 54, reach: 2.7, knock: 20, ring: 2.4, word: 'バキィン' }),
      d: lt('走り打ち', B, { hitAt: 0.12, total: 0.44, dmg: 16, step: 4, knock: 7, l: 'l3', h: 'h1' }),
      s: hv('投げつける', TOSS, {
        hitAt: 0.14,
        total: 0.55,
        step: 0,
        reach: 0,
        dmg: 44,
        knock: 12,
        shot: { kind: 'thing', n: 1, spread: 0, speed: 19, range: 12, r: 0.5 },
      }),
    },
    skill: { name: '投げつける', note: '手元から無くなる', cd: 0.1, kind: 'move', move: 's' },
  },
};

/**
 * 武器を鍛えると増える連続技。弱の最後に x1（コンボ追加 一）→ x2（三）、強の最後に y1（二）がつながる。
 * from は、つなぐ元の技 [弱の最後, 強の最後]
 */
const grow = (id: StyleId, from: [string, string], x1: MoveDef, x2: MoveDef, y1: MoveDef) => {
  const M = STYLES[id].moves;
  M[from[0]].l = 'x1';
  M[from[1]].h = 'y1';
  M.x1 = { ...x1, l: 'x2', h: STYLES[id].start.h, need: 'combo1' };
  M.x2 = { ...x2, need: 'combo3' };
  M.y1 = { ...y1, need: 'combo2' };
};
/** 連続技の締め。大きく吹き飛ばす */
const end = (name: string, clip: MoveDef['clip'], o: Opt): MoveDef =>
  hv(name, clip, { hitAt: 0.18, cancelAt: 0.5, total: 0.74, half: 1.8, knock: 13, ring: 2.8, ...o });
grow(
  'fists',
  ['l4', 'h4'],
  lt('流星連打', CROSS, { hits: 5, gap: 0.07, cancelAt: 0.4, total: 0.56, reach: 1.9, dmg: 5.5, knock: 3 }),
  end('龍牙昇天撃', HOOK, { hop: 1.1, spin: 1, reach: 2.3, dmg: 36, word: 'ズガァン' }),
  end('崩天落星拳', OVER, { hop: 1.3, hitAt: 0.28, reach: 2.9, dmg: 50, ring: 3.4, word: 'ドゴォォ' }),
);
grow(
  'legs',
  ['l4', 'h4'],
  lt('連環飛燕脚', SIDE, { hits: 3, gap: 0.1, cancelAt: 0.34, total: 0.52, reach: 2.4, dmg: 8, knock: 3 }),
  end('鳳凰天翔脚', KICK, { hop: 1.4, spin: 1, hitAt: 0.22, reach: 2.7, dmg: 40, word: 'ズガァン' }),
  end('隕星踵落とし', FRONT, {
    hop: 1.8,
    hitAt: 0.32,
    cancelAt: 0.58,
    total: 0.84,
    reach: 3,
    dmg: 52,
    ring: 3.6,
    word: 'ドゴォォ',
  }),
);
grow(
  'psy',
  ['l3', 'h4'],
  lt('連鎖念弾', CAST, {
    hits: 3,
    gap: 0.09,
    step: 0,
    reach: 0,
    cancelAt: 0.32,
    total: 0.5,
    dmg: 6,
    shot: { kind: 'orb', n: 1, spread: 0, speed: 16, range: 10, r: 0.24, homing: 5 },
  }),
  end('次元断層', PUSH, {
    ring: undefined,
    step: 0,
    reach: 0,
    dmg: 40,
    stagger: 1.2,
    field: { r: 3.4 },
    word: 'バキバキッ',
  }),
  end('虚空の大渦', CAST, {
    ring: undefined,
    hits: 3,
    gap: 0.16,
    cancelAt: 0.56,
    total: 0.82,
    step: 0,
    reach: 0,
    dmg: 17,
    field: { r: 4, pull: true },
    word: 'ゴォォォ',
  }),
);
grow(
  'umbrella',
  ['l4', 'h4'],
  lt('旋尾薙ぎ', SWEEP, {
    spin: 1,
    hitAt: 0.13,
    cancelAt: 0.3,
    total: 0.48,
    reach: 2.8,
    half: P,
    dmg: 17,
    knock: 4,
  }),
  end('雷竜天穿', CROSS, {
    legs: DEEP,
    thrust: true,
    hitAt: 0.15,
    step: 4.4,
    reach: 3.3,
    half: 0.7,
    dmg: 42,
    word: 'ズバァン',
  }),
  end('大輪竜舞', SWEEP, {
    spin: 2,
    hits: 3,
    gap: 0.12,
    hitAt: 0.16,
    cancelAt: 0.56,
    total: 0.8,
    reach: 3,
    half: P,
    dmg: 17,
    word: 'ブオオン',
  }),
);
grow(
  'rulers',
  ['l5', 'h4'],
  lt('三日月連斬', B, {
    legs: HOLD(F1),
    hits: 3,
    gap: 0.07,
    cancelAt: 0.3,
    total: 0.46,
    reach: 2.3,
    half: 1.4,
    dmg: 7,
    knock: 3,
  }),
  end('双月輪', SWEEP, {
    spin: 2,
    hits: 2,
    gap: 0.13,
    cancelAt: 0.52,
    reach: 2.8,
    half: P,
    dmg: 20,
    word: 'シャキィン',
  }),
  end('月蝕断', DROP, { hop: 0.8, hitAt: 0.24, reach: 2.9, dmg: 48, word: 'ザンッ' }),
);
grow(
  'harisen',
  ['l3', 'h3'],
  lt('黒風連斬', B, {
    hits: 4,
    gap: 0.09,
    cancelAt: 0.42,
    total: 0.58,
    reach: 2.3,
    half: 1.3,
    dmg: 7,
    knock: 3,
    word: 'ザザザン',
  }),
  end('終焉斬', CHOP, { hitAt: 0.2, reach: 2.8, dmg: 44, knock: 20, word: 'ズバァァン' }),
  end('冥星落とし', OVER, { hop: 1, hitAt: 0.27, reach: 3, dmg: 52, ring: 3.2, word: 'ドゴォォン' }),
);
grow(
  'hammer',
  ['l3', 'h4'],
  lt('猛獣連打', OVER, {
    hits: 3,
    gap: 0.13,
    hitAt: 0.13,
    cancelAt: 0.46,
    total: 0.64,
    reach: 2.6,
    half: 1.3,
    dmg: 14,
    knock: 4,
    word: 'ガガガッ',
  }),
  end('昇岳撃', RISE, { hop: 0.7, hitAt: 0.2, reach: 2.9, dmg: 56, knock: 16, word: 'ズガン' }),
  end('大地裂震', SWEEP, {
    spin: 2,
    hits: 2,
    gap: 0.17,
    hitAt: 0.24,
    cancelAt: 0.62,
    total: 0.88,
    reach: 3.2,
    half: P,
    dmg: 36,
    knock: 18,
    ring: 3.6,
    word: 'ドゴゴォン',
  }),
);
const PIN: ShotDef = { kind: 'bullet', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 };
grow(
  'stapler',
  ['l3', 'h4'],
  lt('ペンタバースト', FIRE, {
    kick: 1,
    legs: HOLD(F1),
    step: 0,
    reach: 0,
    hits: 5,
    gap: 0.06,
    hitAt: 0.05,
    cancelAt: 0.34,
    total: 0.48,
    dmg: 6,
    ammo: 3,
    shot: PIN,
  }),
  end('フレアスプレッド', FIRE, {
    kick: 2.2,
    legs: DEEP,
    ring: undefined,
    step: 0,
    reach: 0,
    hitAt: 0.15,
    half: 0.8,
    dmg: 12,
    ammo: 3,
    shot: { ...PIN, n: 5, spread: 0.32, speed: 24 },
    word: 'バババッ',
  }),
  end('ハイペリオンレイ', FIRE, {
    kick: 2.6,
    legs: DEEP,
    ring: undefined,
    step: -1.4,
    reach: 0,
    half: 0.6,
    dmg: 46,
    ammo: 3,
    shot: { kind: 'slug', n: 1, spread: 0, speed: 30, range: 15, r: 0.42, pierce: true },
    word: 'ズドォン',
  }),
);
const CARD: ShotDef = { kind: 'card', n: 1, spread: 0, speed: 17, range: 8, r: 0.2, homing: 2 };
grow(
  'cards',
  ['l3', 'h4'],
  lt('双子星の札', TOSS, {
    step: 0,
    reach: 0,
    hits: 2,
    gap: 0.12,
    cancelAt: 0.3,
    total: 0.46,
    dmg: 7,
    shot: { ...CARD, n: 2, spread: 0.14 },
  }),
  end('五芒星', B, {
    ring: undefined,
    step: 0,
    reach: 0,
    half: 0.8,
    dmg: 9,
    shot: { ...CARD, n: 5, spread: 0.4, homing: 3 },
    word: 'シュババ',
  }),
  end('銀河円環', SWEEP, {
    spin: 1,
    ring: undefined,
    step: 0,
    reach: 0,
    half: P,
    dmg: 24,
    shot: { kind: 'bigcard', n: 3, spread: 0.7, speed: 12, range: 7, r: 0.55, pierce: true, back: true },
    word: 'バサァッ',
  }),
);
/** 派生能力「衝撃波」 */
export const WAVE: MoveDef = hv('衝撃波', SWEEP, {
  reach: 0,
  dmg: 0,
  knock: 5,
  stagger: 0.5,
  down: false,
  shot: { kind: 'gust', n: 1, spread: 0, speed: 15, range: 7.5, r: 0.8, pierce: true },
});

/** 溜めの威力の下限（最大を1として） */
export const CHARGE_MIN = 0.55;
/** 周りを回る星札 */
export const ORBIT = { n: 4, r: 1.7, dmg: 7, every: 0.45 };
/** 「月光の印」の速さ */
export const HASTE = 1.35;

export const THROW = { name: '巴投げ', dmg: 26, splash: 14, splashR: 2.4, time: 0.62, invuln: 0.9 };

/**
 * 追撃。技の後、縮む輪が重なった瞬間に押すと、体ごと宙を舞う一撃が割り込む。3回まで続く。
 * [1つ目, 2つ目, 3つ目] の名前と、重ねる腕の動き（脚の武器は動きそのもの）
 */
const CHASE: Record<StyleId, [names: [string, string, string], arms: MoveDef['clip'][], shot?: ShotDef]> = {
  fists: [
    ['飛燕裏拳', '落日天墜拳', '覇空昇竜陣'],
    [HOOK, OVER, HOOK],
  ],
  legs: [
    ['飛燕旋脚', '月輪踵落とし', '蒼天翔破脚'],
    [FLY, OVERTOP, FLIP],
  ],
  psy: [['残影波動', '天地反転', '虚空連星'], [CAST, PUSH, CAST], STYLES.psy.moves.l2.shot],
  umbrella: [
    ['飛竜旋尾', '天空落竜', '蒼竜乱舞'],
    [SWEEP, DROP, RISE],
  ],
  rulers: [
    ['双影旋舞', '月下反転斬', '朧月無尽'],
    [SWEEP, SLAM, BACK],
  ],
  harisen: [
    ['黒翼旋斬', '奈落反転斬', '終焉の弧月'],
    [SWEEP, OVER, RISE],
  ],
  hammer: [
    ['嵐斧旋回', '天翻地裂', '巨神の凱歌'],
    [CLEAVE, OVER, SLAM],
  ],
  stapler: [['側転連射', '天地逆撃ち', '零距離雷霆'], [FIRE, FIRE, FIRE], STYLES.stapler.moves.l3.shot],
  cards: [['流星側転', '逆位置の星', '星天円舞'], [TOSS, TOSS, A], STYLES.cards.moves.l3.shot],
  bulky: [
    ['回転ぶん殴り', '宙返り落とし', '大車輪'],
    [SWEEP, OVER, SLAM],
  ],
  bat: [
    ['回転はたき', '宙返り面', '大旋風打ち'],
    [B, DROP, BACK],
  ],
};
export const CHASES = ['j1', 'j2', 'j3'] as const;
for (const [id, [names, arms, shot]] of Object.entries(CHASE) as [StyleId, (typeof CHASE)[StyleId]][]) {
  const far = !!shot,
    bodies = [far ? WHEEL : WHIRL, SOMER, far ? FLIP : TWIST];
  names.forEach((name, i) => {
    const last = i === 2;
    STYLES[id].moves[CHASES[i]] = hv(name, arms[i], {
      ...ACRO,
      body: id === 'legs' ? undefined : bodies[i],
      hop: [0.25, 0.6, 0.5][i],
      hits: far ? 3 : undefined,
      gap: far ? 0.07 : undefined,
      dmg: [16, 22, 34][i] / (far ? 3 : 1),
      reach: far ? 0 : 2.7,
      half: i === 1 ? 1.6 : P,
      step: far ? 1.5 : 5,
      knock: last ? 15 : 4,
      stagger: 1,
      down: last,
      ring: last ? 3 : undefined,
      shot: shot && { ...shot, homing: Math.max(shot.homing ?? 0, 3) },
    });
  });
}

const CALL: Record<Key, string> = { l: '弱', h: '強', s: '技', d: '回避', c: '長押し強', m: '魔法' };
/** 技表。つながりをたどって [押す順, 技の名前] を作る */
export function comboList(id: StyleId, has: (n: NodeId) => boolean = () => true): [string, string][] {
  const s = STYLES[id],
    M = s.moves,
    out: [string, string][] = [],
    ok = (k?: string) => (k && (!M[k].need || has(M[k].need)) ? k : undefined),
    line = (from: string, key: 'l' | 'h') => {
      const L: string[] = [];
      for (let k: string | undefined = from; k && !L.includes(k); k = ok(M[k][key])) L.push(k);
      return L;
    },
    main = line(s.start.l, 'l'),
    hs = line(s.start.h, 'h');
  const press = (n: number) => (n > 4 ? `${CALL.l}×${n}` : Array(n).fill(CALL.l).join('→'));
  out.push([press(main.length), M[main[main.length - 1]].name]);
  main.forEach((k, i) => {
    const h = ok(M[k].h);
    if (h) out.push([`${press(i + 1)}→${CALL.h}`, M[h].name]);
  });
  out.push(
    [hs.length > 4 ? `${CALL.h}×${hs.length}` : hs.map(() => CALL.h).join('→'), M[hs[hs.length - 1]].name],
    [CALL.c, M[s.start.c].name],
    [`${CALL.d}→${CALL.l}`, M[s.start.d].name],
    [CALL.s, s.skill.name],
    ['輪が重なる瞬間に弱', CHASES.map((k) => M[k].name).join('→')],
  );
  return out;
}
