/**
 * 武器ごとの技とつながり。ここだけを変えれば、動き・威力・コンボ・技表の全てに反映される。
 * 時刻は秒、距離は m、角度は rad。
 */
import type { NodeId } from './arms';
export type Key = 'l' | 'h' | 's' | 'd' | 'c';
/** 主人公の飛び道具 */
export interface ShotDef {
  kind: 'staple' | 'nail' | 'card' | 'bigcard' | 'gust' | 'thing';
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

export type StyleId = 'fists' | 'umbrella' | 'rulers' | 'harisen' | 'hammer' | 'stapler' | 'cards' | 'bulky' | 'bat';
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
  RUSH: MoveDef['clip'] = ['sdash', 0.22, 0.62, 1.2],
  TACKLE: MoveDef['clip'] = ['dash', 0, 0.1, 0.9];
/** 足さばき：踏み込み・逆足・深い踏み込み・しゃがみ・跳躍 */
const F1: MoveDef['clip'] = A,
  F2: MoveDef['clip'] = B,
  DEEP: MoveDef['clip'] = ['slashC', 0.5, 0.665, 0.05],
  KNEEL: MoveDef['clip'] = ['hvCombo', 2.4, 2.75, 0.05],
  HOLD = (c: MoveDef['clip']): MoveDef['clip'] => [c[0], c[1], c[2], 0.12];
const FIRE: MoveDef['clip'] = ['gunShot', 0, 0.03, 1],
  TOSS: MoveDef['clip'] = ['throw', 0.18, 0.345, 0.8];

export const STYLES: Record<StyleId, Style> = {
  fists: {
    name: '素手',
    note: '手数で押す。どこでも戦える',
    stance: 'idle',
    range: 5,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('名刺ジャブ', CROSS, { hitAt: 0.08, cancelAt: 0.17, total: 0.34, reach: 1.7, dmg: 8, l: 'l2', h: 'h2' }),
      l2: lt('受付フック', JAB, { hitAt: 0.08, cancelAt: 0.17, total: 0.34, reach: 1.7, dmg: 8, l: 'l3', h: 'h3' }),
      l3: lt('前蹴り', KICK, {
        hitAt: 0.11,
        cancelAt: 0.24,
        total: 0.42,
        reach: 1.9,
        dmg: 10,
        knock: 3,
        l: 'l4',
        h: 'h4',
      }),
      l4: lt('鞄アッパー', HOOK, {
        hitAt: 0.13,
        cancelAt: 0.32,
        total: 0.52,
        reach: 1.9,
        dmg: 16,
        half: 1.3,
        knock: 9,
        stagger: 0.7,
        down: true,
        word: 'バキッ',
        h: 'h1',
      }),
      h1: hv('正拳', CROSS, { hitAt: 0.16, reach: 2, dmg: 24, half: 0.9, h: 'h2' }),
      h2: hv('ネクタイ払い', HOOK, {
        flip: true,
        hitAt: 0.14,
        reach: 2.1,
        half: 1.9,
        dmg: 20,
        down: false,
        l: 'l3',
        h: 'h3',
      }),
      h3: hv('回し蹴り', KICK, {
        spin: 1,
        hitAt: 0.2,
        total: 0.6,
        reach: 2.3,
        half: P,
        dmg: 24,
        knock: 11,
        word: 'ドガッ',
        h: 'h4',
      }),
      h4: hv('始業ドロップ', OVER, {
        hop: 0.9,
        hitAt: 0.26,
        cancelAt: 0.5,
        total: 0.72,
        reach: 2.6,
        half: 1.9,
        dmg: 34,
        knock: 11,
        ring: 2.4,
        word: 'ドゴォ',
      }),
      c: hv('溜め始業ドロップ', OVER, {
        hitAt: 0.14,
        reach: 2.6,
        half: 1.9,
        dmg: 48,
        knock: 12,
        ring: 3,
        word: 'ドゴォ',
      }),
      d: lt('滑り込み出勤', RUSH, {
        hitAt: 0.16,
        total: 0.46,
        reach: 2.1,
        dmg: 14,
        step: 4,
        knock: 6,
        l: 'l2',
        h: 'h3',
      }),
      s: hv('満員電車タックル', TACKLE, {
        hitAt: 0.12,
        hits: 3,
        gap: 0.11,
        total: 0.8,
        cancelAt: 0.55,
        dmg: 16,
        reach: 2,
        half: 1.2,
        step: 5,
        knock: 10,
        word: 'ギュウウ',
      }),
    },
    skill: { name: '満員電車タックル', note: '突進。盾も崩す', cd: 6, kind: 'move', move: 's' },
  },

