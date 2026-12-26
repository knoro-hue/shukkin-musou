import * as THREE from 'three';
import { makeCanvas } from './textures';

/** 背景画のような手描きの質感。すべて起動後に描く */
type G = CanvasRenderingContext2D;
export type Paint = 'pavers' | 'asphalt' | 'granite' | 'weather';
const rnd = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s & 0xfffff) / 0x100000; }; };
/** 端がつながるように、はみ出した分を反対側にも描く */
const wrap = (S: number, x: number, y: number, r: number, f: (x: number, y: number) => void) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -r && x + a < S + r && y + b > -r && y + b < S + r) f(x + a, y + b); };
/** 平筆のひと塗り */
const dab = (g: G, x: number, y: number, l: number, w: number, a: number, col: string) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(-l, -w * 0.3); g.quadraticCurveTo(0, -w, l, -w * 0.2); g.quadraticCurveTo(l * 0.9, w * 0.5, l * 0.6, w * 0.6); g.quadraticCurveTo(0, w, -l * 0.9, w * 0.4); g.fill(); g.restore(); };

const DRAW: Record<Paint, (g: G, S: number) => void> = {
  /** 角の丸い不揃いな石。目地に苔 */
  pavers(g, S) {
    const r = rnd(77), n = 6, c = S / n; g.fillStyle = '#8f9a80'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S; wrap(S, x, y, 14, (a, b) => dab(g, a, b, 5 + r() * 6, 2.5, r() * 6, ['rgba(116,142,84,.6)', 'rgba(92,110,84,.5)', 'rgba(168,166,142,.5)'][i % 3])); }
    const jit = Array.from({ length: (n + 1) * (n + 1) }, () => [(r() - 0.5) * c * 0.24, (r() - 0.5) * c * 0.22]), at = (i: number, j: number) => { const q = jit[(j % n) * n + (i % n)]; return [i * c + q[0], j * c + q[1]]; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const off = j % 2 ? c * 0.5 : 0, p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)].map(([x, y]) => [x + off, y]), cx = p.reduce((a, q) => a + q[0], 0) / 4, cy = p.reduce((a, q) => a + q[1], 0) / 4, k = r(), base = [`hsl(${38 + k * 14} ${8 + k * 12}% ${80 + r() * 9}%)`, `hsl(${215 + k * 20} 9% ${78 + r() * 8}%)`][k < 0.72 ? 0 : 1];
      wrap(S, cx, cy, c, (a, b) => {
        const q = p.map(([x, y]) => [a + (x - cx) * 0.965, b + (y - cy) * 0.95]), path = (d: number) => { g.beginPath(); for (let e = 0; e < 4; e++) { const u = q[e], v = q[(e + 1) % 4]; if (!e) { const z = q[3]; g.moveTo(z[0] + (u[0] - z[0]) * 0.7 + d, z[1] + (u[1] - z[1]) * 0.7 + d); } const L = 0.3, a1 = [u[0] + (v[0] - u[0]) * L, u[1] + (v[1] - u[1]) * L], b1 = [u[0] + (v[0] - u[0]) * (1 - L), u[1] + (v[1] - u[1]) * (1 - L)]; g.quadraticCurveTo(u[0] + d, u[1] + d, a1[0] + d, a1[1] + d); g.lineTo(b1[0] + d, b1[1] + d); } g.closePath(); };
        const t = rnd(900 + j * 31 + i * 7); path(3); g.fillStyle = 'rgba(70,72,86,.75)'; g.fill(); path(0); g.fillStyle = base; g.fill(); g.save(); g.clip();
        for (let e = 0; e < 9; e++) dab(g, a + (t() - 0.5) * c * 0.8, b + (t() - 0.5) * c * 0.8, c * (0.14 + t() * 0.2), c * 0.07, -0.5 + t() * 0.7, t() < 0.5 ? 'rgba(255,252,238,.34)' : 'rgba(138,138,160,.2)');
        g.strokeStyle = 'rgba(255,255,246,.75)'; g.lineWidth = 4; path(2.5); g.stroke(); g.restore(); path(0); g.strokeStyle = 'rgba(84,76,84,.5)'; g.lineWidth = 1.6; g.stroke();
      });
    }
    for (let i = 0; i < 90; i++) { const j = Math.floor(r() * n), x = r() * S, y = j * c + (r() - 0.5) * 9; wrap(S, x, y, 12, (a, b) => dab(g, a, b, 3 + r() * 5, 2.4, r() * 3, 'rgba(122,160,78,.7)')); }
  },
  asphalt(g, S) {
    const r = rnd(12); g.fillStyle = '#a39c98'; g.fillRect(0, 0, S, S); for (let i = 0; i < 420; i++) { const x = r() * S, y = r() * S, l = 22 + r() * 46, c = r() < 0.5 ? `rgba(190,182,170,${0.1 + r() * 0.2})` : `rgba(118,110,120,${0.1 + r() * 0.2})`, h = 5 + r() * 9, a = (r() - 0.5) * 0.5; wrap(S, x, y, 70, (p, q) => dab(g, p, q, l, h, a, c)); }
  },
  granite(g, S) { strokes(g, S, 31, 0.16); },
  weather(g, S) { strokes(g, S, 55, 0.22); },
};
/** 白地に、濃い筆と淡い筆を重ねた目 */
function strokes(g: G, S: number, seed: number, k: number) {
  const r = rnd(seed); g.fillStyle = '#ededed'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 520; i++) { const x = r() * S, y = r() * S, l = 14 + r() * 52, w = 4 + r() * 13, a = -0.7 + r() * 0.7 + (r() < 0.2 ? 1.4 : 0), c = r() < 0.52 ? `rgba(255,255,255,${k * (0.6 + r())})` : `rgba(120,118,140,${k * (0.3 + r() * 0.8)})`; wrap(S, x, y, 80, (p, q) => { dab(g, p, q, l, w, a, c); }); }
}

