import * as THREE from 'three';
import { garment, type WearId } from '../config/wear';
import { GeoBag, type PartOpt } from './geo';
import { isMotif, MotifCurve } from './motif';
import { metalMaterial, outlineMaterial } from './materials';

/** モデルの頭の寸法。頭の骨から測った、正面向きの座標（m） */
export interface Skullcap {
  /** 左目 */ eye: THREE.Vector3;
  /** 顔の表面の前後 */ face: number;
  /** 髪のてっぺん、耳の高さでの髪の横幅、頭の前後の真ん中 */ top: number;
  wide: number;
  mid: number;
  /** 左の耳たぶ */ ear: THREE.Vector3;
}
const PI = Math.PI,
  num = (hex: string) => parseInt(hex.slice(1), 16);

/** 頭と顔の飾りの形。めがね・ヘッドホン・帽子など */
function shapeOf(own: WearId, k: Skullcap): THREE.BufferGeometry {
  const d = garment(own),
    id = d.like ?? own,
    a = num(d.dye),
    b = num(d.dye2 ?? d.dye),
    bag = new GeoBag(true),
    add = (g: THREE.BufferGeometry, c: number, p: [number, number, number], o: PartOpt = {}) =>
      bag.add(g, c, { line: 0.5, ...o, p }),
    { eye: e, top, wide, mid } = k,
    /** 頭の丸みに沿った場所。side は横への傾き、tip は前への傾き（rad） */
    crown = (side: number, tip: number, lift = 0): [number, number, number] => {
      const h = top - e.y,
        w = wide * 0.94;
      return [
        Math.sin(side) * Math.cos(tip) * (w + lift),
        e.y + Math.cos(side) * Math.cos(tip) * (h + lift),
        mid + Math.sin(tip) * (w + lift),
      ];
    };
  if (d.part === 'ear') {
    for (const s of [1, -1]) {
      const { x, y, z } = k.ear,
        at = (dy: number, dx = 0.002, dz = 0): [number, number, number] => [(x + dx) * s, y + dy, z + 0.004 + dz],
        ball = (r: number, c: number, p: [number, number, number], sc: [number, number, number] = [1, 1, 1]) =>
          add(new THREE.SphereGeometry(r, 14, 10), c, p, { s: sc, line: 0.12 });
      if (d.gem === 'hoop')
        add(new THREE.TorusGeometry(0.0085, 0.0011, 8, 26).rotateY(PI / 2 - 0.5 * s), a, at(-0.0085), { line: 0.12 });
      else if (d.gem === 'bar') {
        ball(0.0018, a, at(0));
        add(new THREE.CylinderGeometry(0.0009, 0.0009, 0.024, 8), a, at(-0.0135), { line: 0.12 });
      } else if (d.gem === 'drop') {
        ball(0.0018, a, at(0));
        add(new THREE.CylinderGeometry(0.0005, 0.0005, 0.009, 6), a, at(-0.005), { line: 0 });
        ball(0.0036, b, at(-0.0125), [1, 1.45, 1]);
      } else if (d.gem === 'long') {
        ball(0.0018, a, at(0));
        add(new THREE.CylinderGeometry(0.0006, 0.0006, 0.034, 6), a, at(-0.018), { line: 0 });
        ball(0.0028, a, at(-0.0365));
      } else if (isMotif(d.gem)) {
        ball(0.0018, a, at(0));
        add(new THREE.CylinderGeometry(0.0005, 0.0005, 0.008, 6), a, at(-0.005), { line: 0 });
        add(new THREE.TubeGeometry(new MotifCurve(d.gem, 0.0068), 52, 0.0011, 6, true), a, at(-0.0155), {
          r: [0, 0.35 * s, 0],
          line: 0.12,
        });
      } else if (d.gem === 'stone') {
        ball(0.0036, a, at(0, 0.0005));
        ball(0.0029, b, at(0, 0.0032));
      } else ball(d.gem === 'pearls' ? 0.0038 : 0.0024, a, at(0));
    }
  } else if (d.genre === 'めがね' || id === 'platinum') {
    const x = e.x * 1.76,
      y = e.y - 0.004,
      z = k.face + 0.011,
      round = id === 'silver' || id === 'platinum',
      dark = id === 'shades',
      rim = id === 'glasses' ? 0.0026 : round ? 0.0013 : 0.002,
      R = 0.0265;
    for (const s of [1, -1]) {
      const ring = round
        ? new THREE.TorusGeometry(R, rim, 8, 34)
        : new THREE.TorusGeometry(R, rim, 8, id === 'redglasses' ? 34 : 4).rotateZ(id === 'redglasses' ? 0 : PI / 4);
      const wideK = round ? 1.06 : id === 'redglasses' ? 1.18 : 1.34,
        tall = round ? 1 : id === 'redglasses' ? 0.78 : 1.0;
      ring.scale(wideK, tall, 1);
      add(ring, a, [x * s, y, z], { r: [0, 0.2 * s, 0], line: 0.12 });
      if (dark) {
        const lens = new THREE.CylinderGeometry(R, R, 0.0016, 4).rotateX(PI / 2).rotateZ(PI / 4);
        lens.scale(wideK, tall, 1);
        add(lens, 0x17181f, [x * s, y, z], { r: [0, 0.2 * s, 0], line: 0 });
      }
      const out = x + R * wideK * (round || id === 'redglasses' ? 1 : 0.72),
        back = k.face - 0.1;
      add(new THREE.BoxGeometry(0.0022, 0.0034, z - back), a, [(out + 0.004) * s, y + 0.006, (z + back) / 2 - 0.006], {
        r: [0, 0.1 * s, 0],
        line: 0.12,
      });
    }
    add(new THREE.BoxGeometry(0.017, 0.0026, 0.0026), a, [0, y + 0.004, z + 0.0045], { line: 0.12 });
  } else if (id === 'phones') {
    const w = wide + 0.006,
      h = top - e.y + 0.012;
    add(new THREE.TorusGeometry(1, 0.075, 8, 40, PI), a, [0, e.y - 0.004, mid], { s: [w, h, 0.16] });
    for (const s of [1, -1]) {
      add(new THREE.CylinderGeometry(0.041, 0.044, 0.032, 26).rotateZ(PI / 2), a, [w * s, e.y - 0.012, mid]);
      add(new THREE.CylinderGeometry(0.028, 0.03, 0.007, 24).rotateZ(PI / 2), b, [(w + 0.019) * s, e.y - 0.012, mid], {
        line: 0.2,
      });
    }
  } else if (id === 'catears')
    for (const s of [1, -1]) {
      const p = crown(0.6 * s, 0.1, 0.022);
      add(new THREE.ConeGeometry(0.037, 0.078, 18), a, p, { r: [0.05, 0, -0.42 * s], s: [1, 1, 0.55] });
      add(new THREE.ConeGeometry(0.023, 0.052, 16), b, [p[0], p[1] - 0.004, p[2] + 0.012], {
        r: [0.05, 0, -0.42 * s],
        s: [1, 1, 0.45],
        line: 0,
      });
    }
  else if (id === 'ribbon') {
    const [x, y, z] = crown(0.86, 0.3, 0.008);
    for (const s of [1, -1])
      add(new THREE.SphereGeometry(1, 16, 10), a, [x + 0.026 * s * 0.75, y - 0.026 * s * 0.6, z], {
        r: [0, 0, -0.68],
        s: [0.03, 0.021, 0.011],
      });
    add(new THREE.SphereGeometry(0.0095, 12, 8), a, [x, y, z + 0.007]);
    for (const s of [1, -1])
      add(new THREE.BoxGeometry(0.013, 0.05, 0.004), a, [x + 0.012 * s + 0.004, y - 0.034, z - 0.002], {
        r: [0, 0, 0.3 * s],
      });
  } else if (id === 'flowerpin')
    [
      [0.98, 0.36, 1],
      [1.22, 0.3, 0.8],
      [0.82, 0.12, 0.72],
    ].forEach(([q, t, m]) => {
      const [x, y, z] = crown(q, t, 0.006);
      for (let i = 0; i < 5; i++) {
        const c = (i / 5) * PI * 2;
        add(
          new THREE.SphereGeometry(1, 10, 8),
          a,
          [x + 0.004, y + Math.sin(c) * 0.0125 * m, z + Math.cos(c) * 0.0125 * m],
          {
            s: [0.0055 * m, 0.0095 * m, 0.0095 * m],
            line: 0.25,
          },
        );
      }
      add(new THREE.SphereGeometry(0.0062 * m, 8, 6), b, [x + 0.008, y, z], { line: 0 });
    });
  else if (id === 'minihat') {
    const [x, y, z] = crown(0.5, 0.26, -0.006),
      r: [number, number, number] = [0.24, 0, -0.46],
      up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...r)),
      at = (h: number): [number, number, number] => [x + up.x * h, y + up.y * h, z + up.z * h];
    add(new THREE.CylinderGeometry(0.056, 0.056, 0.006, 30), a, at(0), { r });
    add(new THREE.CylinderGeometry(0.036, 0.034, 0.058, 28), a, at(0.03), { r });
    add(new THREE.CylinderGeometry(0.0358, 0.0352, 0.012, 28), b, at(0.011), { r, line: 0 });
  } else if (id === 'beret') {
    const w = wide * 1.06,
      y = top - 0.038;
    add(new THREE.SphereGeometry(1, 30, 16), a, [0.018, y - 0.004, mid - 0.012], {
      r: [-0.16, 0, -0.2],
      s: [w * 1.05, 0.06, w * 1.08],
    });
    add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.018, 8), a, [0.026, y + 0.06, mid - 0.02], {
      r: [-0.16, 0, -0.2],
    });
  }
  return bag.build();
}
/** 頭の骨の下に付ける形。old は後ろ向きに作られたモデル */
export function headgear(id: WearId, k: Skullcap): THREE.Group {
  const g = shapeOf(id, k),
    o = new THREE.Group();
  o.name = 'hat';
  o.add(
    new THREE.Mesh(g, metalMaterial(id === 'shades' ? THREE.DoubleSide : THREE.FrontSide)),
    new THREE.Mesh(g, outlineMaterial(0.0045)),
  );
  for (const m of o.children) m.frustumCulled = false;
  return o;
}
