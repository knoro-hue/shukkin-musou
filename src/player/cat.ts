import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { CATS, PAWS, type CatId, type PawId } from '../config/cats';
import { clamp, dirTo, lerp, rand, turnTo } from '../core/math';
import type { Foe } from '../battle/foe';
import { CAT_HOME, type Perch } from '../config/stages';
import { HOME } from '../config/turns';
import { hasPerk, pawPower, type CatState } from '../life/cats';
import { STRIDE, CatModel, type CatPose } from '../render/cat';

/** 主人公についてくる猫。戦いでは自分の番に、選ばれた手を使う */
export class Cat {
  model: CatModel | null = null;
  id: CatId = 'kinako';
  s!: CatState;
  x = 0;
  z = 0;
  private y = 0;
  dir = 0;
  private t = Math.random() * 9;
  /** 戦いに加わらない（練習や確認用） */ away = false;
  private stray = 0;
  private job: {
    f: Foe;
    paw: PawId;
    t: number;
    x: number;
    z: number;
    done: boolean;
    again: boolean;
    run?: () => void;
  } | null = null;
  private pose = 0;
  private phase = 0;
  private fast = false;
  private spin = 0;
  /** 吹き出しで話している（game/guide.ts） */ talking = false;
  /** 盗んだ小銭を財布へ入れる */ earn: (yen: number) => void = () => {};
  constructor(private w: World) {}

  /** 連れて行く猫と、育ち具合 */
  become(id: CatId, s: CatState) {
    this.s = s;
    if (this.model?.id === id) return;
    this.model?.dispose();
    this.id = id;
    this.model = new CatModel(id);
    this.w.scene.add(this.model.group);
  }
  get name() {
    return CATS[this.id].name;
  }
  /** 戦いで番が回る */
  get joins() {
    return !!this.model && !this.away;
  }
  /** カメラに渡す、体の場所と大きさ */
  readonly body = ((c: Cat) => ({
    get x() {
      return c.x;
    },
    get y() {
      return c.y;
    },
    get z() {
      return c.z;
    },
    model: { height: 0.6 },
  }))(this);
  /** 主人公のそばへ置く */
  settle(x: number, z: number, dir: number) {
    this.x = x;
    this.z = z;
    this.dir = dir;
    this.y = this.stray = 0;
    this.job = null;
    this.sync(0);
  }
  come() {
    const p = this.w.player;
    this.settle(p.x + Math.sin(p.dir + 0.75) * 1.2, p.z + Math.cos(p.dir + 0.75) * 1.2, p.dir);
  }

  /** 合わせ技：技の奥義と最終奥義の最後に、全員へ飛びかかる */
  finish() {
    if (!hasPerk(this.s, 'join')) return;
    const w = this.w;
    let any = false;
    for (const f of w.living) {
      any = true;
      this.scratch(f, 1.4);
    }
    if (!any) return;
    this.meow();
    w.events.toast(`${this.name}の合わせ技！`, 1.4);
  }
  private meow() {
    audio.sfx('meow');
    this.w.events.popup('ニャッ！', this.x, 1.1, this.z, 'say');
  }

  update(dt: number, fighting: boolean) {
    if (!this.model || dt <= 0) return;
    this.t += dt;
    if (this.job) this.help(dt);
    else this.follow(dt, fighting);
    this.sync(dt);
  }
  /** 会話や仕事の間は、近くで座って待つ */
  rest(dt: number) {
    if (!this.model) return;
    this.t += dt;
    this.job = null;
    this.y = 0;
    this.model.pose('sit', this.t);
    this.sync(dt);
  }

  /** エレベーターの映像。決まった所を歩くか、座る */
  ride(x: number, z: number, dir: number, walking: boolean) {
    const go = Math.hypot(x - this.x, z - this.z);
    Object.assign(this, { x, z, dir, y: 0, stray: 0, job: null });
    if (!this.model) return;
    this.t += 1 / 60;
    if (walking) this.phase += Math.min(0.1, go / STRIDE.walk);
    this.model.pose(walking ? 'walk' : 'sit', walking ? this.phase : this.t);
    this.sync(1 / 60);
  }

