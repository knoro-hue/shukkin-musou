import * as THREE from 'three';
import { kitOf } from '../save/kit';
import type { V3 } from './geo';
import { plant } from './tufts';

/**
 * 猫「もちゃ」の体と塗り。形は src/cat/mocha.bin（tools/cat/sculpt.mjs が彫る）。
 * 主人公たちと同じセル画の絵柄：小さな毛束（tufts.ts）、くっきりした塗り分け、描いた瞳。色は元の形での場所から決める
 */
/** 右目の中心（左右対称）と、鼻 */
export const EYE: V3 = [0.0485, 0.378, 0.268];
export const NOSE: V3 = [0, 0.344, 0.292];
export const SPINE: V3[] = [
  [0, 0.282, -0.159],
  [0, 0.276, -0.038],
  [0, 0.285, 0.125],
  [0, 0.347, 0.149],
];
/** 背骨に足した2つの節。腰と胸の間、胸と首の間 */
export const LOIN: V3 = [0, 0.276, -0.038];
export const NAPE: V3 = [0, 0.285, 0.125];
export const TAIL: V3[] = [
  [0, 0.295, -0.2],
  [0, 0.335, -0.285],
  [0, 0.41, -0.34],
  [0, 0.5, -0.345],
];
const rgb = (hex: number) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4))})`;
/** p は元の形での場所、z は (頭, 尻尾, 耳の内側, くぼみ)。境目はぼかし、絵の具を引いたように毛の流れで波打たせる */
export const DYE = `
float cutAt(float e, float x){ float w = fwidth(x) * .7 + 1e-5; return smoothstep(e - w, e + w, x); }
float soft(float e, float w, float x){ return smoothstep(e - w, e + w, x); }
float wave(float x){ return sin(x) * .6 + sin(x * 2.3 + 1.7) * .4; }
float stripe(float x, float w){ float a = abs(fract(x) - .5) * 2.; return 1. - smoothstep(w * .55, w, a); }
vec3 dyeAt(vec3 p, vec4 z){
  const vec3 INK = ${rgb(0x5b3a33)}, BARK = ${rgb(0x94644a)}, DUST = ${rgb(0xc08f66)}, GOLD = ${rgb(0xe5ab69)}, SNOW = ${rgb(0xf6ede4)}, ROSE = ${rgb(0xf0b0a6)};
  float s = abs(p.x); vec3 c;
  if (z.y > .5) { // 尻尾：太い輪の縞と、濃い先
    float a = p.y + p.z * -.35 + wave(p.x * 40. + p.z * 30.) * .006; c = mix(GOLD, DUST, soft(.42, .08, a));
    c = mix(c, BARK, stripe(a * 9.5, .62) * .85); return mix(c, INK, soft(.72, .05, a)); }
  if (z.z > .5) return mix(ROSE, SNOW, soft(.452, .012, .9 - p.y) * .0);
  if (z.x > .5) { // 頭：額の縦縞、白い鼻筋と口元、左の頬は白、右は金茶
    float up = p.y - ${EYE[1].toFixed(3)}, w = wave(p.x * 60. + p.y * 25.) * .003;
    c = mix(DUST, BARK, soft(.0, .035, up - s * .2 + w)); c = mix(c, GOLD, soft(.082, .012, s + w) * (1. - soft(.045, .02, up)));
    float lane = s - .5 * max(0., up - .03) * .35, thin = smoothstep(.024, .05, up) * (1. - smoothstep(.085, .115, up) * .5);
    float mark = max(1. - smoothstep(.0028, .0062, abs(lane - .021)), 1. - smoothstep(.0024, .0056, abs(lane - .045 - up * .1))) * thin;
    c = mix(c, INK, mark * .85); c = mix(c, INK, soft(.505, .012, p.y) * .8);
    float front = soft(.14, .02, p.z), half_ = .0175 * smoothstep(.07, -.035, up) + .0008, blaze = (1. - smoothstep(half_ * .75, half_ * 1.15, abs(p.x - .001))) * (1. - soft(.052, .012, up));
    float mouth = 1. - soft(.040, .006, length(vec2(s * .92, up + .046)) + w), cheek = soft(.006, .008, p.x) * (1. - soft(-.018, .008, up - s * .12 + w)), chin = 1. - soft(-.062, .007, up + max(0., -p.x - .02) * .9);
    return mix(c, SNOW, max(front * max(blaze, mouth), max(cheek, chin))); }
  float w = wave(p.z * 52. + p.y * 30.) * .008; // 胴：背は濃く、脇は金茶、胸・腹・足先は白
  c = mix(GOLD, DUST, soft(.245, .03, p.y + w)); c = mix(c, BARK, soft(.318, .025, p.y + w));
  c = mix(c, INK, stripe(p.z * 11. + .1 + p.y * 1.4 + w * 6., .42) * soft(.255, .03, p.y + w) * (1. - soft(.1, .02, p.z)) * .8);
  float leg = p.z > 0. ? .19 : .075, bib = soft(.100, .014, p.z + (.27 - p.y) * .4 - s * .42 + w * .8), low = 1. - soft(leg, .01, p.y + w * .8), belly = (1. - soft(.165, .012, p.y + w * .6)) * soft(-.1, .02, p.z);
  return mix(c, SNOW, max(bib * (1. - soft(.335, .012, p.y)), max(low, belly))); }
