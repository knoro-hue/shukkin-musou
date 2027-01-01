import { isWin, WIN_RITES, type WinId } from './victory';
/**
 * 武器の握りではなく、両手の形で決まる動き。魔導書の術。
 * 術は、ここにある形だけを順に使う。
 *   ふつうの術：右を向き、右手の本を読む → 顔のカットイン（その裏で体を相手へ回し、左手を差し出す）→ 放つ（時間割は esper.ts）
 *   奥義・最終奥義・ユニット奥義：正面を向いたまま、本を閉じてしまう → 合掌して詠唱 → 両手の間に溜める → 両手を前へ出して放つ
 * 2つの道は、姿勢の名前から分かれている。横を向く角度（veer・coil・look）は、ふつうの術だけが持つ
 * 位置は両肩の真ん中を原点に、腕の長さを 1 とした割合。どちらの手も「体の外側が +x、上が +y、前が +z」で書く
 */
type V3 = [number, number, number];
interface Hand {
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
  /** 腰・胸・顔を、相手へまっすぐ向ける。元の動きが持つ半身の構えを打ち消す */ square?: true;
  /** 足を残して、体ごと前へ傾ける角度。負で後ろへ引く */ tip?: number;
  /** 足を残して、腰と背骨だけを左へ回す角度の合計 */ coil?: number;
  /** さらに首と頭を左へ回す角度 */ look?: number;
}
const RAD = Math.PI / 180,
  /** 詠唱で右を向く角度。真後ろのカメラから、わずかに背中の見える横顔になる */ SIDE = -72 * RAD,
  /** 発動の直前に、体だけを相手へ回す角度 */ COIL = 30 * RAD,
  LOOK = 38 * RAD;
const DOWN: V3 = [0.55, -1, -0.15];
const pair = (h: Hand) => ({ L: h, R: h });
export type RiteId =
  | WinId
  | 'book'
  | 'chant'
  | 'aim'
  | 'release'
  | 'seal'
  | 'pray'
  | 'well'
  | 'unleash'
  | 'raise'
  | 'untie'
  | 'grip'
  | 'thrust'
  | 'lather'
  | 'rinse'
  | 'pressUp'
  | 'pressDown'
  | 'pet'
  | 'reading'
  | 'cooking'
  | 'craft'
  | 'brushing'
  | 'wand'
  | 'danceL'
  | 'danceR';
