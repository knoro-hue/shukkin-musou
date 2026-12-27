import * as THREE from 'three';
import data from '../motion/clips.bin?inline';
import { bladeOf, type SwingRef } from '../config/swings';

/**
 * 配布モーションの再生。tools/people/motion.mjs で25本の骨へ移したものを読む。
 * 元データ：Quaternius Universal Animation Library（CC0）と CMU Graphics Lab Motion Capture Database
 */
interface Clip {
  at: number;
  n: number;
  dur: number;
  hit?: number;
  /** 1周で進む距離（脚の長さ=1） */ go?: number;
  /** 左足が最も前に出る位相 */ ph?: number;
}
const raw = atob(data.slice(data.indexOf(',') + 1)),
  u8 = new Uint8Array(raw.length);
for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
const size = new DataView(u8.buffer).getUint32(0, true),
  CLIPS = (JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + size))) as { clips: Record<string, Clip> }).clips,
  D = new Int16Array(u8.buffer, 4 + size);
const SIDE = ['L', 'R'];
/** 骨の並び。src/people の人物、clips.bin と同じ順 */
export const BONES = [
  'hips',
  'spine',
  'torso',
  'neck',
  'head',
  ...SIDE.flatMap((s) => [`clav${s}`, `arm${s}1`, `arm${s}2`, `hand${s}`, `fing${s}1`, `fing${s}2`]),
  ...SIDE.flatMap((s) => [`leg${s}1`, `leg${s}2`, `foot${s}`, `toe${s}`]),
];
export const PARENT: Record<string, string | undefined> = {
  spine: 'hips',
  torso: 'spine',
  neck: 'torso',
  head: 'neck',
};
for (const s of SIDE)
  Object.assign(PARENT, {
    [`clav${s}`]: 'torso',
    [`arm${s}1`]: `clav${s}`,
    [`arm${s}2`]: `arm${s}1`,
    [`hand${s}`]: `arm${s}2`,
    [`fing${s}1`]: `hand${s}`,
    [`fing${s}2`]: `fing${s}1`,
    [`leg${s}1`]: 'hips',
    [`leg${s}2`]: `leg${s}1`,
    [`foot${s}`]: `leg${s}2`,
    [`toe${s}`]: `foot${s}`,
  });
const NB = BONES.length,
  ROW = NB * 4 + 3,
  a = new THREE.Quaternion(),
  e = new THREE.Euler(),
  id = (n: string) => BONES.indexOf(n);
const arm = (s: string) =>
  ['clav', 'arm', 'hand', 'fing'].flatMap((n) => BONES.flatMap((b, i) => (b.startsWith(n + s) ? [i] : [])));
const ARM_L = arm('L'),
  ARM_R = arm('R'),
  ARMS = [...ARM_L, ...ARM_R];

/** 元の人体と骨格が違うぶんの補正。うつむきを直し、腰幅の狭い人物でも脚が交差しないよう少し開く */
const turn = (x: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z)),
  FIT: [number, THREE.Quaternion][] = [
    [id('neck'), turn(-0.04, 0)],
    [id('head'), turn(-0.09, 0)],
    [id('legL1'), turn(0, 0.05)],
    [id('legR1'), turn(0, -0.05)],
    [id('footL'), turn(0, -0.05)],
    [id('footR'), turn(0, 0.05)],
  ];
/** 立ち姿は元の動きだと足を前後に大きく開くので、ふだんの立ち方まで寄せる */
const CALM = new Set(['stand', 'talk', 'fold', 'call', 'nod', 'refuse']),
  ID = new THREE.Quaternion(),
  LEGS = BONES.flatMap((b, i) => (/^(leg|foot)/.test(b) ? [i] : []));

export interface Sample {
  q: THREE.Quaternion[];
  root: number[];
}
export const sample = (): Sample => ({ q: BONES.map(() => new THREE.Quaternion()), root: [0, 0, 0] });
type Rot = [number, number, number];
/** ground：planted は低い方の足を必ず床に置く。air は床にめり込んだときだけ持ち上げる。free は触らない */
interface Play {
  clip: string;
  t: number;
  loop?: boolean;
  /** 左右を入れ替える */ flip?: boolean;
  /** 左腕も右腕と対称に構える */ twin?: boolean;
  /** 腰を立ち位置の真上に置く（椅子の中心に座る） */ seat?: boolean;
  /** 腰の横ずれを抑える */ stay?: boolean;
  ground?: 'planted' | 'air' | 'free';
  /** 一部の骨だけ別の動きを重ねる */ over?: { clip: string; t: number; bones: number[]; loop?: boolean };
  /** 元の動きに少しだけ足す回転 */ add?: Record<string, Rot>;
}

