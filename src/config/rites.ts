/**
 * 武器の握りではなく、両手の形で決まる動き。魔導書の術。
 * 術は、ここにある形だけを順に使う。
 *   ふつうの術：右を向き、右手の本を読む → 顔のカットイン（その裏で体を相手へ回し、左手を差し出す）→ 放つ（時間割は esper.ts）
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
  /** 左手 */ L: Hand;
  /** 右手（本を持つ手） */ R: Hand;
  /** 首を前へ倒す角度 */ bow: number;
  /** その形へ移る速さ */ rate: number;
  /** 相手の方角から、体ごとそらす角度。負で右を向く */ veer?: number;
  /** 足を残して、腰と背骨だけを左へ回す角度の合計 */ coil?: number;
  /** さらに首と頭を左へ回す角度 */ look?: number;
}
const RAD = Math.PI / 180,
  /** 詠唱で右を向く角度。真後ろのカメラから、わずかに背中の見える横顔になる */ SIDE = -72 * RAD,
  /** 発動の直前に、体だけを相手へ回す角度 */ COIL = 30 * RAD,
  LOOK = 38 * RAD;
const DOWN: V3 = [0.55, -1, -0.15];
const pair = (h: Hand) => ({ L: h, R: h });
export type RiteId = 'book' | 'chant' | 'aim' | 'release' | 'pray' | 'both';
export const RITES: Record<RiteId, Rite> = {
  // 構え：開いた本を右手で胸の前に持ち、左手は下げておく
  book: {
    L: { at: [0.34, -0.72, 0.36], palm: [-0.75, -0.5, 0.2], tip: [0, -0.35, 0.9], elbow: DOWN, curl: 0.35 },
    R: { at: [0.14, -0.5, 0.52], palm: [0, 0.86, -0.5], tip: [-0.25, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    bow: 0.08,
    rate: 9,
  },
  // 詠唱：相手に対して右を向き、本を目の高さへ上げて読む。左手は胸の横で待つ
  chant: {
    L: { at: [0.26, -0.3, 0.34], palm: [-0.5, 0.1, 1], tip: [-0.1, 1, 0.1], elbow: DOWN, curl: 0.3 },
    R: { at: [0.08, -0.3, 0.58], palm: [0, 0.8, -0.6], tip: [-0.25, 0.5, 0.8], elbow: DOWN, curl: 0.25 },
    bow: 0.2,
    rate: 9,
    veer: SIDE,
  },
  // 回頭：足はそのまま、腰と背骨だけを相手へ回し、左手を差し出す。ひじは曲げて、力を溜めておく
  aim: {
    L: { at: [0.84, -0.04, 0.3], palm: [0.95, 0, 0.31], tip: [-0.05, 1, 0.1], elbow: [0.1, -1, -0.4], curl: 0.12 },
    R: { at: [0.3, -0.5, 0.42], palm: [0, 0.86, -0.5], tip: [-0.2, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    bow: 0.04,
    rate: 11,
    veer: SIDE,
    coil: COIL,
    look: LOOK,
  },
  // 発動：左手だけを相手へまっすぐ伸ばす。本は右の胸の横に残す
  release: {
    L: { at: [1.18, 0.06, 0.36], palm: [0.95, 0, 0.31], tip: [-0.05, 1, 0.1], elbow: [0, -1, -0.3], curl: 0 },
    R: { at: [0.3, -0.5, 0.42], palm: [0, 0.86, -0.5], tip: [-0.2, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    bow: -0.03,
    rate: 30,
    veer: SIDE,
    coil: COIL,
    look: LOOK,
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
/** 大魔法の振りで、合わせた手から両手を突き出し始める時刻（当たる瞬間を 0 とした素材の秒） */
const THROW = -0.2;
/** その姿勢の、手の形。術でないときは null */
export const riteOf = (pose: string, t: number): RiteId | null =>
  pose === 'mind'
    ? 'book'
    : pose === 'chant' || pose === 'aim' || pose === 'release' || pose === 'pray'
      ? pose
      : pose === 'swing:invoke'
        ? t < -0.2
          ? 'chant'
          : t < -0.09
            ? 'aim'
            : 'release'
        : pose === 'swing:invokeBoth'
          ? t < THROW
            ? 'pray'
            : 'both'
          : null;
/** 大魔法の詠唱の進み方（秒） */
export const CHANT = {
  /** 両手を合わせて集中する長さ */ sec: 1.55,
  /** 顔のカットインを見せる長さ。この後に手を出す */ cutin: 0.7,
  /** 詠唱が始まってから本をしまうまで */ stow: 0.12,
};
/** 大魔法の詠唱の言葉。声の鍵は、並び順に grand-1〜2 */
export const WORDS = ['天よ、地よ、我が声に応えよ', '星の理、いま、ほどけよ'];
