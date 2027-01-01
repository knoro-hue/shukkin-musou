/** ホーム画面への追加。Android は、その場で追加の窓を開ける。iPhone は、手順を案内するしかない */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}
let ready: InstallPrompt | null = null;
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ready = e as InstallPrompt;
  });

/** もう、ホーム画面から開いているか */
export const installed = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true ||
  matchMedia('(display-mode: standalone)').matches;
/** 追加の窓を開く。開けない端末では false */
export const install = () => {
  if (!ready) return false;
  void ready.prompt();
  // 1度しか使えない
  ready = null;
  return true;
};
/** 端末ごとの手順 */
export const installSteps = (): string[] =>
  /android/i.test(navigator.userAgent)
    ? ['ブラウザの右上の「︙」を押す', '「ホーム画面に追加」を選ぶ', '「追加」を押す']
    : [
        '画面の下か上の、共有ボタン（四角から矢印が上へ出ている絵）を押す。見当たらなければ、先に「…」を押す',
        '一覧を下へ送り、「ホーム画面に追加」を選ぶ',
        '右上の「追加」を押す',
      ];
