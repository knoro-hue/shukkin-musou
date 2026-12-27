/**
 * 技を組み立てる「ひと振り」。どれも実際の人の動きで、元の速さに近いまま再生する。
 * 時刻は素材の中の秒。pre は当たる何秒前から始めるか、post は当たってから次の振りへ移るまで。
 */
export interface Swing {
  clip: string;
  hit: number;
  pre: number;
  post: number;
  /** 再生の速さ。1 が元の速さ */ rate: number;
  /** 宙を舞う動き。足を床に付けず、元の高さを使う */ air?: boolean;
  /** 突き。武器を腕の延長に握る */ thrust?: boolean;
  /** 蹴り。軌跡を足から出す */ foot?: boolean;
  /** 左の手足を使う */ left?: boolean;
  /** 大きく踏み込む・跳びかかる */ leap?: boolean;
  /** 光の軌跡の傾き。0 が水平、1.57 が縦 */ tilt: number;
  /** 飛び道具。光が届くまでの秒数を足す */ shot?: boolean;
  /** 深く踏み込む動き。脚を伸ばさず、元の沈み込みのまま見せる */ deep?: boolean;
  /** 腰と脚と胴に使う動き。元の動きが棒立ちで腰を引いているものは、深く踏み込む動きに差し替え、腕だけを使う */
  body?: 'heavy' | 'slashA' | 'slashB' | 'palm';
}
const s = (clip: string, hit: number, pre: number, post: number, o: Partial<Swing> = {}): Swing => ({
    clip,
    hit,
    pre,
    post,
    rate: 1.12,
    tilt: 0,
    ...o,
  }),
  acro = { air: true, rate: 1.05 } as const;

