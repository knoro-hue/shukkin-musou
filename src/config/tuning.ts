/** 手触りの調整値。単位は px / ms（入力）、m / 秒（ゲーム内） */

/** 左手：触れた所に出る移動スティック */
export const STICK = {
  /** これ未満の動きでは歩かない / この距離まで倒すと最高速 / これ以上離れたら中心が指を追う */
  deadPx: 8,
  fullPx: 46,
  leashPx: 104,
  /** これより大きく倒すとダッシュ / ここまで戻すと歩きに戻る */
  dashPx: 84,
  walkPx: 64,
  /** 倒し始めの速度割合 */
  minSpeed: 0.5,
  /** 画面の上からこの割合より下は、どこに触れても移動になる */
  top: 0.36,
};

export const INPUT = {
  /** 短く触れたと見なす時間と動き */ tapMs: 220,
  tapPx: 12,
  /** 話す・殴るボタンが現れてから有効になるまで（連打の誤爆防止） */
  buttonGuardMs: 260,
  /** 殴るは2回押して決める。2回目を受け付ける間（続けて触れただけでは決まらない） */
  sureMs: [320, 2600],
};

export const PLAYER = {
  hp: 100,
  gaugeMax: 100,
  speed: 6.8,
  accel: 60,
  radius: 0.42,
  interactRange: 2.0,
  /** 敵がいないとき、進行方向との角度がこれ以内なら吸い付く（rad） */
  assistAngle: 0.9,
  assistStrength: 0.45,
  damageTakenMul: 1,
};

/** ダッシュ：スティックを大きく倒す（STICK.dashPx）と after 秒後に始まり、mul 倍の速さになる。turn より急に曲がると終わる */
export const DASH = {
  after: 0.1,
  mul: 1.5,
  /** 速さが上がりきるまでの勢い */ rise: 5,
  turn: 2,
  /** 広がる画角 */ fov: 5,
  /** カメラが寄る割合。追いかける遅れを打ち消す */ near: 0.3,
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
  /** 毎秒60回の画面で、1コマの長さ（ms） */ beat: 1000 / 60,
  /** 目標の1コマより、これだけ早く来た更新では描かない（ms） */ slack: 5,
  /** 1コマの長さのこの倍を超えたら、間に合わなかったコマと数える */ late: 1.4,
  /** 数える区切りのコマ数 */ frames: 60,
  /** 区切りの中で、間に合わなかったコマがこの数なら、すぐ軽くする。続けて2回なら少ない方でも軽くする */ many: 7,
  some: 3,
  /** 余裕のある区切りがこの数だけたまったら、1段戻してみる */ calm: 8,
  /** 戻してからこの長さのうちに遅れたら、次に戻すまでを倍にする（ms）。倍にする回数の上限 */ proof: 30_000,
  fails: 3,
  /** 段を変えてから、効き目が出るのを待つ長さ（ms） */ settle: 700,
  /** 軽くして、1コマの長さがこの割合より縮まなければ、絵の重さのせいではないとみなして戻す */ worth: 0.93,
  /** 効いたかを見切るまでに下げる段の数と、待つ長さ（ms） */ tries: 5,
  patience: 2000,
  /** 効かなかった後、下げるのを控える長さ（ms） */ rest: 60_000,
  /** これより長く止まっていたら、裏に回っていたとみなす（ms） */ away: 3000,
};

/** 肌・髪・服のツヤの段（なし・控えめ・標準・強め）の強さ */
export const GLOSS_STEPS = [0, 0.3, 0.6, 1.2];

export const FEEL = {
  /** 当たった瞬間に時間を止める秒数。軽い1撃と、締めの1撃 */
  hitStopLight: 0.08,
  hitStopHeavy: 0.12,
  /** これより短い止めは、かけない */ stopMin: 0.045,
  shakeLight: 0.16,
  shakeHeavy: 0.46,
};

/** 再挑戦時に保証する最低体力 */
export const RETRY_MIN_HP = 80;
export const VENDING_HEAL = 50;
export const MAX_FOES = 5;
