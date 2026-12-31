/**
 * 重さの記録。端末の上でしか起きない引っかかりを、後から読めるように残す。
 * 半秒ごとの枚数・計算・描画の時間と、その間に裏で始めた仕事を、直近の3分だけ持つ
 */
interface Row {
  at: number;
  text: string;
}
const KEEP = 180_000;
class Journal {
  private rows: Row[] = [];
  /** 起きたことを1行残す */
  note(text: string) {
    const at = performance.now();
    this.rows.push({ at, text });
    while (this.rows.length && at - this.rows[0].at > KEEP) this.rows.shift();
  }
  /** 裏の仕事の、始めと終わりを残す */
  async span<T>(name: string, run: () => Promise<T>): Promise<T> {
    const t = performance.now();
    this.note(`始め：${name}`);
    try {
      return await run();
    } finally {
      this.note(`終わり：${name} ${Math.round(performance.now() - t)}ms`);
    }
  }
  text(): string {
    const { innerWidth: w, innerHeight: h, devicePixelRatio: d } = window;
    return [
      `${navigator.userAgent}`,
      `画面 ${w}x${h} x${d}　${matchMedia('(display-mode: standalone)').matches ? 'ホーム画面から' : 'ブラウザ'}`,
      ...this.rows.map((r) => `${(r.at / 1000).toFixed(1)} ${r.text}`),
    ].join('\n');
  }
}
export const journal = new Journal();
