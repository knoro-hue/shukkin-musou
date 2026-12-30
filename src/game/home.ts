import type { SlotId } from '../config/room';
import { audio } from '../audio/audio';
import { LIFE } from '../config/life';
import { CAT_HOME, GYM_AT, HOME } from '../config/stages';
import { WORLD } from '../config/world';
import { DRILLS, TRAIN } from '../config/training';
import { TRAITS, type PathId } from '../config/crystal';
import { actsLeft, cook, cuddle, drill, watch, sleepWell, wash } from '../life/training';
import { BATH, CHAIR, DESK, KITCHEN } from '../stage/suite';
import { totalOf } from '../life/total';
import { CARES, CATS, FOODS, type CareId } from '../config/cats';
import { cared, feed, myCat, tend } from '../life/cats';
import {
  dateOf,
  dunning,
  isHoliday,
  nextDay,
  nextOf,
  payday,
  repay,
  settleBill,
  titleOf,
  WEEKS,
  weekOf,
  yearRank,
  yen,
} from '../life/life';
import { lookCode, PAJAMA } from '../config/wear';
import { suitName } from '../render/models';
import { loadLook } from '../render/people';
import * as THREE from 'three';
import { store } from '../save/save';
import { sagaNow } from '../story/saga';
import { COLLECTOR, leaving, MONTHLY } from '../story/script';
import { hm } from './common';
import { WorkFlow } from './work';
import { easeGauge, screenOf, type Room } from '../life/room';
import { BONES } from '../render/motion';
import { BED, BED_X, perch } from '../stage/furniture';
import type { NightActions } from '../ui/ui';
import { Stage } from '../stage/stage';

/** 自宅で見せる動き */
/** 腕立て伏せで床に着く所：かかとの真下からつま先まで、手首から手のひらの面まで（m） */
const PLANK = { toe: 0.17, palm: 0.035 };
type Deed = PathId | 'sleep' | 'shower' | 'cook' | 'tv' | 'cuddle' | CareId;
/** 座るとき：座面の縁から膝の真ん中まで、ももの骨から座面まで */
const SIT = { knee: 0.07, thigh: 0.085 };
/** ソファの、座る所と、座面の高さ・縁 */
/** 猫の世話をする、床の広い所 */
const CARE_AT: [number, number] = [-0.35, 0.3];
const SOFA = { x: HOME.sofa[0], z: HOME.sofa[1], dir: HOME.sofa[2], seat: 0.455, edge: HOME.sofa[0] - 0.14 };
/** 帰宅してから翌朝まで */
export abstract class HomeFlow extends WorkFlow {
  /** 自宅での姿勢 */
  protected homePose = 'sit';

  // --- 一日の終わりと始まり ---
  protected goHome() {
    this.token++;
    const l = this.life;
    if (l.phase !== 'home') {
      l.phase = 'home';
      payday(l);
    }
    this.room();
    this.save();
    this.ui.fresh();
    this.night();
  }

  /** 自宅の部屋。くつろいでいる所へ */
  protected room() {
    const { hp, gauge } = this.player;
    this.evening = !isHoliday(this.life.day);
    this.endCinematic();
    this.setMode('home');
    this.ui.hud(false);
    this.input.setEnabled(false);
    this.loadStage('home');
    this.player.reset(0, 0, hp, gauge);
    this.lounge();
  }
  /** 着替えるのは、浴室を出てから */
  protected get cozy() {
    return this.move?.k !== 'shower' && super.cozy;
  }
  /** モデルの服のままでは湯を浴びられないので、浴室では頭だけを借りる */
  protected get wantsWhole() {
    return this.move?.k !== 'shower' && super.wantsWhole;
  }
  /** ソファに落ち着く。下半分は画面の札なので、部屋は上へ寄せて見せる */
  protected lounge() {
    this.move = null;
    this.dress();
    const p = this.player,
      m = p.model,
      [x, z] = HOME.sofa;
    this.demo = null;
    p.dropWeapon();
    m.group.rotation.x = 0;
    m.shut = false;
    m.group.visible = true;
    this.world.stage.tuck(false);
    this.sitOn(SOFA, 'sit');
    p.stick = { x: 0, y: 0, mag: 0 };
    this.nest(this.life.room);
    if (this.world.stage.steam) this.world.stage.steam.at = null;
    if (this.world.stage.shadow) this.world.stage.shadow.on = false;
    if (this.world.stage.tv) this.world.stage.tv.on = false;
    if (this.world.stage.book) this.world.stage.book.visible = false;
    for (const m of Object.values(this.world.stage.cares ?? {})) m.visible = false;
    this.world.cam.focus = { x: x - 0.55, y: 0.95, z: z - 0.3, dist: 4.4, height: 1.55, yaw: -0.36, shift: 0.13 };
    this.world.cam.snap();
  }

