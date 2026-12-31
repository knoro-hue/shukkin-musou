import * as THREE from 'three';
import { GRADES } from '../config/look';
import { QUALITY } from '../config/tuning';
import { cheapShadows } from '../render/materials';
import { Post } from '../render/post';
import { Shade } from '../render/shade';
import { FINE, NEAR, planOf, TIER, type Level, type Quality } from '../render/tier';

interface Step {
  level: Level;
  ratio: number;
  /** 戦いの最高段か */ fine?: boolean;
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
  private sum = 0;
  private count = 0;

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

  private get maxRatio() {
    return Math.min(planOf(this.quality ?? 'auto').ratio, window.devicePixelRatio || 1);
  }

  resize(width = this.width, height = this.height) {
    this.width = width;
    this.height = height;
    this.ratio = this.fixedRatio ?? this.now.ratio;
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
    this.place = '';
    FINE.on = false;
    this.places.clear();
    this.sum = this.count = this.calm = this.climbs = 0;
    this.post.level = plan.level;
    NEAR.on = plan.level === 'full';
    this.shade.size = plan.level === 'lite' ? 1024 : 2048;
    if (TIER.low !== plan.low) {
      TIER.low = plan.low;
      // 作り終えた材質も、新しい段階の書き方に直す
      if (!first) for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
    }
    if (!first) this.resize();
  }

  /** 描く先・影・材質を全部作り直す。画質を変えたあとや、表示が崩れたときに使う */
  renew() {
    this.shade.dispose();
    this.renderer.resetState();
    this.places.clear();
    this.sum = this.count = this.calm = this.climbs = 0;
    this.limit = QUALITY.downMs;
    this.probed = false;
    this.place = '';
    FINE.on = false;
    for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
    this.post.level = planOf(this.quality ?? 'auto').level;
    NEAR.on = this.post.level === 'full';
    this.shade.size = this.post.level === 'lite' ? 1024 : 2048;
    this.resize();
    this.post.warm();
  }
  /** 残りのコマ数。この間は描かずに、端末そのものの画面更新の間隔を測る */
  probing = 0;
  private beats: number[] = [];
  /** これより遅ければ重いとみなす時間（ms） */
  private limit: number = QUALITY.downMs;
  private probed = false;
  private place = '';
  private places = new Map<string, Step[]>();
  private calm = 0;
  private climbs = 0;
  /**
   * 重い状態が続いたら1段ずつ軽くし、落ち着いたら1段ずつ戻す。段は場所ごとに覚える。
   * 省電力や埋め込み表示で毎秒30回に抑えられた端末では、重いのではなく更新が遅いだけなので、先に見分ける
   */
  watch(ms: number, place = '') {
    if (this.fixedRatio !== null) return;
    if (this.probing) {
      this.beats.push(ms);
      if (--this.probing) return;
      const s = this.beats.slice(3).sort((a, b) => a - b);
      this.limit = Math.max(QUALITY.downMs, s[s.length >> 1] * 1.2);
      this.probed = true;
      return;
    }
    if (place !== this.place) {
      this.enter(place);
      return;
    }
    // 読み込みなどの一瞬の引っかかりは数えない
    if (ms > 120) return;
    this.sum += ms;
    if (++this.count < QUALITY.frames) return;
    const average = this.sum / this.count,
      steps = this.steps;
    this.sum = this.count = 0;
    // 更新の遅さが解けたら、基準も元に戻す
    if (average < this.limit * 0.6) this.limit = QUALITY.downMs;
    if (average <= this.limit) {
      if (steps.length && this.climbs < 2 && ++this.calm > QUALITY.calm) {
        steps.pop();
        this.calm = 0;
        this.climbs++;
        this.apply();
      }
      return;
    }
    this.calm = 0;
    if (!this.probed) {
      this.probing = 11;
      this.beats = [];
      return;
    }
    this.probed = false;
    const { level, ratio } = this.now;
    const next: Step | null = this.now.fine
      ? { level, ratio: this.maxRatio }
      : ratio > 1.55
        ? { level, ratio: 1.5 }
        : level === 'full'
          ? { level: 'mid', ratio }
          : ratio > 1.01
            ? { level, ratio: Math.max(1, ratio * QUALITY.step) }
            : level === 'mid'
              ? { level: 'lite', ratio }
              : ratio > QUALITY.minPixelRatio
                ? { level, ratio: QUALITY.minPixelRatio }
                : null;
    if (!next) return;
    steps.push(next);
    this.apply();
  }
  /** 場所が替わった。その場所で前に決めた段にする */
  enter(place: string) {
    this.place = place;
    this.sum = this.count = this.calm = this.climbs = 0;
    this.probed = false;
    if (this.fixedRatio === null) this.apply();
  }
  private get steps() {
    let s = this.places.get(this.place);
    if (!s) this.places.set(this.place, (s = []));
    return s;
  }
  private get now(): Step {
    const s = this.steps;
    const { level } = planOf(this.quality ?? 'auto'),
      dpr = window.devicePixelRatio || 1;
    if (s.length) return s[s.length - 1];
    // 画面の細かい端末で、街や職場が重くなかったなら、戦いは画面そのままの細かさで描く
    if (this.place === 'fight' && level === 'full' && dpr > 2 && [...this.places.values()].every((q) => !q.length))
      return { level, ratio: Math.min(dpr, QUALITY.fineRatio), fine: true };
    return { level, ratio: this.maxRatio };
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
