import { playOn } from './filmcore';

/** 本体の読み込みで画面の側が詰まっても映像が止まらないよう、別の働き手で描く */
let film: ReturnType<typeof playOn> | undefined;
const say = (m: unknown) => (self as unknown as Worker).postMessage(m);
self.onmessage = (e: MessageEvent<{ canvas?: OffscreenCanvas; buf?: ArrayBuffer; on?: boolean }>) => {
  const { canvas, buf, on } = e.data;
  if (on !== undefined) film?.run(on);
  if (!canvas || !buf) return;
  try {
    film = playOn(canvas, buf, {
      drew: (n) => n < 9 && say('drew'),
      lap: () => say('lap'),
      fail: (e) => say({ why: String(e).slice(0, 60) }),
    });
  } catch (e) {
    say({ why: String(e).slice(0, 60) });
  }
};
