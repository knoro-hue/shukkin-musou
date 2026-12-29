/** 選んだモデルを端末の中に残す。用意したものは id だけ、自分の VRM はファイルごと。外へは送らない */
const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const q = indexedDB.open('shukkin-avatar', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('file');
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
const run = async <T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const q = act(db.transaction('file', mode).objectStore('file'));
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    });
  } finally {
    db.close();
  }
};
export const keepAvatar = (b: ArrayBuffer | string) => run('readwrite', (s) => s.put(b, 'vrm'));
export const dropAvatar = () => run('readwrite', (s) => s.delete('vrm'));
export const keptAvatar = () => run<ArrayBuffer | string | undefined>('readonly', (s) => s.get('vrm'));
