/** カメラの回り方を測る。npm run build && node tests/e2e/turn.mjs */
import { freshSave, phone, runAt, serve, sleep } from './lib.mjs';
const s = await serve(4950 + Math.floor(Math.random() * 40));
await Promise.all(
  [
    ['街', 0, [-5, -30, 0]],
    ['18階', 2, [0, -10, 0]],
  ].map(async ([name, st, pos]) => {
    const d = await phone(s.url, { save: freshSave(runAt(st, pos, st === 2 ? { phase: 'desk' } : {})) });
    await sleep(350);
    await d.button('[data-a=cont]');
    await d.page.waitForFunction(() => __game.mode === 'play');
    await sleep(300);
    const get = () =>
        d.page.evaluate(() => ({
          yaw: __game.world.cam.yaw,
          x: __game.player.x,
          z: __game.player.z,
          t: __game.world.time,
        })),
      log = [];
    for (const [n, x0, y0, dx, dy] of [
      ['左で右へ倒す', 170, 250, 60, 0],
      ['左で右上へ', 170, 250, 42, -42],
      ['左で右下へ', 170, 250, 42, 42],
      ['右側を右へなぞる', 480, 200, 150, 0],
    ]) {
      const a = await get();
      await d.touch.down(x0, y0);
      for (let i = 1; i <= 5; i++) {
        await d.touch.move(x0 + (dx * i) / 5, y0 + (dy * i) / 5);
        await sleep(30);
      }
      await sleep(850);
      await d.touch.up();
      const b = await get();
      log.push(
        `${n}: ${Math.round(((b.yaw - a.yaw) * 180) / Math.PI)}度/${(b.t - a.t).toFixed(2)}秒 移動${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)}m`,
      );
      await sleep(150);
    }
    console.log(name, log.join(' | '), d.errors.join());
    await d.browser.close();
  }),
);
s.stop();
