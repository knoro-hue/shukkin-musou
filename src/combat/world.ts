import { Cat } from '../player/cat';
import { Salon } from '../render/salon';
import * as THREE from 'three';
import { MAX_FOES, PLAYER } from '../config/tuning';
import { inShape, type Shape } from './shapes';
import { HeroShots } from './heroshots';
import { Projectiles } from './projectiles';
import { Effects, type Mark } from '../render/effects';
import { CameraRig } from '../render/camera';
import type { Element } from '../config/look';
import { SUN } from '../render/materials';
import { audio, vibrate } from '../audio/audio';
import type { Foe } from '../enemy/foe';
import type { Player } from '../player/player';
import type { Stage, Prop } from '../stage/stage';
import type { Key } from '../config/moves';
import type { RunStats } from '../save/save';

const DARK = new THREE.Color(0x0a0818);
/** 予告中の攻撃。表示・見切り判定・画面外の矢印に使う */
export interface Threat {
  shape: Shape;
  t: number;
  total: number;
  owner: Foe | null;
  mark: Mark | null;
  alive: boolean;
  color: number;
}
export interface Zone {
  x: number;
  z: number;
  r: number;
  life: number;
  tick: number;
  dmg: number;
  every: number;
  mark: Mark | null;
}

/** 練習で数える操作。chain は弱から強へつなげたとき */
export type Practice = 'light' | 'chain' | 'dodge' | 'skill';
/** 戦闘側から画面表示へ伝えること */
export interface WorldEvents {
  popup(text: string, x: number, y: number, z: number, cls?: string): void;
  toast(text: string, sec?: number): void;
  cutin(title: string, line: string, el: Element): void;
  /** 必殺技の前の映像 */
  arte(title: string, line: string, el: Element): void;
  combo(n: number): void;
  /** 出した技。k は押したボタン、first は連続の最初 */
  move(name: string, k: Key, first: boolean): void;
  foeDown(f: Foe): void;
  /** 戦う相手がいない所で技を出した。近くの人を敵に変える */
  provoke(x: number, z: number, dir: number, reach: number): void;
  /** 狙いを付けられる近くの人 */
  bystander(x: number, z: number, dir: number): { x: number; z: number } | null;
  playerDown(): void;
  /** 倒れる直前に回復できたら true */
  rescue(): boolean;
  finisher(f: Foe): void;
  tutorial(kind: Practice): void;
}

/** 戦闘に関わる全ての物と、その間のやり取り */
export class World {
  readonly scene = new THREE.Scene();
  readonly fx = new Effects();
  readonly shots = new Projectiles();
  /** 主人公の飛び道具 */ readonly mine = new HeroShots();
  readonly cam = new CameraRig();
  stage!: Stage;
  player!: Player;
  foes: Foe[] = [];
  threats: Threat[] = [];
  zones: Zone[] = [];
  stats!: RunStats;
  time = 0;
  /** 練習中：敵は攻めず、双方ダメージなし */
  practice: null | 'calm' | 'dodge' = null;
  maxAttackers = 1;
  /** 結界の中。街や部屋を隠す */ realm = false;
  /** 主人公選びの部屋 */ private room = new Salon();
  private base = { sky: 1, sun: 1, fog: new THREE.Color(), near: 24, far: 80 };
  private attackers = new Set<Foe>();
  private attackGap = 0;
  private comboT = 0;
  /** オトモの猫 */ readonly cat = new Cat(this);
  /** 強くなって戻った相手の威力 */ fierce = 1;
  combo = 0;
  events!: WorldEvents;
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
  /** 太陽。outdoor() で影を切り替える */
  readonly sun = new THREE.DirectionalLight(0xffffff, 1.9);

  constructor() {
    this.sun.position.set(4, 9, 6);
    this.scene.add(this.hemi, this.sun, this.fx.group, this.shots.group, this.mine.group, this.room.group);
    this.scene.background = new THREE.Color(0x88c8f0);
    this.scene.fog = new THREE.Fog(0x88c8f0, 30, 90);
  }

