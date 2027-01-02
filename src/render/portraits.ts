import { BAND_SHOT, type BandShot } from '../config/cutkeys';
import * as THREE from 'three';
import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses';
import type { Element } from '../config/look';
import type { CatId } from '../config/cats';
import { CatModel } from './cat';
import { bossModel, heroModel } from './models';
import type { CharModel } from './rig';
import { makeCanvas } from './textures';
import { AVATAR } from './vrm';

/** 幹部一覧の顔写真。実際のモデルを1度だけ小さく描いて画像にする */
export function renderPortraits(r: THREE.WebGLRenderer): Record<BossId, string> {
  const W = 144,
    H = 144,
    out = {} as Record<BossId, string>;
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
  for (const id of BOSS_ORDER) {
    const m = bossModel(id);
    m.pose(id === 'H' ? 'robot' : id === 'M' ? 'bossStand' : 'stand', 0, 999);
    m.update(1);
    m.group.rotation.y = 0.35;
    scene.add(m.group);
    const h = m.height,
      big = id === 'H';
    cam.position.set(0, h * (big ? 0.62 : 0.88), big ? 10.5 : h * 0.95);
    cam.lookAt(0, h * (big ? 0.55 : 0.86), 0);
    r.setRenderTarget(rt);
    r.setClearColor(new THREE.Color(BOSSES[id].light.bg).multiplyScalar(2.5), 0);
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
/** 手ほどきの吹き出しに添える、猫の顔 */
export function renderCat(r: THREE.WebGLRenderer, id: CatId): string {
  const W = 224,
    rt = new THREE.WebGLRenderTarget(W, W, { samples: 4 }),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(22, 1, 0.05, 10),
    sun = new THREE.DirectionalLight(0xffffff, 2.2),
    m = new CatModel(id),
    old = r.getRenderTarget(),
    clear = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha();
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  sun.position.set(1, 2, 3);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x907868, 1.6), m.group);
  m.pose('sit', 0.1);
  m.update(1);
  m.group.rotation.y = 0.3;
  m.group.updateMatrixWorld(true);
  const o = m.face(new THREE.Vector3());
  cam.position.set(o.x, o.y + 0.06, o.z + 1);
  cam.lookAt(o.x + 0.012, o.y + 0.022, o.z);
  r.setRenderTarget(rt);
  r.setClearColor(0x000000, 0);
  r.clear();
  r.render(scene, cam);
  const out = grab(r, rt, W, W);
  r.setRenderTarget(old);
  r.setClearColor(clear, alpha);
  m.dispose();
  rt.dispose();
  sun.dispose();
  return out;
}
const grab = (r: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, W: number, H: number) => {
  const px = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  return (W === CUT.w ? fine(sheet(px, W, H)) : sheet(px, W, H)).toDataURL();
};
/** 読み戻した画素は下から並んでいるので、上下を返して紙に写す */
const sheet = (px: Uint8Array, W: number, H: number) => {
  const [cv, g] = makeCanvas(W, H),
    im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(im, 0, 0);
  return cv;
};
/** カットインの絵：描く大きさと、仕上げの大きさ。大きく描いて縮め、線をなめらかにする。仕上げは、いちばん細かい電話の画面に合わせる */
const CUT = { w: 1700, h: 1460, outW: 1392, outH: 1195 };
/** 仕上げの大きさへ縮める */
const fine = (from: HTMLCanvasElement) => {
  const [cv, g] = makeCanvas(CUT.outW, CUT.outH);
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, 0, 0, cv.width, cv.height);
  from.width = 0;
  return cv;
};
/** 通常技のカットインの顔。縦長の帯に合わせ、顔は上の真ん中、下は技名のために胸元で空ける */
function shootCutin(
  r: THREE.WebGLRenderer,
  cut: 'f' | 'm',
  outfit: string,
  el: Element,
  shot: BandShot,
  /** 口の開き（0〜1） */ say = 0,
) {
  const { mien } = shot;
  // 顔から胸元までを、斜めから写す。手と武器は入れない
  const { w: W, h: H } = CUT,
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 20),
    sun = new THREE.DirectionalLight(0xffffff, 2.2),
    back = new THREE.DirectionalLight(el.b, 1.4);
  sun.position.set(-1.6, 3, 3);
  back.position.set(2, 3, -2.4);
  scene.add(sun, back, new THREE.HemisphereLight(0xffffff, 0x9090b0, 1.5));
  const old = r.getRenderTarget(),
    clear = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha(),
    m = heroModel(cut, outfit);
  m.paint(AVATAR.colors);
  AVATAR.body?.wear(m);
  // 技のカットインは、戦う姿の顔。会話の決め台詞は、いまの姿のまま
  const form = AVATAR.body?.form;
  const band = shot === BAND_SHOT;
  if (band) AVATAR.body?.turn('armed');
  m.speech = { vowels: [0.8 * say, 0, 0.15 * say, 0, 0], mien };
  m.group.rotation.y = shot.turn;
  scene.add(m.group);
  m.pose('stand', 0.2, 999);
  m.update(1);
  // 体は横へ向けて胸を張り、顔だけをこちらへ戻す
  if (band) {
    m.group.rotation.y += BODY.turn;
    m.bone.torso.rotateX(-BODY.arch);
    m.bone.neck.rotateX(BODY.arch);
    m.bone.head.rotateY(-BODY.turn);
  }
  m.bone.head.rotateY(-0.12);
  m.bone.head.rotateX(mien.chin * 0.6);
  m.bone.head.rotateZ(mien.tilt);
  m.group.updateMatrixWorld(true);
  const head = m.bone.head.getWorldPosition(new THREE.Vector3()),
    k = m.height / 1.75,
    high = (band ? 0.52 : 0.462) * k,
    d = high / 2 / Math.tan((cam.fov * Math.PI) / 360),
    y = head.y - (band ? 0.075 : 0.045) * k,
    // 顔は左寄り。視線の先の右側を空ける
    x = head.x + 0.115 * k;
  cam.position.set(x, y - 0.03 * d, head.z + d);
  cam.lookAt(x, y, head.z);
  cam.rotateZ(shot.roll);
  cam.updateMatrixWorld(true);
  const beauty = AVATAR.body?.beauty;
  const plain = AVATAR.body?.sharp();
  if (band) beauty?.swell(1);
  beauty?.kill(mien.kill ?? 0, mien.small);
  beauty?.begin(r, scene, cam, el.b, H * 2);
  r.setRenderTarget(rt);
  r.setClearColor(0x000000, 0);
  r.clear();
  r.render(scene, cam);
  const lips = beauty?.mouth(cam) ?? null;
  beauty?.end();
  beauty?.swell(0);
  beauty?.kill(0);
  plain?.();
  if (form) AVATAR.body?.turn(form);
  AVATAR.body?.goHome();
  m.dispose();
  r.setRenderTarget(old);
  r.setClearColor(clear, alpha);
  sun.dispose();
  back.dispose();
  return { rt, W, H, lips };
}
/** 技のカットインの、顔に対する体の向き（rad）と、胸を張る傾き */
const BODY = { turn: 0.38, arch: 0.14 };
/** 下から照らす、にらみ顔の灯り */
export function menaceRig(el: { a: number; b: number }) {
  const scene = new THREE.Scene(),
    sun = new THREE.DirectionalLight(0xffffff, 2),
    under = new THREE.DirectionalLight(el.a, 2.4),
    back = new THREE.DirectionalLight(el.b, 2);
  sun.position.set(2.4, 2.6, 2.4);
  under.position.set(-2, -2.4, 2);
  back.position.set(-2.4, 2, -2.4);
  scene.add(sun, under, back, new THREE.HemisphereLight(0xc0c8e0, 0x402030, 0.9));
  return scene;
}
/**
 * 名のある相手の、カットインの顔。戦いに立っているその人を借りて、幕の裏で1枚だけ描く。
 * 下からの光で影を濃くし、見下ろす角度で写す
 */
