import * as THREE from 'three';
import { audio, vibrate } from '../audio/audio';
import { PLAIN_LIGHT, type Element } from '../config/look';
import { lastHit, type Beat, type SpecialDef } from '../config/specials';
import { FINALES, type Finale } from '../config/finales';
import { FINISH } from '../config/turns';
import { clamp, dirTo, lerp, rand } from '../core/math';
import type { World } from '../combat/world';
import type { Foe } from '../battle/foe';
import { outlineMaterial, metalMaterial } from '../render/materials';
import { finale, type Spot } from '../render/finale';
import { caster } from '../render/shade';
import { crystalBag } from '../render/arsenal';
import type { Player } from './player';

const ease = (k: number) => k * k * (3 - 2 * k),
  REACH = 6.5;
/** 必殺技の進行。台本（config/specials.ts）を時刻どおりに読む */
export class Special {
  readonly el: Element;
  /** 武器ごとの締め */ private fin: Finale;
  y = 0;
  private t = 0;
  private i = 0;
  private beats: Beat[];
  private jobs: { t: number; run: () => void }[] = [];
  private thing: {
    g: THREE.Group;
    t0: number;
    t1: number;
    x: number;
    z: number;
    h: number;
    size: number;
  } | null = null;
  private sx: number;
  private sz: number;
  private yaw: number;
  private ghostT = 0;
  private aura = 0;
  private orb: { t0: number; t1: number; r: number } | null = null;
  private ended = false;
  private share: number;
  /** 途中の当たりの威力。決めの一撃で、まとめて数字にする */ private owed = 0;
  private count = 0;
  constructor(
    private p: Player,
    private w: World,
    readonly d: SpecialDef,
    private target: Foe,
  ) {
    this.el = p.element;
    this.fin = FINALES[p.styleId];
    // 術は、本をしまって両手を空ける
    if (p.styleId === 'psy') p.weapon?.held.stow();
    this.beats = [...this.d.beats].sort((a, b) => a.t - b.t);
    this.sx = p.x;
    this.sz = p.z;
    this.yaw = w.cam.yaw;
    // 相手が多いほど、1人あたりは軽くする
    this.share = FINISH * (w.living.length > 1 ? 0.62 : 1);
    // 奥義は猫と一緒に出す。猫が育つほど強い
    if (d.cat) this.share *= 1 + w.cat.s.lv * 0.02;
    w.fx.blaze.mood(true, this.fin.dark);
    // カットインの後のため、大技の出だし、決めの直前をゆっくり見せる
    const big = this.beats.find((b) => ['beam', 'realm', 'rain', 'dash', 'twister', 'press'].includes(b.do));
    this.at(0.07, () => w.fx.slow(0.5, 0.45));
    if (big && big.t > 0.4) this.at(big.t + 0.03, () => w.fx.slow(0.45, 0.4));
    this.at(lastHit(this.d) - 0.13, () => {
      w.fx.slow(0.2, 0.55);
      audio.sfx('inhale');
      audio.say(p.hero, 'end');
    });
  }
  /** まだ決めの一撃が出ていない。この間、相手はゆっくり動く */
  get pending() {
    return !this.ended;
  }