  get living() {
    return this.foes.filter((f) => f.alive);
  }
  get slotsLeft() {
    return MAX_FOES - this.living.length;
  }

  // --- 攻撃権：同時に攻撃する敵の数を制限する ---
  requestAttack(f: Foe): boolean {
    if (this.attackers.has(f)) return true;
    if (this.attackers.size >= this.maxAttackers || this.attackGap > 0) return false;
    this.attackers.add(f);
    return true;
  }
  releaseAttack(f: Foe, gap = 0.45) {
    if (this.attackers.delete(f)) this.attackGap = Math.max(this.attackGap, gap / this.maxAttackers);
  }
  get attackerCount() {
    return this.attackers.size;
  }

  // --- 予告と命中 ---
  threat(shape: Shape, total: number, owner: Foe | null, color = 0xff1808): Threat {
    const t: Threat = { shape, t: 0, total, owner, mark: this.fx.mark(), alive: true, color };
    this.threats.push(t);
    return t;
  }
  cancelThreats(owner: Foe) {
    for (const t of this.threats) if (t.owner === owner) t.alive = false;
  }
  strike(
    shape: Shape,
    dmg: number,
    sx: number,
    sz: number,
    o: { knock?: number; root?: number; gauge?: number; down?: boolean } = {},
  ) {
    if (!inShape(shape, this.player.x, this.player.z, PLAYER.radius * 0.5)) return 'miss' as const;
    return this.player.receive(dmg, sx, sz, o);
  }
  addZone(x: number, z: number, r: number, life: number, every: number, dmg: number) {
    this.zones.push({ x, z, r, life, tick: 0.25, dmg, every, mark: this.fx.mark() });
    this.fx.floorStamp(x, z, r * 0.8, life);
  }

  // --- 器物 ---
  hitProps(x: number, z: number, r: number, dmg: number) {
    for (const p of this.stage.props) {
      if (!p.alive) continue;
      const hx = p.box ? Math.max(p.box.minX, Math.min(x, p.box.maxX)) : p.x,
        hz = p.box ? Math.max(p.box.minZ, Math.min(z, p.box.maxZ)) : p.z;
      if (Math.hypot(hx - x, hz - z) > r) continue;
      // 机の上のモニターが先に壊れる
      this.damageProp(p.child?.alive ? p.child : p, dmg);
    }
  }
  private damageProp(p: Prop, dmg: number) {
    const broke = this.stage.damageProp(p, dmg);
    this.fx.debris(p.x, p.z, p.spec.h, broke ? 14 : 3, p.spec.color);
    if (broke) {
      if (p.child?.alive) this.damageProp(p.child, 999);
      audio.sfx('break');
      this.fx.papers(p.x, p.spec.h, p.z, 6);
      this.addCost(p.spec.cost, p.x, p.spec.h, p.z);
    } else audio.sfx('hit');
  }
  addCost(yen: number, x: number, y: number, z: number) {
    this.stats.damageCost += yen;
    this.events.popup(`-¥${yen.toLocaleString()}`, x, y + 0.4, z, 'cost');
  }

  // --- 手応え ---
  addCombo() {
    this.combo++;
    this.comboT = 2.4;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    this.events.combo(this.combo);
  }
  breakCombo() {
    if (this.combo) {
      this.combo = 0;
      this.events.combo(0);
    }
  }
  impact(x: number, y: number, z: number, heavy: boolean, stop: number, shake: number) {
    this.fx.blaze.hit(x, y, z, heavy, this.player.element);
    if (heavy) this.fx.punch(0.35);
    this.fx.hitStop(stop);
    this.fx.addShake(shake);
    if (this.fx.shakeOn) this.cam.hit(heavy);
    if (heavy) {
      this.fx.ring(x, z, 2.6, this.player.element.b);
      vibrate(35);
    } else vibrate(12);
    audio.sfx(heavy ? 'heavy' : 'hit');
  }

