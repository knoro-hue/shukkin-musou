import * as THREE from 'three';
import { SKIN as FLESH } from '../config/look';
import { GLOSS, SHEEN } from './materials';

/**
 * カットインの顔の、描き込み。3D の陰のかわりに、絵として塗り直す。
 * 顔は丸みに沿った影と、鼻すじ・口・頬の色。瞳は上を暗く下を光らせ、髪は輪の形のつやと房の濃淡。
 * 前髪が額に落とす影は、髪だけを先に描いた奥行きの絵から求める。ふだんの画面では働かない（uArt が 0）
 */
const ART = {
  uArt: { value: 0 },
  /** 両目の真ん中と、目と目の間の半分の長さ（m） */ uEyeM: { value: new THREE.Vector4(0, 1.4, 0, 0.03) },
  /** 瞳の中心の高さと奥行き、瞳の半径 */ uIris: { value: new THREE.Vector4() },
  /** 顔が向く側（+1 か -1） */ uFront: { value: 1 },
  /** 光の来る向き。素材の座標で書く */ uKey: { value: new THREE.Vector3(0, 0, 1) },
  /** 縁に当てる、技の色 */ uAcc: { value: new THREE.Color() },
  uHairZ: { value: null as THREE.Texture | null },
  uProj: { value: new THREE.Vector2(1, 1) },
  /** 殺気のある顔（0〜1）と、瞳の縮み */ uKill: { value: new THREE.Vector2(0, 1) },
  /** 決めの場面の、胸の厚み（0〜1） */ uSwell: { value: 0 },
};
/** 髪だけを描くための層 */
export const HAIR_LAYER = 5;

/**
 * 決めの場面だけの、胸のふくらみ。衣装の帯に負けて胸元が平らに見えるので、肌も服も同じ量だけ前へ出し、面の向きもそれに合わせて影を付ける。
 * 数は立ち姿での場所（m）。[左右, 高さ, 広がり, 高さの広がり, 前へ出す量]
 */