const S = Math.sin,
  up = (x: number) => Math.max(0, Math.min(1, x));
const loop =
  (clip: string, rate = 1) =>
  (t: number): Play => ({ clip, t: t * rate, loop: true });
/** 振りかぶったところで、息をためるように少し揺れて待つ */
const windup =
  (clip: string, at: number, rate = 0.9) =>
  (t: number): Play => ({ clip, t: at * (1 - Math.exp((-t * rate * 2.2) / at)) + S(t * 9) * 0.008, stay: true });
const once =
  (clip: string, rate = 1, from = 0, ground: Play['ground'] = 'planted') =>
  (t: number): Play => ({ clip, t: from + t * rate, stay: true, ground });

const seated =
  (clip: string) =>
  (t: number): Play => ({ clip, t, loop: true, seat: true, ground: 'planted' });
const MAP: Record<string, (t: number) => Play> = {
  // ふだん
  stand: loop('stand'),
  talk: loop('talk'),
  bossStand: loop('fold'),
  fold: loop('fold'),
  call: loop('call'),
  refuse: loop('refuse'),
  cheer: loop('dance'),
  sit: seated('sit'),
  sitTalk: seated('sitTalk'),
  sitWork: (t) => ({
    ...seated('sit')(t),
    over: { clip: 'drive', t, bones: ARMS, loop: true },
    add: { head: [0.1 + S(t * 0.7) * 0.05, S(t * 0.5) * 0.08, 0] },
  }),
  // 攻撃と、その構え
  idle: (t) => ({ clip: 'combat', t, loop: true, over: { clip: 'jab', t: 0, bones: ARMS } }),
  charge: windup('heavy', 0.2),
  windRush: windup('sdash', 0.25, 0.7),
  // 武器の構え
  sword: loop('combat'),
  dual: (t) => ({ clip: 'combat', t, loop: true, twin: true }),
  gun: loop('gun'),
  chargeCard: windup('throw', 0.24),
  cast: once('shoot', 1.1),
  chargeRush: windup('sdash', 0.25, 0.7),
  reload: once('reload', 1.6),
  parry: (t) => ({ clip: 'block', t: 0.04 + Math.min(t, 0.4) * 0.9, stay: true }),
  // 被弾・ダウン・回避・投げ
  hurt: once('hitChest'),
  hurt2: once('hitHead'),
  knock: once('knock', 1.5, 0.06, 'air'),
  getUp: once('getUp', 2.1, 0.14, 'air'),
  dizzy: loop('zombieIdle'),
  // 回避：宙返り、側転、身を沈める。見切ると、弾をかわすように大きくのけぞる
  dodgeBack: once('kickFlip', 1, 0.02, 'air'),
  dodgeSide: once('wheel', 1.15, 0.06, 'air'),
  duck: once('duck', 1.25, 0.18),
  hop: once('hop', 1.2, 0.12, 'air'),
  lean: (t) => {
    const k = S(up(t * 4.2) * Math.PI * 0.5) * (1 - up((t - 0.62) / 0.3)),
      w = S(t * 14) * 0.1 * k;
    return {
      clip: 'stand',
      t: 0,
      stay: true,
      ground: 'planted',
      add: {
        hips: [-1.12 * k, 0, 0],
        spine: [-0.16 * k, 0, 0],
        torso: [-0.2 * k, 0, 0],
        head: [0.3 * k, 0, 0],
        legL1: [0.35 * k, 0, 0.16 * k],
        legR1: [0.35 * k, 0, -0.16 * k],
        legL2: [1.05 * k, 0, 0],
        legR2: [1.05 * k, 0, 0],
        armL1: [0.5 * k + w, 0, 1.25 * k],
        armR1: [0.5 * k - w, 0, -1.25 * k],
      },
    };
  },
  grab: (t) => ({ clip: 'push', t: 0.1 + t * 0.2, stay: true }),
  lift: (t) => ({ clip: 'heavy', t: 0.24 + S(t * 9) * 0.01, stay: true }),
  // 必殺と幹部
  card: once('interact', 1, 0.62),
  cards: once('combo', 1.35, 0.3),
  shieldUp: loop('guard'),
  point: once('shoot'),
  inhale: windup('zombieHit', 0.52),
  shout: loop('spell'),
};
/**
 * 技のひと振り。名前は「swing:」＋ swings.ts の指定で、t は当たる瞬間を 0 とした素材の秒。
 * 引きつけから振り抜きまで、元の速さの流れを変えずに読む
 */
