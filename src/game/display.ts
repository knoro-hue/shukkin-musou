import * as THREE from 'three';
import { GRADES } from '../config/look';
import { cheapShadows } from '../render/materials';
import { Post } from '../render/post';
import { Shade } from '../render/shade';
import { ART, FIRST_PARTS, BACK, GLOW, HUMAN, ROOM_BACK, NEAR, TIER, VIVID, type Parts } from '../render/tier';

/** 練習で描く物だけを写す層 */
const DRILL = 30;
type Kept = { usedTimes: number; kept?: boolean; cacheKey: string };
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
    this.ratio = this.goal;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.post.reset();
  }

  /** 主人公を近くで見せる場面か */ keen = false;
  private best = VIVID.ratio;
  private spent = { n: 0, ms: 0 };
  private get goal() {
    const { level, ratio } = this.grade;
    return (
      this.fixedRatio ??
      (this.keen && level === 'full' ? Math.max(ratio, Math.min(this.best, window.devicePixelRatio || 1)) : ratio)
    );
  }
  /** 画面をいちばん細かくする・戻す。描く先を作り直すので、場面の切れ目で呼ぶ */
  vivid(on: boolean, cap = 60) {
    if (this.keen === on) return;
    this.keen = on;
    const { n, ms } = this.spent;
    // 間に合っていなければ、次の場面から少し下げる。見せている途中では変えない
    if (!on && n > 20 && ms / n > (1000 / Math.min(60, cap || 60)) * VIVID.late)
      this.best = Math.max(this.grade.ratio, Math.min(this.best, window.devicePixelRatio || 1) * VIVID.step);
    this.spent = { n: 0, ms: 0 };
    if (this.goal !== this.ratio) this.resize();
  }
  /** 近くで見せている間の、1コマの長さを数える */
  clock(ms: number) {
    if (!this.keen || ms > 200) return;
    this.spent.n++;
    this.spent.ms += ms;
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
    const { level } = this.grade;
    this.shade.size = level === 'full' ? 1536 : 1024;
    if (level === this.post.level && this.goal === this.ratio) return;
    this.post.level = level;
    NEAR.on = level === 'full';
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

  private drilled = new WeakSet<object>();
  /**
   * 技の光や残像は、隠れたまま待っている。初めて見せる瞬間に、描画装置の側の用意で止まらないよう、画面の外で一度だけ描いておく。
   * 数個ずつ進め、間で go を確かめる。go を渡さなければ、幕の裏などで一度に済ませる
   */
  async rehearse(scene: THREE.Scene, roots: THREE.Object3D[], cam: THREE.Camera, go?: (k: number) => boolean, per = 4) {
    const L: THREE.Object3D[] = [];
    for (const g of roots)
      g.traverse((o) => {
        if (materials(o).length && !this.drilled.has(o)) L.push(o);
      });
    for (let i = 0; i < L.length; i += go ? per : L.length) {
      if (go && !go(i / L.length)) return false;
      this.drill(scene, L.slice(i, go ? i + per : L.length), cam);
      if (go) await new Promise((done) => setTimeout(done, 16));
    }
    return true;
  }
  private drill(scene: THREE.Scene, L: THREE.Object3D[], cam: THREE.Camera) {
    const r = this.renderer,
      eye = cam.clone(),
      undo: (() => void)[] = [],
      // 遠くの空の果てから見る。形は全部画面の外に出るので、塗る手間はかからない
      lights: THREE.Object3D[] = [];
    eye.position.y += 1e5;
    eye.updateMatrixWorld(true);
    eye.layers.set(DRILL);
    scene.traverse((o) => {
      if ((o as THREE.Light).isLight) lights.push(o);
    });
    for (const o of lights) {
      o.layers.enable(DRILL);
      undo.push(() => o.layers.disable(DRILL));
    }
    for (const o of L) {
      const { frustumCulled } = o,
        n = o as THREE.InstancedMesh,
        g = n.geometry as THREE.InstancedBufferGeometry;
      this.drilled.add(o);
      o.frustumCulled = false;
      const soft = o.layers.isEnabled(GLOW);
      if (!soft) o.layers.enable(DRILL);
      undo.push(() => {
        o.frustumCulled = frustumCulled;
        o.layers.disable(DRILL);
      });
      if (n.isInstancedMesh && !n.count) {
        n.count = 1;
        undo.push(() => (n.count = 0));
      }
      if (g.isInstancedBufferGeometry && !g.instanceCount) {
        g.instanceCount = 1;
        undo.push(() => (g.instanceCount = 0));
      }
      for (let q: THREE.Object3D | null = o; q; q = q.parent)
        if (!q.visible) {
          const p = q;
          p.visible = true;
          undo.push(() => (p.visible = false));
        }
    }
    const sky = scene.background,
      auto = r.autoClear;
    scene.background = null;
    r.autoClear = false;
    const within = (o: THREE.Object3D, top: THREE.Object3D | null | undefined) => {
      for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q === top) return true;
      return false;
    };
    const air = this.post.air?.scene,
      soft = (o: THREE.Object3D) => o.layers.isEnabled(GLOW);
    if (L.some((o) => !soft(o) && !within(o, air))) this.post.target(() => r.render(scene, eye));
    if (L.some(soft)) {
      eye.layers.set(GLOW);
      this.post.target(() => r.render(scene, eye), 'mist');
      eye.layers.set(DRILL);
    }
    if (air && L.some((o) => within(o, air))) this.post.target(() => r.render(air, eye), 'air');
    scene.background = sky;
    r.autoClear = auto;
    for (const f of undo.reverse()) f();
  }

  /**
   * いちど作ったプログラムを、捨てずに取っておく。場所ごとに作り直す自前の塗り（水面やテレビなど）は、
   * 作り直すたびに別物になって使い回せないので、取っておかない
   */
  private keep() {
    for (const p of (this.renderer.info.programs ?? []) as unknown as Kept[]) {
      if (p.kept || (/^\d/.test(p.cacheKey) && !p.cacheKey.includes('MTOON'))) continue;
      p.kept = true;
      p.usedTimes++;
    }
  }
  /** 場所ごとの、灯りだけの写し */ private rigs: THREE.Scene[] = [];
  /** いまの場所の灯りを覚える。人物のプログラムを、そこへ行く前に組み立てるのに使う */
  rig(scene: THREE.Scene) {
    const s = new THREE.Scene();
    s.fog = scene.fog;
    s.environment = scene.environment;
    scene.traverseVisible((o) => (o as THREE.Light).isLight && s.add(o.clone(false)));
    this.rigs.push(s);
  }
  /** 人物の塗りを、全部の場所の分、先に組み立てる。場所や戦いへ移るときに待たせない */
  async foresee(who: THREE.Object3D, cam: THREE.Camera, go = () => true) {
    for (const s of this.rigs) {
      if (!go()) return;
      await this.post.target(() => this.renderer.compileAsync(who, cam, s));
      this.keep();
      await new Promise((done) => setTimeout(done, 0));
    }
    await this.meet(go);
  }
  private met = new WeakSet<object>();
  /** 組み立てたプログラムは、初めて使うときにも中身の確かめで待たされる。少しずつ先に済ませる。go が false を返したらやめる */
  async meet(go: (k: number) => boolean) {
    const L = [...(this.renderer.info.programs ?? [])] as unknown as (Kept & {
      isReady(): boolean;
      getUniforms(): unknown;
    })[];
    for (const [i, p] of L.entries()) {
      if (this.met.has(p) || p.usedTimes < 1 || !p.isReady()) continue;
      this.met.add(p);
      p.getUniforms();
      await new Promise((done) => setTimeout(done, 16));
      if (!go((i + 1) / L.length)) return false;
    }
    return true;
  }
  /** 使う材質のプログラムと画像を、画面に出す前に用意する。いちど作ったプログラムは捨てない */
  prepare(scene: THREE.Scene, cam: THREE.Camera): Promise<unknown> {
    const r = this.renderer;
    const done = this.post.target(() => r.compileAsync(scene, cam));
    this.keep();
    scene.traverse((o) => {
      for (const m of materials(o)) {
        const map = (m as THREE.MeshLambertMaterial).map;
        if (map?.image) r.initTexture(map);
      }
    });
    return done;
  }
}
