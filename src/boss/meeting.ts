import { BOSS_MOVES } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { pick } from '../core/math';
import type { Script } from '../enemy/foe';
import { Boss } from './boss';

const M = BOSS_MOVES.M;

/** 幹部M「MEETING」：資料投げ・突進・「ちょっといいかな」 */
export class MeetingBoss extends Boss {
  private last = '';
  constructor(w: World, x: number, z: number) {
    super(w, 'M', x, z);
  }

  protected *brain(): Script {
    for (;;) {
      // のしのし歩いて間合いを取る
      const rest = this.hp < this.maxHp * 0.4 ? 0.5 : 0.85;
      yield* this.wait(rest, () => {
        this.face(this.dirToPlayer, this.def.turn);
        if (this.distToPlayer > 3) {
          this.walk(this.dir, this.def.speed);
          this.model.pose('walk', this.t * 6, 12);
        } else this.model.pose('bossStand', this.t, 10);
      });
      if (this.w.practice || this.w.player.isDown) {
        yield;
        continue;
      }
      const d = this.distToPlayer;
      const list = d < 3.4 ? ['meeting', 'charge', 'papers', 'meeting'] : ['papers', 'charge', 'charge', 'papers'];
      const m = (this.last = pick(list.filter((k) => k !== this.last)));
      if (m === 'papers') yield* this.papers();
      else if (m === 'charge') yield* this.charge();
      else yield* this.meeting();
    }
  }

  private *papers(): Script {
    const p = M.papers,
      off = (i: number) => (i - (p.count - 1) / 2) * p.spread;
    const ths = Array.from({ length: p.count }, (_, i) =>
      this.w.threat(
        { kind: 'line', x: this.x, z: this.z, dir: this.dirToPlayer + off(i), len: 9, w: 0.6 },
        p.windup,
        this,
      ),
    );
    audio.sfx('warn');
    yield* this.wait(p.windup, (k) => {
      if (k < 0.45) {
        this.face(this.dirToPlayer, 8);
        ths.forEach((t, i) => {
          if (t.shape.kind === 'line') t.shape.dir = this.dir + off(i);
        });
      }
      this.model.pose('windThrow', this.t, 14);
    });
    this.model.pose('throw', 0.343, 34);
    audio.sfx('paper');
    for (let i = 0; i < p.count; i++) {
      const a = this.dir + off(i);
      this.w.shots.throwPaper(this.x + Math.sin(a) * 0.7, this.z + Math.cos(a) * 0.7, a, p.speed, p.dmg);
    }
    yield* this.wait(p.recover);
  }

  /** 避けると壁に激突して大きな隙ができる */
  private *charge(): Script {
    const c = M.charge;
    const th = this.w.threat(
      { kind: 'line', x: this.x, z: this.z, dir: this.dirToPlayer, len: 14, w: c.width },
      c.windup,
      this,
    );
    audio.sfx('warn');
    this.w.events.popup('会議室へ直行！', this.x, 3.1, this.z, 'say');
    yield* this.wait(c.windup, (k) => {
      if (k < 0.5) {
        this.face(this.dirToPlayer, 8);
        if (th.shape.kind === 'line') th.shape.dir = this.dir;
      }
      this.model.pose('windRush', this.t, 14);
    });
    let hit = false;
    for (let t = 0; t < 2.4; t += this.dt) {
      const px = this.x,
        pz = this.z;
      this.walk(this.dir, c.speed);
      this.model.pose('rush', this.t, 26);
      this.w.hitProps(this.x + Math.sin(this.dir) * 0.6, this.z + Math.cos(this.dir) * 0.6, 0.9, 99);
      if (Math.random() < 0.5) this.w.fx.debris(this.x, this.z, 0.2, 1, 0xd0c8c0);
      if (!hit && this.distToPlayer < this.radius + 0.6) {
        const r = this.w.player.receive(c.dmg, this.x, this.z, { knock: 12 });
        if (r === 'hit') {
          hit = true;
          yield* this.wait(0.12);
          break;
        }
        if (r === 'dodged') hit = true;
      }
      const res = this.w.stage.move(this, this.radius);
      const moved = Math.hypot(this.x - px, this.z - pz);
      // 斜めに当たったときは少し滑ってから止まる
      if (res.wall && (moved < c.speed * this.dt * 0.75 || t > 0.7)) {
        this.w.fx.addShake(0.55);
        this.w.fx.hitStop(0.1);
        this.w.fx.burst(this.x, 1.4, this.z, 3.4);
        this.w.fx.debris(this.x, this.z, 1.6, 16, 0xd8d8d8);
        audio.sfx('heavy');
        this.w.events.popup('ゴンッ！！', this.x, 2.4, this.z, 'word');
        this.w.events.toast(TEXT.wallCrash, 1.8);
        this.stun(c.stun);
        return;
      }
      yield;
    }
    yield* this.wait(0.9, () => this.model.pose('bossStand', this.t, 8));
  }

  private *meeting(): Script {
    const m = M.meeting;
    const th = this.w.threat({ kind: 'circle', x: this.x, z: this.z, r: m.r }, m.windup, this, 0xffa010);
    audio.sfx('warn');
    this.w.events.popup(TEXT.rooted, this.x, 3.1, this.z, 'say');
    yield* this.wait(m.windup, () => {
      this.face(this.dirToPlayer, 6);
      this.model.pose('beckon', this.t, 14);
    });
    this.w.fx.ring(this.x, this.z, m.r, 0xffc040);
    audio.sfx('stamp');
    const r = this.w.strike(th.shape, m.dmg, this.x, this.z, { knock: 0.5, root: m.root });
    if (r === 'hit') {
      yield* this.wait(0.25);
      yield* this.papers();
    } else yield* this.wait(m.recover, () => this.model.pose('point', 0, 12));
  }
}