  umbrella: {
    name: '置き傘',
    note: '長い突きと、受け流しの反撃',
    stance: 'sword',
    range: 5.4,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('傘突き', CROSS, { legs: HOLD(F1), thrust: true, reach: 2.7, half: 0.5, dmg: 9, l: 'l2', h: 'h2' }),
      l2: lt('払い', A, { hitAt: 0.1, reach: 2.4, half: 1.4, dmg: 9, l: 'l3', h: 'h3' }),
      l3: lt('返し', B, { hitAt: 0.1, reach: 2.4, half: 1.4, dmg: 10, l: 'l4', h: 'h4' }),
      l4: lt('にわか雨', CROSS, {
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
      h1: hv('唐傘割り', DROP, { reach: 2.7, half: 0.9, dmg: 27, word: 'バサッ', h: 'h3' }),
      h2: hv('かち上げ', RISE, { hitAt: 0.14, reach: 2.4, half: 1.1, dmg: 22, knock: 5, l: 'l3', h: 'h3' }),
      h3: hv('傘回し', SWEEP, {
        spin: 1,
        hitAt: 0.2,
        reach: 2.7,
        half: P,
        dmg: 24,
        knock: 10,
        word: 'ブオン',
        h: 'h4',
      }),
      h4: hv('集中豪雨', CROSS, {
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
      c: hv('一閃・直帰', CROSS, {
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
      d: lt('雨宿り突き', CROSS, {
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
      s: hv('雨返し', SWEEP, {
        spin: 1,
        hitAt: 0.1,
        total: 0.6,
        reach: 3.2,
        half: P,
        dmg: 40,
        knock: 13,
        ring: 3,
        word: '返ッ',
      }),
    },
    skill: { name: '開傘の構え', note: '傘を開いて受け、強く打ち返す', cd: 5, kind: 'guard', move: 's', time: 0.75 },
  },

  rulers: {
    name: '鋼尺二刀',
    note: '両手の連撃。短いが止まらない',
    stance: 'dual',
    range: 5,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('右寸', A, { hitAt: 0.07, cancelAt: 0.14, total: 0.32, dmg: 6, reach: 1.9, l: 'l2', h: 'h2' }),
      l2: lt('左寸', A, { flip: true, hitAt: 0.07, cancelAt: 0.14, total: 0.32, dmg: 6, reach: 1.9, l: 'l3', h: 'h3' }),
      l3: lt('右返し', B, { hitAt: 0.07, cancelAt: 0.14, total: 0.32, dmg: 7, reach: 1.9, l: 'l4', h: 'h4' }),
      l4: lt('左返し', B, {
        flip: true,
        hitAt: 0.07,
        cancelAt: 0.15,
        total: 0.32,
        dmg: 7,
        reach: 1.9,
        l: 'l5',
        h: 'h4',
      }),
      l5: lt('円周率', SWEEP, {
        spin: 1,
        hits: 2,
        gap: 0.09,
        hitAt: 0.1,
        cancelAt: 0.34,
        total: 0.5,
        dmg: 9,
        reach: 2.2,
        half: P,
        knock: 7,
        stagger: 0.7,
        down: true,
        word: 'シャキン',
        h: 'h1',
      }),
      h1: hv('十文字', BACK, { hits: 2, gap: 0.08, hitAt: 0.13, total: 0.54, dmg: 12, reach: 2.2, h: 'h2' }),
      h2: hv('踏み込み採寸', BACK, {
        legs: RUSH,
        hitAt: 0.13,
        total: 0.5,
        dmg: 19,
        reach: 2.2,
        step: 4,
        down: false,
        l: 'l3',
        h: 'h3',
      }),
      h3: hv('二回転採寸', SWEEP, {
        spin: 2,
        hits: 4,
        gap: 0.1,
        hitAt: 0.12,
        cancelAt: 0.55,
        total: 0.7,
        dmg: 8,
        reach: 2.4,
        half: P,
        knock: 6,
        word: 'ギュン',
        h: 'h4',
      }),
      h4: hv('裁断', SLAM, { hop: 0.7, hitAt: 0.2, total: 0.66, dmg: 30, reach: 2.4, half: 1.2, word: 'ザンッ' }),
      c: hv('全品検査', BACK, {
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
      d: lt('すれ違い採寸', SWEEP, {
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
    skill: { name: '納期モード', note: 'しばらく攻撃が速くなる', cd: 16, kind: 'haste', time: 7 },
  },

  harisen: {
    name: '特大ハリセン',
    note: '広い範囲をまとめて吹き飛ばす',
    stance: 'sword',
    range: 5.2,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('ツッコミ', A, {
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
      l2: lt('裏ツッコミ', B, {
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
      l3: lt('頭スパーン', OVER, {
        hitAt: 0.16,
        cancelAt: 0.36,
        total: 0.56,
        dmg: 20,
        reach: 2.4,
        half: 1.1,
        knock: 7,
        stagger: 0.9,
        down: true,
        word: 'スパーン',
        h: 'h1',
      }),
      h1: hv('フルスイング', CHOP, {
        hitAt: 0.22,
        total: 0.68,
        dmg: 30,
        reach: 2.6,
        half: 1.5,
        knock: 16,
        word: 'スパーン',
        h: 'h3',
      }),
      h2: hv('あおぎ上げ', RISE, { hitAt: 0.15, dmg: 24, reach: 2.4, half: 1.4, knock: 6, l: 'l3', h: 'h3' }),
      h3: hv('大回転ツッコミ', SWEEP, {
        spin: 2,
        hits: 2,
        gap: 0.16,
        hitAt: 0.18,
        total: 0.72,
        cancelAt: 0.5,
        dmg: 15,
        reach: 2.8,
        half: P,
        knock: 13,
        word: 'スパパーン',
      }),
      c: hv('渾身のツッコミ', CHOP, {
        hitAt: 0.16,
        dmg: 52,
        reach: 3,
        half: 1.7,
        knock: 22,
        ring: 3,
        word: 'ズパァン',
      }),
      d: lt('走りツッコミ', B, {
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
      s: hv('突風', CHOP, {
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
    skill: { name: '突風', note: '風で敵と書類をまとめて飛ばす', cd: 7, kind: 'move', move: 's' },
  },

  hammer: {
    name: '業務用ピコピコハンマー',
    note: '遅いが重い。溜めるほど強い',
    stance: 'sword',
    range: 5.2,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('横ピコ', A, {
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
      l2: lt('逆ピコ', B, {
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
      l3: lt('縦ピコ', CHOP, {
        hitAt: 0.26,
        cancelAt: 0.48,
        total: 0.72,
        dmg: 32,
        reach: 2.5,
        half: 1.1,
        knock: 10,
        stagger: 1,
        down: true,
        word: 'ピコォン',
        h: 'h4',
      }),
      h1: hv('振り下ろし', OVER, {
        hitAt: 0.3,
        cancelAt: 0.56,
        total: 0.82,
        dmg: 40,
        reach: 2.7,
        half: 1.1,
        ring: 1.8,
        word: 'ピコォン',
        h: 'h2',
      }),
      h2: hv('大薙ぎ', SWEEP, {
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
      h3: hv('戻し薙ぎ', CLEAVE, {
        spin: 1,
        hitAt: 0.28,
        cancelAt: 0.54,
        total: 0.8,
        dmg: 36,
        reach: 2.9,
        half: P,
        knock: 14,
        word: 'ブオン',
        h: 'h4',
      }),
      h4: hv('決裁', SLAM, {
        hop: 1.1,
        hitAt: 0.38,
        cancelAt: 0.7,
        total: 0.98,
        dmg: 58,
        reach: 3,
        half: 2,
        knock: 12,
        ring: 3.4,
        word: 'ズドォン',
      }),
      c: hv('特大決裁', OVER, {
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
      d: lt('転がりピコ', BACK, {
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
      s: hv('天井叩き', SLAM, {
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
    skill: { name: '天井叩き', note: '高く跳び、周りをまとめて叩く', cd: 9, kind: 'move', move: 's' },
  },

  stapler: {
    name: 'ホチキス銃',
    note: '遠くから撃つ。弾切れに注意',
    stance: 'gun',
    range: 12,
    mag: { size: 14, reload: 1.05 },
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('単発留め', FIRE, {
        kick: 0.7,
        legs: HOLD(F1),
        hitAt: 0.04,
        cancelAt: 0.13,
        total: 0.3,
        step: 0,
        reach: 0,
        dmg: 8,
        ammo: 1,
        shot: { kind: 'staple', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        l: 'l2',
        h: 'h2',
      }),
      l2: lt('二つ目', FIRE, {
        kick: 0.8,
        legs: HOLD(F2),
        hitAt: 0.04,
        cancelAt: 0.13,
        total: 0.3,
        step: 0,
        reach: 0,
        dmg: 8,
        ammo: 1,
        shot: { kind: 'staple', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        l: 'l3',
        h: 'h3',
      }),
      l3: lt('三点留め', FIRE, {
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
        shot: { kind: 'staple', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        h: 'h4',
      }),
      h1: hv('太針', FIRE, {
        kick: 2,
        legs: DEEP,
        hitAt: 0.16,
        total: 0.6,
        step: 0,
        reach: 0,
        dmg: 28,
        ammo: 2,
        shot: { kind: 'nail', n: 1, spread: 0, speed: 24, range: 13, r: 0.3 },
        word: 'バチン',
        h: 'h2',
      }),
      h2: hv('後退撃ち', FIRE, {
        kick: 1.4,
        hop: 0.45,
        legs: HOLD(F2),
        hitAt: 0.12,
        total: 0.52,
        step: -3.2,
        reach: 0,
        dmg: 20,
        down: false,
        ammo: 2,
        shot: { kind: 'nail', n: 1, spread: 0, speed: 24, range: 13, r: 0.3 },
        l: 'l2',
        h: 'h3',
      }),
      h3: hv('台尻ふり抜き', HOOK, {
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
      h4: hv('扇留め', FIRE, {
        kick: 1.8,
        spin: 1,
        legs: HOLD(F2),
        hitAt: 0.14,
        total: 0.6,
        step: 0,
        reach: 0,
        dmg: 12,
        knock: 6,
        ammo: 4,
        shot: { kind: 'staple', n: 7, spread: 0.55, speed: 24, range: 8, r: 0.18 },
        word: 'ババッ',
      }),
      c: hv('貫通ロング針', FIRE, {
        kick: 2.8,
        legs: KNEEL,
        hitAt: 0.1,
        total: 0.66,
        step: -0.8,
        reach: 0,
        dmg: 56,
        knock: 12,
        ammo: 4,
        shot: { kind: 'nail', n: 1, spread: 0, speed: 34, range: 16, r: 0.5, pierce: true },
        word: 'ズドン',
      }),
      d: lt('転がり撃ち', FIRE, {
        kick: 1,
        legs: KNEEL,
        hitAt: 0.05,
        hits: 2,
        gap: 0.08,
        cancelAt: 0.22,
        total: 0.36,
        step: 0,
        reach: 0,
        dmg: 9,
        ammo: 2,
        shot: { kind: 'staple', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 },
        l: 'l2',
        h: 'h4',
      }),
      s: hv('全部署一斉留め', FIRE, {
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
        shot: { kind: 'staple', n: 6, spread: P, speed: 20, range: 8, r: 0.2 },
        word: 'ババババ',
      }),
    },
    skill: { name: '全部署一斉留め', note: '回りながら全方向へ撃つ', cd: 9, kind: 'move', move: 's' },
  },

  cards: {
    name: '名刺手裏剣',
    note: '弾切れなし。中距離で曲がる',
    stance: 'idle',
    range: 9,
    start: { l: 'l1', h: 'h1', c: 'c', d: 'd' },
    moves: {
      l1: lt('一枚投げ', TOSS, {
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
      l2: lt('逆手投げ', B, {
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
      l3: lt('三枚投げ', A, {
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
      h1: hv('特大名刺', TOSS, {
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
      h2: hv('名刺斬り', SWEEP, {
        hitAt: 0.15,
        total: 0.54,
        reach: 2.2,
        half: 1.7,
        dmg: 24,
        knock: 12,
        word: 'シュパッ',
        l: 'l2',
        h: 'h3',
      }),
      h3: hv('飛び退き配り', A, {
        hitAt: 0.13,
        total: 0.56,
        step: -3.4,
        reach: 0,
        dmg: 9,
        down: false,
        shot: { kind: 'card', n: 5, spread: 0.5, speed: 17, range: 8, r: 0.2, homing: 1 },
        h: 'h4',
      }),
      h4: hv('名刺大放出', RISE, {
        hitAt: 0.16,
        hits: 2,
        gap: 0.14,
        total: 0.7,
        cancelAt: 0.5,
        step: 0,
        reach: 0,
        dmg: 9,
        shot: { kind: 'card', n: 6, spread: 0.6, speed: 18, range: 8, r: 0.2, homing: 1 },
        word: 'バサァ',
      }),
      c: hv('取締役の名刺', TOSS, {
        hitAt: 0.12,
        total: 0.66,
        step: 0,
        reach: 0,
        dmg: 30,
        knock: 10,
        shot: { kind: 'bigcard', n: 3, spread: 0.45, speed: 15, range: 9, r: 0.6, pierce: true, back: true },
        word: 'ギュルル',
      }),
      d: lt('すれ違い名刺', A, {
        hitAt: 0.08,
        total: 0.4,
        step: 0,
        reach: 0,
        dmg: 8,
        shot: { kind: 'card', n: 3, spread: 0.35, speed: 18, range: 8, r: 0.2, homing: 2 },
        l: 'l2',
        h: 'h3',
      }),
    },
    skill: { name: '名刺交換の陣', note: '名刺が周りを回り、近づく敵を切る', cd: 12, kind: 'orbit', time: 6 },
  },

  // --- その場で拾う物 ---
  bulky: {
    name: '大きな備品',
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
      c: hv('備品クラッシュ', SLAM, {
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
    name: '手頃な備品',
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
      h1: hv('場外狙い', CHOP, { hitAt: 0.2, dmg: 32, knock: 16, word: 'カキーン' }),
      h2: hv('足払い', BACK, { hitAt: 0.15, dmg: 24, half: 1.8, l: 'l3', h: 'h1' }),
      c: hv('満塁スイング', CHOP, { hitAt: 0.16, dmg: 54, reach: 2.7, knock: 20, ring: 2.4, word: 'カキーン' }),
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
  lt('書類の束連打', CROSS, { hits: 4, gap: 0.08, cancelAt: 0.38, total: 0.54, reach: 1.9, dmg: 6, knock: 3 }),
  end('昇竜出社', HOOK, { hop: 1.1, spin: 1, reach: 2.3, dmg: 36, word: 'ズガァン' }),
  end('終電落とし', OVER, { hop: 1.3, hitAt: 0.28, reach: 2.9, dmg: 50, ring: 3.4, word: 'ドゴォォ' }),
);
grow(
  'umbrella',
  ['l4', 'h4'],
  lt('水たまり払い', SWEEP, {
    spin: 1,
    hitAt: 0.13,
    cancelAt: 0.3,
    total: 0.48,
    reach: 2.8,
    half: P,
    dmg: 17,
    knock: 4,
  }),
  end('雷雨貫き', CROSS, {
    legs: DEEP,
    thrust: true,
    hitAt: 0.15,
    step: 4.4,
    reach: 3.3,
    half: 0.7,
    dmg: 42,
    word: 'ズバァン',
  }),
  end('傘の大輪', SWEEP, {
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
  lt('平行線', B, {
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
  end('黄金比', SWEEP, {
    spin: 2,
    hits: 2,
    gap: 0.13,
    cancelAt: 0.52,
    reach: 2.8,
    half: P,
    dmg: 20,
    word: 'シャキィン',
  }),
  end('一刀両断・図面', DROP, { hop: 0.8, hitAt: 0.24, reach: 2.9, dmg: 48, word: 'ザンッ' }),
);
grow(
  'harisen',
  ['l3', 'h3'],
  lt('往復ツッコミ', B, {
    hits: 4,
    gap: 0.09,
    cancelAt: 0.42,
    total: 0.58,
    reach: 2.3,
    half: 1.3,
    dmg: 7,
    knock: 3,
    word: 'パパパン',
  }),
  end('もうええわ', CHOP, { hitAt: 0.2, reach: 2.8, dmg: 44, knock: 20, word: 'スパァァン' }),
  end('総ツッコミ', OVER, { hop: 1, hitAt: 0.27, reach: 3, dmg: 52, ring: 3.2, word: 'ドッカーン' }),
);
grow(
  'hammer',
  ['l3', 'h4'],
  lt('連打ピコ', OVER, {
    hits: 3,
    gap: 0.13,
    hitAt: 0.13,
    cancelAt: 0.46,
    total: 0.64,
    reach: 2.6,
    half: 1.3,
    dmg: 14,
    knock: 4,
    word: 'ピコピコ',
  }),
  end('ピコ昇天', RISE, { hop: 0.7, hitAt: 0.2, reach: 2.9, dmg: 56, knock: 16, word: 'ピコォン' }),
  end('満場一致', SWEEP, {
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
const PIN: ShotDef = { kind: 'staple', n: 1, spread: 0, speed: 26, range: 12, r: 0.14 };
grow(
  'stapler',
  ['l3', 'h4'],
  lt('五点留め', FIRE, {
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
  end('一括製本', FIRE, {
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
  end('貫通ファイル', FIRE, {
    kick: 2.6,
    legs: DEEP,
    ring: undefined,
    step: -1.4,
    reach: 0,
    half: 0.6,
    dmg: 46,
    ammo: 3,
    shot: { kind: 'nail', n: 1, spread: 0, speed: 30, range: 15, r: 0.42, pierce: true },
    word: 'ズドォン',
  }),
);
const CARD: ShotDef = { kind: 'card', n: 1, spread: 0, speed: 17, range: 8, r: 0.2, homing: 2 };
grow(
  'cards',
  ['l3', 'h4'],
  lt('両手投げ', TOSS, {
    step: 0,
    reach: 0,
    hits: 2,
    gap: 0.12,
    cancelAt: 0.3,
    total: 0.46,
    dmg: 7,
    shot: { ...CARD, n: 2, spread: 0.14 },
  }),
  end('五枚扇', B, {
    ring: undefined,
    step: 0,
    reach: 0,
    half: 0.8,
    dmg: 9,
    shot: { ...CARD, n: 5, spread: 0.4, homing: 3 },
    word: 'シュババ',
  }),
  end('ご挨拶回り', SWEEP, {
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
/** 周りを回る名刺 */
export const ORBIT = { n: 4, r: 1.7, dmg: 7, every: 0.45 };
/** 納期モードの速さ */
export const HASTE = 1.35;

export const THROW = { name: '巴投げ', dmg: 26, splash: 14, splashR: 2.4, time: 0.62, invuln: 0.9 };

const CALL: Record<Key, string> = { l: '弱', h: '強', s: '技', d: '回避', c: '長押し強' };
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
  );
  return out;
}
