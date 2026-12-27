import * as THREE from 'three';
import { CLIP_INFO, clip, sample } from '../../src/render/motion';
import { weaponGeometry } from '../../src/render/arsenal';
import { bossModel, enemyModel, heroModel } from '../../src/render/models';
import { loadLook, loadPeople } from '../../src/render/people';
import type { CharModel } from '../../src/render/rig';

/**
 * 動きの確認ページ。動きを時刻順のコマに並べて、姿勢の崩れを目で見る。
 * `npm run dev` のあと /tools/look/?names=run,jabR&view=side を開く。clip=1 で配布モーションをそのまま表示
 */
const q = new URLSearchParams(location.search),
  names = (q.get('names') ?? 'stand,walk,run').split(','),
  cols = +(q.get('cols') ?? 8),
  W = +(q.get('w') ?? 150),
  H = +(q.get('h') ?? 190),
  raw = q.has('clip'),
  who = q.get('who') ?? 'hero',
  len = +(q.get('len') ?? 0),
  from = +(q.get('from') ?? 0);
await loadPeople();
await loadLook('taira-suit');
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W * cols, H * names.length);
document.body.append(r.domElement);
r.setScissorTest(true);
const s = new THREE.Scene();
s.background = new THREE.Color(0xa9b8c6);
s.add(new THREE.HemisphereLight(0xffffff, 0x9090a0, 2));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(3, 6, 5);
s.add(sun);
s.add(new THREE.GridHelper(8, 16, 0x556677, 0x8899aa));
const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 50),
  view = q.get('view') ?? 'side',
  a = view === 'side' ? 1.35 : view === 'front' ? 0.25 : view === 'back' ? 2.8 : +view,
  dist = +(q.get('dist') ?? 5);
const LOOP: Record<string, number> = { walk: 1.4, run: 6.2, rush: 9, zombie: 1.3, phone: 1.3, leave: 1.5, carry: 1 },
  out = sample();
names.forEach((n, row) => {
  const m: CharModel =
    who === 'hero' ? heroModel('taira') : who.length === 1 ? bossModel(who as 'M') : enemyModel(who as 'tout');
  s.add(m.group);
  const wp = q.get('weapon');
  if (wp) {
    const w = new THREE.Mesh(weaponGeometry(wp as 'umbrella'), new THREE.MeshToonMaterial({ vertexColors: true }));
    w.position.set(0.01, -0.07, 0.02);
    w.rotation.x = Math.PI / 2 + +(q.get('tilt') ?? 0.4);
    m.bone.handR.add(w);
  }
  const v = LOOP[n];
  m.group.position.set(0, 0, 0);
  m.pose(raw ? 'stand' : n, 0, 999);
  m.update(0.001);
  if (v && !raw)
    for (let i = 0; i < 90; i++) {
      m.pose(n, 0, 20);
      m.group.position.z += v / 60;
      m.update(1 / 60);
    }
  for (let i = 0; i < cols; i++) {
    const total = len || (raw ? CLIP_INFO[n].dur : 1),
      t = from + (total * i) / (cols - (raw ? 1 : 0));
    if (raw) {
      clip(n, t, out);
      m.bones.forEach((b, k) => b.quaternion.copy(out.q[k]));
      const l = m as unknown as { leg: number; rest: THREE.Vector3[] };
      m.bones[0].position.set(out.root[0] * l.leg, l.rest[0].y + out.root[1] * l.leg, out.root[2] * l.leg);
    } else if (v)
      for (let k = 0; k < 5; k++) {
        m.group.position.z += v / 60;
        m.pose(n, 0, 20);
        m.update(1 / 60);
      }
    else {
      m.pose(n, t, 999);
      m.update(1 / 60);
    }
    const g = m.group.position;
    cam.position.set(g.x + Math.sin(a) * dist, 1.3, g.z + Math.cos(a) * dist);
    cam.lookAt(g.x, 0.95, g.z);
    const y = H * (names.length - 1 - row);
    r.setViewport(i * W, y, W, H);
    r.setScissor(i * W, y, W, H);
    r.render(s, cam);
  }
  m.dispose();
});
document.title = 'done';
