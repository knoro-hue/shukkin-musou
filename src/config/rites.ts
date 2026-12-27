/**
 * 武器の握りではなく、両手の形で決まる動き。弓を引く手と、魔導書の術。
 *   弓：弓を下げた構え → 弦に手を掛ける → 頬まで引く → 放つ
 * 術は、ここにある形だけを順に使う。
 *   ふつうの術：本を片手に詠唱 → 顔のカットイン → 空いた手を前へ出して放つ
 *   大魔法・必殺技・奥義：本をしまう → 両手を合わせて詠唱 → 顔のカットイン → 両手を前へ出して放つ
 * 位置は両肩の真ん中を原点に、腕の長さを 1 とした割合。どちらの手も「体の外側が +x、上が +y、前が +z」で書く
 */
type V3 = [number, number, number];
export interface Hand {
  /** 手のひらの場所 */ at: V3;
  /** 手のひらの向き */ palm: V3;
  /** 指先の向き */ tip: V3;
  /** ひじを逃がす向き */ elbow: V3;
  /** 指の曲げ。省くと武器の握りのまま */ curl?: number;
}
export interface Rite {
  /** 左手（本を持つ手） */ L: Hand;
  /** 右手 */ R: Hand;
  /** 首を前へ倒す角度 */ bow: number;
  /** その形へ移る速さ */ rate: number;
  /** 右手が弦をつまんでいる */ pinch?: boolean;
}
const DOWN: V3 = [0.55, -1, -0.15];
const pair = (h: Hand) => ({ L: h, R: h });
export type RiteId = 'rest' | 'nock' | 'draw' | 'loose' | 'book' | 'chant' | 'cast' | 'pray' | 'both';
export const RITES: Record<RiteId, Rite> = {
  // 弓：下げて持つ
  rest: {
    L: { at: [0.24, -0.62, 0.5], palm: [-1, 0, 0.1], tip: [-0.1, -0.3, 1], elbow: DOWN },
    R: { at: [0.3, -0.72, 0.4], palm: [-0.8, -0.4, 0.2], tip: [-0.1, -0.3, 0.9], elbow: DOWN, curl: 0.4 },
    bow: 0,
    rate: 9,
  },
  // 弓を上げ、弦に指を掛ける
  nock: {
    L: { at: [0.12, -0.02, 0.98], palm: [-1, 0, 0.1], tip: [-0.05, 0, 1], elbow: [1, -0.6, 0] },
    R: { at: [-0.1, -0.04, 0.68], palm: [-1, 0, 0], tip: [-0.2, 0, 1], elbow: [1, -0.4, 0], curl: 0.75 },
    bow: 0,
    rate: 10,
    pinch: true,
  },
  // 頬の横まで引き絞る
  draw: {
    L: { at: [0.1, 0.02, 1.02], palm: [-1, 0, 0.1], tip: [-0.05, 0, 1], elbow: [1, -0.6, 0] },
    R: { at: [0.2, 0.1, 0.16], palm: [-1, 0, 0], tip: [-0.2, 0, 1], elbow: [1, 0.05, -0.7], curl: 0.75 },
    bow: 0,
    rate: 7,
    pinch: true,
  },
  // 放つ。右手は後ろへ弾ける
  loose: {
    L: { at: [0.12, 0, 1.02], palm: [-1, 0, 0.1], tip: [-0.05, 0, 1], elbow: [1, -0.6, 0] },
    R: { at: [0.44, 0.08, 0.34], palm: [-1, 0, 0.1], tip: [-0.1, 0.35, 0.9], elbow: [1, 0.05, -0.7], curl: 0.12 },
    bow: 0,
    rate: 26,
  },
  // 構え：開いた本を胸の前に持ち、右手は下げておく
  book: {
    L: { at: [0.14, -0.5, 0.52], palm: [0, 0.86, -0.5], tip: [-0.25, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    R: { at: [0.34, -0.72, 0.36], palm: [-0.75, -0.5, 0.2], tip: [0, -0.35, 0.9], elbow: DOWN, curl: 0.35 },
    bow: 0.08,
    rate: 9,
  },
  // 詠唱：本を目の高さへ上げて読み、右手を肩の横に構える
  chant: {
    L: { at: [0.08, -0.32, 0.56], palm: [0, 0.8, -0.6], tip: [-0.25, 0.5, 0.8], elbow: DOWN, curl: 0.25 },
    R: { at: [0.42, -0.02, 0.36], palm: [-0.25, 0.1, 1], tip: [0.1, 1, 0], elbow: [0.8, -1, -0.2], curl: 0.12 },
    bow: 0.2,
    rate: 9,
  },
  // 発動：右手をまっすぐ前へ突き出す
  cast: {
    L: { at: [0.26, -0.52, 0.46], palm: [0, 0.86, -0.5], tip: [-0.2, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    R: { at: [0, 0.02, 1.02], palm: [0, 0, 1], tip: [0, 1, 0.12], elbow: DOWN, curl: 0 },
    bow: -0.04,
    rate: 19,
  },
  // 集中：胸の前で両手を合わせる
  pray: {
    ...pair({ at: [0, -0.3, 0.52], palm: [-1, 0, 0], tip: [0, 1, 0.2], elbow: [1, -0.75, -0.1], curl: 0 }),
    bow: 0.2,
    rate: 9,
  },
  // 大きな発動：両手を並べて前へ突き出す
  both: {
    ...pair({ at: [0.17, 0, 0.98], palm: [0, 0, 1], tip: [0.3, 1, 0.12], elbow: [0.8, -1, 0], curl: 0 }),
    bow: -0.04,
    rate: 19,
  },
};
/** 術の振りで、詠唱の形から手を突き出し始める時刻（当たる瞬間を 0 とした素材の秒） */
const THROW = -0.2;
/** その姿勢の、手の形。術でないときは null */
export const riteOf = (pose: string, t: number): RiteId | null =>
  pose === 'mind'
    ? 'book'
    : pose === 'archer'
      ? 'rest'
      : pose === 'chant' || pose === 'pray' || pose === 'nock' || pose === 'draw' || pose === 'loose'
        ? pose
        : pose === 'swing:loose'
          ? t < -0.215
            ? 'nock'
            : t < -0.004
              ? 'draw'
              : 'loose'
          : pose === 'swing:invoke'
            ? t < THROW
              ? 'chant'
              : 'cast'
            : pose === 'swing:invokeBoth'
              ? t < THROW
                ? 'pray'
                : 'both'
              : null;
/** 詠唱の進み方（秒） */
export const CHANT = {
  /** 本を読み上げる長さ、両手を合わせて集中する長さ */ sec: { one: 0.95, grand: 1.55 },
  /** 顔のカットインを見せる長さ。この後に手を出す */ cutin: 0.7,
  /** 大魔法で、詠唱が始まってから本をしまうまで */ stow: 0.12,
};
/** 詠唱の言葉。tools/voice/build.py の CHANTS と同じ並び */
export const WORDS = {
  one: ['集え、虚空よ', '応えよ、見えざる手', '開け、星の門'],
  grand: ['天よ、地よ、我が声に応えよ', '星の理、いま、ほどけよ'],
};
