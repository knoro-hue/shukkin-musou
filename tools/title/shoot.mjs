import { phone, serve, freshSave, sleep } from '../../tests/e2e/lib.mjs';
import fs from 'fs';
// node tools/title/shoot.mjs still            各場面の3枚だけ
// node tools/title/shoot.mjs all <場面>       1場面を全コマ書き出す
const [mode, only] = process.argv.slice(2);
const FPS = 24,
  SEC = 6,
  W = 720,
  H = 1560;
const s = await serve(),
  d = await phone(s.url, { w: W, h: H, ratio: 1, dpr: 1, save: freshSave() });
const p = d.page;
await p.waitForFunction(
  () => window.__game?.ui.menuOpen && __game.player.model.body && !document.body.innerText.includes('LOADING'),
  null,
  { timeout: 120000 },
);
await sleep(500);
await p.evaluate(() => {
  __game.newRun('三波レナ', false);
});
await p.waitForFunction(() => __game.reelN === 0, null, { timeout: 90000 });
await sleep(2500);
await p.evaluate(() => {
  const g = __game,
    w = g.world,
    pl = g.player,
    tk = g.token;
  g.frame = () => {};
  g.nextCut(4);
  g.cue = 1;
  g.reelSec = 1e9;
  g.reelT = 1;
  const st = w.stage.group,
    keep = [];
  let T;
  st.traverse((o) => {
    if (o.isSprite || o.isPoints) keep.push(o);
  });
  const moon = keep.find((o) => o.isSprite),
    pts = keep.filter((o) => o.isPoints),
    Pt = pts[0].constructor,
    Mt = pts[0].material.constructor,
    Gt = pts[0].geometry.constructor,
    At = pts[0].geometry.attributes.position.constructor,
    Tx = pts[0].material.map.constructor;
  st.traverse((o) => {
    if (o === moon || !(o.isMesh || o.isPoints || o.isSprite)) return;
    if (o.geometry?.type === 'SphereGeometry' && o.material.side === 1) {
      o.material.color.setRGB(0.012, 0.016, 0.05);
      return;
    }
    o.visible = false;
    o.layers.disableAll();
  });
  st.children.filter((o) => o.name === 'cityLights').forEach((o) => o.parent.remove(o));
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const q = c.getContext('2d');
  const gr = q.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,.42)');
  gr.addColorStop(0.8, 'rgba(255,255,255,.5)');
  gr.addColorStop(0.92, 'rgba(255,255,255,.85)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  q.fillStyle = gr;
  q.fillRect(0, 0, 128, 128);
  const r = (i, k) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const cloud = (n, size, at, tint, op) => {
    const a = new Float32Array(n * 3),
      b = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a.set(at(i), i * 3);
      const t = tint[i % tint.length],
        k = 0.35 + 0.65 * r(i, 9);
      b.set([((t >> 16) / 255) * k, (((t >> 8) & 255) / 255) * k, ((t & 255) / 255) * k], i * 3);
    }
    const G = new Gt();
    G.setAttribute('position', new At(a, 3));
    G.setAttribute('color', new At(b, 3));
    const m = new Pt(
      G,
      new Mt({
        size,
        map: new Tx(c),
        vertexColors: true,
        transparent: true,
        opacity: op,
        fog: false,
        depthWrite: false,
        blending: 2,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 6;
    w.scene.add(m);
    return m;
  };
  const C = [0xffc27a, 0xffe2b0, 0x6fb4ff, 0x9f7cff, 0xffa25a, 0x59d8ff, 0xff7fb0, 0xfff0d0];
  // 街の灯り。主人公の足元より下に、遠くまで散らす
  const far = cloud(
    1500,
    7.5,
    (i) => {
      const a = r(i, 1) * 6.283,
        R = 45 + r(i, 2) * 150;
      return [
        pl.x + Math.cos(a) * R,
        -4 - r(i, 3) * (i % 2 ? r(i, 5) : 1) * 110 + (i % 9 ? 0 : 14 * r(i, 6)),
        pl.z + Math.sin(a) * R,
      ];
    },
    C,
    0.62,
  );
  const big = cloud(
    150,
    15,
    (i) => {
      const a = r(i, 11) * 6.283,
        R = 42 + r(i, 12) * 60;
      return [pl.x + Math.cos(a) * R, -6 - r(i, 13) * 40, pl.z + Math.sin(a) * R];
    },
    C,
    0.3,
  );
  // 手前を横切る、大きなぼけ
  const dust = cloud(
    46,
    0.16,
    (i) => {
      const a = r(i, 21) * 6.283,
        R = 0.9 + r(i, 22) * 1.6;
      return [pl.x + Math.cos(a) * R, 0.4 + r(i, 23) * 1.9, pl.z + Math.sin(a) * R];
    },
    [0xbfd8ff, 0xffffff, 0x9f8cff],
    0.2,
  );
  // 地平線の、街明かりのにじみと、月
  const gl = document.createElement('canvas');
  gl.width = gl.height = 128;
  const z = gl.getContext('2d');
  const gg = z.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, a] of [
    [0, 1],
    [0.25, 0.6],
    [0.55, 0.2],
    [1, 0],
  ])
    gg.addColorStop(o, `rgba(255,255,255,${a})`);
  z.fillStyle = gg;
  z.fillRect(0, 0, 128, 128);
  const mc = document.createElement('canvas');
  mc.width = mc.height = 256;
  const y0 = mc.getContext('2d');
  const mg = y0.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [o, a] of [
    [0, 1],
    [0.27, 0.97],
    [0.31, 0.6],
    [0.36, 0.26],
    [0.55, 0.08],
    [1, 0],
  ])
    mg.addColorStop(o, `rgba(226,234,255,${a})`);
  y0.fillStyle = mg;
  y0.fillRect(0, 0, 256, 256);
  const MM = moon.material;
  MM.map = new Tx(mc);
  MM.blending = 2;
  MM.transparent = true;
  MM.color.setRGB(1.5, 1.75, 2.4);
  MM.needsUpdate = true;
  const haze = [];
  for (let i = 0; i < 14; i++) {
    const m = new moon.constructor(MM.clone());
    m.material.map = new Tx(gl);
    m.material.opacity = 0.34;
    m.material.color.set([0x5a3cff, 0xff4f9a, 0x2f7dff, 0x8a4bff, 0xff8a4a][i % 5]);
    const a = (i / 14) * 6.283;
    m.position.set(pl.x + Math.cos(a) * 120, -14 + r(i, 31) * 10, pl.z + Math.sin(a) * 120);
    m.scale.set(120, 64, 1);
    m.renderOrder = 5;
    w.scene.add(m);
    haze.push(m);
  }
  const X = { far, big, dust };
  w.base.sky = 0.62;
  w.base.sun = 1.5;
  w.setLight(0x8a92c0, 0x6a3460, 0xe2e8ff, 0x060818, 400, 900);
  const h = pl.model.height,
    at = (y, dist, yaw, height, fov, shift, pan = 0) => ({
      x: pl.x,
      z: pl.z,
      y: h * y,
      dist,
      height: h * height,
      yaw: pl.dir + yaw,
      fov,
      hard: true,
      free: true,
      shift,
      pan,
    });
  const SH = [
    (k) => at(0.86, 1.75 - 0.15 * k, 1.32 - 0.3 * k, 0.93, 32, 0.15, 0.02),
    (k) => at(0.84, 1.95 - 0.25 * k, Math.PI - 0.95 + 0.35 * k, 0.98, 34, 0.14, -0.04),
    (k) => at(0.89, 1.45 - 0.2 * k, 0.5 - 0.3 * k, 0.82, 32, 0.16),
    (k) => at(0.9, 1.6, 2.6 + 0.5 * k, 1.1, 34, 0.1),
  ];
  let cur = 0,
    tt = 0;
  g.reelShot = () => SH[cur](tt);
  g.ui.fps = () => {};
  window.shot = (n) => {
    cur = n;
    tt = 0;
    if (n === 0) {
      for (const q of pl.model.carry) q.k = 0;
    }
    moon.visible = n === 0 || n === 2;
    pl.model.group.visible = n !== 3;
    {
      const cy = pl.dir + [1.17, Math.PI - 0.8, 0.35, 0][n] + Math.PI + [0.5, 0.6, -0.6, 0][n];
      w.sun.position.copy(w.sun.target.position);
      w.sun.position.x += Math.sin(cy) * 60;
      w.sun.position.z += Math.cos(cy) * 60;
      w.sun.position.y += 46;
      w.sun.castShadow = false;
    }
    // 月を、その場面のカメラの奥へ置く
    const y = pl.dir + [1.17, 0, 0.35, 0][n] + Math.PI + [-0.17, 0, 0.17, 0][n],
      R = 150;
    moon.parent.updateWorldMatrix(true, false);
    const m = moon.parent.matrixWorld.elements;
    moon.position.set(pl.x + Math.sin(y) * R - m[12], [44, 0, 36, 0][n] - m[13], pl.z + Math.cos(y) * R - m[14]);
    moon.scale.setScalar([92, 1, 104, 1][n]);
  };
  window.step = (k, dt) => {
    tt = k;
    g.reelT = 1;
    g.reelN = 4;
    g.cue = 1;
    for (let i = 0; i < 2; i++) g.advanceTime(dt / 2);
    dust.rotation.y = 0;
    dust.position.y = (k - 0.5) * 0.25;
    dust.position.x = (k - 0.5) * 0.3;
    const P = g.display.post;
    P.grade = { ...P.grade, expo: 0.86, bloom: 0.34, contrast: 1.16, sat: 1.02, vignette: 0.35 };
    g.draw();
    P.dof = 0;
    return g.display.canvas.toDataURL('image/jpeg', 0.96);
  };
});
const save = (f, u) => fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
const N = Math.round(FPS * SEC);
for (const n of mode === 'still' ? [0, 1, 2, 3] : [+only]) {
  await p.evaluate((n) => {
    shot(n);
    for (let i = 0; i < 40; i++) step(0, 1 / 24);
  }, n);
  if (mode === 'still') {
    for (const k of [0, 0.5, 1]) {
      let u;
      u = await p.evaluate((k) => {
        let u;
        for (let i = 0; i < 4; i++) u = step(k, 1 / 24);
        return u;
      }, k);
      save(`./mv/s${n}-${k * 10}.jpg`, u);
    }
  } else {
    const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      save(
        `./mv/f${n}-${String(i).padStart(4, '0')}.jpg`,
        await p.evaluate(([k, t]) => step(k, t), [i / (N - 1), 1 / FPS]),
      );
      if (i % 30 === 0) console.log(n, i, ((Date.now() - t0) / 1000).toFixed(0) + 's');
    }
  }
}
console.log(d.errors);
await d.browser.close();
process.exit();
