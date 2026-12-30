export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  off?: boolean;
  /** カメラも通さない高い壁 */ tall?: boolean;
  /** 走っている車。自動移動の道探しでは数えない */ moving?: boolean;
  /** 立っている人。ふさがれていたら、すぐ前まで行って話す */ person?: boolean;
}
export interface Point {
  x: number;
  z: number;
}

/** 円を箱の外へ押し出す。戻り値は当たったかどうか */
export function pushOut(p: Point, r: number, b: Box): boolean {
  if (b.off) return false;
  const cx = Math.max(b.minX, Math.min(p.x, b.maxX)),
    cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
  const dx = p.x - cx,
    dz = p.z - cz,
    d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    p.x = cx + (dx / d) * r;
    p.z = cz + (dz / d) * r;
  } else {
    // 中心が箱の中に入った場合は最も近い辺へ
    const l = p.x - b.minX,
      ri = b.maxX - p.x,
      n = p.z - b.minZ,
      f = b.maxZ - p.z,
      m = Math.min(l, ri, n, f);
    if (m === l) p.x = b.minX - r;
    else if (m === ri) p.x = b.maxX + r;
    else if (m === n) p.z = b.minZ - r;
    else p.z = b.maxZ + r;
  }
  return true;
}

/** 壁と障害物の解決。範囲の固定を最後に行うので、押し合いでも外へは出ない */
export function resolve(p: Point, r: number, boxes: readonly Box[], bounds: Box): { wall: boolean; box: Box | null } {
  let hit: Box | null = null;
  for (let pass = 0; pass < 2; pass++) for (const b of boxes) if (pushOut(p, r, b)) hit = b;
  const x = p.x,
    z = p.z;
  p.x = Math.max(bounds.minX + r, Math.min(p.x, bounds.maxX - r));
  p.z = Math.max(bounds.minZ + r, Math.min(p.z, bounds.maxZ - r));
  return { wall: x !== p.x || z !== p.z, box: hit };
}
