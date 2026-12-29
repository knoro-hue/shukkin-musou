/**
 * 床に重ねる光と跡の高さ（m）。街の床には、赤い舗装や点字ブロックの厚み（4.8cm まで）があるので、
 * その上に置く。下から、照り返し → ひび・穴 → 円陣と裂け目 → 輪 の順に重なる
 */
export const GROUND = { glow: 0.056, crack: 0.06, circle: 0.064, ring: 0.07 } as const;
/**
 * 立体の光を、奥行きの比べ合いのときだけ m メートル手前にあるとみなす。
 * 地面すれすれの稲妻や炎の下半分が、床や段差に入り込んで切れるのを防ぐ。見える場所と大きさは変わらない。
 * カメラの一番近い面（0.25m）から決まる係数を使う
 */
export const nearer = (vertex: string, m = 0.35) =>
  vertex.replace(/}\s*$/, ` gl_Position.z -= ${(m * 0.5).toFixed(3)} / max(gl_Position.w, .6); }`);
