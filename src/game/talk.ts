import { voiceKind } from '../config/voice';
import { Vector3 } from 'three';
import { audio } from '../audio/audio';
import type { StoreId } from '../config/items';
import { WORLD } from '../config/world';
import { GATE, JERK } from '../config/street';
import { dirTo } from '../core/math';
import { dunning, repay, yen } from '../life/life';
import { DEBT } from '../config/grow';
import { CAT, COLLECTOR, deliver, FIRST, isPest } from '../story/script';
import { type Actor } from '../story/story';
import type { After, Ctx, Step, Talk } from '../story/types';
import { CHAPTERS, opens, REWARD, SAGA } from '../story/saga';
import type { Focus } from '../render/camera';
import { Flow } from './flow';
import { dressFoe, undressFoes } from '../render/foebody';
import { gather, type Guest } from './company';
import type { World } from '../combat/world';

/** 会話 */
export abstract class TalkFlow extends Flow {
  /** 話した相手を怒らせる（battle.ts） */
  protected abstract enrage(a: Actor): void;
  /** 店の売り場を開く */ protected abstract shopping(id: StoreId | 'mall'): void;
  /** 仕事の結果を出す（work.ts） */
  protected abstract finishJob(r: 'great' | 'ok' | 'fail', call: boolean): void;

  // --- 会話 ---
  protected say(t: (c: Ctx) => Talk, a: Actor | null, then: (a: After) => void) {
    const p = this.player,
      w = this.world;
    this.then = then;
    this.setMode('talk');
    this.input.setEnabled(false);
    p.stick = { x: 0, y: 0, mag: 0 };
    this.ui.hud(false);
    this.ui.toast('', 0.01);
    audio.sfx('ui');
    if (a) {
      // 名のある敵は、話している間に、近くで見せるモデルへ着替える。そのまま戦いになっても待たない
      if (!a.model.dressed) undressFoes();
      void dressFoe(a.model, a.def.id, () => this.mode === 'talk');
      // 肩越しに相手の顔を写す
      const y = dirTo(a.x, a.z, p.x, p.z),
        low = a.pose === 'sitWork',
        h = a.model.height * (low ? 0.78 : 1),
        d = Math.max(1.75, h * 0.95);
      if (!this.seated) p.dir = y + Math.PI;
      w.cam.focus = {
        x: a.x,
        z: a.z,
        y: h * 0.93 - d * 0.27,
        dist: d,
        height: h * 0.86 + (low ? 0.2 : 0),
        yaw: y + 0.34,
      };
    }
    this.front = w.cam.focus;
    this.seen = '';
    this.cuts.clear();
    this.sightOf = null;
    this.story.begin(t, a);
    this.showTalk();
    // 本筋の会話には、決め台詞がある
    if (a && a.def.id === this.story.sagaId) void this.warmMoods().catch((e) => console.warn(e));
  }

  /** 取り立て屋は向こうから来る。1回の通勤・退勤につき一度 */
  protected dunned = -1;

  protected checkDun() {
    const l = this.life,
      key = l.day * 2 + (this.evening ? 1 : 0),
      p = this.player;
    if (
      this.dunned === key ||
      this.def.theme !== 'akiba' ||
      !dunning(l) ||
      this.tutorial.active ||
      p.state !== 'free' ||
      this.talkCd > 0
    )
      return;
    const a = this.story.actor(COLLECTOR);
    if (!a?.shown || Math.hypot(a.x - p.x, a.z - p.z) > 6.5) return;
    this.dunned = key;
    const d = Math.hypot(a.x - p.x, a.z - p.z) || 1,
      k = Math.min(1, 1.7 / d);
    this.story.place(a, p.x + (a.x - p.x) * k, p.z + (a.z - p.z) * k, dirTo(a.x, a.z, p.x, p.z), a.def.pose);
    this.input.release();
    audio.sfx('warn');
    this.talkTo(a);
  }

