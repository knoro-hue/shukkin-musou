import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { CAT, CATS, PAWS, type CatId } from '../config/cats';
import { clamp, dirTo, lerp, rand, turnTo } from '../core/math';
import type { Foe } from '../enemy/foe';
import { hasPerk, pawPower, pawWait, type CatState } from '../life/cats';
import { STRIDE, CatModel } from '../render/cat';

/** 奥義での動き。ride は並んで飛ぶ、orbit は相手の周りを駆ける、sky は先に空へ上がる */
export type CatRole = 'ride' | 'orbit' | 'sky';
/** 大猫になって落ちてくる時間と、大きさ */
const DROP = { sec: 1.05, big: 8.5, high: 13 };

/** 主人公についてくる猫。喧嘩になると、選んだ手で勝手に手を貸す */
export class Cat {
  model: CatModel | null = null;
  id: CatId = 'soba';
  s!: CatState;
  x = 0;
  z = 0;
  private y = 0;
  dir = 0;
  private t = Math.random() * 9;
  private wait = 3;
  private stray = 0;
  private job: { f: Foe; t: number; x: number; z: number; done: boolean; again: boolean } | null = null;
  private pose = 0;
  private phase = 0;
  private fast = false;
  private stage: { role: CatRole; f: Foe; last: number; end: number } | null = null;
  private spin = 0;
  /** 盗んだ小銭を財布へ入れる */ earn: (yen: number) => void = () => {};
  constructor(private w: World) {}

  /** 連れて行く猫と、育ち具合 */
  become(id: CatId, s: CatState) {
    this.s = s;
    const c = PAWS[s.paw].color;
    if (this.model?.id === id && this.model.collar === c) return;
    this.model?.dispose();
    this.id = id;
    this.model = new CatModel(id, c);
    this.w.scene.add(this.model.group);
  }
  get name() {
    return CATS[this.id].name;
  }
  /** 主人公のそばへ置く */
  settle(x: number, z: number, dir: number) {
    this.x = x;
    this.z = z;
    this.dir = dir;
    this.y = this.stray = 0;
    this.job = null;
    this.stage = null;
    this.wait = 3;
    this.sync(0);
  }
  come() {
    const p = this.w.player;
    this.settle(p.x + Math.sin(p.dir + 0.75) * 1.2, p.z + Math.cos(p.dir + 0.75) * 1.2, p.dir);
  }

