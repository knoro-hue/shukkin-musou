import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../../src/save/carry';
import { store } from '../../src/save/save';

describe('セーブを移す', () => {
  it('写した文字から、同じ記録に戻る。改行が混ざってもよい', async () => {
    store.data.settings.volume = 0.3;
    const t = await pack();
    expect(await unpack(t)).toEqual(JSON.parse(JSON.stringify(store.data)));
    expect(await unpack(`${t.slice(0, 20)}\n ${t.slice(20)}\n`)).toEqual(JSON.parse(JSON.stringify(store.data)));
  });
  it('壊れた文字や、途中で切れた文字は受け付けない', async () => {
    const t = await pack();
    for (const q of ['', 'あいう', t.slice(0, -30), t.slice(10)]) expect(await unpack(q)).toBeNull();
  });
});
