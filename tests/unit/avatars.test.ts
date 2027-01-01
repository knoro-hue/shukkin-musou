import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AVATAR_IDS, AVATARS } from '../../src/config/avatars';
import { HAIR_IDS, HAIRS } from '../../src/config/hairs';
import { OUTFIT_IDS } from '../../src/config/heroes';
import { newLife } from '../../src/life/life';
import { payHair } from '../../src/life/salon';
import { unseal } from '../../src/render/vault';
import { toHex, toHsv } from '../../src/ui/palette';

describe('主人公の3Dモデル', () => {
  it('1体だけがあり、大きすぎず、そのままでは VRM として開けない', async () => {
    expect(AVATAR_IDS).toEqual(['hero']);
    expect(readdirSync('public/models')).toEqual(['hero.bin']);
    const b = readFileSync('public/models/hero.bin');
    expect(b.length).toBeLessThan(5_500_000);
    for (const mark of ['glTF', 'VRM', 'Quanstella']) expect(b.includes(mark), mark).toBe(false);
  });
  it('開けると、塗りと表情に使う部品がそろっている。耳飾りは無い', async () => {
    const b = Buffer.from(await unseal(new Uint8Array(readFileSync('public/models/hero.bin')).buffer)),
      j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()),
      names = (j.materials as { name: string }[]).map((m) => m.name),
      shapes = j.meshes.flatMap((m: { extras?: { targetNames?: string[] } }) => m.extras?.targetNames ?? []);
    for (const part of [
      /_Face_\d+_SKIN/,
      /Body_\d+_SKIN/,
      /FaceBrow/,
      /EyeIris/,
      /EyeWhite/,
      /Eyelash/,
      /Hair_Front/,
      /Hero_Hair$/,
    ])
      expect(
        names.some((n) => part.test(n)),
        String(part),
      ).toBe(true);
    for (const s of ['_BRW_Angry', '_EYE_Angry', '_EYE_Joy', '_MTH_Fun', '_BRW_Sorrow', '_EYE_Sorrow', '_MTH_Down'])
      expect(
        shapes.some((n: string) => n.endsWith(s)),
        s,
      ).toBe(true);
    expect(j.meshes.some((m: { name: string }) => /Headparts/.test(m.name))).toBe(false);
  });
  it('髪型は5種。名前が重ならず、短いほど毛先が高い', () => {
    expect(new Set(HAIR_IDS.map((k) => HAIRS[k].name)).size).toBe(5);
    expect(HAIRS.long.tips).toBeNull();
    expect(HAIRS.semi.tips.back).toBeLessThan(HAIRS.bob.tips.back);
    expect(HAIRS.bob.tips.back).toBeLessThan(HAIRS.short.tips.back);
  });
  it('美容院は、代金が足りるときだけ払える', () => {
    const l = newLife(1);
    l.money = HAIRS.bob.price;
    expect(payHair(l, 'bob')).toBe('');
    expect(l.money).toBe(0);
    expect(payHair(l, 'bob')).not.toBe('');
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
