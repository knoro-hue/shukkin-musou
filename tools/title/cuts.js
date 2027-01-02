{
  const PI = Math.PI,
    add = (d, f, o = {}) => {
      const a = SHOTS.length ? SHOTS.at(-1).b : 0;
      SHOTS.push({ a, b: a + d, f, ...o });
    };
  const H = (o) => Object.assign(HERO, { rate: 16, pitch: 0, roll: 0, ...o });
  w = __game.world;
  w.base.sky = 1.15;
  w.base.sun = 3.1;
  // A 屋上の縁から、月へ向かって飛び出す
  add(
    1.15,
    (u, dt, k) => {
      const j = ss(0.62, 1.15, u),
        z = 71 - 17 * u - 4 * j;
      H(
        u < 0.62
          ? { pose: 'jog', t: u * 1.25, x: 0, y: 70, z, dir: PI }
          : {
              pose: 'key:hop',
              t: 0.2,
              x: 0,
              y: 70 + Math.sin(Math.min(1.5, (u - 0.62) * 3)) * 1.5,
              z,
              dir: PI,
              pitch: -0.05,
            },
      );
      CAM.p = [0.9 - 0.5 * k, 70.5 + 0.5 * k + 2.7 * j, z + 3.1 - 0.5 * k];
      CAM.l = [0, 71.5 + 1.5 * j, z - 3];
      CAM.fov = 62;
      CAM.roll = -0.05;
      META.rad = 0.25 * k;
    },
    { sky: [PI, 118, 420], sun: [3, 8, -9] },
  );
  // B 谷間を縫って飛ぶ
  const path = (t) => {
    const z = 52 - 66 * t;
    return [
      Math.sin(t * 2.1) * 7.5 * ss(0, 0.5, t),
      66 - 54 * ss(0, 1.05, t) + Math.sin(t * 2.7) * 6 * ss(0.6, 1.2, t) + 18 * ss(1.5, 2.6, t),
      z,
    ];
  };
  add(
    2.6,
    (t, dt, k) => {
      const a = path(t),
        b = path(t + 0.05),
        c = path(t - 0.04);
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        dy = (b[1] - a[1]) / 0.05;
      H({
        pose: t % 1.3 < 0.65 ? 'swing:butterfly' : 'key:hop',
        t: t % 1.3 < 0.65 ? 0.03 : 0.2,
        rate: 9,
        x: a[0],
        y: a[1],
        z: a[2],
        dir: Math.atan2(dx, dz),
        pitch: 0.55 - dy * 0.007,
        roll: -Math.cos(t * 2.1) * 0.7,
      });
      CAM.p = [c[0] * 0.85 + 0.5, c[1] + 1.5 - cl(dy, -60, 40) * 0.01, c[2] + 0.2];
      CAM.l = [a[0], a[1] + 0.9, a[2] - 0.6 - 2.6 * ss(0, 0.7, t)];
      CAM.fov = 70;
      CAM.roll = Math.cos(t * 2.1) * 0.3;
      META.rad = 0.6;
    },
    { sky: [PI, 90, 360], sun: [4, 7, -7] },
  );
  // C 正面。こちらへ飛んでくる
  add(
    1.3,
    (u, dt, k) => {
      const z = -150 - 58 * u,
        x = Math.sin(u * 2.4) * 2;
      H({
        pose: 'key:tsubame',
        t: 0.16 + 0.1 * k,
        rate: 8,
        x,
        y: 20 - 3 * u,
        z,
        dir: PI + Math.sin(u * 3) * 0.15,
        pitch: 0.42,
        roll: 0.25 - 0.5 * k,
      });
      const d = 3.1 - 0.9 * ss(0.3, 1, k);
      CAM.p = [x + 0.7 - k, 20.3 - 3 * u, z - d];
      CAM.l = [x, 21 - 3 * u, z + 0.4];
      CAM.fov = 58;
      CAM.roll = 0.22 - 0.4 * k;
      META.rad = 0.5;
    },
    { sky: [0, 80, 300], sun: [-3, 5, -8] },
  );
  // D 壁を走る。刃の先から火花
  add(
    1.25,
    (u, dt, k) => {
      const z = -240 - 34 * u,
        x = -16.5;
      H({ pose: 'jog', t: u * 1.5, rate: 20, x, y: 24 + 1.2 * Math.sin(u * 2), z, dir: PI, roll: PI / 2, pitch: 0.12 });
      CAM.p = [x + 2.0, HERO.y + 2.6 - 0.4 * k, z - 2.3 + 1.6 * k];
      CAM.l = [x + 0.95, HERO.y, z - 0.1];
      CAM.fov = 62;
      CAM.roll = 2.3 + 0.3 * k;
      META.rad = 0.25;
      for (let i = 0; i < 4; i++) {
        const q = (u * 6 + i / 4) % 1,
          t0 = u - q / 6;
        spark(i, {
          p: [x - 0.5, 23.4, -240 - 34 * t0 + 1.2],
          t: q / 6 + 0.02,
          d: [0.5, 0.1, 0.9],
          s: 13,
          n: 110,
          life: 0.34,
          w: 0.014,
        });
      }
    },
    { sky: [PI * 0.62, 70, 300], sun: [8, 7, -5] },
  );
  // E 巨大な月を背に、刀を振りかぶる
  add(
    1.25,
    (u, dt, k) => {
      const s = 0.35 * u;
      H({
        pose: 'key:tsubame',
        t: 0.0 + 0.02 * u,
        rate: 8,
        x: 0,
        y: 58 + 4.2 * out(u * 0.9) - 1.2 * k * k,
        z: -300,
        dir: PI * 0.52 - 0.4 * k,
        pitch: -0.12,
        roll: 0.08,
      });
      CAM.p = [0.6, 51 + 0.7 * k, -278];
      CAM.l = [0, 59.2 + 3.2 * out(u * 0.9) - 1 * k * k, -300];
      CAM.fov = 17 - 1.5 * k;
      CAM.roll = 0.1 - 0.12 * k;
      MOON.material.opacity = 0.5;
      GRADE.bloom = 0.12;
      GRADE.expo = 0.8;
    },
    { sky: [PI - 0.012, 300, 235, 0.5], sun: [5, 9, -8] },
  );
  const Z = -300,
    foeAt = (i) => {
      const a = (i / 6) * 2 * PI + 0.5,
        d = 2.5 + R(i, 90) * 1.1;
      return [Math.sin(a) * d, 0, Z + Math.cos(a) * d];
    },
    look = (p, x = 0, z = Z) => Math.atan2(x - p[0], z - p[2]);
  // F 落下、着地の衝撃
  add(
    0.95,
    (u, dt, k) => {
      const h = u < 0.2 ? (1 - u / 0.2) * 16 : 0,
        t = u - 0.2;
      H(
        h
          ? { pose: 'key:tsubame', t: 0.12, rate: 30, x: 0, y: h, z: Z, dir: PI * 0.1, pitch: 0.5 }
          : { pose: 'swing:down', t: 0.03 + Math.min(0.1, t * 0.1), rate: 60, x: 0, y: 0, z: Z, dir: PI * 0.1 },
      );
      for (let i = 0; i < 6; i++) {
        const p = foeAt(i),
          b = t > 0 ? out(t * 2.4) : 0,
          l = Math.hypot(p[0], p[2] - Z),
          q = 1 + b * 0.75;
        foe(
          i,
          t > 0
            ? {
                pose: 'knock',
                t: 0.1 + t * 0.7,
                rate: 30,
                p: [p[0] * q, Math.sin(Math.min(PI, t * 3.6)) * 1.25, Z + (p[2] - Z) * q],
                dir: look(p),
                rx: -t * 1.1,
              }
            : { pose: 'great', t: u, p, dir: look(p) },
          dt,
        );
      }
      const sh = t > 0 ? Math.exp(-t * 7) * 0.12 : 0;
      CAM.p = [1.5 + 0.3 * k + Math.sin(u * 90) * sh, 0.55 + Math.sin(u * 77) * sh, Z + 4.3 - 0.5 * k];
      CAM.l = [0, 1.15 + h * 0.25, Z];
      CAM.fov = 64;
      CAM.roll = -0.12 + 0.06 * k;
      ring(0, { p: [0, 0.04, Z], r: 9, k: t / 0.7 });
      ring(1, { p: [0, 0.05, Z], r: 5, k: t / 0.45, c: 0xffffff });
      spark(0, { p: [0, 0.1, Z], t, n: 260, s: 15, life: 0.75, w: 0.016, c: [0.5, 0.8, 1.2] });
      spark(1, { p: [0, 0.2, Z], t, n: 160, s: 10, life: 0.7 });
      META.flash = t > 0 ? Math.exp(-t * 16) * 0.75 : 0;
      META.ca = t > 0 ? Math.exp(-t * 6) : 0;
    },
    { sky: [PI, 90, 360], sun: [4, 6, -7] },
  );
  // G 四連の斬撃。一撃ごとに、角度も構図も変える
  const cut = (d, o) =>
    add(
      d,
      (u, dt, k) => {
        const t = u - o.hit;
        const sl = t < 0 ? t : t * 0.55;
        const x = (o.step ?? 0) * ss(-0.15, 0.1, t);
        H({
          pose: o.pose,
          t: cl(sl * 1.1, -0.42, 0.3),
          rate: 50,
          x: Math.sin(o.dir) * x,
          y: 0,
          z: Z + Math.cos(o.dir) * x,
          dir: o.dir + (o.turn ? o.turn * (1 - out(u / (o.hit + 0.06))) : 0),
        });
        (o.foes ?? []).forEach((f, i) => {
          const b = t > 0 ? t : 0,
            p = [Math.sin(o.dir + f[0]) * f[1], 0, Z + Math.cos(o.dir + f[0]) * f[1]];
          const a = o.dir + f[0] * 1.4;
          foe(
            i,
            {
              pose: b ? 'knock' : 'swing:heavy',
              t: b ? 0.08 + b * 0.8 : -0.25 + u * 0.3,
              rate: b ? 40 : 14,
              p: [p[0] + Math.sin(a) * b * 7, Math.sin(Math.min(PI, b * 4.6)) * 1.1, p[2] + Math.cos(a) * b * 7],
              dir: look(p),
              rx: -b * 2.2,
              rz: b * (i ? 1.6 : -1.6),
            },
            dt,
          );
          spark(i + 1, {
            p: [p[0], 1.15, p[2]],
            t: b,
            d: [Math.sin(a), 0.35, Math.cos(a)],
            n: 170,
            s: 14,
            life: 0.6,
            w: 0.014,
          });
        });
        slash(0, {
          p: [HERO.x + Math.sin(o.dir) * 0.3, 1.15, HERO.z + Math.cos(o.dir) * 0.3],
          r: o.r ?? 2.05,
          ry: o.dir,
          rx: o.rx ?? 0,
          rz: o.rz ?? 0,
          flip: o.flip,
          k: (t + 0.06) / 0.5,
          c: o.c,
        });
        if (o.two)
          slash(1, {
            p: [HERO.x, 1.15, HERO.z],
            r: 2.3,
            ry: o.dir,
            rx: 0,
            rz: -(o.rz ?? 0),
            flip: !o.flip,
            k: (t - 0.06) / 0.42,
            c: 0x8a5cff,
          });
        const sh = t > 0 ? Math.exp(-t * 9) * 0.07 : 0,
          c = o.cam(k, t);
        CAM.p = [c[0] + Math.sin(u * 95) * sh, c[1] + Math.sin(u * 81) * sh, Z + c[2]];
        CAM.l = [c[3], c[4], Z + c[5]];
        CAM.fov = c[6];
        CAM.roll = c[7];
        META.flash = t > 0 ? Math.exp(-t * 22) * 0.5 : 0;
        META.ca = t > 0 ? Math.exp(-t * 9) * 0.8 : 0;
        META.rad = 0.15;
      },
      { sky: [o.az ?? PI, 80, 340], sun: o.sun ?? [4, 6, -7] },
    );
  cut(0.62, {
    pose: 'swing:flat',
    hit: 0.2,
    dir: 0.2,
    rz: 0.62,
    step: 0.5,
    foes: [
      [0.55, 2.1],
      [-0.75, 2.2],
    ],
    cam: (k, t) => [-2.5 + 0.5 * k, 1.9, 3.6, 0.1, 1.0, 0.5, 58, -0.16],
  });
  cut(0.56, {
    pose: 'swing:heavy',
    hit: 0.16,
    dir: PI * 0.9,
    rx: 0,
    rz: 1.25,
    flip: true,
    c: 0x8a5cff,
    step: 0.5,
    foes: [[0.1, 1.9]],
    cam: (k, t) => [-3.1 + 0.5 * k, 0.7, 1.5, 0, 1.15, -0.5, 62, 0.2],
    az: PI * 0.8,
  });
  cut(0.62, {
    pose: 'swing:big',
    hit: 0.2,
    dir: PI * 1.45,
    rz: -0.3,
    turn: -6.28,
    r: 2.2,
    two: true,
    foes: [
      [0.5, 2],
      [-0.6, 2.1],
      [2.6, 2],
    ],
    cam: (k, t) => [-1.2 + 1.6 * k, 3.1 - 0.7 * k, 3.5, -0.2, 0.9, 0, 60, 0.1],
    az: PI * 1.1,
  });
  cut(0.66, {
    pose: 'swing:stabDeep',
    hit: 0.2,
    dir: 0,
    rx: -1.3,
    rz: 0.3,
    step: 1.1,
    r: 1.9,
    foes: [[0.12, 2.4]],
    c: 0x4fd0ff,
    cam: (k, t) => [-2.3 + 0.3 * k, 1.1, 4.3 - 0.5 * k, 0.1, 1.15, 0.6, 52, -0.1],
    az: PI,
  });
  // H 居合。黒い世界に、白い一線
  add(
    1.0,
    (u, dt, k) => {
      H({ pose: 'key:issen', t: 1.1 + 0.25 * k, rate: 10, x: 0, y: 0, z: Z, dir: PI * 0.5 });
      CAM.p = [-0.4 - 0.2 * k, 0.95, Z + 2.9 - 0.5 * k];
      CAM.l = [0.1, 0.9, Z];
      CAM.fov = 46;
      CAM.roll = -0.05;
      CITY.visible = u < 0.25;
      META.dark = ss(0.05, 0.5, u) * 0.55;
      META.soft = 0;
      if (u > 0.84) {
        __game.player.model.group.visible = false;
        const q = (u - 0.84) / 0.16;
        LINE.visible = true;
        LINE.position.set(0, 1.05, Z + 0.1);
        LINE.rotation.set(0, 0, 0.1);
        LINE.scale.set(14 * out(q * 1.6), 2.2, 1);
        META.flash = 0;
        META.dark = 1;
      }
    },
    { sky: [PI, 60, 300], sun: [3, 5, -8] },
  );
  add(
    1.0,
    (u, dt, k) => {
      const z = Z;
      H({ pose: 'swing:flat', t: 0.26, rate: 30, x: 0.2 + 0.25 * out(u), y: 0, z: z + 0.5, dir: PI * 0.55 });
      for (let i = 0; i < 3; i++) {
        const p = [-0.7 - i * 1.25, 0, z - 0.8 + R(i, 7) * 1.2],
          b = Math.max(0, u - 0.34 - i * 0.05);
        foe(
          i,
          {
            pose: b ? 'knock' : 'great',
            t: b ? 0.05 + b * 0.6 : 0.2,
            rate: 30,
            p: [p[0] - b * 1.2, Math.sin(Math.min(PI, b * 3.6)) * 0.8, p[2] - b * 2],
            dir: PI * 0.5,
            rx: -b * 1.8,
          },
          dt,
        );
        spark(i + 1, {
          p: [p[0], 1.1, p[2]],
          t: b,
          n: 230,
          s: 12,
          life: 0.75,
          w: 0.016,
          c: i % 2 ? [0.5, 0.8, 1.3] : [1.1, 0.6, 0.25],
        });
      }
      LINE.visible = u < 0.42;
      LINE.position.set(-1, 1.05, z + 0.1);
      LINE.rotation.set(0, 0, 0.1);
      LINE.scale.set(16, 2.2 * (1 - u / 0.42), 1);
      LINE.material.uniforms.o.value = 1;
      CAM.p = [0.9, 0.8, z + 4.9 + 0.5 * k];
      CAM.l = [-0.15, 1.15, z];
      CAM.fov = 58;
      CAM.roll = 0.04;
      META.flash = (u < 0.05 ? 1 : 0) + (u > 0.34 ? Math.exp(-(u - 0.34) * 14) * 0.5 : 0);
      META.ca = u > 0.34 ? Math.exp(-(u - 0.34) * 7) : 0;
    },
    { sky: [PI, 90, 360], sun: [4, 6, -7] },
  );
  // I 月明かりの中、背を向けて立つ。風だけが残る
  add(
    2.6,
    (u, dt, k) => {
      H({ pose: 'great', t: 0, rate: 6, x: 0, y: 70, z: 61.2, dir: PI - 0.25 });
      HERO.pose = 'fold';
      __game.player.weapon.held.show(false);
      CAM.p = [0.9 - 0.5 * k, 70.95 + 0.25 * k, 65.2 - 0.6 * k];
      CAM.l = [0.1, 71.35, 61];
      CAM.fov = 36;
      CAM.roll = 0;
      META.soft = ss(0.45, 1, k);
    },
    { sky: [PI - 0.06, 120, 430], sun: [3, 7, -9] },
  );
  window.M0 = __game.player.model.group;
  console.log(SHOTS.at(-1).b);
}
