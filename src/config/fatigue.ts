/** 疲労度（0〜100）。仕事・残業・戦い・鍛錬でたまり、眠り・シャワー・食事で減る。多いと攻撃力・番の早さ・守りが落ちる */
export const FATIGUE = {
  max: 100,
  /** たまる量 */
  add: { job: 14, overtime: 18, fight: 3, boss: 8, drill: 8 },
  /** 減る量 */
  rest: { sleep: 40, shower: 20, meal: 25, tv: 10, cuddle: 15 },
  /** この値までは、能力に響かない */ free: 40,
  /** 疲労100のときに落ちる割合 */ worst: 0.5,
  /** [この値から, 呼び名] */
  stages: [
    [85, 'へとへと'],
    [60, '疲労'],
    [40, '疲れ気味'],
    [0, '元気'],
  ] as [number, string][],
};
export type Toil = keyof typeof FATIGUE.add;
export type Relief = keyof typeof FATIGUE.rest;
