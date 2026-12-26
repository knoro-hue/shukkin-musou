import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

export const SHOTS = new URL('./shots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** dist を配るだけの確認用サーバー。複数のテストを同時に走らせられる */
export async function serve(port) {
  const root = new URL('../../dist/', import.meta.url).pathname,
    types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const srv = createServer(async (q, r) => {
    const path = normalize(new URL(q.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html',
      file = join(root, path);
    if (!file.startsWith(root)) {
      r.writeHead(403).end();
      return;
    }
    try {
      const b = await readFile(file);
      r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(b);
    } catch {
      r.writeHead(404).end();
    }
  });
  await new Promise((ok, ng) => srv.once('error', ng).listen(port, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${port}/`,
    stop: () => {
      srv.closeAllConnections();
      srv.close();
    },
  };
}

/** 指でのタッチだけを送る端末。CDP で本物のタッチを発生させる。座標は横画面のもの（縦持ちの端末では90度回して送る） */
export async function phone(url, { w = 844, h = 390, ratio = 0.3, dpr = 1, save = null, extra = '', pc = false } = {}) {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
    hasTouch: !pc,
    isMobile: !pc,
  });
  const page = await ctx.newPage(),
    errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  if (save)
    await page.addInitScript((s) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('shukkin-musou-save', JSON.stringify(s));
        sessionStorage.setItem('seeded', '1');
      }
    }, save);
  // 出会いの場面を飛ばして、すぐに戦い始める。加勢とレア敵は出さない
  await page.addInitScript(() => {
    window.duel = (a, solo = true) => {
      const g = window.__game,
        w = g.world,
        r = Math.random;
      Math.random = () => 0.5;
      typeof a === 'function' ? a() : g.enrage(a);
      Math.random = r;
      g.battle.step = 'shut';
      g.modeT = 9;
      g.updateEncounter();
      if (g.mode === 'intro') g.endIntro();
      else g.engage();
      g.ui.shatter(null);
      if (solo) for (const f of w.foes.splice(1)) f.dispose();
      return w.living;
    };
    window.kill = () => {
      const w = window.__game.world,
        p = w.player;
      for (const f of [...w.living]) f.takeHit({ dmg: 1e7, sx: p.x, sz: p.z, knock: 4, stagger: 1 });
    };
  });
  await page.goto(`${url}?debug=1&ratio=${ratio}${extra}`);
  await page.waitForFunction(() => window.__game?.ui.menuOpen, null, { timeout: 40000 });
  const cdp = await ctx.newCDPSession(page),
    turned = !pc && h > w,
    W = turned ? h : w,
    H = turned ? w : h,
    on = new Map();
  const send = (type) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [...on.values()],
      }),
    put = (x, y, id) => on.set(id, turned ? { x: w - y, y: x, id } : { x, y, id });
  const touch = {
    down: (x, y, id = 1) => {
      put(x, y, id);
      return send('touchStart');
    },
    move: (x, y, id = 1) => {
      put(x, y, id);
      return send('touchMove');
    },
    /** 1本だけ離すときは、残りの指だけを送る */
    up: (id = 1) => {
      on.delete(id);
      return send(on.size ? 'touchMove' : 'touchEnd');
    },
    cancel: () => {
      on.clear();
      return send('touchCancel');
    },
    async tap(x = W * 0.6, y = H * 0.55, id = 1) {
      await this.down(x, y, id);
      await sleep(25);
      await this.up(id);
    },
  };
  /** 要素の中心（横画面の座標） */
  const center = async (sel) => {
    const b = await page.locator(sel).first().boundingBox({ timeout: 12000 });
    if (!b) return null;
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2;
    return turned ? [y, w - x] : [x, y];
  };
  const button = async (sel) => {
      const [x, y] = await center(sel);
      await touch.tap(x, y, 9);
    },
    pads = {};
  /** 右下のボタンを、移動とは別の指で押す */
  const pad = async (k, ms = 25) => {
    // 戦いが終わった直後は、押す前にボタンが消えることがある
    const at = (pads[k] ??= await center(`#p-${k}`));
    if (!at) return;
    const [x, y] = at;
    await touch.down(x, y, 2);
    await sleep(ms);
    await touch.up(2);
  };
  const stick = {
    x: W * 0.2,
    y: H * 0.62,
    held: false,
    async to(dx, dy) {
      if (!this.held) {
        await touch.down(this.x, this.y);
        this.held = true;
      }
      await touch.move(this.x + dx * 52, this.y + dy * 52);
    },
    async off() {
      if (this.held) await touch.up();
      this.held = false;
    },
  };
  return { browser, ctx, page, cdp, touch, errors, button, pad, pads, stick, w: W, h: H };
}
export const freshSave = (run = null, tutorialDone = true) => ({
  version: 1,
  run,
  settings: { volume: 0, shake: true, vibrate: true, leftHand: false },
  tutorialDone,
  roster: {},
});
export const life = (o = {}) => ({
  hero: 'taira',
  day: 3,
  seed: 5,
  phase: 'commute',
  pay: 250000,
  money: 50000,
  rating: 50,
  slot: 0,
  job: null,
  absent: [],
  log: [],
  start: { pay: 250000, rating: 50, money: 50000 },
  sum: { jobs: 0, great: 0, fail: 0, refuse: 0, punch: 0, mate: 0, street: 0, late: 0, overtime: 0, earned: 0 },
  ...o,
});
/** 場所(0:街とビルの1〜3階 1:旧版のロビー 2:18階 3:最上階)と [x, z, カメラの向き] から始まる保存 */
export const runAt = (stage, pos, l = {}, o = {}) => ({
  life: life(l),
  stage,
  evening: false,
  hp: 100,
  gauge: 0,
  clock: 515,
  stats: { kills: 0, maxCombo: 0, damageCost: 0, deaths: 0, time: 0, bossTimes: {} },
  pos,
  ...o,
});
