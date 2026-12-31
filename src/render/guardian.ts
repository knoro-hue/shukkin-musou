import { GRAIN } from './noise';
import * as THREE from 'three';
import { rand } from '../core/math';
import { shapes } from './idol';
import { BLEND, END, NOISE, type P3 } from './blaze';

/**
 * 「終焉掌・無明崩壊」の幻影。黒曜石の体の割れ目から炎が漏れ、炎のたてがみと砕けた光の輪を負う闘神。
 * 形は tools/idol/sculpt.mjs が彫る（src/idol/idol.bin）。腿から下は炎に溶ける。
 * 殴る時は、肘を背中より後ろまで引き、脇を締めたまま、胴のひねりで左右交互にまっすぐ突く。腕の残像（GHOSTS）も同じ突きをなぞる
 */

/** uLow：足元の溶け際を避ける高さ。uTwist：胴のひねり。腰は少し、肩は大きく回り、顔と光の輪は相手を向いたまま。uLean：腰から上の前傾。顔は顎を引いて上目に、脚は前後に開く。飛ぶ拳は、aRun（現れ具合・後ろへ引く長さ・ゆらぎの種）で後ろへ流れる。長さが負の二の腕は、肩の側が炎に溶ける */
const VS = `attribute float aC, aG; uniform float uLow, uTwist, uLean; varying vec3 vN, vE, vP; varying vec4 vG;
#ifdef USE_INSTANCING
attribute vec3 aRun;
#endif
void tip(inout vec3 p, inout vec3 n, float y, float a){ mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); p.yz = m * vec2(p.y - y, p.z) + vec2(y, 0.); n.yz = m * n.yz; }
void main(){ vG = vec4(aC, aG, 1., 0.); vP = position; vec3 p = position, no = normal; mat4 M = modelViewMatrix; mat3 R = normalMatrix;
#ifdef USE_INSTANCING
  float back = (1. - smoothstep(.0, .42, p.z)) * step(0., aRun.y); p.z -= back * aRun.y; p.xy *= 1. - back * .35; vG.z = aRun.x * (aRun.y < 0. ? smoothstep(.1, .5, p.z) : 1.); vG.w = back * clamp(aRun.y * 2., 0., 1.); vP.xy += aRun.z; M = modelViewMatrix * instanceMatrix; R = mat3(M);
#else
  float hd = max(smoothstep(1.1, 1.34, p.y), step(.5, aG) * step(p.z, -.2)), up = smoothstep(-.2, .3, p.y), w = mix(.3, 1., smoothstep(-.1, .7, p.y)) * (1. - .8 * hd), cs = cos(w * uTwist), sn = sin(w * uTwist);
  mat2 tw = mat2(cs, -sn, sn, cs); p.xz = tw * p.xz; no.xz = tw * no.xz;
  p.z += max(0., -.12 - p.y) * sign(position.x) * uLean * .9; tip(p, no, 1.15, -.2 * uLean * hd); tip(p, no, -.1, uLean * up);
#endif
  vN = normalize(R * no); vP.y += uLow; vec4 m = M * vec4(p, 1.); vE = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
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
  /** 腕の残像の数。左右に半分ずつ */ GHOSTS = 6,
  /** 肩・引いた拳・肘の向き（x は体の外側が正）。引いた肘は、背中より後ろに来る */
  ROW = { sho: [0.52, 0.98, 0.0], rest: [0.41, 0.63, 0.1], pole: [0.04, -0.4, -1] },
  /** 突いた側の肩が前へ出る、胴のひねり */ TWIST = 0.62,
  /** 殴る間の前傾（ラジアン） */ LEAN = 0.56,
  /** 折れる腰の高さ。VS の -.1 と同じ */ HIP = -0.1,
  /** 拳が狙う高さと左右の散らし。1発ごとに替わる */ SPOTS = [
    [0.05, 0.22],
    [0.16, -0.08],
    [-0.04, 0.02],
    [0.1, -0.28],
    [0.0, 0.34],
  ],
  UP = new THREE.Vector3(0, 1, 0),
  SHO = new THREE.Vector3(),
  TO = new THREE.Vector3(),
  EL = new THREE.Vector3(),
  LINE = new THREE.Vector3(),
  POLE = new THREE.Vector3(),
  FRONT = new THREE.Vector3(0, 0, 1),
  TURN = new THREE.Quaternion(),
  SIDE = new THREE.Vector3(1, 0, 0),
  ONE = new THREE.Vector3(1, 1, 1),
  NONE = new THREE.Vector3(),
  M4 = new THREE.Matrix4(),
  /** 二の腕と前腕の長さ */ LEN = 0.58,
  /** 突きの伸び。at は0〜1の一巡り：打ち出し→一瞬止める→同じ道を引く→脇で溜める */
  reach = (at: number) => {
    if (at < 0.28) return (at / 0.28) ** 1.7;
    if (at < 0.36) return 1;
    const k = Math.min(1, (at - 0.36) / 0.36);
    return 1 - k * k * (3 - 2 * k);
  };
/** 腕1本の形を SHO（肩）・EL（肘）・TO（拳）へ入れる。k は伸び、twist は胴のひねり、lean は前傾 */
function bend(side: number, k: number, hit: THREE.Vector3, twist: number, lean: number, x = 0, y = 0) {
  const { sho, rest, pole } = ROW,
    // 肩も脇も、体と一緒に腰から前へ倒れる
    tip = (v: THREE.Vector3) => {
      v.applyAxisAngle(UP, twist).y -= HIP;
      v.applyAxisAngle(SIDE, lean).y += HIP;
      return v;
    };
  tip(SHO.set(side * (sho[0] + x), sho[1] + y, sho[2]));
  // 脇から相手へ、まっすぐ
  tip(TO.set(side * (rest[0] + x), rest[1] + y, rest[2])).lerp(hit, k);
  LINE.copy(TO).sub(SHO);
  // 腕は伸び縮みしない。届かない所へは、腕の長さまで
  const d = Math.min(LINE.length(), LEN * 1.98),
    half = d / 2;
  LINE.normalize();
  TO.copy(SHO).addScaledVector(LINE, d);
  POLE.set(side * pole[0], pole[1], pole[2])
    .applyAxisAngle(UP, twist)
    .applyAxisAngle(SIDE, lean);
  POLE.addScaledVector(LINE, -LINE.dot(POLE)).normalize();
  EL.copy(SHO)
    .addScaledVector(LINE, half)
    .addScaledVector(POLE, Math.sqrt(Math.max(0, LEN ** 2 - half * half)));
}
export class Guardian {
  readonly group = new THREE.Group();
  private u = {
    uT: { value: 0 },
    uK: { value: 0 },
    uA: { value: new THREE.Color() },
    uB: { value: new THREE.Color() },
    ...GRAIN,
    uSpare: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uFrame: { value: new THREE.Vector2(1, 1) },
  };
  private arms: { up: THREE.Group; fo: THREE.Group; side: number; at: number; n: number; hit: THREE.Vector3 }[] = [];
  /** 腕の残像。一巡りごとに、狙いと肩のずれを引き直す */
  private flock = Array.from({ length: GHOSTS }, (_, i) => ({
    at: i / GHOSTS,
    side: i % 2 ? -1 : 1,
    hit: new THREE.Vector3(),
    x: 0,
    y: 0,
  }));
  private ghosts: THREE.InstancedMesh[];
  private run = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(GHOSTS * 3), 3));
  private twist = { value: 0 };
  private lean = { value: 0 };
  private storm = 0;
  private t = 0;
  private sec = 0;
  private aim: P3 = { x: 0, y: 1.2, z: 0 };
  /** 殴っている間か */ busy = false;
  constructor() {
    const skin = (low: number, fly = 0, uTwist = { value: 0 }, uLean = { value: 0 }) =>
        new THREE.ShaderMaterial({
          ...BLEND,
          // 手足や拳どうしの前後が正しく重なるよう、奥行きも書く
          depthWrite: true,
          side: THREE.FrontSide,
          depthFunc: THREE.LessEqualDepth,
          uniforms: { ...this.u, uLow: { value: low }, uFly: { value: fly }, uTwist, uLean },
          vertexShader: VS,
          fragmentShader: INK,
        }),
      S = [skin(0, 0, this.twist, this.lean), skin(1), skin(1, 1)],
      make = (g: THREE.BufferGeometry, i: number) => {
        const o = new THREE.Group();
        const q = new THREE.Mesh(g, S[i]);
        q.frustumCulled = false;
        q.renderOrder = 3.5;
        o.add(q);
        this.group.add(o);
        return o;
      };
    const [torso, u, f, many] = shapes('idol');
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
    this.ghosts = [u.clone(), many].map((g, i) => {
      g.setAttribute('aRun', this.run[i]);
      const o = new THREE.InstancedMesh(g, S[2], GHOSTS);
      o.frustumCulled = false;
      o.renderOrder = 3.5;
      this.group.add(o);
      return o;
    });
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
    this.storm += ((this.busy ? 1 : 0) - this.storm) * (1 - Math.exp(-9 * dt));
    for (const a of this.arms) {
      const was = a.at;
      a.at = (a.at + dt * 4.6) % 1;
      if (a.at < was || !this.busy) {
        const [x, y] = SPOTS[a.n++ % SPOTS.length];
        a.hit.set(foe.x + a.side * x, foe.y + 0.2 + y, foe.z - 0.14);
      }
    }
    const [l, r] = this.arms.map((a) => reach(a.at) * this.storm),
      twist = (this.twist.value = (r - l) * TWIST),
      // 構えから前へ倒れ込み、突くたびにもう少し体重を乗せる
      lean = (this.lean.value = 0.12 + (LEAN - 0.12) * this.storm + Math.max(l, r) * 0.06);
    this.arms.forEach((a, i) => {
      bend(a.side, i ? r : l, a.hit, twist, lean);
      for (const [o, from, to] of [
        [a.up, SHO, EL],
        [a.fo, EL, TO],
      ] as const) {
        o.position.copy(from);
        o.quaternion.setFromUnitVectors(FRONT, LINE.copy(to).sub(from).normalize());
      }
    });
    this.echo(dt, foe);
  }
  /** 腕の残像。体の突きと同じ形で、肩と狙いだけを少しずらす。引き戻しは見せない */
  private echo(dt: number, foe: THREE.Vector3) {
    this.flock.forEach((q, i) => {
      const was = q.at;
      q.at = (q.at + dt * (4.2 + (i % 3) * 0.4)) % 1;
      if (q.at < was) {
        q.hit.set(foe.x + q.side * rand(-0.1, 0.42), foe.y + 0.2 + rand(-0.36, 0.4), foe.z - 0.14);
        q.x = rand(-0.04, 0.07);
        q.y = rand(-0.08, 0.08);
      }
      const k = reach(Math.min(0.36, q.at * 0.6)),
        on = Math.max(0, Math.min(1, (q.at - 0.14) / 0.12, (0.72 - q.at) / 0.18)) * this.storm;
      bend(q.side, k, q.hit, -q.side * k * TWIST, this.lean.value, q.x, q.y);
      [SHO, EL].forEach((from, n) => {
        TURN.setFromUnitVectors(
          FRONT,
          LINE.copy(n ? TO : EL)
            .sub(from)
            .normalize(),
        );
        this.ghosts[n].setMatrixAt(i, M4.compose(from, TURN, on > 0.02 ? ONE : NONE));
        this.run[n].setXYZ(i, on, n ? 0.12 : -1, i * 1.7);
      });
    });
    for (const n of [0, 1]) {
      this.ghosts[n].instanceMatrix.needsUpdate = true;
      this.run[n].needsUpdate = true;
    }
  }
}