  /** 家具を置き直した部屋を見せる */
  protected look(r: Room) {
    const w = this.world;
    w.stage.dispose();
    w.stage = new Stage(this.def, this.evening, r);
    w.scene.add(w.stage.group);
    this.nest(r);
  }
  /** 選んでいる家具が、画面の上半分の真ん中に来るように写す */
  protected viewSlot(s: SlotId) {
    const back = this.def.zMin,
      [x, y, z, dist, height, yaw] = (
        {
          sofa: [0.4, 0.6, -1.2, 3.5, 1.6, -0.75],
          bed: [BED_X, 0.5, back + 1.1, 3.9, 2.1, -0.35],
          media: [-2.7, 0.95, -1.5, 3.6, 1.4, 1.05],
          corner: [-1.5, 0.85, back + 0.6, 3.3, 1.3, 0.12],
          rug: [-0.4, 0.05, -1.2, 4.2, 2.5, 0.1],
          decor: [BED_X, 1.55, back, 2.5, 1.65, -0.12],
          wall: [0.3, 1.1, back, 5.2, 1.7, -0.1],
          floor: [0.3, 0.2, -1.4, 5.4, 2.5, -0.1],
        } satisfies Record<SlotId, number[]>
      )[s];
    this.world.cam.focus = { x, y, z, dist, height, yaw, shift: 0.25 };
  }
  /** 猫を居間に放す。ソファと、キャットタワーがあればその上にも飛び乗る */
  private nest(r: Room) {
    const up = [CAT_HOME.sofa];
    if (r.corner === 1) {
      const [x, y, z] = perch(this.def.zMin);
      up.push([4, x, y, z, 0.5]);
    }
    this.world.cat.loose(up);
  }

  /** 帰宅後。急な出費の知らせが先に来る */
  protected night() {
    // テストモードでは、鍛錬もシャワーも世話も、何度でもできる
    if (this.testing)
      Object.assign(this.life, {
        acts: 0,
        // 浴びた印だけ残して、パジャマのままにする
        washed: -Math.abs(this.life.washed),
        ate: 0,
        watched: 0,
        lazed: 0,
        fed: 0,
        patted: 0,
        brushed: 0,
        bill: null,
      });
    const l = this.life,
      keep = () => {
        this.grown();
        this.save();
      };
    if (l.bill) {
      audio.sfx('warn');
      this.ui.bill(l, () => {
        const rest = settleBill(l);
        keep();
        audio.sfx(rest ? 'guard' : 'ui');
        this.night();
        if (rest) this.ui.toast(`${yen(rest)}の借金ができた。次の出勤日から取り立てが来る`, 3);
      });
      return;
    }
    this.lounge();
    this.ui.day(this.actions, l, this.world.stats, this.deeds, store.data.settings);
  }
  /** 鍛える・寝る・返済 */
  private get deeds(): NightActions {
    const l = this.life;
    return {
      train: (k) => this.train(k),
      sleep: () => this.sleep(),
      shower: () => this.shower(),
      cook: () => this.cook(),
      watch: () => this.watch(),
      cuddle: () => this.cuddle(),
      repay: () => {
        const n = repay(l);
        if (!n) return false;
        this.grown();
        this.save();
        audio.sfx('clear');
        this.ui.toast(l.debt ? `${yen(n)}返した。残り${yen(l.debt)}` : '借金を完済した！', 2.4);
        return true;
      },
    };
  }

