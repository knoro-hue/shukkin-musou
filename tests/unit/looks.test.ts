// @ts-expect-error 型は入れていないが、vitest は Node で動く
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_IDS, lookName, OUTFIT_IDS } from '../../src/config/heroes';

describe('主人公の素材', () => {
  it('5人×服装4種の形と絵がそろい、面の数が上限に収まる', () => {
    for (const h of HERO_IDS)
      for (const o of OUTFIT_IDS) {
        const file = `public/people/${lookName(h, o)}`;
        expect(existsSync(`${file}.webp`), file).toBe(true);
        const b = readFileSync(`${file}.bin`);
        const head = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
        expect(head.i / 3, file).toBeLessThan(18_500);
        expect(Object.keys(head.bones)).toHaveLength(25);
      }
  });
});