`;

/** 目と口の絵。左上=開いた目、右上=閉じた目、左下=鼻と口。目は左側が目がしら */
let sheet: THREE.CanvasTexture | null = null;
export function faceSheet(): THREE.CanvasTexture {
  if (sheet) return sheet;
  const S = 512,
    c = document.createElement('canvas'),
    g = c.getContext('2d')!;
  c.width = c.height = S * 2;
  // 絵は256四方の目盛りで描き、2倍に引き伸ばす
  g.scale(2, 2);
  const LINE = '#35201f',
    oval = (x: number, y: number, a: number, b: number, fill: string | CanvasGradient, turn = 0) => {
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(x, y, a, b, turn, 0, 7);
      g.fill();
    },
    /** 目の形。丸く大きく、目じりだけ少し上がる */ rim = () => {
      g.beginPath();
      g.moveTo(34, 142);
      g.bezierCurveTo(44, 74, 92, 42, 140, 44);
      g.bezierCurveTo(196, 46, 226, 84, 224, 124);
      g.bezierCurveTo(222, 182, 178, 216, 130, 214);
      g.bezierCurveTo(80, 212, 46, 184, 34, 142);
      g.closePath();
    },
    at: [number, number] = [131, 128];
  g.lineJoin = g.lineCap = 'round';
  g.save();
  rim();
  g.clip();
  // 瞳：上は深い緑、下へ行くほど明るい金
  const iris = g.createLinearGradient(0, 44, 0, 216);
  iris.addColorStop(0, '#3a4a2c');
  iris.addColorStop(0.34, '#7d8a34');
  iris.addColorStop(0.68, '#cfc04c');
  iris.addColorStop(1, '#fbf0a2');
  g.fillStyle = iris;
  g.fillRect(0, 0, 256, 256);
  // 瞳の中の、放射状の筋
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2,
      r = 46 + ((i * 37) % 17);
    g.strokeStyle = i % 3 ? 'rgba(255,250,180,.20)' : 'rgba(40,70,40,.26)';
    g.lineWidth = 1.6 + (i % 4) * 0.7;
    g.beginPath();
    g.moveTo(at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r);
    g.lineTo(at[0] + Math.cos(a) * 92, at[1] + Math.sin(a) * 92);
    g.stroke();
  }
  // 下にたまる光
  const pool = g.createRadialGradient(at[0], 204, 4, at[0], 200, 66);
  pool.addColorStop(0, 'rgba(255,252,206,.95)');
  pool.addColorStop(1, 'rgba(255,246,160,0)');
  g.fillStyle = pool;
  g.fillRect(0, 120, 256, 136);
  // 瞳の芯
  oval(at[0], at[1] - 2, 36, 58, '#1c1a22');
  const deep = g.createLinearGradient(0, 70, 0, 184);
  deep.addColorStop(0.4, 'rgba(70,90,80,0)');
  deep.addColorStop(1, 'rgba(110,140,90,.75)');
  oval(at[0], at[1] - 2, 31, 53, deep);
  // ふちの濃い輪と、まぶたの影
  g.strokeStyle = 'rgba(32,44,34,.55)';
  g.lineWidth = 16;
  rim();
  g.stroke();
  const lid = g.createLinearGradient(0, 40, 0, 122);
  lid.addColorStop(0, 'rgba(28,24,40,.72)');
  lid.addColorStop(1, 'rgba(28,24,40,0)');
  g.fillStyle = lid;
  g.fillRect(0, 30, 256, 100);
  // 光。大きな楕円と、反対の下に小さな丸
  oval(98, 92, 23, 28, '#fff', 0.35);
  oval(168, 172, 11, 13, 'rgba(255,255,255,.95)');
  oval(150, 78, 7, 8, 'rgba(255,255,255,.8)');
  g.restore();
  g.strokeStyle = LINE;
  g.lineWidth = 5;
  rim();
  g.stroke();
  // 上まぶたの線。真ん中が太く、目じりで短く跳ねる
  g.fillStyle = LINE;
  g.beginPath();
  g.moveTo(26, 150);
  g.bezierCurveTo(36, 62, 92, 28, 144, 30);
  g.bezierCurveTo(192, 32, 220, 56, 244, 58);
  g.bezierCurveTo(240, 78, 234, 92, 230, 112);
  g.bezierCurveTo(218, 72, 186, 52, 142, 52);
  g.bezierCurveTo(92, 52, 54, 82, 38, 146);
  g.closePath();
  g.fill();
  // 閉じた目
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(256 + 34, 140);
  g.bezierCurveTo(256 + 76, 190, 256 + 172, 190, 256 + 224, 126);
  g.stroke();
  // 鼻と口
  const y = 256,
    nose = g.createLinearGradient(0, y + 48, 0, y + 100);
  nose.addColorStop(0, '#f4b3ac');
  nose.addColorStop(1, '#d97f80');
  g.fillStyle = nose;
  g.beginPath();
  g.moveTo(96, y + 62);
  g.quadraticCurveTo(128, y + 50, 160, y + 62);
  g.quadraticCurveTo(158, y + 84, 128, y + 100);
  g.quadraticCurveTo(98, y + 84, 96, y + 62);
  g.fill();
  oval(114, y + 66, 9, 4, 'rgba(255,255,255,.85)', -0.2);
  g.strokeStyle = '#8a5450';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(128, y + 100);
  g.lineTo(128, y + 118);
  g.moveTo(74, y + 120);
  g.quadraticCurveTo(102, y + 148, 128, y + 118);
  g.quadraticCurveTo(154, y + 148, 182, y + 120);
  g.stroke();
  sheet = new THREE.CanvasTexture(c);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  sheet.userData.keep = true;
  return sheet;
}

/**
 * 光を受ける向きを、大きな丸みへ寄せる。彫った形の細かな凸凹で影がまだらにならず、主人公の顔や髪と同じ、なめらかな陰になる
 */
function round(pos: Float32Array, nor: Int8Array, zone: Uint8Array) {
  const p = new THREE.Vector3(),
    a = new THREE.Vector3(),
    n = new THREE.Vector3(),
    spine = new THREE.Line3(new THREE.Vector3(0, 0.235, -0.15), new THREE.Vector3(0, 0.25, 0.1)),
    bones = TAIL.map((v) => new THREE.Vector3(...v));
  for (let i = 0; i < pos.length / 3; i++) {
    p.fromArray(pos, i * 3);
    n.fromArray(nor, i * 3).normalize();
    let k = 0.6;
    if (zone[i * 4 + 2] > 90) k = 0;
    else if (zone[i * 4 + 1] > 127) {
      let near = 9;
      for (let j = 0; j < 3; j++) {
        const q = new THREE.Line3(bones[j], bones[j + 1]).closestPointToPoint(p, true, new THREE.Vector3()),
          d = q.distanceTo(p);
        if (d < near) [near] = [d, a.copy(q)];
      }
    } else if (zone[i * 4] > 127) {
      a.set(0, 0.372, 0.17);
      // 耳は、彫ったままの向き
      k = p.y > 0.47 && Math.abs(p.x) > 0.04 ? 0.2 : 0.72;
    } else {
      spine.closestPointToPoint(p, true, a);
      k = THREE.MathUtils.smoothstep(p.y, 0.09, 0.17) * 0.66;
    }
    if (!k) continue;
    n.lerp(p.sub(a).normalize(), k).normalize();
    for (let e = 0; e < 3; e++) nor[i * 3 + e] = Math.round(n.getComponent(e) * 127);
  }
}

/**
 * 胴の重みを配り直す。彫ったままだと関節の境目で急に折れるので、腰から胸、胸から首へ、
 * 足した節（cat.ts の loin と nape）を挟んで少しずつ移す。脚の付け根も、胴へなだらかにつなぐ
 */
function limber(pos: Float32Array, bone: Uint8Array, wide: Float32Array, zone: Uint8Array) {
  const step = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.length / 3; i++) {
    if (zone[i * 4] > 127 || zone[i * 4 + 1] > 127) continue;
    const y = pos[i * 3 + 1],
      z = pos[i * 3 + 2],
      has = new Map<number, number>();
    for (let k = 0; k < 4; k++) has.set(bone[i * 4 + k], (has.get(bone[i * 4 + k]) ?? 0) + wide[i * 4 + k]);
    const take = (b: number) => {
        const v = has.get(b) ?? 0;
        has.delete(b);
        return v;
      },
      add = (b: number, v: number) => void (v > 1e-4 && has.set(b, (has.get(b) ?? 0) + v)),
      trunk = take(0) + take(1);
    // 太ももと肩の上のほうは、胴と分け合う
    let more = 0;
    for (const b of [9, 13, 17, 21]) {
      const v = has.get(b);
      if (!v) continue;
      const k = v * 0.45 * step(y, 0.13, 0.24);
      has.set(b, v - k);
      more += k;
    }
    const all = trunk + more,
      // 腰 → 途中の節 → 胸。それぞれ、長い区間をかけて移る
      a = step(z, -0.15, -0.03),
      b = step(z, -0.05, 0.085);
    add(0, all * (1 - a));
    add(25, all * a * (1 - b));
    add(1, all * a * b);
    // 首の付け根は、胸と首の間の節へ寄せる
    const neck = take(2);
    add(26, neck * 0.5 * (1 - step(y, 0.29, 0.35)));
    add(2, neck * (1 - 0.5 * (1 - step(y, 0.29, 0.35))));
    const L = [...has].sort((p, q) => q[1] - p[1]).slice(0, 4),
      sum = L.reduce((n, q) => n + q[1], 0);
    for (let k = 0; k < 4; k++) {
      bone[i * 4 + k] = L[k]?.[0] ?? 0;
      wide[i * 4 + k] = (L[k]?.[1] ?? 0) / sum;
    }
  }
}

type Coat = Record<'body' | 'fur' | 'edge' | 'cast' | 'eyes' | 'mouth', THREE.BufferGeometry>;
let made: Coat | null = null;
/** 体・目・口の形。1匹ぶんを使い回す */
export function coatOf() {
  if (made) return made;
  const raw = kitOf('cat/mocha.bin').slice().buffer,
    [n, nf, m, mf] = new Uint32Array(raw, 0, 4);
  let o = 16;
  const i16 = (len: number, k: number) => {
      const a = Float32Array.from(new Int16Array(raw, o, len), (v) => v / k);
      o += len * 2;
      return a;
    },
    index = (len: number) => {
      const a = new Uint16Array(raw.slice(o, o + len * 2));
      o += len * 2;
      return a;
    },
    bytes = (len: number) => {
      const a = raw.slice(o, o + len);
      o += len;
      return a;
    };
  const pos = i16(n * 3, 4e4),
    tri = index(nf),
    fp = i16(m * 3, 4e4),
    uv = i16(m * 2, 3e4),
    ft = index(mf),
    nor = new THREE.BufferAttribute(new Int8Array(bytes(n * 3)), 3, true),
    bone = new Uint8Array(bytes(n * 4)),
    wt = new Uint8Array(bytes(n * 4)),
    zone = new Uint8Array(bytes(n * 4)),
    fn = new Int8Array(bytes(m * 3));
  round(pos, nor.array as Int8Array, zone);
  const body = new THREE.BufferGeometry(),
    wide = new Float32Array(n * 4);
  // 重みの合計を、きっちり1にする
  for (let i = 0; i < n; i++) {
    const s = wt[i * 4] + wt[i * 4 + 1] + wt[i * 4 + 2] + wt[i * 4 + 3];
    for (let k = 0; k < 4; k++) wide[i * 4 + k] = wt[i * 4 + k] / s;
  }
  limber(pos, bone, wide, zone);
  body.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  body.setAttribute('normal', nor);
  body.setAttribute('aOut', nor);
  body.setAttribute('aZone', new THREE.BufferAttribute(zone, 4, true));
  // 輪郭線の元の色。どこも同じ、濃い茶
  body.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.32), 3));
  body.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(bone), 4));
  body.setAttribute('skinWeight', new THREE.BufferAttribute(wide, 4));
  body.setIndex(new THREE.BufferAttribute(tri, 1));
  const part = (from: number, to: number, dy: number) => {
    const g = new THREE.BufferGeometry(),
      e = (m / 3) * from,
      k = (m / 3) * (to - from),
      head = new Uint16Array(k * 4),
      one = new Float32Array(k * 4);
    for (let i = 0; i < k; i++) [head[i * 4], one[i * 4]] = [3, 1];
    g.setAttribute('position', new THREE.BufferAttribute(fp.slice(e * 3, (e + k) * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(fn.slice(e * 3, (e + k) * 3), 3, true));
    g.setAttribute(
      'uv',
      new THREE.BufferAttribute(
        uv.slice(e * 2, (e + k) * 2).map((v, i) => v * 0.5 + (i % 2 ? dy : 0)),
        2,
      ),
    );
    g.setAttribute('skinIndex', new THREE.BufferAttribute(head, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(one, 4));
    g.setIndex(
      new THREE.BufferAttribute(
        ft.slice((mf / 3) * from, (mf / 3) * to).map((v) => v - e),
        1,
      ),
    );
    return g;
  };
  // 影を落とす形は、少しやせさせる。自分の影が表面にちらつかない
  const cast = body.clone();
  cast.setAttribute(
    'position',
    new THREE.BufferAttribute(
      pos.map((v, i) => v - (nor.array[i] / 127) * 0.008),
      3,
    ),
  );
  const fur = plant(body),
    edge = fur;
  return (made = { body, fur, edge, cast, eyes: part(0, 2, 0.5), mouth: part(2, 3, 0) });
}
