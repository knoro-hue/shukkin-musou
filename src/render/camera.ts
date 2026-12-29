import * as THREE from 'three';
import { CAMERA, DASH } from '../config/tuning';
import { clamp, damp, rand } from '../core/math';
import type { Box } from '../stage/collision';

interface Pt {
  x: number;
  z: number;
}
export interface Focus {
  x: number;
  y: number;
  z: number;
  dist: number;
  height: number;
  side?: number;
  /** 下のメニューに重ならないよう、見る相手を画面の上へ寄せる割合 */ shift?: number;
  /** 0 で手前(+z)側から見る */ yaw?: number;
  /** 画角と傾き */ fov?: number;
  roll?: number;
  /** なめらかに追わず、この位置へそのまま置く */ hard?: boolean;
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
  /** 必殺技のカメラ。focus より優先し、戦闘の向きは変えない */ shot: Focus | null = null;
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
  /** 一撃ごとの傾きと寄り。hit() で跳ね、すぐ戻る */ private roll = 0;
  private near = 0;
  private side = 1;
  hit(heavy: boolean) {
    this.side = -this.side;
    this.roll = this.side * (heavy ? 0.075 : 0.018);
    this.near = heavy ? 0.24 : 0.06;
  }
  half = 5;
  /** 戦いの間、主人公を画面の端へ寄せる向き。ボタンの反対側 */ hand = 1;
  /** 戦いの場にいる */ battle = false;
  boxes: readonly Box[] = [];
  room: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;

  get wide() {
    return Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.aspect;
  }
  /**
   * 構図の画角（横画面で決めたもの）を、縦画面の縦の画角へ直す。
   * 横に写る広さが狭くなり過ぎないよう縦へ広げ、広げ過ぎてゆがむ手前で止める
   */
  private tall(fov: number) {
    const k = Math.max(1, 0.66 / this.cam.aspect);
    return Math.min(84, (Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 360) / Math.PI);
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
  private blocked(x: number, z: number) {
    return (
      (!!this.ground && this.ground.dist(x, z) < 0.35) ||
      this.boxes.some(
        (b) => b.tall && !b.off && x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3,
      )
    );
  }

  update(
    dt: number,
    p: Pt,
    foes: (Pt & { isBoss: boolean; radius: number })[],
    shake: number,
    stickX = 0,
    kick = 0,
    wide = 0,
  ) {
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
      if (!fight || shot) while (d > 1.2 && this.blocked(f.x + Math.sin(y) * d, f.z + Math.cos(y) * d)) d -= 0.2;
      this.v.set(f.x + Math.sin(y) * d + Math.cos(y) * sd, f.height, f.z + Math.cos(y) * d - Math.sin(y) * sd);
      if (fight) {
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
      let d = this.b;
      {
        d = 0.8;
        while (d < this.b && !this.blocked(this.fx + s * (d + 0.3), this.fz + c * (d + 0.3))) d += 0.3;
        d = Math.min(d, this.b) * (1 - Math.max(this.near, this.rush * DASH.near));
      }
      // 戦いでは肩越しに構え、正面の敵が主人公に隠れないようにする
      this.over = damp(this.over, fight ? CAMERA.over * this.hand : 0, this.snapNext ? 999 : 5, dt);
      const ox = c * this.over,
        oz = -s * this.over;
      this.v.set(this.fx + s * d + ox, this.h, this.fz + c * d + oz);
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
      this.look.lerp(this.v.set(this.fx - s * this.a + ox * 0.6, this.ly, this.fz - c * this.a + oz * 0.6), e);
    }
    this.pos.y = Math.max(this.pos.y, this.lift(this.pos.x, this.pos.z) + 1);
    this.snapNext = false;
    this.cam.position.copy(this.pos);
    this.cam.lookAt(this.look);
    const own = (shot ?? this.focus)?.fov,
      fov = this.tall(
        wide +
          (own ? own - kick * 7 : CAMERA.fov - kick * 7 + (this.wasShot ? 6 : this.focus ? 0 : this.rush * DASH.fov)),
      );
    if (Math.abs(fov - this.cam.fov) > 0.05) {
      this.cam.fov = fov;
      this.cam.updateProjectionMatrix();
    }
    this.roll *= Math.exp(-5 * dt);
    this.near *= Math.exp(-4.5 * dt);
    const lean = this.roll + ((shot ?? this.focus)?.roll ?? 0);
    if (Math.abs(lean) > 0.001) this.cam.rotateZ(lean);
    if (shake > 0) {
      this.cam.position.x += rand(-1, 1) * shake * 0.55;
      this.cam.position.y += rand(-1, 1) * shake * 0.55;
      this.cam.rotation.z += rand(-1, 1) * shake * 0.03;
    }
    // 主人公選びや命令を選ぶ間は、下の一覧に重ならないよう上へ寄せて写す
    const sh = (shot ?? this.focus)?.shift ?? 0;
    if (sh !== this.shifted) {
      this.shifted = sh;
      // 渡した大きさの比がカメラの縦横比になるので、今の比をそのまま渡す
      const a = this.cam.aspect;
      if (sh) this.cam.setViewOffset(a, 1, 0, sh, a, 1);
      else this.cam.clearViewOffset();
    }
    this.cam.updateMatrixWorld();
  }
  private over = 0;
  private shifted = 0;

  /** 0〜1 の画面座標。背後なら behind */
  project(x: number, y: number, z: number): { x: number; y: number; behind: boolean } {
    this.v.set(x, y, z).project(this.cam);
    const behind = this.v.z > 1;
    return { x: (this.v.x + 1) / 2, y: (1 - this.v.y) / 2, behind };
  }
}
