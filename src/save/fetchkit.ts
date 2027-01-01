import INDEX from 'virtual:kit';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { putKit } from './kit';
import { KIT, prune, stocked } from './stock';

/** 素材をすべて取り寄せる。端末に入っていれば通信しない。step には進み具合（0〜1）を渡す */
export async function loadKit(step: (k: number) => void = () => {}) {
  const L = Object.entries(INDEX),
    all = L.reduce((s, [, q]) => s + q.size, 0);
  let got = 0;
  await Promise.all(
    L.map(async ([key, q]) => {
      const b = new Uint8Array(await stocked(`kit/${q.file}`, KIT));
      putKit(key, q.zip ? (gunzipSync(b) as Uint8Array<ArrayBuffer>) : b);
      step((got += q.size) / all);
    }),
  );
}
/** 前の版の素材を消す */
export const tidyKit = () =>
  prune(
    KIT,
    Object.values(INDEX).map((q) => `kit/${q.file}`),
  );