  /** 打ち出す場所。手の先 */
  private palm(): Spot {
    const p = this.p;
    return { x: p.x + Math.sin(p.dir) * 0.72, y: this.y + 1.3, z: p.z + Math.cos(p.dir) * 0.72 };
  }
  private at(t: number, run: () => void) {
    this.jobs.push({ t, run });
  }
  /** 周りの全員に当てる。途中は手応えだけで、体力は決めの一撃で一度に減る */
  private hurt(dmg: number, last: boolean, small = false) {
    let any = false;
    this.count++;
    this.owed += dmg;
    const p = this.p,
      T = this.target,
      F = this.fin,
      // 真横へ飛ばすときは、押す側を横へずらす
      a = dirTo(p.x, p.z, T.x, T.z) - (F.side ? 1.35 : 0);
    for (const f of this.w.living) {
      if (Math.min(Math.hypot(f.x - T.x, f.z - T.z), Math.hypot(f.x - p.x, f.z - p.z)) - f.radius > REACH) continue;
      const before = f.hp,
        total = last ? this.owed * this.share * p.might * p.bite(f) : 0;
      if (
        f.takeHit(
          p.infuse({
            dmg: total,
            sx: last && F.side ? f.x - Math.sin(a) : last ? this.sx : p.x,
            sz: last && F.side ? f.z - Math.cos(a) : last ? this.sz : p.z,
            knock: last ? F.knock : 0.4,
            lift: last ? F.lift : undefined,
            crush: last ? 7 + Math.min(6, this.count * 0.3) : 0,
            down: last,
            heavy: last,
          }),
        ) !== 'hit'
      )
        continue;
      any = true;
      f.model.flash(0xffffff, last ? 0.3 : 0.1);
      // 締めの光は武器ごとの finale が受け持つ。ここでは小さな火花だけ
      this.w.fx.blaze.hit(f.x, 1.2 + f.y, f.z, false, this.el);
      if (!last) continue;
      p.afterglow(f, total, this.count);
      if (F.numb) f.chill();
      if (F.slam) this.slam(f);
      this.w.addCombo();
      this.w.events.popup(
        String(Math.max(1, Math.round(before - Math.max(0, f.hp)) || Math.round(total))),
        f.x,
        f.isBoss ? 2.8 : 2.2,
        f.z,
        'dmg big sum',
      );
    }
    if (any) {
      this.w.fx.hitStop(last ? F.stop : small ? 0 : 0.025);
      audio.sfx(last ? 'heavy' : 'hit');
    }
    this.w.fx.addShake(last ? 0.7 : 0.16);
  }

