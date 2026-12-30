import * as THREE from 'three';
import { rand } from '../core/math';
import { kitOf } from '../save/kit';
import { BLEND, END, NOISE, type P3 } from './blaze';

/**
 * 「終焉掌・無明崩壊」の幻影。黒曜石の体の割れ目から炎が漏れ、炎のたてがみと砕けた光の輪を負う闘神。
 * 形は tools/idol/sculpt.mjs が彫る（src/idol/idol.bin）。腿から下は炎に溶ける。
 * 殴る間は、2本の腕に加えて、飛び交う拳の残像（SWARM）が同じ所へ降りそそぐ
 */
/** 体・二の腕・前腕・飛び交う拳の順に読む */
function shapes(): THREE.BufferGeometry[] {
  const raw = kitOf('idol/idol.bin').slice().buffer,
    out: THREE.BufferGeometry[] = [];
  let o = 0;
  while (o < raw.byteLength) {
    const [n, m] = new Uint32Array(raw, o, 2),
      g = new THREE.BufferGeometry();
    o += 8;
    const p = Float32Array.from(new Int16Array(raw, o, n * 3), (v) => v / 1.2e4);
    o += n * 6;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw.slice(o, o + m * 2)), 1));
    o += m * 2;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw.slice(o, o + n * 3)), 3, true));
    o += n * 3;
    for (const k of ['aC', 'aG']) {
      g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(raw.slice(o, o + n)), 1, true));
      o += n;
    }
    o = (o + 3) & ~3;
    out.push(g);
  }
  return out;
}

/** uLow：足元の溶け際を避ける高さ。飛ぶ拳は、aRun（現れ具合・後ろへ引く長さ・ゆらぎの種）で後ろへ流れる */
const VS = `attribute float aC, aG; uniform float uLow; varying vec3 vN, vE, vP; varying vec4 vG;
#ifdef USE_INSTANCING
attribute vec3 aRun;
#endif
void main(){ vG = vec4(aC, aG, 1., 0.); vP = position; vec3 p = position; mat4 M = modelViewMatrix; mat3 R = normalMatrix;
#ifdef USE_INSTANCING
  float back = 1. - smoothstep(.0, .42, p.z); p.z -= back * aRun.y; p.xy *= 1. - back * .35; vG.z = aRun.x; vG.w = back * min(1., aRun.y * 2.); vP.xy += aRun.z; M = modelViewMatrix * instanceMatrix; R = mat3(M);
#endif
  vN = normalize(R * normal); vP.y += uLow; vec4 m = M * vec4(p, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
  CUT = `uniform float uT, uK; varying vec3 vN, vE, vP; varying vec4 vG; ${NOISE}
float keep(){ float n = fbm(vec2(vP.x * 3. + vP.z * 2., vP.y * 3. - uT * 2.4)), s = ns(vec2(atan(vP.x, vP.y - 1.) * 9., vP.z * 2. + uT * 9.));
  return smoothstep(-.62, .1, vP.y + (n - .5) * .7) * step(n * .96 + .02, uK) * vG.z * (1. - smoothstep(.1, .95, vG.w * (.55 + s))); }`,
  INK = `uniform vec3 uA, uB; uniform float uFly; ${CUT}