/** 引きつけでためて、当たる瞬間へ一気に加速する。振り抜きは速く出て、最後に決めの形で残る */
const snap = (t: number, pre: number) =>
  t < 0 ? (t < -pre ? t : -pre * (-t / pre) ** 0.98) : t < 0.5 ? 0.5 * (1 - (1 - t / 0.5) ** 1.06) : t;
/** 胴のひねりを元の動きより大きくして、絵の決めポーズに近づける */
const COIL = ['hips', 'spine', 'torso'].map(id),
  coil = (out: Sample, more = 0) => {
    for (const i of COIL) {
      const q = out.q[i];
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      const n = Math.hypot(q.x, q.y, q.z),
        half = Math.atan2(n, q.w) * (1.1 + more);
      if (n > 1e-5 && half < 1.4) {
        const k = S(half) / n;
        q.set(q.x * k, q.y * k, q.z * k, Math.cos(half));
      }
    }
  };
/** 大技のための姿勢。どれも 0〜1 */
export interface Brace {
  /** 腰を落として、体を深くひねる */ low: number;
  /** 宙で足をたたむ */ tuck: number;
}
const brace = (out: Sample, { low, tuck }: Brace) => {
  const a = low * 0.42,
    b = tuck;
  add(out, {
    spine: [0.12 * low - 0.1 * b, 0, 0],
    legL1: [-a - 0.95 * b, 0, 0.1 * low],
    legR1: [-a - 0.1 * b, 0, -0.1 * low],
    legL2: [a * 2 + 1.35 * b, 0, 0],
    legR2: [a * 2 + 1.05 * b, 0, 0],
    footL: [-a + 0.3 * b, 0, 0],
    footR: [-a + 0.4 * b, 0, 0],
  });
};
const swing = (ref: SwingRef): ((t: number) => Play) => {
  const { s, flip, arms } = bladeOf(ref);
  return (raw) => {
    const t = s.shot ? raw : snap(raw, s.pre);
    // 撃った瞬間に跳ね上がり、すぐ戻る
    const gun = (arms ?? s).clip === 'gunShot',
      r = gun && t >= 0 ? 1.2 * Math.exp(-t * 9) : 0;
    return {
      clip: s.clip,
      t: s.hit + t,
      stay: true,
      flip,
      ground: s.air ? 'air' : 'planted',
      over: arms ? { clip: arms.clip, t: arms.hit + t * (arms.rate / s.rate), bones: ARMS } : undefined,
      add: r ? { spine: [-0.16 * r, 0, 0], torso: [-0.2 * r, 0, 0], head: [0.2 * r, 0, 0] } : undefined,
    };
  };
};
const made = new Map<string, (t: number) => Play>();
const find = (name: string) => {
  if (!name.startsWith('swing:')) return MAP[name] ?? MAP.stand;
  let f = made.get(name);
  if (!f) made.set(name, (f = swing(name.slice(6) as SwingRef)));
  return f;
};
/** ひと振りの間に進む割合。at から当たる瞬間までの、元の動きの進み方をそのまま使う */
export function stride(ref: SwingRef, raw: number, pre: number): number {
  const t = snap(raw, bladeOf(ref).s.pre);
  const c = CLIPS[bladeOf(ref).s.clip],
    hit = bladeOf(ref).s.hit,
    z = (q: number) => read1(c, hit + q),
    a = z(-pre),
    all = z(0) - a,
    k = up((t + pre) / pre);
  return all > 0.35 ? up((z(Math.min(0, t)) - a) / all) : k * k * (3 - 2 * k);
}
const read1 = (c: Clip, t: number) => {
  const f = Math.max(0, Math.min(c.n - 1.001, (t / c.dur) * (c.n - 1))),
    i = Math.floor(f),
    at = (j: number) => D[(c.at + j) * ROW + NB * 4 + 2];
  return (at(i) + (at(i + 1) - at(i)) * (f - i)) / 10000;
};
export const MOVES = Object.keys(MAP);
/** 足を運ぶ動き。位相は実際に動いた距離から決めるので、足が滑らない */
export const MOVING = new Set(['walk', 'run', 'rush', 'zombie', 'carry', 'phone', 'leave']);

