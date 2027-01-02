import * as THREE from 'three';
import { GLOSS_AT } from '../config/tuning';
import { SPARE, SPARE_GLSL } from './glare';
import { DYE } from './coat';
import { CEL, HAIR, SKIN } from '../config/look';
import { MALL } from '../config/mall';
import { BONES } from './motion';
import { painted } from './paint';
import { CAST, caster, castUniforms } from './shade';
import { HEMS, LOCKS, SWING, type Sway } from './spring';
import { LINE } from './strands';

/**
 * セル画の塗り。日なたと影の2色を、くっきりした1本の境目で分ける。
 * 落ちる影（shade.ts）も同じ境目に合流させるので、二重に暗くならない
 */
const cel = (lo: number, hi: number, dark: number) => /* glsl */ `
float gCast = 1., gLit = 0., gDot = 0.;
vec3 getGradientIrradiance(vec3 normal, vec3 lightDirection) {
  float k = min(smoothstep(${lo.toFixed(3)}, ${hi.toFixed(3)}, dot(normal, lightDirection)), gCast);
  gLit = max(gLit, k); gDot = max(gDot, dot(normal, lightDirection));
  return vec3(mix(${dark.toFixed(3)}, 1., k));
}
`;
const WORLD = `
#include <project_vertex>
{ vec4 wq = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  wq = instanceMatrix * wq;
#endif
vCast = (modelMatrix * wq).xyz; }`;
type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };
/** 塗りの境目と、動く影を組み込む */
const celled = (sh: Shader, lo: number, hi: number, dark: number) => {
  castUniforms(sh.uniforms);
  sh.vertexShader = 'varying vec3 vCast;\n' + sh.vertexShader.replace('#include <project_vertex>', WORLD);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <gradientmap_pars_fragment>', `varying vec3 vCast;\n${CAST}${cel(lo, hi, dark)}`)
    .replace(
      '#include <lights_fragment_begin>',
      'gCast = castAt(vCast, inverseTransformDirection(normal, viewMatrix));\n#include <lights_fragment_begin>',
    );
};

/** 肌・髪・服のツヤの強さ */
export const GLOSS = { value: new THREE.Vector3(...GLOSS_AT) };

/**
 * 肌のツヤ。x は丸みの高い所のぼけた明るみ、y は面全体のやわらかい照り。濡れた物のような、細く白い筋は作らない。n と e は画面から見た面の向きと、目への向き。
 * 腕のように縦に長い所では、光が帯になって走る。at で帯の濃さをゆるく変え、一本調子の筋に見せない
 */
export const SHEEN = /* glsl */ `
vec2 sheenAt(vec3 n, vec3 e, vec3 at) {
  float a = max(dot(n, normalize(e + vec3(.5, .22, .1))), 0.), b = max(dot(n, normalize(e + vec3(.3, .75, .3))), 0.), k = max(a, b);
  float ease = .72 + .28 * sin(at.y * 31. + at.x * 17. + 1.3) * sin(at.y * 13. + at.z * 23.);
  return vec2(pow(k, 16.) * ease, pow(k, 5.));
}
`;
/** 頭皮を髪の色に染める。生え際では毛の1本ずつに分かれて、肌へ溶け込む */
const SCALP = `
float hairline(float a) { float h = ${LINE[0][1].toFixed(2)};
${LINE.slice(1)
  .map(([a, h], i) => `  h = mix(h, ${h.toFixed(2)}, smoothstep(${LINE[i][0].toFixed(2)}, ${a.toFixed(2)}, a));`)
  .join('\n')}
  return h; }
float strandAt(vec3 p) { float g = atan(p.x - uSkull.x, p.z - uSkull.z) * 38. + sin(p.y * 55.) * .5, a = fract(sin(floor(g) * 57.3) * 4375.5), b = fract(sin(floor(g * 3.1) * 23.9) * 1951.1); return .36 + .2 * a + .16 * b; }
float scalpAt(vec3 p) { vec2 d = vec2(abs(p.x - uSkull.x), p.z - uSkull.z); float a = atan(d.x, d.y) / 3.14159, h = (p.y - uSkull.y) / uSkull.w - hairline(a);
  float g = atan(p.x - uSkull.x, d.y) * 46., n = fract(sin(floor(g) * 91.7) * 4375.5), m = fract(sin(floor(g * 2.7) * 37.3) * 951.1);
  return smoothstep(-.02, .11, h + (n - .5) * .09 + (m - .5) * .07); }
`;
/** 顔の立体感。鼻筋・小鼻・目元・頬・くちびる・前髪の影を、元の形での位置から描く。x は横、y は上 */
const RELIEF = `
{ vec3 p = vPlace; float x = abs(p.x), eye = uFaceAt.y, ex = uFaceAt.x, up = p.y - eye, ny = p.y - uFaceAt.z, my = p.y - uFaceAt.w, fr = smoothstep(uNose - .075, uNose - .03, p.z);
  vec3 c = vec3(1.); float K = ${SKIN.relief.toFixed(2)};
  // 目のくぼみと、まぶたの影。目頭ほど深い
  float so = exp(-pow((x - ex * .86) / .021, 2.) - pow((up - .009) / .0125, 2.)); c *= mix(vec3(1.), vec3(.86, .66, .62), so * .5 * K);
  float br = exp(-pow((x - ex * .4) / .008, 2.) - pow((up - .001) / .016, 2.)); c *= mix(vec3(1.), vec3(.84, .64, .6), br * .42 * K);
  // 鼻：光の反対側の面、鼻先の下、小鼻
  float len = max(.02, eye - uFaceAt.z), along = clamp(ny / len, 0., 1.1), wide = mix(.0085, .0045, along);
  float sd = smoothstep(.0008, .0032, p.x) * smoothstep(wide * 1.9, wide * .8, p.x) * smoothstep(-.004, .004, ny) * smoothstep(1.05, .55, along); c *= mix(vec3(1.), vec3(.84, .64, .58), sd * .5 * K);
  float un = exp(-pow(p.x / .0072, 2.) - pow((ny + .0062) / .0032, 2.)); c *= mix(vec3(1.), vec3(.7, .45, .42), un * .62 * K);
  float wing = exp(-pow((x - .0075) / .0026, 2.) - pow((ny + .003) / .0036, 2.)); c *= mix(vec3(1.), vec3(.78, .54, .5), wing * .45 * K);
  float hi = exp(-pow((p.x + .0008) / .0019, 2.)) * smoothstep(.0, .006, ny) * smoothstep(len * .95, len * .5, ny) + exp(-pow((p.x + .0006) / .0028, 2.) - pow((ny - .0022) / .0026, 2.)) * 1.3; c *= 1. + hi * .13 * K;
  // くちびる：色と、下くちびるの照りと影
  float lp = exp(-pow(p.x / .0125, 4.) - pow((my + .0008) / .0042, 2.)); c *= mix(vec3(1.), vec3(1., .74, .72), lp * .55 * K);
  float lo = exp(-pow(p.x / .0085, 2.) - pow((my + .0105) / .0032, 2.)); c *= mix(vec3(1.), vec3(.8, .6, .56), lo * .5 * K);
  c *= 1. + exp(-pow(p.x / .005, 2.) - pow((my + .0042) / .0016, 2.)) * .12 * K;
  // 頬：赤みと、頬骨から口もとへの陰り。輪郭へ向かって回り込む
  float ck = exp(-pow((x - ex * 1.12) / .0165, 2.) - pow((up + .031) / .0105, 2.)); c *= mix(vec3(1.), vec3(1.02, .84, .8), ck * .5 * K);
  float ho = smoothstep(ex * .95, ex * 1.7, x + (up + .055) * -.35) * smoothstep(.0, -.03, up); c *= mix(vec3(1.), vec3(.86, .7, .66), ho * .42 * K);
  float jaw = smoothstep(-.012, -.034, my) * .8; c *= mix(vec3(1.), vec3(.88, .74, .7), jaw * .4 * K);
  // 前髪の下と、こめかみの影
  float fh = smoothstep(.022, .07, up); c *= mix(vec3(1.), vec3(.76, .6, .6), fh * .55 * K);
  outgoingLight *= mix(vec3(1.), c, fr); }
`;

