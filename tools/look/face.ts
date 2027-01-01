import * as THREE from 'three';
import { AVATARS, type AvatarId } from '../../src/config/avatars';
import type { HairId } from '../../src/config/hairs';
import { BAND_SHOT, TALK_SHOTS, type BandShot } from '../../src/config/cutkeys';
import { REAL } from '../../src/config/look';
import { VICTORY } from '../../src/config/stance';
import { suitName, heroModel } from '../../src/render/models';
import { loadLook, loadPeople } from '../../src/render/people';
import { renderCutin } from '../../src/render/portraits';
import { unseal } from '../../src/render/vault';
import { AVATAR, Avatar, parseVrm } from '../../src/render/vrm';

/** 顔の確認ページ。帯の顔（技・会話）と、勝ったときの顔を並べる。/tools/look/face.html?who=shibu */
const q = new URLSearchParams(location.search),
  who = (q.get('who') ?? 'hero') as AvatarId,
  code = q.get('wear') ?? 'suit',
  { cut } = AVATARS[who];
await loadPeople();
await loadLook(suitName(cut, code));
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }),
  body = new Avatar(await parseVrm(
      await unseal(await (await fetch(`/models/${who}.bin`)).arrayBuffer()),
      q.has('own') ? 'all' : 'head',
      who,
      (q.get('hair') ?? 'long') as HairId,
    ));
AVATAR.body = body;
document.body.style.background = '#1d2b3c';
const put = (src: string, name: string, w: number) => {
  const f = document.createElement('figure');
  f.style.cssText = `display:inline-block;margin:4px;color:#fff;width:${w}px;font:14px sans-serif`;
  const im = new Image(w);
  im.src = src;
  f.append(im, name);
  document.body.append(f);
};
const band = (name: string, s: BandShot) => put(renderCutin(r, cut, code, REAL.fire, s), name, 590);
if (!q.has('win')) {
  band('決め顔', BAND_SHOT);
  for (const [k, s] of Object.entries(TALK_SHOTS)) band(k, s);
}
// 勝ったときの顔。parts を外した顔も並べて、どの部品の影響かを見る
r.setSize(400, 400);
const s = new THREE.Scene(),
  sun = new THREE.DirectionalLight(0xffffff, 2),
  cam = new THREE.PerspectiveCamera(20, 1, 0.05, 50);
s.background = new THREE.Color(0x5d7f99);
sun.position.set(2, 5, 6);
s.add(sun, new THREE.HemisphereLight(0xffffff, 0x9090a0, 2));
const m = heroModel(cut, code),
  V = VICTORY.mien;
s.add(m.group);
body.wear(m);
for (const [name, mien] of Object.entries({
  勝利: V,
  素: { ...V, brow: 0, glare: 0, narrow: 0, grin: 0, left: 0, right: 0 },
  glareなし: { ...V, glare: 0 },
  narrowなし: { ...V, narrow: 0 },
  口なし: { ...V, grin: 0, left: 0, right: 0 },
})) {
  m.speech = { vowels: [0, 0, 0, 0, 0], mien };
  m.nod = [mien.chin, 0, mien.tilt];
  m.pose('stand', 0.2, 999);
  for (let i = 0; i < 30; i++) m.update(1 / 60);
  const h = m.bone.head.getWorldPosition(new THREE.Vector3());
  cam.position.set(h.x + 0.12, h.y + 0.08, h.z + 0.62);
  cam.lookAt(h.x, h.y + 0.06, h.z);
  r.render(s, cam);
  put(r.domElement.toDataURL(), name, 400);
}
document.title = 'done';
