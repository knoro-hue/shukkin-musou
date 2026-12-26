/** 手触りの調整値。単位は px / ms（入力）、m / 秒（ゲーム内） */

/** 左手：触れた所に出る移動スティック */
export const STICK = {
  /** これ未満の動きでは歩かない / この距離まで倒すと最高速 / これ以上離れたら中心が指を追う */
  deadPx: 8,
  fullPx: 46,
  leashPx: 64,
  /** 倒し始めの速度割合 */
  minSpeed: 0.5,
  /** 画面の幅のうち、移動に使う割合 */
  area: 0.45,
};

export const INPUT = {
  /** 先行入力の受付時間 */
  bufferMs: 220,
  /** 必殺・つかむボタンが現れてから有効になるまで（連打の誤爆防止） */
  buttonGuardMs: 260,
};

export const PLAYER = {
  hp: 100,
  gaugeMax: 100,
  speed: 6.2,
  accel: 60,
  radius: 0.42,
  targetRange: 5,
  /** 何も書いていない技の踏み込み */
  lungeMax: 2.6,
  dodgeTime: 0.34,
  dodgeDist: 3.6,
  dodgeInvuln: 0.32,
  dodgeCooldown: 0.05,
  /** 攻撃が当たるこの秒数前までの回避を「見切り」とする */
  perfectWindow: 0.34,
  perfectSlowScale: 0.28,
  perfectSlowMs: 620,
  perfectBuffTime: 3,
  perfectBuffMul: 1.8,
  hurtInvuln: 0.75,
  /** 強ボタンをこれより短く離すと、溜めずに打つ */
  tapSec: 0.2,
  /** 溜め最大までの秒数（溜め始めから） */
  chargeFull: 0.75,
  /** 技が終わったあとも、つながりが残る時間 */
  chainKeep: 0.35,
  /** 戦いが終わってから武器をしまうまで */
  stowAfter: 2.5,
  grabRange: 1.7,
  interactRange: 2.0,
  /** 敵がいないとき、進行方向との角度がこれ以内なら吸い付く（rad） */
  assistAngle: 0.9,
  assistStrength: 0.45,
  damageTakenMul: 1,
};

export const CAMERA = {
  fov: 50,
  /** height/back: カメラの高さと後退距離、ahead/lookY: 注視点 */
  walk: { height: 2.35, back: 4.4, ahead: 5.5, lookY: 1.25 },
  fight: { height: 2.9, back: 5.0, ahead: 1.9, lookY: 0.95 },
  robot: { height: 6.8, back: 9.6, ahead: 2.4, lookY: 1.7 },
  /** 歩行中、横へ倒したときに回り込む速さ（rad/秒） */
  turn: 2.4,
  /** 回り始めと止まり際のなめらかさ（大きいほど即座） */
  turnDamp: 12,
  /** 画面の右側を左右になぞって見回す量（rad/px） */
  look: 0.0075,
  damp: 4.5,
};

export const QUALITY = {
  minPixelRatio: 0.75,
  /** 平均フレーム時間がこれを超えたら軽くする（ms） */
  downMs: 19,
  /** 平均を取るコマ数 */
  frames: 45,
  step: 0.8,
};

export const FEEL = {
  hitStopLight: 0.045,
  hitStopHeavy: 0.11,
  shakeLight: 0.1,
  shakeHeavy: 0.38,
};

/** 再挑戦時に保証する最低体力 */
export const RETRY_MIN_HP = 80;
export const VENDING_HEAL = 50;
export const MAX_FOES = 5;
