import { Cat } from '../player/cat';
import { Loot } from '../render/loot';
import { Salon } from '../render/salon';
import * as THREE from 'three';
import { MAX_FOES } from '../config/tuning';
import { Effects } from '../render/effects';
import { CameraRig } from '../render/camera';
import { TEXT } from '../config/dialogue';
import type { ArenaLook } from '../config/arenas';
import { LIGHT, type Element, type ElementKind } from '../config/look';
import { CASTER, type Shade } from '../render/shade';
import { audio, vibrate } from '../audio/audio';
import type { Foe } from '../battle/foe';
import type { Player } from '../player/player';
import type { Stage, Prop } from '../stage/stage';
import { Fight } from '../battle/fight';
import type { RunStats } from '../save/save';

/** 属性の見た目と、強い一撃に重ねる音 */
const ELEMENT_SOUND = {
  fire: 'fire',
  water: 'ice',
  bolt: 'bolt',
  wind: 'wind',
  earth: 'earth',
  plasma: 'bolt',
  light: 'light',
} as const satisfies Record<ElementKind, string>;

const DARK = new THREE.Color(0x0a0818);
/** 練習で数える操作 */
export type Practice = 'command' | 'skill' | 'guard';
/** 戦闘側から画面表示へ伝えること */
export interface WorldEvents {
  popup(text: string, x: number, y: number, z: number, cls?: string): void;
  toast(text: string, sec?: number): void;
  cutin(title: string, line: string, el: Element): void;
  /** 詠唱と決め台詞の字幕。hit は決め台詞 */
  verse(text: string, hit: boolean): void;
  /** 必殺技の前の映像 */
  arte(title: string, line: string, el: Element): void;
  combo(n: number): void;
  /** 出した技。first は連続の最初 */
  move(name: string, first: boolean): void;
  /** 主人公の番が来た */
  myTurn(): void;
  /** 敵が出す技 */
  act(who: string, name: string, heavy: boolean): void;
  foeDown(f: Foe): void;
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
  readonly loot = new Loot(() => audio.sfx('coin'));
  readonly cam = new CameraRig();
  stage!: Stage;
  player!: Player;
  foes: Foe[] = [];
  stats!: RunStats;
  time = 0;
  /** 練習中：双方ダメージなし。calm の間は、敵が攻めない */
  practice: null | 'calm' = null;
  /** ターン制の戦い。戦っていない間は null */ fight: Fight | null = null;
  /** 結界の中。街や部屋を隠す */ realm = false;
  /** 主人公選びの部屋 */ private room = new Salon();
  private base = { sky: 1, sun: 1, fog: new THREE.Color(), near: 24, far: 80 };
  /** オトモの猫 */ readonly cat = new Cat(this);
  combo = 0;
  events!: WorldEvents;
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
  /** 太陽。outdoor() で影を切り替える */
  readonly sun = new THREE.DirectionalLight(0xffffff, 1.9);

  constructor() {
    this.sun.position.set(4, 9, 6);
    // 影を描くときも同じ明かりを数えさせ、材質の作り直しを防ぐ
    this.sun.layers.enable(CASTER);
    this.hemi.layers.enable(CASTER);
    this.scene.add(this.hemi, this.sun, this.fx.group, this.loot.group, this.room.group);
    this.fx.blaze.light = (x, z, r, c, k) => this.stage?.lit?.glow(x, z, r, c, k);
    this.scene.background = new THREE.Color(0x88c8f0);
    this.scene.fog = new THREE.Fog(0x88c8f0, 30, 90);
  }