/** 人物の仕上げ。影は肌なら赤み、布と髪なら青紫へ寄せ、縁に光を回す */
const FINISH = `
{ vec2 cu = vMapUv; float skin = max(step(.4375, cu.x) * step(cu.x, .75) * step(cu.y, .3125), step(cu.x, .25) * step(.4375, cu.y) * step(cu.y, .6875)) * (1. - gGlove);
  outgoingLight *= mix(mix(vec3(.80, .78, 1.02), vec3(1.42, 1.22, 1.24), skin), vec3(1.04, 1.01, .97), gLit); float hair = step(.75, cu.x) * step(cu.y, .5);
  if (skin > .5 && cu.x > .4375) ${RELIEF}
  // 肌：日なたの中にもゆるい陰りを付け、影との境目に赤みをにじませる。面が平らに見えず、肌の厚みが出る
  if (skin > .5) {
    outgoingLight *= mix(vec3(1.), mix(vec3(${SKIN.soft.join(', ')}), vec3(1.), smoothstep(.02, .8, gDot)), gLit) * vec3(${SKIN.tint.map((v) => v.toFixed(3)).join(', ')});
    float edge = (gDot - .04) / .13; outgoingLight *= mix(vec3(1.), vec3(1.04, .74, .66), exp(-edge * edge) * ${SKIN.blush.toFixed(2)}); }
  // 腕・肩・胸もと・手：丸みの端へ向かって赤みが差し、肌の厚みが出る
  float limb = skin * step(cu.x, .25);
  if (limb > .5) { float r0 = 1. - abs(dot(normalize(normal), normalize(vViewPosition))); outgoingLight *= vec3(${SKIN.base.join(', ')}) * mix(vec3(1.), vec3(.95, .72, .68), smoothstep(.1, .75, r0) * ${SKIN.deep.toFixed(2)}); }
  // 胸元：胸の間へ向けてやわらかく陰り、真ん中ほど深い。上は鎖骨の下で消える
  if (limb > .5 && uChest.y > 0. && vPlace.z > 0.) { float dy = uChest.x - vPlace.y, cx = abs(vPlace.x), in0 = smoothstep(.088, .15, dy), w0 = mix(.0016, .0034, in0);
    float fold = exp(-pow(cx / w0, 2.)) * smoothstep(.1, .128, dy), soft = exp(-pow(cx / mix(.006, .019, in0), 2.)) * in0;
    outgoingLight *= mix(vec3(1.), vec3(.66, .42, .38), clamp(soft * .5 + fold * .6, 0., .85) * uChest.y * step(dy, .24) * step(cx, .05)); }
  // 屋根の下では日が差さないので、店の明かりの分だけ影の側を明るくする。顔が黒く沈まないようにする
  { vec2 q = step(vec2(${MALL.cut.x0.toFixed(1)}, ${MALL.cut.z0.toFixed(1)}), vCast.xz) * step(vCast.xz, vec2(${(MALL.front - 0.6).toFixed(2)}, ${MALL.cut.z1.toFixed(1)}));
    outgoingLight *= 1. + (1. - gLit) * mix(mix(.18, .6, skin), mix(.9, 1.25, skin), q.x * q.y);
    outgoingLight = mix(outgoingLight, max(outgoingLight, diffuseColor.rgb * mix(.36, .78, skin)), q.x * q.y); }
  // 瞳と白目は、前髪の影の中でも沈ませない
  outgoingLight *= 1. + .45 * (1. - gLit) * max(step(.75, cu.x) * step(.5, cu.y) * step(cu.y, .75), step(.25, cu.x) * step(cu.x, .4375) * step(.625, cu.y) * step(cu.y, .6875));
  outgoingLight = mix(vec3(dot(outgoingLight, vec3(.3, .59, .11))), outgoingLight, 1.1);
  vec3 rn = normalize(normal), re = normalize(vViewPosition); float rf = 1. - abs(dot(rn, re)), side = clamp(rn.x * .55 + rn.y * .75 + .35, 0., 1.);
  float rl = smoothstep(.66, .72, rf) * side * (.35 + .65 * gLit);
  outgoingLight += (diffuseColor.rgb * .8 + .08) * vec3(1.05, 1., .92) * rl * mix(mix(.1, .12, skin), .1, hair);
  // 斜め後ろからの光。影の側でも縁をくっきり光らせ、背景から浮かせる
  float bk = smoothstep(.1, .16, dot(rn, normalize(vec3(-.8, .45, -.4)))) * smoothstep(.5, .56, rf);
  outgoingLight += (diffuseColor.rgb * .7 + .22) * vec3(.9, .97, 1.12) * bk * mix(${CEL.rim.toFixed(2)} * mix(.35, 1., skin), ${HAIR.rim.toFixed(2)}, hair);
  // 肌は頬や腕にやわらかく、服は折り目に沿って広めに、光を乗せる
  float hv = max(dot(rn, normalize(re + vec3(.35, .8, .45))), 0.);
  float gs = pow(hv, 10.) * .07 * uGloss.x * skin, gc = (smoothstep(.5, .6, pow(hv, 34.)) * .1 + smoothstep(.55, .95, pow(hv, 9.)) * .06) * uGloss.z * (1. - skin) * (1. - hair);
  outgoingLight += ((diffuseColor.rgb + .05) * gc + (diffuseColor.rgb * .6 + .4) * gs) * (.25 + .75 * gLit);
  outgoingLight += gGlove * (smoothstep(.35, .8, pow(hv, 12.)) * .16 + smoothstep(.55, .9, rf) * .06) * vec3(1., .94, .86);
  outgoingLight += uRim * (pow(rf, 2.2) * 1.5 + smoothstep(.6, .8, rf) * .5) * (.35 + .65 * clamp(rn.y * .6 + .55, 0., 1.)); 
  // 肌と白い布は白飛びさせない。色味を保ったまま、上限へなめらかに近づける
  { float mx = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), cap = mix(mix(${SKIN.white.toFixed(2)}, mix(${SKIN.top.toFixed(2)}, ${SKIN.body.toFixed(2)}, limb), skin), .98, hair), kn = cap * .62;
    if (mx > kn) outgoingLight *= (kn + (cap - kn) * (1. - exp(-(mx - kn) / ((cap - kn) * 1.6)))) / mx; }
  // 肌のツヤ。明るさの上限を決めた後に重ね、下地に沈ませない
  if (limb > .5) { vec2 sh = sheenAt(rn, re, vPlace) * uGloss.x * (.3 + .7 * gLit); outgoingLight += max(mix(diffuseColor.rgb * 1.25, vec3(1., .93, .87), .5) - outgoingLight, 0.) * min(sh.x * ${SKIN.core.toFixed(2)} + sh.y * ${SKIN.veil.toFixed(2)}, .9); }
  outgoingLight = mix(outgoingLight, uHot.rgb * (.3 + pow(rf, 1.5) * 2.2), uHot.a * spareAt(gl_FragCoord.xy / uFrame) * (.12 + .88 * smoothstep(.15, .8, rf))); }
#include <opaque_fragment>`;

