import { describe, expect, it } from 'vitest';
import { VOICES } from '../../src/audio/voices';
import { ARTES } from '../../src/config/artes';
import { BOSS_ORDER } from '../../src/config/bosses';
import { HERO_IDS } from '../../src/config/heroes';
import { STYLES } from '../../src/config/moves';
import { JOKER, RIVALS } from '../../src/config/rivals';
import { SPECIALS } from '../../src/config/specials';

const files = import.meta.glob('/public/voice/*.mp3', { query: '?url' });
describe('声', () => {
  it('主人公は、全ての技・必殺技・奥義の名前と掛け声を言える', () => {
    const names = [
      ...Object.values(STYLES).flatMap((s) => s.techs.map((m) => m.name)),
      ...Object.values(SPECIALS).flatMap((L) => L.map((d) => d.name)),
      ...Object.values(ARTES).map((d) => d.name),
      ...['intro', 'start', 'atk', 'end', 'hurt', 'win'],
    ];
    for (const id of HERO_IDS)
      expect(
        names.filter((n) => !VOICES[id][n]?.length),
        id,
      ).toEqual([]);
  });
  it('強敵は全員、始まり・大技・崩れ・倒れの声がある', () => {
    for (const id of [...RIVALS.map((r) => r.id), ...BOSS_ORDER, JOKER.id, 'hiruma', 'mido'])
      for (const k of ['start', 'big', 'hurt', 'down'])
        expect(VOICES[id]?.[k]?.length, `${id} ${k}`).toBeGreaterThan(0);
  });
  it('音源があり、1つの声は長すぎない', () => {
    for (const [id, t] of Object.entries(VOICES)) {
      expect(`/public/voice/${id}.mp3` in files, id).toBe(true);
      for (const [k, L] of Object.entries(t)) for (const [, sec] of L) expect(sec, `${id} ${k}`).toBeLessThan(4.6);
    }
  });
});