const SWELL = [0.06, 1.122, 0.064, 0.062, 0.03].map((v) => v.toFixed(4)),
  SWELL_GLSL = `
float swell(vec3 p){ vec2 q = vec2((abs(p.x) - ${SWELL[0]}) / ${SWELL[2]}, (p.y - ${SWELL[1]}) / ${SWELL[3]}); float r = dot(q, q); return exp(-r * r) * smoothstep(.0, .05, p.z * uFront) * ${SWELL[4]} * uSwell; }
/** 帯とコルセットは胸と同じくらい前へ出ていて、胸が平らに見える元になる。決めの場面だけ、胴を細く絞る */
float tuck(vec3 p){ float k = (p.y - 1.) / .05; return exp(-k * k) * smoothstep(.16, .12, abs(p.x)) * uSwell; }
`;
const ART_VERT = {
  head: `varying vec3 vArt, vArtN; uniform float uArt, uFront, uSwell; uniform vec4 uEyeM;${SWELL_GLSL}`,
  /** あごを細く、目を少しだけ大きくする */
  body: (face: boolean) => `
  if (uArt > 0.) { ${
    face
      ? `vec3 q = (transformed - uEyeM.xyz) / uEyeM.w; float jaw = smoothstep(-.9, -2.7, q.y) * smoothstep(-2.6, -.4, q.z * uFront);
    q.x *= 1. - jaw * .075; vec2 o = vec2(abs(q.x) - 1., q.y - .02); float g = exp(-dot(o * vec2(.95, 1.15), o * vec2(.95, 1.15)) * 1.5) * smoothstep(-1.2, -.5, q.z * uFront); q.y += o.y * g * .085; q.x += sign(q.x) * o.x * g * .05; transformed = uEyeM.xyz + q * uEyeM.w;`
      : ''
  } }
  ${face ? '' : 'transformed.z += swell(position) * uFront; transformed.y += swell(position) * .18; float tk = tuck(position); transformed.x *= 1. - tk * .07; transformed.z -= max(position.z * uFront - .02, 0.) * uFront * tk * .24;'}
  vArt = transformed; vArtN = normal;`,
};
const PARS = `varying vec3 vArt, vArtN; uniform float uArt, uFront; uniform vec4 uEyeM, uIris; uniform vec3 uKey, uAcc; uniform sampler2D uHairZ; uniform vec2 uProj, uKill;
float a1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float an(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(a1(i), a1(i + 1.), f); }
float cut(float e, float x){ float w = fwidth(x) * .9 + .004; return smoothstep(e - w, e + w, x); }
vec3 vivid(vec3 c, float k){ return max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, k), 0.); }
vec3 artP(){ vec3 p = (vArt - uEyeM.xyz) / uEyeM.w; p.z *= uFront; return p; }
// 縁の光。技の色が、光と反対の側から回り込む
float artRim(vec3 n, vec3 v, float w){ return smoothstep(1. - w, 1. - w * .55, 1. - abs(dot(n, v))) * smoothstep(.05, .45, dot(n.xy, vec2(.85, .25))); }
`;
const SKIN = `
vec3 paint(vec3 c, vec3 n0, vec3 v){
  vec3 p = artP(), n = normalize(vArtN), ball = normalize(vec3(p.x * .8, (p.y + .7) * .5, p.z + 2.1)); ball.z *= uFront;
  float face = smoothstep(-3.8, -3.2, p.y) * smoothstep(-3., -1.6, p.z) * (1. - smoothstep(-2.1, -2.7, p.y) * smoothstep(-.8, -1.3, p.z)), s = -sign(uKey.x + .0001), side = p.x * s;
  n = normalize(mix(n, ball, .62 * face));
  float d = dot(n, uKey), lit = smoothstep(-.012, .03, d - .02), broad = smoothstep(-3.4, -4.6, p.y); lit = mix(lit, smoothstep(-.55, .5, d), broad);
  // 前髪の影
  vec3 at = -vViewPosition; float e = uEyeM.w, hair = 0.;
  for (int i = 0; i < 4; i++) { vec3 q = at + vec3(-.2 - .05 * float(i / 2), .4 + .09 * float(i), 0.) * e; float z = texture2D(uHairZ, q.xy * uProj / -q.z * .5 + .5).r; hair += step(.001, z) * step(z, -at.z - .002); }
  lit *= 1. - smoothstep(.2, .7, hair * .25) * face;
  // あごの下は、首へ影を落とす
  lit *= 1. - (1. - face) * smoothstep(-5.0, -3.9, p.y - p.x * uKey.x * .3);
  vec3 warm = c * vec3(1., .985, .96), dim = vivid(c * vec3(.64, .4, .43), 1.06);
  vec3 o = mix(dim, warm, lit);
  // 光と影の境目に、赤みのさした細い色
  o = mix(o, c * vec3(1., .58, .50), (1. - abs(lit * 2. - 1.)) * mix(.4, .12, broad));
  // 影の中の、下からの照り返し
  o += c * uAcc * (1. - lit) * smoothstep(.1, -.7, n.y) * .28;
  if (face > .01) {
    // 頬の赤み、まぶたの陰、目の下のふくらみ
    vec2 b = vec2((abs(p.x) - 1.28) / .62, (p.y + .92) / .34); o = mix(o, o * vec3(1.03, .60, .58), exp(-dot(b, b)) * mix(.3, .5, lit) * face);
    vec2 l = vec2((abs(p.x) - 1.02) / .8, (p.y - .56) / .2); o = mix(o, o * vec3(.86, .60, .60), exp(-dot(l, l)) * .5 * face);
    // 鼻すじ：光の反対の側に、目の間から鼻先へ続く陰。先端の下に小さな影、上に点の光
    float ny = smoothstep(-1.28, -1.0, p.y) * smoothstep(.35, -.55, p.y), nw = mix(.1, .3, smoothstep(.1, -1.1, p.y));
    o = mix(o, o * vec3(.86, .60, .60), ny * smoothstep(-.02, .1, side) * smoothstep(nw + .3, nw - .05, side) * .38);
    vec2 u = vec2((side - .05) / .13, (p.y + 1.32) / .045); o = mix(o, c * vec3(.80, .48, .48), smoothstep(1.3, .3, dot(u, u)) * .6);
    vec2 g = vec2((side + .06) / .036, (p.y + 1.07) / .07); o = mix(o, vec3(1., .97, .94), smoothstep(1.4, .4, dot(g, g)) * .75);
    // 鼻すじと頬骨の、面のつや
    o += c * smoothstep(.09, .02, abs(side + .05)) * smoothstep(-.95, -.6, p.y) * smoothstep(.25, -.1, p.y) * .1;
    vec2 k = vec2((side + 1.35) / .42, (p.y + .62) / .13); o += vec3(.16, .13, .12) * exp(-dot(k, k)) * lit;
    // 口元：赤みと、下の光、口の下のくぼみ
    vec2 m = vec2(p.x / .40, (p.y + 1.99) / .1); o = mix(o, c * vec3(.95, .43, .43), exp(-dot(m, m)) * .5);
    vec2 h = vec2((side + .06) / .12, (p.y + 2.06) / .028); o = mix(o, vec3(1., .93, .92), smoothstep(1.2, .4, dot(h, h)) * .55);
    vec2 w = vec2(p.x / .3, (p.y + 2.28) / .06); o = mix(o, o * vec3(.88, .66, .66), exp(-dot(w, w)) * .5);
  }
  // 殺気：眉から目の下までを、うねる縁の影に沈める
  float gloom = smoothstep(-.62, -.34, p.y + .05 * sin(p.x * 5.) - .1 * abs(p.x)) * face * uKill.x;
  o = mix(o, vivid(c * vec3(.25, .17, .29), .9) + c * uAcc * .07, gloom * .94);
  return o + uAcc * artRim(n0, v, .36) * .4;
}`;
const HAIR = `
vec3 paint(vec3 c, vec3 n0, vec3 v){
  vec3 p = artP(), r = vec3(p.x, p.y - .9, p.z + 2.6), q = normalize(r), n = normalize(vArtN); vec3 qb = vec3(q.xy, q.z * uFront);
  float a = atan(q.x, q.z), la = atan(uKey.x, uKey.z * uFront), d = dot(normalize(mix(n, qb, .55)), uKey);
  float fine = an(a * 46. + p.y * .25) * .6 + an(a * 118. + p.y * .4) * .4, lock = an(a * 15. + 3.);
  float lit = smoothstep(-.02, .12, d - .06 + (fine - .5) * .5), deep = smoothstep(-.42, -.3, d + (fine - .5) * .3);
  vec3 base = vivid(mix(c, gl_FragColor.rgb * 1.12, .8), 1.04), o = mix(base * vec3(.42, .38, .54), base * 1.02, lit); o *= mix(.62, 1., deep);
  // 元の色合いは、ふだんの画面での見え方にそろえる（base）。房の中の濃淡
  o *= .84 + .34 * fine;
  // 輪の形のつや。房ごとに上下へずれて、ぎざぎざに切れる
  float z = abs(fract(a * 5.2 + lock) - .5) * 2., y = q.y + (lock - .5) * .13 + z * .075 + (fine - .5) * .05, near = exp(-pow(a - la * .7, 2.) * .55);
  float ring = cut(.44, y) * (1. - cut(.53 + near * .07, y)), thin = cut(.36, y) * (1. - cut(.385, y));
  vec3 shine = mix(base * 3. + .04, vec3(.74, .84, 1.), .24);
  o = mix(o, shine, (ring * .85 + thin * .5) * near * step(-.4, d) * smoothstep(.2, .5, fine + .22));
  // 毛先は、光を通して明るく、技の色を帯びる
  float tip = smoothstep(-2.4, -8., p.y); o = mix(o, o * 1.35 + uAcc * .1, tip);
  return o + uAcc * artRim(n0, v, .34) * .35;
}`;
const IRIS = `
vec3 paint(vec3 c, vec3 n0, vec3 v){
  vec3 p = artP(); float sx = sign(p.x), kx = sign(uKey.x + .0001); vec2 q = vec2(p.x - sx * uIris.x, p.y - uIris.y) / (uIris.w * uKill.y); float r = length(q), a = atan(q.y, q.x);
  vec3 b = vivid(c, 1.3), o = b * mix(1.75, .42, smoothstep(-.75, .55, q.y));
  // 瞳の中の筋と、下にたまる光
  float ray = an(a * 13. + 40.) * .6 + an(a * 31. + 9.) * .4; o *= mix(1., .7 + ray * .7, smoothstep(.25, .5, r));
  float low = smoothstep(.98, .72, r) * smoothstep(-.05, -.6, q.y) * smoothstep(.3, .62, r); o += (vivid(b, 1.2) * 1.5 + uAcc * .12) * low;
  // ふちの濃い線
  o *= mix(1., .32, smoothstep(.8, .97, r)); 
  // 光：大きな楕円と、反対の下に小さな丸、間に細い弧
  vec2 h = (q - vec2(kx * .30, .40)) / vec2(.23, .30), s = (q - vec2(-kx * .34, -.36)) / vec2(.12, .13), t = (q - vec2(kx * .05, .70)) / vec2(.4, .07);
  vec3 dead = vivid(b, 1.5) * mix(.30, 1.9, smoothstep(.30, .80, r)) * mix(1.15, .7, smoothstep(-.6, .6, q.y)) * (.75 + ray * .5); dead = mix(dead, vec3(.01, .012, .03), 1. - cut(.34, length(q * vec2(1.5, .8)))); dead += (uAcc * .22 + vec3(.0, .07, .26)) * smoothstep(.38, .75, r) * (.6 + ray * .6); dead *= mix(1., .35, smoothstep(.88, 1., r));
  o = mix(o, vec3(1.), max(1. - cut(1., dot(h, h)), (1. - cut(1., dot(s, s))) * .9)); o = mix(o, vec3(.8, .9, 1.), smoothstep(1., .3, dot(t, t)) * .35);
  return mix(o, dead, uKill.x);
}`;
const WHITE = `
vec3 paint(vec3 c, vec3 n0, vec3 v){ vec3 p = artP(); float y = (p.y - uIris.y) / uIris.w; return mix(vec3(.90, .91, .95), vec3(.42, .42, .60), smoothstep(.05, .72, y)) * mix(.86, 1., smoothstep(1.75, 1.35, abs(p.x))) * mix(vec3(1.), vec3(.30, .32, .46), uKill.x); }`;
const LASH = `
vec3 paint(vec3 c, vec3 n0, vec3 v){ vec3 p = artP(); float o = smoothstep(1.25, 1.95, abs(p.x)); return mix(c * .5, c * .7 + vec3(.05, .008, .014), o * .7); }`;