  /** 絡まれ済みの人。同じ通り道では、1人（1組）に1度だけ */
  private met = new Set<string>();
  /** 駅から歩いていて、まだだれにも絡まれていない */ protected stroll = false;
  /** 邪魔者は、近づくと向こうから絡んでくる */
  protected checkPest() {
    const p = this.player;
    if (this.def.theme !== 'akiba' || this.tutorial.active || p.state !== 'free' || this.talkCd > 0 || this.modeT < 0.8)
      return;
    const l = this.life,
      key = (a: Actor) => `${l.seed}-${l.day}-${this.evening}-${a.def.party ?? a.def.id}`,
      far = (a: Actor) => Math.hypot(a.x - p.x, a.z - p.z),
      a = this.story.actors
        .filter(
          (q) =>
            q.shown &&
            (q.def.party || isPest(q.def.id)) &&
            (far(q) < JERK.near + 9 || this.stroll) &&
            !this.met.has(key(q)),
        )
        .sort((q, r) => far(q) - far(r))[0];
    if (!a) return;
    const v = voiceKind(a.def.id, a.def.foe);
    // 声は、近づいてくる間に読んでおく
    void audio.voice.load(v);
    // 駅から歩く朝は、必ず1度は絡まれる。すり抜けて会社の近くまで来たら、向こうから追ってくる
    const dodged = this.stroll && l.phase === 'commute' && Math.hypot(p.x - GATE[0], p.z - GATE[1]) < JERK.gate;
    if (far(a) >= JERK.near && !dodged) return;
    this.stroll = false;
    this.met.add(key(a));
    this.accost(a);
  }
  /** 初日の駅前。初戦の相手が、必ず絡んでくる */
  protected firstFight() {
    const a = this.life.taught ? null : this.story.actor(FIRST);
    if (a?.shown) this.accost(a);
  }
  /** 絡んできて、台詞の後に戦いになる */
  private accost(a: Actor) {
    const p = this.player,
      v = voiceKind(a.def.id, a.def.foe);
    // 一人の相手は、目の前まで詰め寄ってくる
    const d = Math.hypot(a.x - p.x, a.z - p.z) || 1,
      k = Math.min(1, 1.4 / d);
    // 遠くから追ってきた集団は、並びのまま近くへ
    if (a.def.party && d > JERK.near + 1) {
      const dx = (p.x - a.x) * (1 - 2 / d),
        dz = (p.z - a.z) * (1 - 2 / d);
      for (const q of this.story.party(a)) this.story.place(q, q.x + dx, q.z + dz, q.dir, q.def.pose);
    }
    if (!a.def.party)
      this.story.place(a, p.x + (a.x - p.x) * k, p.z + (a.z - p.z) * k, dirTo(a.x, a.z, p.x, p.z), a.def.pose);
    this.input.release();
    audio.sfx('warn');
    this.talkTo(a);
    if (p.hp > p.maxHp * JERK.mercy) audio.say(v, `meet-${a.def.party ?? a.def.id}`);
  }

