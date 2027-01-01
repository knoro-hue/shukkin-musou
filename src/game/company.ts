import { Vector3 } from 'three';
import type { Focus } from '../render/camera';

/** 会話に出ている1人（1匹）。top は頭のてっぺん、low は必ず入れたい下の端の高さ、r は体の半径 */
export interface Guest {
  x: number;
  z: number;
  top: number;
  low: number;
  r: number;
}
type Sight = (from: Vector3, to: Vector3) => number;
const A = new Vector3(),
  B = new Vector3(),
  RAD = Math.PI / 180,
  /** 向きの差。左右の符号つき */ off = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * 会話の構図。2人の横から、向き合う star と back を1枚に収める。会話の間は、この構図のまま動かさない。
 * 机・仕切り・壁・ほかの人の体に隠れない所を、好みの順に探す。clear が false なら、だれかが少し隠れている
 */
export function gather(
  L: Guest[],
  star: Guest,
  back: Guest,
  aspect: number,
  lift: number,
  sight: Sight,
  free: (x: number, z: number) => boolean,
  /** 会話に入っていないが、すぐ近くに立っている人 */ others: Guest[] = [],
): { focus: Focus; clear: boolean } {
  const cx = L.reduce((n, q) => n + q.x, 0) / L.length,
    cz = L.reduce((n, q) => n + q.z, 0) / L.length,
    // 話す人から、聞く人のほうへ
    axis = Math.atan2(back.x - star.x, back.z - star.z),
    wide = Math.max(...L.map((q) => Math.hypot(q.x - cx, q.z - cz)));
  let best: { focus: Focus; clear: boolean } | null = null,
    most = -1e9;
  for (const far of [2.5, 2, 3.1])
    for (const turn of [1.35, 1.1, 1.57, 0.85, 0.6])
      for (const side of [1, -1])
        for (const up of [1.6, 2.05, 2.6]) {
          const d = wide + far - 0.4,
            yaw = axis + side * turn,
            x = cx + Math.sin(yaw) * d,
            z = cz + Math.cos(yaw) * d;
          if (!free(x, z)) continue;
          const aim = Math.atan2(cx - x, cz - z),
            seen = L.map((q) => {
              const dist = Math.hypot(q.x - x, q.z - z);
              return {
                q,
                dist,
                a: off(aim, Math.atan2(q.x - x, q.z - z)),
                w: Math.asin(Math.min(0.9, q.r / dist)),
              };
            });
          if (seen.some((o) => o.dist < 1.05 || Math.abs(o.a) > 1)) continue;
          const lo = Math.min(...seen.map((o) => o.a - o.w)),
            hi = Math.max(...seen.map((o) => o.a + o.w)),
            head = aim + (lo + hi) / 2,
            top = Math.max(...seen.map((o) => (o.q.top + 0.08 - up) / o.dist)),
            low = Math.min(...seen.map((o) => (o.q.low - up) / o.dist)),
            // 下の3割は、セリフの枠に隠れる
            half = Math.max(Math.tan((hi - lo) / 2 + 0.03) / aspect, (top - low) / 1.12),
            // 3人目や猫の入る分だけ、広く取る
            fov = (2 * Math.atan(half * 1.12)) / RAD,
            mid = top - half * 0.74;
          let score = -fov * 1.3 - Math.abs(turn - 1.35) * 22 - (up - 1.6) * 9 - Math.max(0, fov - 62) * 4,
            clear = fov < 74;
          // 手下や通行人が、カメラの目の前や、話している人の手前に立たないこと
          for (const n of others) {
            const dist = Math.hypot(n.x - x, n.z - z),
              a = off(aim, Math.atan2(n.x - x, n.z - z)),
              w = Math.asin(Math.min(0.9, n.r / Math.max(dist, 0.3)));
            if (dist < 0.8) score -= 60;
            for (const o of seen)
              if (dist < o.dist && Math.abs(a - o.a) < (w + o.w) * 0.8) {
                score -= o.q === star ? 70 : 35;
                clear = false;
              }
          }
          // 光線で調べるのは重い。もう勝てない向きは、ここで外す
          if (score <= most) continue;
          A.set(x, lift + up, z);
          for (const o of seen) {
            // 家具に隠れないこと
            for (const h of [o.q.top - 0.12, (o.q.top + o.q.low) / 2]) {
              B.set(o.q.x, lift + h, o.q.z);
              if (sight(A, B) < A.distanceTo(B) - o.q.r - 0.05) {
                score -= o.q === star ? 90 : 45;
                clear = false;
              }
            }
            // 手前の人の体に隠れないこと
            for (const n of seen)
              if (n !== o && n.dist < o.dist) {
                const over = (n.w + o.w) * 0.85 - Math.abs(n.a - o.a);
                // 手前が背の低い猫なら、奥の人は隠れない
                if (over > 0 && n.q.top > 0.9) {
                  score -= (over / o.w) * (o.q === star ? 60 : 30);
                  if (over > o.w * 0.7) clear = false;
                }
              }
          }
          if (score <= most) continue;
          most = score;
          const reach = d;
          best = {
            clear,
            focus: {
              x: x + Math.sin(head) * reach,
              z: z + Math.cos(head) * reach,
              y: lift + up + mid * reach,
              dist: reach,
              height: lift + up,
              yaw: head + Math.PI,
              fov: Math.min(78, Math.max(30, fov)),
              hard: true,
            },
          };
        }
  return (
    best ?? {
      clear: false,
      focus: {
        x: cx,
        z: cz,
        y: lift + 1.1,
        dist: wide + 1.6,
        height: lift + 2.4,
        yaw: axis + 0.5,
        fov: 62,
        hard: true,
      },
    }
  );
}
