import * as THREE from 'three';
import { LIGHT } from '../config/look';
import { CAST, castUniforms } from './shade';
import { photo, photoTexture, SKY, SKY_AT } from './photo';
import { makeCanvas } from './textures';
import { TIER } from './tier';

/** 実写の素材で、路面と壁に質感を付ける */
type G = CanvasRenderingContext2D;
export type Paint = 'pavers' | 'slabs' | 'asphalt' | 'wall';
const cv = new Map<Paint, HTMLCanvasElement>();
const canvas = (n: Paint) => {
  let c = cv.get(n);
  if (!c) {
    let g: G;
    [c, g] = makeCanvas(512, 512);
    g.drawImage(photo(n), 0, 0, 512, 512);
    cv.set(n, c);
  }
  return c;
};
/** 描いた壁に、コンクリートのざらつきと汚れを重ねる */
export function overlay(g: G, w: number, h: number, name: Paint, k: number, size = 256) {
  const p = g.createPattern(canvas(name), 'repeat')!;
  p.setTransform(new DOMMatrix().scale(size / 512));
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = k;
  g.fillStyle = p;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** 太陽の向き（world.ts の outdoor と同じ） */
const SUN_DIR = `normalize(vec3(${LIGHT.street.from.map((v) => v.toFixed(1)).join(', ')}))`;
export interface Finish {
  /** 模様なし */ flat?: boolean;
  /** 日なたと日陰に色を付けない。白い部屋に使う */ pure?: boolean;
  /** セル塗りの材質。動く影は塗りの側で受ける */ cel?: boolean;
  /** 凹凸を付ける路面 */ relief?: 'pavers' | 'slabs' | 'asphalt';
  /** 窓ガラスに空を映す */ glass?: boolean;
}
/** 物の表面に、世界の座標でざらつきを掛ける。日陰は青く、日なたは少し暖かく寄せる */
export function painted<M extends THREE.MeshLambertMaterial | THREE.MeshToonMaterial>(
  m: M,
  amount = 1,
  o: Finish = {},
): M {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    const low = TIER.low,
      relief = low ? undefined : o.relief;
    before?.call(m, s, r);
    s.uniforms.uBrush = { value: photoTexture('wall') };
    s.uniforms.uSkyTint = SKY.tint;
    if (!o.cel) castUniforms(s.uniforms);
    if (relief) s.uniforms.uRelief = { value: photoTexture(`${relief}-n`) };
    if (o.glass) s.uniforms.uSky = SKY.map;
    s.vertexShader =
      'varying vec3 vWp; varying vec3 vWn;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      { vec4 wq = vec4(transformed, 1.); vec3 wn = normal;
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
      #endif
      vWp = (modelMatrix * wq).xyz; vWn = mat3(modelMatrix) * wn; }`,
      );
    s.fragmentShader =
      `uniform sampler2D uBrush; uniform vec3 uSkyTint; varying vec3 vWp; varying vec3 vWn;\n${o.cel ? '' : CAST}${relief ? 'uniform sampler2D uRelief;\n' : ''}${o.glass ? `uniform sampler2D uSky;\n${SKY_AT}\n` : ''}` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      { vec3 an = abs(vWn), pv = normalize(cameraPosition - vWp); vec2 bu = an.y > .6 ? vWp.xz : an.x > an.z ? vWp.zy : vWp.xy; float b = ${o.flat || (low && o.relief) ? '.8' : low ? 'texture2D(uBrush, bu * .11).r' : 'texture2D(uBrush, bu * .31).r * .5 + texture2D(uBrush, bu * .057 + .37).r * .5'};
        outgoingLight *= 1. + (b - .8) * ${(1.3 * amount).toFixed(2)};
        ${o.cel ? '' : 'float cs = castAt(vWp, normalize(vWn)); outgoingLight -= reflectedLight.directDiffuse * (1. - cs); reflectedLight.directDiffuse *= cs; outgoingLight *= mix(vec3(' + (o.pure ? '.87, .87, .88' : '.74, .76, .92') + '), vec3(1.), cs);'}
        float lit = clamp(dot(reflectedLight.directDiffuse, vec3(.33)) / max(dot(diffuseColor.rgb, vec3(.33)), .03) * 1.7, 0., 1.);
        ${o.pure ? 'outgoingLight *= mix(1.12, 1., smoothstep(.08, .55, lit));' : 'outgoingLight *= mix(vec3(.84, .93, 1.12), vec3(1.05, 1.01, .94), smoothstep(.08, .55, lit));'}
        ${
          relief
            ? `vec3 rt = texture2D(uRelief, vMapUv).xyz * 2. - 1., rn = normalize(vec3(rt.x * 1.5, rt.z, rt.y * 1.5)); float far = smoothstep(45., 8., length(cameraPosition - vWp)); rn = normalize(mix(vec3(0., 1., 0.), rn, far));
        outgoingLight *= mix(1., clamp(dot(rn, ${SUN_DIR}) / .88, .35, 1.4), mix(.45, 1., lit)); float fr = pow(1. - max(dot(pv, rn), 0.), 4.), sp = pow(max(dot(normalize(pv + ${SUN_DIR}), rn), 0.), 46.);
        outgoingLight += uSkyTint * fr * .3 * diffuseColor.g + vec3(1., .93, .8) * sp * lit * .3 * diffuseColor.g;`
            : ''
        }
        ${o.glass ? `float gl = smoothstep(.015, .09, diffuseColor.b - diffuseColor.r) * step(an.y, .5); if (gl > .01) { vec3 gn = normalize(vWn); if (dot(gn, pv) < 0.) gn = -gn; vec3 rd = reflect(-pv, gn); float gf = .22 + .6 * pow(1. - max(dot(gn, pv), 0.), 3.); outgoingLight = mix(outgoingLight, skyAt(uSky, rd) * mix(.45, 1.1, smoothstep(-.05, .12, rd.y)), gl * gf); }` : ''} }
      #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () =>
    `${TIER.low ? 'low' : ''}paint${amount}${o.flat ? 'f' : ''}${o.pure ? 'p' : ''}${o.relief ?? ''}${o.glass ? 'g' : ''}${m.type}${m.userData.key ?? ''}`;
  return m;
}
