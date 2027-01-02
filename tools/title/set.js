(() => {
  const T = THREE,
    g = __game,
    w = g.world,
    S = w.scene,
    P = g.player,
    M = P.model,
    PI = Math.PI;
  const R = (i, k = 0) => {
      const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
      return v - Math.floor(v);
    },
    cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    ss = (a, b, v) => {
      const k = cl((v - a) / (b - a));
      return k * k * (3 - 2 * k);
    },
    mix = (a, b, k) => a + (b - a) * k,
    out = (k) => 1 - (1 - cl(k)) ** 3,
    inn = (k) => cl(k) ** 3;
  const cv = (W, H, f) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    f(c.getContext('2d'), W, H);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const rad = (q, n, L, c = '255,255,255') => {
    const z = q.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (const [o, a] of L) z.addColorStop(o, `rgba(${c},${a})`);
    q.fillStyle = z;
    q.fillRect(0, 0, n, n);
  };
  // ---- 夜の街 ----
  const CITY = new T.Group();
  {
    const win = [0, 1, 2].map((k) => {
      const t = cv(512, 512, (q, W, H) => {
        q.fillStyle = '#05070f';
        q.fillRect(0, 0, W, H);
        const n = 16,
          c = W / n;
        for (let y = 0; y < n; y++) {
          const on = R(y, k + 40) < 0.16;
          for (let x = 0; x < n; x++) {
            const r = R(y * n + x, k + 3);
            if (r > (on ? 0.8 : 0.2)) continue;
            const h = [212, 36, 205, 40, 222, 30, 196, 330][Math.floor(R(y * n + x, k + 9) * 8)],
              l = 30 + R(y * n + x, k + 5) ** 2 * 56;
            q.fillStyle = `hsl(${h} ${k === 1 ? 58 : 38}% ${l}%)`;
            q.fillRect(x * c + 6, y * c + 8, c - 12, c - 17);
          }
        }
      });
      t.wrapS = t.wrapT = T.RepeatWrapping;
      return t;
    });
    const B = [[], [], []];
    const box = (x, z, bw, bh, bd, k) => {
      const G = new T.BoxGeometry(bw, bh, bd),
        u = G.attributes.uv;
      for (let i = 0; i < u.count; i++) {
        const f = Math.floor(i / 4);
        u.setXY(
          i,
          (u.getX(i) * Math.round((f < 2 ? bd : bw) / 3)) / 16 + R(x + z, f) * 0,
          f === 2 || f === 3 ? 0 : (u.getY(i) * Math.round(bh / 3.4)) / 16,
        );
      }
      const c = new Float32Array(u.count * 3).fill(0.8 + R(z, 2) * 1.1);
      G.setAttribute('color', new T.BufferAttribute(c, 3));
      G.translate(x, bh / 2, z);
      B[k].push(G);
    };
    const edge = [];
    let id = 0;
    for (const s of [-1, 1]) {
      let z = 60;
      while (z > -760) {
        const bd = 11 + R(id, 1) * 11,
          bw = 16,
          bh = 34 + R(id, 2) * 74 + (R(id, 3) > 0.85 ? 50 : 0);
        box(s * (17 + R(id, 4) * 2.5 + bw / 2), z - bd / 2, bw, bh, bd, id % 3);
        if (R(id, 5) > 0.45) edge.push([s * (17 + R(id, 4) * 2.5), bh, z, bd, id]);
        z -= bd + 1.5 + R(id, 6) * 4;
        id++;
      }
      z = 60;
      while (z > -760) {
        const bd = 22 + R(id, 1) * 16;
        box(s * (56 + R(id, 4) * 12), z - bd / 2, 30, 80 + R(id, 2) * 120, bd, id % 3);
        z -= bd + 6;
        id++;
      }
    }
    const merge = (L) => {
      let n = 0,
        m = 0;
      for (const G of L) {
        n += G.attributes.position.count;
        m += G.index.count;
      }
      const out = new T.BufferGeometry(),
        p = new Float32Array(n * 3),
        u = new Float32Array(n * 2),
        c = new Float32Array(n * 3),
        ix = new Uint32Array(m);
      let a = 0,
        b = 0;
      for (const G of L) {
        p.set(G.attributes.position.array, a * 3);
        u.set(G.attributes.uv.array, a * 2);
        c.set(G.attributes.color.array, a * 3);
        for (let i = 0; i < G.index.count; i++) ix[b + i] = G.index.array[i] + a;
        a += G.attributes.position.count;
        b += G.index.count;
      }
      out.setAttribute('position', new T.BufferAttribute(p, 3));
      out.setAttribute('uv', new T.BufferAttribute(u, 2));
      out.setAttribute('color', new T.BufferAttribute(c, 3));
      out.setIndex(new T.BufferAttribute(ix, 1));
      return out;
    };
    B.forEach((L, k) =>
      CITY.add(new T.Mesh(merge(L), new T.MeshBasicMaterial({ map: win[k], vertexColors: true, side: T.DoubleSide }))),
    );
    const col = [0x39c6ff, 0xff3d8a, 0x9a5cff, 0xffa23d, 0x36ffd0, 0xff4f4f];
    edge.forEach(([x, y, z, d, i]) => {
      const m = new T.Mesh(
        new T.BoxGeometry(0.18, 0.18, d),
        new T.MeshBasicMaterial({ color: new T.Color(col[i % 6]).multiplyScalar(1.6) }),
      );
      m.position.set(x, y + 0.1, z - d / 2);
      CITY.add(m);
      if (i % 2) {
        const v = new T.Mesh(new T.BoxGeometry(0.16, y, 0.16), m.material);
        v.position.set(x, y / 2, z);
        CITY.add(v);
      }
    });
    const words = [
        '電脳街',
        '月光',
        '夜行',
        '無双',
        '黒猫',
        '幻影',
        '深夜営業',
        '零式',
        '酔月',
        'RASPLATA',
        '秘密倶楽部',
        '居合道',
        '影',
      ],
      css = ['#39c6ff', '#ff3d8a', '#b07cff', '#ffa23d', '#36ffd0', '#ff5a5a'];
    const st = words.map((t, i) =>
      cv(128, 640, (q, W, H) => {
        const c = css[i % 6];
        q.fillStyle = '#070a16';
        q.fillRect(0, 0, W, H);
        q.strokeStyle = c;
        q.lineWidth = 7;
        q.shadowColor = c;
        q.shadowBlur = 18;
        q.strokeRect(12, 12, W - 24, H - 24);
        q.fillStyle = '#fff';
        q.textAlign = 'center';
        q.textBaseline = 'middle';
        if (t === 'RASPLATA') {
          q.translate(W / 2, H / 2);
          q.rotate(PI / 2);
          q.font = '700 96px serif';
          for (let k = 0; k < 3; k++) q.fillText(t, 0, 4, H - 70);
        } else {
          const n = t.length,
            f = Math.min(92, (H - 60) / n - 6);
          q.font = `700 ${f}px "Zen Old Mincho",serif`;
          [...t].forEach((ch, k) => {
            for (let j = 0; j < 3; j++) q.fillText(ch, W / 2, H / 2 + (k - (n - 1) / 2) * ((H - 70) / n));
          });
        }
      }),
    );
    for (let i = 0; i < 74; i++) {
      const s = i % 2 ? 1 : -1,
        h = 7 + R(i, 50) * 8,
        m = new T.Mesh(
          new T.PlaneGeometry(h / 5, h),
          new T.MeshBasicMaterial({ map: st[i % st.length], side: T.DoubleSide, color: new T.Color(1.5, 1.5, 1.5) }),
        );
      m.position.set(s * (15.6 - R(i, 51) * 1.6), 7 + R(i, 52) * R(i, 53) * 52, 20 - i * 10 - R(i, 54) * 6);
      CITY.add(m);
    }
    const low = new T.Group();
    CITY.children.forEach((o) => {
      const m = new T.Mesh(o.geometry, o.material);
      m.position.copy(o.position);
      m.rotation.copy(o.rotation);
      low.add(m);
    });
    low.scale.y = -1;
    CITY.add(low);
    const road = new T.Mesh(
      new T.PlaneGeometry(400, 1000),
      new T.MeshBasicMaterial({ color: 0x04060e, transparent: true, opacity: 0.8, depthWrite: true }),
    );
    road.rotation.x = -PI / 2;
    road.position.z = -340;
    CITY.add(road);
    road.renderOrder = 1;
    const trail = new T.Group();
    for (let i = 0; i < 90; i++) {
      const s = i % 2 ? 1 : -1,
        m = new T.Mesh(
          new T.BoxGeometry(0.13, 0.1, 7 + R(i, 60) * 16),
          new T.MeshBasicMaterial({ color: new T.Color(s > 0 ? 0xfff0d0 : 0xff2b30).multiplyScalar(2) }),
        );
      m.userData = {
        x: s * (2.2 + Math.floor(R(i, 61) * 3) * 3 + (i % 4 < 2 ? 0.6 : -0.6)),
        z: R(i, 62) * 760,
        v: s * 60,
      };
      m.position.y = 0.55 + (i % 3) * 0.1;
      m.renderOrder = 2;
      trail.add(m);
    }
    CITY.add(trail);
    CITY.userData.trail = trail;
    const top = new T.Mesh(new T.BoxGeometry(18, 60, 40), new T.MeshBasicMaterial({ color: 0x0a0d1c }));
    top.position.set(0, 40, 80);
    CITY.add(top);
    const rim = new T.Mesh(
      new T.BoxGeometry(18, 0.05, 0.05),
      new T.MeshBasicMaterial({ color: new T.Color(0x39c6ff).multiplyScalar(0.7) }),
    );
    rim.position.set(0, 70.05, 60);
    CITY.add(rim);
    CITY.userData.top = top;
  }
  S.add(CITY);
  const spr = (t, c, o) => {
    const m = new T.Sprite(
      new T.SpriteMaterial({
        map: t,
        color: c,
        opacity: o,
        transparent: true,
        blending: T.AdditiveBlending,
        fog: false,
        depthWrite: false,
      }),
    );
    S.add(m);
    return m;
  };
  const soft = cv(128, 128, (q, n) =>
      rad(q, n, [
        [0, 1],
        [0.25, 0.6],
        [0.55, 0.2],
        [1, 0],
      ]),
    ),
    moonT = cv(1024, 1024, (q, n) => {
      rad(
        q,
        n,
        [
          [0, 0.34],
          [0.3, 0.3],
          [0.42, 0.13],
          [0.7, 0.035],
          [1, 0],
        ],
        '150,180,255',
      );
      q.save();
      q.beginPath();
      q.arc(n / 2, n / 2, n * 0.285, 0, 7);
      q.clip();
      const z = q.createRadialGradient(n * 0.47, n * 0.46, 20, n / 2, n / 2, n * 0.3);
      z.addColorStop(0, '#ffffff');
      z.addColorStop(0.75, '#dfe8ff');
      z.addColorStop(1, '#a9bdf2');
      q.fillStyle = z;
      q.fillRect(0, 0, n, n);
      for (let i = 0; i < 70; i++) {
        const x = n * (0.24 + R(i, 1) * 0.52),
          y = n * (0.24 + R(i, 2) * 0.52),
          r = n * (0.008 + R(i, 3) ** 3 * 0.085);
        const e = q.createRadialGradient(x, y, 0, x, y, r);
        e.addColorStop(0, `rgba(110,130,190,${0.1 + R(i, 4) * 0.16})`);
        e.addColorStop(0.8, `rgba(110,130,190,.08)`);
        e.addColorStop(1, 'rgba(110,130,190,0)');
        q.fillStyle = e;
        q.fillRect(x - r, y - r, r * 2, r * 2);
      }
      q.restore();
    });
  const MOON = spr(moonT, new T.Color(1.25, 1.3, 1.5), 1);
  MOON.renderOrder = -1;
  const HAZE = [0, 1, 2, 3].map((i) => {
    const m = spr(soft, new T.Color([0x3a2cff, 0xff2f86, 0x1f6fff, 0x7a3bff][i]), 0.34);
    m.renderOrder = -1;
    return m;
  });
  const stars = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      size: 2.2,
      map: soft,
      transparent: true,
      blending: T.AdditiveBlending,
      fog: false,
      depthWrite: false,
    }),
  );
  {
    const a = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const h = R(i, 1) * 6.283,
        e = 0.05 + R(i, 2) * 1.4;
      a.set([Math.cos(h) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(h) * Math.cos(e) * 800], i * 3);
    }
    stars.geometry.setAttribute('position', new T.BufferAttribute(a, 3));
    stars.frustumCulled = false;
    stars.renderOrder = -2;
    S.add(stars);
  }
  S.fog = new T.Fog(0x10123a, 40, 430);
  // ---- 斬撃 ----
  const arcMat = () =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { k: { value: 0 }, fade: { value: 1 }, c: { value: new T.Color(0x3aa8ff) } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float k,fade;uniform vec3 c;float h(float x){return fract(sin(x*91.7)*4375.5);}
void main(){float a=v.x,head=k*1.25,tail=smoothstep(head-.85,head,a)*step(a,head);float r=v.y;float body=pow(r,3.)*smoothstep(1.,.985,r);float edge=smoothstep(.90,.985,r)*smoothstep(1.,.992,r);float st=.55+.45*h(floor(r*46.));float w=sin(a*3.1416);float q=tail*w*fade;gl_FragColor=vec4(c*body*st*1.5*q+vec3(1.1,1.25,1.5)*edge*2.6*q,1.);}`,
    });
  const ARC = [];
  window.slash = (i, o) => {
    let m = ARC[i];
    if (!m) {
      const G = new T.BufferGeometry(),
        n = 72,
        a = [],
        u = [],
        x = [];
      for (let j = 0; j <= n; j++)
        for (const r of [0, 1]) {
          const th = (j / n) * PI * 1.5 - PI * 0.75,
            rr = r ? 1 : 0.28;
          a.push(Math.sin(th) * rr, 0, Math.cos(th) * rr);
          u.push(j / n, r);
        }
      for (let j = 0; j < n; j++) {
        const b = j * 2;
        x.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
      G.setAttribute('position', new T.Float32BufferAttribute(a, 3));
      G.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
      G.setIndex(x);
      m = ARC[i] = new T.Mesh(G, arcMat());
      m.frustumCulled = false;
      m.renderOrder = 20;
      S.add(m);
    }
    m.visible = o.k > 0 && o.k < 1;
    if (!m.visible) return;
    m.material.uniforms.k.value = out(o.k * 1.6);
    m.material.uniforms.fade.value = 1 - ss(0.45, 1, o.k);
    if (o.c) m.material.uniforms.c.value.set(o.c);
    m.position.set(...o.p);
    m.rotation.order = 'YXZ';
    m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    m.scale.set((o.flip ? -1 : 1) * o.r * (0.9 + 0.25 * o.k), 1, o.r * (0.9 + 0.25 * o.k));
  };
  // ---- 火花：長さのある光の筋 ----
  const SP = [];
  window.spark = (i, o) => {
    let m = SP[i];
    const n = o.n ?? 160;
    if (!m) {
      const G = new T.BufferGeometry();
      G.setAttribute('position', new T.BufferAttribute(new Float32Array(280 * 18), 3));
      G.setAttribute('color', new T.BufferAttribute(new Float32Array(280 * 18), 3));
      m = SP[i] = new T.Mesh(
        G,
        new T.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: T.DoubleSide,
          fog: false,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = 21;
      S.add(m);
    }
    const t = o.t;
    m.visible = t > 0 && t < (o.life ?? 0.7);
    m.geometry.setDrawRange(0, n * 6);
    if (!m.visible) return;
    const p = m.geometry.attributes.position.array,
      c = m.geometry.attributes.color.array,
      C = w.cam.cam.position,
      V = new T.Vector3(),
      D = new T.Vector3(),
      E = new T.Vector3(),
      O = new T.Vector3(...o.p),
      L = o.life ?? 0.7;
    for (let j = 0; j < n; j++) {
      const a = R(j, i + 1) * 6.283,
        e = (R(j, i + 2) - 0.35) * 2.2,
        s = (o.s ?? 9) * (0.25 + R(j, i + 3) ** 2 * 1.3);
      V.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      if (o.d) V.addScaledVector(D.set(...o.d), 1.4).normalize();
      V.multiplyScalar(s);
      const f = (u) => {
        const q = (1 - Math.exp(-3.2 * u)) / 3.2;
        return E.copy(O)
          .addScaledVector(V, q)
          .add({ x: 0, y: -4 * u * u, z: 0 });
      };
      const A = f(Math.max(0, t - 0.035)).clone(),
        B = f(t).clone();
      D.copy(B)
        .sub(A)
        .normalize()
        .cross(B.clone().sub(C).normalize())
        .normalize()
        .multiplyScalar(
          (o.w ?? 0.012) * 0.26 * Math.min(5, B.distanceTo(C)) * (0.5 + R(j, 7)) * ss(0.5, 1.6, B.distanceTo(C)),
        );
      const k = cl(1 - t / (L * (0.4 + 0.6 * R(j, 8))));
      const q = [
        A.clone().sub(D),
        A.clone().add(D),
        B.clone().add(D),
        A.clone().sub(D),
        B.clone().add(D),
        B.clone().sub(D),
      ];
      q.forEach((v, h) => {
        p.set([v.x, Math.max(0.02, v.y), v.z], j * 18 + h * 3);
        const b = (h === 2 || h === 4 || h === 5 ? 2.6 : 0.5) * k,
          z = o.c ?? [1, 0.62, 0.25];
        c.set([z[0] * b, z[1] * b, z[2] * b], j * 18 + h * 3);
      });
    }
    m.geometry.attributes.position.needsUpdate = m.geometry.attributes.color.needsUpdate = true;
  };
  // ---- 地面を走る輪 ----
  const RG = [];
  window.ring = (i, o) => {
    let m = RG[i];
    if (!m) {
      m = RG[i] = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
          uniforms: { k: { value: 0 }, c: { value: new T.Color(0x6fc4ff) } },
          vertexShader:
            'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'varying vec2 v;uniform float k;uniform vec3 c;void main(){float r=length(v),a=atan(v.y,v.x);float e=.96-.03*sin(a*23.)*sin(a*7.);float q=.55*smoothstep(e-.35*(1.-k)-.03,e,r)*smoothstep(e+.02,e,r);gl_FragColor=vec4((c*1.6+.9*pow(q,6.))*q*(1.-k)*(1.-k)*2.,1.);}',
        }),
      );
      m.rotation.x = -PI / 2;
      m.renderOrder = 19;
      S.add(m);
    }
    m.visible = o.k > 0 && o.k < 1;
    m.position.set(...o.p);
    m.scale.setScalar(o.r * out(o.k));
    m.material.uniforms.k.value = cl(o.k);
    if (o.c) m.material.uniforms.c.value.set(o.c);
  };
  // ---- 一直線の閃光 ----
  const LN = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { o: { value: 1 } },
      vertexShader:
        'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;uniform float o;void main(){float x=1.-v.x*v.x;float a=exp(-abs(v.y)*60./x),b=exp(-abs(v.y)*9./x)*.35;gl_FragColor=vec4((vec3(2.4,2.6,3.)*a+vec3(.25,.6,1.5)*b)*o*x,1.);}',
    }),
  );
  LN.renderOrder = 30;
  S.add(LN);
  LN.visible = false;
  window.LINE = LN;
  // ---- 影の敵 ----
  const F = g.story.actors
    .filter((a) => a.model && !a.def.boss)
    .slice(0, 7)
    .map((a) => {
      const m = a.model;
      S.add(m.group);
      m.present();
      m.detail(true);
      m.silhouette(true, 0xff2448);
      m.line.color.setRGB(2.6, 0.22, 0.5);
      return m;
    });
  window.foe = (i, o, dt) => {
    const m = F[i];
    m.group.visible = !!o;
    if (!o) return;
    m.pose(o.pose, o.t ?? 0, o.rate ?? 14);
    m.update(dt);
    m.group.rotation.order = 'YXZ';
    m.group.rotation.set(o.rx ?? 0, o.dir ?? 0, o.rz ?? 0);
    m.group.position.set(...o.p);
  };
  const noFoe = (dt) => F.forEach((_, i) => foe(i, null, dt));
  Object.assign(window, { CITY, MOON, HAZE, R, cl, ss, mix, out, inn, T3: T, stars, F, noFoe });
  const V = (x, y, z) => new T.Vector3(x, y, z);
  window.META = {};
  window.sky = (az, y, sc, bright = 1) => {
    const c = CAM.p;
    MOON.position.set(c[0] + Math.sin(az) * 640, c[1] + y, c[2] + Math.cos(az) * 640);
    MOON.scale.setScalar(sc);
    MOON.material.opacity = bright;
    HAZE.forEach((h, i) => {
      const a = az + (i - 1.5) * 0.42;
      h.position.set(c[0] + Math.sin(a) * 600, 10 + i * 6, c[2] + Math.cos(a) * 600);
      h.scale.set(420, 230, 1);
    });
    stars.position.set(c[0], 0, c[2]);
  };
  const reset = (dt) => {
    LN.visible = false;
    ARC.forEach((m) => (m.visible = false));
    SP.forEach((m) => (m.visible = false));
    RG.forEach((m) => (m.visible = false));
    noFoe(dt);
    CITY.visible = true;
    CITY.position.set(0, 0, 0);
    M.group.visible = true;
    META = { rad: 0, ca: 0, flash: 0, dark: 0, soft: 0 };
    M.brace.low = M.brace.tuck = 0;
    S.fog.near = 40;
    S.fog.far = 430;
    S.fog.color.set(0x10123a);
    GRADE.expo = 0.95;
    GRADE.bloom = 0.4;
    M.nod = null;
    P.weapon && P.weapon.held.show(true);
    M.grasp && 0;
  };
  window.SHOTS = [];
  window.shotAt = (t) => SHOTS.find((s) => t >= s.a && t < s.b) ?? SHOTS.at(-1);
  window.tick = (t, dt) => {
    reset(dt);
    if (g.player && window.ARMED !== false) P.change('armed');
    const s = shotAt(t),
      u = t - s.a;
    s.f(u, dt, u / (s.b - s.a));
    const z = CITY.userData.trail;
    z.children.forEach((m) => {
      const d = m.userData;
      m.position.x = d.x;
      m.position.z = ((((d.z + d.v * t) % 760) + 760) % 760) - 720;
    });
    if (!SHOTS.keepSky) sky(...(s.sky ?? [PI, 95, 330]));
    if (s.sun) SUNAT(...s.sun);
    else SUNAT(4, 8, -9);
  };
})();