  // --- 鍛える・寝る：動きを見せ、そのまま続けながら、変わった所を重ねて見せる ---
  /** 見せている動き。t は経った秒、end は終えたときにすること。over は、結果を出した後も動きだけ続けている間 */
  private move: {
    k: Deed;
    t: number;
    sec: number;
    over: boolean;
    show: (k: number) => void;
    end: () => void;
  } | null = null;
  /**
   * 椅子に座らせる。人によって脚の長さが違うので、姿勢を取らせてから測り、
   * 膝の裏が座面の前の縁に、ももが座面に乗る所へ体をずらす
   */
  private sitOn(c: { x: number; z: number; dir: number; seat: number; edge: number }, pose: string) {
    const p = this.player,
      m = p.model,
      at = (n: string) => m.bones[BONES.indexOf(n)].getWorldPosition(new THREE.Vector3());
    p.seat(c.x, c.z, c.dir);
    this.homePose = pose;
    m.pose(pose, 0, 999);
    p.sync(1 / 60);
    m.group.updateMatrixWorld(true);
    const [a, b, h] = [at('legL2'), at('legR2'), at('hips')],
      knee = a.add(b).multiplyScalar(0.5),
      ahead = (knee.x - c.x) * Math.sin(c.dir) + (knee.z - c.z) * Math.cos(c.dir),
      push = c.edge + SIT.knee - ahead;
    p.x += Math.sin(c.dir) * push;
    p.z += Math.cos(c.dir) * push;
    p.y = c.seat + SIT.thigh - Math.min(h.y, knee.y);
    p.sync(1 / 60);
  }
  private act(k: Deed, title: string, note: string, sec: number, end: () => void) {
    const p = this.player,
      { cam, cat } = this.world,
      at = (x: number, z: number, dir: number, pose: string, y = 0) => {
        p.seat(x, z, dir);
        p.y = y;
        this.homePose = pose;
        p.sync(0);
      };
    this.homePose = 'stand';
    if (k === 'str' || k === 'vit') {
      const g = GYM_AT[k === 'str' ? 'power' : 'tough'];
      at(g.x, g.z, g.dir, k === 'str' ? 'pushup' : 'jog', k === 'vit' ? 0.11 : 0);
      cam.focus =
        k === 'str'
          ? { x: g.x, y: 0.32, z: g.z + 1.02, dist: 3.15, height: 0.98, yaw: -0.95, shift: 0.06 }
          : { x: g.x, y: 0.85, z: g.z, dist: 3.2, height: 1.5, yaw: -1.75 };
    } else if (k === 'shower') {
      // くもりガラスの奥は、にじんだ本人と湯気を見せる
      const x = this.def.half - BATH.w / 2,
        z = this.def.zMin + BATH.d;
      at(x - 0.27, z - 0.4, 1.35, 'lather');
      cat.stay(x + 0.2, z + 0.8, -2.7);
      if (this.world.stage.steam) this.world.stage.steam.at = { p: [x, 0.5, z - 0.5], w: 1, h: 2.1 };
      if (this.world.stage.shadow) this.world.stage.shadow.on = true;
      cam.focus = { x: x - 0.15, y: 1.12, z: z - 0.1, dist: 3.1, height: 1.5, yaw: -0.32 };
    } else if (k === 'cook') {
      at(KITCHEN.x, KITCHEN.stand, 0, 'cook');
      cat.stay(KITCHEN.x + 1.35, KITCHEN.z + 0.95, -2.4);
      if (this.world.stage.steam)
        this.world.stage.steam.at = { p: [KITCHEN.x, KITCHEN.top + 0.05, KITCHEN.z - 0.02], w: 0.26, h: 0.85 };
      cam.focus = { x: KITCHEN.x, y: 1.12, z: KITCHEN.z - 0.3, dist: 3.5, height: 1.65, yaw: 0.34 };
    } else if (k === 'sleep') {
      // 立ち姿のまま、あおむけに倒す。首の付け根が枕の手前に来るよう、背の高さを測って合わせる
      at(BED_X, 0, 0, 'lie');
      const m = p.model;
      m.pose('lie', 0, 999);
      p.sync(1 / 60);
      m.group.updateMatrixWorld(true);
      const neck = m.bones[BONES.indexOf('head')].getWorldPosition(new THREE.Vector3()).y;
      at(BED_X, this.def.zMin + BED.pillow + 0.07 + neck, 0, 'lie', BED.top + 0.165);
      p.model.shut = true;
      // 膝とつま先が出ないところまで、布団をふくらませる
      m.group.rotation.x = -Math.PI / 2;
      m.group.updateMatrixWorld(true);
      const high = (...names: string[]) =>
        Math.max(...names.map((n) => m.bones[BONES.indexOf(n)].getWorldPosition(new THREE.Vector3()).y)) - BED.top;
      this.world.stage.tuck(
        true,
        Math.min(1.8, Math.max(1, (high('legL2', 'legR2') + 0.12) / 0.27, (high('toeL', 'toeR') + 0.1) / 0.42)),
      );
      cam.focus = { x: BED_X, y: 0.6, z: this.def.zMin + 0.92, dist: 2.75, height: 2.35, yaw: -0.42 };
    } else if (k === 'tv') {
      // ソファの後ろから、画面と座っている人を一緒に写す
      this.sitOn(SOFA, 'sit');
      // 真横に座らせる。尻尾が背もたれに刺さらないよう、少し飼い主のほうを向かせる
      cat.pin('sit', p.x - 0.1, SOFA.seat + 0.02, p.z + 0.4, SOFA.dir - 1.05);
      if (this.world.stage.tv) this.world.stage.tv.on = true;
      cam.focus = { x: -0.66, y: 0.8, z: -1.2, dist: 3.9, height: 1.6, yaw: 0.98, shift: 0.05 };
    } else if (k === 'cuddle') {
      // 掛け布団の上で、猫と同じ枕に頭を並べて眠る
      at(BED_X, 0, 0, 'cuddle');
      const m = p.model;
      m.pose('cuddle', 0, 999);
      p.sync(1 / 60);
      m.group.updateMatrixWorld(true);
      const neck = m.bones[BONES.indexOf('head')].getWorldPosition(new THREE.Vector3()).y,
        head = this.def.zMin + BED.pillow + 0.07;
      at(BED_X + 0.14, head + neck, 0, 'cuddle', BED.top + 0.22);
      m.shut = true;
      cat.pin('sleep', BED_X - 0.11, BED.top + 0.1, head + 0.42, 2.95);
      cam.focus = { x: BED_X + 0.06, y: 0.62, z: head + 0.5, dist: 2.1, height: 2.2, yaw: -0.25, shift: 0.05 };
    } else if (k === 'feed') {
      // ソファから見守る前で、皿に顔を寄せる
      this.sitOn(SOFA, 'sit');
      const [x, z] = CARE_AT;
      cat.pin('eat', x, 0, z, 0.5);
      const bowl = this.world.stage.cares?.bowl;
      if (bowl) {
        bowl.visible = true;
        bowl.position.set(x + Math.sin(0.5) * 0.36, 0, z + Math.cos(0.5) * 0.36);
      }
      cam.focus = { x: x + 0.12, y: 0.24, z: z + 0.1, dist: 1.9, height: 0.8, yaw: 0.75 };
    } else if (k === 'play') {
      const [x, z] = CARE_AT;
      at(x + 0.55, z - 0.35, -0.95, 'cook');
      cat.pin('stand', x - 0.35, 0, z + 0.25, 2);
      cam.focus = { x: x - 0.12, y: 0.66, z, dist: 3, height: 1.1, yaw: 0.35 };
    } else if (k === 'brush') {
      // ひざの上に乗せて、背中をとかす
      this.sitOn(SOFA, 'sitRead');
      cat.pin('sleep', p.x - 0.32, SOFA.seat + 0.15, p.z + 0.05, 0.1);
      cam.focus = { x: p.x - 0.25, y: 0.72, z: p.z, dist: 1.9, height: 1.15, yaw: -0.85 };
    } else if (k === 'dex') {
      this.sitOn(DESK, 'sitWork');
      cat.stay(DESK.x + 0.95, DESK.z + 0.75, -0.6);
      cam.focus = { x: DESK.x, y: 0.92, z: DESK.z + 0.2, dist: 2.9, height: 1.5, yaw: 0.42 };
    } else if (k === 'int') {
      this.sitOn(CHAIR, 'sitRead');
      cat.stay(CHAIR.x + 0.95, CHAIR.z + 0.5, -0.9);
      cam.focus = { x: CHAIR.x + 0.1, y: 0.82, z: CHAIR.z, dist: 2.8, height: 1.35, yaw: 0.25 };
    } else {
      const [x, z] = HOME.floor;
      at(x, z, 0.35, 'cheer');
      cat.stay(x + 0.75, z + 0.25, 0.2);
      cam.focus = { x, y: 0.92, z, dist: 3.2, height: 1.4, yaw: 0.1 };
    }
    cam.snap();
    const done = () => {
      if (!this.move || this.move.over) return;
      this.move.over = true;
      end();
    };
    this.move = { k, t: 0, sec, over: false, end: done, show: this.ui.acting(title, note, done) };
  }
  private train(k: PathId) {
    const l = this.life,
      toil = this.toilOf(),
      kit = this.kit,
      was = totalOf(l, kit),
      d = DRILLS[k];
    audio.sfx('swing');
    this.act(k, d.name, `${TRAITS[k].name}を鍛えている……`, TRAIN.sec, () => {
      const got = drill(l, k);
      this.grown();
      this.save();
      if (!got) {
        this.night();
        return;
      }
      audio.sfx('perfect');
      const left = actsLeft(l);
      this.ui.grown(
        l,
        d.name,
        `<b class="rk">${TRAITS[k].name}が${got}上がった</b>　${d.done[Math.floor(Math.random() * d.done.length)]}`,
        was,
        [toil()],
        [
          {
            text: 'もどる',
            note: left ? `あと${left}回鍛えられる` : '今日の鍛錬は終わり',
            go: () => this.night(),
          },
          ...(left && l.body[k] < TRAIN.max ? [{ text: `もう一度${d.name}`, go: () => this.train(k) }] : []),
        ],
      );
    });
  }
  /** 疲労度の、いまと後 */
  private toilOf() {
    const was = `${this.life.tired}%`;
    return () => ({ name: '疲労度', was, now: `${this.life.tired}%` });
  }
  /** 体力とやる気の、いまの数 */
  private vigor() {
    const p = this.player;
    return [`${Math.ceil(p.hp)}`, `${Math.floor(p.gauge)}`];
  }
  private shower() {
    const l = this.life,
      toil = this.toilOf(),
      was = totalOf(l, this.kit),
      a = this.vigor();
    if (l.washed === l.day) {
      this.ui.toast('今日はもう浴びた', 1.6);
      return;
    }
    // 浴びている間に、パジャマの素材を届けておく
    void loadLook(suitName(this.kit.cut, lookCode(PAJAMA.outfit, PAJAMA.on))).catch(() => {});
    this.act('shower', 'シャワー', 'さっぱりしている……', TRAIN.sec, () => {
      wash(l);
      this.grown();
      this.player.addGauge(TRAIN.shower.zeal);
      this.save();
      audio.sfx('clear');
      this.ui.grown(
        l,
        'さっぱりした',
        `<b class="rk">今日の鍛錬は、1回ごとに${TRAIN.shower.gain}多く上がる</b>`,
        was,
        [{ name: 'やる気', was: a[1], now: this.vigor()[1] }, toil()],
        [{ text: 'もどる', go: () => this.night() }],
      );
    });
    this.dress();
  }
  private cook() {
    const l = this.life,
      toil = this.toilOf(),
      p = this.player,
      was = totalOf(l, this.kit),
      a = this.vigor(),
      left = actsLeft(l);
    if (l.ate === l.day || l.money < TRAIN.meal.yen) {
      this.ui.toast(l.ate === l.day ? '今日はもう食べた' : 'お金が足りない', 1.6);
      return;
    }
    this.act('cook', '料理', 'いい匂いがしてきた……', TRAIN.sec, () => {
      cook(l);
      this.grown();
      p.heal(p.maxHp * TRAIN.meal.heal);
      this.save();
      audio.sfx('clear');
      this.ui.grown(
        l,
        'ごちそうさま',
        `<b class="rk">元気が出て、今日はあと${actsLeft(l)}回鍛えられる</b>`,
        was,
        [
          { name: 'いまのHP', was: a[0], now: this.vigor()[0] },
          { name: '鍛錬の残り', was: `${left}回`, now: `${actsLeft(l)}回` },
          toil(),
        ],
        [{ text: 'もどる', go: () => this.night() }],
      );
    });
  }
  private watch() {
    const l = this.life,
      toil = this.toilOf(),
      was = totalOf(l, this.kit),
      a = this.vigor(),
      music = !screenOf(l.room);
    if (l.watched === l.day) return;
    this.act(
      'tv',
      music ? 'レコード' : 'テレビ',
      music ? '針の音に、耳をすませている……' : '旅番組を、ぼんやり眺めている……',
      TRAIN.sec,
      () => {
        watch(l);
        this.grown();
        this.player.addGauge(TRAIN.tv.zeal);
        this.save();
        audio.sfx('clear');
        this.ui.grown(
          l,
          music ? 'いい曲だった' : '面白かった',
          '頭が、からっぽになった',
          was,
          [{ name: 'やる気', was: a[1], now: this.vigor()[1] }, toil()],
          [{ text: 'もどる', go: () => this.night() }],
        );
      },
    );
  }
  private cuddle() {
    const l = this.life,
      s = myCat(l),
      toil = this.toilOf(),
      was = totalOf(l, this.kit),
      bond = s.bond;
    if (l.lazed === l.day) return;
    audio.sfx('meow');
    this.act('cuddle', '猫とゴロゴロ', `${CATS[l.cat].name}と、うとうとしている……`, TRAIN.sec, () => {
      cuddle(l);
      this.grown();
      this.save();
      audio.sfx('clear');
      this.ui.grown(
        l,
        'よく眠れた',
        `${CATS[l.cat].name}は、もう起きる気がない`,
        was,
        [{ name: 'なつき度', was: `${bond}`, now: `${s.bond}` }, toil()],
        [{ text: 'もどる', go: () => this.night() }],
      );
    });
  }
  /** 猫の世話。動きを見せてから、育ち具合を見せる。できなければ理由を返す */
  protected tend(k: CareId, i = 0): string {
    const l = this.life,
      s = myCat(l),
      name = CATS[l.cat].name,
      [title, note, said] = {
        feed: [FOODS[i].name, `${name}が食べている……`, `${name}は、皿までなめた`] as const,
        play: [CARES.play.name, `${name}がじゃれている……`, `${name}は、満足そうだ`] as const,
        brush: [CARES.brush.name, `${name}がのどを鳴らしている……`, `${name}の毛が、つやつやになった`] as const,
      }[k];
    if (cared(l, k)) return k === 'feed' ? 'もうおなかいっぱい。また今度' : 'もう、そっとしておこう';
    if (k === 'feed' && l.money < FOODS[i].cost) return 'お金が足りない';
    audio.sfx('meow');
    this.act(k, title, note, TRAIN.sec, () => {
      const was = { ...s };
      if (k === 'feed') feed(l, i);
      else tend(l, k);
      this.grown();
      this.save();
      audio.sfx(s.lv > was.lv ? 'clear' : 'perfect');
      this.ui.catGrown(l, title, said, was, () => this.night());
    });
    return '';
  }
  private sleep() {
    const l = this.life,
      toil = this.toilOf(),
      p = this.player,
      was = totalOf(l, this.kit),
      a = this.vigor();
    audio.sfx('heal');
    this.act('sleep', 'おやすみ', '体を休めている……', TRAIN.sec, () => {
      const up = sleepWell(l);
      this.grown();
      p.heal(1e6);
      p.addGauge(TRAIN.sleepZeal + easeGauge(l.room));
      this.save();
      this.ui.fade(false);
      const b = this.vigor(),
        // 起き上がってから、次の日へ
        leave = (near: boolean) => {
          this.lounge();
          this.morning(near);
        },
        off = isHoliday(l.day),
        next = dateOf(nextOf(l.day)).text;
      audio.sfx('clear');
      this.ui.grown(
        l,
        'よく眠れた',
        up
          ? `<b class="rk">鍛錬をやり切って眠り、体力が${up}上がった</b>`
          : l.body.vit >= TRAIN.max
            ? '体が軽い'
            : '鍛錬を全部こなしてから寝ると、体力も上がる',
        was,
        [{ name: 'いまのHP', was: a[0], now: b[0] }, { name: 'やる気', was: a[1], now: b[1] }, toil()],
        this.testing
          ? [{ text: off ? '平日の夜へ' : '休日の昼へ', go: () => leave(false) }]
          : off
            ? [
                { text: '出勤する', note: `${next}　駅から歩く`, go: () => leave(false) },
                { text: '会社の前から', note: '早送り', go: () => leave(true) },
              ]
            : [{ text: '休日へ', note: `${next}　もう一度鍛えられる`, go: () => leave(false) }],
      );
    });
  }
  /** 動きの1コマ：体を寝かせ、足音を鳴らし、時間が来たら結果へ */
  protected homeTick(real: number) {
    const d = this.move;
    if (!d) return;
    const was = d.t;
    d.t += real;
    // 結果を出した後は、音を止めて動きだけを続ける
    const loud = !d.over;
    if (loud) d.show(d.t / d.sec);
    this.player.model.group.visible = d.k !== 'shower';
    if (loud && (d.k === 'shower' || d.k === 'cook') && Math.floor(d.t * 5) !== Math.floor(was * 5))
      audio.sfx(d.k === 'shower' ? 'rain' : 'sizzle');
    if (loud && d.k === 'vit' && Math.floor(d.t * 2.9) !== Math.floor(was * 2.9)) audio.sfx('push');
    if (loud && d.k === 'int' && Math.floor(d.t / 1.1) !== Math.floor(was / 1.1)) audio.sfx('paper');
    if (loud && d.k === 'sleep' && d.t > d.sec - 1 && was <= d.sec - 1) this.ui.fade(true, '……');
    const { book } = this.world.stage,
      m = this.player.model;
    // 立ち姿を、あおむけに倒す
    if (d.k === 'sleep') m.group.rotation.x = -Math.PI / 2;
    if (d.k === 'str') this.plank();
    // 猫のほうへ少し体を向け、寝息に合わせてゆっくり揺れる
    if (d.k === 'cuddle') {
      m.group.rotation.set(-Math.PI / 2, -0.34 + Math.sin(d.t * 1.3) * 0.03, 0);
      if (loud && Math.floor(d.t / 1.4) !== Math.floor(was / 1.4)) {
        const { cat, events } = this.world;
        events.popup(Math.floor(d.t / 1.4) % 2 ? 'すやすや' : 'ゴロゴロ', cat.x, 1.25, cat.z, 'say');
      }
    }
    if (d.k === 'int') {
      m.group.updateMatrixWorld(true);
      const [a, b] = ['handL', 'handR'].map((n) => m.bones[BONES.indexOf(n)].getWorldPosition(new THREE.Vector3())),
        mid = a.add(b).multiplyScalar(0.5);
      if (book) {
        book.visible = true;
        book.position.copy(mid);
        book.rotation.set(0.85, this.player.dir, 0, 'YXZ');
      }
    }
    this.careTick(d.k, d.t, was, loud);
    if (loud && d.t >= d.sec) d.end();
  }
  /** 世話の1コマ：じゃらしの先を追って跳ぶ、背中をとかす */
  private careTick(k: Deed, t: number, was: number, loud: boolean) {
    const T = this.world.stage.cares,
      m = this.player.model,
      { cat, events } = this.world,
      beat = (n: number) => loud && Math.floor(t * n) !== Math.floor(was * n);
    if (!T || (k !== 'feed' && k !== 'play' && k !== 'brush')) return;
    if (k === 'feed') {
      if (beat(2.6)) audio.sfx('paper');
      return;
    }
    m.group.updateMatrixWorld(true);
    const hand = m.bones[BONES.indexOf('handR')].getWorldPosition(new THREE.Vector3());
    if (k === 'play') {
      const [x, z] = CARE_AT,
        // 先は左右に振れ、ときどき高く上がる。猫はそのたびに跳びつく
        a = t * 3.4,
        up = Math.max(0, Math.sin(t * 2.6)) ** 2,
        tip = new THREE.Vector3(x - 0.18 + Math.sin(a) * 0.2, 0.26 + up * 0.5, z + 0.14 + Math.cos(a * 0.7) * 0.12),
        d = tip.clone().sub(hand),
        cx = x - 0.4 + Math.sin(a) * 0.12,
        cz = z + 0.3;
      T.rod.visible = T.tip.visible = true;
      T.rod.position.copy(hand);
      T.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      T.rod.scale.set(1, d.length(), 1);
      T.tip.position.copy(tip);
      cat.pin(up > 0.25 ? 'leap' : 'swipe', cx, up * 0.32, cz, Math.atan2(tip.x - cx, tip.z - cz));
      if (loud && up > 0.25 && Math.max(0, Math.sin(was * 2.6)) ** 2 <= 0.25) audio.sfx('push');
      return;
    }
    // 背中に沿って、頭のほうから尻尾のほうへ
    const s = (t * 0.9) % 1;
    T.brush.visible = true;
    T.brush.position.set(cat.x, cat.body.y + 0.27, cat.z + 0.16 - s * 0.34);
    if (beat(0.9)) {
      audio.sfx('swing');
      events.popup('ゴロゴロ', cat.x, 1.05, cat.z, 'say');
    }
  }
  /** 腕立て伏せの体の置き方 */
  private plank() {
    const m = this.player.model,
      g = m.group;
    // 立った姿のまま手の場所を測り、つま先と手のひらの両方が床に着く角度まで、うつぶせに倒す
    g.rotation.set(0, 0, 0);
    g.position.set(this.player.x, 0, this.player.z);
    g.updateMatrixWorld(true);
    const at = (n: string) => m.bones[BONES.indexOf(n)].getWorldPosition(new THREE.Vector3()),
      hand = at('handL').add(at('handR')).multiplyScalar(0.5),
      z = hand.z - this.player.z + PLANK.palm - PLANK.toe,
      a = Math.atan2(hand.y, z);
    g.rotation.x = a;
    g.position.y = PLANK.toe * Math.sin(a) + 0.014;
    g.updateMatrixWorld(true);
  }

