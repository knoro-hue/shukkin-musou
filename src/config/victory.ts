import { chain, type Key, type V3 } from './key';
import type { Rite } from './rites';
import type { CatPose } from '../render/cat';

/**
 * 勝った後の決めポーズ。体の形は「key:」の手付けの姿勢、手の形は rites.ts と同じ書き方で決め、猫と一緒に写す。
 * 場所は主人公の足もとが原点で、左が +x、上が +y、前が +z（m）
 */
export interface WinPose {
  /** 手付けの姿勢と、手の形の名前 */ id: WinId;
  cat: {
    at: V3;
    /** 主人公の向きから、左へ回す角度 */ dir: number;
    pose: CatPose;
    /** 止めて見せる時刻（秒） */ t: number;
    size?: number;
  };
  cam: {
    /** 見る所。猫と主人公の両方が入る点 */ look: V3;
    /** 主人公の正面から、左へ回り込む角度 */ yaw: number;
    dist: number;
    height: number;
    fov: number;
    roll?: number;
  };
  /** 顔を左へ回す角度と、あごを引く角度。省くと、カメラの側へ少し向ける */ face?: number;
  chin?: number;
}
export type WinId = 'winFold' | 'winVeil' | 'winBack' | 'winSeal' | 'winLand';

const still = (k: Omit<Key, 't'>): Key[] => chain({ t: 0, ...k }, { t: 4 });
/** 立ち姿の土台。足を肩幅に開く */
const BASE: Omit<Key, 't'> = {
  hip: [0, -0.02, 0],
  turn: [0, 0, 0],
  chest: [0, -0.04, 0],
  head: [0, 0, 0],
  L: [0.3, 0.85, 0.05],
  R: [-0.3, 0.85, 0.05],
  fL: [0.15, 0.04, 0],
  fR: [-0.15, -0.04, 0],
};
export const WIN_KEYS = {
  /** 腕組み。足を開いて、少し胸を張る */
  winFold: still({ ...BASE, hip: [-0.02, -0.03, 0], chest: [0, -0.07, 0], fL: [0.17, 0.06, 0], fR: [-0.17, -0.03, 0] }),
  /** 片手で顔を覆う。体は斜に構える */
  winVeil: still({
    ...BASE,
    hip: [0.03, -0.03, 0],
    turn: [-0.2, 0.02, 0.03],
    chest: [-0.1, 0.02, -0.04],
    fL: [0.17, 0.08, 0],
    fR: [-0.16, -0.08, 0],
  }),
  /** 背を向け、肩越しに見る */
  winBack: still({
    ...BASE,
    hip: [-0.03, -0.02, 0],
    turn: [0.1, 0, -0.03],
    chest: [0.3, -0.02, 0.03],
    head: [0.95, 0, 0],
    fL: [0.15, -0.05, 0],
    fR: [-0.16, 0.08, 0],
  }),
  /** 暴れる右腕を、左手で押さえる。腰を落として前かがみに */
  winSeal: still({
    ...BASE,
    hip: [0, -0.07, -0.02],
    turn: [0.25, 0.06, 0],
    chest: [0.1, 0.1, 0],
    fL: [0.2, -0.1, 0],
    fR: [-0.2, 0.14, 0],
  }),
  /** 着地した姿。片ひざをつき、下から見すえる */
  winLand: still({
    ...BASE,
    hip: [0, -0.46, -0.06],
    turn: [0.1, 0.16, 0],
    chest: [0.08, 0.16, 0],
    fL: [0.17, 0.26, 0],
    fR: [-0.14, -0.34, 1.15],
    toe: [0.15, 0.05],
  }),
};

