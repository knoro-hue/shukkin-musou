import { type Toil } from '../config/fatigue';
import { tire } from '../life/fatigue';
import { DELTA, LIFE, type Outcome } from '../config/life';
import { MEET } from '../config/office';
import { MY_SEAT } from '../config/stages';
import { clamp, dirTo } from '../core/math';
import { pickJob, type Job } from '../life/jobs';
import { Focus, type LogRow, overtimeYen, roll, signed, yen } from '../life/life';
import { learn } from '../life/training';
import { TRAITS } from '../config/crystal';
import { WORK_UP } from '../config/grow';
import { meeting, offer, overtime, protest, reaction, refused } from '../story/script';
import { type Actor } from '../story/story';
import type { Verdict } from '../ui/hud';
import { hm } from './common';
import { TalkFlow } from './talk';

/** 18階での仕事と、定時・残業 */
export abstract class WorkFlow extends TalkFlow {
  // --- 仕事 ---
  /** 暗転して時刻を進める */
  protected skip(text: string, then: () => void) {
    this.setMode('lift');
    this.input.setEnabled(false);
    this.ui.hud(false);
    this.ui.fade(true, text);
    const tk = ++this.token;
    window.setTimeout(() => {
      if (tk !== this.token) return;
      then();
    }, 650);
    window.setTimeout(() => {
      if (tk === this.token) this.ui.fade(false);
    }, 1000);
  }

  /** 自分の席に座る。次の仕事が来る */
  protected sit() {
    const l = this.life;
    if (l.phase !== 'desk') return;
    if (l.slot === 0 && this.clock > LIFE.workMin && !l.log.some((r) => r.label === DELTA.late.label))
      this.outcome('late');
    this.seated = true;
    this.player.dropWeapon();
    this.player.seat(MY_SEAT.x, MY_SEAT.z, MY_SEAT.dir);
    this.world.cam.focus = { x: MY_SEAT.x, y: 0.95, z: MY_SEAT.z, dist: 2.9, height: 1.75, yaw: 1.1 };
    this.skip(hm(LIFE.slots[l.slot]), () => {
      this.clock = Math.max(this.clock, LIFE.slots[l.slot]);
      this.player.heal(20);
      this.job = pickJob(l, l.slot, this.used);
      if (!this.job) {
        this.ui.toast('上司が全員早退した。静かな時間だ', 2.4);
        this.nextSlot();
        return;
      }
      const j = this.job,
        a = this.story.actor(j.by)!;
      this.used.push(j.id);
      l.phase = 'job';
      l.job = j.id;
      this.come(a);
      this.say(offer(j), a, (r) => {
        if (r.hit) this.enrage(a);
        else if (r.take) this.accept(j, a);
        else {
          const ok = Math.random() < LIFE.refuseLuck + (l.body.luck / 10) * WORK_UP.luck;
          this.judge(j, ok ? 'forgiven' : 'refuse', refused(j, ok), a);
        }
      });
    });
  }

  /** 上司が席の横まで来る */
  protected come(a: Actor) {
    const x = MY_SEAT.x + 1.9,
      z = MY_SEAT.z - 0.9;
    this.story.place(a, x, z, dirTo(x, z, MY_SEAT.x, MY_SEAT.z), a.def.pose === 'sitWork' ? undefined : a.def.pose);
  }

  protected accept(j: Job, a: Actor) {
    if (j.kind === 'desk') {
      this.story.home(a);
      this.startFocus();
      return;
    }
    this.stand();
    if (j.kind === 'errand') this.story.home(a);
    else {
      this.story.place(
        a,
        MEET.chair.x,
        MEET.chair.z,
        MEET.chair.dir,
        a.def.pose === 'sitWork' ? undefined : a.def.pose,
      );
      const mates = ['sakura', 'tamura'].filter((id) => id !== j.by);
      mates.forEach((id, i) => {
        const m = this.story.actor(id),
          [x, z, dir] = MEET.mates[i];
        if (m?.shown) this.story.place(m, x, z, dir, 'sit');
      });
    }
  }

  protected stand() {
    this.seated = false;
    this.world.cam.focus = null;
    const p = this.player;
    p.seat(MY_SEAT.x + 1.15, MY_SEAT.z, Math.PI / 2);
  }

  protected startFocus() {
    this.focus = new Focus(Math.min(1, this.player.fury / this.player.furyTop), Math.random, this.life.body.int);
    this.seated = true;
    this.player.seat(MY_SEAT.x, MY_SEAT.z, MY_SEAT.dir);
    this.setMode('focus');
    this.ui.hud(false);
    this.input.setEnabled(true);
    this.world.cam.focus = { x: MY_SEAT.x, y: 0.55, z: MY_SEAT.z, dist: 2.6, height: 1.6, yaw: 0.9 };
    this.ui.focus(this.focus, this.job!.title);
  }

  protected updateFocus(real: number) {
    const f = this.focus!;
    if (!f.done) {
      if (this.modeT > 0.6) f.update(real);
      this.ui.focus(f, null);
      this.finT = 0;
      return;
    }
    if ((this.finT += real) < 0.9) return;
    const r = f.result;
    this.focus = null;
    this.ui.focus(null);
    const j = this.job!,
      a = this.story.actor(j.by)!;
    this.come(a);
    this.judge(j, r, reaction(j, r), a);
  }

