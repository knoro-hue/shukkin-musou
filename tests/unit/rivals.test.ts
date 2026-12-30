import { describe, expect, it } from 'vitest';
import { BOSSES } from '../../src/config/bosses';
import { JOKER, RIVALS } from '../../src/config/rivals';
import { jokerOut, NPCS } from '../../src/story/script';

const hpOf = (r: (typeof RIVALS)[number]) => r.hp ?? BOSSES[r.id as 'M' | 'C' | 'G'].hp;
describe('登場人物の名前と強さ', () => {
  it('強敵は上から順に強く、会話相手の名前と一致する', () => {
    expect(RIVALS.map((r) => r.name)).toEqual(['永井', '長田', '尾崎', '西村', '木村', '飯干', '松浦']);
    // 尾崎は、盾をなくした代わりに体力だけが飛び抜けて多い
    const rest = RIVALS.filter((r) => r.id !== 'C');
    for (let i = 1; i < rest.length; i++) expect(hpOf(rest[i])).toBeLessThan(hpOf(rest[i - 1]));
    expect(BOSSES.C.hp).toBeGreaterThan(BOSSES.M.hp);
    for (const r of RIVALS) {
      const n = NPCS.find((q) => q.id === r.id)!.name;
      expect(n).toContain(r.name);
      expect(n).toContain(r.post);
    }
  });
  it('ジョーカーは誰よりも強く、4週に一度は必ずいて、朝はいない', () => {
    expect(JOKER.hp).toBeGreaterThan(Math.max(...Object.values(BOSSES).map((b) => b.hp), hpOf(RIVALS[0])));
    for (let d = 22; d < 365; d += 28) {
      expect(jokerOut(1, d, true)).toBe(true);
      expect(jokerOut(1, d, false)).toBe(false);
    }
    expect(JOKER.acts.king.dmg).toBeGreaterThan(JOKER.acts.ace.dmg);
  });
});
