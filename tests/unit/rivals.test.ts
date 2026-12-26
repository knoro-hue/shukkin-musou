import { describe, expect, it } from 'vitest';
import { BOSSES } from '../../src/config/bosses';
import { HERO_IDS, HEROES } from '../../src/config/heroes';
import { JOKER, RIVALS } from '../../src/config/rivals';
import { WORLD } from '../../src/config/world';
import { jokerOut, NPCS } from '../../src/story/script';

const hpOf = (r: (typeof RIVALS)[number]) => r.hp ?? BOSSES[r.id as 'M' | 'C' | 'G'].hp;
describe('登場人物の名前と強さ', () => {
  it('仲間は5人', () => {
    expect(HERO_IDS.map((h) => HEROES[h].name.split(' ')[0])).toEqual(['吉田', '情野', '藤原', '野呂', '上間']);
    expect(WORLD.hero).toBe(HEROES[HERO_IDS[0]].name);
  });
  it('強敵は上から順に強く、会話相手の名前と一致する', () => {
    expect(RIVALS.map((r) => r.name)).toEqual(['永井', '長田', '尾崎', '西村', '木村', '飯干', '松浦']);
    for (let i = 1; i < RIVALS.length; i++) expect(hpOf(RIVALS[i])).toBeLessThan(hpOf(RIVALS[i - 1]));
    for (const r of RIVALS) {
      const n = NPCS.find((q) => q.id === r.id)!.name;
      expect(n).toContain(r.name);
      expect(n).toContain(r.post);
    }
  });
  it('ジョーカーは誰よりも強く、金曜の夜は必ずいて、朝はいない', () => {
    expect(JOKER.hp).toBeGreaterThan(Math.max(...Object.values(BOSSES).map((b) => b.hp), hpOf(RIVALS[0])));
    for (let d = 5; d < 100; d += 7) {
      expect(jokerOut(1, d, true)).toBe(true);
      expect(jokerOut(1, d, false)).toBe(false);
    }
    for (const a of [JOKER.ace, JOKER.jack, JOKER.queen, JOKER.king, JOKER.royal])
      expect(a.windup).toBeGreaterThanOrEqual(0.6);
  });
});
