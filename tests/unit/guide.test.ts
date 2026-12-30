import FILES from 'virtual:voices';
import { describe, expect, it } from 'vitest';
import { WORDS } from '../../src/config/guide';
import { Guide } from '../../src/game/guide';

describe('もちゃの吹き出し', () => {
  it('呼ばれるまで黙っていて、話し終えたら消える', () => {
    const g = new Guide();
    for (let i = 0; i < 600; i++) g.update(0.1, true);
    expect(g.now).toBeNull();
    g.speak('street');
    g.update(0.1, true);
    expect(g.now).toBe('street');
    for (let i = 0; i < 200; i++) g.update(0.1, true);
    expect(g.now).toBeNull();
  });
  it('話せない場面に変わったら、すぐ消える', () => {
    const g = new Guide();
    g.speak('seat');
    g.update(0.1, false);
    expect(g.now).toBeNull();
  });
  it('声は持たない', () => {
    expect(FILES.mocha).toBeUndefined();
    expect(Object.values(WORDS).every((t) => t.includes('にゃ'))).toBe(true);
  });
});
