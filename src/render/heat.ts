/**
 * 光の色。0（冷えた縁）から 1（いちばん熱い芯）まで、なめらかに変わる。
 * 赤や橙の技は本物の火と同じ温度の色、それ以外は属性の色のまま、暗い縁から白く光る芯へ移る。
 * 1 を超えた明るさは、画面の仕上げ（post.ts）でにじむ
 */
export const HEAT = `vec3 burn(float k){ vec3 c = mix(vec3(.07, .004, .001), vec3(.42, .022, .003), smoothstep(0., .26, k)); c = mix(c, vec3(.95, .15, .008), smoothstep(.22, .52, k)); c = mix(c, vec3(1.35, .5, .045), smoothstep(.48, .78, k)); return mix(c, vec3(1.9, 1.3, .5), smoothstep(.8, 1., k)); }
vec3 heat(float k, vec3 h){ float pale = min(h.r, min(h.g, h.b)); vec3 hot = mix(h, vec3(1.), .66); hot.g += (1. - h.g) * step(h.b, h.r) * .16 * h.r; vec3 c = mix(h * h * .05, h * h * .5, smoothstep(0., .4, k)); c = mix(c, mix(h, vec3(1.), .06) * 1.05, smoothstep(.34, .76, k)); c = mix(c, hot * 1.7, smoothstep(.76, 1., k)) * mix(1., .72, pale);
  float fire = (1. - smoothstep(.06, .2, h.b)) * smoothstep(.8, .98, h.r) * (1. - smoothstep(.2, .34, h.g)); return mix(c, burn(k), fire); }
`;
/** 舌のように伸びる火。p は −1〜1 で +y が先、t は秒、age は 0〜1、s は粒ごとの種、fine は模様の細かさ（大きい火ほど細かく割る）。x=形の濃さ、y=熱さ */
export const LICK = `vec2 lick(vec2 p, float t, float age, float s, float fine){ vec2 q = vec2(p.x * 1.25, p.y * .95) * fine - vec2(0., t * 2.6) + s * 31.; float w = fbm(q * 1.1), n = fbm(q * 1.9 + vec2(w * 2.4 - 1.2, -t * 2.1 + w));
  float wide = mix(.95, .34, smoothstep(-.7, 1., p.y)), r = length(vec2(p.x / wide, p.y * .92)), d = min(1. - r, .62) * 1.15 + (n - .5) * 2.5 - age * age - .02; d *= (1. - smoothstep(.8, 1., max(abs(p.x), abs(p.y))));
  return vec2(smoothstep(0., .13, d), clamp(d * 1.12, 0., 1.) * mix(1.02, .3, age)); }
`;
