import * as THREE from 'three';
import { kitOf } from '../save/kit';
import type { V3 } from './geo';

/**
 * 猫「もちゃ」の体と塗り。形は src/cat/mocha.bin（tools/cat/sculpt.mjs が彫る）。
 * 主人公たちと同じセル画の絵柄：大きな毛の房、くっきりした塗り分け、描いた瞳。色は元の形での場所から決める
 */
/** 右目の中心（左右対称）と、鼻 */
export const EYE: V3 = [0.044, 0.374, 0.265];
export const NOSE: V3 = [0, 0.343, 0.29];
export const SPINE: V3[] = [
  [0, 0.282, -0.159],
  [0, 0.276, -0.038],
  [0, 0.285, 0.125],
  [0, 0.347, 0.149],
];
export const TAIL: V3[] = [
  [0, 0.295, -0.2],
  [0, 0.335, -0.285],
  [0, 0.41, -0.34],
  [0, 0.5, -0.345],
];
const rgb = (hex: number) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4))})`;
/** p は元の形での場所、z は (頭, 尻尾, 耳の内側, くぼみ) */
export const DYE = `
float cutAt(float e, float x){ float w = fwidth(x) * .7 + 1e-5; return smoothstep(e - w, e + w, x); }
// 毛の流れ。細く短い線を、まばらに描く
float strand(vec3 p){ float u = (p.x * .8 + p.z) * 62. + p.y * 9., i = floor(u), r = fract(sin(i * 91.7) * 437.5), v = fract(p.y * (7. + r * 3.) + r * 7.), t = sin(min(1., v / .55) * 3.1416); return (1. - cutAt(.11 * t, abs(fract(u) - .5))) * step(v, .55) * step(.35, r); }
float jag(float x){ return abs(fract(x) - .5) * 2.; }
vec3 dyeAt(vec3 p, vec4 z){
  const vec3 INK = ${rgb(0x4a3128)}, BARK = ${rgb(0x7d5a42)}, DUST = ${rgb(0xa98563)}, GOLD = ${rgb(0xc99a63)}, SNOW = ${rgb(0xe0d8ce)}, ROSE = ${rgb(0xd99c90)};
  float s = abs(p.x); vec3 c;
  if (z.y > .5) { // 尻尾：太い輪の縞と、濃い先
    float a = p.y + p.z * -.35; c = mix(DUST, BARK, cutAt(.35, jag(a * 9.) + (jag(p.x * 34. + p.z * 21.) - .5) * .3)); return mix(c, INK, cutAt(.55, a * .8 + (jag(p.x * 40.) - .5) * .03)); }
  if (z.z > .5) return ROSE;
  if (z.x > .5) { // 頭：額の縦縞、右目のまわりの濃い毛、白い鼻筋と左の頬
    float up = p.y - ${EYE[1].toFixed(3)}, w = (jag(p.x * 46. + p.y * 20.) - .5) * .007;
    c = mix(DUST, BARK, cutAt(-.012 + w, up - s * .25)); c = mix(c, GOLD, cutAt(.088, s + w) * (1. - cutAt(.05, up)));
    float mark = max(cutAt(-.0042, -abs(s - .021 - max(0., up - .04) * .3) - max(0., up - .055) * .16), cutAt(-.0036, -abs(s - .04 - up * .25) - max(0., up - .05) * .16)); c = mix(c, INK, mark * cutAt(.032, up));
    c = mix(c, INK, cutAt(.055, up) * cutAt(.52, z.x) * cutAt(.503, p.y + s * .1));
    float front = cutAt(.15, p.z), blaze = cutAt(-.0165 * smoothstep(.068, -.03, up), -abs(p.x - .001)) * (1. - cutAt(.056, up)), mouth = 1. - cutAt(.034, length(vec2(s, up + .04)) + w * .5), cheek = cutAt(0., p.x) * (1. - cutAt(-.012, up - s * .16 + w)), chin = 1. - cutAt(-.058, up - max(0., -p.x - .02) * -1.1);
    return mix(c, SNOW, max(front * max(blaze, mouth), max(cheek, chin))); }
  float w = (jag(p.z * 26. + p.y * 9.) - .5) * .022; // 胴：背は濃く、脇は金茶、胸・腹・足先は白
  c = mix(GOLD, DUST, cutAt(.235 + w, p.y)); c = mix(c, BARK, cutAt(.305 + w, p.y));
  c = mix(c, INK, cutAt(.62, jag(p.z * 13.5 + .1 + p.y * 1.6)) * cutAt(.265 + w, p.y) * (1. - cutAt(.12, p.z)));
  float leg = p.z > 0. ? .19 : .085, bib = cutAt(.105, p.z + (.27 - p.y) * .4 - s * .45 + w * .6), low = 1. - cutAt(leg + w * .6, p.y), belly = (1. - cutAt(.178 + w * .5, p.y)) * cutAt(-.1, p.z);
  return mix(c, SNOW, max(bib * (1. - cutAt(.325, p.y)), max(low, belly))); }
