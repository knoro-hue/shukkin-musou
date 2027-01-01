import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PartOpt } from './geo';
import { baseOf, isHome } from './closet';
import { forget, freeShape, JACKET, farShape, lineShape, lowShape, person, personBones, type Mark } from './people';
import { driftOf } from './closet';
import { characterMaterial } from './materials';
import { still } from './spring';
import { CharModel, RigBuilder } from './rig';

/** 人物。体・顔・服は素材（src/people）、眼鏡や名札などの小物はここで足す */
export interface FigureOpt {
  /** src/people の素材名 */
  /** 同じ人物に別の小物を付けるときの名前 */ variant?: string;
  key: string;
  scale?: number;
  /** 制帽などの色 */
  cap?: number;
  /** 野球帽の低い形にする */ sporty?: boolean;
  glasses?: boolean;
  /** 頭巾の色。口元も布で隠す */ hood?: number;
  /** 口ひげの色 */ mustache?: number;
  extra?: (b: Props) => void;
}

/** 小物を体に付ける道具。胸の前の小物は、その人の胸の厚みに合わせて前後させる */
export class Props {
  constructor(
    readonly rig: RigBuilder,
    readonly mark: Mark,
  ) {}
  private fit(bone: string, o?: PartOpt): PartOpt | undefined {
    if (!o?.p) return o;
    // 胸の小物は腰の上（高さ1.01）から、手の物はひじから測った位置で書く。骨に合わせて測り直す
    if (bone !== 'torso') return bone.startsWith('hand') ? this.from(this.rig.origin(`arm${bone[4]}2`), bone, o) : o;
    if (o.p[2] < 0.1) return this.from([0, 1.01, 0], bone, o);
    const y = 1.01 + o.p[1],
      c = this.mark.chest,
      z =
        y < 1.2
          ? c[0] + (c[1] - c[0]) * Math.max(0, (y - 1.1) / 0.1)
          : c[1] + (c[2] - c[1]) * Math.min(1, (y - 1.2) / 0.1);
    return this.from([0, 1.01, 0], bone, { ...o, p: [o.p[0], o.p[1], o.p[2] - 0.15 + z] });
  }
  private from(q: number[], bone: string, o: PartOpt): PartOpt {
    const b = this.rig.origin(bone);
    return { ...o, p: [o.p![0] + q[0] - b[0], o.p![1] + q[1] - b[1], o.p![2] + q[2] - b[2]] };
  }
  add(bone: string, g: THREE.BufferGeometry, color: number, o?: PartOpt) {
    this.rig.add(bone, g, color, this.fit(bone, o));
    return this;
  }
  box(bone: string, w: number, h: number, d: number, color: number, o?: PartOpt) {
    return this.add(bone, new THREE.BoxGeometry(w, h, d), color, o);
  }
}

interface Shape {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
}
const made = new Map<string, Shape>(),
  PI = Math.PI;
forget.push((name) => {
  const s = made.get(name);
  freeShape(s?.near);
  freeShape(s?.far);
  made.delete(name);
});

