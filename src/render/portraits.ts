import * as THREE from 'three';
import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses';
import { HERO_IDS, HEROES, type HeroId, type OutfitId } from '../config/heroes';
import type { HairId } from '../config/hairs';
import type { Element } from '../config/look';
import { bossModel, heroModel } from './models';
import { makeCanvas } from './textures';
import { AVATAR } from './vrm';

/** 幹部一覧と主人公選びの顔写真。実際のモデルを1度だけ小さく描いて画像にする */
export function renderPortraits(r: THREE.WebGLRenderer): Record<BossId | HeroId, string> {
  const W = 144,
    H = 144,
    out = {} as Record<BossId | HeroId, string>;
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40),
    sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 3, 4);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x806070, 1.6));
  const old = r.getRenderTarget(),
    clear = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha();
  for (const id of [...BOSS_ORDER, ...HERO_IDS]) {
    const boss = id in HEROES ? null : (id as BossId),
      m = boss ? bossModel(boss) : heroModel(id as HeroId);
    m.pose(id === 'H' ? 'robot' : id === 'M' ? 'bossStand' : 'stand', 0, 999);
    m.update(1);
    m.group.rotation.y = 0.35;
    scene.add(m.group);
    const h = m.height,
      big = id === 'H';
    cam.position.set(0, h * (big ? 0.62 : 0.88), big ? 10.5 : h * 0.95);
    cam.lookAt(0, h * (big ? 0.55 : 0.86), 0);
    r.setRenderTarget(rt);
    r.setClearColor(new THREE.Color(boss ? BOSSES[boss].light.bg : 0x4a6878).multiplyScalar(2.5), 0);
    r.clear();
    r.render(scene, cam);
    out[id] = grab(r, rt, W, H);
    m.dispose();
  }
  r.setRenderTarget(old);
  r.setClearColor(clear, alpha);
  rt.dispose();
  sun.dispose();
  return out;
}
const grab = (r: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, W: number, H: number) => {
  const px = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  const [cv, g] = makeCanvas(W, H),
    im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(im, 0, 0);
  return cv.toDataURL();
};
/** カットイン用の顔。下からあおって、技の光を背負わせる */
export function renderCutin(
  r: THREE.WebGLRenderer,
  id: HeroId,
  outfit: OutfitId,
  el: Element,
  hair: HairId = 'own',
): string {
  const W = 760,
    H = 460,
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 20),
    sun = new THREE.DirectionalLight(0xfff4e4, 2.3),
    back = new THREE.DirectionalLight(el.b, 3);
  sun.position.set(-2, 2.4, 3);
  back.position.set(3, 1, -2.4);
  scene.add(sun, back, new THREE.HemisphereLight(0xdfe4ff, 0x7a5a80, 1.25));
  const old = r.getRenderTarget(),
    clear = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha(),
    m = heroModel(id, outfit, hair);
  m.dye(AVATAR.dye);
  AVATAR.body?.wear(m);
  m.pose('idle', 0.2, 999);
  m.update(1);
  m.group.rotation.y = -0.42;
  scene.add(m.group);
  m.group.updateMatrixWorld(true);
  const head = m.bone.head.getWorldPosition(new THREE.Vector3()),
    k = m.height / 1.75;
  cam.position.set(head.x - 0.12 * k, head.y - 0.1 * k, head.z + 0.98 * k);
  cam.lookAt(head.x + 0.03 * k, head.y + 0.045 * k, head.z);
  r.setRenderTarget(rt);
  r.setClearColor(0x000000, 0);
  r.clear();
  r.render(scene, cam);
  const out = grab(r, rt, W, H);
  AVATAR.body?.goHome();
  m.dispose();
  r.setRenderTarget(old);
  r.setClearColor(clear, alpha);
  rt.dispose();
  sun.dispose();
  back.dispose();
  return out;
}
