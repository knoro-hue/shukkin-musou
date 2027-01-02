import * as THREE from 'three';
import { CAMERA, DASH } from '../config/tuning';
import { clamp, damp } from '../core/math';
import type { Box } from '../stage/collision';
import { tallFov } from './framing';

interface Pt {
  x: number;
  z: number;
}
/** これより下がれないと、主人公が近すぎて画面から外れる（m） */
const TIGHT = 1.9,
  U = new THREE.Vector3();
export interface Focus {
  x: number;
  y: number;
  z: number;
  dist: number;
  height: number;
  side?: number;
  /** 下のメニューに重ならないよう、見る相手を画面の上へ寄せる割合 */ shift?: number;
  /** 同じく、左へ寄せる割合 */ pan?: number;
  /** 0 で手前(+z)側から見る */ yaw?: number;
  /** 画角と傾き */ fov?: number;
  roll?: number;
  /** なめらかに追わず、この位置へそのまま置く */ hard?: boolean;
  /** 戦いの場の外まで引いてよい */ free?: boolean;
}

/**
 * 自動カメラ。歩いている間は主人公の後ろを追い、横へ倒すとその方向へ回り込む。
 * 戦闘中は奥(-z)を見下ろす向きへ戻し、敵が親指で隠れる画面下へ入らないよう前後にずらす。
 */
export class CameraRig {
  readonly cam = new THREE.PerspectiveCamera(CAMERA.fov, 390 / 844, 0.25, 260);
  private fx = 0;
  private fz = 0;
  private h: number = CAMERA.walk.height;
  private b: number = CAMERA.walk.back;
  private a: number = CAMERA.walk.ahead;
  private ly: number = CAMERA.walk.lookY;
  /** 演出用：ここを見る（null で通常） */
  focus: Focus | null = null;
  /** 奥義のカメラ。focus より優先し、戦闘の向きは変えない */ shot: Focus | null = null;
  private wasShot = false;
  /** なめらかにつながず、次のコマで切り替える */ cut() {
    this.snapNext = true;
  }
  /** カメラの向き。0 が奥(-z)向き */
  yaw = 0;
  private v = new THREE.Vector3();
  private look = new THREE.Vector3();
  private pos = new THREE.Vector3();
  private snapNext = true;
  half = 5;
  /** 戦いの間、主人公を画面の端へ寄せる向き。ボタンの反対側 */ hand = 1;
  /** 戦いの場にいる */ battle = false;
  boxes: readonly Box[] = [];
  room: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;

  get wide() {
    return Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.aspect;
  }
  resize(w: number, h: number) {
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  snap(yaw = 0) {
    this.snapNext = true;
    this.yaw = yaw;
  }
  private turnV = 0;
  /** ダッシュの勢い（0〜1）。画角を広げる */ rush = 0;
  /** 指でなぞったぶんだけ見回す */
  drag(px: number) {
    if (this.focus) return;
    this.yaw -= px * CAMERA.look;
  }
  /** 画面上の指の向き → 地面の向き */
  toWorld(x: number, y: number) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    return { x: x * c + y * s, y: -x * s + y * c };
  }

  /** 街の壁までの距離 */ ground: { dist(x: number, z: number): number } | null = null;
  /** 主人公の床から見た、その場所の床の高さ */ lift: (x: number, z: number) => number = () => 0;
  /** カメラを置ける所か */
  open(x: number, z: number) {
    return !this.blocked(x, z);
  }
  private blocked(x: number, z: number) {
    const r = this.room;
    return (
      (!!r && (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ)) ||
      (!!this.ground && this.ground.dist(x, z) < 0.35) ||
      this.boxes.some(
        (b) => b.tall && !b.off && x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3,
      )
    );
  }

