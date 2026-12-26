/** 行動順。待ちが0になった者から動き、動くと、速さに応じた待ちが付く */
export interface Turn {
  key: number;
  /** 速さ。大きいほど早く番が回る */ pace: number;
  wait: number;
}
const first = (L: Turn[]) => L.reduce((a, b) => (b.wait < a.wait - 1e-9 ? b : a));

/** 次に動く者を決め、全員の待ちをその分だけ進める */
export function nextTurn(L: Turn[]): Turn {
  const t = first(L),
    w = t.wait;
  for (const q of L) q.wait -= w;
  return t;
}
/** 行動した。weight は行動の重さ */
export const spend = (t: Turn, weight = 1) => {
  t.wait = weight / t.pace;
};
/** この先の n 手の順番 */
export function forecast(L: Turn[], n: number): number[] {
  if (!L.length) return [];
  const C = L.map((q) => ({ ...q }));
  return Array.from({ length: n }, () => {
    const t = nextTurn(C);
    spend(t);
    return t.key;
  });
}
