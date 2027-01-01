import { filesOf } from '../../src/audio/voice';
import { MEW } from '../../src/config/voice';
import { describe, expect, it } from 'vitest';
import { WORDS } from '../../src/config/guide';
import { Guide } from '../../src/game/guide';

describe('もちゃの吹き出し', () => {
  it('呼ばれるまで黙っていて、話し終えたら消える', () => {
    const g = new Guide();
    for (let i = 0; i < 600; i++) g.update(0.1, true);
    expect(g.now).toBeNull();
    g.speak('hello');
    g.update(0.1, true);
    expect(g.now).toBe('hello');
    for (let i = 0; i < 200; i++) g.update(0.1, true);
    expect(g.now).toBeNull();
  });
  it('話せない場面に変わったら、すぐ消える', () => {
    const g = new Guide();
    g.speak('hello');
    g.update(0.1, false);
    expect(g.now).toBeNull();
  });
  it('歩いている間の吹き出しは、声を持たない', () => {
    for (const k of Object.keys(WORDS)) expect(filesOf(MEW, `tip-${k}`)).toEqual([]);
    expect(Object.values(WORDS).every((t) => t.includes('にゃ'))).toBe(true);
  });
});
