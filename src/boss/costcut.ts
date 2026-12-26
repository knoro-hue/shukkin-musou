import { BOSS_MOVES } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { angDiff, dirTo, pick } from '../core/math';
import type { Hit, Script } from '../enemy/foe';
import { Boss } from './boss';

const C = BOSS_MOVES.C;

/** 幹部C「COST CUT」：正面は電卓の盾で防ぐ。背後か強攻撃が有効 */
export class CostCutBoss extends Boss {
  private last = '';
  private guardHits = 0;
  constructor(w: World, x: number, z: number) {
    super(w, 'C', x, z);
    this.stunMul = 1.3;
  }

  protected *brain(): Script {
    for (;;) {
      const rest = this.hp < this.maxHp * 0.4 ? 0.7 : 1.05;
      // 向き直りが遅いので、すり抜け回避で背後を取れる
      yield* this.wait(rest, () => {
        this.face(this.dirToPlayer, this.def.turn);
        if (this.distToPlayer > 2.6) this.walk(this.dirToPlayer, this.def.speed);
        this.model.pose('shieldUp', this.t, 12);
      });
      if (this.w.practice || this.w.player.isDown) {
        yield;
        continue;
      }
      const list =
        this.distToPlayer < 4.4 ? ['thrust', 'reject', 'thrust', 'tornado'] : ['tornado', 'thrust', 'tornado'];
      const m = (this.last = pick(list.filter((k) => k !== this.last)));
      if (m === 'thrust') yield* this.thrust();
      else if (m === 'tornado') yield* this.tornado();
      else yield* this.reject();
    }
  }

  private *thrust(): Script {
    const c = C.thrust,
      dir = this.dirToPlayer;
    // 3回分の予告を最初から順番つきで見せる
    const ths = Array.from({ length: c.count }, (_, i) =>
      this.w.threat(
        { kind: 'line', x: this.x, z: this.z, dir: dir + (i - 1) * 0.42, len: c.len, w: c.width },
        c.windup + i * c.gap,
        this,
      ),
    );
    audio.sfx('warn');
    yield* this.wait(c.windup, () => {
      this.face(dir, 5);
      this.model.pose('windThrust', this.t, 14);
    });
    for (let i = 0; i < c.count; i++) {
      this.dir = dir + (i - 1) * 0.42;
      this.model.pose('thrust', 0.343, 44);
      audio.sfx('swing');
      this.w.strike(ths[i].shape, c.dmg, this.x, this.z, { knock: 5 });
      this.w.fx.spark(this.x + Math.sin(this.dir) * 3, 1.2, this.z + Math.cos(this.dir) * 3, 4, 0xff3050);
      this.w.hitProps(this.x + Math.sin(this.dir) * 2.4, this.z + Math.cos(this.dir) * 2.4, 0.8, 20);
      if (i < c.count - 1)
        yield* this.wait(c.gap, (k) => {
          if (k > 0.4) this.model.pose('windThrust', this.t, 24);
        });
    }
    yield* this.wait(c.recover, (k) => this.model.pose('thrust', 0.343 + k * 0.9, 20));
  }

  private *tornado(): Script {
    const c = C.tornado;
    this.w.threat({ kind: 'circle', x: this.x, z: this.z, r: 1.6 }, c.windup, this);
    audio.sfx('warn');
    this.w.events.popup('領収書はどこ！', this.x, 3, this.z, 'say');
    yield* this.wait(c.windup, () => {
      this.face(this.dirToPlayer, 3);
      this.model.pose('beckon', this.t, 14);
    });
    audio.sfx('throw');
    this.model.pose('point', 0, 30);
    this.w.strike({ kind: 'circle', x: this.x, z: this.z, r: 1.6 }, c.dmg, this.x, this.z, { knock: 7 });
    for (let i = 0; i < c.count; i++) {
      const a = this.dirToPlayer + (i - (c.count - 1) / 2) * 1.1;
      this.w.shots.spawnTornado(this.x + Math.sin(a), this.z + Math.cos(a), a, c.speed, c.dmg, c.r, c.life);
    }
    yield* this.wait(c.recover);
  }

  private *reject(): Script {
    const c = C.reject;
    const th = this.w.threat(
      { kind: 'cone', x: this.x, z: this.z, dir: this.dirToPlayer, r: c.r, half: c.half },
      c.windup,
      this,
      0xff20a0,
    );
    audio.sfx('warn');
    yield* this.wait(c.windup, (k) => {
      if (k < 0.4) {
        this.face(this.dirToPlayer, 8);
        if (th.shape.kind === 'cone') th.shape.dir = this.dir;
      }
      this.model.pose('windSwing', this.t, 14);
    });
    this.model.pose('point', 0, 34);
    audio.sfx('stamp');
    this.w.events.popup('却下', this.x + Math.sin(this.dir) * 2, 2, this.z + Math.cos(this.dir) * 2, 'word');
    this.w.strike(th.shape, c.dmg, this.x, this.z, { knock: 6, gauge: c.gaugeLoss });
    yield* this.wait(c.recover);
  }

  protected modify(h: Hit) {
    if (this.state !== 'active') return { mul: this.stunMul };
    const front = angDiff(dirTo(this.x, this.z, h.sx, h.sz), this.dir) < C.guardHalf;
    if (!front) return { mul: 1.25 };
    if (h.breaks) {
      this.w.events.toast(TEXT.guardBreak, 1.6);
      this.w.fx.debris(this.x, this.z, 1.5, 14, 0xe8ecf0);
      audio.sfx('break');
      this.guardHits = 0;
      this.stun(C.breakStun);
      return { mul: 1 };
    }
    if (++this.guardHits === 5) {
      this.guardHits = 0;
      this.w.events.toast(this.def.hint, 2);
    }
    return { mul: C.guardMul, guard: true };
  }
}
