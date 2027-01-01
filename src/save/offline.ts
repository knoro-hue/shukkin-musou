import { tidyKit } from './fetchkit';
import { shelved, stocked, tidyShelf } from './stock';

/**
 * 電波が無くても遊べるように、全部の素材を端末へ入れる。勝手には始めず、題名のボタンを押したときだけ行う。
 * 入れ物の係は tools/offline/sw.js
 */
type State = 'none' | 'busy' | 'ready' | 'stuck';
export const offline = {
  state: 'none' as State,
  /** 進み具合（0〜1） */ k: 0,
  /** この開き方で使えるか */ able: false,
  changed: () => {},
  /** 全部のダウンロードを始める */ start: () => {},
};
const set = (state: State, k: number) => {
  offline.state = state;
  offline.k = k;
  offline.changed();
};

const missing = (sw: ServiceWorker) =>
  new Promise<[string, number][]>((ok, no) => {
    const c = new MessageChannel();
    c.port1.onmessage = (e) => ok(e.data as [string, number][]);
    setTimeout(() => no(new Error('返事が無い')), 8000);
    sw.postMessage('missing', [c.port2]);
  });
/** 新しい版が入る途中なら、入れ替わるまで待つ */
async function settled(reg: ServiceWorkerRegistration) {
  const next = reg.installing ?? reg.waiting;
  if (!next || next.state === 'activated') return;
  await new Promise<void>((ok, no) => {
    next.addEventListener('statechange', () => {
      if (next.state === 'activated') ok();
      if (next.state === 'redundant') no(new Error('入れ替えに失敗'));
    });
  });
}
const whole = async (paths: string[], sw: ServiceWorker) =>
  (await Promise.all(paths.map(shelved))).every(Boolean) && !(await missing(sw)).length;
/** 前の版の素材を消す。新しい版が全部そろってから呼ぶ。途中で電波が切れても、前の版で開ける */
const tidy = () => Promise.all([tidyKit(), tidyShelf()]);

/** 前に入れた分が、いまも全部そろっているかを調べる。paths は、人物や敵の素材 */
export async function checkOffline(paths: string[]) {
  // 自動の確認（?debug）では使わない。前の版が残ると、直した物を確かめられない
  offline.able =
    import.meta.env.PROD && 'serviceWorker' in navigator && 'caches' in window && !/[?&]debug/.test(location.search);
  offline.changed();
  if (!offline.able) return;
  const sw = navigator.serviceWorker.controller;
  if (!sw) {
    // 全部のダウンロードをしていない人。要らなくなった物だけを片づける
    void tidy();
    return;
  }
  const look = whole(paths, sw).then((ok) => ok && set('ready', 1));
  await Promise.race([look.catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
  // 新しい版が出ていれば、その分までそろっているかを見直す
  void (async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    await settled(reg);
    const now = navigator.serviceWorker.controller;
    if (!now || offline.state === 'busy') return;
    if (await whole(paths, now)) {
      set('ready', 1);
      await tidy();
    } else set('none', 0);
  })().catch(() => {});
}
/** 足りない分を、全部端末へ入れる。途中で止まっても、次は続きから */
export async function goOffline(paths: string[]) {
  if (!offline.able || offline.state === 'busy' || offline.state === 'ready') return;
  const S = navigator.serviceWorker;
  set('busy', 0);
  try {
    await navigator.storage?.persist?.();
    const reg = await S.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
    await settled(reg);
    await S.ready;
    if (!S.controller)
      await new Promise<void>((ok) => {
        S.addEventListener('controllerchange', () => ok(), { once: true });
        setTimeout(ok, 8000);
      });
    const sw = S.controller;
    if (!sw) throw new Error('係が動いていない');
    const held = await Promise.all(paths.map(shelved)),
      // 人物や敵は、1つおよそ2.5MB
      jobs: [number, () => Promise<unknown>][] = [
        ...paths.filter((_, i) => !held[i]).map((p): [number, () => Promise<unknown>] => [2.5e6, () => stocked(p)]),
        ...(await missing(sw)).map(([path, size]): [number, () => Promise<unknown>] => [
          size,
          async () => {
            const r = await fetch(`${import.meta.env.BASE_URL}${path}`);
            if (!r.ok) throw new Error(`${path}: ${r.status}`);
            return r.arrayBuffer();
          },
        ]),
      ],
      all = jobs.reduce((n, [size]) => n + size, 0);
    let got = 0;
    for (const [size, run] of jobs) {
      await run();
      set('busy', (got += size) / all);
    }
    if (!(await whole(paths, sw))) throw new Error('端末に入りきらない');
    await tidy();
    set('ready', 1);
  } catch (e) {
    console.info('全部のダウンロードができませんでした', e);
    set('stuck', 0);
  }
}