/**
 * 素材を読む。前後4コマを通る曲線でつなぐので、毎秒30コマの素材でも、コマの切れ目で速さが折れない
 */
function read(clip: string, t: number, looped: boolean, out: Sample, bones?: number[]) {
  const c = CLIPS[clip],
    last = c.n - 1;
  let f = (t / c.dur) * last;
  f = looped ? ((f % last) + last) % last : Math.max(0, Math.min(last - 0.001, f));
  const i = Math.floor(f),
    k = f - i,
    k2 = k * k,
    k3 = k2 * k,
    // 4コマそれぞれの重み（中央の2コマを必ず通る）
    w = [-0.5 * k3 + k2 - 0.5 * k, 1.5 * k3 - 2.5 * k2 + 1, -1.5 * k3 + 2 * k2 + 0.5 * k, 0.5 * k3 - 0.5 * k2],
    row = (j: number) => (c.at + (looped ? (j + last) % last : Math.max(0, Math.min(last, j)))) * ROW,
    R = [row(i - 1), row(i), row(i + 1), row(i + 2)];
  const bone = (b: number) => {
    const o = b * 4,
      m = R[1] + o;
    let x = 0,
      y = 0,
      z = 0,
      v = 0;
    for (let j = 0; j < 4; j++) {
      const p = R[j] + o,
        // 同じ向きを表す2通りの値のうち、近い方にそろえる
        g = D[p] * D[m] + D[p + 1] * D[m + 1] + D[p + 2] * D[m + 2] + D[p + 3] * D[m + 3] < 0 ? -w[j] : w[j];
      x += D[p] * g;
      y += D[p + 1] * g;
      z += D[p + 2] * g;
      v += D[p + 3] * g;
    }
    out.q[b].set(x, y, z, v).normalize();
  };
  if (bones) {
    bones.forEach(bone);
    return out;
  }
  for (let b = 0; b < NB; b++) bone(b);
  for (const [b, f] of FIT) out.q[b].premultiply(f);
  if (CALM.has(clip)) for (const b of LEGS) out.q[b].slerp(ID, 0.5);
  const o = NB * 4;
  for (let j = 0; j < 3; j++) {
    let v = 0;
    for (let q = 0; q < 4; q++) v += D[R[q] + o + j] * w[q];
    out.root[j] = v / 10000;
  }
  return out;
}
/** 左右の入れ替え。BONES は L と R が同じ並びなので番号で対になる */
const PAIR = BONES.map((b) =>
    /L\d?$/.test(b) ? id(b.replace(/L(\d?)$/, 'R$1')) : /R\d?$/.test(b) ? id(b.replace(/R(\d?)$/, 'L$1')) : id(b),
  ),
  SW = BONES.map(() => new THREE.Quaternion());
const mirror = (out: Sample, only?: number[]) => {
  BONES.forEach((_, i) => SW[i].copy(out.q[PAIR[i]]));
  for (const i of only ?? BONES.keys()) out.q[i].set(SW[i].x, -SW[i].y, -SW[i].z, SW[i].w);
  if (!only) out.root[0] *= -1;
};
const add = (out: Sample, r: Record<string, Rot>) => {
  for (const n in r) out.q[id(n)].multiply(a.setFromEuler(e.set(...r[n])));
};
export function mix(out: Sample, b: Sample, k: number) {
  if (k <= 0) return out;
  for (let i = 0; i < NB; i++) out.q[i].slerp(b.q[i], k);
  for (let j = 0; j < 3; j++) out.root[j] += (b.root[j] - out.root[j]) * k;
  return out;
}