  /** 主人公からその向きへ、壁に当たるまで下がれる距離 */
  private space(yaw: number): number {
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    let d = 0.35;
    while (d < this.b && !this.blocked(this.fx + s * (d + 0.25), this.fz + c * (d + 0.25))) d += 0.25;
    return Math.min(d, this.b);
  }
  update(dt: number, p: Pt, foes: (Pt & { isBoss: boolean; radius: number })[], stickX = 0, kick = 0, wide = 0) {
    const shot = this.shot;
    this.wasShot = !!shot;
    const fight = this.battle,
      big = foes.some((f) => f.radius > 1.2),
      m = big ? CAMERA.robot : fight ? CAMERA.fight : CAMERA.walk;
    let tx = p.x,
      tz = p.z;
    // 斜めや手前へ倒しても主人公の後ろへ付いて行くよう、横の傾きを強めに効かせる
    this.turnV =
      this.snapNext || fight || this.focus
        ? 0
        : damp(this.turnV, clamp(stickX * 1.5, -1, 1) * CAMERA.turn, CAMERA.turnDamp, dt);
    if (fight) {
      // 今の向きのまま見下ろす。手前方向を (s,c) とする
      const s = Math.sin(this.yaw),
        c = Math.cos(this.yaw);
      let sx = 0,
        sz = 0,
        n = 0,
        low = 0;
      for (const f of foes) {
        const d = Math.hypot(f.x - p.x, f.z - p.z);
        if (d > 12) continue;
        const k = f.isBoss ? 2 : 1;
        sx += f.x * k;
        sz += f.z * k;
        n += k;
        low = Math.max(low, (f.x - p.x) * s + (f.z - p.z) * c);
      }
      if (n) {
        tx = p.x * 0.62 + (sx / n) * 0.38;
        tz = p.z * 0.68 + clamp(sz / n, p.z - 5, p.z + 5) * 0.32;
      }
      const k = clamp(low - 1.2, 0, 4) * 0.8;
      tx += s * k;
      tz += c * k;
      if (this.room) tx = clamp(tx, -this.half * 0.5, this.half * 0.5);
    } else if (!this.focus) this.yaw -= this.turnV * dt;
    // ダッシュ中は、置いて行かれないよう追いかける力を強める
    const k = (fight ? CAMERA.damp : 9) + this.rush * 9;
    if (this.snapNext) {
      this.fx = tx;
      this.fz = tz;
      this.h = m.height;
      this.b = m.back;
      this.a = m.ahead;
      this.ly = m.lookY;
    }
    this.fx = damp(this.fx, tx, k, dt);
    this.fz = damp(this.fz, tz, k, dt);
    this.h = damp(this.h, m.height, 2.5, dt);
    this.b = damp(this.b, m.back, 2.5, dt);
    this.a = damp(this.a, m.ahead, 2.5, dt);
    this.ly = damp(this.ly, m.lookY, 2.5, dt);
    if (shot ?? this.focus) {
      const f = shot ?? this.focus!,
        y = f.yaw ?? 0,
        sd = f.side ?? 0;
      let d = f.dist;
      if ((!fight || shot) && !f.free) {
        const hit = (k: number) => this.blocked(f.x + Math.sin(y) * k, f.z + Math.cos(y) * k);
        let low = d;
        while (low > 1.2 && hit(low)) low -= 0.2;
        if (low < d) {
          // 刻みの分だけ前後に跳ばないよう、壁の手前の境目を細かく求める
          let high = Math.min(d, low + 0.2);
          for (let i = 0; i < 6; i++) {
            const mid = (low + high) / 2;
            if (hit(mid)) high = mid;
            else low = mid;
          }
          d = low;
        }
        // 寄るのも離れるのも、なめらかに
        this.pull =
          this.snapNext || !shot ? f.dist - d : damp(this.pull, f.dist - d, f.dist - d > this.pull ? 9 : 2.5, dt);
        d = f.dist - this.pull;
      }
      this.v.set(f.x + Math.sin(y) * d + Math.cos(y) * sd, f.height, f.z + Math.cos(y) * d - Math.sin(y) * sd);
      if (fight && !f.free) {
        // 戦いの場の壁の外へは出ない
        const r = Math.hypot(this.v.x, this.v.z);
        if (r > CAMERA.ring) {
          this.v.x *= CAMERA.ring / r;
          this.v.z *= CAMERA.ring / r;
        }
      }
      const e = this.snapNext || f.hard ? 1 : 1 - Math.exp(-(shot ? 22 : 9) * dt);
      this.pos.lerp(this.v, e);
      this.look.lerp(this.v.set(f.x, f.y, f.z), e);
    } else {
      const e = this.snapNext ? 1 : 1 - Math.exp(-(14 + this.rush * 14) * dt),
        s = Math.sin(this.yaw),
        c = Math.cos(this.yaw);
      // 壁に入る手前まで寄せる
      const room = fight ? this.b : this.space(this.yaw);
      // 壁を背にして近づきすぎるときは、主人公が画面から外れないよう、空いている側へ回り込む
      if (!fight && !this.focus && room < TIGHT) {
        let to = 0,
          best = room;
        for (const a of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5]) {
          const q = this.space(this.yaw + a);
          if (q > best + 0.35) [to, best] = [a, q];
          if (best >= TIGHT) break;
        }
        this.yaw += to * (this.snapNext ? 1 : 1 - Math.exp(-7 * dt));
      }
      const d = Math.min(room, this.b) * (1 - this.rush * DASH.near * clamp((room - 0.8) / 1.6, 0, 1)),
        // それでも近いときは、少し上から見下ろす
        up = fight ? 0 : clamp((1.5 - d) / 1.2, 0, 1) * 0.55;
      // 戦いでは肩越しに構え、正面の敵が主人公に隠れないようにする
      this.over = damp(this.over, fight ? CAMERA.over * this.hand : 0, this.snapNext ? 999 : 5, dt);
      const ox = c * this.over,
        oz = -s * this.over;
      this.v.set(this.fx + s * d + ox, this.h + up, this.fz + c * d + oz);
      if (this.room) {
        this.v.x = clamp(this.v.x, this.room.minX, this.room.maxX);
        this.v.z = clamp(this.v.z, this.room.minZ, this.room.maxZ);
      }
      if (fight) {
        const r = Math.hypot(this.v.x, this.v.z);
        if (r > CAMERA.ring) {
          this.v.x *= CAMERA.ring / r;
          this.v.z *= CAMERA.ring / r;
        }
      }
      this.pos.lerp(this.v, e);
      this.look.lerp(
        this.v.set(
          this.fx - s * this.a * (1 - up) + ox * 0.6,
          this.ly - up * 0.5,
          this.fz - c * this.a * (1 - up) + oz * 0.6,
        ),
        e,
      );
    }
    // 舞台の外から写す構図では、床の高さにしばられない
    if (!(shot ?? this.focus)?.free || fight) this.pos.y = Math.max(this.pos.y, this.lift(this.pos.x, this.pos.z) + 1);
    this.snapNext = false;
    this.cam.position.copy(this.pos);
    this.v.copy(this.look);
    // 回り込む途中で主人公の体を通り抜ける間は、頭の上へ逃げて、見下ろし続ける
    if (!fight && !shot && !this.focus) {
      const near = clamp((1.15 - Math.hypot(this.pos.x - p.x, this.pos.z - p.z)) / 0.8, 0, 1);
      this.cam.position.y += near * 1.1;
      this.v.lerp(U.set(p.x, this.ly - 0.3, p.z), near);
    }
    this.cam.lookAt(this.v);
    this.push = damp(this.push, clamp(-kick, 0, 1), 8, dt);
    wide = this.gape = damp(this.gape, wide * 0.5, 10, dt);
    const own = (shot ?? this.focus)?.fov,
      fov = tallFov(
        wide +
          (own
            ? own + this.push * 3
            : CAMERA.fov + this.push * 3 + (this.wasShot ? 6 : this.focus ? 0 : this.rush * DASH.fov)),
        this.cam.aspect,
      );
    if (Math.abs(fov - this.cam.fov) > 0.05) {
      this.cam.fov = fov;
      this.cam.updateProjectionMatrix();
    }
    const lean = (shot ?? this.focus)?.roll ?? 0;
    if (Math.abs(lean) > 0.001) this.cam.rotateZ(lean);
    // 主人公選びや命令を選ぶ間は、下の一覧に重ならないよう上へ寄せて写す
    const sh = (shot ?? this.focus)?.shift ?? 0,
      pan = (shot ?? this.focus)?.pan ?? 0;
    if (sh !== this.shifted || pan !== this.panned) {
      this.shifted = sh;
      this.panned = pan;
      // 渡した大きさの比がカメラの縦横比になるので、今の比をそのまま渡す
      const a = this.cam.aspect;
      if (sh || pan) this.cam.setViewOffset(a, 1, pan * a, sh, a, 1);
      else this.cam.clearViewOffset();
    }
    this.cam.updateMatrixWorld();
  }
  private over = 0;
  /** 壁を避けて寄っている量（m） */ private pull = 0;
  /** 大技を放つ瞬間に、画角がひと息だけ広がる量 */ private push = 0;
  private gape = 0;
  private shifted = 0;
  private panned = 0;

  /** 0〜1 の画面座標。背後なら behind */
  project(x: number, y: number, z: number): { x: number; y: number; behind: boolean } {
    this.v.set(x, y, z).project(this.cam);
    const behind = this.v.z > 1;
    return { x: (this.v.x + 1) / 2, y: (1 - this.v.y) / 2, behind };
  }
}
