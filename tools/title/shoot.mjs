import { phone, serve, freshSave, sleep } from '../../tests/e2e/lib.mjs';
import fs from 'fs';
// node shoot.mjs <台本.js> <出力フォルダ> <始まり> <終わり> <刻み> [W] [副コマ]
const [file, OUT, a, b, every, W = 360, SUB = 1] = process.argv.slice(2).map((v, i) => (i < 2 ? v : +v));
const H = Math.round((W * 13) / 6);
fs.mkdirSync(OUT, { recursive: true });
const s = await serve(),
  d = await phone(s.url, { w: W, h: H, ratio: 1, dpr: 1, save: freshSave() });
const p = d.page;
const T = new URL('../../node_modules/three/build/', import.meta.url).pathname;
await p.route('**/dev3/*', (r) =>
  r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(T + r.request().url().split('/').pop()) }),
);
await p.waitForFunction(() => window.__game?.ui.menuOpen && __game.player.model.body, null, { timeout: 120000 });
await sleep(500);
await p.evaluate(() => __game.newRun('三波レナ', false));
await p.waitForFunction(() => __game.reelN === 0, null, { timeout: 90000 });
await sleep(2500);
await p.evaluate(async () => {
  const T = (window.THREE = await import('/dev3/three.module.js'));
  const g = __game,
    w = g.world,
    P = g.player,
    M = P.model;
  g.token++;
  g.frame = () => {};
  g.updateReel = () => {};
  g.draw0 = g.draw.bind(g);
  g.ui.fps = () => {};
  g.ui.update = () => {};
  w.stage.group.traverse((o) => {
    if (o.isMesh || o.isPoints || o.isSprite) {
      o.visible = false;
      o.layers.disableAll();
    }
  });
  w.scene.background = new T.Color(0x04060f);
  P.draw(true);
  P.reveal();
  // 主人公：pose の名前・時刻・速さ、向き、前後と左右の傾き、高さ
  window.HERO = { pose: 'stand', t: 0, rate: 999, x: 0, y: 0, z: 0, dir: 0, pitch: 0, roll: 0, sword: true };
  window.FOES = [];
  const po = M.pose.bind(M);
  M.pose = () => {};
  g.pose = (real) => {
    po(HERO.pose, HERO.t, HERO.rate);
    P.x = HERO.x;
    P.z = HERO.z;
    P.dir = HERO.dir;
    P.sync(real);
    const G = M.group;
    G.rotation.order = 'YXZ';
    G.rotation.set(HERO.pitch, HERO.dir, HERO.roll);
    G.position.set(HERO.x, HERO.y, HERO.z);
    G.updateMatrixWorld(true);
    w.time += real;
    w.fx.update(real);
  };
  window.CAM = { p: [0, 1.3, 3], l: [0, 1.1, 0], fov: 45, roll: 0 };
  w.cam.update = () => {
    const c = w.cam.cam;
    c.position.set(...CAM.p);
    c.lookAt(...CAM.l);
    c.rotateZ(CAM.roll);
    if (c.fov !== CAM.fov || c.far !== 900) {
      c.fov = CAM.fov;
      c.far = 900;
      c.updateProjectionMatrix();
    }
    if (c.view) c.clearViewOffset();
    c.updateMatrixWorld();
  };
  window.GRADE = {
    expo: 0.95,
    bloom: 0.45,
    contrast: 1.12,
    sat: 1.05,
    low: [-0.006, -0.002, 0.018],
    high: [0.97, 0.99, 1.06],
    vignette: 0.25,
  };
  w.base.sky = 0.8;
  w.base.sun = 2;
  w.setLight(0x8a92c0, 0x5a3460, 0xe2e8ff, 0x060818, 300, 900);
  w.sun.castShadow = false;
  window.SUNAT = (x, y, z) => {
    w.sun.target.position.set(HERO.x, 1, HERO.z);
    w.sun.target.updateMatrixWorld();
    w.sun.position.set(HERO.x + x, y, HERO.z + z);
  };
});
await p.evaluate(fs.readFileSync(file, 'utf8'));
console.log('長さ', await p.evaluate(() => SHOTS?.at?.(-1)?.b));
await p.evaluate(() => {
  for (let i = 0; i < 30; i++) {
    tick(window.T0 ?? 0, 1 / 60);
    __game.advanceTime(1 / 60);
  }
});
const metas = [];
let n = 0;
for (let t = a; t < b - 1e-6; t += every) {
  const L = await p.evaluate(
    ([t, every, SUB]) => {
      const g = __game,
        out = [];
      for (let i = 0; i < SUB; i++) {
        const st = SUB > 1 ? (every * 0.55) / SUB : 0,
          dt = i ? st : every - st * (SUB - 1),
          u = t + i * st;
        tick(u, dt);
        const k = Math.max(1, Math.ceil(dt / 0.017));
        for (let j = 0; j < k; j++) g.advanceTime(dt / k);
        const P = g.display.post;
        P.grade = { ...GRADE };
        P.dof = 0;
        P.blur = 0;
        P.split = 0;
        g.menace = () => {};
        const near = P.near;
        g.draw0();
        out.push(g.display.canvas.toDataURL('image/jpeg', 0.94));
      }
      return out;
    },
    [t, every, SUB],
  );
  L.forEach((u, i) =>
    fs.writeFileSync(
      `${OUT}/${String(n).padStart(4, '0')}${SUB > 1 ? '-' + i : ''}.jpg`,
      Buffer.from(u.split(',')[1], 'base64'),
    ),
  );
  metas.push(await p.evaluate(() => ({ ...META })));
  n++;
}
fs.writeFileSync(OUT + '/meta.json', JSON.stringify(metas));
console.log(n, d.errors.slice(0, 4));
await d.browser.close();
process.exit();
