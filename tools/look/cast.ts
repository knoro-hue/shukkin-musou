import * as THREE from 'three';
import { GLOSS } from '../../src/render/materials';
import { bossModel } from '../../src/render/models';
import { loadPeople } from '../../src/render/people';
import { ARM_OF } from '../../src/config/foearms';
import { KITS } from '../../src/config/bossarts';
import { FoeArm } from '../../src/render/foearm';
import { LOOKS } from '../../src/story/cast';
import { Avatar, parseVrm } from '../../src/render/vrm';
import { enemyModel } from '../../src/render/models';

/** 敵と街の人を横に並べて確かめるページ。/tools/look/cast.html?who=M,C,G,kawabe&face=1 */
const q = new URLSearchParams(location.search),
  up = +(q.get('up') ?? 0),
  list = (q.get('who') ?? 'M,C,G').split(','),
  W = +(q.get('w') ?? 300),
  H = q.has('face') ? 300 : 620;
await loadPeople();
GLOSS.value.setScalar(0.7);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W * list.length, H);
r.setScissorTest(true);
document.body.style.margin = '0';
document.body.append(r.domElement);
const s = new THREE.Scene(),
  sun = new THREE.DirectionalLight(0xfff4e8, 2.2),
  cam = new THREE.PerspectiveCamera(20, W / H, 0.1, 50);
s.background = new THREE.Color(0x6f88a0);
sun.position.set(-2, 4, 5);
s.add(sun, new THREE.HemisphereLight(0xffffff, 0x9090a8, 2));
for (const [i, id] of list.entries()) {
  // 見た目@モデル で、首から上か（suit）、全身（own）を、public/foes のモデルに替える。色は :髪:目
  const [look, over] = id.split('@'),
    m =
      look === 'phone'
        ? enemyModel('phone')
        : look.length === 1
          ? bossModel(look as 'M')
          : LOOKS[look as keyof typeof LOOKS]();
  s.add(m.group);
  let body: Avatar | null = null;
  if (over) {
    const [file, part, hair, eye] = over.split(':');
    body = new Avatar(
      await parseVrm(await (await fetch(`/foes/${file}.bin`)).arrayBuffer(), part === 'suit' ? 'head' : 'all', file),
    );
    m.cover(null, true);
    body.turn('armed');
    body.paint({ hair: hair ? `#${hair}` : '', eye: eye ? `#${eye}` : '', coat: '', pants: '' });
    body.wear(m);
  }
  const arm = q.has('arm') ? new FoeArm(ARM_OF[look], m, s, KITS[look]?.el.a) : null;
  for (let k = 0; k < 30; k++) {
    m.pose(q.get('pose') ?? (arm ? 'great' : 'stand'), q.has('t') ? +q.get('t')! : k / 60, 999);
    m.update(1 / 60);
    s.updateMatrixWorld(true);
  }
  const h = m.height;
  m.group.rotation.y = +(q.get('turn') ?? -0.3);
  cam.position.set(0, q.has('face') ? h * 0.9 : h * (0.56 + up), q.has('face') ? 1.75 : +(q.get('dist') ?? 6.1));
  cam.lookAt(0, q.has('face') ? h * 0.89 : h * (0.5 + up), 0);
  r.setViewport(i * W, 0, W, H);
  r.setScissor(i * W, 0, W, H);
  r.render(s, cam);
  arm?.dispose();
  body?.wear(null);
  s.remove(m.group);
}
document.title = 'done';