  /** 寝て次へ。near なら会社の前から */
  protected morning(near: boolean) {
    const l = this.life;
    if (l.phase !== 'home') return;
    if (this.testing) {
      // 休日の昼と、平日の夜を行き来する
      l.day = isHoliday(l.day) ? 8 : 6;
      this.ui.closeSheet();
      this.goHome();
      return;
    }
    if (!nextDay(l)) {
      this.yearEnd();
      return;
    }
    if (isHoliday(l.day)) {
      this.clock = LIFE.holidayMin;
      this.job = null;
      this.used = [];
      this.grown();
      this.ui.closeSheet();
      this.goHome();
      this.ui.toast(`${dateOf(l.day).text}　会社は休み`, 2.2);
      return;
    }
    this.token++;
    this.grown();
    this.evening = false;
    this.clock = LIFE.startMin + (near ? 18 : 0);
    this.job = null;
    this.used = [];
    this.ui.closeSheet();
    this.endCinematic();
    this.loadStage('akiba');
    this.enter(near ? [-132.5, -108, 0.75] : this.spawn('akiba'), this.player.maxHp, this.player.gauge);
    this.begin();
    {
      const a = this.story.actor(COLLECTOR),
        p = this.player;
      if (a && near)
        this.story.place(a, p.x + Math.sin(p.dir) * 5, p.z + Math.cos(p.dir) * 5, p.dir + Math.PI, a.def.pose);
    }
    this.save();
    const d = dateOf(l.day);
    this.ui.toast(
      `${d.text}　第${weekOf(l.day)}週 / ${WEEKS}週${d.date <= 7 ? `　${MONTHLY[d.month]}` : dunning(l) ? '　取り立てが来ている……' : ''}`,
      2.8,
    );
  }

  protected onDoor() {
    const l = this.life,
      t = this.def.theme;
    if (t === 'akiba') {
      if (this.evening) this.goHome();
      else
        this.travel('office', '▲ 18F', `${WORLD.company}　${hm(this.clock)}`, () => {
          l.phase = 'desk';
        });
    } else if (t === 'office') {
      if (l.day >= LIFE.days) {
        this.travel('top', '▲ 最上階', '……ボタンは押していない');
        return;
      }
      // 帰り道で本筋が進む日は、寄り道なしの帰宅を選べない
      if (sagaNow(l)?.stage === 'akiba') {
        this.travel('akiba', '▼ 3F', '退 勤');
        return;
      }
      this.say(leaving, null, (a) => {
        if (a.home) this.goHome();
        else this.travel('akiba', '▼ 3F', '退 勤');
      });
    }
  }

  /** 365日の総決算 */
  protected yearEnd() {
    const l = this.life;
    this.setMode('result');
    this.input.setEnabled(false);
    store.clearRun();
    this.ui.toast('', 0.01);
    this.ui.result(this.actions, this.world.stats, l, yearRank(l), titleOf(l.rating));
  }
}
