import { clamp } from '../core/math';

/** 写す相手。y は床からの高さ、h は背の高さ */
export interface Body {
  x: number;
  y: number;
  z: number;
  h: number;
  /** 横幅の半分。省くと、背丈から決める */ w?: number;
}
export interface Framed {
  /** 見る先 */ x: number;
  y: number;
  z: number;
  /** 見る先からの水平の距離と、カメラの高さ */ dist: number;
  height: number;
}
/** 構図の画角（横画面で決めたもの）を、縦画面の縦の画角へ直す。広げ過ぎてゆがむ手前で止める */
export const tallFov = (fov: number, aspect: number) => {
  const k = Math.max(1, 0.66 / aspect);
  return Math.min(84, (Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 360) / Math.PI);
};
/** 斜め後ろの角度。2人が近いほど横へ開いて、主人公の背中で相手を隠さない */
export const shoulder = (gap: number) => 0.92 - 0.44 * clamp((gap - 1.2) / 2.8, 0, 1);

/** 画面の中で、人を収める範囲（中心 0、端 1）。上は行動順と体力、下は命令と字幕に重ならない所まで */
const ROOM = { side: 0.8, top: 0.52, low: -0.62 };
/** 命令を選ぶ間は、下の一覧の分だけ狭い */
const MENU = { side: 0.64, top: 0.42, low: -0.42 };

/**
 * 決めた向き（yaw と、見下ろす角度 pitch）のまま、全員の頭から足元までが画面に入る、見る先と距離を求める。
 * max まで引いても入らないときは、最後の1人（技の相手）を優先する
 */
export function frame(
  who: readonly Body[],
  yaw: number,
  pitch: number,
  fov: number,
  aspect: number,
  { min = 3.6, max = 13, menu = false } = {},
): Framed {
  const v = Math.tan((tallFov(fov, aspect) * Math.PI) / 360),
    R = menu ? MENU : ROOM,
    mid = (R.top + R.low) / 2,
    half = (R.top - R.low) / 2,
    s = Math.sin(yaw),
    c = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch),
    o = who[who.length - 1],
    // 頭の上には、与えたダメージの数字が出る分を空ける
    P = who
      .flatMap((b) => [
        { x: b.x, y: b.y, z: b.z, w: b.w ?? b.h * 0.24 },
        { x: b.x, y: b.y + b.h + (b === o ? 0.55 : 0.1), z: b.z, w: b.w ?? b.h * 0.24 },
      ])
      .map((q) => {
        const x = q.x - o.x,
          z = q.z - o.z,
          far = x * s + z * c;
        // 右・上・手前の成分
        const n = q.y * sp + far * cp;
        return { r: x * c - z * s, u: q.y * cp - far * sp + mid * v * n, n, w: q.w };
      });
  let r = 0,
    u = 0,
    d = min;
  // 横と縦それぞれで、両端がちょうど収まる位置と距離を解く
  const solve = (lo: (q: (typeof P)[0]) => number, hi: (q: (typeof P)[0]) => number, k: number) => {
      // (hi - m) <= (D - n) k と (m - lo) <= (D - n) k を満たす最小の D と、そのときの m
      const top = Math.max(...P.map((q) => hi(q) + q.n * k)),
        low = Math.min(...P.map((q) => lo(q) - q.n * k));
      return { D: (top - low) / (2 * k), m: (top + low) / 2 };
    },
    X = solve(
      (q) => q.r - q.w,
      (q) => q.r + q.w,
      v * aspect * R.side,
    ),
    Y = solve(
      (q) => q.u,
      (q) => q.u,
      v * half,
    );
  d = Math.max(min, X.D, Y.D);
  r = X.m;
  u = Y.m;
  if (d > max) {
    // 入り切らない。相手の側の端を守って、反対側を切る
    const T = P.slice(-2),
      kx = v * aspect * R.side,
      ky = v * half,
      fit = (m: number, k: number, lo: number, hi: number) => clamp(m, hi - max * k, lo + max * k);
    r = fit(r, kx, Math.min(...T.map((q) => q.r - q.w - q.n * kx)), Math.max(...T.map((q) => q.r + q.w + q.n * kx)));
    u = fit(u, ky, Math.min(...T.map((q) => q.u - q.n * ky)), Math.max(...T.map((q) => q.u + q.n * ky)));
    d = max;
  }
  // 収める範囲の中心が画面の中心とずれている分、見る先をずらす
  u -= mid * v * d;
  // 見る先は、カメラの正面 d の所
  return {
    x: o.x + r * c - u * sp * s,
    y: u * cp,
    z: o.z - r * s - u * sp * c,
    dist: d * cp,
    height: u * cp + d * sp,
  };
}
