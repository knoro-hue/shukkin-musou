import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HAIR_IDS, HAIRS, lookName } from '../../src/config/hairs';
import { reviveLife } from '../../src/life/life';
import { strands, type Skull } from '../../src/render/strands';
import { HERO_IDS, OUTFIT_IDS } from '../../src/config/heroes';

describe('髪型', () => {
  it('8種の名前が重ならず、髪を借りる素材がある', () => {
    expect(HAIR_IDS).toHaveLength(8);
    expect(new Set(HAIR_IDS.map((h) => HAIRS[h].name)).size).toBe(8);
    for (const h of HAIR_IDS) {
      const f = HAIRS[h].from;
      if (f)
        expect(
          [`src/people/${f}.bin`, `public/people/${f}.bin`].some((p) => existsSync(p)),
          f,
        ).toBe(true);
    }
    // 自分の髪と同じ素材なら、付け替えない
    expect(lookName('hayase', 'suit', 'sleek')).toBe('hayase-suit');
    expect(lookName('hayase', 'coat', 'mash')).toBe('hayase-coat~mash');
  });
  it('髪型のなかった頃の保存は、いつもの髪型になる', () => {
    expect(reviveLife({ day: 3 }).hair).toBe('own');
    expect(reviveLife({ day: 3, hair: 'mash' }).hair).toBe('mash');
    // なくなった髪型を選んでいた保存
    expect(reviveLife({ day: 3, hair: 'wild' as never }).hair).toBe('own');
    expect(reviveLife({ day: 3, hair: 'x' as never }).hair).toBe('own');
  });
  it('頭皮に沿う所は動かず、生え際から離れた先だけが揺れる', () => {
    const k: Skull = { c: [0, 1, 0], r: [0.1, 0.1, 0.1], eye: 0.99 },
      // 頭頂から額へ下り、目の下まで垂れる1束
      ys = [1.1, 1.08, 1.0, 0.95],
      zs = [0, 0.07, 0.11, 0.12],
      pos = ys.flatMap((y, i) => [0, y, zs[i], 0.01, y, zs[i]]),
      uv = ys.flatMap(() => [0.8, 0.1, 0.81, 0.1]),
      index = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6, 5, 7, 6],
      s = strands(pos, uv, index, k);
    expect([s[0], s[8]]).toEqual([0, 0]);
    expect(s[16]).toBeGreaterThan(0.2);
    expect(s[24]).toBe(1);
  });
});
describe('主人公の素材', () => {
  it('5人×服装8種の形と絵がそろい、面の数が上限に収まる', () => {
    for (const h of HERO_IDS)
      for (const o of OUTFIT_IDS) {
        const file = `public/people/${lookName(h, o)}`;
        expect(existsSync(`${file}.webp`), file).toBe(true);
        const b = readFileSync(`${file}.bin`);
        const head = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
        expect(head.i / 3, file).toBeLessThan(20_000);
        expect(Object.keys(head.bones)).toHaveLength(25);
      }
  });
});