/** 体・頭・小物を1つの形にまとめる。同じ人物は使い回す */
function shape(o: FigureOpt): Shape {
  const name = o.variant ?? o.key,
    old = made.get(name);
  if (old) return old;
  const p = person(o.key),
    b = new RigBuilder(personBones(p)),
    t = new Props(b, p.mark),
    [hx, hy, hz] = b.origin('head'),
    m = p.mark,
    at = (x: number, y: number, z: number): [number, number, number] => [x - hx, y - hy, z - hz];
  if (o.glasses) {
    const [ex, ey, ez] = m.eye;
    for (const q of [1, -1])
      t.add('head', new THREE.TorusGeometry(0.029, 0.0016, 6, 26), 0x2a2430, {
        line: 0.1,
        p: at(ex * q, ey - 0.003, ez + 0.016),
        r: [0, 0.3 * q, 0],
        s: [1, 0.86, 1],
      }).box('head', 0.003, 0.004, 0.11, 0x2a2430, {
        line: 0.1,
        p: at((ex + 0.031) * q, ey + 0.004, ez - 0.045),
        r: [0, -0.26 * q, 0],
      });
    t.box('head', 0.018, 0.003, 0.003, 0x2a2430, { line: 0.1, p: at(0, ey + 0.004, ez + 0.023) });
  }
  if (o.hood !== undefined) {
    const w = m.wide + 0.05,
      y = m.eye[1],
      top = m.top[1] - y + 0.05,
      gap = 0.95;
    // 顔の前だけ開いた頭巾と、鼻から下の布
    t.add('head', new THREE.SphereGeometry(1, 30, 18, gap - PI * 1.5, PI * 2 - gap * 2, 0, PI * 0.78), o.hood, {
      p: at(0, y, hz - 0.01),
      s: [w, top, w * 1.12],
    })
      .add('head', new THREE.SphereGeometry(1, 30, 8, 0, PI * 2, 0, PI * 0.3), o.hood, {
        p: at(0, y + 0.004, hz + 0.004),
        s: [w * 1.02, top * 1.01, w * 1.2],
      })
      .add('head', new THREE.CylinderGeometry(1, 0.86, 0.1, 24, 1, true, -1.35, 2.7), 0x4a2c6e, {
        p: at(0, y - 0.088, hz),
        s: [m.wide + 0.012, 1, m.eye[2] - hz + 0.04],
      });
  }
  if (o.cap !== undefined) {
    // 頭の幅と奥行きに合わせた制帽
    const w = m.wide + 0.016,
      d = w * 1.06,
      z = hz + 0.012,
      y = m.eye[1] + 0.066,
      dark = new THREE.Color(o.cap).multiplyScalar(0.62).getHex();
    t.add('head', new THREE.CylinderGeometry(1, 0.98, o.sporty ? 0.024 : 0.036, 28), dark, {
      p: at(0, y, z),
      s: [w, 1, d],
    });
    if (o.sporty)
      t.add('head', new THREE.SphereGeometry(1, 28, 10, 0, PI * 2, 0, PI / 2), o.cap, {
        p: at(0, y + 0.005, z),
        s: [w, m.top[1] - y + 0.02, d],
      });
    else
      t.add('head', new THREE.CylinderGeometry(1.12, 1, 0.04, 28), o.cap, { p: at(0, y + 0.037, z), s: [w, 1, d] })
        .add('head', new THREE.SphereGeometry(1, 28, 8, 0, PI * 2, 0, PI / 2), o.cap, {
          p: at(0, y + 0.056, z),
          s: [w * 1.1, 0.045, d * 1.1],
        })
        .add('head', new THREE.SphereGeometry(0.013, 10, 8), 0xf0c84a, {
          p: at(0, y + 0.034, z + d * 1.05),
          s: [1, 1.2, 0.4],
        });
    t.add('head', new THREE.CylinderGeometry(1, 1, 0.008, 24, 1, false, -PI / 2, PI), o.sporty ? dark : 0x1c1a24, {
      p: at(0, y - 0.012, z + d * 0.6),
      r: [0.3, 0, 0],
      s: [w * 0.92, 1, d * 0.8],
    });
  }
  if (o.mustache !== undefined)
    for (const q of [1, -1])
      t.add('head', new THREE.SphereGeometry(1, 12, 8), o.mustache, {
        line: 0.2,
        p: at(0.014 * q, m.nose[1] - 0.016, m.nose[2] - 0.012),
        r: [0, 0.3 * q, -0.3 * q],
        s: [0.019, 0.0065, 0.008],
      });
  o.extra?.(t);
  const x = b.geometry();
  if (x) {
    const n = x.attributes.position.count,
      uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set(m.white, i * 2);
    x.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const k of ['aBlink', 'aTalk']) x.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    x.setAttribute('aHair', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  }
  const join = (body: THREE.BufferGeometry) => {
    const g = x ? mergeGeometries([body, x]) : body;
    g.computeBoundingSphere();
    g.userData.shared = true;
    return g;
  };
  const out = { near: join(p.geo), far: join(farShape(p.geo, p.geo.userData.far)) };
  out.near.userData.line = lineShape(out.near);
  out.near.userData.skirt = out.far.userData.skirt = p.hem > 0;
  x?.dispose();
  made.set(name, out);
  return out;
}

export function figure(o: FigureOpt): CharModel {
  const p = person(o.key),
    g = shape(o),
    b = new RigBuilder(personBones(p)),
    s = o.scale ?? 1,
    sway = still(),
    hip = p.bones.legR1[1];
  const drift = p.hem ? null : driftOf(o.key);
  if (drift) sway.flow.value.set(drift.flow, +drift.open);
  sway.span.value.set(
    p.mark.top[1],
    drift ? hip + drift.drop + (drift.open ? 0.4 : 0.27) : hip + 0.06,
    (drift && -(hip + drift.drop)) ||
      p.hem ||
      (p.skirt ? 1 : p.long ? -1 : 0) *
        (hip - (hip - p.bones.legR2[1]) * (JACKET.test(baseOf(o.key)) ? 0.45 : p.long ? 0.85 : 0.62)),
    p.bones.torso[1] + 0.12,
  );
  const m = new CharModel(
    g.near,
    b.bones,
    b.names,
    s,
    0.0062 / Math.sqrt(s),
    (p.mark.top[1] + 0.1) * s,
    characterMaterial(p.map, sway),
    g.far,
    sway,
  );
  if (isHome(o.key)) m.grow();
  return m;
}

/** 大勢用。骨の行列を1枚の画像にしておき、大勢をなめらかに動かす。low はいちばん遠くで使う粗い面 */
interface Baked {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  low: THREE.BufferGeometry;
  map: THREE.Texture;
  bones: THREE.DataTexture;
  /** 1周で進む距離 */ go: number;
}
function bake(key: string, run: (m: CharModel, put: (row: number, i: number, e: number[]) => void) => number): Baked {
  const p = person(key),
    src = shape({ key }),
    b = new RigBuilder(personBones(p)),
    m = new CharModel(src.near, b.bones, b.names, 1, 0, 1, characterMaterial(p.map)),
    N = b.bones.length,
    D = new Float32Array((WALK + 1) * N * 12);
  const go = run(m, (row, i, e) => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) D[(row * N * 3 + i * 3 + r) * 4 + c] = e[c * 4 + r];
  });
  m.dispose();
  const bones = new THREE.DataTexture(D, N * 3, WALK + 1, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  return { ...src, low: lowShape(src.near, key), map: p.map, bones, go };
}
const WALK = 32;
/** 歩く1周と立ち姿 */
export const walkerGeometry = (key: string): Baked => bake(key, (m, put) => m.bakeWalk(WALK, put));
/** 席で働く姿 */
export const crowdGeometry = (key: string): Baked =>
  bake(key, (m, put) => {
    m.bakePose('sitWork', 3.2, WALK, put);
    return 1;
  });
