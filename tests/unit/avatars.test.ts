import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AVATAR_IDS } from '../../src/config/avatars';

describe('用意した3Dモデル', () => {
  it('一覧とファイルがそろい、CC0 の表記があり、大きすぎない', () => {
    expect(readdirSync('public/models').sort()).toEqual(AVATAR_IDS.map((id) => `${id}.vrm`).sort());
    for (const id of AVATAR_IDS) {
      const f = `public/models/${id}.vrm`;
      expect(existsSync(f)).toBe(true);
      const b = readFileSync(f),
        j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
      expect(b.length, id).toBeLessThan(6_500_000);
      expect(b.readUInt32LE(8), id).toBe(b.length);
      expect(j.extensions.VRM.meta.licenseName, id).toBe('CC0');
    }
  });
});