  update(dt: number) {
    this.time += dt;
    this.attackGap = Math.max(0, this.attackGap - dt);
    if (this.combo && !this.practice && (this.comboT -= dt) <= 0) this.breakCombo();
    for (const f of this.attackers) if (!f.alive) this.attackers.delete(f);

    // 見切り成功直後は、主人公だけ少し速く動ける
    this.player.update(this.fx.slowing && this.player.perfectT > 0 ? dt * 2.1 : dt);
    // 必殺技の間、相手と相手の攻撃はゆっくり進む
    const slow = this.player.special?.pending ? dt * 0.3 : dt;
    for (const f of this.foes) f.update(slow);
    this.separate();
    for (const f of this.foes)
      if (f.gone) {
        this.scene.remove(f.model.group);
        f.dispose();
      }
    this.foes = this.foes.filter((f) => !f.gone);

    for (const t of this.threats) {
      t.t += slow;
      if (t.t >= t.total + 0.06) t.alive = false;
      if (t.mark) {
        if (t.alive) this.fx.setMark(t.mark, t.shape, Math.min(1, t.t / t.total), this.time, t.color);
        else this.fx.free(t.mark);
      }
    }
    this.threats = this.threats.filter((t) => t.alive);
    for (const z of this.zones) {
      z.life -= dt;
      z.tick -= dt;
      if (z.mark) {
        if (z.life > 0) this.fx.setMark(z.mark, { kind: 'circle', x: z.x, z: z.z, r: z.r }, 0, this.time, 0xff40a0);
        else this.fx.free(z.mark);
      }
      if (z.tick <= 0 && Math.hypot(this.player.x - z.x, this.player.z - z.z) < z.r) {
        if (this.player.receive(z.dmg, z.x, z.z, { light: true }) === 'hit') z.tick = z.every;
      }
    }
    this.zones = this.zones.filter((z) => z.life > 0);
    this.mine.update(dt, this);
    this.shots.update(dt, this);
    this.cat.update(dt, this.foes.some((f) => f.alive) && !this.practice);
    this.fx.update(dt);
  }

  /** 体の重なりを押し分け、必ず動ける範囲へ戻す */
  private separate() {
    const fs = this.foes.filter((f) => f.solid);
    for (let i = 0; i < fs.length; i++) {
      const a = fs[i];
      for (let j = i + 1; j < fs.length; j++) {
        const b = fs[j],
          dx = b.x - a.x,
          dz = b.z - a.z,
          d = Math.hypot(dx, dz) || 0.01,
          o = a.radius + b.radius - d;
        if (o <= 0) continue;
        const ka = a.isBoss ? 0 : b.isBoss ? 1 : 0.5;
        a.x -= (dx / d) * o * ka;
        a.z -= (dz / d) * o * ka;
        b.x += (dx / d) * o * (1 - ka);
        b.z += (dz / d) * o * (1 - ka);
      }
      const p = this.player;
      if (!p.passThrough) {
        const dx = p.x - a.x,
          dz = p.z - a.z,
          d = Math.hypot(dx, dz) || 0.01,
          o = a.radius + p.radius - d;
        if (o > 0) {
          p.x += (dx / d) * o;
          p.z += (dz / d) * o;
        }
      }
    }
    for (const f of fs) this.stage.move(f, f.radius);
    this.stage.move(this.player, this.player.radius);
  }