  /** 奥義に加わる */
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
  /** 合わせ技：必殺技の最後に、全員へ飛びかかる */
  finish() {
    if (!hasPerk(this.s, 'join')) return;
    const w = this.w;
    let any = false;
    for (const f of w.living) {
      if (Math.hypot(f.x - w.player.x, f.z - w.player.z) > 8) continue;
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
    if (this.stage) this.perform(dt);
    else if (this.job) this.help(dt);
    else {
      this.wait -= dt;
      if (fighting && this.wait <= 0 && !this.w.player.isDown && !this.w.player.special) this.offer();
      if (!this.job) this.follow(dt, fighting);
    }
    this.sync(dt);
  }
  /** 会話や仕事の間は、近くで座って待つ */
  rest(dt: number, pose: 'sit' | 'sleep' = 'sit', y = 0) {
    if (!this.model) return;
    this.t += dt;
    if (this.stage) this.leave();
    this.job = null;
    this.y = y;
    this.model.pose(pose, this.t);
    this.sync(dt);
  }

  private follow(dt: number, fighting: boolean) {
    const p = this.w.player,
      st = this.w.stage,
      a = p.dir + (fighting ? 1.3 : 0.75),
      far = fighting ? 1.9 : 1.45,
      tx = p.x + Math.sin(a) * far,
      tz = p.z + Math.cos(a) * far,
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
      const v = clamp(d * 3.2, 0.8, 8.2),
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
    if (fighting) this.dir = turnTo(this.dir, p.dir, 8 * dt);
    m.pose(!fighting && this.spin > 1.4 ? 'sit' : 'stand', this.t);
  }

  // --- 手を貸す ---
  private offer() {
    const w = this.w,
      p = w.player,
      paw = this.s.paw,
      own = paw === 'heal' || paw === 'cheer';
    if (paw === 'heal' && p.hp > p.maxHp * 0.85) return;
    let best: Foe | null = null,
      bd = 9;
    for (const f of w.living) {
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (f.solid && d < bd) {
        bd = d;
        best = f;
      }
    }
    if (!best) return;
    this.job = { f: best, t: 0, x: this.x, z: this.z, done: false, again: hasPerk(this.s, 'twice') };
    this.wait = pawWait(this.s);
    if (!own) this.meow();
  }
  private help(dt: number) {
    const j = this.job!,
      m = this.model!,
      p = this.w.player,
      own = this.s.paw === 'heal' || this.s.paw === 'cheer';
    j.t += dt;
    if (own) {
      this.dir = turnTo(this.dir, dirTo(this.x, this.z, p.x, p.z), 12 * dt);
      m.pose('cheer', this.t);
      if (j.t > 0.35 && !j.done) {
        j.done = true;
        this.meow();
        this.act(j.f);
      }
      if (j.t > (j.again ? 0.8 : 1.1)) {
        if (j.again) this.job = { ...j, t: 0.1, done: false, again: false };
        else this.job = null;
      }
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
      this.y = 4 * 0.75 * k * (1 - k) + 0.75 * k * (this.s.paw === 'lure' ? 0 : 1);
      this.dir = a + Math.PI;
      m.pose('leap', this.t);
      return;
    }
    m.pose('swipe', this.t);
    if (!j.done) {
      j.done = true;
      this.act(j.f);
    }
    this.y = Math.max(0, this.y - dt * (j.t > 0.55 ? 5 : 0.4));
    if (j.t > 0.72) {
      if (j.again && j.f.alive) this.job = { ...j, x: this.x, z: this.z, t: 0, done: false, again: false };
      else this.job = null;
    }
  }
  private scratch(f: Foe, k: number, big = false) {
    const w = this.w,
      el = w.player.element,
      v = pawPower(this.id, this.s) * k,
      dmg = Math.max(4, this.s.paw === 'claw' || this.s.paw === 'punch' ? v : CAT.grow * 60 * k);
    if (
      f.takeHit({
        dmg,
        sx: this.x,
        sz: this.z,
        knock: big ? 9 : 1.5,
        stagger: big ? 0.9 : 0.35,
        down: big,
        heavy: big,
        noGauge: true,
      }) !== 'hit'
    )
      return;
    w.addCombo();
    w.events.popup(String(Math.round(dmg)), f.x + rand(-0.3, 0.3), f.isBoss ? 2.8 : 2, f.z, big ? 'dmg big' : 'dmg');
    w.fx.blaze.slash(f.x, 1.1, f.z, rand(0, 6.28), big ? 1.8 : 1.1, 1.2, rand(-1, 1), el, 0.24, 0.6);
    w.fx.blaze.hit(f.x, 1.1, f.z, big, el);
    audio.sfx(big ? 'heavy' : 'hit');
    w.fx.hitStop(big ? 0.05 : 0.015);
    w.fx.addShake(big ? 0.25 : 0.06);
  }
  private act(f: Foe) {
    const w = this.w,
      p = w.player,
      v = pawPower(this.id, this.s);
    switch (this.s.paw) {
      case 'claw':
        for (let i = 0; i < 3 && f.alive; i++) this.scratch(f, 1);
        break;
      case 'punch':
        this.scratch(f, 1, true);
        break;
      case 'heal':
        p.heal(Math.round(v));
        w.events.popup(`+${Math.round(v)}`, p.x, 2.3, p.z, 'item');
        w.fx.ring(p.x, p.z, 1.6, PAWS.heal.color, 0.5);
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
        if (!f.isBoss)
          f.takeHit({ dmg: 1, sx: this.x, sz: this.z, knock: 0.5, stagger: Math.min(2.2, v * 0.25), noGauge: true });
        w.events.popup('じゃま！', f.x, 1.4, f.z, 'item');
        break;
      case 'cheer':
        p.cheerT = v;
        w.events.popup(`威力アップ ${Math.round(v)}秒`, p.x, 2.4, p.z, 'item');
        w.fx.ring(p.x, p.z, 1.8, PAWS.cheer.color, 0.5);
        audio.sfx('clear');
        break;
    }
  }

  // --- 奥義：主人公と一緒に動き、最後は大猫になって落ちてくる ---
  private perform(dt: number) {
    const s = this.stage!,
      w = this.w,
      p = w.player,
      m = this.model!,
      t = p.t,
      py = p.special?.y ?? 0,
      T = s.f,
      from = s.last - DROP.sec,
      a = dirTo(T.x, T.z, p.x, p.z);
    if (!p.special) {
      this.leave();
      return;
    }
    let size = 1;
    if (t < 0.5) {
      this.x = p.x + Math.cos(p.dir) * 0.6 + Math.sin(p.dir) * 0.25;
      this.z = p.z - Math.sin(p.dir) * 0.6 + Math.cos(p.dir) * 0.25;
      this.y = 0;
      this.dir = p.dir;
      m.pose('cheer', this.t);
    } else if (t < from) {
      const k = Math.min(1, (t - 0.5) * 4),
        q = s.role === 'orbit' ? a + (t - 0.5) * 7 : a + 0.5,
        r = s.role === 'orbit' ? T.radius + 1.9 : s.role === 'sky' ? 2.2 : Math.hypot(p.x - T.x, p.z - T.z),
        x = s.role === 'ride' ? p.x + Math.cos(p.dir) * 0.75 : T.x + Math.sin(q) * r,
        z = s.role === 'ride' ? p.z - Math.sin(p.dir) * 0.75 : T.z + Math.cos(q) * r,
        y =
          s.role === 'ride' ? py + 0.5 : s.role === 'sky' ? 2 + (t - 0.5) * 3 : 0.35 + Math.abs(Math.sin(t * 9)) * 0.8,
        was = [this.x, this.z];
      size = 1 + k * 0.7;
      this.x = lerp(this.x, x, k);
      this.z = lerp(this.z, z, k);
      this.y = lerp(this.y, y, k);
      this.dir = s.role === 'orbit' ? dirTo(was[0], was[1], this.x, this.z) : dirTo(this.x, this.z, T.x, T.z);
      m.pose(s.role === 'orbit' ? 'run' : 'leap', this.t * (s.role === 'orbit' ? 3.2 : 1));
      w.fx.blaze.aura(this.x, this.y, this.z, p.element, 0.5, 1);
      if (s.role === 'orbit' && Math.floor(t * 8) !== Math.floor((t - dt) * 8)) {
        w.fx.blaze.slash(T.x, rand(0.7, 1.7), T.z, q, 2, 1.4, rand(-1, 1), p.element, 0.26, 0.7);
        audio.sfx('swing');
      }
    } else if (t < s.last) {
      const k = (t - from) / DROP.sec;
      if (t - dt < from) {
        audio.sfx('meow');
        w.fx.blaze.circle(T.x, 0.02, T.z, 4.4, p.element, DROP.sec, 2);
      }
      size = lerp(1.7, DROP.big, Math.min(1, k * 2.4));
      this.x = T.x;
      this.z = T.z;
      this.y = k < 0.45 ? DROP.high : DROP.high * (1 - ((k - 0.45) / 0.55) ** 2);
      this.dir = (w.cam.shot?.yaw ?? w.cam.yaw) + 0.2;
      m.pose('leap', this.t);
      w.fx.blaze.aura(T.x + rand(-1.6, 1.6), this.y, T.z + rand(-1.6, 1.6), p.element, 1.2, 2);
    } else {
      const k = clamp((t - s.last - 0.5) / Math.max(0.2, s.end - s.last - 0.6), 0, 1);
      if (t - dt < s.last) {
        this.meow();
        w.fx.blaze.crack(T.x, T.z, 4, p.element, 1.2);
        w.fx.addShake(0.6);
      }
      this.y = 0;
      size = lerp(DROP.big, 1, k * k);
      this.dir = (w.cam.shot?.yaw ?? w.cam.yaw) + 0.2;
      m.pose('sit', this.t);
    }
    m.group.scale.setScalar(size);
  }

  sync(dt: number) {
    const m = this.model;
    if (!m) return;
    if (!this.stage) m.group.scale.setScalar(1);
    m.group.position.set(this.x, this.y + (this.stage ? 0 : this.w.stage.lift(this.x, this.z)), this.z);
    m.group.rotation.y = this.dir;
    m.update(dt, this.job || this.stage ? 26 : 13);
  }
}
