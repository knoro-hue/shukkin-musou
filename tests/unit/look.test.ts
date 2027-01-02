import { describe, expect, it } from 'vitest';
import css from '../../src/style.css?raw';
import chars from '../../src/font/chars.txt?raw';
import { STRIDE } from '../../src/render/cat';

const SRC = import.meta.glob<string>('../../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
describe('見た目', () => {
  it('ゲームで使う文字は、同梱の書体を作ったときの一覧に入っている（足りなければ tools/font/subset.py）', () => {
    const have = new Set(chars),
      miss = new Set<string>();
    for (const f of Object.values(SRC)) for (const c of f) if (c.charCodeAt(0) > 126 && !have.has(c)) miss.add(c);
    expect([...miss].join('')).toBe('');
  });
  it('画面の部品は藍1色の濃淡だけ（本筋の帯の金色と、体力などの棒、回復の数、行動順を除く）で、文字は14px以上', () => {
    expect(css.length).toBeGreaterThan(10000);
    // 目立たせるために色を変えてよいのは、本筋の帯と、体力・気力・リミット・体勢の棒と、回復した数と、行動順（味方は青、敵は赤）だけ
    const plain = css.replace(
      /[^{}]*(?:\.tale\b|\.bar\b|\.pop\.heal|#vital|#order)[^{}]*\{[^{}]*\}|@keyframes tale-glow/g,
      '',
    );
    expect(plain.length).toBeGreaterThan(css.length * 0.93);
    for (const m of plain.matchAll(/(?<=[:,( ])#([0-9a-f]{3,8})\b(?=[;,) ])/g)) {
      const h = m[1].length < 6 ? [...m[1]].map((c) => c + c).join('') : m[1];
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      expect(r <= g && g <= b, `${m[0]} は藍色ではない`).toBe(true);
    }
    for (const m of css.matchAll(/font(?:-size)?:[^;]*?\b(\d+)px/g))
      expect(Number(m[1]), m[0]).toBeGreaterThanOrEqual(14);
  });
  it('猫の歩幅は、走りのほうが大きい', () => {
    expect(STRIDE.walk).toBeGreaterThan(0.15);
    expect(STRIDE.run).toBeGreaterThan(STRIDE.walk);
    expect(STRIDE.run).toBeLessThan(2);
  });
});
