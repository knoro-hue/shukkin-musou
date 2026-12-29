import { describe, expect, it } from 'vitest';
import { helmet, sculpt, swing } from '../../src/render/sculpt';
import { reach, type Skull } from '../../src/render/strands';

const k: Skull = { c: [0, 1.5, 0], r: [0.085, 0.11, 0.1], eye: 1.488 },
  CUTS = ['wild', 'wolf', 'back', 'loose'] as const;

describe('毛束から作る髪', () => {
  it('土台が頭頂から生え際までをおおい、頭皮より内側に入らない', () => {
    const p = helmet(k).pos;
    let top = 0;
    for (let i = 0; i < p.length; i += 3) {
      top = Math.max(top, p[i + 1]);
      if (p[i + 1] > k.c[1]) expect(reach(k, p[i], p[i + 1], p[i + 2])).toBeGreaterThan(1);
    }
    expect(top).toBeGreaterThan(k.c[1] + k.r[1]);
  });
  it.each(CUTS)('%s：房が頭にめり込まず、面の向きの長さが1で、毛先は根元より下にある', (cut) => {
    const { add, face } = sculpt(cut, k, 0, 0),
      sway = swing(add.pos, add.uv, k),
      cap = helmet(k).pos.length / 3;
    expect(Math.max(...face)).toBe(add.pos.length / 3 - 1);
    expect(add.pos.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < add.nor.length; i += 3) expect(Math.hypot(...add.nor.slice(i, i + 3))).toBeCloseTo(1, 3);
    for (let i = cap; i < add.pos.length / 3; i++) {
      const [x, y, z] = add.pos.slice(i * 3, i * 3 + 3);
      if (y > k.c[1]) expect(reach(k, x, y, z)).toBeGreaterThan(0.98);
      // 放射状のトゲにならず、丸い輪郭に収まる
      if (y > k.c[1]) expect(reach(k, x, y, z)).toBeLessThan(1.75);
      expect(sway[i * 4]).toBeLessThanOrEqual(1.001);
    }
    for (let i = 0; i < cap; i++) expect(sway[i * 4]).toBe(0);
    const each = 17 * 8;
    for (let v = cap; v < add.pos.length / 3; v += each) {
      expect(add.pos[(v + each - 1) * 3 + 1]).toBeLessThan(add.pos[v * 3 + 1] + 0.05);
      expect(sway[v * 4]).toBe(0);
    }
  });
});
