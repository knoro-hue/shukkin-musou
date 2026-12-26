export type Pose = Record<string, [number, number, number] | undefined>;
const S = Math.sin;

/**
 * ロボット（幹部 H）の姿勢。名前 → 時刻tの関節の回転(rad)。人物の動きは motion.ts
 * 腕は x が負で前、torso は x が正で前傾。root の [1],[2] は位置のずれ。
 */
export const POSES: Record<string, (t: number) => Pose> = {
  // ロボット。腕は armA/armB が追加の2本
  robot: (t) => ({
    torso: [S(t * 1.4) * 0.02, S(t * 0.9) * 0.04, 0],
    head: [0, S(t * 1.1) * 0.12, 0],
    armL1: [-0.35, 0, 0.3 + S(t * 1.4) * 0.03],
    armL2: [-0.75, 0, 0],
    armR1: [-0.35, 0, -0.3 - S(t * 1.4) * 0.03],
    armR2: [-0.75, 0, 0],
    armA1: [0, 0, 1.9],
    armA2: [0, 0, 0.5],
    armB1: [0, 0, -1.9],
    armB2: [0, 0, -0.5],
  }),
  robotUpL: (t) => ({
    torso: [-0.1, 0.25, 0],
    armL1: [-2.8, 0, 0.25 + S(t * 40) * 0.02],
    armL2: [-0.35, 0, 0],
    armR1: [-0.2, 0, -0.4],
    armR2: [-0.6, 0, 0],
    armA1: [0, 0, 2.2],
    armB1: [0, 0, -1.9],
  }),
  robotUpR: (t) => ({
    torso: [-0.1, -0.25, 0],
    armR1: [-2.8, 0, -0.25 + S(t * 40) * 0.02],
    armR2: [-0.35, 0, 0],
    armL1: [-0.2, 0, 0.4],
    armL2: [-0.6, 0, 0],
    armA1: [0, 0, 1.9],
    armB1: [0, 0, -2.2],
  }),
  robotDownL: () => ({
    torso: [0.35, -0.2, 0],
    armL1: [-1.05, 0, -0.1],
    armL2: [-0.05, 0, 0],
    armR1: [0.2, 0, -0.5],
    armA1: [0, 0, 1.6],
    armB1: [0, 0, -1.6],
  }),
  robotDownR: () => ({
    torso: [0.35, 0.2, 0],
    armR1: [-1.05, 0, 0.1],
    armR2: [-0.05, 0, 0],
    armL1: [0.2, 0, 0.5],
    armA1: [0, 0, 1.6],
    armB1: [0, 0, -1.6],
  }),
  robotSpit: (t) => ({
    torso: [0.2, 0, S(t * 60) * 0.02],
    head: [0.15, S(t * 9) * 0.2, 0],
    armL1: [0.1, 0, 0.8],
    armR1: [0.1, 0, -0.8],
    armL2: [-0.5, 0, 0],
    armR2: [-0.5, 0, 0],
    armA1: [0, 0, 2.3],
    armB1: [0, 0, -2.3],
  }),
  robotFinal: (t) => ({
    torso: [-0.2, 0, S(t * 50) * 0.025],
    head: [-0.25, 0, 0],
    armL1: [-2.9, 0, -0.15],
    armL2: [0, 0, 0],
    armR1: [-2.9, 0, 0.15],
    armR2: [0, 0, 0],
    armA1: [0, 0, 2.5],
    armB1: [0, 0, -2.5],
  }),
  robotStun: (t) => ({
    torso: [0.5, 0, Math.cos(t * 4) * 0.08],
    head: [0.4, S(t * 5) * 0.3, 0],
    armL1: [-0.3, 0, 0.1],
    armR1: [-0.3, 0, -0.1],
    armA1: [0, 0, 0.6],
    armB1: [0, 0, -0.6],
  }),
};
