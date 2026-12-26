import * as THREE from 'three';
import type { MoveDef, ShotDef } from '../config/moves';
import { ORBIT } from '../config/moves';
import { damp, dirTo, wrap } from '../core/math';
import type { Foe } from '../enemy/foe';
import { shotGeometry } from '../render/arsenal';
import { AIM } from '../config/tuning';
import type { World } from './world';

interface Shot {
  d: ShotDef;
  m: MoveDef;
  dmg: number;
  x: number;
  z: number;
  dir: number;
  gone: number;
  back: boolean;
  age: number;
  seen: Set<Foe>;
  done: boolean;
  word: boolean;
  /** 照準を合わせた相手 */ lock: Foe | null;
  thing?: THREE.Object3D;
}
const MAX = { bullet: 56, slug: 10, card: 48, bigcard: 8, orb: 40, rock: 32 } as const;
type Kind = keyof typeof MAX;
const KINDS = Object.keys(MAX) as Kind[];

/** 主人公の飛び道具：魔弾・星札・念弾・瓦礫・風・投げた備品 */
export class HeroShots {
  readonly group = new THREE.Group();
  shots: Shot[] = [];
  private mesh = {} as Record<Kind, THREE.InstancedMesh>;
  private gust: THREE.Mesh;
  private o = new THREE.Object3D();
  /** 周りを回る星札の残り時間 */
  orbitT = 0;
  private orbitA = 0;
  private orbitHit = new Map<Foe, number>();