const FRONT = { bow: 0, rate: 40, square: true } as const;
/** 両手の形（rites.ts）。両肩の真ん中が原点で、腕の長さが 1。左右とも、体の外側が +x */
export const WIN_RITES: Record<WinId, Rite> = {
  winFold: {
    // 右腕を上に重ね、左手は右の二の腕の下へ入れる
    L: { at: [-0.3, -0.42, 0.28], palm: [-0.2, 0.1, -1], tip: [-1, 0.1, -0.15], elbow: [0.9, -1, 0.15], curl: 0.35 },
    R: { at: [-0.33, -0.32, 0.4], palm: [-0.2, 0, -1], tip: [-1, 0.35, -0.25], elbow: [0.9, -1, 0.3], curl: 0.35 },
    ...FRONT,
  },
  winVeil: {
    // 右手の指の間から、片目でのぞく。左手は右のひじへ添える
    L: { at: [-0.2, -0.4, 0.42], palm: [0, 0.6, -0.8], tip: [-1, 0.15, 0.1], elbow: [0.9, -1, 0.1], curl: 0.3 },
    R: { at: [0.1, 0.4, 0.44], palm: [-0.15, 0, -1], tip: [-0.35, 1, -0.05], elbow: [0.7, -1, 0.3], curl: 0.12 },
    ...FRONT,
  },
  winBack: {
    // 左手はポケット。右手は力を抜いて下ろす
    L: { at: [0.4, -0.98, 0.08], palm: [-1, 0, -0.1], tip: [-0.1, -1, 0.15], elbow: [1, 0, -0.5], curl: 0.3 },
    R: { at: [0.5, -0.94, 0.02], palm: [-1, 0, 0], tip: [0, -1, 0.1], elbow: [0.6, 0, -1], curl: 0.55 },
    bow: 0,
    rate: 40,
  },
  winSeal: {
    // 右手はかぎ爪の形で顔の前へ。左手で手首をつかむ
    L: { at: [-0.1, -0.2, 0.6], palm: [-0.7, 0, -0.5], tip: [-0.8, 0.3, 0.6], elbow: [1, -0.8, 0.1], curl: 0.8 },
    R: { at: [0.12, 0.1, 0.62], palm: [-0.25, 0.1, -1], tip: [-0.1, 1, 0.1], elbow: [0.9, -1, 0], curl: 0.5 },
    ...FRONT,
  },
  winLand: {
    // 立てた左ひざに腕を預け、右手は後ろへ流す
    L: { at: [0.05, -0.66, 0.78], palm: [-0.2, -0.9, 0.2], tip: [-0.8, -0.5, 0.3], elbow: [1, -0.6, 0], curl: 0.4 },
    R: { at: [0.72, -0.72, -0.3], palm: [-0.6, 0, 0.7], tip: [0.35, -1, -0.3], elbow: [1, 0, -0.6], curl: 0.35 },
    ...FRONT,
  },
};
export const isWin = (n: string): n is WinId => n in WIN_RITES;

export const WIN_POSES: WinPose[] = [
  {
    // 腕組み。地面に近い所から見上げ、見下ろされる構図
    id: 'winFold',
    cat: { at: [0.38, 0, 0.3], dir: -0.3, pose: 'sit', t: 1.2 },
    cam: { look: [0.17, 0.96, 0.1], yaw: -0.35, dist: 2.6, height: 0.42, fov: 38 },
    chin: 0.16,
  },
  {
    // 片手で顔を覆う。画面を傾け、猫は手前に座らせる
    id: 'winVeil',
    cat: { at: [0.34, 0, 0.42], dir: -0.1, pose: 'sit', t: 2.4 },
    cam: { look: [0.15, 0.99, 0.1], yaw: -0.15, dist: 2.5, height: 0.95, fov: 37, roll: 0.07 },
    chin: 0.3,
  },
  {
    // 背中越しの視線。猫だけが、まっすぐこちらを見ている
    id: 'winBack',
    cat: { at: [0.46, 0, -0.1], dir: 2.55, pose: 'sit', t: 0.6 },
    cam: { look: [0.14, 0.98, 0], yaw: 2.5, dist: 2.6, height: 0.7, fov: 38 },
    face: 0.35,
    chin: 0.08,
  },
  {
    // 暴れる右腕
    id: 'winSeal',
    cat: { at: [0.46, 0, 0.18], dir: 0.0, pose: 'sit', t: 1.9 },
    cam: { look: [0.18, 0.97, 0.12], yaw: 0.2, dist: 2.55, height: 0.62, fov: 37, roll: -0.07 },
    chin: 0.34,
  },
  {
    // 片ひざの着地。猫と並んで、同じ高さからにらむ
    id: 'winLand',
    cat: { at: [0.47, 0, 0.3], dir: -0.05, pose: 'sit', t: 1.2 },
    cam: { look: [0.2, 0.62, 0.15], yaw: -0.1, dist: 2.5, height: 0.42, fov: 37 },
    chin: 0.02,
  },
];