  // --- 自宅：気ままに歩き、飛び乗り、毛づくろいをする ---
  /** 家での気分。until まで続け、終わったら次を選ぶ */
  private mood: {
    kind: 'rest' | 'walk' | 'jump' | 'chase';
    pose: CatPose;
    t: number;
    until: number;
    path: number[];
    from: [number, number, number];
    to: Perch | null;
  } | null = null;
  /** いる点の番号。飛び乗っている間は、その台 */
  private dot = 0;
  private on: Perch | null = null;
  private free = false;
  private perches: Perch[] = [];
  /** 居間に放す。towers は、いまの部屋にある飛び乗れる所 */
  loose(perches: Perch[]) {
    const n = Math.floor(rand(0, CAT_HOME.dots.length - 2)),
      [x, z] = CAT_HOME.dots[n];
    this.settle(x, z, rand(-1, 1));
    this.free = true;
    this.dot = n;
    this.on = null;
    this.perches = perches;
    this.mood = null;
  }
  /** 1か所にとどめる。その場で座ったり、毛づくろいをしたりする */
  stay(x: number, z: number, dir: number) {
    this.settle(x, z, dir);
    this.free = false;
    this.mood = null;
  }
  /** 世話の間、決めた所で決めた姿勢を取らせる */
  pin(pose: CatPose, x: number, y: number, z: number, dir: number) {
    this.free = false;
    this.x = x;
    this.y = y;
    this.z = z;
    this.dir = dir;
    this.mood = { kind: 'rest', pose, t: 0, until: 1e9, path: [], from: [x, y, z], to: null };
  }
  private rested(): NonNullable<Cat['mood']> {
    const [pose, a, b] = (
      [
        ['sit', 2.5, 5],
        ['groom', 2.8, 5],
        ['stretch', 1.6, 2.2],
        ['stand', 1, 2.2],
        ['sleep', 5, 9],
      ] as [CatPose, number, number][]
    )[Math.floor(rand(0, this.on ? 5 : 4.35))];
    return { kind: 'rest', pose, t: 0, until: rand(a, b), path: [], from: [this.x, this.y, this.z], to: null };
  }
  /** 点から点への道順 */
  private way(a: number, b: number): number[] {
    const back = new Map([[a, a]]),
      line = [a];
    for (const n of line)
      for (const w of CAT_HOME.ways)
        if (w.includes(n)) {
          const m = w[0] === n ? w[1] : w[0];
          if (!back.has(m)) {
            back.set(m, n);
            line.push(m);
          }
        }
    const out: number[] = [];
    for (let n = b; n !== a; n = back.get(n)!) out.unshift(n);
    return out;
  }
  private choose(): NonNullable<Cat['mood']> {
    const base = { ...this.rested(), pose: 'walk' as CatPose, until: 99 };
    if (!this.free) return this.rested();
    // 動いた後はひと休み、休んだ後は動く
    if (this.mood && this.mood.kind !== 'rest') return this.rested();
    if (this.on) {
      const [x, z] = CAT_HOME.dots[this.on[0]];
      return { ...base, kind: 'jump', to: [this.on[0], x, 0, z, dirTo(this.x, this.z, x, z)] };
    }
    const up = this.perches.filter((p) => p[0] === this.dot),
      r = Math.random();
    if (up.length && r < 0.6) return { ...base, kind: 'jump', to: up[Math.floor(rand(0, up.length))] };
    // 自分のしっぽを追いかけるのは、広い所だけ
    if (r > 0.86 && this.dot >= 7) return { ...base, kind: 'chase', until: 2.4 };
    const goals = CAT_HOME.dots.map((_, i) => i).filter((i) => i !== this.dot),
      to = up.length || Math.random() < 0.6 ? goals[Math.floor(rand(0, goals.length))] : this.perches[0][0];
    return {
      ...base,
      kind: 'walk',
      path: this.way(this.dot, to === this.dot ? goals[0] : to),
      pose: r > 0.75 ? 'run' : 'walk',
    };
  }
  home(dt: number) {
    const m = this.model;
    if (!m) return;
    this.t += dt;
    if (!this.mood || this.mood.t >= this.mood.until) this.mood = this.choose();
    const q = this.mood;
    q.t += dt;
    if (q.kind === 'rest') m.pose(q.pose, this.t);
    else if (q.kind === 'chase') {
      // その場で小さく回る
      const v = 1.1,
        r = 0.19;
      this.dir += (v / r) * dt;
      this.x += Math.sin(this.dir) * v * dt;
      this.z += Math.cos(this.dir) * v * dt;
      this.phase += (v / STRIDE.walk) * dt;
      m.pose('walk', this.phase);
    } else if (q.kind === 'walk') {
      const run = q.pose === 'run',
        v = run ? 1.9 : 0.62,
        n = q.path[0];
      if (n === undefined) q.t = q.until;
      else {
        const [x, z] = CAT_HOME.dots[n],
          d = Math.hypot(x - this.x, z - this.z);
        this.dir = turnTo(this.dir, dirTo(this.x, this.z, x, z), (run ? 11 : 5) * dt);
        const go = Math.min(d, v * dt);
        if (d > 1e-4) {
          this.x += ((x - this.x) / d) * go;
          this.z += ((z - this.z) / d) * go;
        }
        if (d < 0.03) {
          this.dot = n;
          q.path.shift();
        }
        this.phase += (v / STRIDE[run ? 'run' : 'walk']) * dt;
        m.pose(q.pose, this.phase);
      }
    } else {
      // 身を低くしてから、弧を描いて跳ぶ
      const [, x, y, z, dir] = q.to!,
        k = clamp((q.t - 0.45) / 0.42, 0, 1),
        [fx, fy, fz] = q.from;
      this.dir = turnTo(this.dir, k < 1 ? dirTo(fx, fz, x, z) : dir, (k < 1 ? 9 : 5) * dt);
      this.x = lerp(fx, x, k);
      this.z = lerp(fz, z, k);
      this.y = lerp(fy, y, k) + 4 * 0.22 * k * (1 - k);
      m.pose(k <= 0 ? 'stand' : k < 1 ? 'leap' : 'stand', this.t);
      if (q.t > 1.3) {
        this.on = y > 0 ? q.to : null;
        q.t = q.until;
      }
    }
    this.sync(dt);
  }