  constructor() {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const k of KINDS) {
      const m = new THREE.InstancedMesh(shotGeometry(k), mat, MAX[k]);
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      this.mesh[k] = m;
      this.group.add(m);
    }
    this.gust = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.16, 6, 22, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xc8f4ff, transparent: true, opacity: 0.6, depthWrite: false }),
    );
    this.gust.visible = false;
    this.gust.frustumCulled = false;
    this.group.add(this.gust);
  }

  /** thing は投げる備品の形 */
  fire(
    m: MoveDef,
    x: number,
    z: number,
    dir: number,
    dmg: number,
    thing?: THREE.Object3D,
    far = 1,
    lock: Foe | null = null,
  ) {
    const d = far === 1 ? m.shot! : { ...m.shot!, range: m.shot!.range * far },
      full = d.spread >= Math.PI - 0.01;
    for (let i = 0; i < d.n; i++) {
      const a = d.n === 1 ? 0 : full ? (i / d.n) * Math.PI * 2 : (i / (d.n - 1) - 0.5) * 2 * d.spread;
      if (thing) this.group.add(thing);
      this.shots.push({
        d,
        m,
        dmg,
        x: x + Math.sin(dir + a) * 0.6,
        z: z + Math.cos(dir + a) * 0.6,
        dir: dir + a,
        gone: 0.6,
        back: false,
        age: 0,
        seen: new Set(),
        done: false,
        word: true,
        lock,
        thing,
      });
    }
  }

  update(dt: number, w: World) {
    const p = w.player;
    for (const s of this.shots) {
      const d = s.d;
      s.age += dt;
      // 照準を合わせた相手には、どの弾も少し曲がって向かう
      const turn = d.homing ?? (s.lock && !d.pierce ? AIM.bend : 0),
        wide = turn >= AIM.swarm ? Math.PI : 0.7;
      if (turn && s.age > (wide > 3 ? 0.18 : 0) && s.gone < d.range * 0.8 && !s.back) {
        const at = (f: Foe) => Math.abs(wrap(dirTo(s.x, s.z, f.x, f.z) - s.dir));
        let best = s.lock?.alive && !s.seen.has(s.lock) && at(s.lock) < Math.max(1.2, wide) ? s.lock : null,
          bd = wide;
        if (!best)
          for (const f of w.living) {
            const a = at(f);
            if (f.solid && a < bd && !s.seen.has(f) && Math.hypot(f.x - s.x, f.z - s.z) < 7) {
              bd = a;
              best = f;
            }
          }
        if (best) s.dir += Math.max(-turn * dt, Math.min(turn * dt, wrap(dirTo(s.x, s.z, best.x, best.z) - s.dir)));
      }
      if (d.back && !s.back && s.gone > d.range) {
        s.back = true;
        s.seen.clear();
      }
      if (s.back) {
        s.dir = dirTo(s.x, s.z, p.x, p.z);
        if (Math.hypot(p.x - s.x, p.z - s.z) < 0.7) {
          s.done = true;
          continue;
        }
      }
      // 速い弾が敵を飛び越えないよう、細かく刻んで進める
      const n = Math.max(1, Math.ceil((d.speed * dt) / 0.3)),
        q = (d.speed * dt) / n;
      for (let i = 0; i < n && !s.done; i++) {
        s.x += Math.sin(s.dir) * q;
        s.z += Math.cos(s.dir) * q;
        s.gone += q;
        this.touch(s, w);
      }
      if (d.sweep)
        for (const e of w.shots.shots)
          if (e.kind !== 'wave' && Math.hypot(e.x - s.x, e.z - s.z) < d.r + 0.6) {
            e.life = 0;
            w.fx.papers(e.x, 1, e.z, 4);
          }
      if (!d.back && s.gone > d.range) s.done = true;
    }
    for (const s of this.shots) if (s.done) s.thing?.removeFromParent();
    this.shots = this.shots.filter((s) => !s.done);
    this.orbit(dt, w);
    this.draw(p.x, p.z);
  }
  private touch(s: Shot, w: World) {
    // 戦う相手がいない所では、通り道の人を怒らせる
    for (const f of w.living) {
      if (!f.solid || s.seen.has(f)) continue;
      const h = f.hurtPoints().find((q) => Math.hypot(q.x - s.x, q.z - s.z) < q.r + s.d.r);
      if (!h) continue;
      s.seen.add(f);
      const m = s.m,
        sx = s.x - Math.sin(s.dir),
        sz = s.z - Math.cos(s.dir);
      w.player.land(f, h, {
        dmg: s.dmg,
        sx,
        sz,
        knock: m.knock,
        stagger: m.stagger,
        down: !!m.down,
        breaks: !!m.breaks,
        heavy: !!m.breaks,
        word: s.word ? m.word : undefined,
      });
      s.word = false;
      if (!s.d.pierce) {
        s.done = true;
        if (s.thing) this.crash(s, w);
        return;
      }
    }
    const b = w.stage.area(),
      g = w.stage.ground;
    if (
      s.back ||
      !(
        s.x < b.minX ||
        s.x > b.maxX ||
        s.z < b.minZ ||
        s.z > b.maxZ ||
        (g && g.dist(s.x, s.z) < 0.05) ||
        w.stage.boxes.some((q) => q.tall && !q.off && s.x > q.minX && s.x < q.maxX && s.z > q.minZ && s.z < q.maxZ)
      )
    )
      return;
    if (s.d.back) {
      s.back = true;
      s.seen.clear();
      return;
    }
    s.done = true;
    w.hitProps(s.x, s.z, 0.5, s.dmg);
    if (s.thing) this.crash(s, w);
    else w.fx.spark(s.x, 1.1, s.z, 3);
  }
  private crash(s: Shot, w: World) {
    w.fx.debris(s.x, s.z, 1.2, 14, 0x90a0b0);
    w.hitProps(s.x, s.z, 1, 30);
    w.player.smashed(s.x, s.z);
  }

  private orbit(dt: number, w: World) {
    if (this.orbitT <= 0) return;
    this.orbitT -= dt;
    this.orbitA += dt * 5.2;
    const p = w.player;
    for (const [f, t] of this.orbitHit)
      if (t - dt <= 0 || !f.alive) this.orbitHit.delete(f);
      else this.orbitHit.set(f, t - dt);
    for (let i = 0; i < ORBIT.n; i++) {
      const a = this.orbitA + (i / ORBIT.n) * Math.PI * 2,
        x = p.x + Math.sin(a) * ORBIT.r,
        z = p.z + Math.cos(a) * ORBIT.r;
      for (const f of w.living) {
        if (!f.solid || this.orbitHit.has(f)) continue;
        const h = f.hurtPoints().find((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.35);
        if (!h) continue;
        this.orbitHit.set(f, ORBIT.every);
        p.land(f, h, {
          dmg: ORBIT.dmg,
          sx: p.x,
          sz: p.z,
          knock: 3,
          stagger: 0.3,
          down: false,
          breaks: false,
          heavy: false,
        });
      }
      for (const e of w.shots.shots)
        if (e.kind === 'paper' && Math.hypot(e.x - x, e.z - z) < 0.7) {
          e.life = 0;
          w.fx.papers(e.x, 1, e.z, 3);
        }
    }
  }
  private lift = 0;
  private draw(px: number, pz: number) {
    const n: Record<Kind, number> = { bullet: 0, slug: 0, card: 0, bigcard: 0, orb: 0, rock: 0 },
      o = this.o;
    let wind = false;
    const put = (k: Kind, x: number, z: number, y: number, ry: number) => {
      if (n[k] >= MAX[k]) return;
      o.position.set(x, y, z);
      o.rotation.set(0, ry, 0);
      o.updateMatrix();
      this.mesh[k].setMatrixAt(n[k]++, o.matrix);
    };
    for (const s of this.shots) {
      const k = s.d.kind;
      if (k === 'gust') {
        wind = true;
        this.gust.position.set(s.x, 0.1, s.z);
        this.gust.rotation.set(0, s.dir, 0);
        this.gust.scale.setScalar(1 + s.gone * 0.06);
        (this.gust.material as THREE.MeshBasicMaterial).opacity = 0.65 * Math.min(1, (s.d.range - s.gone) * 0.5 + 0.1);
      } else if (k === 'thing') {
        if (s.thing) {
          s.thing.position.set(s.x, 1.1, s.z);
          s.thing.rotation.set(s.age * 15, s.dir, 0);
        }
      } else
        put(
          k,
          s.x,
          s.z,
          1.15,
          k === 'card' || k === 'bigcard' ? s.dir + s.age * 22 : k === 'rock' ? s.dir + s.age * 9 : s.dir,
        );
    }
    this.lift = damp(this.lift, this.orbitT > 0 ? 1 : 0, 6, 0.016);
    if (this.orbitT > 0)
      for (let i = 0; i < ORBIT.n; i++) {
        const a = this.orbitA + (i / ORBIT.n) * Math.PI * 2;
        put('card', px + Math.sin(a) * ORBIT.r * this.lift, pz + Math.cos(a) * ORBIT.r * this.lift, 1.1, a * 3);
      }
    this.gust.visible = wind;
    for (const k of KINDS) {
      const m = this.mesh[k];
      m.count = n[k];
      m.visible = n[k] > 0;
      if (n[k]) m.instanceMatrix.needsUpdate = true;
    }
  }
  clear() {
    for (const s of this.shots) s.thing?.removeFromParent();
    this.shots = [];
    this.orbitT = 0;
    this.orbitHit.clear();
    this.gust.visible = false;
    for (const k of KINDS) this.mesh[k].visible = false;
  }
}
