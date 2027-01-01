import { SHARD_IDS } from '../config/arms';
import { BOSS_ORDER } from '../config/bosses';
import { JOKER } from '../config/rivals';
import type { TestSetup } from '../ui/testui';
import { audio } from '../audio/audio';
import { LIFE } from '../config/life';
import { STAGES } from '../config/stages';
import { RETRY_MIN_HP } from '../config/tuning';
import { COACH, COACH_NAME, coachOf, DONE, prepare } from '../life/coach';
import {} from '../core/math';
import { dateOf, newLife, reviveLife, weekOf, yen, type Life } from '../life/life';
import { OUTFITS, STARTERS, type Choice, type OutfitId } from '../config/heroes';
import { elementOf } from '../config/elements';
import { WEAPONS } from '../config/weapons';
import { payHair } from '../life/salon';
import type { HairId } from '../config/hairs';
import { ITEMS, STORES, type StoreId } from '../config/items';
import { MALL, type ShopId } from '../config/mall';
import { buyItem, spendItem } from '../life/items';
import { empower, refill } from '../life/plus';
import { newStats, store, type RunSave } from '../save/save';
import { NPCS, opening } from '../story/script';
import type { MoveDef } from '../config/moves';
import { garment } from '../config/wear';
import { buyWear, putOn, strip, type AnyWear } from '../life/closet';
import type { HairActions, View, WearActions } from '../ui/wearui';
import type { Focus } from '../render/camera';
import { clone, STATION_SHOT } from './common';
import { BattleFlow } from './battle';
import { master } from './dojo';

