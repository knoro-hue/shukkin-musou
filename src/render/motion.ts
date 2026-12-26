import * as THREE from 'three';
import data from '../motion/clips.bin?inline';
import { STYLES, type MoveDef } from '../config/moves';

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
  LEGS = BONES.flatMap((b, i) => (/^(leg|foot)/.test(b) ? [i] : [])),
  LOWER = BONES.flatMap((b, i) => (/^(leg|foot|toe)/.test(b) ? [i] : []));

export interface Sample {
  q: THREE.Quaternion[];
  root: number[];
}
export const sample = (): Sample => ({ q: BONES.map(() => new THREE.Quaternion()), root: [0, 0, 0] });
type Rot = [number, number, number];
/** ground：planted は低い方の足を必ず床に置く。air は床にめり込んだときだけ持ち上げる。free は触らない */
interface Play {
  /** 腰から下だけ別の動きにする */ legs?: { clip: string; t: number };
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

/** 攻撃の時刻。0.343 が当たる瞬間になるようにそろえる */
export const HIT = 0.343;
const S = Math.sin,
  up = (x: number) => Math.max(0, Math.min(1, x));
const loop =
  (clip: string, rate = 1) =>
  (t: number): Play => ({ clip, t: t * rate, loop: true });
const strike =
  (clip: string, from = 0, after = 0.9) =>
  (t: number): Play => {
    const h = CLIPS[clip].hit ?? 0.3;
    return { clip, t: t < HIT ? from + (h - from) * (t / HIT) : h + (t - HIT) * after, stay: true };
  };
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
  nod: loop('nod'),
  refuse: loop('refuse'),
  interact: once('interact'),
  cheer: loop('dance'),
  sit: seated('sit'),
  sitTalk: seated('sitTalk'),
  sitWork: (t) => ({
    ...seated('sit')(t),
    over: { clip: 'drive', t, bones: ARMS, loop: true },
    add: { head: [0.1 + S(t * 0.7) * 0.05, S(t * 0.5) * 0.08, 0] },
  }),
  // 攻撃。from は振りかぶりを読み始める時刻で、当たるまでに飛ばすコマを減らすために詰めてある
  idle: (t) => ({ clip: 'combat', t, loop: true, over: { clip: 'jab', t: 0, bones: ARMS } }),
  heavy: strike('heavy', 0.2, 1),
  throw: strike('throw', 0.16),
  thrust: strike('dash', 0),
  charge: windup('heavy', 0.2),
  windSwing: windup('heavy', 0.24),
  windThrow: windup('throw', 0.24),
  windRush: windup('sdash', 0.25, 0.7),
  windThrust: windup('dash', 0.02),
  // 武器の構え
  sword: loop('combat'),
  dual: (t) => ({ clip: 'combat', t, loop: true, twin: true }),
  gun: loop('gun'),
  chargeCard: windup('throw', 0.24),
  chargeKick: windup('kickRound', 0.2, 0.6),
  chargeMind: loop('spell', 1.6),
  cast: once('shoot', 1.1),
  chargeRush: windup('sdash', 0.25, 0.7),
  reload: once('reload', 1.6),
  parry: (t) => ({ clip: 'block', t: 0.04 + Math.min(t, 0.4) * 0.9, stay: true }),
  // 被弾・ダウン・回避・投げ
  hurt: once('hitChest'),
  hurt2: once('hitHead'),
  knock: once('knock', 1.5, 0.06, 'air'),
  held: (t) => ({ clip: 'knock', t: 0.25 + S(t * 11) * 0.05, stay: true, ground: 'free' }),
  getUp: once('getUp', 2.1, 0.14, 'air'),
  dizzy: loop('zombieIdle'),
  dodge: (t) => ({ clip: 'roll', t: 0.1 + t * 0.78, stay: true, ground: 'air' }),
  // 回避：後ろへは宙返り、横へは側転。見切ると、弾をかわすように大きくのけぞる
  dodgeBack: (t) => ({ clip: 'kickFlip', t: 0.04 + t * 0.56, stay: true, ground: 'air' }),
  dodgeSide: (t) => ({ clip: 'wheel', t: 0.12 + t * 0.8, stay: true, ground: 'air' }),
  lean: (t) => {
    const k = S(up(t * 2.6) * Math.PI * 0.5) * (1 - up((t - 0.84) / 0.16)),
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
  beckon: loop('railCall'),
  inhale: windup('zombieHit', 0.52),
  shout: loop('spell'),
};
/** 高さも元の動きのまま使う、宙を舞う動き */
const FLOWN = new Set(['kickFlip', 'flipSide', 'kickOver', 'wheel', 'kickFly', 'kickSpin', 'twist', 'kickSweep']);
/** 武器の技。当たる瞬間を HIT にそろえ、その後は after の速さで流す */
const when = ([, from, hit, after]: MoveDef['clip'], t: number) =>
  t < HIT ? from + (hit - from) * (t / HIT) : hit + (t - HIT) * after;
const cut =
  ({ clip, legs, body, kick, flip, hop }: MoveDef) =>
  (t: number): Play => {
    // 撃った瞬間に跳ね上がり、すぐ戻る
    const r = kick && t >= HIT ? kick * Math.exp(-(t - HIT) * 11) : 0;
    if (body)
      return {
        clip: body[0],
        t: when(body, t),
        stay: true,
        flip,
        ground: 'air',
        over: { clip: clip[0], t: when(clip, t), bones: ARMS },
      };
    return {
      clip: clip[0],
      t: when(clip, t),
      stay: true,
      loop: clip[0] === 'chop',
      flip,
      ground: hop || FLOWN.has(clip[0]) ? 'air' : 'planted',
      legs: legs && { clip: legs[0], t: when(legs, t) },
      add: r ? { spine: [-0.16 * r, 0, 0], torso: [-0.2 * r, 0, 0], head: [0.2 * r, 0, 0] } : undefined,
    };
  };
for (const [s, d] of Object.entries(STYLES)) for (const [k, m] of Object.entries(d.moves)) MAP[`${s}.${k}`] = cut(m);
export const MOVES = Object.keys(MAP);
/** 足を運ぶ動き。位相は実際に動いた距離から決めるので、足が滑らない */
export const MOVING = new Set(['walk', 'run', 'rush', 'zombie', 'carry', 'phone', 'leave']);

function read(clip: string, t: number, looped: boolean, out: Sample, bones?: number[]) {
  const c = CLIPS[clip];
  let f = (t / c.dur) * (c.n - 1);
  f = looped ? ((f % (c.n - 1)) + (c.n - 1)) % (c.n - 1) : Math.max(0, Math.min(c.n - 1.001, f));
  const i = Math.floor(f),
    k = f - i,
    x = (c.at + i) * ROW,
    y = x + ROW;
  const bone = (b: number) => {
    const o = b * 4;
    out.q[b]
      .set(D[x + o], D[x + o + 1], D[x + o + 2], D[x + o + 3])
      .normalize()
      .slerp(a.set(D[y + o], D[y + o + 1], D[y + o + 2], D[y + o + 3]).normalize(), k);
  };
  if (bones) {
    bones.forEach(bone);
    return out;
  }
  for (let b = 0; b < NB; b++) bone(b);
  for (const [b, f] of FIT) out.q[b].premultiply(f);
  if (CALM.has(clip)) for (const b of LEGS) out.q[b].slerp(ID, 0.5);
  const o = NB * 4;
  for (let j = 0; j < 3; j++) out.root[j] = (D[x + o + j] * (1 - k) + D[y + o + j] * k) / 10000;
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
export function motion(name: string, t: number, out: Sample): NonNullable<Play['ground']> {
  const p = (MAP[name] ?? MAP.stand)(t);
  read(p.clip, p.t, !!p.loop, out);
  if (p.stay) {
    out.root[0] *= 0.3;
    out.root[2] = Math.tanh(out.root[2] * 3) / 3;
  }
  if (p.seat) {
    out.root[0] = 0;
    out.root[2] = -0.04;
  }
  if (p.legs) lower(out, p.legs.clip, p.legs.t);
  if (p.flip) mirror(out);
  if (p.twin) mirror(out, ARM_L);
  if (p.over) read(p.over.clip, p.over.t, !!p.over.loop, out, p.over.bones);
  if (p.add) add(out, p.add);
  return p.ground ?? 'planted';
}

const S2 = sample(),
  HIP = id('hips'),
  SPINE = id('spine'),
  inv = new THREE.Quaternion();
/** 腰と脚を別の動きから取る。上半身の向きは、腰が変わった分だけ背骨で戻す */
function lower(out: Sample, clip: string, t: number) {
  const L = read(clip, t, false, S2);
  inv.copy(L.q[HIP]).invert().multiply(out.q[HIP]);
  out.q[SPINE].premultiply(inv);
  out.q[HIP].copy(L.q[HIP]);
  for (const b of LOWER) out.q[b].copy(L.q[b]);
  out.root[1] = L.root[1];
  out.root[2] = Math.tanh(L.root[2] * 3) / 3;
}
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
