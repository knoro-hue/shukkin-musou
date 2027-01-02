import * as THREE from 'three';

/** 街の灯りの部品の名前。高い所にいる間だけ見せる（stage.ts の hoist） */
export const CITY_LIGHTS = 'cityLights';

function picture(size: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** 番号から決まる 0〜1 の数 */
const r = (i: number, s: number) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** 冒頭の夜に足す、大きな月と星と、高い所から見下ろしたときの街の灯り */
export function nightSky(group: THREE.Group) {
  const face = picture(256, (g) => {
    const halo = g.createRadialGradient(128, 128, 50, 128, 128, 128);
    halo.addColorStop(0, 'rgba(190,210,255,.5)');
    halo.addColorStop(0.35, 'rgba(120,150,240,.16)');
    halo.addColorStop(1, 'rgba(90,110,220,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 256, 256);
    const disc = g.createRadialGradient(118, 116, 8, 128, 128, 56);
    disc.addColorStop(0, '#ffffff');
    disc.addColorStop(0.8, '#e2eaff');
    disc.addColorStop(1, '#b4c6f4');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(128, 128, 54, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(120,140,190,.2)';
    for (const [x, y, q] of [
      [112, 112, 15],
      [146, 124, 10],
      [124, 150, 12],
      [150, 152, 6],
      [104, 140, 6],
    ]) {
      g.beginPath();
      g.arc(x, y, q, 0, 7);
      g.fill();
    }
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: face, fog: false, depthWrite: false }));
  moon.position.set(66, 177, -28);
  moon.scale.setScalar(66);
  moon.renderOrder = 5;
  group.add(moon);

  const dot = picture(32, (g) => {
    const q = g.createRadialGradient(16, 16, 2, 16, 16, 16);
    q.addColorStop(0, '#fff');
    q.addColorStop(0.3, 'rgba(255,255,255,.75)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 32, 32);
  });
  const dots = (n: number, size: number, tint: number[], at: (i: number) => [number, number, number]) => {
    const p = new Float32Array(n * 3),
      q = new Float32Array(n * 3),
      k = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p.set(at(i), i * 3);
      k.set(tint[i % tint.length]).toArray(q, i * 3);
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.BufferAttribute(p, 3));
    o.setAttribute('color', new THREE.BufferAttribute(q, 3));
    const m = new THREE.Points(
      o,
      new THREE.PointsMaterial({
        size,
        map: dot,
        vertexColors: true,
        transparent: true,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    m.renderOrder = 5;
    group.add(m);
    return m;
  };
  dots(260, 1.6, [0xffffff, 0xbfd0ff, 0xfff0d8], (i) => {
    const a = r(i, 1) * 6.283,
      e = 0.66 + r(i, 2) * 0.8;
    return [-60 + Math.cos(a) * Math.cos(e) * 222, -8 + Math.sin(e) * 222, -60 + Math.sin(a) * Math.cos(e) * 222];
  });
  // 通りに沿って並ぶ灯りと、家々に散る灯り
  dots(3200, 2.2, [0xffd28a, 0xfff2cc, 0xffb45c, 0x9fd0ff, 0xffe0a8, 0xff6a5a], (i) => {
    const x = -260 + r(i, 3) * 320,
      z = -260 + r(i, 4) * 320;
    if (i % 3) return [x, 3 + r(i, 5) * 26, z];
    return i % 2 ? [-101 + (r(i, 6) - 0.5) * 16, 4, z] : [x, 4, -91 + (r(i, 7) - 0.5) * 12];
  }).name = CITY_LIGHTS;
}
