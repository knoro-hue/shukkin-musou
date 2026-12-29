import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AVATAR_IDS, AVATARS, TRIMS } from '../../src/config/avatars';
import { OUTFIT_IDS } from '../../src/config/heroes';
import { toHex, toHsv } from '../../src/ui/palette';

describe('用意した3Dモデル', () => {
  it('一覧とファイルがそろい、CC0 の表記があり、大きすぎない', () => {
    expect(readdirSync('public/models').sort()).toEqual(AVATAR_IDS.flatMap((id) => [`${id}.vrm`, `${id}.webp`]).sort());
    for (const id of AVATAR_IDS) {
      const f = `public/models/${id}.vrm`;
      expect(existsSync(f)).toBe(true);
      const b = readFileSync(f),
        j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
      expect(b.length, id).toBeLessThan(5_500_000);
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
      for (const part of [/_Face_\d+_SKIN/, /Body_\d+_SKIN/, /FaceBrow/, /EyeIris/, /Tops/, /HairBack/])
        expect(
          names.some((n) => part.test(n)),
          `${id} ${part}`,
        ).toBe(true);
    }
  });
  it('服の型紙2種×服装8種の形と絵がそろい、面の数が上限に収まる', () => {
    expect(readdirSync('public/people')).toHaveLength(2 * 8 * 2);
    for (const c of ['f', 'm'])
      for (const o of OUTFIT_IDS) {
        const file = `public/people/${c}-${o}`;
        expect(existsSync(`${file}.webp`), file).toBe(true);
        const b = readFileSync(`${file}.bin`),
          head = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
        expect(head.i / 3, file).toBeLessThan(20_000);
        expect(Object.keys(head.bones)).toHaveLength(25);
      }
  });
  it('名前が重ならず、強さの差は小さい', () => {
    expect(new Set(AVATAR_IDS.map((k) => AVATARS[k].name)).size).toBe(AVATAR_IDS.length);
    for (const k of AVATAR_IDS) expect(Math.abs(AVATARS[k].speed * AVATARS[k].power - 1), k).toBeLessThan(0.12);
  });
  it('パレットの色は、行って戻っても変わらない', () => {
    for (const h of ['#ff0000', '#3a7fd5', '#808080', '#000000', '#f0e6c8']) expect(toHex(...toHsv(h))).toBe(h);
  });
});