/** 握った手の形。骨のない親指と、第2関節から先の指を、柄の丸みに沿って曲げる。n は一緒に回す向き */
const OWN = BONES.flatMap((b, i) => (/^(hand|fing)/.test(b) ? [`abs(skinIndex[i] - ${i}.) < .5`] : [])).join(' || ');
const FOLD = `void foldHand(inout vec3 p, inout vec3 n) {
  if (uHand.w < .001) return;
  float own = 0.; for (int i = 0; i < 4; i++) if (${OWN}) own += skinWeight[i]; if (own < .5) return;
  float s = p.x < 0. ? -1. : 1.; vec3 q = vec3(uHand.x - abs(p.x), p.y - uHand.y, p.z - uHand.z), m = vec3(-n.x * s, n.yz);
  if (abs(q.x) > uThumb.y * .7 || q.y > uThumb.y * .3 || abs(q.z) > uThumb.y * 1.3) return;
  if (q.z > -.004 && q.y > -uThumb.y * 1.35) {
    // 人差し指の外へ伸びた親指を、手のひらの側へ丸める
    float e = max(q.z, 0.), a = e * .62 / uThumb.x, k = uHand.w * smoothstep(-.004, .004, q.z), x = q.x - uThumb.x, c = cos(a), d = sin(a);
    q = mix(q, vec3(x * c + uThumb.x, q.y + e * .78, -x * d), k); m = mix(m, vec3(m.x * c + m.z * d, m.y, m.z * c - m.x * d), k);
  } else if (uRoll.w > .001 && q.y < uRoll.y) {
    float a = (uRoll.y - q.y) / uRoll.x, x = uRoll.x - (q.x - uRoll.z), c = cos(a), d = sin(a);
    q = mix(q, vec3(uRoll.z + uRoll.x - x * c, uRoll.y - x * d, q.z), uRoll.w); m = mix(m, vec3(m.x * c - m.y * d, m.x * d + m.y * c, m.z), uRoll.w);
  } else return;
  p = vec3((uHand.x - q.x) * s, q.y + uHand.y, q.z + uHand.z); n = vec3(-m.x * s, m.yz);
}
`;
/** 揺れもの（spring.ts）のずれを頂点に掛ける。輪郭線にも同じ揺れを掛ける */
/** 1 の間、髪の画素の透明度に印（0.5）を残す。仕上げ（post.ts）が、髪の重なりに線を引かないため */
export const HAIR_MARK = { value: 0 };
/**
 * 1本の束のしなり（m）。a は (揺れ度合い, 揺れる長さ, 個体差, 向き)。
 * 束ごとの個体差と、毛先に近いほど大きくなる遅れで、少し前の動きを追いかける。となりの束とそろわず、波が毛先へ伝わる
 * whole は、頭全体で共通の動きを含める割合。骨でも揺れる VRM では、束ごとの差だけを足す
 */
