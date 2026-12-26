import * as THREE from 'three';
import { GRADES } from '../config/look';
import { QUALITY } from '../config/tuning';
import { cheapShadows } from '../render/materials';
import { Post } from '../render/post';
import { planOf, TIER, type Quality } from '../render/tier';

type Kept = { usedTimes: number; kept?: boolean };
const materials = (o: THREE.Object3D): THREE.Material[] => {
  const m = (o as THREE.Mesh).material;
  return m ? (Array.isArray(m) ? m : [m]) : [];
};

/** 描画の土台：画質の段階、解像度、プログラムと画像の先行準備 */
export class Display {
  readonly canvas = document.createElement('canvas');
  readonly renderer: THREE.WebGLRenderer;
  readonly post: Post;
  /** 確認用に解像度を固定するときの倍率 */
  fixedRatio: number | null = null;
  ratio = 1;
  private quality: Quality | null = null;
  private width = 1;
  private height = 1;
  /** 軽くした回数。0 のうちは設定どおりの解像度を使う */
  private drops = 0;
  private sum = 0;
  private count = 0;
  private locked = false;

  constructor(
    root: HTMLElement,
    private scenes: THREE.Scene[],
  ) {
    this.canvas.className = 'view';
    root.append(this.canvas);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      stencil: true,
      powerPreference: 'high-performance',
    });
    cheapShadows();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.post = new Post(this.renderer);
    this.post.grade = GRADES.akiba;
  }

  private get maxRatio() {
    return Math.min(planOf(this.quality ?? 'auto').ratio, window.devicePixelRatio || 1);
  }

  resize(width = this.width, height = this.height) {
    this.width = width;
    this.height = height;
    if (this.drops === 0) this.ratio = this.fixedRatio ?? this.maxRatio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.post.reset();
  }

  /** 設定と端末に合わせた画質にする */
  setQuality(quality: Quality) {
    if (this.quality === quality) return;
    const first = this.quality === null;
    const plan = planOf(quality);
    this.quality = quality;
    this.drops = this.sum = this.count = 0;
    this.locked = false;
    this.post.level = plan.level;
    if (TIER.low !== plan.low) {
      TIER.low = plan.low;
      // 作り終えた材質も、新しい段階の書き方に直す
      if (!first) for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
    }
    if (!first) this.resize();
  }

  /**
   * 重い状態が続いたら1段ずつ軽くする。
   * 省電力などで30コマに固定された端末では、軽くしても変わらないので少し戻して止める
   */
  watch(ms: number) {
    if (this.fixedRatio !== null || this.locked || ms > 250) return;
    this.sum += ms;
    if (++this.count < QUALITY.frames) return;
    const average = this.sum / this.count;
    this.sum = this.count = 0;
    if (average <= QUALITY.downMs) return;

    const post = this.post;
    const lowest = this.ratio <= QUALITY.minPixelRatio + 0.01;
    if (lowest && post.level === 'lite' && average > 31 && average < 36) {
      this.locked = true;
      this.ratio = Math.min(1.25, this.maxRatio);
    } else if (post.level === 'full') post.level = 'mid';
    else if (post.level === 'mid' && this.ratio <= 1.01) post.level = 'lite';
    else if (!lowest) {
      const floor = post.level === 'mid' ? 1 : QUALITY.minPixelRatio;
      this.ratio = Math.max(floor, this.ratio * QUALITY.step);
    } else if (post.level === 'lite') post.level = 'off';
    else {
      this.locked = true;
      return;
    }
    this.drops++;
    this.resize();
  }

  /** 視界の外にある形も、先に描画装置へ送る。走って初めて見えた瞬間に止まるのを防ぐ */
  upload(scene: THREE.Scene, cam: THREE.Camera) {
    const r = this.renderer,
      off: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.frustumCulled) {
        o.frustumCulled = false;
        off.push(o);
      }
    });
    this.post.target(() => {
      const t = r.getRenderTarget(),
        s = t?.scissor.clone();
      // 1画素だけ塗ることにして、送る手間だけをかける
      if (t) {
        t.scissorTest = true;
        t.scissor.set(0, 0, 1, 1);
        r.setRenderTarget(t);
      } else {
        r.setScissorTest(true);
        r.setScissor(0, 0, 1, 1);
      }
      r.render(scene, cam);
      if (t) {
        t.scissorTest = false;
        t.scissor.copy(s!);
      } else r.setScissorTest(false);
    });
    for (const o of off) o.frustumCulled = true;
  }

  /** 使う材質のプログラムと画像を、画面に出す前に用意する。いちど作ったプログラムは捨てない */
  prepare(scene: THREE.Scene, cam: THREE.Camera): Promise<unknown> {
    const r = this.renderer;
    const done = this.post.target(() => r.compileAsync(scene, cam));
    for (const p of (r.info.programs ?? []) as unknown as Kept[]) {
      if (p.kept) continue;
      p.kept = true;
      p.usedTimes++;
    }
    scene.traverse((o) => {
      for (const m of materials(o)) {
        const map = (m as THREE.MeshLambertMaterial).map;
        if (map?.image) r.initTexture(map);
      }
    });
    return done;
  }
}
