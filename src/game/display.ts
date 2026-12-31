import * as THREE from 'three';
import { GRADES } from '../config/look';
import { QUALITY } from '../config/tuning';
import { cheapShadows } from '../render/materials';
import { Pace } from '../core/clock';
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
  private readonly pace = new Pace();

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

  private parts: Parts = { ...AUTO_PARTS };
  /** 人・技・地面・建物それぞれの画質にする。0 は自動 */
  setParts(p: Parts) {
    if ((Object.keys(p) as (keyof Parts)[]).every((k) => p[k] === this.parts[k])) return;
    this.parts = { ...p };
    this.places.clear();
    this.halves.clear();
    this.pace.reset();
    this.pace.beat = this.base;
    this.calm = this.climbs = this.trial = this.rest = 0;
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
    return this.parts[k] ? BACK[this.parts[k]] : indoor ? 1 : AUTO_BACK[this.post.level];
  }
  /** 設定と端末に合わせた画質にする */
  setQuality(quality: Quality) {
    if (this.quality === quality) return;
    const first = this.quality === null;
    const plan = planOf(quality);
    this.quality = quality;
    this.halves.clear();
    this.place = '';
    FINE.on = false;
    this.places.clear();
    this.pace.reset();
    this.calm = this.climbs = 0;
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
    this.places.clear();
    this.pace.reset();
    this.calm = this.climbs = 0;
    this.pace.beat = this.base = QUALITY.beat;
    this.halves.clear();
    this.probed = -1e9;
    this.place = '';
    FINE.on = false;
    for (const s of this.scenes) s.traverse((o) => materials(o).forEach((m) => (m.needsUpdate = true)));
    this.post.level = planOf(this.quality ?? 'auto').level;
    NEAR.on = this.post.level === 'full';
    this.shade.size = this.post.level === 'lite' ? 1024 : 2048;
    this.resize();
    if (this.parts.human) this.apply();
    this.post.warm();
  }
  /** 残りのコマ数。この間は描かずに、端末そのものの画面更新の間隔を測る */
  probing = 0;
  private beats: number[] = [];
  /** 端末の更新の間隔を最後に測った時刻（ms）。測る間は絵が止まるので、続けては測らない */ private probed = -1e9;
  /** 端末の更新の間隔（ms） */ private base: number = QUALITY.beat;
  /** 毎秒120回の画面でも、60回にそろえて描く場所 */ private halves = new Set<string>();
  get half() {
    return this.halves.has(this.place);
  }
  /** いまの細かさと段 */
  get state() {
    return `×${+this.ratio.toFixed(2)} ${{ full: '高', mid: '中', lite: '低', off: '低' }[this.post.level]}`;
  }
  private place = '';
  private places = new Map<string, Step[]>();
  private calm = 0;
  private climbs = 0;
  /** 1段軽くする前の、1コマの長さ。効いたかを確かめている間だけ持つ */ private trial = 0;
  /** そこから軽くした段の数 */ private tries = 0;
  /** 軽くしても効かなかったので、この時刻までは軽くしない */ private rest = 0;
  /** 今の場所の段を、全部戻す */
  private restore() {
    this.steps.length = 0;
    this.trial = 0;
    this.calm = this.climbs = 0;
    this.rest = performance.now() + QUALITY.rest;
    this.apply();
    journal.note(`画質を戻す（下げても効かない） ${this.state}`);
  }
  /**
   * 重い状態が続いたら1段ずつ軽くし、落ち着いたら1段ずつ戻す。段は場所ごとに覚える。
   * 省電力や埋め込み表示で毎秒30回に抑えられた端末では、重いのではなく更新が遅いだけなので、先に見分ける
   */
  watch(ms: number, place = '') {
    if (this.fixedRatio !== null) return;
    // 人物の画質を自分で決めたときは、勝手に変えない
    if (this.parts.human && !this.probing) {
      if (place !== this.place) this.enter(place);
      return;
    }
    if (this.probing) {
      this.beats.push(ms);
      if (--this.probing) return;
      const s = this.beats.slice(3).sort((a, b) => a - b);
      this.base = Math.max(QUALITY.fastBeat, s[s.length >> 1]);
      this.pace.beat = this.half ? Math.max(QUALITY.beat, this.base) : this.base;
      this.pace.reset();
      this.probed = performance.now();
      return;
    }
    if (place !== this.place) {
      this.enter(place);
      return;
    }
    const mark = this.pace.add(ms),
      { steps } = this;
    if (!mark) return;
    // 毎秒120回で動ける画面なら、そちらを目標にする
    if (this.pace.fast && !this.half && this.base > QUALITY.quick) {
      this.pace.beat = this.base = QUALITY.fastBeat;
      return;
    }
    if (mark === 'fine') {
      this.trial = 0;
      if (steps.length && this.climbs < 6 && ++this.calm > QUALITY.calm * 2 ** this.climbs) {
        steps.pop();
        this.calm = 0;
        this.climbs++;
        this.apply();
        journal.note(`画質を上げる ${this.state}`);
      }
      return;
    }
    this.calm = 0;
    if (mark === 'even' || performance.now() < this.rest) return;
    const { mean } = this.pace;
    // 何段か軽くしても1コマが縮まない。絵を粗くするだけ損なので、元へ戻す。画面の更新に合わせて待つ分があるので、1段だけでは分からない
    if (this.trial && mean <= this.trial * QUALITY.worth) this.trial = 0;
    if (this.trial && this.tries >= QUALITY.tries && mean > this.trial * QUALITY.worth) {
      this.restore();
      return;
    }
    if (performance.now() - this.probed > QUALITY.again) {
      journal.note('更新の間隔を測る');
      this.probing = 11;
      this.beats = [];
      return;
    }
    // 見た目の差が小さい順に、細かさ → 光と影 と軽くする
    const { level, ratio } = this.now;
    // 毎秒120回に届かないときは、ここまで軽くしてだめなら、絵を戻して毎秒60回にそろえる。ばらつくより滑らかに見える
    if (this.base < QUALITY.quick && !this.half && ratio < 1.51 && level !== 'full' && this.quality !== 'smooth') {
      this.halves.add(this.place);
      steps.length = 0;
      this.pace.beat = QUALITY.beat;
      this.apply();
      return;
    }
    const next: Step | null =
      ratio > 1.51
        ? { level, ratio: Math.max(1.5, ratio * QUALITY.step) }
        : level === 'full'
          ? { level: 'mid', ratio }
          : ratio > 1.01
            ? { level, ratio: Math.max(1, ratio * QUALITY.step) }
            : level === 'mid'
              ? { level: 'lite', ratio }
              : ratio > QUALITY.minPixelRatio
                ? { level, ratio: QUALITY.minPixelRatio }
                : null;
    if (!next) {
      this.restore();
      return;
    }
    if (!this.trial) {
      this.trial = mean;
      this.tries = 0;
    }
    this.tries++;
    steps.push(next);
    this.apply();
    journal.note(`画質を下げる ${this.state}`);
  }
  /** 場所が替わった。その場所で前に決めた段にする */
  enter(place: string) {
    this.place = place;
    this.pace.reset();
    this.pace.beat = this.half ? Math.max(QUALITY.beat, this.base) : this.base;
    this.calm = this.climbs = this.trial = 0;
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
      dpr = window.devicePixelRatio || 1,
      own = this.parts.human ? HUMAN[this.parts.human] : null;
    if (own) return { level: own.level, ratio: Math.min(own.ratio, dpr), fine: own.level === 'full' };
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