/** 名前と時刻の姿勢を out に書く。返り値は床の扱い */
export function motion(name: string, t: number, out: Sample, more?: Brace): NonNullable<Play['ground']> {
  const p = find(name)(t);
  read(p.clip, p.t, !!p.loop, out);
  if (p.stay) {
    out.root[0] *= 0.3;
    out.root[2] = Math.tanh(out.root[2] * 3) / 3;
  }
  if (p.seat) {
    out.root[0] = 0;
    out.root[2] = -0.04;
  }
  if (name.startsWith('swing:')) coil(out, more ? more.low * 0.16 : 0);
  if (p.flip) mirror(out);
  if (p.twin) mirror(out, ARM_L);
  if (p.over) read(p.over.clip, p.over.t, !!p.over.loop, out, p.over.bones);
  if (p.add) add(out, p.add);
  if (more && (more.low || more.tuck)) brace(out, more);
  return p.ground ?? 'planted';
}

const S2 = sample();
const at = (clip: string, ph: number) => ((((ph + CLIPS[clip].ph!) % 1) + 1) % 1) * CLIPS[clip].dur,
  ramp = (x: number, lo: number, hi: number) => {
    const k = up((x - lo) / (hi - lo));
    return k * k * (3 - 2 * k);
  };
/**
 * 速さ（脚の長さ/秒）ごとの、1秒に何周ぶん足を運ぶか。人は速く走るほど、歩幅だけでなく足の回転も上げる。
 * 元の動きの歩幅のままだと、走りが1秒に2歩しかなく、進む距離に足が追いつかないように見える
 */
const CADENCE: [number, number][] = [
  [1.18, 0.75],
  [2.2, 1.12],
  [3.5, 1.4],
  [6.5, 1.62],
  [9, 1.82],
  [13, 2.05],
];
const cadence = (v: number) => {
  const i = CADENCE.findIndex(([q]) => v < q),
    [a0, b0] = CADENCE[i < 0 ? CADENCE.length - 2 : Math.max(0, i - 1)],
    [a1, b1] = CADENCE[i < 0 ? CADENCE.length - 1 : Math.max(1, i)];
  return b0 + (b1 - b0) * up((v - a0) / (a1 - a0));
};
const THIGH = [id('legL1'), id('legR1')],
  MID: THREE.Quaternion[] = [];
/** 走りの、太ももの平均の向き */
const middle = () => {
  if (!MID.length) {
    const s = sample();
    for (let i = 0; i < 24; i++) {
      read('run', (i / 24) * CLIPS.run.dur, true, s);
      THIGH.forEach((b, k) => (MID[k] ? MID[k].slerp(s.q[b], 1 / (i + 1)) : MID.push(s.q[b].clone())));
    }
  }
  return MID;
};
const pace = (clip: string) => CLIPS[clip].go! / CLIPS[clip].dur;
/** 速さ（脚の長さ/秒）に合わせて歩き・走りを混ぜる。返り値は1周で進む距離（脚の長さ=1） */
export function gait(name: string, ph: number, v: number, t: number, out: Sample): number {
  const slow = name === 'zombie' ? 'zombie' : name === 'carry' ? 'carry' : 'walk',
    calm = name === 'phone' || name === 'zombie';
  const r = calm ? 0 : ramp(v, pace('walk') * 1.35, pace('run') * 0.62),
    s = calm ? 0 : ramp(v, pace('run') * 1.05, pace('sprint'));
  let go = CLIPS[slow].go!;
  read(slow, at(slow, ph), true, out);
  if (r > 0) {
    mix(out, read('run', at('run', ph), true, S2), r);
    go += (CLIPS.run.go! - go) * r;
  }
  if (s > 0) {
    mix(out, read('sprint', at('sprint', ph), true, S2), s);
    go += (CLIPS.sprint.go! - go) * s;
  }
  if (r > 0) {
    // 足の回転を上げたぶん歩幅を縮め、床についた足が後ろへ流れる速さを、進む速さに近づける
    const want = Math.min(go, v / cadence(v)),
      k = (1 - want / go) * 0.6;
    middle().forEach((q, i) => out.q[THIGH[i]].slerp(q, k));
    go = want;
  }
  if (name === 'phone') read('torch', t, true, out, ARM_L);
  if (name === 'leave') read('railCall', t * 1.4, true, out, ARM_R);
  const still = 1 - ramp(v, 0.05, 0.7);
  if (still > 0) mix(out, read(slow === 'zombie' ? 'zombieIdle' : 'stand', t, true, S2), still);
  return go;
}
/** 確認用：元の動きをそのまま読む */
export const clip = (name: string, t: number, out: Sample) => read(name, t, false, out);
export const CLIP_INFO = CLIPS;
