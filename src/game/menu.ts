import { audio } from '../audio/audio';
import { LIFE } from '../config/life';
import { STAGES } from '../config/stages';
import { RETRY_MIN_HP } from '../config/tuning';
import { dateOf, newLife, reviveLife, weekOf, yen } from '../life/life';
import { HERO_IDS, HEROES, OUTFITS, type Choice } from '../config/heroes';
import { HAIRS } from '../config/hairs';
import { CAT_IDS } from '../config/cats';
import { elementOf } from '../config/elements';
import { WEAPONS } from '../config/weapons';
import { ITEMS, type StoreId } from '../config/items';
import { buyItem, spendItem } from '../life/items';
import { empower, refill } from '../life/plus';
import { newStats, store, type Look, type RunSave } from '../save/save';
import { opening } from '../story/script';
import type { MoveDef } from '../config/moves';
import { clone, STATION_SHOT } from './common';
import { BattleFlow } from './battle';
import { master } from './dojo';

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
    if (!store.data.run) Object.assign(this.life, this.style());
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
    const note = (r: RunSave | null) =>
      r && {
        note: `${r.life.plus ? '強くて　' : ''}${dateOf(r.life.day).text}・第${weekOf(r.life.day)}週　月給${yen(r.life.pay)}`,
        plus: !!r.life.plus,
      };
    this.ui.title(this.actions, note(store.data.run), note(store.data.shelf), store.data.settings);
  }

  /** 決めてある姿。まだなら、はじめの主人公の標準の姿 */
  protected style(): Look {
    const q = store.data.look;
    return q && q.hero in HEROES && q.outfit in OUTFITS && q.hair in HAIRS
      ? { hero: q.hero, outfit: q.outfit, hair: q.hair }
      : { hero: HERO_IDS[0], outfit: 'suit', hair: 'own' };
  }
  /** いまの姿に決める。続きの保存があれば、その主人公の姿も替える */
  protected decide() {
    const { hero, outfit, hair } = this.life;
    store.data.look = { hero, outfit, hair };
    if (store.data.run) Object.assign(store.data.run.life, store.data.look);
    store.flush();
    this.ui.toast('この姿に決めた', 1.6);
  }
  /** 題名から、主人公と見た目を決める */
  protected styling() {
    this.ui.editing = true;
    const l = this.life;
    this.choose({
      hero: l.hero,
      outfit: l.outfit,
      hair: l.hair,
      weapon: HEROES[l.hero].weapon,
      element: elementOf(WEAPONS[HEROES[l.hero].weapon].style),
      cat: CAT_IDS[0],
    });
  }

  /** 木人道場を開く。遊んでいる保存には触れない */
  protected openDojo() {
    const { hero, outfit, hair } = this.life;
    this.token++;
    this.demo = null;
    this.world.salon(false);
    this.endCinematic();
    this.life = Object.assign(master(hero), { outfit, hair });
    this.evening = false;
    this.loadStage('akiba');
    this.dojo.on = true;
    this.grown();
    this.player.reset(0, 6.5, this.player.maxHp, 0);
    this.ui.closeSheet();
    this.drill();
  }

  /** 選んでいる主人公を駅前に立たせ、その武器の攻撃と技を見せる */
  protected choose(choice: Choice) {
    this.token++;
    this.setMode('title');
    this.life = newLife(1, choice.hero, choice.weapon, choice.outfit, choice.element, choice.cat, choice.hair);
    this.grown();
    const p = this.player;
    p.reset(0, 6.5, p.maxHp, 0);
    p.dir = 0.35;
    // 髪を選ぶ間は、武器を出さずに立つ
    this.demo = null;
    if (this.ui.onHair) p.dropWeapon();
    else {
      p.draw();
      this.demo = { t: 0 };
    }
    this.world.salon(true, 0, this.ui.onCats ? 7.6 : 6.5);
    // 猫を選ぶ間は、足元の猫に寄る
    const cat = this.ui.onCats;
    this.world.cat.settle(cat ? 0 : -0.75, cat ? 7.6 : 6.95, cat ? 0.5 : 0.35);
    this.world.cam.focus = cat
      ? { x: 0, y: 0.3, z: 7.6, dist: 1.6, height: 0.62, side: 0, yaw: 0, shift: 0.27 }
      : this.ui.onHair
        ? {
            x: 0,
            y: p.model.height - 0.24,
            z: 6.5,
            dist: 1.15,
            height: p.model.height - 0.12,
            side: 0,
            yaw: 0,
            shift: 0.27,
          }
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
      // 攻撃のあと、はじめから使える技を順に
      seq = [p.style.attack, ...p.style.techs.filter((m) => m.rank === 1)].flatMap<MoveDef | null>((m) => [m, null]),
      dt = Math.min(real, 0.05);
    this.world.time += dt;
    p.dir = 0.35;
    d.t += dt;
    if (p.preview(seq, d.t, dt)) d.t = 0;
  }

  protected newRun(
    c: Choice = {
      hero: this.life.hero,
      weapon: this.life.gear,
      outfit: this.life.outfit,
      hair: this.life.hair,
      element: this.life.element,
      cat: this.life.cat,
      plus: this.life.plus,
    },
  ) {
    this.demo = null;
    this.world.salon(false);
    this.world.stats = newStats();
    this.life = newLife(undefined, c.hero, c.weapon, c.outfit, c.element, c.cat, c.hair);
    if (c.plus) empower(this.life);
    store.shelve(!!c.plus);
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
    // 仕事が1日3件だった頃の、2件目以降の保存は、1件目からにする
    if (l.phase === 'desk' && l.slot >= LIFE.slots.length) {
      l.slot = 0;
      this.clock = Math.min(this.clock, LIFE.workMin);
    }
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
    if (this.paused || this.dojo.on || !this.inRun || this.mode === 'dead') return;
    this.paused = true;
    this.input.setEnabled(false);
    audio.suspend();
    this.ui.pauseMenu(this.actions, store.data.settings, !!this.battle, !!this.battle?.flee && this.mode === 'play');
  }

  /** 店の売り場。買い終わるまで、街の時間は止まる */
  protected shopping(id: StoreId) {
    this.paused = true;
    this.input.setEnabled(false);
    this.ui.hud(false);
    const leave = () => {
      this.resume();
      this.ui.hud(true);
    };
    if (id === 'dark') {
      this.ui.orbShop(this.life, this.actions.forge.buyOrb, leave, true);
      return;
    }
    const open = () =>
      this.ui.store(
        this.life,
        id,
        (i) => {
          const no = buyItem(this.life, i);
          if (!no) {
            refill(this.life);
            audio.sfx('coin');
            this.save();
          }
          return no;
        },
        () => this.openBag(open),
        leave,
      );
    open();
  }
  protected openBag(back: () => void) {
    const p = this.player;
    this.ui.bag(
      this.life,
      () => `体力 ${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}　やる気 ${Math.floor(p.gauge)}`,
      (id) => {
        const d = ITEMS[id];
        if (p.hp >= p.maxHp && (!d.zeal || p.gauge >= p.gaugeTop)) return 'いまは使わなくてよい';
        if (!spendItem(this.life, id)) return '持っていない';
        p.restore(d.heal, d.zeal);
        this.save();
        return '';
      },
      back,
    );
  }

  protected resume() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.closeSheet();
    this.input.setEnabled(!['lift', 'talk', 'victory'].includes(this.mode));
    audio.resume();
    if (this.mode === 'victory' && this.battle?.spoils && this.victory[0] === 'RESULT_UI') this.showSpoils();
  }
}
