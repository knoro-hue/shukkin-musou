/* 電波が無くても開けるようにする係。中身の一覧は、ビルドのときに差し込む（tools/offline/pack.ts） */
const VERSION = '__VERSION__',
  /** 開くのに要る物。版ごとに、全部そろってから入れ替える */ SHELL = __SHELL__,
  /** 曲・声・効果音。中身の印が変わった物だけを取り直す */ MEDIA = __MEDIA__,
  NOW = `rasplata-${VERSION}`,
  SOUND = 'rasplata-media',
  /** 電波が弱いとき、新しい版を待つ長さ（ミリ秒） */ WAIT = 3000;
const keyOf = (path) => new URL(`${path}?h=${MEDIA[path][0]}`, self.registration.scope).href;

self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(NOW)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, u.startsWith('assets/') ? {} : { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (/^rasplata-/.test(k) && k !== NOW && k !== SOUND) await caches.delete(k);
      const c = await caches.open(SOUND),
        keep = new Set(Object.keys(MEDIA).map(keyOf));
      for (const q of await c.keys()) if (!keep.has(q.url)) await c.delete(q);
      await self.clients.claim();
    })(),
  ),
);
/** まだ端末に無い曲や声を、ページへ知らせる */
self.addEventListener('message', (e) => {
  if (e.data !== 'missing') return;
  e.waitUntil(
    (async () => {
      const c = await caches.open(SOUND),
        out = [];
      for (const p of Object.keys(MEDIA)) if (!(await c.match(keyOf(p)))) out.push([p, MEDIA[p][1]]);
      e.ports[0].postMessage(out);
    })(),
  );
});
const page = async (q) => {
  const kept = async () => (await caches.open(NOW)).match('index.html');
  try {
    const r = await Promise.race([fetch(q), new Promise((_, no) => setTimeout(() => no(new Error('遅い')), WAIT))]);
    if (r.ok) return r;
  } catch {
    // 電波が無い・遅い。端末にある版で開く
  }
  return (await kept()) ?? fetch(q);
};
const sound = async (q, path) => {
  const c = await caches.open(SOUND),
    key = keyOf(path),
    old = await c.match(key);
  if (old) return old;
  const r = await fetch(q);
  if (r.status === 200) await c.put(key, r.clone());
  return r;
};
/** 映像は、途中からの求め（Range）に応えないと、iPhone で流れない */
const slice = async (q, r) => {
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.get('range') ?? '');
  if (!m) return r;
  const all = await r.arrayBuffer(),
    a = +m[1],
    b = Math.min(all.byteLength - 1, m[2] ? +m[2] : Infinity);
  if (a > b) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${all.byteLength}` } });
  return new Response(all.slice(a, b + 1), {
    status: 206,
    headers: {
      'Content-Type': r.headers.get('Content-Type') ?? 'video/mp4',
      'Content-Length': `${b - a + 1}`,
      'Content-Range': `bytes ${a}-${b}/${all.byteLength}`,
      'Accept-Ranges': 'bytes',
    },
  });
};
self.addEventListener('fetch', (e) => {
  const q = e.request,
    url = new URL(q.url),
    { scope } = self.registration;
  if (q.method !== 'GET' || !q.url.startsWith(scope)) return;
  if (q.mode === 'navigate') return e.respondWith(page(q));
  const path = decodeURIComponent(url.origin + url.pathname).slice(scope.length);
  if (MEDIA[path]) return e.respondWith(sound(q, path));
  // 人物や街の素材は、ゲームの側が端末に入れている（src/save/stock.ts）
  if (SHELL.includes(path))
    e.respondWith(
      caches.open(NOW).then(async (c) => {
        const r = await c.match(path);
        return r ? slice(q, r) : fetch(q);
      }),
    );
});
