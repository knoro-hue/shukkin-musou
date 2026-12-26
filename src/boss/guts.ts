import { BOSS_MOVES } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { pick } from '../core/math';
import type { Hit, Script } from '../enemy/foe';
import { Mob } from '../enemy/mob';
import { Boss } from './boss';

const G = BOSS_MOVES.G;

/** 幹部G「GUTS」：大声の衝撃波・三連タックル・部下の召集 */
export class GutsBoss extends Boss {
  private last = '';
  private summoned = 0;
  private inhaling = false;
  private inhaleDmg = 0;
  constructor(w: World, x: number, z: number) {
    super(w, 'G', x, z);
  }

  protected *brain(): Script {
    for (;;) {
      this.inhaling = false;
      const rest = this.hp < this.maxHp * 0.4 ? 0.55 : 0.9;
      yield* this.wait(rest, () => {
        this.face(this.dirToPlayer, this.def.turn);
        if (this.distToPlayer > 2.8) {
          this.walk(this.dir, this.def.speed);
          this.model.pose('walk', this.t * 9, 14);
        } else this.model.pose('idle', this.t, 10);
      });
      if (this.w.practice || this.w.player.isDown) {
        yield;
        continue;
      }
      if (this.summoned < G.summonAt.length && this.hp < this.maxHp * G.summonAt[this.summoned]) {
        this.summoned++;
        yield* this.summon();
        continue;
      }
      const m = (this.last = pick(['shout', 'tackle', 'shout', 'tackle'].filter((k) => k !== this.last)));
      if (m === 'shout') yield* this.shout();
      else yield* this.tackle();
    }
  }

  /** 吸っている間は殴り放題。一定量当てるとむせて中断 */
  private *shout(): Script {
    const s = G.shout;
    this.inhaling = true;
    this.inhaleDmg = 0;
    this.w.threat({ kind: 'circle', x: this.x, z: this.z, r: 6 }, s.windup, this, 0xff8010);
    audio.sfx('inhale');
    this.w.events.toast(TEXT.inhale, 1.3);
    this.w.events.popup('スゥゥゥ…', this.x, 3.3, this.z, 'say');
    yield* this.wait(s.windup, (k) => {
      this.face(this.dirToPlayer, 2);
      this.model.pose('inhale', this.t, 12);
      this.model.group.scale.setScalar(this.model.scale * (1 + k * 0.1));
    });
    this.inhaling = false;
    this.model.group.scale.setScalar(this.model.scale);
    audio.sfx('shout');
    this.w.fx.addShake(0.6);
    this.w.events.popup('おはようございます！！', this.x, 3.2, this.z, 'word');
    this.w.shots.spawnWave(this.x, this.z, s.speed, s.range, s.dmg);
    this.w.hitProps(this.x, this.z, 3.2, 30);
    yield* this.wait(s.recover, () => this.model.pose('shout', this.t, 26));
  }

  private *tackle(): Script {
    const c = G.tackle;
    for (let i = 0; i < c.count; i++) {
      const th = this.w.threat(
        { kind: 'line', x: this.x, z: this.z, dir: this.dirToPlayer, len: c.len, w: c.width },
        c.windup,
        this,
      );
      audio.sfx('warn');
      if (i === 0) this.w.events.popup('気合だァ！×3', this.x, 3.3, this.z, 'say');
      yield* this.wait(c.windup, (k) => {
        if (k < 0.4) {
          this.face(this.dirToPlayer, 12);
          if (th.shape.kind === 'line') th.shape.dir = this.dir;
        }
        this.model.pose('windRush', this.t, 18);
      });
      let hit = false;
      for (let t = 0; t < c.len / c.speed; t += this.dt) {
        this.walk(this.dir, c.speed);
        this.model.pose('rush', this.t, 28);
        this.w.hitProps(this.x + Math.sin(this.dir) * 0.6, this.z + Math.cos(this.dir) * 0.6, 0.9, 99);
        if (!hit && this.distToPlayer < this.radius + 0.55)
          hit = this.w.player.receive(c.dmg, this.x, this.z, { knock: 10 }) !== 'ignored';
        yield;
      }
    }
    // 三連を出し切ると息切れする
    this.w.events.popup('ゼェ…ゼェ…', this.x, 3.1, this.z, 'say');
    yield* this.wait(c.recover, () => this.model.pose('dizzy', this.t, 10));
  }

  private *summon(): Script {
    audio.sfx('warn');
    this.w.events.popup('部下、集合！！', this.x, 3.3, this.z, 'say');
    yield* this.wait(G.summonWindup, () => this.model.pose('shout', this.t, 14));
    const b = this.w.stage.area(),
      n = Math.min(G.summonCount, this.w.slotsLeft);
    for (let i = 0; i < n; i++) {
      const m = new Mob(this.w, 'ghost', (i ? 1 : -1) * (b.maxX - 1.2), b.minZ + 2, 1 + i);
      this.w.foes.push(m);
      this.w.fx.ring(m.x, m.z, 1.6, 0xb48cff, 0.5);
      this.w.fx.papers(m.x, 1, m.z, 8, 0xc0a0ff);
    }
    yield* this.wait(0.6);
  }

  cancel() {
    super.cancel();
    this.inhaling = false;
    this.model.group.scale.setScalar(this.model.scale);
  }
  protected modify(_h: Hit) {
    return { mul: this.state === 'stun' ? this.stunMul : this.inhaling ? G.shout.inhaleMul : 1 };
  }
  protected onDamaged(h: Hit) {
    if (!this.inhaling || this.state !== 'active') return;
    this.inhaleDmg += h.dmg * G.shout.inhaleMul;
    if (this.inhaleDmg >= G.shout.breakDmg) {
      this.w.events.popup('ゴホッ！？', this.x, 3, this.z, 'word');
      this.w.events.toast(TEXT.cough, 1.4);
      this.stun(G.shout.breakStun);
    }
  }
}