export async function renderMenace(r: THREE.WebGLRenderer, m: CharModel, el: Element): Promise<string> {
  const { w: W, h: H } = CUT,
    rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }),
    home = m.group.parent,
    was = { p: m.group.position.clone(), r: m.group.rotation.clone() };
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = menaceRig(el),
    cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 60);
  const old = r.getRenderTarget(),
    clear = r.getClearColor(new THREE.Color()),
    alpha = r.getClearAlpha(),
    big = !!m.bone.armA1;
  scene.add(m.group);
  m.group.position.set(0, 0, 0);
  m.group.rotation.set(0, 0.5, 0);
  m.pose(big ? 'robot' : 'stand', 0.2, 999);
  m.update(1);
  if (!big) {
    m.bone.head.rotateY(-0.2);
    m.bone.head.rotateX(0.14);
    m.bone.head.rotateZ(0.09);
  }
  // 手にした武器は、顔にかかるので写さない
  const arms = big
    ? []
    : [m.bone.handL, m.bone.handR].flatMap((b) =>
        b.children.filter((o) => !(o as THREE.Bone).isBone && o.visible && ((o.visible = false), true)),
      );
  m.group.updateMatrixWorld(true);
  const head = m.bone.head.getWorldPosition(new THREE.Vector3()),
    k = m.height / 1.75,
    high = big ? m.height * 0.82 : 0.48 * k,
    d = high / 2 / Math.tan((cam.fov * Math.PI) / 360),
    y = big ? m.height * 0.84 : head.y - 0.035 * k,
    x = (big ? 0 : head.x) + high * 0.25;
  cam.position.set(x, y - 0.2 * d, (big ? 0 : head.z) + d);
  cam.lookAt(x, y, big ? 0 : head.z);
  cam.rotateZ(0.08);
  r.setRenderTarget(rt);
  r.setClearColor(0x000000, 0);
  r.clear();
  r.render(scene, cam);
  for (const o of arms) o.visible = true;
  r.setRenderTarget(old);
  r.setClearColor(clear, alpha);
  home?.add(m.group);
  m.group.position.copy(was.p);
  m.group.rotation.copy(was.r);
  scene.traverse((o) => (o as THREE.Light).isLight && (o as THREE.Light).dispose());
  // 描き終わりを待つ間も、幕の上の動きを止めない
  return (await picture(r, rt, W, H)).src;
}
/** その場で描いて、出来上がるまで待つ。先に用意できていないときだけ使う */
export function renderCutin(
  r: THREE.WebGLRenderer,
  cut: 'f' | 'm',
  outfit: string,
  el: Element,
  shot: BandShot = BAND_SHOT,
): string {
  const { rt, W, H } = shootCutin(r, cut, outfit, el, shot),
    out = grab(r, rt, W, H);
  rt.dispose();
  return out;
}
/** 裏で描いておく。描き終わりを待つ間も、遊びは止まらない */
export async function renderCutinLater(
  r: THREE.WebGLRenderer,
  cut: 'f' | 'm',
  outfit: string,
  el: Element,
  shot: BandShot = BAND_SHOT,
) {
  const { rt, W, H } = shootCutin(r, cut, outfit, el, shot);
  return picture(r, rt, W, H);
}
/** 描いた絵を、遊びを止めずに取り出す */
async function picture(r: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, W: number, H: number) {
  const px = new Uint8Array(W * H * 4);
  await r.readRenderTargetPixelsAsync(rt, 0, 0, W, H, px).finally(() => rt.dispose());
  const blob = await new Promise<Blob | null>((done) => fine(sheet(px, W, H)).toBlob(done, 'image/png'));
  if (!blob) throw new Error('カットインの絵を作れない');
  const im = new Image();
  im.src = URL.createObjectURL(blob);
  await im.decode();
  return im;
}

/** 技のカットインの口。閉じた顔の上に重ねる、半開きと全開の口もとだけの絵。大きさは顔の絵と同じで、まわりは透けている */
export async function renderLips(
  r: THREE.WebGLRenderer,
  cut: 'f' | 'm',
  outfit: string,
  el: Element,
): Promise<string[]> {
  const out: string[] = [],
    { outW: W, outH: H } = CUT;
  for (const say of [0.45, 1]) {
    const q = shootCutin(r, cut, outfit, el, BAND_SHOT, say),
      im = await picture(r, q.rt, q.W, q.H);
    if (!q.lips) return [];
    const [cv, g] = makeCanvas(W, H),
      k = q.lips[2] * W,
      soft = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    soft.addColorStop(0.72, '#000');
    soft.addColorStop(1, '#0000');
    g.save();
    g.translate(q.lips[0] * W, q.lips[1] * H);
    g.scale(k * 0.66, k * 0.52);
    g.fillStyle = soft;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    g.globalCompositeOperation = 'source-in';
    g.drawImage(im, 0, 0, W, H);
    const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, 'image/png'));
    if (blob) out.push(URL.createObjectURL(blob));
    URL.revokeObjectURL(im.src);
    cv.width = 0;
  }
  return out;
}
