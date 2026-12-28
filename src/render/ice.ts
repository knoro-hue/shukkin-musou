import * as THREE from 'three';

/** 氷。床を走る霜と、無数の細かい結晶。mirror では、大きな板で周りを囲む */
const N = 1300,
  M = 22;
const FACET = `float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }`;
/** 先のとがった六角の結晶。+y が先 */
function crystal() {
  const P: number[] = [],
    ring = (r: number, y: number) =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2,
          q = r * (i % 2 ? 0.82 : 1);
        return [Math.sin(a) * q, y + (i % 3) * 0.05 * (y > 0.3 ? 1 : 0), Math.cos(a) * q];
      }),
    A = ring(1, 0),
    B = ring(0.86, 0.62);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    P.push(...A[i], ...A[j], ...B[j], ...A[i], ...B[j], ...B[i], ...B[i], ...B[j], 0.12, 1, -0.08);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
}
export class Ice {
  readonly group = new THREE.Group();
  private u = {
    uT: { value: 0 },
    /** 伸び具合と、砕け具合 */ uK: { value: 0 },
    uX: { value: 0 },
    uR: { value: 3 },
  };
  private bits: THREE.InstancedMesh;
  private walls: THREE.InstancedMesh;
  private frost: THREE.Mesh;
  private t = 0;
  private sec = 0;
  private wide = false;
  /** 粒の量（0〜1） */ spray = 1;
  constructor() {
    const g = crystal(),
      seed = new Float32Array(N * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    this.bits = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: this.u,
        vertexShader: `attribute vec4 seed; uniform float uT, uK, uX, uR; varying vec3 vN, vE, vP; varying float vS;
void main(){
  // 中心ほど高く密に、外ほど細かく。根元から外へ、順に突き出る
  float r = pow(seed.x, .62), a = seed.y * 6.2832, big = step(.9, seed.z), far = r * uR;
  float h = (mix(.07, .34, seed.w * seed.w) + big * mix(.18, .72, seed.w)) * (1.3 - r * .75), w = h * mix(.07, .14, seed.z) + .006;
  float late = clamp((uK * 1.45 - r) * 5., 0., 1.), grow = late * (1. + .25 * sin(late * 3.14));
  vec3 p = position * vec3(w, h * grow, w), n = normal;
  float tilt = (.15 + r * .75) * mix(.5, 1.2, seed.z), c = cos(tilt), s = sin(tilt), tw = seed.z * 6.28, ct = cos(tw), st = sin(tw);
  p.xz = mat2(ct, -st, st, ct) * p.xz; n.xz = mat2(ct, -st, st, ct) * n.xz;
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  float ca = cos(a), sa = sin(a); p.xz = mat2(ca, -sa, sa, ca) * p.xz; n.xz = mat2(ca, -sa, sa, ca) * n.xz;
  vec3 o = vec3(sin(a), 0., cos(a)) * far * vec3(1., 0., 1.); o.x = -o.x * -1.;
  // 砕けると、かけらが跳ねて落ちる
  float x = uX * (1. + seed.w * .5); o += vec3(sin(a) * x * 2.4, x * (3. + seed.z * 4.) - x * x * 9., cos(a) * x * 2.4) ; p *= 1. - smoothstep(.3, 1., uX) ;
  vS = seed.w; vP = position; vN = normalize(normalMatrix * n); vec4 m = modelViewMatrix * vec4(o + p, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m;
}`,
        fragmentShader: `varying vec3 vN, vE, vP; varying float vS; uniform float uT; ${FACET}
void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float f = pow(1. - abs(dot(n, vE)), 2.2), l = dot(n, normalize(vec3(-.35, .8, .5)));
  float crack = (1. - smoothstep(.0, .09, abs(ns(vP.xy * vec2(6., 9.) + vS * 40.) - .5))), deep = 1. - vP.y;
  vec3 c = mix(vec3(.10, .34, .62), vec3(.46, .80, .96), smoothstep(-.3, .7, l)); c = mix(c, vec3(.92, .985, 1.), smoothstep(.62, .8, l) * .9 + f * .75); c += crack * .22 * (.4 + deep); c = mix(c, vec3(.88, .97, 1.), deep * deep * .45);
  float glint = step(.985, fract(vS * 7. + uT * .35)) * smoothstep(.5, .9, l); gl_FragColor = vec4(c + glint, mix(.74, .97, f + deep * .4));
  #include <colorspace_fragment>
}`,
      }),
      N,
    );
    // 鏡の板。周りの空と、すれ違う光の帯を映す
    const W = new THREE.BufferGeometry(),
      L = [
        [-0.42, 0],
        [0.42, 0],
        [0.5, 0.55],
        [0.22, 0.93],
        [-0.06, 1],
        [-0.46, 0.72],
      ];
    W.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        L.slice(1, -1).flatMap((_, i) => [L[0], L[i + 1], L[i + 2]].flatMap(([x, y]) => [x, y, 0])),
        3,
      ),
    );
    this.walls = new THREE.InstancedMesh(
      W,
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        uniforms: this.u,
        vertexShader: `uniform float uK, uX; varying vec2 vP; varying vec3 vW; varying float vI;
void main(){ vI = float(gl_InstanceID); float late = clamp(uK * 1.7 - fract(vI * .37) * .6, 0., 1.); vP = position.xy; vec3 p = position; p.y *= late * late * (3. - 2. * late);
  p.xy *= 1. - uX * .3; vec4 w = instanceMatrix * vec4(p, 1.); w.y -= uX * uX * (4. + fract(vI * .7) * 5.); w = modelMatrix * w; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying vec2 vP; varying vec3 vW; varying float vI; uniform float uT, uX; ${FACET}
void main(){ vec3 e = normalize(vW - cameraPosition), n = normalize(cross(dFdx(vW), dFdy(vW))); vec3 r = reflect(e, n);
  float band = ns(vec2(r.x * 5. + r.y * 9. + vI, r.y * 3.)), streak = (1. - smoothstep(0., .06, abs(fract((vP.x * .8 + vP.y * .55) * 1.3 + vI * .31 - uT * .22) - .5) - .05));
  float crack = (1. - smoothstep(.0, .035, abs(ns(vP * vec2(5., 7.) + vI * 9.) - .5))), edge = smoothstep(.40, .5, abs(vP.x) + max(0., vP.y - .7) * .5);
  vec3 c = mix(vec3(.05, .16, .34), vec3(.42, .72, .92), band); c = mix(c, vec3(.9, .98, 1.), streak * .75 + edge * .8 + crack * .5); 
  if (uX > 0. && ns(vP * 11. + vI) < uX * 1.2) discard; gl_FragColor = vec4(c, .62 + .3 * max(streak, edge));
  #include <colorspace_fragment>
}`,
      }),
      M,
    );
    const o = new THREE.Object3D();
    for (let i = 0; i < M; i++) {
      const a = (i / M) * Math.PI * 2 + (i % 2) * 0.1,
        d = i % 2 ? 6.6 : 5.4;
      o.position.set(Math.sin(a) * d, -0.05, Math.cos(a) * d);
      o.rotation.set(
        ((i * 7) % 5) * 0.03 - 0.02,
        a + Math.PI + (((i * 13) % 7) - 3) * 0.05,
        (((i * 11) % 7) - 3) * 0.05,
      );
      o.scale.set(2.1 + (i % 3) * 0.3, 3.6 + ((i * 5) % 4) * 0.8, 1);
      o.updateMatrix();
      this.walls.setMatrixAt(i, o.matrix);
    }
    this.frost = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.u,
        vertexShader:
          'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 v; uniform float uK, uX, uR; ${FACET}
