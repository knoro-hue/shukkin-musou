/**
 * 動きの切り分けに使う確認用の設定。保存はせず、読み込み直すと元に戻る。
 * 一時停止 → 設定 →「動きの確認」で切り替えるか、アドレスに ?debug=1&check=raw のように付ける
 */
export const CHECKS = {
  off: '通常',
  slow: '0.5倍速',
  cut: 'つなぎなし',
  raw: '補正なし',
  loop: '1撃をくり返す',
} as const;
export type Check = keyof typeof CHECKS;
export const CHECK: { now: Check; clamp: boolean; panel: boolean; log: boolean } = {
  now: 'off',
  /** 上体の折れの上限（render/posture.ts） */ clamp: true,
  /** 画面の隅に、武器・動き・補正の状態を出す */ panel: false,
  /** 戦いの状態が変わるたびに、1行の記録を出す（アドレスに ?debug=1&log=1） */ log: false,
};
/** つなぎの補間を切る（1撃のくり返しでも切る） */
export const unblended = () => CHECK.now === 'cut' || CHECK.now === 'loop';
/** 骨への補正（腰・足・両手持ち・のけぞりの上限）を切る */
export const uncorrected = () => CHECK.now === 'raw';
export const nextCheck = () => {
  const L = Object.keys(CHECKS) as Check[];
  CHECK.now = L[(L.indexOf(CHECK.now) + 1) % L.length];
};
