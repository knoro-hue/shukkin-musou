import * as THREE from 'three';

/** 模様の一辺の画素数 */
const SIZE = 128;
/** でたらめな明るさを敷き詰めた絵。模様の計算は、式で毎回作らず、ここから読む。煙や炎が重なっても軽い */
const make = () => {
  const d = new Uint8Array(SIZE * SIZE);
  let s = 20261231;
  for (let i = 0; i < d.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    d[i] = s >>> 24;
  }
  const t = new THREE.DataTexture(d, SIZE, SIZE, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};
export const GRAIN = { uNz: { value: make() } };
/** ns(p) は、格子ごとのでたらめな値をなめらかにつないだ模様（0〜1）。GRAIN の uNz が要る */
export const GRAIN_GLSL = `uniform sampler2D uNz;
float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = p - i; return texture2D(uNz, (i + f * f * (3. - 2. * f) + .5) / ${SIZE}.).r; }
`;
