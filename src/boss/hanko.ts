import { BOSS_MOVES } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { clamp, damp, dirTo, pick, rand } from '../core/math';
import type { Hit, HitResult, Script } from '../enemy/foe';
import { Boss } from './boss';

const H = BOSS_MOVES.H;
type Phase = 1 | 2 | 3;

/** ラスボスH「HANKO」ハンコリオン */
export class HankoBoss extends Boss {
  phase: Phase = 1;
  private changing = false;
  private arms = 0;
  private left = false;
  private lastMove = '';
  /** 床に刺さった印鑑の腕。ここも殴れる */
  private hand: { x: number; z: number; r: number } | null = null;
  finalCharging = false;
  finishing = false;
  finalLeft = 0;

  constructor(w: World, x: number, z: number) {
    super(w, 'H', x, z);
    this.stunPose = 'robotStun';
    this.stunMul = 1.3;
    this.starsY = 4.6;
    this.model.pose('robot', 0, 99);
    this.setArms(0);
  }
  private setArms(k: number) {
    this.arms = k;
    for (const n of ['armA1', 'armB1']) this.model.bone[n].scale.setScalar(Math.max(0.001, k));
  }
  hurtPoints() {
    const b = { x: this.x, z: this.z, r: this.radius };
    return this.hand ? [b, this.hand] : [b];
  }

  update(dt: number) {
    super.update(dt);
    if (this.phase > 1 && this.arms < 1)
      this.setArms(damp(this.arms, 1.02, 4, dt) > 1 ? 1 : damp(this.arms, 1.02, 4, dt));
  }
  cancel() {
    super.cancel();
    this.hand = null;
    this.finalCharging = false;
  }

  protected *brain(): Script {
    for (;;) {
      this.hand = null;
      if (this.w.practice || this.w.player.isDown) {
        this.model.pose('robot', this.t, 8);
        yield;
        continue;
      }
      if (this.phase === 1 && this.hp <= this.maxHp * H.phase2At) {
        yield* this.transform();
        continue;
      }
      if (this.hp <= this.maxHp * H.finalAt) {
        yield* this.finalApproval();
        continue;
      }
      const a = this.w.stage.area();
      yield* this.wait(this.phase === 1 ? 0.8 : 0.55, () => {
        // 奥側へ戻りながら主人公と向き合う
        const tx = clamp(this.w.player.x * 0.5, a.minX + 2, a.maxX - 2),
          tz = clamp(this.w.player.z - 4.2, a.minZ + 2.2, a.maxZ - 6),
          d = Math.hypot(tx - this.x, tz - this.z);
        if (d > 0.3) this.walk(dirTo(this.x, this.z, tx, tz), Math.min(this.def.speed * 2.2, d * 2));
        this.face(this.dirToPlayer, this.def.turn);
        this.model.pose('robot', this.t * 2, 8);
      });
      const m = (this.lastMove = pick(
        ['slam', 'slam', 'barrage', 'zone'].filter((k) => k !== this.lastMove || k === 'slam'),
      ));
      if (m === 'slam') yield* this.slam();
      else if (m === 'barrage') yield* this.barrage();
      else yield* this.zone();
    }
  }

  private *oneSlam(windup: number): Script {
    const s = H.slam,
      p = this.w.player,
      a = this.w.stage.area();
    const x = clamp(p.x, a.minX + 0.5, a.maxX - 0.5),
      z = clamp(p.z, a.minZ + 0.5, a.maxZ - 0.5);
    this.w.threat({ kind: 'circle', x, z, r: s.r }, windup, this);
    audio.sfx('warn');
    this.left = !this.left;
    this.hand = null;
    const sx = this.x,
      sz = this.z,
      d = Math.max(0.1, Math.hypot(x - sx, z - sz)),
      go = Math.max(0, d - 2.7),
      dir = dirTo(sx, sz, x, z);
    yield* this.wait(windup, (k) => {
      this.face(dir, 6);
      const e = Math.min(1, k * 1.3);
      this.x = sx + Math.sin(dir) * go * e;
      this.z = sz + Math.cos(dir) * go * e;
      this.model.pose(this.left ? 'robotUpL' : 'robotUpR', this.t, 12);
    });
    this.model.pose(this.left ? 'robotDownL' : 'robotDownR', 0, 40);
    audio.sfx('stamp');
    this.w.fx.addShake(0.6);
    this.w.fx.ring(x, z, s.r * 1.4, 0xff4030, 0.45);
    this.w.fx.debris(x, z, 0.4, 10, 0xb06050);
    this.w.fx.papers(x, 0.4, z, 6);
    this.w.events.popup('承認', x, 1.6, z, 'word');
    this.w.hitProps(x, z, s.r, 99);
    this.w.strike({ kind: 'circle', x, z, r: s.r }, s.dmg, x, z, { knock: 10 });
    this.hand = { x, z, r: 0.75 };
  }
  private *slam(): Script {
    yield* this.oneSlam(H.slam.windup);
    if (this.phase === 2) {
      yield* this.wait(0.25);
      yield* this.oneSlam(H.slam.second);
    }
    yield* this.wait(H.slam.stuck, () => this.model.pose(this.left ? 'robotDownL' : 'robotDownR', 0, 20));
  }

