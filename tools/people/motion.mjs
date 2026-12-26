// 配布モーション（Quaternius Universal Animation Library = CC0、CMU Graphics Lab Motion Capture Database）を、ゲームの25本の骨へ移して小さくまとめる
// 使い方: node motion.mjs <UAL*.fbx のフォルダ> <CMU の bvh のフォルダ> <出力 .bin>
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
globalThis.window = globalThis;
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'),
  { BVHLoader } = await import('three/examples/jsm/loaders/BVHLoader.js');
const [ual, cmu, out] = process.argv.slice(2),
  FPS = 30,
  LR = ['L', 'R'];
const GB = [
  'hips',
  'spine',
  'torso',
  'neck',
  'head',
  ...LR.flatMap((s) => [`clav${s}`, `arm${s}1`, `arm${s}2`, `hand${s}`, `fing${s}1`, `fing${s}2`]),
  ...LR.flatMap((s) => [`leg${s}1`, `leg${s}2`, `foot${s}`, `toe${s}`]),
];
const UP = { spine: 'hips', torso: 'spine', neck: 'torso', head: 'neck' };
for (const s of LR)
  Object.assign(UP, {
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
const UE = { hips: 'pelvis', spine: 'spine_01', torso: 'spine_03', neck: 'neck_01', head: 'Head' },
  CM = { hips: 'Hips', spine: 'LowerBack', torso: 'Spine1', neck: 'Neck1', head: 'Head' },
  UE_END = {},
  CM_END = {};
for (const [s, u, c] of [
  ['L', 'l', 'Left'],
  ['R', 'r', 'Right'],
]) {
  const E = (k, b, e, m, n) => {
    UE[k] = b;
    if (e) UE_END[k] = e;
    if (m) CM[k] = m;
    if (n) CM_END[k] = n;
  };
  E(`clav${s}`, `clavicle_${u}`, 0, `${c}Shoulder`);
  E(`arm${s}1`, `upperarm_${u}`, `lowerarm_${u}`, `${c}Arm`, `${c}ForeArm`);
  E(`arm${s}2`, `lowerarm_${u}`, `hand_${u}`, `${c}ForeArm`, `${c}Hand`);
  E(`hand${s}`, `hand_${u}`, `middle_01_${u}`, `${c}Hand`);
  E(`fing${s}1`, `middle_01_${u}`, `middle_02_${u}`);
  E(`fing${s}2`, `middle_02_${u}`, `middle_03_${u}`);
  E(`leg${s}1`, `thigh_${u}`, `calf_${u}`, `${c}UpLeg`, `${c}Leg`);
  E(`leg${s}2`, `calf_${u}`, `foot_${u}`, `${c}Leg`, `${c}Foot`);
  E(`foot${s}`, `foot_${u}`, 0, `${c}Foot`);
  E(`toe${s}`, `ball_${u}`, 0, `${c}ToeBase`);
}
// 人物の形は腕を下ろした姿で作ってある（bake.py の R と同じ角度）。T の姿勢からそこまでの回転
const Z = new THREE.Vector3(0, 0, 1),
  I = new THREE.Quaternion(),
  BIND = {},
  DIR = {};
for (const [s, q] of [
  ['L', 1],
  ['R', -1],
]) {
  for (const [n, a] of [
    ['clav', 0.16],
    ['arm1', 1.46],
    ['arm2', 1.53],
    ['hand', 1.53],
    ['fing1', 1.62],
    ['fing2', 1.84],
  ]) {
    const k = n.replace(/^([a-z]+)/, `$1${s}`);
    BIND[k] = new THREE.Quaternion().setFromAxisAngle(Z, -q * a);
    if (n !== 'clav') DIR[k] = new THREE.Vector3(q, 0, 0);
  }
  for (const n of [1, 2]) DIR[`leg${s}${n}`] = new THREE.Vector3(0, -1, 0);
}
/** ひじ・ひざが真っすぐ曲がるように、横へのずれ（free を超えた分）を太もも・上腕のひねりへ移す。手足の位置は変わらない。front は曲がる向き（ひじ 1、ひざ -1） */
const hinge = (a, b, front, free) => {
  const d = new THREE.Vector3(0, -1, 0).applyQuaternion(b),
    k = Math.max(0, Math.min(1, (Math.hypot(d.x, d.z) - 0.12) / 0.25)),
    w = Math.atan2(d.x * front, d.z * front),
    t = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      -(w - Math.max(-free, Math.min(free, w))) * k,
    );
  a.multiply(t.clone().invert());
  b.premultiply(t);
};
/** 手首のひねりの半分を前腕へ分ける。手首だけが絞ったようにねじれるのを防ぐ */
const share = (a, b) => {
  const t = new THREE.Quaternion(0, b.y, 0, b.w).normalize();
  if (t.w < 0) t.set(0, -t.y, 0, -t.w);
  const h = new THREE.Quaternion().slerp(t, 0.5);
  a.multiply(h);
  b.premultiply(h.invert());
};
const clips = {},
  info = [];
/** T の姿勢からの回転の差を、そのままゲームの骨へ移す。ひじ・ひざの曲がる向きとねじれも元の人体のまま残る */
function rig(root, map, end, forward) {
  root.updateMatrixWorld(true);
  const b = {};
  root.traverse((x) => {
    if (x.isBone) b[x.name] ??= x;
  });
  for (const k in map) if (!b[map[k]]) throw new Error('骨がない ' + map[k]);
  const wp = (n) => b[n].getWorldPosition(new THREE.Vector3()),
    wq = (n) => b[n].getWorldQuaternion(new THREE.Quaternion()),
    rest = {},
    face = new THREE.Quaternion().setFromUnitVectors(forward, Z),
    back = face.clone().invert();
  const base = () => {
    root.updateMatrixWorld(true);
    for (const g of GB) {
      if (!map[g]) continue;
      rest[g] = wq(map[g]).invert().multiply(back);
      if (end[g] && DIR[g])
        rest[g].multiply(
          new THREE.Quaternion().setFromUnitVectors(
            DIR[g],
            wp(end[g]).sub(wp(map[g])).normalize().applyQuaternion(face),
          ),
        );
      if (BIND[g]) rest[g].multiply(BIND[g].clone().invert());
    }
    rest.leg = wp(map.legL1).y - wp(map.footL).y;
    rest.y = wp(map.hips).y;
    rest.up = rest.y - Math.min(wp(map.footL).y, wp(map.footR).y);
  };
  const sample = (yaw = I, o = new THREE.Vector3()) => {
    root.updateMatrixWorld(true);
    const W = {},
      q = [],
      s = 1 / rest.leg,
      at = (n) => wp(map[n]).sub(o).multiplyScalar(s).applyQuaternion(face);
    for (const g of GB)
      W[g] = map[g] ? yaw.clone().multiply(face).multiply(wq(map[g])).multiply(rest[g]) : W[UP[g]].clone();
    for (const g of GB) q.push(UP[g] ? W[UP[g]].clone().invert().multiply(W[g]) : W[g]);
    for (const g of ['legL1', 'legR1', 'armL1', 'armR1'])
      hinge(q[GB.indexOf(g)], q[GB.indexOf(g) + 1], g[0] === 'l' ? -1 : 1, g[0] === 'l' ? 0 : 0.8);
    for (const x of LR) share(q[GB.indexOf(`arm${x}2`)], q[GB.indexOf(`hand${x}`)]);
    const p = at('hips');
    return {
      q,
      p: [p.x, p.y - rest.y * s + o.y * s, p.z],
      foot: [at('toeL'), at('toeR')],
      hand: [at('handL'), at('handR')],
    };
  };
  return { base, sample, wp, rest };
}
const put = (name, frames, o = {}) => {
  clips[name] = { frames, ...o };
};
// name: [元の名前, 取り出す範囲(秒), 当たる瞬間を手足の伸びから自動で決めるか]
const USE = {
  stand: 'Idle_Loop',
  talk: 'Idle_Talking_Loop',
  walk: 'Walk_Loop',
  run: 'Jog_Fwd_Loop',
  sprint: 'Sprint_Loop',
  jab: 'Punch_Jab',
  cross: 'Punch_Cross',
  hook: 'Melee_Hook',
  slashA: 'Sword_Regular_A',
  slashB: 'Sword_Regular_B',
  heavy: 'Sword_Attack',
  throw: 'OverhandThrow',
  hitChest: 'Hit_Chest',
  hitHead: 'Hit_Head',
  knock: 'Hit_Knockback',
  getUp: 'LayToIdle',
  roll: 'Roll',
  sit: 'Sitting_Idle_Loop',
  sitTalk: 'Sitting_Talking_Loop',
  combat: 'Sword_Idle',
  spell: 'Spell_Simple_Idle_Loop',
  zombieIdle: 'Zombie_Idle_Loop',
  railCall: 'Idle_Rail_Call',
  pick: 'PickUp_Table',
  drive: 'Driving_Loop',
  sdash: 'Sword_Dash',
  push: 'Push_Loop',
  torch: 'Idle_Torch_Loop',
  combo: 'Sword_Regular_Combo',
  fold: 'Idle_FoldArms_Loop',
  nod: 'Yes',
  refuse: 'Idle_No_Loop',
  call: 'Idle_TalkingPhone_Loop',
  zombie: 'Zombie_Walk_Fwd_Loop',
  zombieHit: 'Zombie_Scratch',
  guard: 'Idle_Shield_Loop',
  dash: 'Shield_Dash',
  dance: 'Dance_Loop',
  interact: 'Interact',
  carry: 'Walk_Carry_Loop',
  shoot: 'Spell_Simple_Shoot',
  slashC: 'Sword_Regular_C',
  hvCombo: 'Sword_Heavy_Combo',
  chop: 'TreeChopping_Loop',
  gun: 'Pistol_Idle_Loop',
  gunAim: 'Pistol_Aim_Neutral',
  gunShot: 'Pistol_Shoot',
  reload: 'Pistol_Reload',
  bash: 'Shield_OneShot',
  block: 'Sword_Block',
  leap: 'NinjaJump_Start',
  land: 'NinjaJump_Land',
};
console.warn = () => {};
for (const f of ['UAL1_Standard', 'UAL2_Standard']) {
  const raw = fs.readFileSync(path.join(ual, f + '.fbx')),
    root = new FBXLoader().parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), ''),
    mix = new THREE.AnimationMixer(root),
    find = (n) => root.animations.find((a) => a.name.split('|').pop() === n),
    at = (c, t) => {
      mix.stopAllAction();
      mix.clipAction(c).play();
      mix.setTime(t);
    };
  const R = rig(root, UE, UE_END, new THREE.Vector3(0, 0, 1));
  at(find('A_TPose'), 0);
  R.base();
  for (const [n, src] of Object.entries(USE)) {
    const c = find(src);
    if (!c) continue;
    const F = [],
      N = Math.max(2, Math.round(c.duration * FPS));
    for (let i = 0; i <= N; i++) {
      at(c, Math.min(c.duration - 1e-4, (i / N) * c.duration));
      F.push(R.sample());
    }
    put(n, F, { dur: c.duration });
  }
}
// 蹴り：足が最も高く前に出た瞬間を中心に切り出し、蹴る向きを正面にそろえる
for (const [n, f, side] of [['kick', '144_05', 1]]) {
  const r = new BVHLoader().parse(fs.readFileSync(path.join(cmu, f + '.bvh'), 'utf8')),
    root = new THREE.Group();
  root.add(r.skeleton.bones[0]);
  const R = rig(root, CM, CM_END, new THREE.Vector3(0, 0, 1)),
    mix = new THREE.AnimationMixer(r.skeleton.bones[0]);
  R.base();
  mix.clipAction(r.clip).play();
  let best = [0, -1, 0],
    low = 1e9;
  const D = r.clip.duration,
    lens = [];
  for (let t = 0.6; t < D - 0.6; t += 1 / 60) {
    mix.setTime(t);
    root.updateMatrixWorld(true);
    for (const s of [0, 1]) {
      const y = R.wp(s ? 'RightFoot' : 'LeftFoot').y - R.wp(s ? 'LeftFoot' : 'RightFoot').y;
      if (s === side && y > best[1]) best = [t, y, s];
      low = Math.min(low, R.wp('LeftFoot').y, R.wp('RightFoot').y);
    }
  }
  R.rest.y = low + R.rest.up;
  mix.setTime(best[0]);
  root.updateMatrixWorld(true);
  const h = R.wp('Hips'),
    k = R.wp(side ? 'RightFoot' : 'LeftFoot').sub(h);
  k.y = 0;
  const yaw = new THREE.Quaternion().setFromUnitVectors(k.normalize(), new THREE.Vector3(0, 0, 1)),
    F = [],
    a = best[0] - 0.42,
    b = best[0] + 0.5,
    N = Math.round((b - a) * FPS);
  for (let i = 0; i <= N; i++) {
    mix.setTime(a + ((b - a) * i) / N);
    F.push(R.sample(yaw, h));
  }
  put(n, F, { dur: b - a, hit: 0.42 });
  info.push([n, D.toFixed(1), best.map((x) => x.toFixed(2)).join()]);
}
// 拳や武器が最も前に出る瞬間を、当たる瞬間とする
for (const n of ['jab', 'cross', 'hook', 'slashA', 'slashB', 'heavy', 'throw', 'zombieHit', 'dash']) {
  const c = clips[n];
  let m = -9,
    at = 0;
  c.frames.forEach((f, i) => {
    const z = Math.max(f.hand[0].z, f.hand[1].z);
    if (z > m) {
      m = z;
      at = i;
    }
  });
  c.hit = (at / (c.frames.length - 1)) * c.dur;
}
// 歩き・走り：地面についた足が後ろへ流れる速さから、1周で進む距離を出す。ph は左足が最も前へ出る時刻
const STRIDE = {};
for (const n of ['walk', 'run', 'sprint', 'zombie', 'carry']) {
  const c = clips[n],
    F = c.frames,
    N = F.length - 1,
    v = [];
  for (let i = 0; i < N; i++)
    for (const s of [0, 1]) {
      const a = F[i].foot[s],
        b = F[i + 1].foot[s],
        low = Math.min(...F.map((f) => f.foot[s].y));
      if (a.y < low + 0.05 && b.y < low + 0.05) v.push(((a.z - b.z) * N) / c.dur);
    }
  v.sort((a, b) => a - b);
  const l = F.slice(0, N).map((f) => f.foot[0].z);
  STRIDE[n] = {
    go: +(v[Math.floor(v.length * 0.6)] * c.dur).toFixed(3),
    ph: +(l.indexOf(Math.max(...l)) / N).toFixed(3),
  };
}
const head = { fps: FPS, clips: {} };
let off = 0;
for (const [n, c] of Object.entries(clips)) {
  head.clips[n] = {
    at: off,
    n: c.frames.length,
    dur: +c.dur.toFixed(3),
    hit: c.hit === undefined ? undefined : +c.hit.toFixed(3),
    ...STRIDE[n],
  };
  off += c.frames.length;
}
let text = JSON.stringify(head);
text += ' '.repeat((4 - (text.length % 4)) % 4);
const buf = Buffer.alloc(4 + text.length + off * (GB.length * 8 + 6));
buf.writeUInt32LE(text.length, 0);
buf.write(text, 4);
let o = 4 + text.length;
for (const c of Object.values(clips))
  c.frames.forEach((f, i) => {
    f.q.forEach((q, k) => {
      const p = i ? c.frames[i - 1].q[k] : new THREE.Quaternion();
      if (p.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      for (const v of [q.x, q.y, q.z, q.w]) o = buf.writeInt16LE(Math.round(v * 32767), o);
    });
    for (const v of f.p) o = buf.writeInt16LE(Math.round(Math.max(-3, Math.min(3, v)) * 10000), o);
  });
fs.writeFileSync(out, buf);
console.log(Math.round(buf.length / 1024), 'KB', off, 'コマ', JSON.stringify(info));
for (const [n, c] of Object.entries(head.clips)) console.log(n, c.dur, c.hit ?? '', c.go ?? '', c.ph ?? '');
