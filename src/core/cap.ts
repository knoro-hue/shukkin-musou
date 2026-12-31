/** 1秒に描く枚数の上限。画面の更新がこれより速くても、それ以上は描かない */
export type Cap = 30 | 60 | 120;
export const CAPS: Cap[] = [120, 60, 30];
/** 上限の1コマより、これだけ早く来た更新では描かない（ms） */
const SLACK = 5;
/** 画面の更新が上限より速いとき、このコマは描かずに待つか。描きすぎは端末を熱くし、かえって遅くする */
export const early = (ms: number, cap: Cap) => cap < 120 && ms < 1000 / cap - SLACK;