  private follow(dt: number, fighting: boolean) {
    const p = this.w.player,
      st = this.w.stage,
      a = p.dir + 0.75,
      // 戦いの間は、主人公の立ち位置のそばで待つ
      tx = fighting ? HOME.x - 1.7 : p.x + Math.sin(a) * 1.45,
      tz = fighting ? HOME.z + 0.7 : p.z + Math.cos(a) * 1.45,
      d = Math.hypot(tx - this.x, tz - this.z),
      m = this.model!;
    this.y = Math.max(0, this.y - 6 * dt);
    // 引っかかったら、主人公の後ろへ跳んで追いつく
    this.stray = d > 4 ? this.stray + dt : 0;
    if (d > 12 || this.stray > 1.6) {
      this.come();
      this.w.fx.debris(this.x, this.z, 0.2, 4, 0xe8e0d8);
      return;
    }
    if (d > (this.pose ? 0.25 : 0.9)) {
      const v = clamp(d * 3.6, 0.8, 13),
        go = Math.min(d, v * dt);
      this.pose = 1;
      this.dir = turnTo(this.dir, dirTo(this.x, this.z, tx, tz), 14 * dt);
      this.x += ((tx - this.x) / d) * go;
      this.z += ((tz - this.z) / d) * go;
      st.move(this, 0.16);
      this.fast = v > (this.fast ? 1.3 : 1.8);
      const gait = this.fast ? 'run' : 'walk';
      // 進んだ距離に足運びを合わせる。小さな足が目で追えなくなる速さは超えない
      this.phase += Math.min(v / STRIDE[gait], this.fast ? 4 : 3) * dt;
      m.pose(gait, this.phase);
      this.spin = 0;
      return;
    }
    this.pose = 0;
    this.spin += dt;
    // 話す間は、主人公の方を向く
    if (this.talking && !fighting) this.dir = turnTo(this.dir, dirTo(this.x, this.z, p.x, p.z), 7 * dt);
    if (fighting) this.dir = turnTo(this.dir, p.dir, 8 * dt);
    m.pose(!fighting && this.spin > 1.4 ? 'sit' : 'stand', this.t);
  }

