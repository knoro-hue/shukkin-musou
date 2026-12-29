import { describe, expect, it } from 'vitest';
import { NODE_IDS, RANK_MAX } from '../../src/config/arms';
import { WEAPONS } from '../../src/config/weapons';
import { GEARS, master } from '../../src/game/dojo';
import { pack, unpack, type Note } from '../../src/save/notes';

const note = (o: Partial<Note> = {}): Note => ({
  id: 'a',
  at: '2026-12-28T00:00:00.000Z',
  build: 'abc',
  hero: 'shino',
  gear: 'fists',
  key: 't1',
  move: '灰燼・双連撃',
  t: 0.94,
  phase: 'IMPACT',
  pose: 'key:kaijin@0.940',
  foes: 1,
  verdict: 'fix',
  tags: ['動き', 'カメラ'],
  text: '左の飛びひざが良い\n2行目 ---data "引用"',
  ...o,
});
describe('技の感想', () => {
  it('渡す文章から、書いたとおりに取り出せる', () => {
    const L = [note(), note({ id: 'b', gear: 'psy', key: 'arte', tags: [], text: '' })],
      back = unpack(pack(L, (g) => WEAPONS[g].name));
    expect(back.sort((a, b) => a.id.localeCompare(b.id))).toEqual(L);
  });
  it('壊れた行や、関係のない文章は飛ばす', () => {
    expect(unpack('ただの文章')).toEqual([]);
    expect(unpack(`---data\n{"id":1}\n{壊れた\n${JSON.stringify(note())}`)).toEqual([note()]);
  });
  it('木人道場の体は、全武器を極めている', () => {
    const l = master();
    expect(l.owned.length).toBe(GEARS.length);
    for (const g of GEARS) {
      expect(l.arms[g]!.rank).toBe(RANK_MAX);
      expect(l.arms[g]!.nodes.length).toBe(NODE_IDS.length);
    }
  });
});