  /** 打ち上げた相手を、宙から床へ叩きつける */
  private slam(f: Foe) {
    this.at(this.t + 0.3, () => {
      if (!f.plunge()) return;
      this.w.fx.blaze.streak(f.x, 1.4, f.z, 3, 1.57, this.el, 0.2);
      this.at(this.t + 0.08, () => {
        this.w.fx.blaze.crack(f.x, f.z, 1.6, this.el, 1.3);
        this.w.fx.blaze.smoke(f.x, 0.2, f.z, 8, this.el, 1, 1.2, 1);
        this.w.fx.addShake(0.4);
        audio.cue('land');
      });
    });
  }
  private run(b: Beat) {
    const p = this.p,
      w = this.w,
      T = this.target,
      B = w.fx.blaze,
      el = this.el,
      mid = 1.2;
    switch (b.do) {
      case 'circle':
        B.circle(p.x, 0, p.z, b.r, el, b.sec, 1.6);
        audio.sfx('charge');
        break;
      case 'aura':
        this.aura = b.t + b.sec;
        break;
      case 'orb':
        this.orb = { t0: b.t, t1: b.t + b.sec, r: b.r };
        audio.sfx('inhale');
        break;
      case 'dash': {
        // 相手をはさんで反対側へ抜ける
        const a = dirTo(p.x, p.z, T.x, T.z) + rand(-0.7, 0.7),
          r = T.radius + 1.5;
        B.ghost(p.model, 0.4);
        p.x = T.x + Math.sin(a) * r;
        p.z = T.z + Math.cos(a) * r;
        w.stage.move(p, p.radius);
        this.sx = p.x;
        this.sz = p.z;
        p.dir = a;
        B.slash(T.x, mid, T.z, a + Math.PI / 2, 2.5, 1.5, rand(-1, 1), el, 0.24, 0.72);
        audio.sfx('swing');
        this.hurt(b.dmg, false);
        break;
      }
      case 'cut':
        for (let i = 0; i < b.n; i++) {
          B.slash(
            T.x,
            mid + rand(-0.2, 0.5),
            T.z,
            rand(0, 6.28),
            b.r * rand(0.75, 1.1),
            1.6,
            rand(-1.4, 1.4),
            el,
            0.42,
            0.78,
          );
        }
        audio.sfx('swingHeavy');
        this.hurt(b.dmg, !!b.last);
        break;
      case 'rain':
        for (let i = 0; i < b.n; i++)
          this.at(b.t + i * b.gap, () => {
            const foes = w.living.filter((f) => Math.hypot(f.x - T.x, f.z - T.z) < REACH),
              f = i % 2 || !foes.length ? T : foes[(i >> 1) % foes.length],
              r = i % 3 ? rand(0.4, 3) : 0.2,
              a = rand(0, 6.28),
              x = f.x + Math.cos(a) * r,
              z = f.z + Math.sin(a) * r;
            if (b.shape === 'bolt') {
              B.bolt(x, z, 11, el, 2.4, 0.4);
              B.flare(x, 0.4, z, 1.5, el, 0.2);
              B.crack(x, z, 1.1, el, 0.9);
              B.sparks(x, 0.2, z, 8, el, 9, 1.2);
              audio.sfx('shoot');
              this.hurt(b.dmg / b.n, false, true);
              return;
            }
            const from: [number, number, number] = b.own
              ? [p.x + rand(-0.4, 0.4), this.y + 1.3, p.z + rand(-0.4, 0.4)]
              : [x + rand(-5, 5), rand(9, 12), z + rand(-6, 2)];
            if (b.own) {
              B.flare(from[0], from[1], from[2], 0.7, el, 0.1);
              audio.sfx('shoot');
            }
            B.drop(b.shape, from, [x, 0.2, z], b.own ? 0.22 : 0.3, b.size, el, () => {
              if (this.gone) return;
              if (b.shape === 'card' || b.shape === 'arrow') {
                // 刃物は破裂させず、刺さった所に筋と火花だけを残す
                B.streak(x, 0.7, z, 1.7 * b.size, 1.57 + rand(-0.35, 0.35), el, 0.2);
                B.sparks(x, 0.3, z, 9, el, 9, 1.1);
                B.flare(x, 0.4, z, 0.55, el, 0.12);
                audio.cue(b.shape === 'arrow' ? 'bow.hit' : 'cards.hit', 0.8);
                this.hurt(b.dmg / b.n, false, true);
                return;
              }
              B.flare(x, 0.5, z, 1.2 * b.size, el, 0.2);
              B.dome(x, 0.1, z, 1.3 * b.size, el, 0.32);
              B.sparks(x, 0.3, z, 7, el, 8, 1.3);
              if (b.size > 1.2) {
                B.crack(x, z, 1.3, el, 1);
                B.smoke(x, 0.3, z, 3, el, 0.5, 1);
              }
              audio.sfx(b.size > 1.2 ? 'heavy' : 'hit');
              this.hurt(b.dmg / b.n, false, true);
            });
          });
        break;
      case 'beam': {
        const dir = dirTo(p.x, p.z, T.x, T.z);
        p.dir = dir;
        const x = p.x + Math.sin(dir) * 0.8,
          z = p.z + Math.cos(dir) * 0.8;
        B.beam(x, 1.15, z, dir, 22, b.r, el, b.sec);
        B.flare(x, 1.15, z, b.r * 1.7, el, b.sec);
        B.dome(x, 1.15, z, b.r * 2.2, el, 0.5);
        audio.sfx('copier');
        audio.sfx('shout');
        vibrate([30, 20, 200]);
        w.fx.flash = 0.75;
        for (let i = 0; i < b.n; i++)
          this.at(b.t + 0.06 + (i / b.n) * b.sec * 0.92, () => {
            this.hurt(b.dmg / b.n, false, true);
            w.fx.addShake(0.4);
            w.fx.punch(0.3);
            B.dome(x + Math.sin(dir) * (2 + i * 1.6), 1.15, z + Math.cos(dir) * (2 + i * 1.6), b.r * 1.7, el, 0.35);
            for (let k = 0; k < 14; k++) {
              const q = rand(0, 12);
              B.puff(
                x + Math.sin(dir) * q,
                1.15 + rand(-1, 1) * b.r,
                z + Math.cos(dir) * q,
                [Math.sin(dir) * 22, rand(-1, 2), Math.cos(dir) * 22],
                0.4,
                0.06,
                el.b,
                3.2,
              );
            }
          });
        break;
      }
      case 'twister':
        B.twister(T.x, T.z, b.r, 9, el, b.sec);
        audio.sfx('inhale');
        for (let i = 0; i < b.n; i++)
          this.at(b.t + 0.1 + (i / b.n) * b.sec * 0.9, () => {
            this.hurt(b.dmg / b.n, false, true);
            B.smoke(T.x, 0.3, T.z, 5, el, b.r * 0.6, 1.4, 4);
            w.fx.papers(T.x, 0.6, T.z, 4, 0xffffff, 9);
            const a = i * 1.7;
            B.slash(T.x, 0.7 + i * 0.35, T.z, a, 2.6, 2.8, 0.2, el, 0.4, 0.75);
          });
        break;
      case 'press':
        this.press(b, T.x, T.z);
        audio.sfx('throw');
        break;
      case 'jab': {
        const a = dirTo(p.x, p.z, T.x, T.z),
          y = 1.05 + (this.count % 3) * 0.2;
        B.ring(T.x, y, T.z, a, 0.55, el, 0.2);
        B.flare(T.x, y, T.z, 0.7, el, 0.12);
        audio.sfx('hit');
        this.hurt(b.dmg, false);
        break;
      }
      case 'end':
        finale(this.fin.kind, w.fx, this.palm(), { x: T.x, y: mid, z: T.z }, b.r, el, (s, f) => this.at(b.t + s, f));
        this.hurt(b.dmg, !!b.last);
        w.hitProps(T.x, T.z, b.r * 0.6, 60);
        vibrate([40, 30, 120]);
        w.fx.flash = b.last ? 0.5 : 0.25;
        w.fx.punch(b.last ? 1 : 0.5);
        if (b.last) {
          this.ended = true;
          w.fx.slow(0.22, this.fin.slow);
          if (!this.d.cat) this.at(b.t + 0.2, () => w.cat.finish());
          w.events.popup(this.d.word, T.x, 4, T.z, 'word');
          this.at(b.t + 0.32, () => w.fx.blaze.mood(false));
        }
        break;
      case 'realm':
        w.fx.realm.open(b.kind, T.x, T.z, el);
        w.realm = true;
        w.fx.flash = 0.85;
        w.fx.punch(0.8);
        audio.sfx('stamp');
        audio.sfx('perfect');
        this.at(b.t + b.sec, () => this.closeRealm());
        break;
    }
  }
  private closeRealm() {
    if (!this.w.realm) return;
    this.w.realm = false;
    this.w.fx.realm.close();
    this.w.fx.flash = 0.8;
    audio.sfx('break');
  }
  private press(b: Extract<Beat, { do: 'press' }>, x: number, z: number) {
    const geo = crystalBag().build(),
      g = new THREE.Group();
    g.add(
      new THREE.Mesh(geo, metalMaterial()),
      new THREE.Mesh(geo, outlineMaterial(0.012)),
      caster(new THREE.Mesh(geo)),
    );
    g.scale.setScalar(b.size);
    g.traverse((o) => {
      o.frustumCulled = false;
    });
    this.w.scene.add(g);
    this.thing = {
      g,
      t0: b.t,
      t1: b.t + b.fall,
      x,
      z,
      h: 15,
      size: b.size,
    };
    this.moveThing(b.t);
  }
  private moveThing(t: number) {
    const q = this.thing;
    if (!q) return;
    const k = clamp((t - q.t0) / (q.t1 - q.t0), 0, 1),
      el = this.el,
      B = this.w.fx.blaze,
      g = q.g;
    g.position.set(
      q.x,
      k < 0.55 ? lerp(q.h, q.h * 0.62, ease(k / 0.55)) : lerp(q.h * 0.62, 0, ((k - 0.55) / 0.45) ** 2),
      q.z,
    );
    g.rotation.y = this.yaw;
    if (k < 1) B.aura(g.position.x + rand(-1.5, 1.5), g.position.y, g.position.z + rand(-1.5, 1.5), el, 1.2, 2);
    if (t > q.t1 + 0.4) this.drop();
  }
  private drop() {
    const g = this.thing?.g;
    if (!g) return;
    g.removeFromParent();
    g.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.thing = null;
  }

