import * as THREE from 'three';
import { AIM } from '../config/tuning';
import { angDiff, dirTo, wrap } from '../core/math';
import type { World } from '../combat/world';
import type { Foe } from '../enemy/foe';
import type { Player } from './player';

/** 離れて戦う武器の照準サポート：1人に狙いを付け続け、動く先へ撃つ */
export class Sight {
  /** 設定でオフにできる */ assist = true;
  lock: Foe | null = null;
  /** 自分で選んだ相手は、近い敵が来ても替えない */ private chosen = false;
  private vx = 0;
  private vz = 0;
  private px = 0;
  private pz = 0;
  private beam: THREE.Mesh;

  constructor(
    private p: Player,
    private w: World,
  ) {
    this.beam = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.beam.visible = false;
    this.beam.position.y = 0.07;
    w.scene.add(this.beam);
  }
  get on() {
    return this.assist && this.p.ranged && !this.w.practice;
  }
  /** 射程の中にいるか */
  get inRange() {
    return !!this.lock && this.far(this.lock) <= this.p.style.range * (1 + this.p.arm.reach);
  }
  private far(f: Foe) {
    const q = this.p.nearestPart(f);
    return Math.hypot(q.x - this.p.x, q.z - this.p.z) - q.r;
  }
  clear() {
    this.lock = null;
    this.chosen = false;
    this.beam.visible = false;
  }
  choose(f: Foe | null, chosen = false) {
    if (f === this.lock) return;
    this.lock = f;
    this.chosen = chosen;
    this.vx = this.vz = 0;
    if (f) [this.px, this.pz] = [f.x, f.z];
  }
  /** 次の相手へ。右回りに順に選ぶ */
  next(): boolean {
    if (!this.on) return false;
    const at = (f: Foe) => {
        const a = this.lock ? dirTo(this.p.x, this.p.z, this.lock.x, this.lock.z) : 0;
        return (wrap(a - dirTo(this.p.x, this.p.z, f.x, f.z)) + Math.PI * 2) % (Math.PI * 2);
      },
      q = this.w.living
        .filter((f) => f !== this.lock && f.solid && this.far(f) < this.p.style.range * AIM.keep)
        .sort((a, b) => at(a) - at(b))[0];
    if (!q) return false;
    this.choose(q, true);
    return true;
  }
  /** 近さと、カメラの正面にいるかで選ぶ */
  private pick() {
    const cam = this.w.cam.yaw + Math.PI;
    let best: Foe | null = null,
      bs = Infinity;
    for (const f of this.w.living) {
      if (!f.solid) continue;
      const d = this.far(f);
      if (d > this.p.style.range * AIM.keep) continue;
      const s = d + angDiff(dirTo(this.p.x, this.p.z, f.x, f.z), cam) * AIM.front;
      if (s < bs) {
        bs = s;
        best = f;
      }
    }
    return best;
  }
  update(dt: number) {
    const f = this.lock;
    if (!this.on) {
      if (f) this.clear();
      return;
    }
    if (!f || !f.alive || this.far(f) > this.p.style.range * AIM.keep) {
      this.choose(this.pick());
      return;
    }
    if (!this.chosen && this.far(f) > AIM.near * 2) {
      const q = this.w.living.find((o) => o.solid && o !== f && this.far(o) < AIM.near);
      if (q) {
        this.choose(q);
        return;
      }
    }
    // 動いた速さをならして覚え、着弾する所を読む
    const k = 1 - Math.exp(-8 * dt),
      vx = (f.x - this.px) / dt,
      vz = (f.z - this.pz) / dt,
      v = Math.hypot(vx, vz),
      s = v > AIM.leadMax ? AIM.leadMax / v : 1;
    this.vx += (vx * s - this.vx) * k;
    this.vz += (vz * s - this.vz) * k;
    [this.px, this.pz] = [f.x, f.z];
  }
  /** 弾が届くころにいる所 */
  lead(f: Foe, speed: number) {
    const q = this.p.nearestPart(f);
    if (!this.on || f !== this.lock) return q;
    const t = Math.min(0.6, Math.hypot(q.x - this.p.x, q.z - this.p.z) / speed);
    return { ...q, x: q.x + this.vx * t, z: q.z + this.vz * t };
  }
  /** 溜めている間、弾の通り道を床に示す */
  line(f: Foe | null) {
    this.beam.visible = !!f && this.on;
    if (!f || !this.beam.visible) return;
    const { x, z } = this.p,
      q = this.lead(f, 20);
    this.beam.position.set(x, 0.07, z);
    this.beam.rotation.y = dirTo(x, z, q.x, q.z);
    this.beam.scale.set(0.1, 1, Math.hypot(q.x - x, q.z - z));
  }
}
