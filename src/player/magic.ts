import { audio, vibrate } from '../audio/audio';
import type { World } from '../combat/world';
import { CASTING } from '../config/orbs';
import type { ElementDef } from '../config/elements';
import { rand } from '../core/math';
import type { Foe } from '../enemy/foe';
import type { Spell } from '../life/orbs';
import type { Player } from './player';

/** これから起こる1発。only があれば、その相手だけに当てる */
interface Burst {
  t: number;
  sp: Spell;
  foe: Foe | null;
  only: boolean;
  x: number;
  z: number;
  mul: number;
  last: boolean;
}
/** 1発ごとの間（秒） */
const GAP = 0.14;

/** 魔晶石の魔法：待ち時間と、離れた所で起こる爆発 */
export class Magic {
  spells: Spell[] = [];
  readonly waits = new Map<number, number>();
  /** 「刻」の石で縮む待ち時間の倍率 */ haste = 1;
  private at = 0;
  private bursts: Burst[] = [];
  private cures: { t: number; hp: number }[] = [];

  constructor(
    private p: Player,
    private w: World,
  ) {}
  /** 次に放つ魔法。待ち時間の済んだものを、穴の順に回す */
  get next(): Spell | null {
    const S = this.spells;
    for (let i = 0; i < S.length; i++) {
      const q = S[(this.at + i) % S.length];
      if (!(this.waits.get(q.uid)! > 0)) return q;
    }
    return S.reduce<Spell | null>((a, b) => (!a || this.waits.get(b.uid)! < this.waits.get(a.uid)! ? b : a), null);
  }
  /** 残り時間（0〜1） */
  get wait() {
    const s = this.next;
    return s ? Math.min(1, (this.waits.get(s.uid) ?? 0) / (s.cd * this.haste)) : 0;
  }
  reset() {
    this.waits.clear();
    this.bursts = [];
    this.cures = [];
    this.at = 0;
  }
  spend(s: Spell) {
    this.waits.set(s.uid, this.w.practice ? 1 : s.cd * this.haste);
    this.at = (this.spells.indexOf(s) + 1) % this.spells.length;
  }
  cast(s: Spell, f: Foe | null) {
    const p = this.p;
    if (!s.el) {
      this.cures.push({ t: 0, hp: s.value });
      if (s.twin) this.cures.push({ t: CASTING.again, hp: s.value * s.twin });
      return;
    }
    this.w.fx.blaze.circle(p.x, 0, p.z, 1.5, s.el, 0.6, 2);
    this.w.fx.blaze.flare(p.x + Math.sin(p.dir) * 0.6, 1.3, p.z + Math.cos(p.dir) * 0.6, 1.1, s.el, 0.25);
    const x = f ? f.x : p.x + Math.sin(p.dir) * 5,
      z = f ? f.z : p.z + Math.cos(p.dir) * 5,
      put = (foe: Foe | null, only: boolean, mul: number, late: number) => {
        for (let i = 0; i < s.hits; i++)
          this.bursts.push({
            t: late + i * GAP,
            sp: s,
            foe,
            only,
            x: foe?.x ?? x,
            z: foe?.z ?? z,
            mul,
            last: i === s.hits - 1,
          });
      },
      wave = (mul: number, late: number) => {
        put(f, false, mul, late);
        if (!s.all) return;
        this.w.living
          .filter((o) => o !== f && o.solid && Math.hypot(o.x - x, o.z - z) < CASTING.spreadR)
          .slice(0, CASTING.spreadMax - 1)
          .forEach((o, i) => put(o, true, mul * s.all, late + 0.05 * (i + 1)));
      };
    wave(1, 0);
    if (s.twin) wave(s.twin, CASTING.again + (s.hits - 1) * GAP);
  }
  update(dt: number) {
    for (const [k, v] of this.waits) this.waits.set(k, Math.max(0, v - dt));
    for (const c of this.cures)
      if ((c.t -= dt) <= 0) {
        const { p, w } = this;
        p.heal(c.hp);
        w.fx.ring(p.x, p.z, 2.2, 0x60ff90, 0.6);
        w.fx.spark(p.x, 1, p.z, 16, 0x60ff90);
        w.events.popup(`+${Math.round(c.hp)}`, p.x, 2.4, p.z, 'item');
        audio.sfx('heal');
      }
    this.cures = this.cures.filter((c) => c.t > 0);
    const now = this.bursts.filter((b) => (b.t -= dt) <= 0);
    if (!now.length) return;
    this.bursts = this.bursts.filter((b) => b.t > 0);
    for (const b of now) this.burst(b);
  }
  private burst(b: Burst) {
    const { p, w } = this,
      s = b.sp,
      el = s.el!;
    if (b.foe?.alive) [b.x, b.z] = [b.foe.x, b.foe.z];
    this.show(b, el);
    const was = p.element;
    p.element = el;
    try {
      for (const f of w.living) {
        const d = Math.hypot(f.x - b.x, f.z - b.z);
        if (!f.solid || (b.only ? f !== b.foe : d > s.r + f.radius)) continue;
        const pull = s.id === 'wind' && !b.last && d > 0.3,
          hp = f.hp;
        p.land(f, f, {
          dmg: s.value * b.mul,
          sx: pull ? f.x + (f.x - b.x) / d : b.x,
          sz: pull ? f.z + (f.z - b.z) / d : b.z,
          knock: pull ? Math.min(6, d * 3) : b.last ? 6 + s.lv : 0.6,
          stagger: b.last ? 0.5 + s.lv * 0.2 : 0.3,
          heavy: b.last,
          down: b.last && s.lv > 1,
          breaks: b.last,
          stop: b.last ? undefined : 0.012,
        });
        if (s.drain) p.heal(Math.max(0, hp - Math.max(0, f.hp)) * s.drain);
      }
    } finally {
      p.element = was;
    }
    w.hitProps(b.x, b.z, s.r * 0.8, s.value * b.mul);
  }
  /** 属性ごとの見た目。レベルが上がるほど大きい */
  private show(b: Burst, el: ElementDef) {
    const { fx } = this.w,
      B = fx.blaze,
      { x, z } = b,
      { r, lv, id } = b.sp,
      k = b.only ? 0.7 : 1,
      ex = x + (b.last ? 0 : rand(-r, r) * 0.4),
      ez = z + (b.last ? 0 : rand(-r, r) * 0.4);
    if (id === 'fire') {
      B.pillar(x, z, r * 0.7 * k, 3 + lv * 2, el, 0.7);
      B.smoke(x, 0.6, z, 6 + lv * 3, el, r * 0.5, 1.1, 3);
      if (lv === 3 && !b.only) B.boom(x, z, r, el);
    } else if (id === 'ice') {
      B.pillar(ex, ez, 0.5 * k, 3 + lv, el, 0.35);
      B.shards(ex, 0.8, ez, 8 + lv * 5, el, 7);
      B.crack(ex, ez, r * 0.7 * k, el, 1);
    } else if (id === 'bolt') {
      for (let i = 0; i < lv; i++) B.bolt(ex + rand(-0.4, 0.4) * i, ez + rand(-0.4, 0.4) * i, 10, el, 1.4 + lv * 0.4);
      B.crack(ex, ez, r * k, el, 0.8);
    } else if (id === 'wind') {
      B.twister(x, z, r * 0.8 * k, 3 + lv, el, 0.3);
      B.sparks(x, 1, z, 5, el, 6);
    } else if (id === 'earth') {
      B.slam(x, z, r * k, el);
      B.shards(x, 0.6, z, 12 + lv * 6, el, 8);
      fx.debris(x, z, 0.4, 8 + lv * 3, 0x9a8a70);
    } else {
      B.pillar(ex, ez, r * 0.6 * k, 12, el, 0.4);
      B.dome(ex, 0.3, ez, r * k, el, 0.35);
    }
    B.flare(ex, 1.2, ez, r * k, el, 0.24);
    if (b.last && !b.only) {
      fx.punch(0.3 + lv * 0.12);
      fx.addShake(0.12 + lv * 0.08);
      vibrate(20);
    }
    audio.sfx(b.last ? 'heavy' : 'hit');
  }
}