export const HAIR_FLOW = /* glsl */ `
uniform vec4 uHair[${LOCKS * 2}], uLag[${LOCKS * 2}];
vec3 hairFlow(vec4 h, float wind, float whole) {
  float s = h.x, len = h.y, sd = h.z * 6.28319, a = fract(h.w) * ${LOCKS}., f = fract(a); int i = int(a) % ${LOCKS}, j = (i + 1) % ${LOCKS};
  float r2 = fract(h.z * 7.31 + .17), r3 = fract(h.z * 13.7 + .53);
  vec2 way = vec2(sin(h.w * 6.28319), cos(h.w * 6.28319));
  vec4 r = mix(uHair[i], uHair[j], f), t = mix(uHair[i + ${LOCKS}], uHair[j + ${LOCKS}], f), t1 = mix(uLag[i], uLag[j], f), t2 = mix(uLag[i + ${LOCKS}], uLag[j + ${LOCKS}], f);
  float late = clamp(r2 * .7 + s * .38 - .06, 0., 1.) * 2.; vec4 own = late < 1. ? mix(t, t1, late) : mix(t1, t2, late - 1.);
  vec3 d = mix(r.xyz, own.xyz, smoothstep(.1, 1., s)) * (.62 + .76 * h.z) - mix(r.xyz, t.xyz, smoothstep(.1, 1., s)) * (1. - whole);
  // 根元から毛先へ走る波。束ごとに速さも向きも違い、動いているほど大きい
  float go = max(max(t.w, t1.w), t2.w), amp = (.0045 + .03 * go) * clamp(len / .14, .35, 1.4), k = wind * (1.1 + .9 * r3), ph = s * (1. + 1.2 * r2);
  float w1 = sin(k * 1.3 - ph + sd), w2 = sin(k * 2.7 - ph * 1.3 + sd * 2.3), w3 = sin(k * 5.1 * (.6 + .4 * go) - ph * 1.7 + sd * 4.1);
  vec2 across = vec2(way.y, -way.x);
  d.xz += across * (w1 + .45 * w2 + .3 * go * w3) * amp + way * (.5 + .5 * sin(k * 1.7 - ph + sd * 3.)) * amp * .9; d.y += w2 * amp * .3;
  // 顔や頭の中へは、ほとんど入れない
  float in2 = min(dot(d.xz, way), 0.); d.xz -= way * in2 * mix(.6, ${(1 - SWING.inner).toFixed(2)}, whole);
  // 振れる角度の上限。前髪は小さく、後ろ髪は大きめ。上限へはなめらかに近づける
  float l = length(d), m = max(len, .03) * sin(mix(${SWING.back.toFixed(3)}, ${SWING.front.toFixed(3)}, smoothstep(-.2, .7, way.y)));
  return l > 1e-5 ? d * (m * tanh(l / m) / l) : d;
}
`;
const swayed = (sh: Shader, s: Sway) => {
  sh.uniforms.uHair = s.hair;
  sh.uniforms.uLag = s.lag;
  sh.uniforms.uHem = s.hem;
  sh.uniforms.uBust = s.bust;
  sh.uniforms.uSpan = s.span;
  sh.uniforms.uFlow = s.flow;
  sh.uniforms.uHand = s.hand;
  sh.uniforms.uThumb = s.thumb;
  sh.uniforms.uRoll = s.roll;
  sh.vertexShader =
    `attribute vec4 aHair; ${HAIR_FLOW}uniform vec4 uHem[${HEMS}], uBust, uSpan, uHand, uThumb, uRoll; uniform vec2 uFlow;\n` +
    sh.vertexShader
      .replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${FOLD}`)
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n{ vec3 q = position; foldHand(q, objectNormal); }',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 foldN = vec3(0.); foldHand(transformed, foldN);
{ float lk = position.x * 23. + position.z * 17.; vec2 dir = normalize(position.xz + vec2(1e-4)); float wind = uBust.w;
if (uv.x > .75 && uv.y < .5) {
  // 束ごとに、頭に沿う根元は留め、離れた先だけを弧を描いてしならせる
  float s = aHair.x, len = aHair.y; vec3 d = hairFlow(aHair, wind, 1.);
  float w = s * s * (1.6 - .6 * s); vec2 h = d.xz * w; transformed += d * w; transformed.y += dot(h, h) / (2. * max(len * s, .02)); }
else {
  bool sheet = uSpan.z < 0. && uv.x < .4375 && uv.y < .325;
  if (uFlow.x > 0.) { if (sheet || (uv.y > .875 && uv.x > .5274)) {
    // 短い上着：胸の下から裾へ、進む向きの逆へ流れて広がる。前を開けた服は、前の端が左右へめくれる
    float k = clamp((uSpan.y - position.y) / (uSpan.y + uSpan.z), 0., 1.05); k = k * k * (1.6 - .6 * k) * uFlow.x;
    float a = fract(atan(dir.x, dir.y) / 6.28319 + 1.) * ${HEMS}., f = fract(a); int i = int(a) % ${HEMS}; vec3 d = mix(uHem[i].xyz, uHem[(i + 1) % ${HEMS}].xyz, f * f * (3. - 2. * f));
    float go = min(length(uHem[${HEMS / 2}].xyz) / .12, 1.), front = smoothstep(.2, .8, dir.y) * uFlow.y, s = position.x < 0. ? -1. : 1.;
    float wave = sin(a * 5.2 + wind * 5. - position.y * 26.) * (.004 + .016 * go);
    d.xz += dir * (min(length(d) * .3, .04) + .035 * go * (1. - front) + wave) + vec2(s, .25) * front * (.012 + go * (.07 + .025 * sin(wind * 6.3 + s)));
    d.y += (.02 + .012 * sin(wind * 4.1 + a)) * go; transformed += d * k; } }
  else if (uSpan.z > 0. ? uv.x > .4375 && uv.x < .75 && uv.y > .3125 && uv.y < .5625 : uSpan.z < 0. && uv.x < .4375 && uv.y < .325) { float k = clamp((uSpan.y - position.y) / (uSpan.y - abs(uSpan.z)), 0., 1.2); k *= k;
    float a = fract(atan(dir.x, dir.y) / 6.28319 + 1.) * ${HEMS}., f = fract(a); int i = int(a) % ${HEMS}; vec3 d = mix(uHem[i].xyz, uHem[(i + 1) % ${HEMS}].xyz, f * f * (3. - 2. * f));
    transformed += (d + vec3(sin(wind + lk), 0., cos(wind + lk)) * .007 + vec3(dir.x, 0., dir.y) * min(length(d) * .4, .05)) * k; }
  float b = (position.y - uSpan.w) / .09; transformed += uBust.xyz * exp(-b * b) * smoothstep(.03, .1, position.z) * smoothstep(.17, .1, abs(position.x)); } }`,
      );
};

