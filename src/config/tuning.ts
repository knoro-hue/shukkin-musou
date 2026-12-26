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

/** 遠距離武器の照準サポート */
export const AIM = {
  /** 射程の何倍まで狙いを保つか */ keep: 1.25,
  /** 選ぶとき、カメラの正面をどれだけ優先するか（m/rad） */ front: 2.5,
  /** この距離まで寄られたら、自動で狙いを移す */ near: 2.4,
  /** 先読みに使う速さの上限 */ leadMax: 5,
  /** 誘導のない弾が曲がる速さ（rad/秒）と、群れで追う弾の境目 */ bend: 1.4,
  swarm: 7,
  /** カメラが付いて行き始める角度、速さ、手で見回した後に休む秒数 */ off: 0.7,
  turn: 1.6,
  rest: 1.5,
  /** 触れた所からこの距離（px）までの敵を選ぶ */ touch: 90,
};
export const INPUT = {
  /** 短く触れたと見なす時間と動き */ tapMs: 220,
  tapPx: 12,
  /** 先行入力の受付時間 */
  bufferMs: 220,
  /** 必殺・つかむボタンが現れてから有効になるまで（連打の誤爆防止） */
  buttonGuardMs: 260,
};

export const PLAYER = {
  hp: 100,
  gaugeMax: 100,
  speed: 6.8,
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
  perfectSlowMs: 900,
  perfectBuffTime: 3,
  perfectBuffMul: 1.8,
  hurtInvuln: 0.75,
  /** 強ボタンをこれより短く離すと、溜めずに打つ */
  tapSec: 0.2,
  /** 溜め最大までの秒数（溜め始めから） */
  chargeFull: 0.75,
  /** 技が終わったあとも、つながりが残る時間 */
  chainKeep: 0.35,
  grabRange: 1.7,
  interactRange: 2.0,
  /** 敵がいないとき、進行方向との角度がこれ以内なら吸い付く（rad） */
  assistAngle: 0.9,
  assistStrength: 0.45,
  damageTakenMul: 1,
};

/** ダッシュ：深く倒したまま after 秒走ると始まり、mul 倍の速さになる。倒し方が keep を下回るか、turn より急に曲がると終わる */
export const DASH = {
  after: 0.45,
  start: 0.9,
  keep: 0.7,
  mul: 1.5,
  /** 速さが上がりきるまでの勢い */ rise: 5,
  turn: 2,
  /** 広がる画角 */ fov: 5,
  /** カメラが寄る割合。追いかける遅れを打ち消す */ near: 0.3,
};
/** 回避の動き。角度は、相手への向きとの差（rad） */
export const DODGE = {
  eye: 9,
  side: 0.8,
  back: 2.3,
  /** 見切ってのけぞる間の、移動の割合・無敵の秒数・カメラが回り込む実時間 */
  lean: 0.18,
  safe: 0.6,
  swing: 1.2,
};
/** 追撃（タイミング入力）。秒は技の中の時間 */
export const JUST = {
  /** 次の技へつなげる時刻から、輪が重なるまで */ after: 0.12,
  /** 早い・遅いの許される幅 */ wide: 0.085,
  /** 輪が縮み始めてから重なるまで */ lead: 0.3,
  /** 続けるごとに増す威力 */ grow: 0.25,
  gauge: 5,
  /** 決まった瞬間のスロー */ slow: 0.35,
  sec: 0.16,
};
export const CAMERA = {
  fov: 50,
  /** height/back: カメラの高さと後退距離、ahead/lookY: 注視点 */
  walk: { height: 2.35, back: 4.4, ahead: 5.5, lookY: 1.25 },
  fight: { height: 2.0, back: 4.7, ahead: 2.4, lookY: 1.12 },
  /** 肩越しに構える横のずれ */
  over: 0.95,
  /** 戦いの場でカメラが出られる、中心からの距離 */
  ring: 12.6,
  robot: { height: 5.6, back: 9.2, ahead: 2.4, lookY: 1.7 },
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
