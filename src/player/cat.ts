import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { CATS, PAWS, type CatId, type PawId } from '../config/cats';
import { clamp, dirTo, lerp, rand, turnTo } from '../core/math';
import type { Foe } from '../battle/foe';
import { CAT_HOME, type Perch } from '../config/stages';
import { HOME } from '../config/turns';
import { hasPerk, pawPower, type CatState } from '../life/cats';
import { STRIDE, CatModel, type CatPose } from '../render/cat';

/** ユニット奥義での動き：box は挟んで殴る、cross は交差して裂く、shot は弾になって飛ぶ、star は星になって落ちる */
export type CatRole = 'box' | 'cross' | 'shot' | 'star';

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
  private stage: { role: CatRole; f: Foe; last: number; end: number } | null = null;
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
  settle(x: number, z: number, dir: number, up = 0) {
    this.x = x;
    this.z = z;
    this.dir = dir;
    this.y = this.stray = 0;
    this.perched = up;
    this.job = null;
    this.stage = null;
    this.held = null;
    this.sync(0);
  }
  /** 会話の間だけ、肩や台に乗っている高さ */ private perched = 0;
  come() {
    const p = this.w.player;
    this.settle(p.x + Math.sin(p.dir + 0.75) * 1.2, p.z + Math.cos(p.dir + 0.75) * 1.2, p.dir);
  }

  /** 舞台（battle/stage.ts）が、毎コマ動かす。null で手を離し、主人公のそばへ戻る */
  puppet(
    q: {
      x: number;
      y: number;
      z: number;
      dir: number;
      size: number;
      roll: number;
      pose: CatPose;
    } | null,
  ) {
    if (!q && this.held) this.come();
    this.held = q;
  }
  private held: Parameters<Cat['puppet']>[0] = null;
  get size() {
    return this.held?.size ?? 1;
  }
  /** 最終奥義に加わる */
  join(role: CatRole, f: Foe, last: number, end: number) {
    this.job = null;
    this.stage = { role, f, last, end };
    this.meow();
  }
  leave() {
    if (!this.stage) return;
    this.stage = null;
    this.come();
  }
  /** 合わせ技：奥義の最後に、全員へ飛びかかる */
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
    if (this.held) {
      const q = this.held;
      this.x = q.x;
      this.y = q.y;
      this.z = q.z;
      this.dir = q.dir;
      this.job = null;
      this.model.pose(q.pose, this.t);
      this.sync(dt);
      return;
    }
    if (this.stage) this.perform(dt);
    else if (this.job) this.help(dt);
    else this.follow(dt, fighting);
    this.sync(dt);
  }
  /** 会話や仕事の間は、近くで座って待つ */
  rest(dt: number) {
    if (!this.model) return;
    this.t += dt;
    if (this.stage) this.leave();
    this.job = null;
    this.y = this.perched;
    this.model.pose('sit', this.t);
    this.sync(dt);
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
  /** 猫の番。選ばれた手を使う */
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
    w.fx.addShake(big ? 0.25 : 0.06);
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
        p.addGauge(v);
        this.earn(yen);
        w.events.popup(`${yen}円とやる気を頂戴`, this.x, 1.5, this.z, 'item');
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

  // --- ユニット奥義：主人公と一緒に動く ---
  /** 主人公と息を合わせて打つ。奥義が終わったら、いつもの場所へ戻る */
  private perform(dt: number) {
    const { role, f: T, last, end } = this.stage!,
      { w } = this,
      p = w.player,
      { t } = p,
      m = this.model!,
      B = w.fx.blaze,
      a = dirTo(T.x, T.z, p.x, p.z),
      /** 主人公が動き出す時刻 */ go = 0.55,
      beat = (n: number) => Math.floor(t * n) !== Math.floor((t - dt) * n),
      at = (x: number, y: number, z: number) => {
        this.x = x;
        this.y = y;
        this.z = z;
      },
      claw = (y: number, tilt: number) => {
        B.slash(T.x, y, T.z, a + Math.PI / 2, 1.7, 1.2, tilt, p.element, 0.2, 0.7);
        audio.sfx('swing', 'rulers');
      };
    if (!p.special) {
      this.leave();
      return;
    }
    let size = 1;
    this.roll = 0;
    if (t < go) {
      // 主人公の足元で、体を低くして合図を待つ
      at(p.x + Math.cos(p.dir) * 0.7 + Math.sin(p.dir) * 0.3, 0, p.z - Math.sin(p.dir) * 0.7 + Math.cos(p.dir) * 0.3);
      this.dir = p.dir;
      m.pose('cheer', this.t);
    } else if (t >= last) {
      // 決めの後は、相手の脇へ着地して、しっぽを立てる
      const k = clamp((t - last) / Math.max(0.2, (end - last) * 0.7), 0, 1),
        q = a + 1.1,
        r = lerp(T.radius, T.radius + 1.7, 1 - (1 - k) ** 2);
      if (t - dt < last) {
        this.meow();
        if (role === 'star') B.crack(T.x, T.z, 2.6, p.element, 1.2);
        w.fx.addShake(0.4);
      }
      at(T.x + Math.sin(q) * r, 4 * 1.2 * k * (1 - k), T.z + Math.cos(q) * r);
      this.dir = dirTo(this.x, this.z, T.x, T.z);
      m.pose(k < 1 ? 'leap' : 'cheer', this.t);
      size = role === 'star' ? lerp(3.4, 1, k) : lerp(1.35, 1, k);
    } else if (role === 'box') {
      // 相手をはさんで主人公の反対側から、交互に殴る。最後は頭上へ跳ぶ
      const up = clamp((t - (last - 0.42)) / 0.42, 0, 1),
        k = clamp((t - go) / 0.22, 0, 1),
        r = T.radius + 0.5;
      size = 1.35;
      at(
        lerp(this.x, T.x - Math.sin(a) * r * (1 - up), k),
        lerp(
          0.55 + Math.abs(Math.sin(t * 15.7)) * 0.45,
          up < 0.6 ? 2.9 : lerp(2.9, 1.1, (up - 0.6) / 0.4),
          up ? Math.min(1, up * 3) : 0,
        ),
        lerp(this.z, T.z - Math.cos(a) * r * (1 - up), k),
      );
      this.dir = up ? p.dir : a;
      m.pose(up ? 'leap' : 'swipe', this.t);
      if (!up && k >= 1 && beat(5)) claw(rand(0.8, 1.5), rand(-0.9, 0.9));
    } else if (role === 'cross') {
      // 主人公とすれ違うように、左右から何度も駆け抜ける
      const n = (t - go) / 0.24,
        i = Math.floor(n),
        k = n - i,
        q = a + Math.PI / 2 + i * 0.7,
        L = lerp(-2.5, 2.5, k) * (i % 2 ? -1 : 1);
      size = 1.35;
      at(T.x + Math.sin(q) * L, 0.35 + 4 * 0.75 * k * (1 - k), T.z + Math.cos(q) * L);
      this.dir = q + (i % 2 ? Math.PI : 0);
      m.pose('leap', this.t);
      if (beat(18)) B.aura(this.x, this.y, this.z, p.element, 0.15, 1);
      if (k >= 0.5 && n - dt / 0.24 - i < 0.5) claw(rand(0.7, 1.5), i % 2 ? 0.8 : -0.8);
    } else if (role === 'shot') {
      const fire = last - 0.95,
        hit = fire + 0.2,
        hx = p.x + Math.sin(p.dir) * 0.85,
        hz = p.z + Math.cos(p.dir) * 0.85;
      size = 1.2;
      this.dir = p.dir;
      if (t < hit) {
        // 丸まって手元に浮き、合図で一直線に飛ぶ
        const k = clamp((t - fire) / (hit - fire), 0, 1);
        at(lerp(hx, T.x, k), lerp(Math.min(1.05, (t - go) * 3), 1.2, k), lerp(hz, T.z, k));
        this.roll = k ? t * 34 : Math.max(0, t - fire + 0.6) * 9;
        m.pose('sleep', this.t);
        if (t - dt < fire && t >= fire) {
          B.flare(hx, 1.05, hz, 1.6, p.element, 0.18);
          B.streak(T.x, 1.2, T.z, 5, 0.05, p.element, 0.22);
          w.fx.punch(0.6);
          w.fx.addShake(0.3);
          audio.sfx('swingHeavy');
          audio.sfx('meow');
        }
      } else {
        // 当たった勢いで跳ね返り、相手の周りで弾む
        const n = (t - hit) / 0.19,
          i = Math.floor(n),
          k = n - i,
          q = a + i * 2.3,
          L = Math.sin(k * Math.PI) * 1.5;
        at(T.x + Math.sin(q) * L, 1.2 + Math.sin(k * Math.PI) * (0.5 + i * 0.35), T.z + Math.cos(q) * L);
        this.roll = t * 30;
        m.pose('sleep', this.t);
      }
    } else {
      // 空へ昇って大きくなり、星になって落ちる
      const fall = clamp((t - (last - 0.34)) / 0.34, 0, 1),
        k = clamp((t - go) / 0.9, 0, 1),
        e = 1 - (1 - k) ** 2;
      size = lerp(1, 3.4, e);
      at(
        lerp(p.x + Math.sin(p.dir) * 0.5, T.x, e),
        fall ? lerp(3.5, 0.9, fall * fall) : e * 3.5 + Math.sin(t * 5) * 0.08,
        lerp(p.z + Math.cos(p.dir) * 0.5, T.z, e),
      );
      this.dir = (w.cam.shot?.yaw ?? 0) + (fall ? 0 : t * 1.3);
      this.roll = fall * 0.7;
      m.pose(fall ? 'leap' : 'sit', this.t);
      B.aura(this.x + rand(-0.6, 0.6), this.y, this.z + rand(-0.6, 0.6), p.element, 0.7, 1);
      if (fall && t - dt < last - 0.34) {
        audio.sfx('meow');
        B.circle(T.x, 0.02, T.z, 3, p.element, 0.4, 2);
      }
    }
    m.group.scale.setScalar(size);
  }
  /** 前へ転がる角度 */ private roll = 0;

  sync(dt: number) {
    const m = this.model;
    if (!m) return;
    const own = !!this.stage || !!this.held;
    if (!this.stage) m.group.scale.setScalar(this.size);
    m.group.position.set(this.x, this.y + (own ? 0 : this.w.stage.lift(this.x, this.z)), this.z);
    m.group.rotation.set(this.held?.roll ?? (this.stage ? this.roll : 0), this.dir, 0, 'YXZ');
    m.update(dt, this.job || own ? 26 : 13);
  }
}