/** 少しずつ消える人物と武器。0 で見え、1 で消える。画素を間引いて薄くするので、重なりの順番が崩れない */
export const GONE_PARS = 'uniform float uGone;\n';
export const GONE_CUT =
  'if (uGone > 0. && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) < uGone * 1.06) discard;';
/**
 * 変身の境目。uWipe は世界での高さ（-99 で使わない）。vForm が 1 の部品（変わる前）は境目より上、2 の部品（変わった後）は下だけを描く。
 * 境目のきわは、uWipeC の色で光らせる
 */
export const WIPE_PARS = 'uniform float uWipe; uniform vec3 uWipeC; varying float vForm; float wipeAt = 9.;\n';
export const WIPE_CUT = `if (uWipe > -50.) { float h = cameraPosition.y + (vec4(-vViewPosition, 0.) * viewMatrix).y - uWipe;
  if ((vForm > .5 && vForm < 1.5 && h < 0.) || (vForm > 1.5 && h > 0.)) discard; wipeAt = abs(h); }`;
export const WIPE_MIX =
  'if (uWipe > -50.) gl_FragColor.rgb += uWipeC * (1.6 * smoothstep(.022, 0., wipeAt) + .5 * smoothstep(.13, 0., wipeAt));';
/** 薄くなるほど、周りの白さに溶ける */
export const GONE_MIX =
  'if (uGone > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.42, .52, .6), min(1., uGone * 1.3) * .8);';
const fadeable = <T extends THREE.Material>(m: T): T => {
  const was = m.onBeforeCompile,
    gone = (m.userData.gone = { value: 0 });
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r);
    sh.uniforms.uGone = gone;
    sh.fragmentShader =
      GONE_PARS +
      sh.fragmentShader
        .replace('void main() {', `void main() {\n${GONE_CUT}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${GONE_MIX}`);
  };
  return m;
};

/** 金属の照り。見る角度で動く明暗の帯と、刃を走る細い光 */
const METAL = `
{ vec3 mn = normalize(normal), mv = normalize(vViewPosition), mr = reflect(-mv, mn); float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), w = smoothstep(.1, .34, hi);
  float f = mr.y * .5 + .5 + mr.x * .14, m = smoothstep(.56, .6, f) + smoothstep(.36, .3, f) * .45;
  outgoingLight *= mix(1., .52 + .95 * m, w); float st = fract(dot(vCast, vec3(.9, 1.3, .7)) + f * 1.7); outgoingLight += (diffuseColor.rgb * .8 + .2) * w * smoothstep(.42, .45, st) * smoothstep(.53, .5, st) * .55;
  float ed = 1. - abs(dot(mn, mv)); outgoingLight += (diffuseColor.rgb + .15) * smoothstep(.6, .75, ed) * w * .5; }
#include <opaque_fragment>`;

/**
 * 武器を、先の方から雪の粒に崩す。uFray は残っている所の高さ（元の形での長さの向き。99 で使わない）。
 * 境目は細かな粒の形に欠け、きわだけが白く凍る
 */
const FRAY_PARS = `uniform float uFray; varying vec3 vBlade;
float fHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float frayAt() { return vBlade.y - uFray + (fHash(floor(vBlade * 260.)) * .55 + fHash(floor(vBlade * 90.)) * .45 - .5) * .2; }\n`;
function frayed<T extends THREE.Material>(m: T, glow: boolean): T {
  const was = m.onBeforeCompile,
    fray = (m.userData.fray = { value: 99 });
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r);
    sh.uniforms.uFray = fray;
    sh.vertexShader =
      'varying vec3 vBlade;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlade = position;');
    sh.fragmentShader =
      FRAY_PARS +
      sh.fragmentShader
        // 輪郭線は、地金より先に消す。欠けた縁に黒い点を残さない
        .replace('void main() {', `void main() {\nif (uFray < 50. && frayAt() > ${glow ? '0.' : '-.16'}) discard;`)
        .replace(
          '#include <opaque_fragment>',
          glow
            ? '#include <opaque_fragment>\nif (uFray < 50.) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.1, 1.25, 1.35), smoothstep(-.2, 0., frayAt()) * .9);'
            : '#include <opaque_fragment>',
        );
  };
  return m;
}
/** 手に持つ武器の、地金と輪郭線 */
export const bladeMaterial = () => {
  const m = frayed(metalMaterial(), true);
  m.customProgramCacheKey = () => 'metal-fray';
  return m;
};
export const bladeLine = (width: number) => {
  const m = frayed(outlineMaterial(width), false);
  m.customProgramCacheKey = () => 'outline-fray';
  return m;
};

/** 物・備品のセル塗り */
export function toonMaterial(side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, side });
  m.onBeforeCompile = (sh) => celled(sh, 0.02, 0.05, 0.34);
  m.userData.key = 'cel';
  return painted(m, 0.5, { flat: true, cel: true });
}
/** 影の側を、黒くせずに少し紫へ寄せる。主人公の肌と髪の影と同じ考え方 */
const DUSK = `
#if NUM_DIR_LIGHTS > 0
  { float lk = smoothstep(-.35, .4, dot(normal, directionalLights[0].direction)); diffuseColor.rgb *= mix(vec3(.80, .70, .80), vec3(1.), lk); }
#endif
`;
/**
 * 猫の体と毛束。主人公の髪と同じ、なめらかな濃淡とつや。模様は、元の形での場所から塗り分ける。
 * fur：毛束。模様は生え際のもので塗り、根元を沈め、先を明るくし、束の中に細い筋と輪のつやを入れる
 */