  // --- 手を貸す ---
  /** 手を貸している最中 */
  get busy() {
    return !!this.job;
  }
  /** 猫の番。決まった手を使う */
  use(paw: PawId, f: Foe) {
    const own = paw === 'heal' || paw === 'cheer';
    this.job = { f, paw, t: 0, x: this.x, z: this.z, done: false, again: hasPerk(this.s, 'twice') };
    if (!own) this.meow();
  }
  /** 道具を主人公に渡す。渡した瞬間に run を呼ぶ */
  give(f: Foe, run: () => void) {
    this.job = { f, paw: 'cheer', t: 0, x: this.x, z: this.z, done: false, again: false, run };
  }
  /** 肉球が触れた所に、足あとの光を残す */
  private touch(a: number) {
    const { fx, player: p } = this.w,
      x = p.x + Math.sin(a) * 0.24,
      z = p.z + Math.cos(a) * 0.24,
      y = p.model.height * 0.62;
    fx.paw(x, y, z, 0.3, 0.12);
    for (let i = 0; i < 4; i++)
      fx.paw(
        p.x + Math.sin(a + (i - 1.5) * 0.9) * 0.62,
        0.55 + i * 0.36,
        p.z + Math.cos(a + (i - 1.5) * 0.9) * 0.62,
        0.11,
        (i - 1.5) * 0.35,
      );
  }
  private help(dt: number) {
    const j = this.job!,
      m = this.model!,
      p = this.w.player,
      own = j.paw === 'heal' || j.paw === 'cheer';
    j.t += dt;
    if (own) {
      // 主人公の前へ跳んで、胸元に肉球を当てる。当てた所から魔法が広がる
      const hop = 0.34,
        back = j.again ? 0.95 : 1.05,
        a = dirTo(p.x, p.z, j.x, j.z),
        r = 0.52,
        tx = p.x + Math.sin(a) * r,
        tz = p.z + Math.cos(a) * r,
        high = p.model.height * 0.42;
      this.dir = turnTo(this.dir, a + Math.PI, 16 * dt);
      if (j.t < hop) {
        const k = j.t / hop,
          e = k * k * (3 - 2 * k);
        this.x = lerp(j.x, tx, e);
        this.z = lerp(j.z, tz, e);
        this.y = high * e + 4 * 0.28 * k * (1 - k);
        m.pose('leap', this.t);
        return;
      }
      if (j.t < back) {
        this.x = tx;
        this.z = tz;
        this.y = high + Math.sin((j.t - hop) * 5) * 0.03;
        m.pose('pat', this.t);
        if (!j.done) {
          j.done = true;
          this.meow();
          this.touch(a);
          if (j.run) j.run();
          else this.act(j.f, j.paw);
        }
        return;
      }
      if (j.again) {
        this.job = { ...j, t: hop, done: false, again: false };
        return;
      }
      // とんぼ返りで、元の場所へ戻る
      const k = Math.min(1, (j.t - back) / 0.34);
      this.x = lerp(tx, j.x, k);
      this.z = lerp(tz, j.z, k);
      this.y = high * (1 - k * k) + 4 * 0.16 * k * (1 - k);
      m.pose('leap', this.t);
      if (k >= 1) this.job = null;
      return;
    }
    if (!j.f.alive && !j.done) {
      this.job = null;
      return;
    }
    if (j.t < 0.32) {
      const k = j.t / 0.32,
        a = dirTo(j.f.x, j.f.z, j.x, j.z),
        r = j.f.radius + 0.35;
      this.x = lerp(j.x, j.f.x + Math.sin(a) * r, k);
      this.z = lerp(j.z, j.f.z + Math.cos(a) * r, k);
      this.y = 4 * 0.75 * k * (1 - k) + 0.75 * k * (j.paw === 'lure' ? 0 : 1);
      this.dir = a + Math.PI;
      m.pose('leap', this.t);
      return;
    }
    m.pose('swipe', this.t);
    if (!j.done) {
      j.done = true;
      this.act(j.f, j.paw);
    }
    this.y = Math.max(0, this.y - dt * (j.t > 0.55 ? 5 : 0.4));
    if (j.t > 0.72) {
      if (j.again && j.f.alive) this.job = { ...j, x: this.x, z: this.z, t: 0, done: false, again: false };
      else this.job = null;
    }
  }
  private scratch(f: Foe, k: number, big = false, paw: PawId = 'claw', fell = big) {
    const w = this.w,
      el = w.player.element,
      dmg = Math.max(4, pawPower(this.id, this.s, paw) * k);
    if (
      f.takeHit({
        dmg,
        sx: this.x,
        sz: this.z,
        knock: fell ? 9 : big ? 3 : 1.5,
        crush: fell ? 3 : big ? 1.4 : 0.6,
        down: fell,
        heavy: big,
      }) !== 'hit'
    )
      return;
    w.addCombo();
    w.events.popup(String(Math.round(dmg)), f.x + rand(-0.3, 0.3), f.isBoss ? 2.8 : 2, f.z, big ? 'dmg big' : 'dmg');
    w.fx.blaze.slash(f.x, 1.1, f.z, rand(0, 6.28), big ? 1.8 : 1.1, 1.2, rand(-1, 1), el, 0.24, 0.6);
    w.fx.blaze.hit(f.x, 1.1, f.z, big, el);
    audio.sfx(big ? 'heavy' : 'hit', 'rulers');
    w.fx.hitStop(big ? 0.05 : 0.015);
  }
  private act(f: Foe, paw: PawId) {
    const w = this.w,
      p = w.player,
      v = pawPower(this.id, this.s, paw);
    switch (paw) {
      case 'claw':
        for (let i = 0; i < 3 && f.alive; i++) this.scratch(f, 1);
        break;
      case 'punch':
        // 毎番打てるので、倒れさせない
        this.scratch(f, 1, true, 'punch', false);
        w.events.popup('猫パンチ！', f.x, 3, f.z, 'word');
        break;
      case 'heal':
        p.heal(Math.round(v));
        w.events.popup(`+${Math.round(v)}`, p.x, 1.75, p.z, 'heal');
        w.fx.mend(p.x, p.z, p.model.height);
        audio.cue('el.light', 0.6, 1.25);
        audio.sfx('heal');
        break;
      case 'steal': {
        const yen = Math.round((200 + this.s.lv * 60) * rand(0.7, 1.4));
        this.scratch(f, 0.6);
        p.addFury(v);
        this.earn(yen);
        w.events.popup(`${yen}円とリミットを頂戴`, this.x, 1.5, this.z, 'item');
        audio.sfx('pickup');
        break;
      }
      case 'lure':
        f.chill();
        w.events.popup('じゃま！', f.x, 1.4, f.z, 'item');
        break;
      case 'cheer':
        p.cheerN = Math.round(v);
        w.events.popup(`威力アップ ${Math.round(v)}手番`, p.x, 2.4, p.z, 'item');
        w.fx.ring(p.x, p.z, 1.8, PAWS.cheer.color, 0.5);
        audio.sfx('clear');
        break;
    }
  }

  sync(dt: number) {
    const m = this.model;
    if (!m) return;
    m.group.position.set(this.x, this.y + this.w.stage.lift(this.x, this.z), this.z);
    m.group.rotation.set(0, this.dir, 0, 'YXZ');
    m.update(dt, this.job ? 26 : 13);
  }
}
