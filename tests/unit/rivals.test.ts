import { titled } from '../../src/config/foearms';
import { describe, expect, it } from 'vitest';
import { BOSSES } from '../../src/config/bosses';
import { JOKER, RIVALS, VILLAINS } from '../../src/config/rivals';
import { newLife } from '../../src/life/life';
import { jokerOf, jokerOut, NPCS } from '../../src/story/script';

const hpOf = (r: (typeof RIVALS)[number]) => r.hp ?? BOSSES[r.id as 'M' | 'C' | 'G'].hp;
describe('登場人物の名前と強さ', () => {
  it('強敵は役職の順に強く、リーダーは本筋で戦う順に強くなる。名前は会話相手と一致する', () => {
    expect(RIVALS.map((r) => r.name)).toEqual([
      '永井',
      '松浦',
      '尾崎',
      '佐久間',
      '喜田村',
      '飯打',
      '飯星',
      '長島',
      '前島',
    ]);
    // 尾崎は、盾をなくした代わりに体力だけが飛び抜けて多い
    const lead = RIVALS.filter((r) => r.post === 'リーダー'),
      rest = [...RIVALS.filter((r) => r.id !== 'C' && r.post !== 'リーダー'), ...[...lead].reverse()];
    for (let i = 1; i < rest.length; i++) expect(hpOf(rest[i])).toBeLessThan(hpOf(rest[i - 1]));
    expect(BOSSES.C.hp).toBeGreaterThan(BOSSES.M.hp);
    for (const r of RIVALS) {
      const n = NPCS.find((q) => q.id === r.id)!.name;
      expect(n).toContain(r.name);
      expect(n).toContain(r.post);
    }
  });
  it('役職は、オフィサー5人・リーダー5人・エグゼクティブ・オフィサー3人・ジョーカー2人', () => {
    const of = (post: string) =>
      NPCS.filter((n) => n.name.startsWith(`${post} `))
        .map((n) => n.name.split(' ')[1])
        .sort();
    expect(of('オフィサー')).toEqual(['日向', '小和朽', '坂巻', '村瀬', '佐野'].sort());
    expect(of('リーダー')).toEqual(['喜田村', '前島', '飯打', '飯星', '長島'].sort());
    expect(of('エグゼクティブ・オフィサー')).toEqual(['松浦', '尾崎', '佐久間'].sort());
    expect(of('ジョーカー')).toEqual(['西尾', '小山'].sort());
  });
  it('ジョーカーは夜ごとに1人だけ。必ず出る週は、2人が交互に出る', () => {
    for (let d = 1; d < 365; d++) {
      const l = newLife(3);
      l.day = d;
      const n = NPCS.filter((q) => q.foe === 'joker' && q.when!(l, true)).length;
      expect(n).toBe(jokerOut(3, d, true) ? 1 : 0);
    }
    expect([22, 50, 78, 106].map((d) => jokerOf(3, d))).toEqual([0, 1, 0, 1]);
  });
  it('ジョーカーは誰よりも強く、4週に一度は必ずいて、朝はいない', () => {
    expect(JOKER.hp).toBeGreaterThan(Math.max(...Object.values(BOSSES).map((b) => b.hp), hpOf(RIVALS[0])));
    for (let d = 22; d < 365; d += 28) {
      expect(jokerOut(1, d, true)).toBe(true);
      expect(jokerOut(1, d, false)).toBe(false);
    }
    // 役職のある相手だけが、最終奥義を持つ
    expect([...RIVALS, ...VILLAINS].every((r) => titled(`${r.post} ${r.name}`))).toBe(true);
    expect(JOKER.names.every(titled)).toBe(true);
    expect(['通行人', '同僚', 'メイドさん', '旅行者'].some(titled)).toBe(false);
  });
});
