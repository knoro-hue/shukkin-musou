import { MEW, SCENE, voiceKind } from '../config/voice';
import { Vector3 } from 'three';
import { audio } from '../audio/audio';
import type { StoreId } from '../config/items';
import { WORLD } from '../config/world';
import { GATE, JERK } from '../config/street';
import { dirTo, turnTo } from '../core/math';
import { dunning, repay, yen } from '../life/life';
import { DEBT } from '../config/grow';
import { MALL, YARD } from '../config/mall';
import { CAT, COLLECTOR, deliver, FIRST, halted, isPest } from '../story/script';
import { type Actor } from '../story/story';
import type { After, Ctx, Step, Talk } from '../story/types';
import { CHAPTERS, opens, REWARD, SAGA } from '../story/saga';
import type { Focus } from '../render/camera';
import { tallFov } from '../render/framing';
import { RideFlow } from './ride';
import { gather, type Guest } from './company';

/** 会話 */
/** 向きの差を、-π〜π に直す */
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export abstract class TalkFlow extends RideFlow {
  /** 話した相手を怒らせる（battle.ts） */
  protected abstract enrage(a: Actor): void;
  /** 店の売り場を開く */ protected abstract shopping(id: StoreId): void;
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
    this.framed = false;
    this.toward = null;
    this.story.begin(t, a);
    this.showTalk();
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
  /** 手当ての前に会社のほうへ歩くと、もちゃが止めて、駅ビルのほうへ連れ戻す */
  protected holdBack() {
    const p = this.player;
    if (p.state !== 'free' || this.talkCd > 0 || (p.x > YARD.x0 && p.x < YARD.x1 && p.z > YARD.z0)) return;
    this.input.release();
    this.say(halted, null, () => {
      const x = Math.max(YARD.x0 + 19, Math.min(YARD.x1 - 3, p.x)),
        z = Math.max(YARD.z0 + 8, p.z);
      p.seat(x, z, dirTo(x, z, MALL.front, 0));
      this.world.stage.rise(x, z);
      this.world.cat.come();
      this.world.cam.snap(p.dir + Math.PI);
    });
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
    // 初戦の前だけは、主人公も言い返す。2人と猫の入る構図で見せる
    if (a.def.id === FIRST && !this.life.taught) this.duet = true;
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
    // 決め台詞の顔は、暗いうちに描き終える。長くかかる端末では、待たずに始める
    const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms)),
      drawn = wait(1000)
        .then(() => this.warmMoods(0, () => tk === this.token))
        .catch((e) => console.warn(e));
    void Promise.all([wait(1500), Promise.race([drawn, wait(4000)])]).then(() => {
      if (tk !== this.token) return;
      this.ui.fade(false);
      this.scene(a);
    });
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

  /** 前の台詞の声を止める */
  private mute() {
    audio.silence(MEW);
    audio.silence(SCENE);
  }
  protected showTalk() {
    const s = this.story.step;
    if (s?.k === 'shout') {
      // 決め台詞は、映像が終わると自分で次へ進む
      const tk = this.token;
      this.ui.talk(null);
      const face = this.talkFace(s.mood);
      this.ui.cutin(s.title, s.text, face, 2100);
      // 会話の顔は角度が違うので、技の顔の口は重ねない
      if (face !== this.face()) this.ui.mute();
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
      // 次の台詞へ進んだら、前の声は止める
      this.mute();
      if (s.k === 'say' && s.voice) audio.say(s.who === CAT ? MEW : SCENE, s.voice);
    } else {
      this.mute();
      this.endTalk();
    }
  }

  /** 本筋の会話。始めに全員の入る構図を1つ決め、終わるまで動かさない */ private duet = false;
  /** この会話の構図を、もう決めたか */ private framed = false;
  /** 途中で口を開いて、そばへ来た3人目 */ private third: Actor | null = null;
  /** 主人公が顔を向ける先 */ private toward: number | null = null;

  /** 話す人に合わせて、立ち位置と顔の向きを決める。カメラは始めに1度だけ置き、話す人が替わっても動かさない */
  private direct(s: Step) {
    const w = this.world,
      p = this.player,
      a = this.story.with,
      cat = s.k === 'say' && s.who === CAT && !!w.cat.model,
      me = s.k === 'say' && s.who === WORLD.hero;
    if (!this.framed) {
      this.framed = true;
      if (a && this.duet) this.set(a);
      else if (!a && cat && !w.cam.focus) this.pair();
    }
    if (!a || !this.duet) return;
    // 相手のほかに口を開いた人は、2人のそばへ来て話す。一度来た人は、話が終わるまでそこにいる
    const o =
      me || cat || s.k !== 'say' ? null : this.story.actors.find((q) => q !== a && q.shown && q.def.name === s.who);
    if (o && o !== this.third) {
      this.dismiss();
      this.join(o, a);
    }
    const to = o ?? a;
    if (!this.seated && !me && !cat) this.toward = dirTo(p.x, p.z, to.x, to.z);
  }
  /** 会話の間、主人公はゆっくり相手へ向き直る */
  protected turnToTalk(dt: number) {
    if (this.toward !== null) this.player.dir = turnTo(this.player.dir, this.toward, 4 * dt);
  }
  /** 会話の構図を決める。横顔が向き合う角度から、3人目と猫の入る広さで置く */
  private set(a: Actor) {
    const { cat, cam } = this.world,
      p = this.player,
      me = this.guest(p),
      you = this.guest(a),
      { focus } = this.fit([me, you], you, me);
    cam.focus = focus;
    cam.cut();
    p.model.portrait = true;
    if (!cat.model) return;
    const at = this.seatOf(focus, [me, you], [0.75, 0.95], 0.2, 0.3);
    cat.settle(at.x, at.z, focus.yaw! - 0.25);
  }
  /** 決めた構図の中で、ほかの人に重ならず、床の空いた所。near は2人の真ん中からの距離 */
  private seatOf(f: Focus, L: Guest[], near: number[], r: number, top: number) {
    const { stage, cam } = this.world,
      yaw = f.yaw!,
      // カメラの場所と、写る横幅の半分（角度）
      ex = f.x + Math.sin(yaw) * f.dist,
      ez = f.z + Math.cos(yaw) * f.dist,
      half = Math.atan(Math.tan((tallFov(f.fov ?? 50, cam.cam.aspect) * Math.PI) / 360) * cam.cam.aspect),
      side = (x: number, z: number) => {
        const q = Math.atan2(x - ex, z - ez) - yaw - Math.PI;
        return Math.atan2(Math.sin(q), Math.cos(q)) / half;
      },
      cx = L.reduce((n, q) => n + q.x, 0) / L.length,
      cz = L.reduce((n, q) => n + q.z, 0) / L.length,
      far = Math.hypot(cx - ex, cz - ez);
    let best = { x: cx, z: cz },
      most = -1e9;
    for (const d of near)
      for (let i = 0; i < 16; i++) {
        const t = (i / 16) * Math.PI * 2,
          q = { x: cx + Math.sin(t) * d, z: cz + Math.cos(t) * d },
          want = { ...q };
        stage.move(q, r);
        const u = side(q.x, q.z),
          depth = Math.hypot(q.x - ex, q.z - ez);
        let score = -Math.hypot(q.x - want.x, q.z - want.z) * 6 - Math.max(0, Math.abs(u) - 0.72) * 20;
        // 背の高い人は2人の奥に、猫は手前に
        score -= top > 1 ? Math.max(0, far + 0.25 - depth) * 6 : Math.max(0, depth - far) * 2;
        if (depth < 1.3) score -= 20;
        for (const g of L) {
          score -= Math.max(0, 0.34 - Math.abs(u - side(g.x, g.z))) * (top > 1 ? 14 : 5);
          score -= Math.max(0, g.r + r + 0.12 - Math.hypot(q.x - g.x, q.z - g.z)) * 30;
        }
        if (score > most) [best, most] = [q, score];
      }
    return best;
  }
  /** 3人目を、いまの画面に入る所へ立たせる */
  private join(o: Actor, a: Actor) {
    const p = this.player,
      L = [this.guest(p), this.guest(a)],
      f = this.world.cam.focus,
      at = f ? this.seatOf(f, L, [1.25, 1.6, 0.95], 0.3, o.model.height) : { x: o.x, z: o.z };
    this.third = o;
    this.story.place(o, at.x, at.z, dirTo(at.x, at.z, (p.x + a.x) / 2, (p.z + a.z) / 2), 'stand');
  }
  private dismiss() {
    if (this.third) this.story.home(this.third);
    this.third = null;
  }
  private guest(o: { x: number; z: number; pose?: string; model: { height: number } }): Guest {
    const sit = o.pose === 'sitWork' || o.pose === 'sit';
    return { x: o.x, z: o.z, top: o.model.height * (sit ? 0.8 : 1), low: o.model.height * (sit ? 0.5 : 0.55), r: 0.26 };
  }
  private fit(L: Guest[], star: Guest, back: Guest) {
    const { stage, cam } = this.world,
      p = this.player;
    return gather(
      L,
      star,
      back,
      cam.cam.aspect,
      stage.lift(p.x, p.z),
      stage.sight(),
      (x, z) => cam.open(x, z),
      this.story.actors
        .filter((q) => q.shown && !L.some((g) => g.x === q.x && g.z === q.z) && Math.hypot(q.x - p.x, q.z - p.z) < 5)
        .map((q) => this.guest(q)),
    );
  }
  /** 相手のいない会話で、猫が話しかけてくる。猫は目の前の地面に座って見上げ、主人公は猫へ目を落とす */
  private pair() {
    const p = this.player,
      { cat, cam } = this.world,
      { stage } = this.world,
      sight = stage.sight(),
      lift = stage.lift(p.x, p.z),
      from = new Vector3(),
      to = new Vector3(),
      FAR = 3.1;
    // 横から2人を写す。目の前が狭ければ主人公が向き直り、いちばん広く写せる向きを選ぶ
    let best = { dir: p.dir, yaw: p.dir - 0.95, d: 0, q: { x: p.x, z: p.z } };
    search: for (const way of this.seated ? [0] : [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const dir = p.dir + way,
        want = { x: p.x + Math.sin(dir) * 0.85, z: p.z + Math.cos(dir) * 0.85 },
        q = { ...want };
      stage.move(q, 0.3);
      // 猫の座る所がふさがっている分は、引きの近さと同じに数える
      const shut = Math.hypot(q.x - want.x, q.z - want.z) * 3;
      for (const turn of [-0.95, 0.95, -0.6, 0.6, -1.3, 1.3]) {
        const yaw = dir + turn;
        from.set((p.x + q.x) / 2, lift + 0.8, (p.z + q.z) / 2);
        to.set(from.x + Math.sin(yaw) * (FAR + 0.3), lift + 1.1, from.z + Math.cos(yaw) * (FAR + 0.3));
        const d = Math.min(FAR, sight(from, to) - 0.3);
        if (d - shut > best.d + 0.05) best = { dir, yaw, d: d - shut, q };
        if (d - shut >= FAR - 0.05) break search;
      }
    }
    const { q } = best;
    p.dir = best.dir;
    // 顔がカメラから見えるよう、主人公の足元へ少しだけ斜めに向く
    const face = dirTo(q.x, q.z, p.x, p.z);
    cat.settle(q.x, q.z, face + angle(best.yaw - face) * 0.45);
    cam.focus = {
      x: (p.x + q.x) / 2,
      z: (p.z + q.z) / 2,
      y: lift + 0.78,
      dist: Math.max(1.6, best.d),
      height: lift + 1.15,
      yaw: best.yaw,
      shift: 0.11,
    };
    cam.cut();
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
    this.framed = false;
    this.toward = null;
    this.world.cat.settle(this.world.cat.x, this.world.cat.z, this.world.cat.dir);
    this.duet = false;
    this.world.cam.focus = null;
    this.begin();
    f?.(a);
  }
}