/** 口の中。奥ほど暗い赤にし、歯の白だけを残す */
const MOUTH = `
vec3 paint(vec3 c, vec3 n0, vec3 v){ float white = smoothstep(.62, .86, min(c.g, c.b)); return mix(mix(c, vec3(dot(c, vec3(.333))), .1) * vec3(.50, .33, .36), vec3(.90, .86, .88), white); }`;

/**
 * 胸元の陰影。元の絵は肌が1色なので、形に沿って描き足す。数は立ち姿での場所（m）
 * 谷間の細い影と、そこへ落ちるゆるい赤み、ふくらみの上の淡い光、鎖骨の線
 */
const DECOLLETE = `
vec3 bosom(vec3 c){
  float x = abs(vArt.x), y = vArt.y, front = smoothstep(.015, .045, vArt.z * uFront) + smoothstep(1.2, 1.24, y) * smoothstep(-.01, .02, vArt.z * uFront);
  if (front <= 0. || y < 1.06 || y > 1.3) return c;
  float span = smoothstep(1.075, 1.105, y) * (1. - smoothstep(1.15, 1.2, y)), w = mix(.0125, .0045, smoothstep(1.11, 1.19, y));
  float deep = exp(-x * x / (w * w)) * span, soft = exp(-x * x / .00075) * smoothstep(1.07, 1.11, y) * (1. - smoothstep(1.14, 1.215, y));
  c *= mix(vec3(1.), vec3(.93, .76, .74), soft * .62 * min(front, 1.)); c *= mix(vec3(1.), vec3(.70, .40, .40), deep * .62 * min(front, 1.));
  vec2 h = vec2((x - .05) / .024, (y - 1.158) / .017); c += vec3(.085, .07, .06) * exp(-dot(h, h)) * min(front, 1.);
  float line = 1.243 + x * .13, run = smoothstep(.008, .022, x) * (1. - smoothstep(.07, .105, x));
  c *= mix(vec3(1.), vec3(.84, .66, .64), exp(-pow((y - line + .0065) / .0055, 2.)) * run * .5); c += vec3(.06, .05, .045) * exp(-pow((y - line - .002) / .004, 2.)) * run;
  return c;
}
`;

