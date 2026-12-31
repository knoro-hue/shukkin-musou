import * as THREE from 'three';
import { GRADES } from '../config/look';
import { cheapShadows } from '../render/materials';
import { Post } from '../render/post';
import { Shade } from '../render/shade';
import { ART, FIRST_PARTS, BACK, FINE, HUMAN, ROOM_BACK, NEAR, TIER, type Parts } from '../render/tier';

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
  readonly shade: Shade;
  /** 確認用に解像度を固定するときの倍率 */
  fixedRatio: number | null = null;
  ratio = 1;
  private width = 1;
  private height = 1;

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
    // 描画の命令の間違いを調べるのは、手元の確認のときだけ。調べるたびに、描画が終わるまで待たされる
    this.renderer.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname);
    cheapShadows();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.post = new Post(this.renderer);
    this.shade = new Shade(this.renderer);
    this.post.grade = GRADES.akiba;
  }

  resize(width = this.width, height = this.height) {
    this.width = width;
    this.height = height;
    this.ratio = this.fixedRatio ?? this.grade.ratio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.post.reset();
  }

  private parts: Parts = { ...FIRST_PARTS };
  private set = false;
  /** 人・技・地面・建物それぞれの画質にする。決めた画質は、重くなっても動かさない */
  setParts(p: Parts) {
    if (this.set && (Object.keys(p) as (keyof Parts)[]).every((k) => p[k] === this.parts[k])) return;
    const first = !this.set,
      low = p.field === 1;
    this.set = true;
    this.parts = { ...p };
    if (TIER.low !== low) {
      TIER.low = low;
      // 作り終えた材質も、新しい段階の書き方に直す
      if (!first) this.remake();
    }
    this.apply();
  }
  private remake() {
    for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
  }
  /** 技の粒の量 */
  get spray() {
    return ART[this.parts.art];
  }
  /** 空気のゆがみを出すか */
  get warp() {
    return this.parts.art !== 1;
  }
  /** 地面・建物を描く細かさ（画面に対する割合）。部屋の中は家具が近いので、粗くしすぎない */
  back(k: 'field' | 'town', indoor = false) {
    return Math.max(BACK[this.parts[k]], indoor ? ROOM_BACK : 0);
  }
  private get grade() {
    const { level, ratio } = HUMAN[this.parts.human];
    return { level, ratio: Math.min(ratio, window.devicePixelRatio || 1) };
  }
  private apply() {
    const { level, ratio } = this.grade,
      fine = level === 'full';
    if (level === this.post.level && ratio === this.ratio && fine === FINE.on) return;
    this.post.level = level;
    FINE.on = NEAR.on = fine;
    this.shade.size = fine ? 3072 : level === 'lite' ? 1024 : 2048;
    this.resize();
  }

  /** 描く先・影・材質を全部作り直す。表示が崩れたときに使う */
  renew() {
    this.shade.dispose();
    this.renderer.resetState();
    this.remake();
    this.resize();
    this.post.warm();
  }
  /** いまの細かさと段 */
  get state() {
    return `×${+this.ratio.toFixed(2)} ${{ full: '高', mid: '中', lite: '低', off: '低' }[this.post.level]}`;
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

  private met = new WeakSet<object>();
  /** 組み立てたプログラムは、初めて使うときにも中身の確かめで待たされる。少しずつ先に済ませる。go が false を返したらやめる */
  async meet(go: () => boolean) {
    for (const p of [...(this.renderer.info.programs ?? [])] as unknown as (Kept & {
      isReady(): boolean;
      getUniforms(): unknown;
    })[]) {
      if (this.met.has(p) || p.usedTimes < 1 || !p.isReady()) continue;
      this.met.add(p);
      p.getUniforms();
      await new Promise((done) => setTimeout(done, 16));
      if (!go()) return false;
    }
    return true;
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
