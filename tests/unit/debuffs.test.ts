import { describe, expect, it } from 'vitest';
import { DEBUFF_IDS, WEAKEN } from '../../src/config/debuffs';
import { ELEMENT_IDS } from '../../src/config/elements';
import { allTechs, describe as tell, STYLES, type StyleId } from '../../src/config/moves';
import { newLife } from '../../src/life/life';
import { elementGlyph } from '../../src/ui/glyphs';

describe('技の弱体と、はじめの持ち物', () => {
  for (const id of Object.keys(STYLES) as StyleId[])
    it(`${id} は、技6のほかの全ての技が弱体を1つずつ持ち、説明に出る`, () => {
      const L = allTechs(id),
        last = L.pop()!;
      expect(WEAKEN[id]).toHaveLength(L.length);
      expect(new Set(WEAKEN[id]).size).toBeGreaterThanOrEqual(5);
      for (const m of L) {
        expect(DEBUFF_IDS).toContain(m.weaken);
        expect(tell(m)).toMatch(/低下|鈍足|出血|大技封じ|急所露出/);
      }
      // 技6は弱体の代わりに、いちばん重い一撃
      const top = Math.max(
        ...L.filter((m) => m.area === last.area || m.area === 'one').map((m) => m.dmg * m.hits.length),
      );
      expect(last.dmg).toBeGreaterThan(top * 1.6);
    });
  it('はじめは刀を持つ', () => expect(newLife(1).gear).toBe('harisen'));
  it('属性の絵は6つとも違う', () => expect(new Set(ELEMENT_IDS.map(elementGlyph)).size).toBe(6));
});