/**
 * 決めの場面の、顔の陰影。顔の面はなめらかに見せるため向きをそろえてあり、照明を当てても影が出ない。目の位置を基準に描き足す。
 * 光は画面の左上から。右の頬とあご、前髪の下、鼻の脇と下、下くちびるの下に影を落とし、左の頬と鼻すじを明るくする
 */
const VISAGE = `
vec3 visage(vec3 c){
  vec3 p = artP(); float side = p.x * uFront, front = smoothstep(-2.6, -1.2, p.z); if (front <= 0.) return c;
  vec3 dusk = vec3(.80, .60, .62), o = c;
  // 右の頬からあごへ回る、大きな影
  float edge = .84 + .24 * smoothstep(-.4, -1.3, p.y) - .55 * smoothstep(-1.5, -2.9, p.y); o = mix(o, c * dusk, smoothstep(edge - .22, edge + .5, side) * .95);
  // 前髪の影。房の形にうねる
  float bang = .36 + .13 * sin(p.x * 3.1 + .6) + .07 * sin(p.x * 7.3); o = mix(o, c * vec3(.82, .64, .68), smoothstep(bang - .16, bang + .22, p.y) * .9);
  // まぶたのくぼみ
  vec2 l = vec2((abs(p.x) - 1.02) / .8, (p.y - .5) / .2); o = mix(o, o * vec3(.88, .68, .68), exp(-dot(l, l)) * .4);
  // 鼻：影の側の脇と、先の下。上には光
  float ny = smoothstep(-1.25, -.95, p.y) * smoothstep(-.05, -.85, p.y), nw = mix(.1, .3, smoothstep(.1, -1.1, p.y));
  o = mix(o, o * vec3(.84, .62, .62), ny * smoothstep(0., .1, side) * smoothstep(nw + .28, nw - .05, side) * .55);
  vec2 u = vec2((side - .06) / .17, (p.y + 1.3) / .07); o = mix(o, c * vec3(.74, .46, .46), exp(-dot(u, u)) * .6);
  vec2 g = vec2((side + .05) / .05, (p.y + 1.02) / .11); o += vec3(.10, .09, .08) * exp(-dot(g, g)); o += c * smoothstep(.1, .02, abs(side + .05)) * smoothstep(-.95, -.55, p.y) * smoothstep(.0, -.5, p.y) * .07;
  // 頬：左に淡い光、両方に血色
  vec2 k = vec2((side + 1.2) / .5, (p.y + .72) / .2); o += vec3(.075, .06, .055) * exp(-dot(k, k));
  vec2 b = vec2((abs(p.x) - 1.24) / .6, (p.y + .95) / .32); o = mix(o, o * vec3(1.02, .72, .70), exp(-dot(b, b)) * .3);
  // くちびる：赤みと、下の影、下くちびるの光
  vec2 m = vec2(p.x / .42, (p.y + 2.02) / .1); o = mix(o, c * vec3(.94, .55, .55), exp(-dot(m, m)) * .42);
  vec2 w = vec2(p.x / .3, (p.y + 2.3) / .075); o = mix(o, o * vec3(.84, .64, .64), exp(-dot(w, w)) * .55);
  return mix(c, o, front);
}
`;

