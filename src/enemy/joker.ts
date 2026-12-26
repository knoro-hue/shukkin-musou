import { audio } from '../audio/audio';
import type { Shape } from '../combat/shapes';
import type { World } from '../combat/world';
import { ELEMENTS } from '../config/look';
import { JOKER as J } from '../config/rivals';
import { dirTo, pick, rand } from '../core/math';
import type { Hit, HitResult, Script } from './foe';
import { Mob, type Civil } from './mob';

const EL = ELEMENTS.rulers,
  HIT = 0.343;
type Card = 'ace' | 'jack' | 'queen' | 'king' | 'royal';
/** 隠し強敵。瞬間移動で間合いを変え、札の名の技を使い分ける。よろけにくく、体力が半分を切ると切り札を出す */
export class Joker extends Mob {
  private hurtN = 0;
  private second = false;
  private guardT = 0;
  private last: Card | '' = '';
  private n = 0;
  constructor(w: World, x: number, z: number, civil: Civil) {
    super(w, 'joker', x, z, 0, civil);
    this.hp = this.maxHp = J.hp;
    this.radius = J.radius;
  }
  get grabbable() {
    return false;
  }
  private get B() {
    return this.w.fx.blaze;
  }

  protected *brain(): Script {
    if (!this.n) this.talk(J.lines[0]);
    for (;;) {
      const wait = rand(...J.wait) * (this.second ? 0.5 : 1);
      yield* this.wait(wait, () => {
        this.face(this.dirToPlayer, 8);
        if (this.distToPlayer > 3.4) {
          this.walk(this.dirToPlayer, 4.4);
          this.model.pose('walk', this.t * 9, 14);
        } else this.model.pose('stand', this.t, 10);
      });
      if (this.w.practice === 'calm' || this.w.player.isDown || !this.w.requestAttack(this)) {
        yield;
        continue;
      }
      const L: Card[] = this.second ? ['ace', 'jack', 'queen', 'king', 'royal'] : ['ace', 'jack', 'queen', 'king'],
        k = this.second && this.n % 5 === 0 ? 'royal' : pick(L.filter((q) => q !== this.last));
      this.last = k;
      this.n++;
      if (this.n % 7 === 3) this.talk(pick(J.lines));
      yield* this[k]();
      this.w.releaseAttack(this);
      yield* this.wait(J.recover * (this.second ? 0.75 : 1), () => this.model.pose('stand', this.t, 8));
    }
  }
  /** 残像を残して、相手から d だけ離れた所へ移る */
  private blink(d: number, off: number) {
    const p = this.w.player,
      a = dirTo(p.x, p.z, this.x, this.z) + off;
    this.B.ghost(this.model, EL, 0.45);
    this.B.smoke(this.x, 0.8, this.z, 8, EL, 0.4, 1, 2);
    this.w.fx.papers(this.x, 1.2, this.z, 5, 0xffffff, 5);
    this.x = p.x + Math.sin(a) * d;
    this.z = p.z + Math.cos(a) * d;
    this.w.stage.move(this, this.radius);
    this.dir = this.dirToPlayer;
    this.B.flare(this.x, 1.2, this.z, 1.3, EL, 0.2);
    audio.sfx('dodge');
  }
  private *warn(shape: () => Shape, sec: number, pose: string, track = 0.4): Script {
    const th = this.w.threat(shape(), sec, this, 0xb030ff);
    audio.sfx('warn');
    yield* this.wait(sec, (k) => {
      if (k < track) this.face(this.dirToPlayer, 6);
      th.shape = shape();
      this.model.pose(pose, this.t, 16);
    });
  }
  private *ace(): Script {
    for (let i = 0; i < (this.second ? 1 + J.ace.again : 1); i++) {
      this.blink(4.6, rand(-1.1, 1.1));
      const line = (): Shape => ({ kind: 'line', x: this.x, z: this.z, dir: this.dir, len: J.ace.len, w: J.ace.w });
      yield* this.warn(line, J.ace.windup, 'windRush');
      let hit = false,
        g = 0;
      audio.sfx('swingHeavy');
      for (let t = 0; t < J.ace.len / J.ace.speed; t += this.dt) {
        this.walk(this.dir, J.ace.speed);
        this.model.pose('rush', this.t, 26);
        if ((g -= this.dt) <= 0) {
          g = 0.04;
          this.B.ghost(this.model, EL, 0.3);
        }
        if (!hit && this.distToPlayer < 1)
          hit = this.w.player.receive(J.ace.dmg, this.x, this.z, { knock: 9 }) !== 'ignored';
        yield;
      }
      this.B.slash(this.x, 1.1, this.z, this.dir, 2.6, 1.6, rand(-0.6, 0.6), EL, 0.3, 0.7);
    }
  }
  private *jack(): Script {
    this.blink(2.2, Math.PI + rand(-0.6, 0.6));
    for (let i = 0; i < J.jack.hits; i++) {
      const s = (): Shape => ({ kind: 'cone', x: this.x, z: this.z, dir: this.dir, r: J.jack.r, half: J.jack.half });
      yield* this.warn(s, J.jack.windup, 'windSwing');
      this.model.pose('heavy', HIT, 34);
      audio.sfx('swingHeavy');
      this.B.slash(this.x, 1.1, this.z, this.dir, J.jack.r, J.jack.half * 1.2, i ? -0.4 : 0.5, EL, 0.32);
      this.w.strike(s(), J.jack.dmg, this.x, this.z, { knock: 7 });
      yield* this.wait(0.14);
    }
  }
  private *queen(): Script {
    this.blink(6, rand(-0.8, 0.8));
    const q = J.queen;
    for (let r = 0; r < (this.second ? 2 : 1); r++) {
      yield* this.warn(
        () => ({ kind: 'cone', x: this.x, z: this.z, dir: this.dir, r: 7, half: (q.n / 2) * q.spread }),
        q.windup,
        'windThrow',
        0.7,
      );
      this.model.pose('throw', HIT, 34);
      audio.sfx('paper');
      this.B.flare(this.x + Math.sin(this.dir), 1.3, this.z + Math.cos(this.dir), 1, EL);
      for (let i = 0; i < q.n; i++) {
        const a = this.dir + (i - (q.n - 1) / 2) * q.spread;
        this.w.shots.throwPaper(this.x + Math.sin(a) * 0.7, this.z + Math.cos(a) * 0.7, a, q.speed, q.dmg);
      }
    }
  }
  private *king(): Script {
    this.blink(2.4, rand(-0.7, 0.7));
    const s = (): Shape => ({ kind: 'circle', x: this.x, z: this.z, r: J.king.r });
    this.B.circle(this.x, 0, this.z, J.king.r, EL, J.king.windup + 0.3);
    yield* this.warn(s, J.king.windup, 'lift');
    this.model.pose('heavy', HIT, 34);
    this.B.slam(this.x, this.z, J.king.r, EL);
    audio.sfx('heavy');
    this.w.fx.addShake(0.5);
    this.w.strike(s(), J.king.dmg, this.x, this.z, { knock: 10, down: true });
  }
  /** 相手の足元へ続けざまに落とす。走り続ければ当たらない */
  private *royal(): Script {
    const r = J.royal,
      p = this.w.player,
      L: { x: number; z: number; t: number }[] = [];
    this.blink(7, rand(-0.6, 0.6));
    this.talk(J.phase2);
    audio.sfx('charge');
    let next = 0;
    for (let t = 0, i = 0; i < r.n || L.length; t += this.dt) {
      if (i < r.n && t >= next) {
        const x = p.x,
          z = p.z;
        this.w.threat({ kind: 'circle', x, z, r: r.r }, r.windup, this, 0xb030ff);
        L.push({ x, z, t: t + r.windup });
        i++;
        next += r.gap;
      }
      while (L.length && L[0].t <= t) {
        const q = L.shift()!;
        this.B.bolt(q.x, q.z, 12, EL, 2.4, 0.4);
        this.B.slam(q.x, q.z, r.r, EL);
        audio.sfx('heavy');
        this.w.fx.addShake(0.3);
        this.w.strike({ kind: 'circle', x: q.x, z: q.z, r: r.r }, r.dmg, q.x, q.z, { knock: 5 });
      }
      this.face(this.dirToPlayer, 6);
      this.model.pose('shout', this.t, 12);
      yield;
    }
  }