export function coatMaterial(fur = false): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ side: fur ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    celled(sh, -0.3, 0.35, 0.72);
    sh.vertexShader =
      `attribute vec4 aZone; ${fur ? 'attribute vec3 aRest, aLock; varying vec3 vLock; ' : ''}varying vec4 vZone; varying vec3 vRest;\n` +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvZone = aZone; vRest = ${fur ? 'aRest' : 'position'};${fur ? ' vLock = aLock;' : ''}`,
      );
    sh.fragmentShader =
      `${fur ? 'varying vec3 vLock; ' : ''}varying vec4 vZone; varying vec3 vRest;\n${DYE}` +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          fur
            ? `diffuseColor.rgb = dyeAt(vRest, vZone); float h = vLock.x, fx = vLock.y;
  diffuseColor.rgb *= mix(mix(vec3(.84, .76, .78), vec3(.97), vZone.x), vec3(1.07, 1.06, 1.05), smoothstep(0., .6, h)) * (.94 + .12 * vLock.z);
  float fine = sin(fx * 7. + vLock.z * 40.) * .5 + sin(fx * 15. + vLock.z * 90.) * .5; diffuseColor.rgb *= 1. + fine * .045 * smoothstep(.1, .5, h);
  diffuseColor.rgb *= 1. - .16 * smoothstep(.55, 1., abs(fx));`
            : 'diffuseColor.rgb = dyeAt(vRest, vZone); diffuseColor.rgb *= mix(vec3(1.), vec3(.86, .76, .78), smoothstep(.5, .8, vZone.w));',
        )
        .replace(
          '#include <normal_fragment_begin>',
          (fur
            ? 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'
            : '#include <normal_fragment_begin>') + DUSK,
        )
        .replace(
          '#include <opaque_fragment>',
          fur
            ? `{ float up = normalize(normal).y, y = h + (vLock.z - .5) * .22 + fx * fx * .1, ring = smoothstep(.30, .40, y) * (1. - smoothstep(.46, .6, y)) * smoothstep(.15, .7, up) * (1. - fx * fx);
    outgoingLight += (diffuseColor.rgb * .5 + .05) * ring * .34; }