  /** 1こま進める。終わったら true */
  update(t: number, dt: number): boolean {
    const p = this.p,
      w = this.w,
      d = this.d,
      T = this.target,
      B = w.fx.blaze;
    this.t = t;
    while (this.i < this.beats.length && this.beats[this.i].t <= t) this.run(this.beats[this.i++]);
    // 動かした先で次の予定が増えることがある
    const due = this.jobs.filter((j) => j.t <= t);
    this.jobs = this.jobs.filter((j) => j.t > t);
    for (const j of due) j.run();
    // 姿勢
    let q = d.pose[0];
    for (const k of d.pose) if (k[0] <= t) q = k;
    p.model.pose(q[1], q[2] + (t - q[0]) * q[3], 30);
    // 位置
    if (d.fly && t >= d.fly[0][0]) {
      const F = d.fly,
        a = dirTo(T.x, T.z, this.sx, this.sz),
        L0 = Math.hypot(this.sx - T.x, this.sz - T.z),
        far = (f: (typeof F)[number]) => (f[2] === undefined ? L0 : f[2] + T.radius);
      let i = 0;
      while (i < F.length - 1 && F[i + 1][0] <= t) i++;
      const A = F[i],
        Z = F[Math.min(F.length - 1, i + 1)],
        k = Z === A ? 1 : clamp((t - A[0]) / (Z[0] - A[0]), 0, 1),
        e = Z[1] < A[1] ? k * k : 1 - (1 - k) ** 2,
        L = lerp(far(A), far(Z), e);
      this.y = lerp(A[1], Z[1], e);
      p.x = T.x + Math.sin(a) * L;
      p.z = T.z + Math.cos(a) * L;
      w.stage.move(p, p.radius);
      if (Z[1] !== A[1] && k < 1 && (this.ghostT -= dt) <= 0) {
        this.ghostT = 0.05;
        B.ghost(p.model, 0.35);
      }
      if (this.y > 0.5 && k < 1 && Z[1] < A[1]) B.streak(p.x, this.y + 1.6, p.z, 2.2, 1.57, this.el, 0.12);
    }
    if (d.beats.every((b) => b.do !== 'dash') || t < 0.4)
      p.dir = Math.hypot(T.x - p.x, T.z - p.z) > 0.3 ? dirTo(p.x, p.z, T.x, T.z) : p.dir;
    if (t < this.aura) B.aura(p.x, this.y, p.z, PLAIN_LIGHT, 0.7, 2);
    if (this.orb && t >= this.orb.t0 && t < this.orb.t1) {
      const o = this.orb,
        k = (t - o.t0) / (o.t1 - o.t0),
        x = p.x + Math.sin(p.dir) * 0.62,
        z = p.z + Math.cos(p.dir) * 0.62,
        y = this.y + 1.15;
      if (Math.floor(t * 14) !== Math.floor((t - dt) * 14)) B.flare(x, y, z, 0.4 + o.r * k, this.el, 0.16);
      for (let i = 0; i < 2; i++) {
        const a = rand(0, 6.28),
          e = rand(-1, 1),
          r = 2.2;
        B.puff(
          x + Math.cos(a) * r,
          y + e * r,
          z + Math.sin(a) * r,
          [-Math.cos(a) * r * 3.2, -e * r * 3.2, -Math.sin(a) * r * 3.2],
          0.3,
          0.05,
          this.el.b,
          3,
          0,
          0,
          0,
          0,
        );
      }
      w.fx.addShake(0.08 * k);
    }
    this.moveThing(t);
    this.camera(t);
    if (t >= d.time) {
      this.end();
      return true;
    }
    return false;
  }
  private camera(t: number) {
    const C = this.d.cam,
      p = this.p,
      T = this.target;
    let i = 0;
    while (i < C.length - 1 && C[i + 1][0] <= t) i++;
    const A = C[i],
      Z = C[Math.min(C.length - 1, i + 1)],
      cutNext = Z[6] === 1,
      k = Z === A || cutNext ? 0 : ease(clamp((t - A[0]) / (Z[0] - A[0]), 0, 1)),
      m = (n: number) => lerp(A[n] as number, Z[n] as number, k);
    const who = m(5),
      hy = this.y * (1 - who),
      base = dirTo(this.sx, this.sz, T.x, T.z) + Math.PI;
    const yaw = base + m(1),
      h = Math.max(0.35, hy + m(3));
    this.w.cam.shot = { x: lerp(p.x, T.x, who), y: hy + m(4), z: lerp(p.z, T.z, who), dist: m(2), height: h, yaw };
    if (A[6] === 1 && t - A[0] < 0.02) this.w.cam.cut();
  }
  private gone = false;
  /** 途中でやめるときも、必ず後片付けをする */
  end() {
    if (this.gone) return;
    this.gone = true;
    this.ended = true;
    this.drop();
    this.jobs = [];
    this.closeRealm();
    this.w.fx.blaze.mood(false);
    if (this.d.cat) this.w.cat.leave();
    this.w.cam.shot = null;
    if (this.w.living.length) this.p.weapon?.held.take();
    this.y = 0;
  }
}