void main(){ float r = length(v), a = atan(v.y, v.x); float fern = ns(vec2(a * 14., r * 9.)) * .6 + ns(v * uR * 6.) * .4, edge = uK * 1.05 * (.72 + fern * .4);
  float on = smoothstep(edge, edge - .05, r) * (1. - uX); float vein = (1. - smoothstep(.0, .07, abs(ns(v * uR * 2.3) - .5))), fine = (1. - smoothstep(.0, .12, abs(ns(v * uR * 7.) - .5)));
  vec3 c = mix(vec3(.55, .80, .94), vec3(.95, .99, 1.), fern * .7 + vein * .4); gl_FragColor = vec4(c, on * (.5 + vein * .4 + fine * .25));
  #include <colorspace_fragment>
}`,
      }),
    );
    this.frost.position.y = 0.08;
    this.frost.renderOrder = 1;
    for (const m of [this.bits, this.walls]) m.frustumCulled = false;
    const id = new THREE.Matrix4();
    for (let i = 0; i < N; i++) this.bits.setMatrixAt(i, id);
    this.group.add(this.frost, this.bits, this.walls);
    this.group.visible = false;
  }
  /** r の広さまで氷を広げ、sec 秒たったら砕く。mirror は、鏡の板で囲む */
  open(x: number, z: number, r: number, sec: number, mirror = false) {
    this.group.position.set(x, 0, z);
    this.u.uR.value = r;
    this.u.uK.value = this.u.uX.value = 0;
    this.frost.scale.setScalar(r * (mirror ? 1 : 1.25));
    this.wide = mirror;
    this.bits.visible = !mirror;
    this.walls.visible = mirror;
    this.bits.count = Math.round(N * (0.4 + 0.6 * this.spray));
    this.t = 0;
    this.sec = sec;
    this.group.visible = true;
  }
  /** いますぐ砕く */
  shatter() {
    this.sec = Math.min(this.sec, this.t);
  }
  hide() {
    this.group.visible = false;
  }
  update(dt: number) {
    if (!this.group.visible) return;
    this.t += dt;
    this.u.uT.value = this.t;
    this.u.uK.value = 1 - (1 - Math.min(1, this.t / (this.wide ? 0.6 : 0.34))) ** 2;
    this.u.uX.value = Math.max(0, (this.t - this.sec) / 0.8);
    if (this.u.uX.value > 1) this.group.visible = false;
  }
}