export const SWINGS = {
  // 剣・大剣・斧：両手で振る。cross は肩に担いで踏み込み、斜めに斬り下ろす袈裟斬り
  down: s('cutDown', 0.77, 0.52, 0.3, { tilt: 1.35, body: 'slashB' }),
  back: s('cutBack', 0.8, 0.5, 0.28, { tilt: -0.55, body: 'slashA' }),
  cross: s('heavy', 0.433, 0.4, 0.34, { rate: 1.05, tilt: 0.75, deep: true }),
  flat: s('cutFlat', 0.9, 0.5, 0.26, { tilt: 0.08, body: 'slashA' }),
  sweepA: s('sweepA', 0.7, 0.46, 0.26, { tilt: 0.3, body: 'slashB' }),
  sweepB: s('sweepB', 0.9, 0.5, 0.28, { tilt: -0.3, body: 'slashA' }),
  low: s('sweepLow', 1.04, 0.52, 0.28, { tilt: 0.15, body: 'slashB' }),
  big: s('sweepBig', 1.08, 0.62, 0.42, { tilt: -0.2, body: 'slashA' }),
  // 片手の剣・双剣
  slashA: s('slashA', 0.233, 0.23, 0.17, { rate: 0.9, tilt: 0.5, deep: true }),
  slashB: s('slashB', 0.233, 0.23, 0.2, { rate: 0.9, tilt: -0.5, deep: true }),
  rise: s('slashC', 0.18, 0.18, 0.28, { rate: 0.75, tilt: -1.2, deep: true }),
  heavy: s('heavy', 0.433, 0.4, 0.34, { tilt: 1.3, deep: true }),
  // 突き
  stab: s('stab', 0.7, 0.46, 0.26, { thrust: true, body: 'palm' }),
  stabB: s('stabB', 0.52, 0.42, 0.24, { thrust: true, body: 'palm' }),
  stabDeep: s('stabDeep', 1.08, 0.58, 0.4, { thrust: true, leap: true, body: 'palm' }),
  // 拳
  straight: s('straight', 0.53, 0.38, 0.2, { rate: 1.2 }),
  punch: s('punch', 0.62, 0.42, 0.22, { rate: 1.2, body: 'heavy' }),
  body: s('body', 0.52, 0.38, 0.2, { rate: 1.2 }),
  upper: s('upper', 0.55, 0.4, 0.3, { tilt: -1.3, body: 'heavy' }),
  lead: s('lead', 0.32, 0.28, 0.18, { left: true, rate: 1.15 }),
  lunge: s('lunge', 0.62, 0.46, 0.28, { leap: true, body: 'heavy' }),
  chopL: s('chopL', 0.36, 0.32, 0.2, { left: true, tilt: 0.9 }),
  palm: s('palm', 0.52, 0.44, 0.36, { leap: true, deep: true }),
  dive: s('dive', 0.49, 0.44, 0.44, { leap: true, tilt: 1.2 }),
  // 蹴り
  front: s('kickFront', 0.42, 0.36, 0.26, { foot: true, tilt: 1.3 }),
  round: s('kickRound', 0.42, 0.36, 0.26, { foot: true }),
  side: s('kickSide', 0.42, 0.36, 0.26, { foot: true, left: true }),
  kick: s('kick', 0.42, 0.36, 0.26, { foot: true, tilt: 0.4 }),
  // 体操と演武：宙返り、側宙、旋回、飛び蹴り
  flip: s('kickFlip', 0.29, 0.27, 0.5, { ...acro, foot: true, tilt: -1.4 }),
  somer: s('flipSide', 0.45, 0.42, 0.42, { ...acro, foot: true, tilt: 1.4, leap: true }),
  over: s('kickOver', 0.37, 0.35, 0.44, { ...acro, foot: true, tilt: 1.4 }),
  wheel: s('wheel', 0.52, 0.48, 0.42, { ...acro, foot: true, tilt: 1.2 }),
  fly: s('kickFly', 0.73, 0.62, 0.38, { ...acro, foot: true, left: true, leap: true }),
  whirl: s('kickSpin', 0.4, 0.36, 0.34, { ...acro, foot: true }),
  twist: s('twist', 0.5, 0.46, 0.46, { ...acro, foot: true, tilt: 0.4 }),
  scythe: s('kickSweep', 0.5, 0.46, 0.42, { ...acro, foot: true, tilt: 0.1 }),
  butterfly: s('butterfly', 0.78, 0.66, 0.6, { ...acro, foot: true, tilt: 0.3 }),
  flyKick: s('flyKick', 0.58, 0.54, 0.42, { ...acro, foot: true, leap: true }),
  tornado: s('tornado', 0.85, 0.76, 0.5, { ...acro, foot: true, leap: true }),
  crescent: s('crescent', 0.68, 0.56, 0.36, { ...acro, foot: true, tilt: 0.8 }),
  // 銃・手裏剣・両手の光
  fire: s('gunShot', 0.05, 0.05, 0.3, { rate: 0.7, shot: true }),
  toss: s('throw', 0.4, 0.34, 0.24, { shot: true, tilt: 0.3 }),
  push: s('push', 0.12, 0.12, 0.34, { rate: 0.4, shot: true }),
  // 弓。左肩を前に出す動きで、引く間と放つ瞬間の腕は config/rites.ts の形で決める
  loose: s('lead', 0.32, 0.28, 0.18, { left: true, shot: true, rate: 0.52 }),
  // 術。腕は config/rites.ts の形で決める。片手の術は踏み込まず、立ったまま左手で放つ。大魔法だけ深く踏み込む
  invoke: s('lead', 0.32, 0.28, 0.18, { left: true, shot: true, rate: 0.52 }),
  invokeBoth: s('palm', 0.52, 0.44, 0.36, { rate: 0.85, shot: true, deep: true }),
} satisfies Record<string, Swing>;
export type SwingId = keyof typeof SWINGS;