export const RITES: Record<RiteId, Rite> = {
  ...WIN_RITES,
  // 構え：開いた本を右手で胸の前に持ち、左手は下げておく
  book: {
    L: { at: [0.34, -0.72, 0.36], palm: [-0.75, -0.5, 0.2], tip: [0, -0.35, 0.9], elbow: DOWN, curl: 0.35 },
    R: { at: [0.14, -0.5, 0.52], palm: [0, 0.86, -0.5], tip: [-0.25, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    bow: 0.08,
    rate: 9,
    square: true,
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
  // 格納：胸の前で、左手を重ねて本を閉じる
  seal: {
    L: { at: [0.03, -0.36, 0.54], palm: [0, -0.86, 0.5], tip: [-0.45, 0.4, 0.8], elbow: DOWN, curl: 0.1 },
    R: { at: [0.03, -0.46, 0.52], palm: [0, 0.86, -0.5], tip: [-0.25, 0.45, 0.85], elbow: DOWN, curl: 0.25 },
    bow: 0.12,
    rate: 12,
    square: true,
  },
  // 集中：胸の前で両手を合わせる
  pray: {
    ...pair({ at: [0, -0.3, 0.52], palm: [-1, 0, 0], tip: [0, 1, 0.2], elbow: [1, -0.75, -0.1], curl: 0 }),
    bow: 0.2,
    rate: 9,
    square: true,
  },
  // 収束：両手を少し離し、手のひらの間に力を溜める
  well: {
    ...pair({
      at: [0.15, -0.26, 0.4],
      palm: [-1, 0.05, 0.2],
      tip: [-0.1, 0.75, 0.65],
      elbow: [1, -0.6, -0.3],
      curl: 0.3,
    }),
    bow: 0.1,
    rate: 10,
    square: true,
    tip: -0.07,
  },
  // 大きな発動：両手を並べて前へ突き出す
  unleash: {
    ...pair({ at: [0.17, 0, 0.98], palm: [0, 0, 1], tip: [0.3, 1, 0.12], elbow: [0.8, -1, 0], curl: 0 }),
    bow: -0.1,
    rate: 24,
    square: true,
    tip: 0.16,
  },
  // 掲げる：両の手のひらを空へ向け、頭上の火の玉を支える
  raise: {
    ...pair({ at: [0.24, 0.78, 0.3], palm: [0, 1, 0.05], tip: [0.5, 0.2, -0.85], elbow: [1, -0.3, 0.2], curl: 0.1 }),
    bow: -0.32,
    rate: 8,
    square: true,
    tip: -0.08,
  },
  // 右の前腕を立て、左手で包帯の端を引く
  untie: {
    L: { at: [0.16, -0.24, 0.62], palm: [-0.8, 0, -0.6], tip: [-0.6, 0.7, 0.2], elbow: [1, -0.7, 0], curl: 0.7 },
    R: { at: [0.1, 0.02, 0.56], palm: [-0.2, 0.1, -1], tip: [0.1, 1, 0.05], elbow: [0.5, -1, 0.1], curl: 0.3 },
    bow: 0.16,
    rate: 8,
    square: true,
  },
  // シャワーで髪を洗う：両手を頭に添え、左右の手を互い違いに動かす
  lather: {
    L: { at: [0.17, 0.72, -0.14], palm: [-1, -0.2, 0], tip: [-0.5, 1, -0.3], elbow: [0.7, 1, 0.35], curl: 0.4 },
    R: { at: [0.2, 0.58, -0.3], palm: [-1, -0.2, 0], tip: [-0.5, 1, -0.3], elbow: [0.6, 1, -0.35], curl: 0.6 },
    bow: -0.28,
    rate: 9,
    square: true,
    tip: -0.07,
  },
  rinse: {
    L: { at: [0.2, 0.58, -0.2], palm: [-1, -0.2, 0], tip: [-0.5, 1, -0.3], elbow: [0.7, 1, 0.35], curl: 0.6 },
    R: { at: [0.17, 0.72, -0.24], palm: [-1, -0.2, 0], tip: [-0.5, 1, -0.3], elbow: [0.6, 1, -0.35], curl: 0.4 },
    bow: -0.28,
    rate: 9,
    square: true,
    tip: -0.07,
  },
  // 寝転んで、右側の猫を抱き寄せる
  pet: {
    L: {
      at: [-0.42, -0.62, 0.42],
      palm: [-0.5, -0.4, -0.7],
      tip: [-0.8, -0.5, 0.2],
      elbow: [0.6, -0.5, 0.6],
      curl: 0.25,
    },
    R: { at: [0.72, -0.62, 0.3], palm: [0.2, -0.3, -0.9], tip: [0.6, -0.75, 0.1], elbow: [0.8, 0.2, -0.4], curl: 0.25 },
    bow: 0.16,
    rate: 8,
    square: true,
  },
  // 本を読む：開いた本の左右の端を、表紙の裏から支える
  reading: {
    ...pair({
      at: [0.25, -0.56, 0.6],
      palm: [-0.25, 0.62, -0.75],
      tip: [-0.5, 0.7, 0.6],
      elbow: [0.8, -1, -0.1],
      curl: 0.2,
    }),
    bow: 0.12,
    rate: 9,
  },
  // 料理：左手でフライパンの柄を、右手でへらを握る。手の場所は、道具の動きに合わせて game/home.ts が運ぶ
  cooking: {
    L: {
      at: [0.2, -0.75, 0.62],
      palm: [-0.8, -0.55, -0.1],
      tip: [-0.5, -0.7, 0.45],
      elbow: [0.8, -0.7, -0.5],
      curl: 0.95,
    },
    R: {
      at: [0.3, -0.5, 0.62],
      palm: [-0.65, -0.65, 0.2],
      tip: [-0.5, -0.35, 0.8],
      elbow: [0.9, -0.7, -0.4],
      curl: 0.9,
    },
    bow: 0.18,
    rate: 9,
    square: true,
  },
  // 模型作り：右手で台を押さえ、左手の指先で部品をつまむ
  craft: {
    L: {
      at: [0.3, -0.5, 0.75],
      palm: [-0.5, -0.8, 0],
      tip: [-0.45, -0.45, 0.75],
      elbow: [0.9, -0.6, -0.3],
      curl: 0.55,
    },
    R: { at: [0.25, -0.6, 0.8], palm: [-0.95, -0.2, 0], tip: [-0.15, -0.1, 1], elbow: [0.9, -0.6, -0.3], curl: 0.3 },
    bow: 0.2,
    rate: 9,
  },
  // ひざの猫をとかす：左手は背に添え、右手でブラシを握る
  brushing: {
    L: { at: [0.3, -0.75, 0.45], palm: [-0.2, -1, 0], tip: [-0.5, -0.1, 0.8], elbow: [0.9, -0.6, -0.3], curl: 0.3 },
    R: { at: [0.3, -0.6, 0.5], palm: [0, -1, 0.1], tip: [-0.4, -0.2, 0.85], elbow: [0.9, -0.4, -0.3], curl: 0.75 },
    bow: 0.12,
    rate: 9,
  },
  // 猫じゃらしを振る：右手で柄を握り、左手は下ろしておく
  wand: {
    L: { at: [0.42, -0.95, 0.12], palm: [-1, 0, 0], tip: [0, -1, 0.15], elbow: [0.6, 0, -1], curl: 0.35 },
    R: { at: [0.1, -0.55, 0.62], palm: [-0.8, -0.4, 0], tip: [-0.3, -0.5, 0.8], elbow: [0.8, -0.8, -0.2], curl: 0.95 },
    bow: 0.12,
    rate: 9,
    square: true,
  },
  // 開運の舞：片手を高く返し、もう片手を胸の前へ流す。左右を入れ替えながら回る
  danceL: {
    L: { at: [0.5, 0.62, 0.35], palm: [0.2, 0.9, 0.3], tip: [0.85, 0.35, 0.2], elbow: [1, -0.6, -0.1], curl: 0.05 },
    R: { at: [-0.12, -0.28, 0.6], palm: [-0.1, -0.95, 0.1], tip: [-0.95, 0.1, 0.3], elbow: [1, -0.4, 0], curl: 0.05 },
    bow: -0.08,
    rate: 5,
    square: true,
  },
  danceR: {
    L: { at: [-0.12, -0.28, 0.6], palm: [-0.1, -0.95, 0.1], tip: [-0.95, 0.1, 0.3], elbow: [1, -0.4, 0], curl: 0.05 },
    R: { at: [0.5, 0.62, 0.35], palm: [0.2, 0.9, 0.3], tip: [0.85, 0.35, 0.2], elbow: [1, -0.6, -0.1], curl: 0.05 },
    bow: -0.08,
    rate: 5,
    square: true,
  },
  // 腕立て伏せ：手のひらを床（体の正面）へ向けて突く。伸ばした形と、ひじを張って沈んだ形
  pressUp: {
    ...pair({ at: [0.4, -0.17, 0.93], palm: [0, 0, 1], tip: [-0.12, 1, 0], elbow: [1, -0.7, -0.2], curl: 0 }),
    bow: -0.3,
    rate: 4.5,
    square: true,
  },
  pressDown: {
    ...pair({ at: [0.46, -0.06, 0.42], palm: [0, 0, 1], tip: [-0.12, 1, 0], elbow: [1, -0.7, -0.5], curl: 0 }),
    bow: -0.3,
    rate: 4.5,
    square: true,
  },
  // 暴れる右腕を、左手で押さえこむ
  grip: {
    L: { at: [-0.12, -0.42, 0.44], palm: [-0.5, -0.6, 0.5], tip: [-0.8, 0.1, 0.5], elbow: [1, -0.8, 0], curl: 0.8 },
    R: { at: [0.16, -0.34, 0.6], palm: [0, 1, 0.1], tip: [0, 0.35, 0.95], elbow: [0.8, -0.9, -0.2], curl: 0.55 },
    bow: 0.24,
    rate: 9,
    square: true,
    tip: 0.05,
  },
  // 右手を突き出し、左手で支える
  thrust: {
    L: { at: [-0.06, -0.12, 0.62], palm: [-0.8, 0, 0.4], tip: [-0.3, 0.6, 0.7], elbow: [1, -0.8, 0], curl: 0.75 },
    R: { at: [0.1, 0.1, 1.02], palm: [0, 0, 1], tip: [0, 1, 0.12], elbow: [0.8, -1, 0], curl: 0 },
    bow: -0.06,
    rate: 26,
    square: true,
    tip: 0.17,
  },
};
const HANDS = new Set<string>([
  'chant',
  'aim',
  'release',
  'seal',
  'pray',
  'well',
  'unleash',
  'raise',
  'untie',
  'grip',
  'thrust',
]);
/** 自宅の動きの、手の形 */
const DEEDS: Record<string, RiteId> = {
  sitRead: 'reading',
  cook: 'cooking',
  craft: 'craft',
  sitBrush: 'brushing',
  wand: 'wand',
};
/** 開運の舞の、左右を入れ替える間（秒） */
export const DANCE = 1.15;
/** その姿勢の、手の形。術でないときは null */
export const riteOf = (pose: string, t: number): RiteId | null =>
  DEEDS[pose] ??
  (pose.startsWith('key:win') && isWin(pose.slice(4)) ? (pose.slice(4) as WinId) : null) ??
  (pose === 'dance' ? (Math.floor(t / DANCE) % 2 ? 'danceR' : 'danceL') : null) ??
  (pose === 'mind'
    ? 'book'
    : pose === 'cuddle'
      ? 'pet'
      : pose === 'pushup'
        ? Math.sin(t * 3.6) > 0
          ? 'pressDown'
          : 'pressUp'
        : pose === 'lather'
          ? Math.sin(t * 7) > 0
            ? 'lather'
            : 'rinse'
          : HANDS.has(pose)
            ? (pose as RiteId)
            : pose === 'swing:invoke'
              ? t < -0.2
                ? 'chant'
                : t < -0.09
                  ? 'aim'
                  : 'release'
              : null);