  get living() {
    return this.foes.filter((f) => f.alive);
  }
  get slotsLeft() {
    return MAX_FOES - this.living.length;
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
    } else audio.sfx('break');
  }
  addCost(yen: number, x: number, y: number, z: number) {
    this.stats.damageCost += yen;
    this.events.popup(`-¥${yen.toLocaleString()}`, x, y + 0.4, z, 'cost');
  }

  // --- 手応え ---
  addCombo() {
    this.combo++;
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
    const p = this.player,
      el = p.hue;
    this.fx.blaze.hit(x, y, z, heavy, el);
    this.stage.lit?.glow(x, z, heavy ? 4.2 : 2.2, el.a, heavy ? 1.9 : 0.7);
    if (heavy) {
      this.fx.punch(0.35);
      this.fx.shock(x, y, z);
    }
    this.fx.hitStop(stop);
    this.fx.addShake(shake);
    if (this.fx.shakeOn) this.cam.hit(heavy);
    if (heavy) {
      this.fx.ring(x, z, 2.6, el.b);
      vibrate(35);
    } else vibrate(12);
    audio.sfx(heavy ? 'heavy' : 'hit');
    // 技の強い一撃には、属性の音を重ねる
    if (heavy && el === p.element) audio.cue(`el.${ELEMENT_SOUND[p.element.kind]}`, 0.5, 1, 0.03);
  }

  /** 吹き飛んだ敵が場の端に当たった */
  crash(x: number, z: number, dmg: number) {
    const el = this.player.hue;
    this.fx.blaze.dome(x, 1.1, z, 1.9, el, 0.35);
    this.fx.blaze.crack(x, z, 1.8, el, 1.6);
    this.fx.debris(x, z, 1.6, 16, 0x9aa8c8);
    this.fx.shock(x, 1.1, z);
    this.fx.hitStop(0.07);
    this.fx.addShake(0.4);
    this.stage.lit?.glow(x, z, 4, el.b, 1.8);
    if (dmg >= 1) this.events.popup(String(Math.round(dmg)), x, 2.4, z, 'dmg big');
    this.events.popup(TEXT.crash, x, 3.1, z, 'perfect');
    audio.sfx('break');
    audio.cue('crack', 0.9);
    vibrate(40);
  }

  update(dt: number) {
    this.time += dt;
    audio.arm = this.player.styleId;
    this.fight?.update(dt);
    this.player.magic.update(dt);
    this.player.update(dt);
    // 必殺技の間、相手はゆっくり動く
    const slow = this.player.special?.pending ? dt * 0.3 : dt;
    for (const f of this.foes) f.update(slow);
    for (const f of this.foes)
      if (f.gone) {
        this.scene.remove(f.model.group);
        f.dispose();
      }
    this.foes = this.foes.filter((f) => !f.gone);
    this.cat.update(dt, !!this.fight && this.living.length > 0);
    this.fx.update(dt);
    this.loot.update(dt, this.player, 0);
  }

  startFight(): Fight {
    this.endFight();
    return (this.fight = new Fight(this));
  }
  endFight() {
    this.fight?.end();
    this.fight = null;
    this.cam.shot = null;
    this.player.blade = null;
    this.player.ward(false);
  }
  /** 登場中の敵を全て片付ける */
  clearCombat() {
    this.endFight();
    for (const f of this.foes) {
      this.scene.remove(f.model.group);
      f.dispose();
    }
    this.foes = [];
    this.combo = 0;
  }
  /** 街を隠し、主人公選びの部屋にする */
  salon(on: boolean, x = 0, z = 0) {
    if (on || this.room.group.visible) this.realm = on;
    this.room.show(on, x, z);
  }
  /** 必殺技の間、周りを暗くして光を引き立てる */
  mood(real = 0) {
    this.room.update(real);
    const k = this.realm ? 0.35 : Math.max(this.fx.blaze.dim, Math.min(0.5, this.fx.kick * 1.2)),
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
    // 戦いの場は街の影の外に置いたことにする。影の設定を変えずに済み、材質を作り直さなくてよい
    this.sun.shadow.matrix
      .copy(this.shadowM)
      .multiply(this.drop.makeTranslation(this.indoor ? 9999 : 0, this.stage.base - this.shadowAt, 0));
  }
  private ray = new THREE.Vector3();
  private spot = new THREE.Vector3();
  /** 動く物の影を、主人公のまわりだけ描く。屋外は日が高いので、影が足元で潰れないよう少し傾ける */
  cast(shade: Shade) {
    const p = this.player.model.group.position,
      c = this.cam.cam;
    this.ray.copy(this.sun.position).sub(this.sun.target.position).normalize();
    if (this.indoor) this.spot.set(0, 0.6, 0);
    else {
      if (this.sun.castShadow) this.ray.set(this.ray.x * 1.9, 0.8, this.ray.z * 1.9);
      this.spot
        .set(p.x - c.position.x, 0, p.z - c.position.z)
        .setLength(2.6)
        .add(p);
    }
    shade.render(this.scene, this.spot, this.indoor ? 8 : 7, this.ray);
  }
  private indoor: { sun: THREE.Vector3; aim: THREE.Vector3; base: World['base'] } | null = null;
  /** 戦いの場の光に替える。null で元の場所の光へ戻す */
  arena(L: ArenaLook | null) {
    const s = this.sun,
      was = this.indoor;
    if (!L) {
      if (!was) return;
      this.indoor = null;
      s.position.copy(was.sun);
      s.target.position.copy(was.aim);
      this.base = was.base;
    } else {
      this.indoor ??= {
        sun: s.position.clone(),
        aim: s.target.position.clone(),
        base: { ...this.base, fog: this.base.fog.clone() },
      };
      s.position.set(...LIGHT.arena.from);
      s.target.position.set(0, 0, 0);
      this.base.sun = LIGHT.arena.sun;
      this.base.sky = LIGHT.arena.sky;
      this.setLight(
        L.sky,
        L.ground,
        L.key,
        new THREE.Color(L.horizon).lerp(new THREE.Color(L.zenith), 0.6).getHex(),
        14,
        62,
      );
    }
    s.target.updateMatrixWorld();
    this.shade();
  }
  outdoor(on: boolean) {
    this.shadowNew = true;
    const s = this.sun;
    s.castShadow = on;
    const L = on ? LIGHT.street : LIGHT.indoor;
    this.base.sun = s.intensity = L.sun;
    this.base.sky = this.hemi.intensity = L.sky;
    if (!on) {
      s.position.set(...LIGHT.indoor.from);
      s.target.position.set(0, 0, 0);
      s.target.updateMatrixWorld();
      return;
    }
    const [x, y, z] = LIGHT.street.from;
    s.position.set(-60 + x, y, -86 + z);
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
