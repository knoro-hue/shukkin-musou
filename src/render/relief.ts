import * as THREE from 'three';
import type { Element } from '../config/look';
import { makeCanvas } from './textures';

/** 強敵の大技で出す、大きな道具。毎コマ put した間だけ見える */
type ReliefKind = 'seal' | 'dial' | 'hand' | 'words';
interface Piece {
  node: THREE.Object3D;
  mats: THREE.MeshBasicMaterial[];
  t: number;
  max: number;
  k: number;
  fresh: boolean;
}
const MINCHO = "'Game Title','Hiragino Mincho ProN','Noto Serif CJK JP',serif",
  COUNT: Record<ReliefKind, number> = { seal: 1, dial: 1, hand: 2, words: 4 };

const paper = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const [cv, g] = makeCanvas(w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  draw(g);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const flat = (map: THREE.Texture | null, more: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    ...more,
  });

/** 判：彫り文字のある太い柱。底の面に「決裁」が光る */
function seal(): [THREE.Object3D, THREE.MeshBasicMaterial[]] {
  const body = paper(1024, 384, (g) => {
      const s = g.createLinearGradient(0, 0, 0, 384);
      s.addColorStop(0, '#1a0e0a');
      s.addColorStop(0.55, '#5a2418');
      s.addColorStop(1, '#2a100c');
      g.fillStyle = s;
      g.fillRect(0, 0, 1024, 384);
      g.fillStyle = '#f0b860';
      g.fillRect(0, 22, 1024, 7);
      g.fillRect(0, 330, 1024, 12);
      g.font = `700 200px ${MINCHO}`;
      [...'千年決裁'].forEach((c, i) => g.fillText(c, 128 + i * 256, 182));
    }),
    face = paper(512, 512, (g) => {
      g.fillStyle = '#3a0c08';
      g.fillRect(0, 0, 512, 512);
      g.strokeStyle = g.fillStyle = '#ffd890';
      g.lineWidth = 26;
      g.beginPath();
      g.arc(256, 256, 232, 0, 7);
      g.stroke();
      g.font = `700 210px ${MINCHO}`;
      g.fillText('決', 256, 150);
      g.fillText('裁', 256, 358);
    }),
    solid = { transparent: true, depthWrite: true, side: THREE.FrontSide },
    a = flat(body, solid),
    b = flat(face, solid),
    o = new THREE.Group(),
    lid = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).translate(0, 1.3, 0), a),
    foot = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(Math.PI / 2), b);
  o.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.3, 40, 1, true).translate(0, 0.65, 0), a), lid, foot);
  return [o, [a, b]];
}
/** 時計の文字盤 */
function dial(): [THREE.Object3D, THREE.MeshBasicMaterial[]] {
  const m = flat(
    paper(1024, 1024, (g) => {
      g.translate(512, 512);
      g.strokeStyle = g.fillStyle = '#fff';
      for (const [r, w] of [
        [492, 16],
        [452, 5],
        [300, 4],
      ]) {
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, 0, 7);
        g.stroke();
      }
      g.font = `700 84px ${MINCHO}`;
      ['十二', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'].forEach((c, i) => {
        const a = (i / 12) * Math.PI * 2;
        g.fillText(c, Math.sin(a) * 376, -Math.cos(a) * 376);
      });
      for (let i = 0; i < 60; i++) {
        g.rotate(Math.PI / 30);
        g.fillRect(-3, -488, 6, i % 5 === 4 ? 36 : 20);
      }
    }),
  );
  return [new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), [m]];
}
function hand(): [THREE.Object3D, THREE.MeshBasicMaterial[]] {
  const s = new THREE.Shape([
      new THREE.Vector2(-0.035, -0.14),
      new THREE.Vector2(0.035, -0.14),
      new THREE.Vector2(0.055, 0.5),
      new THREE.Vector2(0, 0.74),
      new THREE.Vector2(-0.055, 0.5),
    ]),
    m = flat(null);
  return [new THREE.Mesh(new THREE.ShapeGeometry(s).translate(0, 0, 0.02), m), [m]];
}
/** 言葉の輪。同じ絵を、向きを変えて4段に使う */
function words(map: THREE.Texture): [THREE.Object3D, THREE.MeshBasicMaterial[]] {
  const m = flat(map);
  return [new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.42, 48, 1, true), m), [m]];
}

export class Relief {
  readonly group = new THREE.Group();
  private sets: Partial<Record<ReliefKind, Piece[]>> = {};
  private used: Partial<Record<ReliefKind, number>> = {};
  private white = new THREE.Color(0xffffff);

  private make(kind: ReliefKind): Piece[] {
    const text =
      kind === 'words'
        ? paper(2048, 128, (g) => {
            g.fillStyle = '#fff';
            g.font = `700 104px ${MINCHO}`;
            [...'要するに一言で言うと長くなるがまず始めに'].forEach((c, i, L) =>
              g.fillText(c, ((i + 0.5) / L.length) * 2048, 66),
            );
          })
        : null;
    return Array.from({ length: COUNT[kind] }, () => {
      const [node, mats] = kind === 'words' ? words(text!) : { seal, dial, hand }[kind]();
      node.visible = false;
      node.traverse((o) => {
        o.frustumCulled = false;
        o.renderOrder = 4;
      });
      node.rotation.order = 'YXZ';
      this.group.add(node);
      return { node, mats, t: 0, max: 1, k: 1, fresh: false };
    });
  }
  /** 使う前に、幕の裏で作っておく */
  ready() {
    for (const k of Object.keys(COUNT) as ReliefKind[]) this.sets[k] ??= this.make(k);
  }
  /** k は濃さ、stay は置くのをやめてから消えるまでの秒、roll は面の中での回り */
  put(
    kind: ReliefKind,
    x: number,
    y: number,
    z: number,
    size: number,
    turn: number,
    el: Element,
    k = 1,
    stay = 0.06,
    roll = 0,
  ) {
    const L = (this.sets[kind] ??= this.make(kind)),
      n = this.used[kind] ?? 0,
      q = L[n % L.length];
    this.used[kind] = n + 1;
    q.node.visible = true;
    q.node.position.set(x, y, z);
    q.node.scale.setScalar(size);
    q.node.rotation.set(0, turn, -roll);
    q.t = q.max = stay;
    q.k = k;
    q.fresh = true;
    if (kind !== 'seal') for (const m of q.mats) m.color.set(el.a).lerp(this.white, kind === 'hand' ? 0.7 : 0.35);
  }
  update(dt: number) {
    this.used = {};
    for (const L of Object.values(this.sets))
      for (const q of L) {
        if (!q.node.visible) continue;
        if (!q.fresh) q.t -= dt;
        q.fresh = false;
        const o = q.k * Math.min(1, q.t / Math.min(q.max, 0.25));
        for (const m of q.mats) m.opacity = o;
        q.node.visible = q.t > 0;
      }
  }
  clear() {
    for (const L of Object.values(this.sets)) for (const q of L) q.node.visible = false;
  }
}
