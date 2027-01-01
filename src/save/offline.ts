import { tidyKit } from './fetchkit';
import { shelved, stockAll } from './stock';

/** 電波が無くても遊べるように、残りの素材を裏で端末へ入れる。入れ物の係は tools/offline/sw.js */
type State = 'none' | 'busy' | 'ready' | 'stuck';
export const offline = { state: 'none' as State, /** 進み具合（0〜1） */ k: 0, changed: () => {} };
const set = (state: State, k: number) => {
  offline.state = state;
  offline.k = k;
  offline.changed();
};
/** 題名に出す短い知らせ */
export const offlineNote = () =>
  ({
    none: '',
    busy: `オフラインの準備中 ${Math.floor(offline.k * 100)}%`,
    ready: 'オフラインで遊べます',
    stuck: '電波のある所で、オフラインの準備の続きをします',
  })[offline.state];

const missing = (sw: ServiceWorker) =>
  new Promise<[string, number][]>((ok, no) => {
    const c = new MessageChannel();
    c.port1.onmessage = (e) => ok(e.data as [string, number][]);
    setTimeout(() => no(new Error('返事が無い')), 8000);
    sw.postMessage('missing', [c.port2]);
  });
const usable = () =>
  // 自動の確認（?debug）では使わない。前の版が残ると、直した物を確かめられない
  import.meta.env.PROD && 'serviceWorker' in navigator && !/[?&]debug/.test(location.search);
/** 題名を出す前に、前に入れた分がそろっているかを調べる。そろっていれば、始めから「遊べます」と出す */
export async function checkOffline(paths: string[]) {
  const sw = usable() ? navigator.serviceWorker.controller : null;
  if (!sw) return;
  const look = (async () => {
    const held = await Promise.all(paths.map(shelved));
    if (held.every(Boolean) && !(await missing(sw)).length) set('ready', 1);
  })();
  await Promise.race([look.catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
}
/** 足りない分を裏で端末へ入れる。paths は、人物や敵の素材 */
export async function goOffline(paths: string[]) {
  if (!usable()) {
    await stockAll(paths);
    return;
  }
  const S = navigator.serviceWorker,
    // そろっていると分かった後は、本当に足りない物が見つかるまで、準備中とは出さない
    busy = (k: number) => set('busy', k);
  try {
    const reg = await S.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
    // 新しい版が入る途中なら、入れ替わるまで待つ
    const next = reg.installing ?? reg.waiting;
    if (next && next.state !== 'activated') {
      if (offline.state !== 'ready') busy(0);
      await new Promise<void>((ok, no) => {
        next.addEventListener('statechange', () => {
          if (next.state === 'activated') ok();
          if (next.state === 'redundant') no(new Error('入れ替えに失敗'));
        });
      });
    }
    await S.ready;
    if (!S.controller)
      await new Promise<void>((ok) => {
        S.addEventListener('controllerchange', () => ok(), { once: true });
        setTimeout(ok, 8000);
      });
    const sw = S.controller;
    if (!sw) throw new Error('係が動いていない');
    const short = (await Promise.all(paths.map(shelved))).filter((q) => !q).length;
    if (short) busy(0);
    const held = await stockAll(paths),
      L = await missing(sw),
      all = L.reduce((n, [, size]) => n + size, 0),
      from = short ? 0.5 : 0;
    let got = 0;
    for (const [path, size] of L) {
      busy(from + ((1 - from) * got) / all);
      const r = await fetch(`${import.meta.env.BASE_URL}${path}`);
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      await r.arrayBuffer();
      got += size;
    }
    const ok = held && !(L.length && (await missing(sw)).length);
    // 前の版の素材は、新しい版が全部そろってから捨てる。途中で電波が切れても、前の版で開ける
    if (ok) await tidyKit();
    set(ok ? 'ready' : 'stuck', 1);
  } catch (e) {
    console.info('オフラインの準備ができませんでした', e);
    // 前に全部入れてあるなら、いま電波が無いだけ。遊べることに変わりはない
    if (offline.state !== 'ready') set('stuck', 0);
  }
}
