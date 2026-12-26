import * as THREE from 'three';
import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses';
import { HERO_IDS, HEROES, type HeroId } from '../config/heroes';
import { bossModel, heroModel } from './models';
import { makeCanvas } from './textures';

/** 幹部一覧と主人公選びの顔写真。実際のモデルを1度だけ小さく描いて画像にする */
export function renderPortraits(r: THREE.WebGLRenderer): Record<BossId | HeroId, string> {
  const W = 144, H = 144, out = {} as Record<BossId | HeroId, string>;
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40), sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 3, 4); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x806070, 1.6));
  const old = r.getRenderTarget(), clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
  for (const id of [...BOSS_ORDER, ...HERO_IDS]) {
    const boss = id in HEROES ? null : (id as BossId), m = boss ? bossModel(boss) : heroModel(id as HeroId); m.pose(id === 'H' ? 'robot' : id === 'M' ? 'bossStand' : 'stand', 0, 999); m.update(1); m.group.rotation.y = 0.35; scene.add(m.group);
    const h = m.height, big = id === 'H';
    cam.position.set(0, h * (big ? 0.62 : 0.88), big ? 10.5 : h * 0.95); cam.lookAt(0, h * (big ? 0.55 : 0.86), 0);
    r.setRenderTarget(rt); r.setClearColor(new THREE.Color(boss ? BOSSES[boss].light.bg : 0x4a6878).multiplyScalar(2.5), 0); r.clear(); r.render(scene, cam);
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    const [cv, g] = makeCanvas(W, H), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(im, 0, 0); out[id] = cv.toDataURL();
    m.dispose();
  }
  r.setRenderTarget(old); r.setClearColor(clear, alpha); rt.dispose(); sun.dispose();
  return out;
}