/** 姿見の寄り方：[見る高さ（身長に対する割合）, 離れ方（m）, 上へ寄せる割合, 左へ寄せる割合] */
const VIEWS: Record<View, [number, number, number, number]> = {
  set: [0.5, 3.3, 0.05, 0.28],
  top: [0.66, 2.5, 0.05, 0.28],
  low: [0.3, 2.6, 0.05, 0.28],
  neck: [0.78, 1.7, 0.05, 0.28],
  head: [0.88, 1.4, 0.05, 0.28],
  hair: [0.76, 2, 0.05, 0.28],
  foot: [0.1, 1.5, 0.05, 0.28],
  hand: [0.5, 0.85, 0.05, 0.28],
  // 小さな飾りは、ぐっと寄る
  gem: [0.835, 0.72, 0.05, 0.28],
  ear: [0.895, 0.6, 0.05, 0.28],
  ring: [0.485, 0.7, 0.05, 0.28],
  full: [0.47, 2.25, 0.02, 0],
};
/** 寄ったときに、物が見える側へ回す向き */
const FACE: Partial<Record<View, number>> = { gem: 0.1, ear: 0.95, ring: 1.35, hand: 1.2 };
/** 題名・主人公選び・再開・一時停止 */
export abstract class MenuFlow extends BattleFlow {
  // --- メニュー操作 ---
  protected toTitle() {
    this.testing = null;
    this.outside = null;
    this.ui.verdict(null);
    this.demo = null;
    this.token++;
    this.world.salon(false);
    this.paused = false;
    audio.resume();
    this.endCinematic();
    this.setMode('title');
    this.life = store.data.run ? reviveLife(clone(store.data.run.life)) : newLife(1);
    if (!store.data.run) this.life.outfit = this.outfit();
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

  /** はじめの服装 */
  protected outfit(): OutfitId {
    return 'suit';
  }
  /** いまの姿に決める。続きの保存があれば、その服装も替える */
  protected decide() {
    store.data.look = { outfit: this.life.outfit };
    // 続きの保存では、買ってある服だけを着られる
    const l = store.data.run?.life;
    if (l && (!l.closet || l.closet.sets.includes(this.life.outfit))) l.outfit = this.life.outfit;
    store.flush();
    this.ui.toast('この姿に決めた', 1.6);
  }
  /** 題名から、主人公と見た目を決める */
  protected styling() {
    this.ui.editing = true;
    this.choose({
      hero: this.kit.voice,
      outfit: this.life.outfit,
      weapon: STARTERS[0],
      element: elementOf(WEAPONS[STARTERS[0]].style),
    });
  }

  // --- テストモード。遊んでいる保存には触れない ---
  private sim: TestSetup = { best: false, lv: 0, full: true };
  /** 入口：ボス戦の相手選び、木人、自宅 */
  protected openTests() {
    this.toTitle();
    this.ui.tests(this.sim, {
      set: (q) => {
        this.sim = q;
        this.openTests();
      },
      fight: (id) => this.spar(id),
      dojo: () => this.openDojo(),
      home: () => this.openRoom(),
      back: () => this.toTitle(),
    });
  }
  /** 試すための体。続きの保存があれば、その写しを使う */
  private body(best = false): Life {
    const { outfit } = this.life,
      { on } = this.life.closet,
      run = store.data.run,
      l = best ? Object.assign(master(), { outfit }) : run ? reviveLife(clone(run.life)) : newLife(1);
    if (best) l.closet.on = { ...on };
    return l;
  }
  /** 選んだ相手と戦う。勝っても負けても逃げても、入口へ戻る */
  private spar(id: string) {
    const { best, lv, full } = this.sim,
      p = this.player,
      boss = BOSS_ORDER.find((k) => k === id);
    this.token++;
    this.endCinematic();
    this.life = this.body(best);
    if (lv) this.life.foeLv = lv;
    this.testing = 'boss';
    this.evening = false;
    this.loadStage('akiba');
    this.grown();
    p.reset(0, 6.5, p.maxHp, full ? p.gaugeTop : 0);
    p.fury = full ? p.furyTop : 0;
    this.ui.closeSheet();
    if (boss) {
      this.meet({ arena: 'office', boss, flee: true, team: [], lead: { who: boss, foe: 'boss' } }, null);
      return;
    }
    const d = NPCS.find((n) => n.id === id)!,
      who = d.foe === 'joker' ? JOKER.id : d.id;
    this.meet(
      {
        arena: d.stage === 'office' ? 'office' : 'street',
        flee: true,
        team: [{ id: d.foe, name: d.name, model: d.model, who }],
        lead: { who, foe: d.foe },
      },
      null,
    );
  }
  /** 自宅を試す。お金は使い放題で、鍛錬も世話も何度でもできる */
  private openRoom() {
    this.token++;
    this.endCinematic();
    const l = (this.life = this.body());
    this.testing = 'home';
    Object.assign(l, { phase: 'home', day: 6, bill: null, debt: 0, tired: 50, money: 9_999_999 });
    for (const id of SHARD_IDS) l.shards[id] = 9_999;
    this.grown();
    this.player.reset(0, 0, this.player.maxHp, 0);
    this.ui.closeSheet();
    this.goHome();
  }

  /** 木人道場を開く。遊んでいる保存には触れない */
  protected openDojo() {
    const { outfit } = this.life,
      { on } = this.life.closet;
    this.token++;
    this.demo = null;
    this.world.salon(false);
    this.endCinematic();
    this.life = Object.assign(master(), { outfit });
    this.life.closet.on = { ...on };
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
    this.life = newLife(1, choice.hero, choice.weapon, choice.outfit, choice.element);
    // 続きの姿を決めるときは、重ねている服もそのまま見せる
    if (this.ui.editing && store.data.run?.life.closet) this.life.closet = clone(store.data.run.life.closet);
    this.grown();
    const p = this.player;
    p.reset(0, 6.5, p.maxHp, 0);
    p.dir = 0.35;
    // 色を選ぶ間は、武器を出さずに立つ
    this.demo = null;
    if (this.ui.onColor) p.dropWeapon();
    else {
      p.draw();
      this.demo = { t: 0 };
    }
    this.world.salon(true, 0, 6.5);
    this.world.cat.settle(-0.75, 6.95, 0.35);
    this.world.cam.focus = this.ui.onColor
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
      : { x: 0, y: 1.05, z: 6.5, dist: 3.7, height: 1.35, side: 0, yaw: 0, shift: 0.22 };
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
      element: this.life.element,
      plus: this.life.plus,
    },
  ) {
    this.demo = null;
    this.world.salon(false);
    this.world.stats = newStats();
    this.life = newLife(undefined, c.hero, c.weapon, c.outfit, c.element);
    if (c.plus) empower(this.life);
    store.shelve(!!c.plus);
    this.grown();
    this.player.reset(0, 6.5, this.player.maxHp, 0);
    this.player.fury = 0;
    this.clock = LIFE.startMin;
    this.stageI = 0;
    this.evening = false;
    this.save(true);
    this.load();
  }

