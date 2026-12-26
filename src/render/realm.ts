import * as THREE from 'three';
import type { Element } from '../config/look';
import type { RealmKind } from '../config/specials';
import { makeCanvas } from './textures';

/** 必殺技の「結界」。街やオフィスを消し、技の世界に塗り替える */
export class Realm {
  readonly group = new THREE.Group();
  private t = 0;
  private on = false;
  private sky: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  private fu: Record<string, THREE.IUniform>;
  private bits: THREE.InstancedMesh;
  private dials: THREE.Mesh[] = [];
  private o = new THREE.Object3D();
  private kind: RealmKind = 'clock';
  private tex = new Map<RealmKind, THREE.Texture>();
  constructor() {
    const u = (this.u = {
        uT: { value: 0 },
        uK: { value: 0 },
        uA: { value: new THREE.Color() },
        uB: { value: new THREE.Color() },
      }),
      vs =
        'varying vec3 p; varying vec2 v; void main(){ p = position; v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
    const ns =
      'float h(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }';
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(90, 40, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: u,
        vertexShader: vs,
        fragmentShader: `varying vec3 p; uniform float uT; uniform vec3 uA, uB; ${ns}
      void main(){ vec3 d = normalize(p); float a = atan(d.x, d.z), c = n(vec2(a * 3. + uT * .15, d.y * 5. - uT * .3)) * .6 + n(vec2(a * 7., d.y * 11. + uT * .2)) * .4; vec3 col = mix(vec3(.008, .006, .025), uA * .4, pow(c, 2.6) * (1.25 - abs(d.y)));
      vec2 g = vec2(a * 40., d.y * 60.); float s = step(.985, h(floor(g))) * smoothstep(.5, .0, length(fract(g) - .5)); col += uB * s * 2.4 + uA * exp(-abs(d.y) * 12.) * 1.1; gl_FragColor = vec4(col, 1.);
      #include <colorspace_fragment>
      }`,
      }),
    );
    this.sky.renderOrder = -6;
    const fu = (this.fu = { ...u, uM: { value: null } }),
      floor = new THREE.Mesh(
        new THREE.CircleGeometry(60, 60).rotateX(-Math.PI / 2),
        new THREE.ShaderMaterial({
          uniforms: fu,
          vertexShader: vs,
          fragmentShader: `varying vec3 p; uniform float uT, uK; uniform vec3 uA, uB; uniform sampler2D uM;
      void main(){ float r = length(p.xz), a = uT * .25; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz; float m = texture2D(uM, q / 15. + .5).r * step(r, 7.4); vec2 g = abs(fract(p.xz * .5) - .5); float l = smoothstep(.47, .5, max(g.x, g.y)) * .5, w = exp(-abs(r - mod(uT * 9., 40.)) * 1.2); vec3 c = vec3(.01, .008, .03) + uA * (l * exp(-r * .09) + w * .8) + mix(uA, uB, .5) * m * 1.5; gl_FragColor = vec4(mix(c, uA * .5, smoothstep(12., 60., r)), 1.);
      #include <colorspace_fragment>
      }`,
        }),
      );
    floor.position.y = 0.01;
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 130);
    this.bits.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < 130; i++) this.bits.setColorAt(i, c.setScalar(0.35 + ((i * 37) % 10) * 0.05));
    this.group.add(this.sky, floor, this.bits);
    this.group.visible = false;
  }
  private make(k: RealmKind) {
    let t = this.tex.get(k);
    if (t) return t;
    const S = 512,
      [cv, g] = makeCanvas(S, S);
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2);
    g.strokeStyle = g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const ring = (r: number, w: number) => {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    };
    ring(244, 12);
    ring(226, 3);
    if (k === 'clock') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.font = '900 46px serif';
        g.fillText('18', Math.sin(a) * 188, -Math.cos(a) * 188);
      }
      for (let i = 0; i < 60; i++) {
        g.save();
        g.rotate((i / 60) * Math.PI * 2);
        g.fillRect(-2, -150, 4, i % 5 ? 8 : 20);
        g.restore();
      }
    } else if (k === 'stamp') {
      ring(170, 8);
      g.font = '900 150px "Hiragino Mincho ProN","Noto Serif CJK JP",serif';
      g.fillText('承', 0, -78);
      g.fillText('認', 0, 82);
    } else if (k === 'dusk' || k === 'storm') {
      ring(150, 6);
      for (let i = 0; i < 24; i++) {
        g.save();
        g.rotate((i / 24) * Math.PI * 2);
        g.beginPath();
        g.moveTo(-11, -160);
        g.lineTo(11, -160);
        g.lineTo(0, i % 2 ? -190 : -218);
        g.fill();
        g.restore();
      }
      g.font = '900 120px "Hiragino Mincho ProN","Noto Serif CJK JP",serif';
      g.fillText(k === 'dusk' ? '定時' : '豪雨', 0, 6);
    } else {
      ring(120, 6);
      g.font = '900 44px serif';
      for (let i = 0; i < 10; i++) {
        g.save();
        g.rotate((i / 10) * Math.PI * 2);
        g.fillText('名刺', 0, -172);
        g.restore();
      }
      g.font = '900 110px serif';
      g.fillText('礼', 0, 6);
    }
    t = new THREE.CanvasTexture(cv);
    t.anisotropy = 4;
    this.tex.set(k, t);
    return t;
  }
  open(kind: RealmKind, x: number, z: number, el: Element) {
    this.kind = kind;
    this.on = true;
    this.t = 0;
    this.group.position.set(x, 0, z);
    this.group.visible = true;
    this.u.uA.value.set(el.a);
    this.u.uB.value.set(el.b);
    (this.bits.material as THREE.MeshBasicMaterial).color
      .set(kind === 'paper' ? 0xffffff : el.a)
      .multiplyScalar(kind === 'stamp' ? 0.28 : kind === 'clock' ? 1.6 : 1.2);
    this.fu.uM.value = this.make(kind);
    for (const d of this.dials) {
      (d.material as THREE.Material).dispose();
      d.removeFromParent();
    }
    this.dials = [];
    const mat = () =>
        new THREE.MeshBasicMaterial({
          map: this.make(kind),
          color: new THREE.Color(el.b).lerp(new THREE.Color(el.a), 0.5).multiplyScalar(1.15),
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        }),
      g = (this.plate ??= new THREE.PlaneGeometry(1, 1));
    // 地平に浮かぶ巨大な盤
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2,
        r = 24 + (i % 3) * 7,
        s = 13 + (i % 4) * 4,
        m = new THREE.Mesh(g, mat());
      m.position.set(Math.sin(a) * r, 5 + (i % 3) * 5, Math.cos(a) * r);
      m.scale.setScalar(s);
      m.lookAt(x, 4, z);
      m.userData.r = m.rotation.clone();
      this.dials.push(m);
      this.group.add(m);
    }
    this.update(0);
  }
  private plate: THREE.PlaneGeometry | null = null;
  close() {
    this.on = false;
    this.group.visible = false;
  }
  update(dt: number) {
    if (!this.on) return;
    this.t += dt;
    this.u.uT.value = this.t;
    const o = this.o,
      k = this.kind,
      rise = 1 - Math.exp(-this.t * 5);
    for (let i = 0; i < 130; i++) {
      const a = i * 2.4 + this.t * (k === 'paper' ? 0.9 : 0.12) * (i % 2 ? 1 : 0.6),
        r = 15.5 + ((i * 7.3) % 26),
        h = k === 'stamp' ? -0.2 : ((i * 3.7) % 13) + Math.sin(this.t * 1.3 + i) * 0.6;
      o.position.set(Math.sin(a) * r, h * rise, Math.cos(a) * r);
      if (k === 'stamp') {
        const s = 1.1 + ((i * 5) % 7) * 0.7;
        o.rotation.set(0, i, 0);
        o.scale.set(1.1, s * 2 * rise + 0.01, 1.5);
      } else {
        o.rotation.set(this.t * (0.5 + (i % 3) * 0.4) + i, i, this.t * 0.6);
        o.scale.set(k === 'clock' ? 0.16 : 1.1, k === 'clock' ? 1.6 : 0.03, k === 'clock' ? 0.16 : 0.66);
      }
      o.updateMatrix();
      this.bits.setMatrixAt(i, o.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;
    this.dials.forEach((d, i) => {
      d.rotation.copy(d.userData.r as THREE.Euler);
      d.rotateZ(this.t * (i % 2 ? 0.8 : -0.6));
    });
  }
}
