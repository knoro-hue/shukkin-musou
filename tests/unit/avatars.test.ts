import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AVATAR_IDS, TRIMS } from '../../src/config/avatars';
import { DYE_IDS, DYES } from '../../src/config/dyes';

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
  it('染める髪と飾りを、全モデルで見分けられる。部品の名前もそろっている', () => {
    for (const id of AVATAR_IDS) {
      const b = readFileSync(`public/models/${id}.vrm`),
        j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()),
        names = (j.materials as { name: string }[]).map((m) => m.name),
        hair = names.filter((n) => /HAIR/.test(n)),
        trim = hair.filter((n) => TRIMS.test(`${id}-${n}`));
      expect(trim.length, id).toBe(id === 'fumiriya' ? 0 : 1);
      expect(hair.length, id).toBeGreaterThan(trim.length);
      for (const part of [/_Face_\d+_SKIN/, /Body_\d+_SKIN/, /FaceBrow/, /HairBack/])
        expect(
          names.some((n) => part.test(n)),
          `${id} ${part}`,
        ).toBe(true);
    }
  });
  it('髪の色は、元の色のほかは全部ちがう色', () => {
    const hex = DYE_IDS.map((k) => DYES[k].hex);
    expect(hex[0]).toBe('');
    expect(new Set(hex).size).toBe(hex.length);
    for (const h of hex.slice(1)) expect(h).toMatch(/^#[0-9a-f]{6}$/);
  });
});