  /** 保存した所から始める */
  protected load() {
    this.testing = null;
    this.ui.verdict(null);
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
    this.enter(
      (!old && run.pos) || this.spawn(this.def.id),
      Math.max(run.hp, 1),
      Math.min(run.gauge, this.player.gaugeTop),
    );
    // やる気と分ける前の保存では、たまっていたやる気を闘気に移す
    this.player.fury = Math.min(run.fury ?? run.gauge, this.player.furyTop);
    if (l.ask) {
      this.begin();
      this.askOvertime(l.ask);
      return;
    }
    this.begin();
    if (l.day === 1 && l.phase === 'commute' && !run.pos && !old) {
      this.world.cam.focus = { ...STATION_SHOT, y: 1.25, dist: 3.9, height: 1.7, z: this.player.z };
      this.world.cam.snap();
      this.say(opening, null, () => {
        this.save();
        this.firstFight();
      });
    } else if (!l.taught && l.phase === 'commute') this.firstFight();
    else this.ui.toast(`${dateOf(l.day).text}　${this.def.name}`, 2);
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

  /** 週の始めの案内。話す → 画面を開いて1回試す → 次へ、を順に進める */
  protected coach(step = 0) {
    const l = this.life,
      n = coachOf(l),
      id = COACH[n]?.[step],
      say = (L: string[], then: () => void) =>
        this.say(
          function* () {
            for (const text of L) yield { k: 'say', who: COACH_NAME, text };
          },
          null,
          then,
        );
    this.coaching = true;
    if (!id) {
      l.coached = n + 1;
      this.save();
      say([DONE[n]], () => {
        this.coaching = false;
        this.save();
      });
      return;
    }
    const open = () => {
      const lines = prepare(l, id);
      say(lines, () => {
        const back = () => {
          this.ui.coach(false);
          this.grown();
          this.resume();
          this.ui.hud(true);
          this.coach(step + 1);
        };
        this.pause();
        if (!this.paused) {
          this.coach(step + 1);
          return;
        }
        // 売り場は自分で街の時間を止めるので、そのまま渡す
        if (id === 'brew') this.ui.brew(l, this.actions.forge, back);
        else if (id === 'forge') this.ui.forge(l, this.actions.forge, back);
        else if (id === 'wear') this.ui.dress(l, this.wardrobe, null, back);
        else {
          l.coached = n + 1;
          this.ui.shortcut('board', this.actions, () => {
            l.coached = n;
            back();
          });
        }
        this.ui.coach(true);
      });
    };
    open();
  }
  /** 店の売り場。買い終わるまで、街の時間は止まる */
  protected shopping(id: StoreId | 'mall') {
    this.paused = true;
    this.input.setEnabled(false);
    this.ui.hud(false);
    if (id === 'mall') {
      this.enterMall();
      return;
    }
    const leave = () => {
      if (this.outside) {
        this.floorGuide(id as ShopId);
        return;
      }
      this.resume();
      this.ui.hud(true);
    };
    if (id === 'wear') {
      this.ui.closet(this.life, this.wardrobe, null, leave);
      return;
    }
    if (id === 'salon') {
      this.ui.hairdo(this.life, this.stylist, leave);
      return;
    }
    if (id === 'dark') {
      this.ui.darkShop(this.life, this.actions.forge.buyShard, leave);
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
  // --- 駅ビル ---
  /** 街から館内へ移る。中にいる間、街の時間は止まる */
  private enterMall() {
    const p = this.player,
      tk = ++this.token;
    audio.sfx('elevator');
    this.ui.fade(true, MALL.name);
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.outside = { x: p.x, z: p.z, dir: p.dir, yaw: this.world.cam.yaw, hp: p.hp, gauge: p.gauge, fury: p.fury };
      this.loadStage('mall');
      p.dropWeapon();
      this.floorGuide(null);
      this.ui.fade(false);
    }, 700);
  }
  private leaveMall() {
    const p = this.player,
      o = this.outside!,
      tk = ++this.token;
    this.ui.closeSheet();
    this.ui.fade(true, '駅前へ');
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.outside = null;
      this.loadStage('akiba');
      p.seat(o.x, o.z, o.dir);
      p.sync(0);
      this.world.cam.focus = null;
      this.world.cat.come();
      this.world.cam.snap(o.yaw);
      this.talkCd = 1;
      this.grown();
      this.resume();
      this.ui.hud(true);
      this.save();
      this.ui.fade(false);
    }, 700);
  }
  /** 館内の案内。店を押すとその前へ行き、もう一度押すか「入る」で売り場が開く */
  private floorGuide(at: ShopId | null) {
    const p = this.player,
      cam = this.world.cam;
    this.browseT = 0;
    if (at) {
      const [x, z] = STORES[at].at,
        s = Math.sign(x);
      // 店員と反対の側に立ち、売り場のほうを見る
      p.seat(s * 4.6, z - s * 1.5, (s * Math.PI) / 2 + 0.5);
      cam.focus = {
        x: s * 7,
        y: 1.95,
        z,
        dist: 9.6,
        height: 2.1,
        yaw: -s * (Math.PI / 2 - 0.1),
        shift: 0.2,
        hard: true,
      };
    } else {
      p.seat(...MALL.hall, Math.PI);
      cam.focus = { x: 0, y: 1.7, z: -2.4, dist: 9.4, height: 2.5, yaw: 0, shift: 0.17, hard: true };
    }
    p.sync(0);
    if (this.world.cat.model) this.world.cat.model.group.visible = false;
    cam.snap();
    this.ui.mall(this.life, at, this.story.actor(`shop-${at}`)?.def.name ?? '', {
      go: (id) => this.floorGuide(id),
      enter: (id) => this.shopping(id),
      bag: () => this.openBag(() => this.floorGuide(at)),
      leave: () => this.leaveMall(),
    });
  }
  private browseT = 0;
  /** 館内の1コマ。人だけが動く */
  protected browse(real: number) {
    const dt = Math.min(real, 0.05),
      w = this.world;
    this.browseT += dt;
    this.player.model.pose('stand', this.browseT, 14);
    this.player.sync(dt);
    for (const a of this.story.actors) {
      a.model.group.visible = a.shown;
      a.model.pose(a.pose ?? 'stand', this.browseT + a.x, 8);
      a.model.update(dt);
    }
    w.cam.update(dt || 1 / 60, this.player, [], 0);
    w.mood(dt);
  }
  protected openBag(back: () => void) {
    const p = this.player;
    this.ui.bag(
      this.life,
      () =>
        `体力 ${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}　やる気 ${Math.floor(p.gauge)}　闘気 ${Math.floor(p.fury)}`,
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

  // --- 姿見 ---
  /** 姿見を出している間の、向きとカメラの控え */
  protected glass: {
    yaw: number;
    t: number;
    dir: number;
    focus: Focus | null;
    view: number;
    at: View;
    near: number;
    mid: number;
  } | null = null;
  protected readonly wardrobe: WearActions = this.createWardrobe();
  private fitT = 0;
  private createWardrobe(): WearActions {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const g = this,
      done = () => {
        g.trial = null;
        g.grown();
        g.save();
      },
      suit = (id: AnyWear) => {
        // 頭と耳の飾りのほかは、モデルの服の上には着られない
        if (id in OUTFITS || !['face', 'ear'].includes(garment(id as never).part)) g.takeBody(false);
      };
    return {
      mirror: (on) => g.mirror(on),
      look: (at) => {
        if (!g.glass) return;
        if (g.glass.at !== at) g.glass.yaw = FACE[at] ?? 0.35;
        g.glass.at = at;
      },
      turn: (k) => {
        if (g.glass) g.glass.yaw -= k * 5;
      },
      fit: (id) => {
        window.clearTimeout(g.fitT);
        if (!id) g.trial = null;
        else {
          const { outfit } = g.life,
            on = { ...g.life.closet.on };
          if (id in OUTFITS) g.trial = { outfit: id as OutfitId, on };
          else {
            const w = id as Exclude<AnyWear, OutfitId>;
            g.trial = { outfit, on: { ...on, [garment(w).part]: w } };
          }
          suit(id);
          // 続けて押したら、最後の1着だけを仕立てる
          g.fitT = window.setTimeout(() => g.glass && g.dress(), 90);
          return;
        }
        g.dress();
      },
      put: (id) => {
        const no = putOn(g.life, id);
        if (no) return no;
        suit(id);
        done();
        audio.sfx('pickup');
        return '';
      },
      buy: (id) => {
        const no = buyWear(g.life, id);
        if (no) return no;
        refill(g.life);
        putOn(g.life, id);
        suit(id);
        done();
        audio.sfx('coin');
        return '';
      },
      strip: () => {
        strip(g.life);
        done();
      },
      get own() {
        return { on: g.style.own, wear: () => g.takeBody(true) };
      },
    };
  }
  /** 美容院。試してから、代金を払って決める */
  private readonly stylist: HairActions = {
    mirror: (on) => this.mirror(on),
    look: () => this.wardrobe.look('hair'),
    turn: (k) => this.wardrobe.turn(k),
    now: () => this.style.hair,
    fit: (id: HairId) => this.takeHair(id),
    pay: (id: HairId) => {
      const no = payHair(this.life, id);
      if (no) return no;
      this.save();
      audio.sfx('coin');
      return '';
    },
  };
  /** 周りを暗くして、自分だけを正面から映す */
  /** 鏡の前では、選んでいる服を見せる */
  protected get cozy() {
    return !this.glass && super.cozy;
  }
  protected get fitting() {
    return !!this.glass;
  }
  private mirror(on: boolean) {
    const w = this.world,
      p = this.player;
    if (on === !!this.glass) return;
    if (on) {
      this.glass = {
        yaw: 0.35,
        t: 0,
        dir: p.dir,
        focus: w.cam.focus,
        view: w.cam.yaw,
        at: 'set',
        near: VIEWS.set[1],
        mid: VIEWS.set[0],
      };
      w.lamp = true;
      p.dropWeapon();
      this.dress();
      w.salon(true, p.x, p.z);
      return;
    }
    const q = this.glass!;
    this.glass = null;
    p.dir = q.dir;
    p.sync(0);
    w.lamp = false;
    w.salon(false);
    w.cam.focus = q.focus;
    if (w.cat.model) w.cat.model.group.visible = !w.cat.away;
    this.dress();
    this.warmCuts();
    w.cam.snap(q.view);
    w.mood();
  }
  /** 姿見の1コマ */
  protected reflect(real: number) {
    const g = this.glass!,
      w = this.world,
      p = this.player,
      dt = Math.min(real, 0.05),
      h = p.model.height;
    g.t += dt;
    // 選んでいる部位へ、なめらかに寄る
    const [mid, near, shift, pan] = VIEWS[g.at],
      ease = 1 - Math.exp(-9 * dt);
    g.mid += (mid - g.mid) * ease;
    g.near += (near - g.near) * ease;
    p.model.pose('stand', g.t, 14);
    p.dir = 0;
    p.sync(dt);
    for (const a of this.story.actors) a.model.group.visible = false;
    if (w.cat.model) w.cat.model.group.visible = false;
    w.cam.focus = {
      x: p.x,
      z: p.z,
      y: p.y + h * g.mid,
      dist: g.near,
      height: p.y + h * g.mid + g.near * 0.06,
      side: 0,
      yaw: g.yaw,
      shift,
      pan,
      hard: true,
    };
    w.cam.update(dt || 1 / 60, p, [], 0);
    w.mood(dt);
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