#include <opaque_fragment>`
            : '#include <opaque_fragment>',
        );
  };
  if (fur) {
    const before = m.onBeforeCompile;
    // 毛束どうしの段差に、線を引かせない
    m.onBeforeCompile = (sh, r) => {
      before.call(m, sh, r);
      sh.uniforms.uMark = HAIR_MARK;
      sh.fragmentShader =
        'uniform float uMark;\n' +
        sh.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\nif (uMark > .5) gl_FragColor.a = .5;',
        );
    };
  }
  m.customProgramCacheKey = () => (fur ? 'coat-fur' : 'coat');
  return m;
}
/** 猫の輪郭線。黒ではなく、その場所の毛を濃くした色で細く引く */
export function coatLine(width: number, fur = false): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: fur ? THREE.DoubleSide : THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      `attribute vec3 aOut; attribute vec4 aZone; ${fur ? 'attribute vec3 aRest; ' : ''}varying vec4 vZone; varying vec3 vRest;\n` +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvZone = aZone; vRest = ${fur ? 'aRest' : 'position'};\ntransformed += aOut * ${width.toFixed(5)} * clamp(length((modelViewMatrix * vec4(position, 1.)).xyz) * .28, .5, 3.);`,
      );
    sh.fragmentShader =
      `varying vec4 vZone; varying vec3 vRest;\n${DYE}` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        'vec3 k = dyeAt(vRest, vZone); diffuseColor.rgb = k * k * vec3(.34, .22, .26) + vec3(.02, .01, .018);',
      );
  };
  m.customProgramCacheKey = () => `coat-line-${fur}-${width}`;
  return m;
}
/** 猫の目と口。顔の表面に貼る絵。影の側でも暗く沈ませない */
export function decalMaterial(map: THREE.Texture): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.onBeforeCompile = (sh) => celled(sh, -1.2, -1.1, 0.8);
  m.customProgramCacheKey = () => 'decal';
  return m;
}
/** 武器の塗り。刃や金具は、角度で動く帯の光で金属に見せる */
export function metalMaterial(side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, side });
  m.onBeforeCompile = (sh) => {
    celled(sh, 0, 0.03, 0.4);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', METAL);
  };
  m.customProgramCacheKey = () => 'metal';
  return fadeable(m);
}
/** 人物のセル塗り。userData.face は (まばたき, 口開き) の量 */
export function characterMaterial(map: THREE.Texture, sway?: Sway): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
      map,
      vertexColors: true,
      side: THREE.DoubleSide,
      alphaTest: 0.5,
    }),
    face = { value: new THREE.Vector2() },
    rim = { value: new THREE.Color(0) },
    hot = { value: new THREE.Vector4(0, 0, 0, 0) },
    // ショートパンツを履かせる高さ（people.ts）。元の形での高さと、体の貼り絵の場所で塗り分ける
    shorts = { value: new THREE.Vector2(...((map.userData.shorts as [number, number]) ?? [9, 9])) };
  const place = {
    uFaceAt: {
      value: new THREE.Vector4(...((map.userData.face as [number, number, number, number]) ?? [0.04, 9, 9, 9])),
    },
    // 胸元の陰を描く高さ（首の付け根）と強さ
    uChest: { value: new THREE.Vector2(...((map.userData.chest as [number, number]) ?? [9, 0])) },
    uNose: { value: (map.userData.nose as number) ?? 9 },
    uSkull: {
      value: new THREE.Vector4(...((map.userData.skull as [number, number, number, number]) ?? [0, 99, 0, 1])),
    },
    uRoots: {
      value: new THREE.Color().setRGB(
        ...((map.userData.roots as [number, number, number]) ?? [0, 0, 0]),
        THREE.SRGBColorSpace,
      ),
    },
  };
  // 上着とボトムスの色（w は元の布の明るさ。0 なら元の色）と、手などの肌を着ている顔に合わせる倍率
  const coat = { value: new THREE.Vector4(0, 0, 0, 0) },
    pants = { value: new THREE.Vector4(0, 0, 0, 0) },
    flesh = { value: new THREE.Vector3(1, 1, 1) };
  m.userData.coat = coat.value;
  m.userData.pants = pants.value;
  m.userData.flesh = flesh.value;
  // 革の手袋の色。w が 0 なら素手
  const glove = { value: new THREE.Vector4(0, 0, 0, 0) };
  m.userData.glove = glove.value;
  m.userData.face = face.value;
  m.userData.rim = rim.value;
  m.userData.hot = hot.value;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFace = face;
    sh.uniforms.uRim = rim;
    sh.uniforms.uHot = hot;
    Object.assign(sh.uniforms, SPARE);
    sh.uniforms.uShorts = shorts;
    sh.uniforms.uCoat = coat;
    sh.uniforms.uPants = pants;
    sh.uniforms.uFlesh = flesh;
    sh.uniforms.uGlove = glove;
    Object.assign(sh.uniforms, place);
    sh.uniforms.uTop = { value: (map.userData.top as number) ?? 1.63 };
    sh.fragmentShader =
      `${SPARE_GLSL}uniform vec3 uRim, uFlesh; uniform vec4 uGlove; varying float vGlove; float gGlove; uniform vec4 uHot, uCoat, uPants; uniform vec2 uShorts; uniform vec4 uFaceAt, uSkull; uniform vec2 uChest; uniform vec3 uRoots; uniform float uNose; varying vec2 vRest; varying vec3 vCrown, vPlace;\n${SHEEN}${SCALP}` +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (vRest.x > .5 && vRest.y > uShorts.x && vRest.y < uShorts.y && vMapUv.x < .25 && vMapUv.y > .437 && vMapUv.y < .688) diffuseColor.rgb = vec3(.014, .016, .032);
        { float sk = max(step(.4375, vMapUv.x) * step(vMapUv.x, .75) * step(vMapUv.y, .3125), step(vMapUv.x, .25) * step(.4375, vMapUv.y) * step(vMapUv.y, .6875));
          { vec4 cloth = vMapUv.y < .4375 && vMapUv.x < .4375 ? uCoat : vMapUv.x > .4375 && vMapUv.x < .75 && vMapUv.y > .328 && vMapUv.y < .5625 ? uPants : vec4(0.); if (cloth.w > 0.) { float cl = dot(diffuseColor.rgb, vec3(.3, .59, .11)) / cloth.w; diffuseColor.rgb = min(cloth.rgb * pow(cl, .8), vec3(1.)); } }
          if (sk > .5) diffuseColor.rgb *= uFlesh;
          // 手袋：革のしぼと、甲から指へ走る縫い目
          gGlove = uGlove.w * step(.5, sk) * step(.5, vGlove);
          if (gGlove > .5) { vec3 gp = vPlace * 900.; float gr = fract(sin(dot(floor(gp), vec3(12.99, 78.23, 37.72))) * 43758.5), fold = sin(vPlace.y * 420. + sin(vPlace.z * 300.) * 1.4);
            diffuseColor.rgb = uGlove.rgb * (.86 + .2 * gr) * (1. - .2 * smoothstep(.75, 1., fold)) * mix(.75, 1.15, smoothstep(.02, .2, dot(diffuseColor.rgb, vec3(.33)))); }
          if (sk > .5 && vPlace.y > uSkull.y - uSkull.w) diffuseColor.rgb = mix(diffuseColor.rgb, uRoots * strandAt(vPlace), max(scalpAt(vPlace), smoothstep(.45, .34, dot(diffuseColor.rgb, vec3(.3, .59, .11))) * max(step(uSkull.y + .045, vPlace.y), step(uSkull.y - .02, vPlace.y) * step(vPlace.z, uSkull.z + .06)))); }`,
      );
    sh.vertexShader =
      'uniform vec2 uFace; attribute vec3 aBlink; attribute vec3 aTalk; uniform float uTop; uniform vec4 uGlove; varying float vGlove; varying vec2 vRest; varying vec3 vCrown, vPlace;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPlace = position; vRest = vec2(0., position.y); vCrown = position - vec3(0., uTop - .125, -.005);\n#if defined(USE_SKINNING) || defined(WALKER)\nvRest.x = 1. - step(4.5, skinIndex.x) * step(skinIndex.x, 16.5);\n#endif\nvGlove = 0.;\n#ifdef USE_SKINNING\nif (uGlove.w > 0.) { for (int i = 0; i < 4; i++) if (' +
          OWN +
          ') vGlove += skinWeight[i]; }\n#endif\ntransformed += aBlink * uFace.x + aTalk * uFace.y;',
      );
    // 髪の塗り。つやを抑え、やわらかい天使の輪だけを乗せる
    sh.uniforms.uGloss = GLOSS;
    sh.fragmentShader =
      'uniform vec3 uGloss;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `if (vMapUv.x > .75 && vMapUv.y < .5) {
        // 影は、元の色より鮮やかで暗い色に寄せる
        float hl = dot(outgoingLight, vec3(.3, .59, .11));
        outgoingLight = mix(max(mix(vec3(hl), outgoingLight, ${HAIR.sat.toFixed(2)}), 0.) * ${HAIR.dark.toFixed(2)}, outgoingLight, gLit);
        // 天使の輪。頭頂の近くを巡る1本の帯。縁をぼかし、上下にゆるく波打たせる
        vec3 hd = normalize(vCrown); float way = atan(hd.x, hd.z), at = (hd.y - .66 - .022 * sin(way * 9.) - .012 * sin(way * 23. + 1.)) / .075, halo = exp(-at * at);
        float seen = smoothstep(.2, .75, abs(dot(normalize(normal), normalize(vViewPosition))));
        outgoingLight += (diffuseColor.rgb * .75 + .12) * halo * seen * uGloss.y * (.25 + .75 * gLit) * ${HAIR.gloss.toFixed(2)};
      }
      #include <opaque_fragment>`,
      );
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', FINISH);
    sh.uniforms.uMark = HAIR_MARK;
    sh.fragmentShader =
      'uniform float uMark;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\nif (uMark > .5 && (vMapUv.x > .75 && vMapUv.y < .5 || uFlesh.x + uFlesh.y + uFlesh.z != 3. && vMapUv.x < .25 && vMapUv.y > .4375 && vMapUv.y < .6875)) gl_FragColor.a = .5;',
      );
    if (sway) swayed(sh, sway);
    celled(sh, 0.005, 0.022, CEL.dark);
  };
  m.customProgramCacheKey = () => (sway ? 'character-sway' : 'character');
  return fadeable(m);
}

