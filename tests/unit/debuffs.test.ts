import { describe, expect, it } from 'vitest';
import { chips, effect, EFFECT_IDS, TECH_EFFECTS, wane, type Worn } from '../../src/config/debuffs';
import { ELEMENT_IDS } from '../../src/config/elements';
import { allTechs, brief, detail, STYLES, type StyleId } from '../../src/config/moves';
import { newLife } from '../../src/life/life';
import { elementGlyph } from '../../src/ui/glyphs';

const ids = Object.keys(STYLES) as StyleId[];
describe('技の効果と、はじめの持ち物', () => {
  it('25の技の効果は、どれも違う', () => {
    const all = ids.flatMap((id) => TECH_EFFECTS[id]);
    expect(all).toHaveLength(25);
    expect(new Set(all).size).toBe(25);
    expect(new Set(EFFECT_IDS.map((k) => effect(k).name)).size).toBe(EFFECT_IDS.length);
  });
  for (const id of ids)
    it(`${id} は、技6のほかの全ての技が効果を1つずつ持ち、詳しい説明に出る`, () => {
      const L = allTechs(id),
        last = L.pop()!;
      expect(L.map((m) => m.effect)).toEqual(TECH_EFFECTS[id]);
      for (const m of L) expect(detail(id, m).map(([k]) => k)).toContain(brief(m));
      // 技6は効果の代わりに、いちばん重い一撃
      const top = Math.max(
        ...L.filter((m) => m.area === last.area || m.area === 'one').map((m) => m.dmg * m.hits.length),
      );
      expect(last.dmg).toBeGreaterThan(top * 1.6);
    });
  it('効果は手番ごとに減り、0になると消える', () => {
    const q: Worn = { atk: 2, focus: 1 };
    expect(chips(q)).toBe('攻↓2 集中');
    wane(q);
    expect(q).toEqual({ atk: 1 });
    wane(q);
    expect(chips(q)).toBe('');
  });
  it('はじめは刀を持つ', () => expect(newLife(1).gear).toBe('harisen'));
  it('属性は、火・氷・雷・風・光・闇の6つで、絵はどれも違う', () => {
    expect(ELEMENT_IDS).toEqual(['fire', 'water', 'bolt', 'wind', 'light', 'dark']);
    expect(new Set(ELEMENT_IDS.map(elementGlyph)).size).toBe(6);
  });
});
