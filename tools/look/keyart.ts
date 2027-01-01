import * as THREE from 'three';
import { VICTORY } from '../../src/config/stance';
import type { WeaponId } from '../../src/config/weapons';
import { crossArms } from '../../src/render/crossarm';
import { bookHalf, weaponGeometry } from '../../src/render/arsenal';
import { GLOSS, metalMaterial } from '../../src/render/materials';
import { heroModel, suitName } from '../../src/render/models';
import { loadLook, loadPeople } from '../../src/render/people';
import { Springs } from '../../src/render/spring';
import { unseal } from '../../src/render/vault';
import { Avatar, parseVrm } from '../../src/render/vrm';

/** 題名の1枚絵の、人物と武器の素材を書き出す。組み合わせと仕上げは tools/keyart/compose.py */
const W = 1290,
  H = 2796,
  q = new URLSearchParams(location.search),
  port = q.get('port') ?? '4300';
GLOSS.value.setScalar(0.7);
await loadPeople();
await loadLook(suitName('f', 'suit'));
const r = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H);
const save = async (name: string, scene: THREE.Scene, cam: THREE.Camera) => {
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  r.setRenderTarget(rt);
  r.setClearColor(0, 0);
  r.clear();
  r.render(scene, cam);
  const px = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  rt.dispose();
  await fetch(`http://localhost:${port}/${name}?w=${W}&h=${H}`, { method: 'POST', body: px });
};
const s = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 50);
s.add(new THREE.HemisphereLight(0xe8e6ff, 0x8a7ab0, 2.1));
const key = new THREE.DirectionalLight(0xfff4ee, 2.3);
key.position.set(-2.2, 3.4, 4.5);
s.add(key);
const at = (n: string, d: number) => +(q.get(n) ?? d),
  look = new THREE.Vector3(at('lx', 0), at('ly', 1.02), 0);
cam.position.set(at('cx', 0.3), at('cy', 0.72), at('cz', 5.9));
cam.lookAt(look);
cam.rotateZ(at('roll', -0.035));
cam.updateMatrixWorld(true);

// 人物：腕組みで、髪と裾が風になびく
const body = new Avatar(
  await parseVrm(await unseal(await (await fetch('/models/hero.bin')).arrayBuffer()), 'all', 'hero'),
);
body.turn('armed');
const m = heroModel('f', 'suit');
s.add(m.group);
m.group.rotation.y = at('turn', 0.16);
body.wear(m);
const { mien, still, arms, curl } = VICTORY;
m.grasp = 'open';
Springs.gale = at('gale', 0.5);
for (let i = 0; i < 150; i++) {
  m.speech = { vowels: [0, 0, 0, 0, 0], mien: { ...mien, right: 0.9 } };
  m.nod = [0.1, 0.02, 0.07];
  m.pose('fold', still, 999);
  m.update(1 / 60);
  crossArms(m, arms, curl);
  s.updateMatrixWorld(true);
}
const beauty = (body as unknown as { body: { beauty: { begin(...a: unknown[]): void; end(): void } } }).body.beauty;
beauty.begin(r, s, cam, 0xb090ff);
await save('hero', s, cam);
beauty.end();
s.overrideMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
await save('hero-n', s, cam);
s.overrideMaterial = null;
m.group.visible = false;

// 武器：主人公の背後に、扇のように浮かべる
interface Put {
  id: WeaponId;
  p: [number, number, number];
  r: [number, number, number];
  k: number;
  flip?: boolean;
}
const SET: [string, Put[]][] = JSON.parse(q.get('set') ?? 'null') ?? [
  ['ice', [{ id: 'harisen', p: [-0.1, 1.05, -0.7], r: [0, 0.5, 0.62], k: 1.25 }]],
  [
    'wind',
    [
      { id: 'rulers', p: [0.12, 1.12, -0.6], r: [0, -0.4, -0.5], k: 1.35 },
      { id: 'rulers', p: [0.16, 0.98, -0.55], r: [0, -0.4, -1.02], k: 1.35 },
    ],
  ],
  ['bolt', [{ id: 'stapler', p: [-0.47, 0.72, 0.25], r: [0.2, 0.9, 0.9], k: 1.5 }]],
  ['fire', [{ id: 'fists', p: [0.43, 0.6, 0.35], r: [0.3, -0.6, 0.4], k: 1.7 }]],
  ['dark', [{ id: 'psy', p: [-0.42, 0.36, 0.45], r: [0.5, 0.5, 0.25], k: 1.5 }]],
];
for (const [name, L] of SET) {
  const g = new THREE.Group();
  for (const w of L) {
    const o = new THREE.Group();
    if (w.id === 'psy')
      for (const side of [1, -1] as const) {
        const half = new THREE.Mesh(bookHalf(side, 0, 3), metalMaterial(THREE.DoubleSide));
        half.rotation.y = -side * 0.3;
        o.add(half);
      }
    else o.add(new THREE.Mesh(weaponGeometry(w.id, 0, 3), metalMaterial(THREE.DoubleSide)));
    o.position.set(...w.p);
    o.rotation.set(w.r[0], w.r[1], w.r[2], 'ZYX');
    o.scale.setScalar(w.k);
    g.add(o);
  }
  s.add(g);
  await save(`w-${name}`, s, cam);
  s.remove(g);
}
document.title = 'done';