const cv = new Map<Paint, HTMLCanvasElement>();
const canvas = (n: Paint) => { let c = cv.get(n); if (!c) { let g: G; [c, g] = makeCanvas(512, 512); DRAW[n](g, 512); cv.set(n, c); } return c; };
/** 地面に繰り返して貼る */
export function paintTexture(name: Paint, rx = 1, ry = 1) { const t = new THREE.CanvasTexture(canvas(name)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** 描いた壁に筆目を重ねる */
export function overlay(g: G, w: number, h: number, name: Paint, k: number, size = 256) {
  const p = g.createPattern(canvas(name), 'repeat')!; p.setTransform(new DOMMatrix().scale(size / 512)); g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = k; g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();
}

let brush: THREE.CanvasTexture | null = null;
/** 物の表面に、世界の座標で筆目を掛ける。日陰は青紫、日なたは暖色へ寄せる */
export function painted<M extends THREE.MeshLambertMaterial | THREE.MeshToonMaterial>(m: M, amount = 1, o: { flat?: boolean } = {}): M {
  brush ??= (() => { const t = new THREE.CanvasTexture(canvas('weather')); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r); s.uniforms.uBrush = { value: brush };
    s.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wq = vec4(transformed, 1.); vec3 wn = normal;
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
      #endif
      vWp = (modelMatrix * wq).xyz; vWn = mat3(modelMatrix) * wn; }`);
    s.fragmentShader = 'uniform sampler2D uBrush; varying vec3 vWp; varying vec3 vWn;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 an = abs(vWn); vec2 bu = an.y > .6 ? vWp.xz : an.x > an.z ? vWp.zy : vWp.xy; float b = ${o.flat ? '.93' : 'texture2D(uBrush, bu * .23).r * .62 + texture2D(uBrush, bu * .061 + .37).r * .38'};
        outgoingLight *= 1. + (b - .9) * ${(1.5 * amount).toFixed(2)};
        float lit = clamp(dot(reflectedLight.directDiffuse, vec3(.33)) / max(dot(diffuseColor.rgb, vec3(.33)), .03) * 1.7, 0., 1.);
        outgoingLight *= mix(vec3(.86, .92, 1.15), vec3(1.07, 1.02, .90), smoothstep(.08, .55, lit));
        outgoingLight = max(vec3(0.), mix(vec3(dot(outgoingLight, vec3(.3, .59, .11))), outgoingLight, 1.18)); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `paint${amount}${o.flat ? 'f' : ''}${m.type}${m.userData.key ?? ''}`; return m;
}

/** 入道雲のわく夏空。1枚の横長の絵で、下端が地平線 */
export function paintSky(evening = false): THREE.CanvasTexture {
  const [c, g] = makeCanvas(2048, 1024), r = rnd(evening ? 91 : 19), H = 560, sky = g.createLinearGradient(0, 0, 0, H);
  for (const [k, v] of (evening ? [[0, '#5a6cc0'], [0.42, '#c890c0'], [0.72, '#ffb48a'], [1, '#ffe2a8']] : [[0, '#2f86d8'], [0.45, '#5fb2ee'], [0.8, '#a8def4'], [1, '#e2f6f2']]) as [number, string][]) sky.addColorStop(k, v);
  g.fillStyle = sky; g.fillRect(0, 0, 2048, 1024); for (let i = 0; i < 260; i++) dab(g, r() * 2048, r() * H, 60 + r() * 130, 8 + r() * 14, (r() - 0.5) * 0.24, `rgba(255,255,255,${0.02 + r() * 0.045})`);
  const [lo, mid, hi] = evening ? ['#b27aa8', '#f0a890', '#fff0cc'] : ['#9dbfe6', '#d8e9f8', '#ffffff'];
  const cloud = (cx: number, base: number, w: number, h: number) => {
    const puffs = Array.from({ length: 46 }, () => { const u = (r() - 0.5) * 2, top = (1 - u * u) ** 0.8; return { x: cx + u * w * 0.5, y: base - r() * h * top, s: (0.1 + 0.13 * r()) * Math.min(w, h * 1.7) * (0.5 + top * 0.6) }; }).sort((a, b) => a.y - b.y);
    for (const [dx, dy, k, col] of [[0, 0, 1, lo], [-0.1, -0.12, 0.9, mid], [-0.22, -0.26, 0.66, hi]] as [number, number, number, string][]) { g.fillStyle = col; for (const p of puffs) for (const o of [-2048, 0, 2048]) { if (p.x + o < -300 || p.x + o > 2348) continue; g.beginPath(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.283, q = p.s * k * (1 + Math.sin(a * 5 + p.x) * 0.06); g.lineTo(p.x + o + p.s * dx + Math.cos(a) * q, p.y + p.s * dy + Math.sin(a) * q * 0.86); } g.fill(); } }
  };
  for (let i = 0; i < 11; i++) cloud(i * 190 + r() * 90, 500 + r() * 24, 110 + r() * 130, 50 + r() * 90); for (let i = 0; i < 8; i++) cloud(r() * 2048, 200 + r() * 150, 90 + r() * 110, 16 + r() * 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