/** 材質の名前 → 塗り方。塗り直さないものは null */
const styleOf = (name: string): [glsl: string, face: boolean] | null =>
  /EyeIris/i.test(name)
    ? [IRIS, true]
    : /EyeWhite/i.test(name)
      ? [WHITE, true]
      : /Eyelash|Eyeline/i.test(name)
        ? [LASH, true]
        : /FaceMouth/i.test(name)
          ? [MOUTH, true]
          : /Face_\d+_SKIN/i.test(name)
            ? [SKIN, true]
            : /Body_\d+_SKIN/i.test(name)
              ? [SKIN, false]
              : /hair/i.test(name)
                ? [HAIR, false]
                : null;
/** MToon の材質に、塗り直しを足す */
export function embellish(s: THREE.ShaderMaterial) {
  Object.assign(s.uniforms, ART);
  const k = styleOf(s.name),
    face = k ? k[1] : /face|eye/i.test(s.name);
  s.vertexShader =
    ART_VERT.head +
    s.vertexShader
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>${ART_VERT.body(face)}`)
      .replace(
        '#include <beginnormal_vertex>',
        face
          ? '#include <beginnormal_vertex>'
          : `#include <beginnormal_vertex>
  if (uSwell > 0. && position.z * uFront > 0.) { const float h = .004; float c = swell(position); vec2 g = vec2(swell(position + vec3(h, 0., 0.)) - c, swell(position + vec3(0., h, 0.)) - c) / h; objectNormal = normalize(objectNormal - vec3(g, 0.) * 1.3); }`,
      );
  if (!k) return;
  // 首と顔の肌にも、体と同じツヤをのせる
  const flesh = k?.[0] === SKIN;
  if (flesh) s.uniforms.uGloss = GLOSS;
  s.fragmentShader = s.fragmentShader
    .replace(
      'void postCorrection() {',
      `${PARS}${flesh ? `uniform vec3 uGloss;${SHEEN}${face ? VISAGE : DECOLLETE}` : ''}vec3 gBase, gNormal;${k[0]}\nvoid postCorrection() {`,
    )
    .replace(
      'material.diffuseColor = diffuseColor.rgb;',
      'material.diffuseColor = diffuseColor.rgb; gBase = diffuseColor.rgb; gNormal = normal;',
    )
    .replace(
      '#include <tonemapping_fragment>',
      `#ifndef OUTLINE\n  if (uArt > 0.) { gl_FragColor.rgb = paint(gBase, gNormal, normalize(vViewPosition)); ${flesh && !face ? 'gl_FragColor.rgb = bosom(gl_FragColor.rgb);' : ''} }\n${
        flesh
          ? `else { if (uStage > 0.) { gl_FragColor.rgb = mix(gl_FragColor.rgb, gBase * vec3(.84, .80, .79), uStage * .6); ${face ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb, visage(gl_FragColor.rgb), uStage);' : ''} } ${face ? '' : 'gl_FragColor.rgb = bosom(gl_FragColor.rgb);'} vec2 sh = sheenAt(normalize(gNormal), normalize(vViewPosition), vArt) * uGloss.x * ${face ? FLESH.face.toFixed(2) : '1.'} * (1. - uDark); gl_FragColor.rgb += (1. - gl_FragColor.rgb) * (sh.x * ${FLESH.core.toFixed(2)} + sh.y * ${FLESH.veil.toFixed(2)}) * .8; }`
          : k[0] === MOUTH
            ? 'else if (uStage > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, paint(gBase, gNormal, normalize(vViewPosition)), uStage);'
            : ''
      }\n#endif\n#include <tonemapping_fragment>`,
    );
}

