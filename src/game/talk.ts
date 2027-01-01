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

/** 会話 */
export abstract class TalkFlow extends Flow {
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
    this.front = w.cam.focus;
    this.seen = '';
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
      l.gems += REWARD.gems;
      l.pay += REWARD.pay;
      l.rating = 100;
      l.shards.trump = (l.shards.trump ?? 0) + REWARD.trump;
      l.shards.lr = (l.shards.lr ?? 0) + REWARD.lr;
      l.log.push({ label: '御堂の不正を暴いた', pay: REWARD.pay, rating: 0 });
      this.ui.report({
        label: `プレジデント賞 ${yen(REWARD.money)}・ジェム${REWARD.gems}・覇晶${REWARD.lr}`,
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
      const cat = s.k === 'say' && s.who === CAT;
      this.catCut(cat);
      if (this.duet && !cat) this.turnTo(s);
      this.ui.talk(s, s.who === WORLD.hero);
    } else this.endTalk();
  }

  /** 本筋の会話。話す人が替わるたびに、その人の顔へ切り返す */ private duet = false;
  /** 会話の相手を写す構図と、いま写している人 */ private front: Focus | null = null;
  private seen = '';
  private turnTo(s: Step) {
    const { cam } = this.world,
      p = this.player,
      a = this.story.with,
      me = s.k === 'say' && s.who === WORLD.hero,
      // 相手のほかに、その場にいる人が口を開いたとき
      o = me || s.k !== 'say' ? null : this.story.actors.find((q) => q !== a && q.shown && q.def.name === s.who),
      key = me ? 'me' : o ? o.def.id : 'with';
    if (key === this.seen) return;
    this.seen = key;
    if (me) cam.focus = this.near(p.x, p.z, p.model.height, a ? dirTo(p.x, p.z, a.x, a.z) : p.dir);
    else if (o) {
      const sit = o.pose === 'sitWork' || o.pose === 'sit';
      cam.focus = this.near(o.x, o.z, o.model.height * (sit ? 0.78 : 1), o.dir);
    } else cam.focus = this.front;
    cam.snap();
  }
  /** 顔を正面寄りから写す構図。壁・机・人に隠れない向きと近さを選ぶ */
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

  /** 猫が口をはさむ間だけ、カメラを猫へ向ける */
  private aside: { f: Focus | null } | null = null;
  private catCut(on: boolean) {
    const { cam, cat } = this.world;
    if (on === !!this.aside) return;
    if (!on) {
      cam.focus = this.aside!.f;
      this.aside = null;
      cam.snap();
      return;
    }
    if (!cat.model) return;
    this.aside = { f: cam.focus };
    const { q, yaw, dist, up } = this.catSpot();
    // 主人公の足元から、話の相手を見上げる
    cat.settle(q.x, q.z, yaw - 0.4);
    const lift = this.world.stage.lift(q.x, q.z);
    cam.focus = { x: q.x, z: q.z, y: 0.3 + lift, dist, height: up + lift, yaw };
    cam.snap();
  }

  /**
   * 猫を座らせる所と、写す向き。机・仕切り・壁に隠れない組み合わせを、好みの順に探す。
   * どこも狭ければ、いちばん見通せる所から、近づいて写す
   */
  private catSpot() {
    const { stage } = this.world,
      p = this.player,
      sight = stage.sight(),
      FAR = 1.35,
      from = new Vector3(),
      to = new Vector3();
    let best = { q: { x: p.x, z: p.z }, yaw: p.dir + 0.75, dist: 0.8, up: 0.62 },
      most = -1;
    for (const side of [0.9, -0.9, 0, 1.9, -1.9, Math.PI]) {
      const y = p.dir + side,
        q = { x: p.x + Math.sin(y) * 0.75, z: p.z + Math.cos(y) * 0.75 };
      stage.move(q, 0.2);
      const lift = stage.lift(q.x, q.z);
      // 低い目の高さを先に試し、だめなら机の上から見下ろす
      for (const up of [0.62, 1.25])
        for (const turn of [-0.15, 0.45, -0.75, 1.05, -1.35]) {
          const yaw = y + turn;
          let clear = FAR;
          // 体と耳の両方が見えること。画面の端の分も、左右に少し余裕を見る
          for (const [h, dx] of [
            [0.12, 0],
            [0.42, 0],
            [0.28, 0.16],
            [0.28, -0.16],
          ]) {
            const sx = Math.cos(yaw) * dx,
              sz = -Math.sin(yaw) * dx,
              k = FAR + 0.15;
            from.set(q.x + sx, h + lift, q.z + sz);
            to.set(q.x + Math.sin(yaw) * k + sx, up + lift, q.z + Math.cos(yaw) * k + sz);
            if (clear <= most) break;
            clear = Math.min(clear, (sight(from, to) / from.distanceTo(to)) * k - 0.15);
          }
          // 主人公の脚が、猫とカメラの間に入らない
          const ax = p.x - q.x,
            az = p.z - q.z,
            along = ax * Math.sin(yaw) + az * Math.cos(yaw);
          if (along > 0 && Math.abs(ax * Math.cos(yaw) - az * Math.sin(yaw)) < 0.4) continue;
          if (clear > most + 0.01) {
            most = clear;
            best = { q, yaw, dist: Math.max(0.6, clear), up };
          }
          if (clear >= FAR - 0.01) return best;
        }
    }
    return best;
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
    this.aside = this.front = null;
    this.duet = false;
    this.world.cam.focus = null;
    this.begin();
    f?.(a);
  }
}