  private *barrage(): Script {
    const b = H.barrage,
      sets = this.phase === 2 ? 2 : 1;
    for (let q = 0; q < sets; q++) {
      const th = this.w.threat(
        { kind: 'cone', x: this.x, z: this.z, dir: this.dirToPlayer, r: 10, half: b.spread * 0.75 },
        b.windup,
        this,
      );
      audio.sfx('warn');
      yield* this.wait(b.windup, (k) => {
        if (k < 0.5) {
          this.face(this.dirToPlayer, 3);
          if (th.shape.kind === 'cone') th.shape.dir = this.dir;
        }
        this.model.pose('robotSpit', this.t, 14);
      });
      for (let i = 0; i < b.waves; i++) {
        audio.sfx('paper');
        // 1発分ずらして撃ち、必ず隙間ができるようにする
        for (let j = 0; j < b.perWave; j++) {
          const a = this.dir + (j - (b.perWave - 1) / 2 + (i % 2 ? 0.5 : 0)) * ((b.spread * 1.5) / b.perWave);
          this.w.shots.throwPaper(this.x + Math.sin(a) * 1.7, this.z + Math.cos(a) * 1.7, a, b.speed, b.dmg);
        }
        yield* this.wait(b.gap, () => this.model.pose('robotSpit', this.t, 14));
      }
    }
    yield* this.wait(b.recover, () => this.model.pose('robotStun', this.t * 0.5, 6));
  }

  private *zone(): Script {
    const z = H.zone,
      sets = this.phase === 2 ? 2 : 1,
      a = this.w.stage.area();
    this.w.events.popup('サシモドシ…', this.x, 4.4, this.z, 'say');
    for (let q = 0; q < sets; q++) {
      const pts = Array.from({ length: q ? 2 : z.count }, (_, i) =>
        i === 0
          ? { x: this.w.player.x, z: this.w.player.z }
          : {
              x: clamp(this.w.player.x + rand(-4, 4), a.minX + 1.4, a.maxX - 1.4),
              z: clamp(this.w.player.z + rand(-5, 3), a.minZ + 1.4, a.maxZ - 1.4),
            },
      );
      for (const p of pts) this.w.threat({ kind: 'circle', ...p, r: z.r }, z.windup, this, 0xff40a0);
      audio.sfx('warn');
      yield* this.wait(z.windup, () => {
        this.face(this.dirToPlayer, 2);
        this.model.pose('robotFinal', this.t, 10);
      });
      audio.sfx('stamp');
      this.w.fx.addShake(0.35);
      for (const p of pts) this.w.addZone(p.x, p.z, z.r, z.life, z.tick, z.dmg);
    }
    yield* this.wait(z.recover, () => this.model.pose('robot', this.t, 8));
    yield* this.slam();
  }

  private *transform(): Script {
    this.changing = true;
    this.phase = 2;
    this.w.clearHazards();
    audio.sfx('shout');
    audio.play('rage');
    this.w.events.toast(TEXT.phase2, 2);
    this.w.fx.ring(this.x, this.z, 8, 0xff3020, 0.8);
    this.w.fx.addShake(0.6);
    this.w.fx.slow(0.4, 0.5);
    yield* this.wait(1.5, () => {
      this.model.pose('robotFinal', this.t, 10);
      if (Math.random() < 0.4) this.w.fx.papers(this.x, 2.5, this.z, 2, 0xffffff, 8);
    });
    this.changing = false;
  }

  /** 溜めの間は硬く、強攻撃だけが中断できる */
  private *finalApproval(): Script {
    const f = H.final;
    if (this.phase !== 3) {
      this.phase = 3;
      this.w.clearHazards();
    }
    this.finalCharging = true;
    this.w.events.toast(TEXT.final, 3);
    audio.sfx('warn');
    this.w.events.popup('サイシュウ…ショウニン…', this.x, 4.6, this.z, 'say');
    this.w.threat({ kind: 'circle', x: this.x, z: this.z, r: 14 }, f.windup, this);
    let beep = 0;
    yield* this.wait(f.windup, (k) => {
      this.finalLeft = f.windup * (1 - k);
      this.face(this.dirToPlayer, 1);
      this.model.pose('robotFinal', this.t, 10);
      beep -= this.dt;
      if (beep <= 0) {
        beep = 0.9 - k * 0.65;
        audio.sfx('warn');
        if (k > 0.35 && k < 0.45) this.w.events.toast(TEXT.final, 2.5);
      }
    });
    this.finalCharging = false;
    audio.sfx('stamp');
    this.model.pose('robotDownL', 0, 40);
    this.w.fx.addShake(0.7);
    this.w.fx.impact = 0.12;
    this.w.fx.ring(this.x, this.z, 14, 0xff2010, 0.6);
    this.w.events.popup('最終承認', this.x, 2.4, this.z + 2, 'word');
    this.w.strike({ kind: 'circle', x: this.x, z: this.z, r: 14 }, f.dmg, this.x, this.z, { knock: 13 });
    yield* this.wait(1.6, () => this.model.pose('robotStun', this.t, 6));
  }

  protected modify(h: Hit) {
    if (this.changing) return { mul: 0.1 };
    if (this.finalCharging) {
      if (!h.breaks) return { mul: H.final.armorMul };
      this.w.events.toast(TEXT.finalStop, 2);
      this.w.fx.slow(0.3, 0.5);
      audio.sfx('break');
      this.w.fx.papers(this.x, 3, this.z, 16);
      this.stun(H.final.stun);
      return { mul: 1 };
    }
    return { mul: this.state === 'stun' ? this.stunMul : 1 };
  }
  /** 段階を飛ばして倒されないよう、各段階に体力の下限を置く */
  protected get floor() {
    if (this.phase === 1) return this.maxHp * (H.phase2At - 0.01);
    if (this.phase === 2) return this.maxHp * (H.finalAt - 0.01);
    return this.state === 'stun' ? 0 : 1;
  }
  protected finish(): HitResult {
    if (!this.finishing) {
      this.hp = 1;
      this.finishing = true;
      this.setState('stun', 9999);
      this.w.clearHazards();
      this.w.events.finisher(this);
    }
    return 'hit';
  }
}