  takeHit(h: Hit): HitResult {
    if (!this.alive) return 'none';
    if (this.guardT > 0) return 'guard';
    if (!this.second && this.hp - h.dmg <= this.maxHp * J.phase2At) {
      this.hp = Math.min(this.hp, Math.round(this.maxHp * J.phase2At));
      this.second = true;
      this.guardT = 1.1;
      this.hurtN = 0;
      this.n = 0;
      this.setState('active');
      this.talk(J.phase2);
      this.B.boom(this.x, this.z, 2.6, EL);
      this.w.fx.slow(0.25, 0.6);
      this.w.fx.punch(0.9);
      this.w.fx.addShake(0.6);
      audio.sfx('shout');
      return 'hit';
    }
    this.hurtN += h.heavy || h.down ? 3 : h.rattle ? 2 : 1;
    if (this.hp - h.dmg > 0 && this.hurtN < J.poise) {
      if (!this.w.practice) this.hp -= h.dmg;
      this.model.flash();
      return 'hit';
    }
    this.hurtN = 0;
    return super.takeHit(h);
  }
  update(dt: number) {
    this.guardT = Math.max(0, this.guardT - dt);
    if (this.alive && dt > 0) this.B.aura(this.x, 0, this.z, EL, 0.6, this.second ? 2 : 1);
    super.update(dt);
  }
}
