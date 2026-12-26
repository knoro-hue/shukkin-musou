import { audio } from '../audio/audio';
import { WORLD } from '../config/world';
import { dirTo } from '../core/math';
import { dunning, repay } from '../life/life';
import { DEBT } from '../config/grow';
import { COLLECTOR, deliver } from '../story/script';
import { type Actor } from '../story/story';
import type { After, Ctx, Talk } from '../story/types';
import { Flow } from './flow';

/** 会話 */
export abstract class TalkFlow extends Flow {
  /** 話した相手を怒らせる（fight.ts） */
  protected abstract enrage(a: Actor): void;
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
    p.setCharging(false, true);
    p.buffer.clear();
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

  protected talkTo(a: Actor) {
    const j = this.job;
    if (j?.kind === 'errand' && a.def.id === j.to) {
      this.say(deliver(j), a, (r) => {
        if (r.hit) this.enrage(a);
        else this.finishJob((['fail', 'ok', 'great'] as const)[r.score ?? 0], true);
      });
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
        if (r.hit) this.enrage(a);
        else this.save();
      },
    );
  }

  protected showTalk() {
    const s = this.story.step;
    if (s) {
      this.player.model.talking = s.k === 'say' && s.who === WORLD.hero;
      this.ui.talk(s, s.who === WORLD.hero);
    } else this.endTalk();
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
    this.world.cam.focus = null;
    this.begin();
    f?.(a);
  }
}
