import * as THREE from 'three';
import { AVATARS, type AvatarId } from '../../src/config/avatars';
import type { HairId } from '../../src/config/hairs';
import { readCode } from '../../src/config/wear';
import { GLOSS } from '../../src/render/materials';
import { heroModel, suitName } from '../../src/render/models';
import { loadLook, loadPeople } from '../../src/render/people';
import { unseal } from '../../src/render/vault';
import { Avatar, parseVrm } from '../../src/render/vrm';

/**
 * 服の確認ページ。着せたキャラを、服ごとに前・斜め・横・後ろから並べて見る。
 * `npm run dev` のあと /tools/look/wear.html?who=shino&wear=rider,leather を開く。
 * zoom=2.7 で上半身、1.8 で胸もとに寄る（カメラの距離）。base で下に着る一式、views で向き（度）を替える
 */
const q = new URLSearchParams(location.search),
  who = (q.get('who') ?? 'hero') as AvatarId,
  ids = (q.get('wear') ?? 'rider').split(','),
  views = (q.get('views') ?? '0,35,90,180').split(',').map(Number),
  base = q.get('base') ?? 'suit',
  W = +(q.get('w') ?? 260),
  H = +(q.get('h') ?? 420),
  zoom = +(q.get('zoom') ?? 0),
  { cut } = AVATARS[who];
// ツヤは、ゲームの「標準」の強さで見る
GLOSS.value.setScalar(+(q.get('gloss') ?? 0.6));
await loadPeople();
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W * views.length, H * ids.length);
document.body.append(r.domElement);
r.setScissorTest(true);
const s = new THREE.Scene();
s.background = new THREE.Color(0x5d7f99);
s.add(new THREE.HemisphereLight(0xffffff, 0x9090a0, 2));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(2, 5, 6);
s.add(sun);
const cam = new THREE.PerspectiveCamera(20, W / H, 0.1, 50),
  body = new Avatar(await parseVrm(
      await unseal(await (await fetch(`/models/${who}.bin`)).arrayBuffer()),
      q.has('own') ? 'all' : 'head',
      who,
      (q.get('hair') ?? 'long') as HairId,
    ));
for (const [row, id] of ids.entries()) {
  // 「+」を含めば着せ替えの鍵そのもの、一式の名前なら一式だけ
  const code = id.includes('+') ? id : id.startsWith('=') ? id.slice(1) : `${base}+${id}`;
  await loadLook(suitName(cut, code));
  const m = heroModel(cut, code);
  s.add(m.group);
  body.wear(m);
  body.deck(readCode(code).on);
  m.pose(q.get('pose') ?? 'stand', +(q.get('at') ?? 0.2), 999);
  for (let i = 0; i < 20; i++) m.update(1 / 60);
  // go=速さ（m/秒）で進ませ、コマごとに時間を送る。step はコマの間（秒）
  const go = +(q.get('go') ?? 0),
    step = +(q.get('step') ?? 0),
    pose = q.get('pose') ?? 'stand';
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      m.group.position.z += go / 60;
      m.pose(pose, 0, 20);
      m.update(1 / 60);
    }
  };
  if (go) run(90);
  for (const [i, v] of views.entries()) {
    if (go && step) run(Math.round(step * 60));
    else if (step) {
      m.pose(pose, +(q.get('at') ?? 0.2) + step * i, 999);
      for (let k = 0; k < 6; k++) m.update(1 / 60);
    }
    const z = m.group.position.z;
    const a = (v * Math.PI) / 180,
      d = zoom || 5.6,
      y = +(q.get('y') ?? (zoom ? 1.32 : 0.98));
    cam.position.set(Math.sin(a) * d, y + 0.05, z + Math.cos(a) * d);
    cam.lookAt(0, y, z);
    r.setViewport(i * W, H * (ids.length - 1 - row), W, H);
    r.setScissor(i * W, H * (ids.length - 1 - row), W, H);
    r.render(s, cam);
  }
  body.wear(null);
  s.remove(m.group);
}
document.title = 'done';
