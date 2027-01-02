/** 365日の勤務の数値。1週間に1度、月曜に出勤し、その晩を過ごすと次の週になる。[下限, 上限] は毎回この間で決まる。給料は月給（円）、評価は 0〜100 */
export const LIFE = {
  days: 365,
  startPay: 250_000,
  startMoney: 50_000,
  startRating: 50,
  /** 月給をこの日数（ひと月の平日）で割った額の、1週間ぶんを、出勤した日の退勤時に受け取る */ payDays: 21,
  workDays: 5,
  startMin: 8 * 60,
  workMin: 9 * 60,
  endMin: 18 * 60,
  overtimeMin: 21 * 60,
  /** 仕事の時刻。1日1件 */
  slots: [10 * 60],
  /** 歩いている間、実時間1秒で進むゲーム内の分 */
  minPerSec: 0.15,
  overtimeRate: 0.35,
  /** 残業代の割り増しと、1日の勤務時間 */ overtimePay: 1.25,
  dayHours: 8,
  /** 殴ったのに見直される確率、断っても許される確率 */
  punchLuck: 0.12,
  refuseLuck: 0.2,
};
/** 仕事がうまくいくと上がる能力。机の仕事は知力、お使いは体力、会議は器用さ */
export const JOB_GROW = { desk: 'int', errand: 'vit', meeting: 'dex' } as const;
export const JOB_GAIN: Partial<Record<Outcome, number>> = { great: 3, ok: 2 };
export type Outcome =
  | 'great'
  | 'ok'
  | 'fail'
  | 'refuse'
  | 'punch'
  | 'lucky'
  | 'forgiven'
  | 'mate'
  | 'late'
  | 'overtime'
  | 'payback'
  | 'freed'
  | 'hanko'
  | 'zero'
  | 'dunned';
/** 結果ごとの増減。プラスは小さく出にくく、マイナスは大きい */
export const DELTA: Record<Outcome, { pay: [number, number]; rating: [number, number]; label: string }> = {
  great: { pay: [15_000, 40_000], rating: [8, 15], label: '大成功！' },
  ok: { pay: [3_000, 8_000], rating: [2, 4], label: '成功' },
  fail: { pay: [-60_000, -20_000], rating: [-18, -8], label: '失敗…' },
  refuse: { pay: [-15_000, -5_000], rating: [-8, -4], label: '断った' },
  forgiven: { pay: [0, 0], rating: [0, 0], label: '断った（おとがめなし）' },
  punch: { pay: [-20_000, -5_000], rating: [-20, -8], label: '上司を殴った' },
  lucky: { pay: [2_000, 6_000], rating: [3, 6], label: '殴ったら見直された' },
  mate: { pay: [-8_000, -8_000], rating: [-5, -5], label: '同僚を殴った' },
  late: { pay: [-10_000, -10_000], rating: [-6, -6], label: '遅刻' },
  // 残業は、しても評価にも月給にも響かない。断ると必ず戦いになり、勝てば評価が上がる。した分は残業代だけを払う（overtimeYen）
  overtime: { pay: [0, 0], rating: [0, 0], label: '残業した' },
  // 下げられた評価を、殴り倒して取り消させた。下がった分が戻り、さらにこれだけ上がる
  payback: { pay: [2_000, 6_000], rating: [5, 9], label: '評価をくつがえした' },
  freed: { pay: [0, 0], rating: [3, 6], label: '残業ごと殴り倒した' },
  hanko: { pay: [30_000, 50_000], rating: [15, 20], label: '直談判に勝った' },
  zero: { pay: [-30_000, -30_000], rating: [10, 10], label: '始末書' },
  dunned: { pay: [0, 0], rating: [-6, -3], label: '会社に取り立ての電話' },
};
export const TITLES: [number, string][] = [
  [95, 'リーダー待遇'],
  [80, 'オフィサー'],
  [65, 'オフィサー候補'],
  [35, 'スタッフ'],
  [15, '要観察スタッフ'],
  [0, '窓際スタッフ'],
];
/** 仕事の集中ゲージ */
export const FOCUS = {
  rounds: 3,
  speed: [0.85, 1.1, 1.4],
  good: 0.24,
  perfect: 0.075,
  /** リミットが満タンのとき広がる幅 */ spirit: 0.14,
  greatAt: 5,
  okAt: 3,
};