/** 骨の行列の画像を頂点側で読み、1人ずつ違う歩みの位相で動かす。aWalk は (位相 0〜1, 立ち止まり 0〜1) */
const walking = (sh: Shader, bones: THREE.DataTexture) => {
  const rows = bones.image.height - 1;
  sh.uniforms.uBones = { value: bones };
  const at =
    'mat4 wb = mat4(0.); for (int i = 0; i < 4; i++) if (skinWeight[i] > 0.01) wb += walkBone(int(skinIndex[i])) * skinWeight[i]; wb /= wb[3][3];';
  const lit = sh.vertexShader.includes('#include <beginnormal_vertex>') && sh.vertexShader.includes('vNormal');
  sh.vertexShader =
    `uniform highp sampler2D uBones; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec2 aWalk;
mat4 rowAt(int b, int y) { return mat4(texelFetch(uBones, ivec2(b, y), 0), texelFetch(uBones, ivec2(b + 1, y), 0), texelFetch(uBones, ivec2(b + 2, y), 0), vec4(0., 0., 0., 1.)); }
mat4 walkBone(int i) { int b = i * 3; float f = fract(aWalk.x) * ${rows}.; int y = int(f); mat4 w = rowAt(b, y) * (1. - fract(f)) + rowAt(b, (y + 1) % ${rows}) * fract(f); return aWalk.y > 0. ? w * (1. - aWalk.y) + rowAt(b, ${rows}) * aWalk.y : w; }
` +
    sh.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        lit
          ? `#include <beginnormal_vertex>\n${at} objectNormal = (vec4(objectNormal, 0.) * wb).xyz;`
          : '#include <beginnormal_vertex>',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${lit ? '' : at} transformed = (vec4(transformed, 1.) * wb).xyz;`,
      );
};
/** 大勢の通行人用の塗り */
export function walkerMaterial(map: THREE.Texture, bones: THREE.DataTexture): THREE.MeshToonMaterial {
  const m = characterMaterial(map),
    base = m.onBeforeCompile,
    rows = bones.image.height - 1;
  m.userData.bones = bones;
  m.defines = { ...m.defines, WALKER: 1 };
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    walking(sh, bones);
  };
  m.customProgramCacheKey = () => 'walker' + rows;
  return m;
}

/** 大勢の通行人の、影に写す形 */
export function walkerCaster(
  a: THREE.InstancedMesh,
  bones: THREE.DataTexture,
  rough: THREE.BufferGeometry,
): THREE.InstancedMesh {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }),
    rows = bones.image.height - 1,
    g = new THREE.BufferGeometry(),
    c = caster(new THREE.InstancedMesh(g, m, 0));
  // 頂点と歩みの位相は元の形と共有し、面だけを粗くする
  for (const k in a.geometry.attributes) g.setAttribute(k, a.geometry.attributes[k]);
  g.setIndex(rough.index);
  m.onBeforeCompile = (sh) => walking(sh, bones);
  m.customProgramCacheKey = () => 'walker-cast' + rows;
  c.material = m;
  c.instanceMatrix = a.instanceMatrix;
  c.frustumCulled = false;
  c.onBeforeRender = () => {
    c.count = a.count;
  };
  return c;
}

/** 裏面を膨らませて描く輪郭線。線の色は塗りの色を濃くしたもので、太さは画面上でほぼ一定に保つ */
export function outlineMaterial(width = 0.03, map?: THREE.Texture, sway?: Sway): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true });
  const w = { value: width };
  // 透けた飾り（レースなど）には線を出さない
  if (map) {
    m.map = map;
    m.alphaTest = 0.5;
  }
  m.customProgramCacheKey = () => `outline${map ? '-map' : ''}${sway ? '-sway' : ''}`;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{ vec3 k = diffuseColor.rgb; float top = max(k.r, max(k.g, k.b)); outgoingLight = mix(k * k * .3 + k * .03, diffuse, step(diffuse.r + diffuse.g + diffuse.b, 2.9)) + vec3(.012, .006, .014) * step(top, 1.); }
      #include <opaque_fragment>`,
    );
    sh.uniforms.uOutline = w;
    if (sway) swayed(sh, sway);
    sh.vertexShader =
      'attribute vec3 aOut;\nuniform float uOutline;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvec3 lineTo = aOut;${sway ? ' { vec3 q = position; foldHand(q, lineTo); }' : ''}\ntransformed += lineTo * uOutline * clamp(length((modelViewMatrix * vec4(position, 1.)).xyz) * .28, .5, 3.);`,
      );
  };
  return fadeable(m);
}

/** 影の判定を、補間つきの参照1回にする。標準の5回は電話の描画に重く、ざらつきも出る */
export function cheapShadows() {
  const k = 'shadowmap_pars_fragment',
    src = THREE.ShaderChunk[k],
    out = src.replace(
      /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0[\s\S]*?\) \* 0\.2;/,
      'shadow = texture( shadowMap, shadowCoord.xyz );',
    );
  if (out !== src) THREE.ShaderChunk[k] = out;
}

/** 大きな1枚の形を升目で分け、画面外の部分を描かずに済ませる。頂点は共有する */
export function splitByArea(geo: THREE.BufferGeometry, cell: number): THREE.BufferGeometry[] {
  const p = geo.getAttribute('position'),
    n = geo.index ? geo.index.count : p.count,
    at = (i: number) => (geo.index ? geo.index.getX(i) : i),
    map = new Map<string, number[]>();
  for (let i = 0; i < n; i += 3) {
    const a = at(i),
      b = at(i + 1),
      c = at(i + 2),
      k = `${Math.floor((p.getX(a) + p.getX(b) + p.getX(c)) / 3 / cell)},${Math.floor((p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 / cell)}`;
    let l = map.get(k);
    if (!l) map.set(k, (l = []));
    l.push(a, b, c);
  }
  return [...map.values()].map((l) => {
    const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(l);
    const box = new THREE.Box3(),
      v = new THREE.Vector3();
    for (const i of l) box.expandByPoint(v.fromBufferAttribute(p, i));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}