/** 「技の中の1撃」の指定。~ を付けると左右を入れ替え、+ の後ろは腕だけ重ねる動き */
export type SwingRef = SwingId | `${SwingId}~` | `${SwingId}+${SwingId}` | `${SwingId}+${SwingId}~`;
export interface Blade {
  s: Swing;
  /** 左右を入れ替える */ flip: boolean;
  /** 宙返りなどの間、腕だけ別の技を重ねる */ arms: Swing | null;
}
const SLOW = { heavy: 1.1, slashA: 0.62, slashB: 0.62, palm: 1.05 };
export const bladeOf = (ref: SwingRef): Blade => {
  const flip = ref.endsWith('~'),
    [a, b] = ref.replace('~', '').split('+') as SwingId[],
    own: Swing = SWINGS[a],
    base: Swing = own.body ? SWINGS[own.body] : own,
    arms = b ? SWINGS[b] : own.body ? own : null,
    // 片手剣の速い踏み込みは、両手で振る重さに合わせて遅くする
    q: Swing = own.body ? { ...base, rate: Math.min(base.rate, SLOW[own.body]), leap: own.leap } : base;
  // 腕を重ねたときは、軌跡も飛び道具かどうかも、腕の技に従う
  return {
    s: arms
      ? {
          ...q,
          foot: false,
          left: (arms as Swing).left,
          thrust: (arms as Swing).thrust,
          shot: (arms as Swing).shot,
          tilt: arms.tilt,
        }
      : q,
    flip,
    arms,
  };
};
/** ひと振りの緩急。ゆっくり引きつけ、ほとんど止まってから振り抜き、余韻を残す */
export const PACE = {
  /** 元の動きに対する、ひと振りの長さ */ long: 1.5,
  /** 引きつけのうち、振り抜きに使う割合 */ whip: 0.5,
  /** 振り抜きの速さ（元の動きに対する倍率） */ speed: 0.85,
  /** 当たった後の減速の強さ。大きいほど、はじめ速く後で止まる */ settle: 1.4,
};
/** 1撃の5つの段階。溜め → 振り抜き → 当たり（時間が止まる） → 余韻 → 構え直し */
export type Phase5 = 'ANTICIPATION' | 'STRIKE' | 'IMPACT' | 'FOLLOW_THROUGH' | 'RECOVERY';
export const PHASES = {
  /** 当たりとみなす長さ（止め絵の前後で、体の時計が進む分） */ impact: 0.034,
  /** 当たった後のうち、余韻に使う割合。残りが構え直し */ follow: 0.55,
  /** 余韻に入ってから、刃の軌跡を残す秒数 */ trail: 0.07,
};
/** t は当たる瞬間を 0 とした秒、whip は振り抜きの秒数、tail は当たった後の秒数 */
export const phaseOf = (t: number, whip: number, tail: number): Phase5 =>
  t < -whip
    ? 'ANTICIPATION'
    : t < 0
      ? 'STRIKE'
      : t < PHASES.impact
        ? 'IMPACT'
        : t < tail * PHASES.follow
          ? 'FOLLOW_THROUGH'
          : 'RECOVERY';
/** 引きつけの読み方。remain は当たるまでの秒、lead は引きつけ全体の秒。返すのは素材の秒（当たる瞬間が 0） */
export const windup = (b: Blade, remain: number, lead: number, quick = 1) => {
  const cut = b.s.pre * PACE.whip,
    whip = Math.min(cut / (b.s.rate * quick * PACE.speed), lead * 0.6);
  if (remain <= whip) return (-cut * remain) / whip;
  const k = Math.min(1, (remain - whip) / Math.max(0.001, lead - whip));
  return -cut - (b.s.pre - cut) * k ** 1.8;
};
/** 始まりから当たるまでと、当たってから次へ移るまでの秒数。quick は技の速さの倍率 */
export const timeOf = (b: Blade, quick = 1) => {
  const r = b.s.rate * quick,
    lead = (b.s.pre / r) * PACE.long,
    tail = (b.s.post / r) * PACE.long;
  return {
    lead,
    tail,
    /** 振り抜きにかかる秒 */ whip: (b.s.pre * PACE.whip) / (r * PACE.speed),
    /** 当たる瞬間からの秒を、素材の秒にする */
    read: (t: number) =>
      t < 0
        ? windup(b, -t, lead, quick)
        : t < tail
          ? b.s.post * (1 - (1 - t / tail) ** PACE.settle)
          : b.s.post + (t - tail) * r * 0.25,
  };
};