`;

/** 目と口の絵。左上=開いた目、右上=閉じた目、左下=鼻と口。目は左側が目がしら */
let sheet: THREE.CanvasTexture | null = null;
export function faceSheet(): THREE.CanvasTexture {
  if (sheet) return sheet;
  const S = 256,
    c = document.createElement('canvas'),
    g = c.getContext('2d')!;
  c.width = c.height = S * 2;
  const LINE = '#2a1a18',
    /** 目の輪郭 */ rim = () => {
      g.beginPath();
      g.moveTo(26, 158);
      g.bezierCurveTo(44, 76, 108, 34, 168, 44);
      g.bezierCurveTo(212, 54, 232, 92, 232, 118);
      g.bezierCurveTo(222, 186, 174, 222, 122, 218);
      g.bezierCurveTo(74, 212, 44, 190, 26, 158);
      g.closePath();
    };
  g.lineJoin = g.lineCap = 'round';
  g.save();
  rim();
  g.clip();
  const iris = g.createLinearGradient(0, 40, 0, 220);
  iris.addColorStop(0, '#4c5a1c');
  iris.addColorStop(0.42, '#93a02f');
  iris.addColorStop(0.8, '#c4b84a');
  iris.addColorStop(1, '#ddd184');
  g.fillStyle = iris;
  g.fillRect(0, 0, S, S);
  // 瞳のまわりの、こはく色の輪
  g.fillStyle = 'rgba(214,150,52,.55)';
  g.beginPath();
  g.ellipse(130, 136, 58, 76, 0, 0, 7);
  g.fill();
  g.fillStyle = '#17100f';
  g.beginPath();
  g.ellipse(130, 132, 37, 68, 0, 0, 7);
  g.fill();
  // まぶたの落とす影
  g.fillStyle = 'rgba(30,22,16,.42)';
  g.beginPath();
  g.ellipse(128, 34, 130, 56, 0.05, 0, 7);
  g.fill();
  // 照り返しと、光
  g.fillStyle = 'rgba(240,232,170,.55)';
  g.beginPath();
  g.ellipse(134, 206, 52, 15, 0, 0, 7);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(94, 96, 25, 30, 0.3, 0, 7);
  g.fill();
  g.beginPath();
  g.ellipse(170, 170, 11, 13, 0, 0, 7);
  g.fill();
  g.restore();
  g.strokeStyle = LINE;
  g.lineWidth = 9;
  rim();
  g.stroke();
  // 上のまつげの線。目じりで跳ね上げる
  g.fillStyle = LINE;
  g.beginPath();
  g.moveTo(16, 172);
  g.bezierCurveTo(38, 62, 108, 18, 172, 30);
  g.bezierCurveTo(212, 38, 234, 56, 250, 50);
  g.bezierCurveTo(248, 80, 240, 104, 234, 124);
  g.bezierCurveTo(226, 88, 200, 62, 164, 56);
  g.bezierCurveTo(108, 50, 54, 90, 28, 164);
  g.closePath();
  g.fill();
  // 閉じた目
  g.lineWidth = 15;
  g.beginPath();
  g.moveTo(S + 28, 142);
  g.bezierCurveTo(S + 76, 196, S + 172, 196, S + 232, 118);
  g.stroke();
  // 鼻と口
  const y = S;
  g.fillStyle = '#e08a88';
  g.strokeStyle = '#8a4a48';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(92, y + 62);
  g.quadraticCurveTo(128, y + 48, 164, y + 62);
  g.quadraticCurveTo(160, y + 88, 128, y + 104);
  g.quadraticCurveTo(96, y + 88, 92, y + 62);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.7)';
  g.beginPath();
  g.ellipse(112, y + 68, 11, 5, -0.2, 0, 7);
  g.fill();
  g.strokeStyle = '#5a3432';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(128, y + 104);
  g.lineTo(128, y + 124);
  g.moveTo(66, y + 122);
  g.quadraticCurveTo(98, y + 156, 128, y + 124);
  g.quadraticCurveTo(158, y + 156, 190, y + 122);
  g.stroke();
  sheet = new THREE.CanvasTexture(c);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  sheet.userData.keep = true;
  return sheet;
}

let made: {
  body: THREE.BufferGeometry;
  cast: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  mouth: THREE.BufferGeometry;
} | null = null;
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
  const body = new THREE.BufferGeometry(),
    wide = new Float32Array(n * 4);
  // 重みの合計を、きっちり1にする
  for (let i = 0; i < n; i++) {
    const s = wt[i * 4] + wt[i * 4 + 1] + wt[i * 4 + 2] + wt[i * 4 + 3];
    for (let k = 0; k < 4; k++) wide[i * 4 + k] = wt[i * 4 + k] / s;
  }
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
  return (made = { body, cast, eyes: part(0, 2, 0.5), mouth: part(2, 3, 0) });
}
