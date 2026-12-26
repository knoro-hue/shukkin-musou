import { audio } from '../audio/audio';
import { ENCOUNTER } from '../config/battle';
import { LIFE } from '../config/life';
import { STAGES } from '../config/stages';
import { RETRY_MIN_HP } from '../config/tuning';
import { dateOf, newLife, reviveLife, yen } from '../life/life';
import type { Choice } from '../config/heroes';
import { newStats, store } from '../save/save';
import { opening } from '../story/script';
import { clone, comboKeys, STATION_SHOT } from './common';
import { BattleFlow } from './battle';

/** 題名・主人公選び・再開・一時停止 */
export abstract class MenuFlow extends BattleFlow {
  // --- メニュー操作 ---
  protected toTitle() {
    this.demo = null;
    this.token++;
    this.world.salon(false);
    this.paused = false;
    audio.resume();
    this.endCinematic();
    this.setMode('title');
    this.life = store.data.run ? reviveLife(clone(store.data.run.life)) : newLife(1);
    this.grown();
    this.evening = false;
    this.world.salon(false);
    this.loadStage('akiba');
    this.ui.hud(false);
    this.input.setEnabled(false);
    audio.play('title');
    this.player.reset(0, 6.5, this.player.maxHp, 0);
    this.world.cam.focus = STATION_SHOT;
    this.world.cam.snap();
    const r = store.data.run;
    this.ui.title(
      this.actions,
      r ? `${dateOf(r.life.day).text}・${r.life.day}日目　月給${yen(r.life.pay)}` : null,
      store.data.settings,
    );
  }

  /** 選んでいる主人公を駅前に立たせ、その武器の連続技を見せる */
  protected choose(choice: Choice) {
    this.token++;
    this.setMode('title');
    this.life = newLife(1, choice.hero, choice.weapon, choice.outfit, choice.element, choice.cat);
    this.grown();
    const p = this.player;
    p.reset(0, 6.5, p.maxHp, 0);
    p.dir = 0.35;
    p.draw();
    this.demo = { t: 0.5, i: 0 };
    this.world.salon(true, 0, this.ui.onCats ? 7.6 : 6.5);
    // 猫を選ぶ間は、足元の猫に寄る
    const cat = this.ui.onCats;
    this.world.cat.settle(cat ? 0 : -0.75, cat ? 7.6 : 6.95, cat ? 0.5 : 0.35);
    this.world.cam.focus = cat
      ? { x: 0, y: 0.3, z: 7.6, dist: 1.6, height: 0.62, side: 0, yaw: 0, shift: 0.27 }
      : { x: 0, y: 1.05, z: 6.5, dist: 3.2, height: 1.35, side: 0, yaw: 0, shift: 0.27 };
    this.world.cam.snap();
    this.ui.heroes(
      this.actions,
      choice,
      () => this.toTitle(),
      (q) => this.choose(q),
    );
  }

  protected playDemo(real: number) {
    const d = this.demo!,
      p = this.player,
      S = p.style,
      seq: (string | null)[] = [
        ...comboKeys(S, p.has),
        null,
        S.start.h,
        S.moves[S.start.h].h ?? null,
        null,
        S.start.c,
        null,
      ];
    let left = Math.min(real, 0.05);
    this.world.time += left;
    p.dir = 0.35;
    while (left > 0) {
      const dt = Math.min(left, 1 / 60);
      left -= dt;
      d.t += dt;
      p.preview(seq[d.i % seq.length], d.t, dt);
      const m = seq[d.i % seq.length],
        M = m ? S.moves[m] : null;
      if (
        d.t >
        (M
          ? (S.moves[m!].l === seq[(d.i + 1) % seq.length] || M.h === seq[(d.i + 1) % seq.length]
              ? M.cancelAt
              : M.total) +
            ((M.hits ?? 1) - 1) * 0.02
          : 0.7)
      ) {
        d.t = 0;
        d.i++;
      }
    }
  }

  protected newRun(
    c: Choice = {
      hero: this.life.hero,
      weapon: this.life.gear,
      outfit: this.life.outfit,
      element: this.life.element,
      cat: this.life.cat,
    },
  ) {
    this.demo = null;
    this.world.salon(false);
    this.world.stats = newStats();
    this.life = newLife(undefined, c.hero, c.weapon, c.outfit, c.element, c.cat);
    this.grown();
    this.player.reset(0, 6.5, this.player.maxHp, 0);
    this.clock = LIFE.startMin;
    this.stageI = 0;
    this.evening = false;
    this.save(true);
    this.load();
  }

  /** 保存した所から始める */
  protected load() {
    const run = store.data.run;
    if (!run) {
      this.newRun();
      return;
    }
    this.token++;
    this.paused = false;
    audio.resume();
    this.endCinematic();
    this.world.stats = clone(run.stats);
    this.life = reviveLife(clone(run.life));
    this.grown();
    this.clock = run.clock;
    this.evening = run.evening;
    this.job = null;
    this.used = [];
    const l = this.life;
    if (l.phase === 'job') l.phase = 'desk';
    l.job = null;
    if (l.phase === 'home') {
      this.goHome();
      return;
    }
    const old = run.stage === 1;
    this.loadStage(STAGES[run.stage]?.id ?? 'akiba');
    this.enter((!old && run.pos) || this.spawn(this.def.id), Math.max(run.hp, 1), run.gauge);
    if (l.ask) {
      this.begin();
      this.askOvertime(l.ask);
      return;
    }
    this.begin();
    if (l.day === 1 && l.phase === 'commute' && !run.pos && !old) {
      this.world.cam.focus = { ...STATION_SHOT, y: 1.25, dist: 3.9, height: 1.7, z: this.player.z };
      this.world.cam.snap();
      this.say(opening, null, (a) => {
        this.save();
        if (a.practice) this.practice();
      });
    } else this.ui.toast(`${dateOf(l.day).text}　${this.def.name}`, 2);
  }

  protected retry() {
    // 戦いに負けたら、同じ相手ともう一度
    if (this.mode === 'dead' && this.battle) {
      this.rematch();
      return;
    }
    const run = store.data.run;
    if (!run) {
      this.newRun();
      return;
    }
    run.hp = Math.max(run.hp, RETRY_MIN_HP);
    run.stats.deaths = this.world.stats.deaths;
    run.stats.time = this.world.stats.time;
    store.flush();
    this.load();
  }

  pause() {
    if (this.paused || !this.inRun || this.mode === 'dead') return;
    this.paused = true;
    this.input.setEnabled(false);
    this.player.setCharging(false, true);
    audio.suspend();
    this.ui.pauseMenu(this.actions, store.data.settings, !!this.battle?.flee && this.mode === 'play');
  }

  protected resume() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.closeSheet();
    this.input.setEnabled(!['lift', 'talk', 'victory'].includes(this.mode));
    audio.resume();
    if (this.mode === 'victory' && this.battle?.spoils && this.modeT > ENCOUNTER.last) this.showSpoils();
  }
}