void main(){ float k = keep(); if (k < .3) discard;
  vec3 n = normalize(vN), lo = hue(uA), hi = hue(uB); float f = 1. - max(0., dot(n, normalize(vE))), l = dot(n, normalize(vec3(-.45, .75, .55))), cav = vG.x;
  float q = fbm(vec2(vP.x * 5. + vP.z * 3., vP.y * 4. - uT * 3.)), vein = abs(fbm(vP.xy * 5.5 + vP.z * vec2(3.1, 4.7)) - .5), beat = .75 + .25 * sin(uT * 9. + vP.y * 5.);
  // 黒曜石：影・日なた・照りの3段。日なたは、わずかに熱を帯びる
  vec3 c = mix(vec3(.012, .01, .016), vec3(.034, .026, .03) + lo * .02, smoothstep(.12, .17, l - cav * .35)); c = mix(c, vec3(.2, .15, .15) + lo * .12, smoothstep(.84, .88, l - cav * .5));
  // 筋の溝と、走るひびから、炎が漏れる
  float seam = smoothstep(.42, .8, cav + (q - .5) * .35), crack = smoothstep(.03, .008, vein) * smoothstep(.36, .52, fbm(vP.xy * 2.3 + 7.)); float heat = max(seam * .85, crack);
  c = mix(c, mix(lo * .9, hi * 1.5, smoothstep(.45, 1., heat * beat + q * .25)), heat);
  c += lo * smoothstep(.6, .95, f + (q - .5) * .3) * 1.15 + hi * pow(f, 6.) * .9;
  // 飛ぶ拳は、芯まで焼けた色にして、体と見分ける
  float fly = step(0., vG.w) * uFly; c = mix(c, mix(lo * lo * .1, lo * lo * .95, smoothstep(.15, .8, l * .8 + q * .5 - cav * .6)), .8 * fly); c += hi * hi * smoothstep(.62, .78, q) * smoothstep(.5, .62, vP.z) * fly * .5;
  // たてがみは燃え、目・核・光の輪は白く輝く
  float mane = smoothstep(.2, .34, vG.y), core = smoothstep(.5, .7, vG.y), eye = smoothstep(.8, .98, vG.y);
  c = mix(c, mix(lo * lo * .4, lo * lo * .9 + hi * hi * .55, smoothstep(.35, .8, q + l * .16)), mane); c = mix(c, mix(hi, vec3(1.), .35) * 1.6, core); c = mix(c, vec3(2.6, 2.3, 2.), eye);
  // 飛ぶ拳の後ろは、光の筋になる
  float tail = smoothstep(.05, .6, vG.w); c = mix(c, mix(lo * lo * .6, lo * lo + hi * hi * .3, smoothstep(.45, .8, ns(vec2(atan(vP.x, vP.y - 1.) * 14., 3.)))) * 1.25, tail);
  float a = (.93 - mane * .15) * smoothstep(.3, .6, k) * (1. - tail * .45); gl_FragColor = vec4(c * a, a);${END}}`;
const ARMS = 2,
  /** 同時に飛び交う拳の数 */ SWARM = 16,
  /** 肩の高さと、引いた拳・通り道・肘の向き（x は体の外側が正） */
  ROW = { sho: [0.52, 0.98, 0.0], rest: [0.5, 0.66, 0.4], via: [0.66, 1.0, 0.7], pole: [0.8, -0.5, -0.6] },
  /** 拳が狙う高さと左右の散らし。1発ごとに替わる */ SPOTS = [
    [0.05, 0.22],
    [0.16, -0.08],
    [-0.04, 0.02],
    [0.1, -0.28],
    [0.0, 0.34],
  ],
  VIA = new THREE.Vector3(),
  SHO = new THREE.Vector3(),
  TO = new THREE.Vector3(),
  EL = new THREE.Vector3(),
  LINE = new THREE.Vector3(),
  POLE = new THREE.Vector3(),
  FRONT = new THREE.Vector3(0, 0, 1),
  TURN = new THREE.Quaternion(),
  GROW = new THREE.Vector3(),
  M4 = new THREE.Matrix4(),
  /** 二の腕と前腕の長さ */ LEN = 0.58;
export class Guardian {
  readonly group = new THREE.Group();
  private u = {
    uT: { value: 0 },
    uK: { value: 0 },
    uA: { value: new THREE.Color() },
    uB: { value: new THREE.Color() },
    uSpare: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uFrame: { value: new THREE.Vector2(1, 1) },
  };
  private arms: { up: THREE.Group; fo: THREE.Group; side: number; at: number; n: number; hit: THREE.Vector3 }[] = [];
  /** 飛び交う拳。from→to を at（0〜1）で進む */
  private flock = Array.from({ length: SWARM }, (_, i) => ({
    at: i / SWARM,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    size: 1,
    roll: 0,
  }));
  private swarm: THREE.InstancedMesh;
  private run = new THREE.InstancedBufferAttribute(new Float32Array(SWARM * 3), 3);
  private storm = 0;
  private t = 0;
  private sec = 0;
  private aim: P3 = { x: 0, y: 1.2, z: 0 };
  /** 殴っている間か */ busy = false;
  constructor() {
    const skin = (low: number, fly = 0) =>
        new THREE.ShaderMaterial({
          ...BLEND,
          // 手足や拳どうしの前後が正しく重なるよう、奥行きも書く
          depthWrite: true,
          side: THREE.FrontSide,
          depthFunc: THREE.LessEqualDepth,
          uniforms: { ...this.u, uLow: { value: low }, uFly: { value: fly } },
          vertexShader: VS,
          fragmentShader: INK,
        }),
      S = [skin(0), skin(1), skin(1, 1)],
      make = (g: THREE.BufferGeometry, i: number) => {
        const o = new THREE.Group();
        const q = new THREE.Mesh(g, S[i]);
        q.frustumCulled = false;
        q.renderOrder = 3.5;
        o.add(q);
        this.group.add(o);
        return o;
      };
    const [torso, u, f, many] = shapes();
    make(torso, 0);
    for (let i = 0; i < ARMS; i++)
      this.arms.push({
        up: make(u, 1),
        fo: make(f, 1),
        side: i % 2 ? -1 : 1,
        at: i / ARMS,
        n: i,
        hit: new THREE.Vector3(),
      });
    many.setAttribute('aRun', this.run);
    const swarm = new THREE.InstancedMesh(many, S[2], SWARM);
    swarm.frustumCulled = false;
    swarm.renderOrder = 3.5;
    this.swarm = swarm;
    this.group.add(swarm);
    this.group.visible = false;
  }
  /** x・z に、dir を向いて現れる。sec 秒で炎に戻る */
  show(x: number, y: number, z: number, dir: number, size: number, el: { a: number; b: number }, sec: number) {
    this.u.uA.value.set(el.a);
    this.u.uB.value.set(el.b);
    this.group.position.set(x, y, z);
    this.group.rotation.y = dir;
    this.group.scale.setScalar(size);
    this.group.visible = true;
    this.t = 0;
    this.sec = sec;
    this.busy = false;
    this.storm = 0;
  }
  /** 殴る先 */
  target(p: P3) {
    this.aim = p;
  }
  hide() {
    this.group.visible = false;
  }
  update(dt: number) {
    if (!this.group.visible) return;
    const t = (this.t += dt),
      g = this.group;
    this.u.uT.value = t;
    this.u.uK.value = Math.min(1, t / 0.5) * Math.min(1, Math.max(0, this.sec - t) / 0.45);
    if (t > this.sec) return this.hide();
    g.updateMatrixWorld(true);
    TO.set(this.aim.x, this.aim.y, this.aim.z);
    const foe = g.worldToLocal(TO).clone();
    this.arms.forEach((a, i) => {
      const rate = this.busy ? 5.2 : 0,
        was = a.at,
        q = ROW;
      a.at = (a.at + dt * rate) % 1;
      if (a.at < was || !rate) {
        const [x, y] = SPOTS[a.n++ % SPOTS.length];
        a.hit.set(foe.x + a.side * x + rand(-0.05, 0.05), foe.y + y + rand(-0.05, 0.05), foe.z - 0.14);
      }
      SHO.set(a.side * q.sho[0], q.sho[1], q.sho[2]);
      // 引いた拳。殴っていない間は、ゆっくり息をする
      TO.set(a.side * q.rest[0], q.rest[1] + Math.sin(t * 2.4 + i) * 0.03, q.rest[2]);
      // 打って、来た道を戻る
      const k = this.busy ? (a.at < 0.34 ? (a.at / 0.34) ** 1.8 : (1 - Math.min(1, (a.at - 0.34) / 0.56)) ** 1.4) : 0;
      VIA.set(a.side * q.via[0], q.via[1], q.via[2]);
      TO.multiplyScalar((1 - k) ** 2)
        .addScaledVector(VIA, 2 * k * (1 - k))
        .addScaledVector(a.hit, k * k);
      LINE.copy(TO).sub(SHO);
      // 腕は伸び縮みしない。届かない所へは、腕の長さまで
      const d = Math.min(LINE.length(), LEN * 1.98),
        half = d / 2,
        out = Math.sqrt(Math.max(0, LEN ** 2 - half * half));
      LINE.normalize();
      TO.copy(SHO).addScaledVector(LINE, d);
      POLE.set(a.side * q.pole[0], q.pole[1], q.pole[2])
        .addScaledVector(LINE, -LINE.dot(POLE))
        .normalize();
      EL.copy(SHO).addScaledVector(LINE, half).addScaledVector(POLE, out);
      for (const [o, from, to] of [
        [a.up, SHO, EL],
        [a.fo, EL, TO],
      ] as const) {
        o.position.copy(from);
        o.quaternion.setFromUnitVectors(LINE.set(0, 0, 1), POLE.copy(to).sub(from).normalize());
      }
    });
    this.rush(dt, foe);
  }
  /** 拳の残像を飛ばす。体の前いっぱいの広がりから、相手へ集まる */
  private rush(dt: number, foe: THREE.Vector3) {
    this.storm += ((this.busy ? 1 : 0) - this.storm) * (1 - Math.exp(-9 * dt));
    this.flock.forEach((q, i) => {
      const was = q.at;
      q.at = (q.at + dt * (4.6 + (i % 5) * 0.35)) % 1;
      if (q.at < was) {
        const a = rand(0, Math.PI * 2),
          r = Math.sqrt(Math.random());
        q.from.set(Math.cos(a) * r * 1.25, 0.9 + Math.sin(a) * r * 1.05, rand(0.1, 0.5));
        q.to.set(foe.x + rand(-0.5, 0.5), foe.y + rand(-0.55, 0.6), foe.z - 0.45).lerp(q.from, rand(0, 0.45));
        q.size = rand(0.9, 1.3);
        q.roll = rand(-1.2, 1.2);
      }
      // 出だしは速く、当たる所で一瞬止まって消える
      const k = 1 - (1 - Math.min(1, q.at / 0.7)) ** 2,
        on = Math.min(1, q.at / 0.12) * Math.min(1, (1 - q.at) / 0.22) * this.storm;
      LINE.copy(q.to).sub(q.from).normalize();
      TO.lerpVectors(q.from, q.to, k).addScaledVector(LINE, -0.3);
      TURN.setFromUnitVectors(FRONT, LINE).multiply(new THREE.Quaternion().setFromAxisAngle(FRONT, q.roll));
      M4.compose(TO, TURN, GROW.setScalar(on > 0.02 ? q.size : 0));
      this.swarm.setMatrixAt(i, M4);
      this.run.setXYZ(i, on, 0.3 + (1 - k) * 0.6, i * 1.7);
    });
    this.swarm.instanceMatrix.needsUpdate = true;
    this.run.needsUpdate = true;
  }
}