  /** 上司のひと言と同時に、成果を札で見せる。読み終えてから、仕事を片づけて次の時刻へ進む */
  private judge(j: Job, k: Outcome, talk: ReturnType<typeof reaction>, a: Actor | null) {
    const r = this.outcome(k, false),
      done = k !== 'refuse' && k !== 'forgiven',
      up = done ? learn(this.life, j.kind, k) : null;
    if (done) this.toil('job');
    else this.grown();
    const v: Verdict = {
      job: j.title,
      label: r.label,
      good: k === 'great' || k === 'ok',
      rows: [
        ['月給', yen(r.pay, true), r.pay],
        ['評価', signed(r.rating), r.rating],
        ...(up ? [[TRAITS[up.k].name, `+${up.n}`, up.n] as [string, string, number]] : []),
      ],
    };
    this.say(talk, a, () => {
      if (this.seated && j.kind === 'meeting') {
        this.seated = false;
        this.player.seat(MEET.me.x, MEET.me.z + 1.2, 0);
      }
      // 評価を下げた相手は、その場で殴り倒して、取り消させることができる
      const boss = a ?? this.story.actor(j.by);
      this.settleJob(v, r.rating < 0 && boss?.shown ? () => this.protest(boss, r) : undefined);
    });
    this.ui.verdict(v);
  }
  /** 成果の画面。ボタンを押すまで、時刻を進めない */
  protected settleJob(v: Verdict, protest?: () => void) {
    this.setMode('lift');
    this.input.setEnabled(false);
    this.ui.hud(false);
    this.ui.verdict(null);
    this.ui.judged(
      v,
      `${hm(LIFE.endMin)}へ進む`,
      () => {
        this.ui.closeSheet();
        this.closeJob();
      },
      protest,
    );
  }
  /** 下げられた評価。勝つと、ここで取り消される分 */ protected grudge: LogRow | null = null;
  private protest(a: Actor, r: LogRow) {
    this.ui.closeSheet();
    if (Math.hypot(a.x - this.player.x, a.z - this.player.z) > 3) {
      const { x, z } = this.player;
      this.story.place(a, x + 1.7, z - 0.6, dirTo(x + 1.7, z - 0.6, x, z));
    }
    this.say(protest(a.def.id), a, () => {
      this.grudge = r;
      this.enrage(a);
    });
  }

  /** 働いた分だけ疲れる */
  private toil(k: Toil) {
    tire(this.life, k);
    this.grown();
  }

  protected finT = 0;

  protected startMeeting() {
    const j = this.job,
      a = j && this.story.actor(j.by);
    if (!j || !a || j.kind !== 'meeting') return;
    this.player.seat(MEET.me.x, MEET.me.z, MEET.me.dir);
    this.seated = true;
    this.say(meeting(j), a, (r) => {
      if (r.hit) {
        this.seated = false;
        this.enrage(a);
      } else this.finishJob((['fail', 'ok', 'great'] as const)[r.score ?? 0], false);
    });
  }

  /** 使い走り・会議の結果 */
  protected finishJob(r: 'great' | 'ok' | 'fail', call: boolean) {
    const j = this.job!,
      a = call ? null : this.story.actor(j.by)!;
    this.judge(j, r, reaction(j, r, call), a);
  }

  /** 仕事を片づけて次の時間へ */
  protected closeJob() {
    if (this.seated) this.stand();
    this.job = null;
    for (const a of this.story.actors) if (!a.out) this.story.home(a);
    this.nextSlot();
  }

  protected nextSlot() {
    const l = this.life;
    if (this.seated) this.stand();
    l.job = null;
    l.slot++;
    l.phase = 'desk';
    if (this.mode !== 'play') this.begin();
    if (l.slot >= LIFE.slots.length) this.quitting();
    else this.save();
  }

  /** 定時。残業を頼まれることがある */
  protected quitting() {
    const l = this.life;
    l.phase = 'leave';
    l.ask = null;
    this.evening = true;
    const boss = ['kawabe', 'morishita', 'noguchi', 'nagashima', 'iiboshi', 'M', 'C', 'G'].filter(
        (id) => this.story.actor(id)?.shown,
      ),
      late = roll(l.seed, l.day, 40) < LIFE.overtimeRate && l.day < LIFE.days;
    this.skip(hm(LIFE.endMin), () => {
      this.clock = Math.max(this.clock, LIFE.endMin);
      if (!late || !boss.length) {
        this.begin();
        this.ui.toast(
          l.day === LIFE.days ? '最後の定時だ。……エレベーターが勝手に最上階へ向かっている' : '18:00　定時だ！ 帰ろう',
          2.6,
        );
        this.save();
        return;
      }
      l.ask = boss[Math.floor(roll(l.seed, l.day, 41) * boss.length)];
      this.save();
      this.askOvertime(l.ask);
    });
  }

  /** 残業する。評価にも月給にも響かず、残業代だけを受け取る */
  private stayLate() {
    this.skip(hm(LIFE.overtimeMin), () => {
      const l = this.life,
        n = overtimeYen(l);
      this.clock = Math.max(this.clock, LIFE.overtimeMin);
      l.money += n;
      l.sum.earned += n;
      this.outcome('overtime', false);
      this.toil('overtime');
      this.begin();
      this.ui.report({ label: `残業代 +${yen(n)}`, pay: 0, rating: 0 });
      this.save();
    });
  }
  /** 残業の頼みに答える。断ると必ず戦いになり、勝てば残業なしで帰れる */
  protected askOvertime(id: string) {
    const l = this.life,
      a = this.story.actor(id),
      p = this.player;
    if (!a?.shown) {
      l.ask = null;
      this.begin();
      return;
    }
    const x = clamp(p.x + 1.7, -3, 3.4),
      z = clamp(p.z - 0.8, -18, 0);
    this.story.place(a, x, z, dirTo(x, z, p.x, p.z), a.def.pose === 'sitWork' ? undefined : a.def.pose);
    this.say(overtime(id), a, (r) => {
      if (r.hit) {
        this.enrage(a);
        return;
      }
      l.ask = null;
      this.story.home(a);
      this.stayLate();
    });
  }
}