/** 瞳を小さくする形で、瞳の半径が縮む割合 */
const SHRINK = 0.914;
const V = new THREE.Vector3(),
  M = new THREE.Matrix4(),
  R = new THREE.Matrix3();
/** 1体分の、顔の寸法 */
export class Beauty {
  private eye = new THREE.Vector4();
  private iris = new THREE.Vector4();
  private front = 1;
  private head: { bone: THREE.Bone; inv: THREE.Matrix4 } | null = null;
  /** 輪郭の線の材質 */ private lines: THREE.Material[];
  constructor(meshes: readonly THREE.SkinnedMesh[]) {
    this.lines = meshes
      .flatMap((m) => m.material)
      .filter((q) => (q as THREE.Material & { isOutline?: boolean }).isOutline);
    const named = (m: THREE.SkinnedMesh, r: RegExp) => [m.material].flat().some((q) => r.test(q.name)),
      box = (m: THREE.SkinnedMesh, half: number) => {
        const b = new THREE.Box3(),
          p = m.geometry.getAttribute('position'),
          ids = m.geometry.index;
        for (let i = 0, n = ids?.count ?? p.count; i < n; i++) {
          V.fromBufferAttribute(p, ids ? ids.getX(i) : i);
          if (V.x * half > 0) b.expandByPoint(V);
        }
        return b;
      };
    for (const m of meshes) {
      if (named(m, /hair/i)) m.layers.enable(HAIR_LAYER);
      if (!named(m, /EyeIris/i) || this.head) continue;
      const a = box(m, 1),
        b = box(m, -1),
        c = a.getCenter(new THREE.Vector3()),
        d = b.getCenter(new THREE.Vector3()),
        size = a.getSize(new THREE.Vector3()),
        i = m.skeleton.bones.findIndex((q) => /head/i.test(q.name)),
        inv = m.skeleton.boneInverses[i];
      if (!inv) continue;
      const half = c.distanceTo(d) / 2;
      this.eye.set((c.x + d.x) / 2, (c.y + d.y) / 2, (c.z + d.z) / 2, half);
      this.iris.set(1, 0, 0, Math.max(size.x, size.y) / 2 / half);
      // 目は、頭の骨より前にある
      this.front = Math.sign(this.eye.z - V.setFromMatrixPosition(M.copy(inv).invert()).z) || 1;
      this.head = { bone: m.skeleton.bones[i], inv: M.copy(inv).multiply(m.bindMatrix).clone() };
    }
  }
  /** ふだんの画面で、顔の陰影を描くための目の位置を渡す */
  anchor() {
    ART.uEyeM.value.copy(this.eye);
    ART.uFront.value = this.front;
  }
  /** 胸の厚みを出す。戦う姿で、大きく写すときだけ使う */
  swell(k: number) {
    ART.uSwell.value = k;
  }
  /** 殺気のある顔にする。small は瞳の縮み */
  kill(k: number, small = 0) {
    ART.uKill.value.set(k, 1 - small * SHRINK);
  }
  /** 口のまわりが、画面のどこに写るか。[横, 縦（0〜1、左上から）, 半径（横幅に対する割合）] */
  mouth(cam: THREE.PerspectiveCamera): [number, number, number] | null {
    if (!this.head) return null;
    const { x, y, z, w } = this.eye,
      at = (dx: number) =>
        new THREE.Vector3(x + dx * w, y - 1.3 * w, z + this.front * 0.2 * w)
          .applyMatrix4(this.head!.inv)
          .applyMatrix4(this.head!.bone.matrixWorld)
          .project(cam),
      a = at(0),
      b = at(1);
    return [a.x / 2 + 0.5, 0.5 - a.y / 2, Math.hypot(b.x - a.x, (b.y - a.y) / cam.aspect) / 2];
  }
  /** 塗りを始める。key は画面から見た光の向き。先に cam と体の行列を更新しておく */
  begin(
    r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    cam: THREE.PerspectiveCamera,
    accent: THREE.ColorRepresentation,
    /** 髪の影の細かさ。止め絵では細かくする */ fine = 0,
  ) {
    if (!this.head) return;
    ART.uEyeM.value.copy(this.eye);
    ART.uIris.value.copy(this.iris);
    ART.uFront.value = this.front;
    ART.uAcc.value.set(accent);
    ART.uProj.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]);
    R.setFromMatrix4(M.copy(this.head.bone.matrixWorld).multiply(this.head.inv)).transpose();
    ART.uKey.value.set(-0.74, 0.3, 0.5).transformDirection(cam.matrixWorld).applyMatrix3(R).normalize();
    ART.uArt.value = 1;
    for (const q of this.lines) q.visible = true;
    // 髪の奥行きだけを描く
    r.getDrawingBufferSize(SIZE);
    const h = fine || Math.min(720, SIZE.y);
    DEPTH.setSize(Math.round(h * cam.aspect), h);
    const old = r.getRenderTarget(),
      mask = cam.layers.mask,
      clear = r.getClearColor(new THREE.Color()),
      alpha = r.getClearAlpha(),
      over = scene.overrideMaterial;
    cam.layers.set(HAIR_LAYER);
    scene.overrideMaterial = DEEP;
    r.setRenderTarget(DEPTH);
    r.setClearColor(0, 0);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(old);
    r.setClearColor(clear, alpha);
    scene.overrideMaterial = over;
    cam.layers.mask = mask;
    ART.uHairZ.value = DEPTH.texture;
  }
  end() {
    ART.uArt.value = 0;
    for (const q of this.lines) q.visible = false;
  }
}
const SIZE = new THREE.Vector2(),
  DEPTH = new THREE.WebGLRenderTarget(8, 8, {
    type: THREE.HalfFloatType,
    format: THREE.RedFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  }),
  DEEP = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader:
      '#include <common>\n#include <skinning_pars_vertex>\nvarying float vZ; void main(){\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\nvZ = -mvPosition.z; }',
    fragmentShader: 'varying float vZ; void main(){ gl_FragColor = vec4(vZ, 0., 0., 1.); }',
  });
