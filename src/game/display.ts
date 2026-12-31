import * as THREE from 'three';
import { GRADES } from '../config/look';
import { cheapShadows } from '../render/materials';
import { early, Governor, type Cap } from '../core/governor';
import { journal } from '../core/journal';
import { Post } from '../render/post';
import { Shade } from '../render/shade';
import { SPRAY } from '../config/look';
import {
  ART,
  AUTO_BACK,
  AUTO_PARTS,
  BACK,
  FINE,
  HUMAN,
  ROOM_BACK,
  ladder,
  NEAR,
  planOf,
  TIER,
  type Level,
  type Parts,
  type Quality,
} from '../render/tier';

interface Step {
  level: Level;
  ratio: number;
  /** 人物の画質「高」の、いちばん上の段か */ fine?: boolean;
}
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
  private quality: Quality | null = null;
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
    this.ratio = this.fixedRatio ?? this.now.ratio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.post.reset();
  }

  private parts: Parts = { ...AUTO_PARTS };
  /** 人・技・地面・建物それぞれの画質にする。0 は自動 */
  setParts(p: Parts) {
    if ((Object.keys(p) as (keyof Parts)[]).every((k) => p[k] === this.parts[k])) return;
    this.parts = { ...p };
    this.gov.reset();
    if (this.quality !== null) this.apply();
  }
  /** 技の粒の量 */
  get spray() {
    return this.parts.art ? ART[this.parts.art] : SPRAY[this.post.level];
  }
  /** 空気のゆがみを出すか */
  get warp() {
    return this.parts.art !== 1;
  }
  /** 地面・建物を描く細かさ（画面に対する割合）。部屋の中は軽く、家具も近いので、自動では落とさない */
  back(k: 'field' | 'town', indoor = false) {
    const v = this.parts[k];
    return v ? Math.max(BACK[v], indoor ? ROOM_BACK : 0) : indoor ? 1 : AUTO_BACK[this.post.level];
  }
  /** 設定と端末に合わせた画質にする */
  setQuality(quality: Quality) {
    if (this.quality === quality) return;
    const first = this.quality === null;
    const plan = planOf(quality);
    this.quality = quality;
    this.gov.reset();
    FINE.on = false;
    this.post.level = plan.level;
    NEAR.on = plan.level === 'full';
    this.shade.size = plan.level === 'lite' ? 1024 : 2048;
    if (TIER.low !== plan.low) {
      TIER.low = plan.low;
      // 作り終えた材質も、新しい段階の書き方に直す
      if (!first) for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
    }
    if (!first) this.resize();
    if (this.parts.human) this.apply();
  }

  /** 描く先・影・材質を全部作り直す。画質を変えたあとや、表示が崩れたときに使う */
  renew() {
    this.shade.dispose();
    this.renderer.resetState();
    this.gov.reset();
    FINE.on = false;
    for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
    this.post.level = planOf(this.quality ?? 'auto').level;
    NEAR.on = this.post.level === 'full';
    this.shade.size = this.post.level === 'lite' ? 1024 : 2048;
    this.resize();
    if (this.parts.human) this.apply();
    this.post.warm();
  }
  /** いまの細かさと段 */
  get state() {
    return `×${+this.ratio.toFixed(2)} ${{ full: '高', mid: '中', lite: '低', off: '低' }[this.post.level]}`;
  }
  private readonly gov = new Governor();
  /** 目標の枚数を決める。0 は、枚数も画質も自動では変えない */
  setCap(c: Cap) {
    if (c === this.gov.cap) return;
    this.gov.cap = c;
    if (this.quality !== null) this.apply();
  }
  /** 画面の更新が目標より速いので、このコマは描かずに待つか */
  early(ms: number) {
    return early(ms, this.gov.cap);
  }
  private place = '';
  /** 目標の枚数に届くよう、画質の段を上げ下げする */
  watch(ms: number, place = '') {
    if (this.fixedRatio !== null) return;
    if (place !== this.place) {
      this.enter(place);
      return;
    }
    const did = this.gov.add(ms, this.rungs.length - 1);
    if (!did) return;
    this.apply();
    journal.note(`画質を${did} ${this.state}`);
  }
  /** 場所が替わった。その場所で前に決めた段にする */
  enter(place: string) {
    this.place = place;
    this.gov.enter(place);
    if (this.fixedRatio === null) this.apply();
  }
  /** いまの設定で使える段。いちばん上が、設定で選んだ画質 */
  private get rungs() {
    const dpr = window.devicePixelRatio || 1,
      { level, ratio } = this.parts.human ? HUMAN[this.parts.human] : planOf(this.quality ?? 'auto');
    return ladder({ level, ratio: Math.min(ratio, dpr) });
  }
  private get now(): Step {
    const L = this.rungs,
      i = Math.min(this.gov.depth, L.length - 1);
    return { ...L[i], fine: !i && this.parts.human === 3 };
  }
  private apply() {
    const { level, ratio, fine = false } = this.now;
    if (level === this.post.level && ratio === this.ratio && fine === FINE.on) return;
    this.post.level = level;
    FINE.on = fine;
    NEAR.on = level === 'full';
    this.shade.size = fine ? 3072 : level === 'lite' ? 1024 : 2048;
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