  /** 本筋が進められるなら、相手の前へ連れて行って始める。金の帯を押したときと、進めずに帰ろうとしたとき */
  protected startSaga() {
    const g = this.saga,
      p = this.player;
    if (!g || this.mode !== 'play' || this.fighting || this.tutorial.active || p.state !== 'free' || this.talkCd > 0)
      return;
    const a = this.story.actor(g.id)!;
    this.input.release();
    this.setMode('lift');
    this.input.setEnabled(false);
    this.ui.hud(false);
    p.stick = { x: 0, y: 0, mag: 0 };
    audio.sfx('warn');
    this.ui.fade(true, g.text);
    const tk = ++this.token;
    window.setTimeout(() => {
      if (tk !== this.token) return;
      const [x, z] = this.facing(a);
      p.seat(x, z, dirTo(x, z, a.x, a.z));
      this.world.stage.rise(x, z);
      this.world.cat.come();
      this.world.cam.snap(p.dir + Math.PI);
    }, 900);
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.ui.fade(false);
      this.scene(a);
    }, 1500);
  }
  /** 相手の正面から順に、机や壁に当たらない立ち位置を探す */
  protected facing(a: Actor): [number, number] {
    for (const d of [1.6, 1.3, 2])
      // 席にいる人は、画面の陰にならないよう横から
      for (const t of a.pose === 'sitWork' || a.pose === 'sit'
        ? [1.6, -1.6, 1.9, -1.9, 2.4, -2.4, 1.2, -1.2, 0.5, 0]
        : [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const x = a.x + Math.sin(a.dir + t) * d,
          z = a.z + Math.cos(a.dir + t) * d,
          q = { x, z };
        this.world.stage.move(q, this.player.radius);
        if (Math.hypot(q.x - x, q.z - z) < 0.12) return [x, z];
      }
    return [a.x + Math.sin(a.dir) * 1.6, a.z + Math.cos(a.dir) * 1.6];
  }

  protected talkTo(a: Actor) {
    const j = this.job;
    if (j?.kind === 'errand' && a.def.id === j.to) {
      this.say(deliver(j), a, (r) => {
        if (r.hit) this.enrage(a);
        else this.finishJob((['fail', 'ok', 'great'] as const)[r.score ?? 0], true);
      });
      return;
    }
    if (this.saga?.id === a.def.id) {
      this.scene(a);
      return;
    }
    this.say(
      (c) => a.def.talk(c),
      a,
      (r) => {
        const l = this.life;
        if (r.debt === 'pay') {
          repay(l);
          l.dueDay = l.day + DEBT.waitDays;
        } else if (r.debt === 'wait') {
          l.debt = Math.ceil((l.debt * (1 + DEBT.delayFee)) / 100) * 100;
          l.dueDay = l.day + DEBT.waitDays;
          this.outcome('dunned');
        }
        if (r.clear) {
          // 一人なら脇へどき、集団ならいなくなる
          if (!a.def.party) {
            const { x, z, dir } = a.def,
              q = { x: x + Math.cos(dir) * 1.45, z: z - Math.sin(dir) * 1.45 };
            this.world.stage.move(q, 0.35);
            this.story.place(a, q.x, q.z, dir, a.def.pose);
          }
          for (const q of this.story.party(a)) {
            q.out = true;
            l.absent.push(q.def.id);
          }
          this.story.refresh();
          if (a.def.party) this.ui.toast('道があいた', 1.6);
        }
        if (r.hit) this.enrage(a);
        else if (r.store) this.shopping(r.store);
        else this.save();
      },
    );
  }

  // --- 本筋 ---
  /** 本筋の場面を始める。章の頭では、題を大きく出す */
  private scene(a: Actor) {
    const s = SAGA[this.life.saga.at],
      play = () => {
        this.duet = true;
        this.say(s.talk, a, (r) => {
          if (!r.hit) {
            this.sagaNext(r);
            return;
          }
          this.sagaFight = true;
          // 避けられない戦いなので、万全の体で始める
          this.player.heal(999);
          this.enrage(a);
        });
      };
    if (!opens(this.life)) {
      play();
      return;
    }
    const tk = ++this.token;
    this.setMode('lift');
    this.input.setEnabled(false);
    this.ui.hud(false);
    this.ui.chapter(`第${'一二三四五六'[s.ch - 1]}章`, CHAPTERS[s.ch - 1][0], CHAPTERS[s.ch - 1][1]);
    audio.sfx('warn');
    window.setTimeout(() => {
      if (tk === this.token) play();
    }, 2700);
  }
  /** 本筋の敵に勝った。ひと息おいて、勝った後の会話へ */
  protected sagaWon() {
    const s = SAGA[this.life.saga.at],
      tk = ++this.token;
    // 負けた相手も、その場で言い残す。話が済んだら去る
    const a = this.story.actor(s.who),
      stay = (on: boolean) => {
        if (!a) return;
        a.out = !on;
        this.story.refresh();
      };
    stay(true);
    window.setTimeout(() => {
      if (tk !== this.token || this.mode !== 'play') return;
      this.duet = true;
      this.say(s.won!, a ?? null, (r) => {
        stay(false);
        this.sagaNext(r);
      });
    }, 900);
  }
  private sagaNext(r: After) {
    const l = this.life,
      s = SAGA[l.saga.at];
    l.saga = { ...l.saga, at: l.saga.at + 1, day: l.day };
    if (s.clue) this.ui.report({ label: `証拠「${s.clue[0]}」を手に入れた`, pay: 0, rating: 0 });
    if (r.end) {
      l.money += REWARD.money;
      l.pay += REWARD.pay;
      l.rating = 100;
      l.shards.trump = (l.shards.trump ?? 0) + REWARD.trump;
      l.shards.lr = (l.shards.lr ?? 0) + REWARD.lr;
      l.log.push({ label: '御堂の不正を暴いた', pay: REWARD.pay, rating: 0 });
      this.ui.report({
        label: `プレジデント賞 ${yen(REWARD.money)}・覇晶${REWARD.lr}`,
        pay: REWARD.pay,
        rating: 0,
      });
      this.ui.chapter('完', '押していない判', '明日も、普通に働いて帰る。');
      audio.sfx('clear');
    } else audio.sfx('pickup');
    this.save();
  }

  protected showTalk() {
    const s = this.story.step;
    if (s?.k === 'shout') {
      // 決め台詞は、映像が終わると自分で次へ進む
      const tk = this.token;
      this.ui.talk(null);
      this.ui.cutin(s.title, s.text, this.talkFace(s.mood), 2100);
      audio.sfx('special');
      const on = () => {
        if (tk !== this.token || this.mode !== 'talk' || this.story.step !== s) return;
        if (this.paused) window.setTimeout(on, 300);
        else this.advance(0);
      };
      window.setTimeout(on, 1950);
      return;
    }
    if (s) {
      this.player.model.talking = s.k === 'say' && s.who === WORLD.hero;
      this.direct(s);
      this.ui.talk(s, s.who === WORLD.hero);
    } else this.endTalk();
  }

  /** 本筋の会話。話す人が替わるたびに、聞いている人の斜め後ろから、全員を入れて切り返す */ private duet = false;
  /** ふだんの会話で相手を写す構図 */ private front: Focus | null = null;
  /** いま写している組み合わせと、決めてある構図 */ private seen = '';
  private cuts = new Map<string, { focus: Focus; cat: [number, number, number, number] | null }>();
  /** 途中で口を開いて、そばへ来た3人目 */ private third: Actor | null = null;
  private sightOf: ReturnType<World['stage']['sight']> | null = null;

  /** 話す人に合わせて、立ち位置とカメラを決める */
  private direct(s: Step) {
    const w = this.world,
      a = this.story.with,
      cat = s.k === 'say' && s.who === CAT && !!w.cat.model,
      me = s.k === 'say' && s.who === WORLD.hero;
    if (!a || (!this.duet && !cat)) {
      if (cat || this.seen) this.cutTo(cat ? 'cat' : '', s);
      return;
    }
    // 相手のほかに口を開いた人は、2人のそばへ来て話す
    const o =
      me || cat || s.k !== 'say' ? null : this.story.actors.find((q) => q !== a && q.shown && q.def.name === s.who);
    if (o && o !== this.third) {
      this.dismiss();
      this.join(o, a);
    } else if (!o && !me && !cat) this.dismiss();
    this.cutTo(cat ? 'cat' : me ? 'me' : o ? o.def.id : this.duet ? 'with' : '', s);
  }
  /** 3人目を、2人の脇の空いた所へ立たせる */
  private join(o: Actor, a: Actor) {
    const p = this.player,
      { stage } = this.world,
      cx = (p.x + a.x) / 2,
      cz = (p.z + a.z) / 2,
      base = dirTo(p.x, p.z, a.x, a.z);
    let at = { x: o.x, z: o.z },
      near = 9;
    for (const t of [1.57, -1.57, 1.1, -1.1, 2.1, -2.1, 0.7, -0.7]) {
      const q = { x: cx + Math.sin(base + t) * 1.25, z: cz + Math.cos(base + t) * 1.25 },
        want = { ...q };
      stage.move(q, 0.3);
      const off = Math.hypot(q.x - want.x, q.z - want.z);
      if (off < near - 0.05 && Math.min(Math.hypot(q.x - p.x, q.z - p.z), Math.hypot(q.x - a.x, q.z - a.z)) > 0.75)
        [at, near] = [q, off];
      if (off < 0.05) break;
    }
    this.third = o;
    this.story.place(o, at.x, at.z, dirTo(at.x, at.z, cx, cz), 'stand');
  }
  private dismiss() {
    if (this.third) this.story.home(this.third);
    this.third = null;
  }
  private guest(o: { x: number; z: number; pose?: string; model: { height: number } }): Guest {
    const sit = o.pose === 'sitWork' || o.pose === 'sit';
    return { x: o.x, z: o.z, top: o.model.height * (sit ? 0.8 : 1), low: o.model.height * (sit ? 0.5 : 0.55), r: 0.26 };
  }
  private cutTo(key: string, s: Step) {
    const w = this.world,
      p = this.player,
      { cam } = w,
      a = this.story.with,
      t = this.third,
      id = key && `${key}+${t?.def.id ?? ''}`;
    if (t && key === t.def.id) p.dir = dirTo(p.x, p.z, t.x, t.z);
    else if (a && !this.seated) p.dir = dirTo(p.x, p.z, a.x, a.z);
    if (id === this.seen) return;
    this.seen = id;
    if (!key) {
      cam.focus = this.front;
      cam.snap();
      return;
    }
    let c = this.cuts.get(id);
    // 備品の並べ方は毎コマ変わるので、構図を探すたびに測り直す
    if (!c) this.sightOf = null;
    if (!c) this.cuts.set(id, (c = key === 'cat' ? this.withCat() : { focus: this.shoot(key), cat: null }));
    if (c.cat) w.cat.settle(...c.cat);
    else if (w.cat.model) {
      // 口をはさまない間の猫は、主人公の陰にならない奥の足元で待つ
      const y = c.focus.yaw! - Math.PI,
        side = a && Math.sin(y - dirTo(p.x, p.z, a.x, a.z)) > 0 ? 1 : -1,
        q = { x: p.x + Math.sin(y + side * 0.9) * 0.75, z: p.z + Math.cos(y + side * 0.9) * 0.75 };
      w.stage.move(q, 0.2);
      w.cat.settle(q.x, q.z, dirTo(q.x, q.z, a?.x ?? p.x, a?.z ?? p.z));
    }
    cam.focus = c.focus;
    cam.cut();
    if (s.k === 'say') p.model.portrait = true;
  }
  private fit(L: Guest[], star: Guest, back: Guest) {
    const { stage, cam } = this.world,
      p = this.player;
    this.sightOf ??= stage.sight();
    return gather(
      L,
      star,
      back,
      cam.cam.aspect,
      stage.lift(p.x, p.z),
      this.sightOf,
      (x, z) => cam.open(x, z),
      this.story.actors
        .filter((q) => q.shown && !L.some((g) => g.x === q.x && g.z === q.z) && Math.hypot(q.x - p.x, q.z - p.z) < 5)
        .map((q) => this.guest(q)),
    );
  }
  private shoot(key: string): Focus {
    const a = this.story.with!,
      t = this.third,
      me = this.guest(this.player),
      you = this.guest(a),
      more = t ? this.guest(t) : null,
      star = key === 'me' ? me : more && key === t!.def.id ? more : you;
    return this.fit(more ? [me, you, more] : [me, you], star, star === me ? you : me).focus;
  }
  /** 猫が口をはさむ。全員と猫が見える所へ座らせ、どこも隠れるなら、主人公の肩に乗せる */
  private withCat() {
    const p = this.player,
      { stage } = this.world,
      a = this.story.with,
      me = this.guest(p),
      L = [me, ...(a ? [this.guest(a)] : []), ...(this.third ? [this.guest(this.third)] : [])],
      base = a ? dirTo(p.x, p.z, a.x, a.z) : p.dir;
    for (const [turn, far] of [
      [0.75, 0.85],
      [-0.75, 0.85],
      [1.5, 0.8],
      [-1.5, 0.8],
      [2.4, 0.85],
      [-2.4, 0.85],
    ]) {
      const q = { x: p.x + Math.sin(base + turn) * far, z: p.z + Math.cos(base + turn) * far },
        want = { ...q };
      stage.move(q, 0.22);
      if (Math.hypot(q.x - want.x, q.z - want.z) > 0.1) continue;
      const cat: Guest = { ...q, top: 0.5, low: 0.02, r: 0.2 },
        // 相手の側からでも、主人公の側からでも、猫の顔が見えるほうを使う
        r = this.fit([...L, cat], cat, { ...me, x: q.x - Math.sin(base + turn), z: q.z - Math.cos(base + turn) });
      if (r.clear)
        return {
          focus: r.focus,
          cat: [q.x, q.z, r.focus.yaw! - 0.25, 0] as [number, number, number, number],
        };
    }
    const side = base + 1.57,
      up = p.model.height * 0.8,
      x = p.x + Math.sin(side) * 0.16 - Math.sin(base) * 0.06,
      z = p.z + Math.cos(side) * 0.16 - Math.cos(base) * 0.06,
      focus = a ? this.fit(L, me, this.guest(a)).focus : this.near(p.x, p.z, p.model.height + 0.3, base);
    return { focus, cat: [x, z, focus.yaw! - 0.2, up] as [number, number, number, number] };
  }
  /** 相手のいない会話で、1人の顔を写す構図。壁・机に隠れない向きと近さを選ぶ */
  private near(x: number, z: number, h: number, dir: number): Focus {
    const { stage } = this.world,
      sight = stage.sight(),
      lift = stage.lift(x, z),
      from = new Vector3(x, lift + h * 0.92, z),
      to = new Vector3(),
      FAR = 1.75;
    let best = { yaw: dir - 0.55, d: 1.1 };
    for (const turn of [-0.55, 0.55, -0.9, 0.9, -1.3, 1.3, 0.2]) {
      const yaw = dir + turn;
      to.set(x + Math.sin(yaw) * (FAR + 0.2), lift + h * 0.88, z + Math.cos(yaw) * (FAR + 0.2));
      const d = Math.min(FAR, sight(from, to) - 0.2);
      if (d > best.d + 0.05) best = { yaw, d };
      if (d >= FAR - 0.01) break;
    }
    const d = best.d;
    return { x, z, y: lift + h * 0.93 - d * 0.27, dist: d, height: lift + h * 0.88, yaw: best.yaw };
  }

  protected advance(choice: number) {
    if (this.mode !== 'talk' || this.paused) return;
    audio.sfx('ui');
    this.story.next(choice);
    this.showTalk();
  }

  protected endTalk() {
    const a = this.story.end(),
      f = this.then;
    this.then = null;
    this.player.model.talking = false;
    this.ui.talk(null);
    this.dismiss();
    this.front = this.sightOf = null;
    this.seen = '';
    this.cuts.clear();
    this.world.cat.settle(this.world.cat.x, this.world.cat.z, this.world.cat.dir);
    this.duet = false;
    this.world.cam.focus = null;
    this.begin();
    f?.(a);
  }
}