  /** 登場中の敵・弾・予告を全て片付ける */
  clearCombat() {
    for (const f of this.foes) {
      this.scene.remove(f.model.group);
      f.dispose();
    }
    this.foes = [];
    this.clearHazards();
    this.attackers.clear();
    this.attackGap = 0;
    this.combo = 0;
  }
  clearHazards() {
    for (const t of this.threats) if (t.mark) this.fx.free(t.mark);
    for (const z of this.zones) if (z.mark) this.fx.free(z.mark);
    this.threats = [];
    this.zones = [];
    this.shots.clear();
    this.mine.clear();
  }
  /** 街を隠し、主人公選びの部屋にする */
  salon(on: boolean, x = 0, z = 0) {
    if (on || this.room.group.visible) this.realm = on;
    this.room.show(on, x, z);
  }
  /** 必殺技の間、周りを暗くして光を引き立てる */
  mood(real = 0) {
    this.room.update(real);
    // 戦いの間は景色を少し沈ませ、光と人物を目立たせる
    this.tense += ((this.living.length ? 1 : 0) - this.tense) * (1 - Math.exp(-2.5 * real));
    const k = this.realm ? 0.35 : Math.max(this.fx.blaze.dim, Math.min(0.75, this.fx.kick * 1.8), this.tense * 0.42),
      b = this.base,
      f = this.scene.fog as THREE.Fog;
    this.hemi.intensity = b.sky * (1 - 0.8 * k);
    this.sun.intensity = b.sun * (1 - 0.72 * k);
    f.color.copy(b.fog).lerp(DARK, k);
    f.near = b.near + (6 - b.near) * k;
    f.far = b.far + (55 - b.far) * k * (b.far > 90 ? 0.8 : 1);
    (this.scene.background as THREE.Color).copy(f.color);
    if (this.stage) this.stage.hide(this.realm, this.fx.blaze.dim > 0.02);
    this.fx.blaze.follow(this.cam.cam.position.x, this.cam.cam.position.z);
  }
  /** 屋外だけ、動かない街の影を1回だけ描いて使い回す */
  tense = 0;
  private shadowAt = 0;
  private shadowM = new THREE.Matrix4();
  private shadowNew = true;
  private drop = new THREE.Matrix4();
  /** 街の影だけを、画面に出す前に描いておく。最初の1コマに影と景色が重なって重くなるのを防ぐ */
  bake(r: THREE.WebGLRenderer) {
    const t = new THREE.WebGLRenderTarget(1, 1),
      c = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02),
      old = r.getRenderTarget();
    c.position.set(0, -500, 0);
    c.lookAt(0, -900, 1);
    c.updateMatrixWorld();
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(t);
    r.render(this.scene, c);
    r.setRenderTarget(old);
    t.dispose();
    this.shade();
  }
  /** 街の影は最初に1回だけ描く。階を上がって景色を下げた分、影の参照もずらす。描画のあとに呼ぶ */
  shade() {
    if (!this.sun.castShadow || !this.stage) return;
    if (this.shadowNew) {
      this.shadowNew = false;
      this.shadowM.copy(this.sun.shadow.matrix);
      this.shadowAt = this.stage.base;
    }
    this.sun.shadow.matrix
      .copy(this.shadowM)
      .multiply(this.drop.makeTranslation(0, this.stage.base - this.shadowAt, 0));
  }
  outdoor(on: boolean) {
    this.shadowNew = true;
    const s = this.sun;
    s.castShadow = on;
    this.base.sun = s.intensity = on ? 2.5 : 1.9;
    this.base.sky = this.hemi.intensity = on ? 2.5 : 2.2;
    SUN.value.set(on ? 0.34 : 0.3, on ? 0.29 : 0.42);
    if (!on) {
      s.position.set(4, 9, 6);
      s.target.position.set(0, 0, 0);
      s.target.updateMatrixWorld();
      return;
    }
    s.position.set(-60 + 62, 180, -86 + 52);
    s.target.position.set(-60, 0, -86);
    s.target.updateMatrixWorld();
    const c = s.shadow.camera;
    c.left = -112;
    c.right = 112;
    c.top = 118;
    c.bottom = -118;
    c.near = 1;
    c.far = 330;
    c.updateProjectionMatrix();
    s.shadow.mapSize.set(4096, 4096);
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.12;
  }
  setLight(sky: number, ground: number, key: number, bg: number, near = 24, far = 80) {
    this.base.fog.set(bg);
    this.base.near = near;
    this.base.far = far;
    this.hemi.color.set(sky);
    this.hemi.groundColor.set(ground);
    this.sun.color.set(key);
    (this.scene.background as THREE.Color).set(bg);
    const f = this.scene.fog as THREE.Fog;
    f.color.set(bg);
    f.near = near;
    f.far = far;
  }
}
