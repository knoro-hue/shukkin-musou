/** モデルと服の素材を、端末に入れておく。中身を替えたら番号を上げると、次に開いたときに入れ直す */
const SHELF = 'shukkin-assets-1';
const going = new Map<string, Promise<ArrayBuffer>>();

/** 素材を取り出す。端末になければ取りに行き、次からは通信しない */
export function stocked(path: string): Promise<ArrayBuffer> {
  const url = `${import.meta.env.BASE_URL}${path}`,
    old = going.get(url);
  if (old) return old;
  const get = (async () => {
    // 端末の保存が使えない開き方でも、遊べるようにする
    const shelf = await (globalThis.caches?.open(SHELF) ?? Promise.resolve(null)).catch(() => null),
      kept = await shelf?.match(url).catch(() => undefined);
    if (kept) return kept.arrayBuffer();
    // 電波が途切れることがあるので、だめなら間をおいて2回までやり直す
    for (let n = 0; ; n++)
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${path}: ${r.status}`);
        await shelf?.put(url, r.clone()).catch(() => {});
        return await r.arrayBuffer();
      } catch (e) {
        if (n > 1) throw e;
        await new Promise((ok) => setTimeout(ok, 600 * (n + 1)));
      }
  })();
  going.set(url, get);
  const done = () => going.delete(url);
  get.then(done, done);
  return get;
}
/** 残りを、遊んでいる裏で1つずつ端末に入れる。古い版の素材は消す */
export async function stockAll(paths: string[]) {
  try {
    for (const k of await caches.keys()) if (k.startsWith('shukkin-assets-') && k !== SHELF) await caches.delete(k);
    await navigator.storage?.persist?.();
    const shelf = await caches.open(SHELF);
    for (const p of paths) if (!(await shelf.match(`${import.meta.env.BASE_URL}${p}`))) await stocked(p);
  } catch (e) {
    console.info('素材を端末に入れられませんでした', e);
  }
}
