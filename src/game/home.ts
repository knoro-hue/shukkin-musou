import { GATE } from '../config/street';
import type { SlotId } from '../config/room';
import { audio } from '../audio/audio';
import { MEW } from '../config/voice';
import { LIFE } from '../config/life';
import { CAT_HOME, GYM_AT, HOME } from '../config/stages';
import { WORLD } from '../config/world';
import { DRILLS, TRAIN } from '../config/training';
import { TRAITS, type PathId } from '../config/crystal';
import { actsLeft, FULL, restsLeft, cook, cuddle, drill, watch, sleepWell, wash } from '../life/training';
import { BATH, BITES, CHAIR, DESK, KITCHEN, PAN_GRIP, PAN_YAW } from '../stage/suite';
import { totalOf } from '../life/total';
import { CARES, CATS, FOODS, type CareId } from '../config/cats';
import { cared, caresLeft, feed, myCat, tend } from '../life/cats';
import {
  dateOf,
  dunning,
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
import { AVATAR } from '../render/vrm';
import { lookCode, PAJAMA } from '../config/wear';
import { suitName } from '../render/models';
import { loadLook } from '../render/people';
import * as THREE from 'three';
import { store } from '../save/save';
import { sagaNow } from '../story/saga';
import { COLLECTOR, leaving, MONTHLY } from '../story/script';
import { hm } from './common';
import { coachOf } from '../life/coach';
import { WorkFlow } from './work';
import { easeFury, screenOf, type Room } from '../life/room';
import { BONES } from '../render/motion';
import { MIRROR } from '../stage/glass';
import { BED, BED_X, perch } from '../stage/furniture';
import type { NightActions } from '../ui/ui';
import { Stage } from '../stage/stage';

/** 自宅で見せる動き */
/** 腕立て伏せで床に着く所：かかとの真下からつま先まで、手首から手のひらの面まで（m） */
const PLANK = { toe: 0.17, palm: 0.035 };
type Deed = PathId | 'sleep' | 'shower' | 'cook' | 'tv' | 'cuddle' | 'groom' | CareId;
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
    const { hp } = this.player;
    this.evening = true;
    this.endCinematic();
    this.setMode('home');
    this.ui.hud(false);
    this.input.setEnabled(false);
    this.loadStage('home');
    this.player.reset(0, 0, hp);
    this.lounge();
  }
  /** 着替えるのは、浴室を出てから */
  protected get cozy() {
    return this.move?.k !== 'shower' && this.move?.k !== 'groom' && super.cozy;
  }
  /** ソファに落ち着く。下半分は画面の札なので、部屋は上へ寄せて見せる */
  protected lounge() {
    this.move = null;
    this.dress();
    const p = this.player,
      m = p.model,
      [x, z] = HOME.sofa;
    audio.readyFlow();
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
    if (this.world.stage.glass) this.world.stage.glass.visible = false;
    for (const m of Object.values(this.world.stage.cares ?? {})) m.visible = false;
    this.tidyUp();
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
    this.homePose = pose;
    // ももが座面に載る高さへ体を下げ、足裏は床に残す。膝の位置が変わるので、測り直して詰める
    for (let i = 0; i < 4; i++) {
      if (!i) p.seat(c.x, c.z, c.dir);
      m.pose(pose, 0, 999);
      p.sync(1 / 60);
      m.group.updateMatrixWorld(true);
      const [a, b, h] = [at('legL2'), at('legR2'), at('hips')],
        knee = a.add(b).multiplyScalar(0.5),
        ahead = (knee.x - c.x) * Math.sin(c.dir) + (knee.z - c.z) * Math.cos(c.dir),
        push = c.edge + SIT.knee - ahead;
      p.x += Math.sin(c.dir) * push;
      p.z += Math.cos(c.dir) * push;
      p.y += c.seat + SIT.thigh - h.y;
      p.floor = Math.max(0, -p.y);
    }
    p.sync(1 / 60);
    AVATAR.body?.calm();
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
    this.tidyUp();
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
      p.model.grasp = 'fist';
      cat.stay(KITCHEN.x + 1.35, KITCHEN.z + 0.95, -2.4);
      if (this.world.stage.steam)
        this.world.stage.steam.at = { p: [KITCHEN.x, KITCHEN.top + 0.05, KITCHEN.z - 0.02], w: 0.26, h: 0.85 };
      cam.focus = { x: KITCHEN.x, y: 1.13, z: KITCHEN.z - 0.35, dist: 2.35, height: 1.72, yaw: 0.5 };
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
      at(x + 0.55, z - 0.35, -0.95, 'wand');
      p.model.grasp = 'fist';
      cat.pin('stand', x - 0.35, 0, z + 0.25, 2);
      cam.focus = { x: x - 0.12, y: 0.66, z, dist: 3, height: 1.1, yaw: 0.35 };
    } else if (k === 'brush') {
      // ひざの上に乗せて、背中をとかす
      this.sitOn(SOFA, 'sitBrush');
      p.model.grasp = 'fist';
      cat.pin('sleep', p.x - 0.32, SOFA.seat + 0.15, p.z + 0.05, 0.1);
      cam.focus = { x: p.x - 0.25, y: 0.72, z: p.z, dist: 1.9, height: 1.15, yaw: -0.85 };
    } else if (k === 'dex') {
      this.sitOn(DESK, 'craft');
      cat.stay(DESK.x + 1.0, DESK.z + 0.2, -0.6);
      cam.focus = { x: DESK.x, y: 0.92, z: DESK.z + 0.2, dist: 2.3, height: 1.4, yaw: -0.5 };
    } else if (k === 'int') {
      this.sitOn(CHAIR, 'sitRead');
      cat.stay(CHAIR.x - 0.75, CHAIR.z + 0.55, 0.9);
      cam.focus = { x: CHAIR.x + 0.1, y: 0.82, z: CHAIR.z, dist: 2.5, height: 1.4, yaw: 0.98 };
    } else {
      const [x, z] = HOME.floor;
      at(x, z, 0.1, 'dance');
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
  /** 体力とリミットの、いまの数 */
  private vigor() {
    const p = this.player;
    return [`${Math.ceil(p.hp)}`, `${Math.floor(p.fury)}`];
  }
  /** 今日のリフレッシュを使い切っていれば、断って true */
  private tiredOut() {
    if (restsLeft(this.life)) return false;
    this.ui.toast(FULL, 1.6);
    return true;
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
    if (this.tiredOut()) return;
    // 浴びている間に、パジャマの素材を届けておく
    if (!this.wantsWhole)
      void loadLook(suitName(this.kit.cut, lookCode(PAJAMA[this.kit.cut].outfit, PAJAMA[this.kit.cut].on))).catch(
        () => {},
      );
    this.act('shower', 'シャワー', 'さっぱりしている……', TRAIN.sec, () => {
      wash(l);
      this.grown();
      this.player.addFury(TRAIN.shower.fury);
      this.save();
      audio.sfx('clear');
      this.ui.grown(
        l,
        'さっぱりした',
        `<b class="rk">今晩の鍛錬は、1回ごとに${TRAIN.shower.gain}多く上がる</b>`,
        was,
        [{ name: 'リミット', was: a[1], now: this.vigor()[1] }, toil()],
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
      a = this.vigor();
    if (l.ate === l.day || l.money < TRAIN.meal.yen) {
      this.ui.toast(l.ate === l.day ? '今日はもう食べた' : 'お金が足りない', 1.6);
      return;
    }
    if (this.tiredOut()) return;
    this.act('cook', '料理', 'いい匂いがしてきた……', TRAIN.sec, () => {
      cook(l);
      this.grown();
      p.heal(p.maxHp * TRAIN.meal.heal);
      this.save();
      audio.sfx('clear');
      this.ui.grown(
        l,
        'ごちそうさま',
        '<b class="rk">元気が出た</b>',
        was,
        [{ name: 'いまのHP', was: a[0], now: this.vigor()[0] }, toil()],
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
    if (l.watched === l.day || this.tiredOut()) return;
    this.act(
      'tv',
      music ? 'レコード' : 'テレビ',
      music ? '針の音に、耳をすませている……' : '旅番組を、ぼんやり眺めている……',
      TRAIN.sec,
      () => {
        watch(l);
        this.grown();
        this.player.addFury(TRAIN.tv.fury);
        this.save();
        audio.sfx('clear');
        this.ui.grown(
          l,
          music ? 'いい曲だった' : '面白かった',
          '頭が、からっぽになった',
          was,
          [{ name: 'リミット', was: a[1], now: this.vigor()[1] }, toil()],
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
    if (l.lazed === l.day || this.tiredOut()) return;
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
    if (!caresLeft(l)) return cared(l, 'feed') ? 'もうおなかいっぱい。また明日' : '今日はもう、そっとしておこう';
    if (k === 'feed' && l.money < FOODS[i].cost) return 'お金が足りない';
    // 置いた皿に、ひと鳴き。声が無いときだけ、合成の音にする
    if (k !== 'feed') audio.sfx('meow');
    else if (!audio.say(MEW, 'tip-meow')) audio.sfx('meow');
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
  /** 朝の身支度。スーツに着替えて、姿見の前に立つ。会社への行き方は、ここで選ぶ */
  private groom() {
    const p = this.player,
      w = this.world,
      [x, z, dir] = MIRROR.stand;
    // 窓の外を、朝の空に替える
    this.evening = false;
    this.look(this.life.room);
    this.move = { k: 'groom', t: 0, sec: 1, over: true, end: () => {}, show: () => {} };
    p.model.group.rotation.x = 0;
    p.model.shut = false;
    p.seat(x, z, dir);
    p.y = 0;
    this.homePose = 'stand';
    this.dress();
    p.sync(0);
    if (w.stage.glass) w.stage.glass.visible = true;
    w.cat.stay(x + 1.1, z - 0.55, 0.5);
    w.cam.focus = { x: -0.2, y: 0.98, z: 0.18, dist: 3.2, height: 1.4, yaw: 0.47 };
    w.cam.snap();
  }
  private sleep() {
    const l = this.life,
      toil = this.toilOf(),
      p = this.player,
      was = totalOf(l, this.kit),
      a = this.vigor();
    audio.sfx('heal');
    this.act('sleep', 'おやすみ', '週末も、ゆっくり体を休めている……', TRAIN.sec, () => {
      const up = sleepWell(l);
      this.grown();
      p.heal(1e6);
      p.addFury(TRAIN.sleepFury + easeFury(l.room));
      this.save();
      this.groom();
      this.ui.fade(false);
      const b = this.vigor(),
        // 姿見をしまってから、次の日へ
        leave = (near: boolean) => {
          this.lounge();
          this.morning(near);
        },
        next = dateOf(nextOf(l.day)).text;
      audio.sfx('clear');
      this.ui.grown(
        l,
        `${next}の朝`,
        up
          ? `<b class="rk">鍛錬をやり切って眠り、体力が${up}上がった</b>`
          : l.body.vit >= TRAIN.max
            ? '週末が過ぎた。体が軽い'
            : '週末が過ぎた。鍛錬を全部こなしてから寝ると、体力も上がる',
        was,
        [{ name: 'いまのHP', was: a[0], now: b[0] }, { name: 'リミット', was: a[1], now: b[1] }, toil()],
        this.testing
          ? [{ text: '次の夜へ', go: () => leave(false) }]
          : [
              { text: '駅から歩く', note: '敵に必ず出会う。お金とカケラが手に入る', go: () => leave(false) },
              { text: '会社へ直接', note: '戦わずに、18階の席へ', go: () => leave(true) },
            ],
      );
    });
  }
  /** 動きの1コマ：体を寝かせ、足音を鳴らし、時間が来たら結果へ */
  protected homeTick(real: number) {
    const d = this.move;
    audio.flow(d && !d.over ? (d.k === 'shower' ? 'shower' : d.k === 'cook' ? 'sizzle' : null) : null);
    if (!d) return;
    const was = d.t;
    d.t += real;
    // 結果を出した後は、音を止めて動きだけを続ける
    const loud = !d.over;
    if (loud) d.show(d.t / d.sec);
    this.player.model.group.visible = d.k !== 'shower';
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
    if (d.k === 'int' && book) {
      // 両の手のひらの間に、紙の面を顔へ向けて置く
      m.group.updateMatrixWorld(true);
      book.visible = true;
      book.position.copy(m.palmAt(0, new THREE.Vector3())).add(m.palmAt(1, new THREE.Vector3())).multiplyScalar(0.5);
      book.rotation.set(-0.88, this.player.dir, 0, 'YXZ');
      book.translateZ(0.03);
      book.translateY(-0.012);
    }
    if (d.k === 'cook') this.fry(d.t, was, loud);
    if (d.k === 'dex') this.build(d.t);
    if (d.k === 'luck') this.player.dir = 0.1 + Math.sin(d.t * 1.365) * 0.5;
    this.careTick(d.k, d.t, was, loud);
    if (loud && d.t >= d.sec) d.end();
  }
  /** 道具を元の場所へ戻し、手を離す */
  private tidyUp() {
    const T = this.world.stage.tools;
    for (const c of this.player.model.carry) c.k = 0;
    this.player.model.grasp = 'open';
    this.reachK = 0;
    if (!T) return;
    T.food.visible = T.spatula.visible = T.part.visible = false;
    T.pan.position.set(KITCHEN.x, KITCHEN.top + 0.012, KITCHEN.z - 0.02);
    T.pan.rotation.set(0, PAN_YAW, 0);
  }
  /** 手が柄に届かない分（m） */ private reachK = 0;
  /** 料理の1コマ：へらで混ぜ、ときどきフライパンをあおって具を返す。両手は道具の握る所へ運ぶ */
  private fry(t: number, was: number, loud: boolean) {
    const T = this.world.stage.tools,
      { carry } = this.player.model;
    if (!T) return;
    const LOOP = 2.3,
      STIR = 1.35,
      k = Math.max(0, ((t % LOOP) - STIR) / (LOOP - STIR)),
      // あおる間：手前へ引いて先を上げ、前へ押し出して受ける
      heave = Math.sin(Math.min(1, k * 1.5) * Math.PI),
      pan = T.pan;
    pan.position.set(
      KITCHEN.x,
      KITCHEN.top + 0.012 + heave * 0.07,
      KITCHEN.z - 0.02 - Math.sin(k * Math.PI * 2) * 0.05,
    );
    pan.rotation.set(-heave * 0.24, PAN_YAW, 0, 'YXZ');
    // 腕の長さは人によって違う。前のコマで手が届かなかった分だけ、フライパンを手前へ寄せ、柄を起こす
    const m = this.player.model,
      miss = this.reachK;
    pan.position.z -= miss * 0.75;
    pan.rotation.x += miss * 1.6;
    pan.updateMatrixWorld(true);
    // 握った指の中に柄が通るよう、手のひらを柄の少し先・少し下へ
    pan.localToWorld(carry[0].to.set(PAN_GRIP[0], PAN_GRIP[1] - 0.065, PAN_GRIP[2] + 0.03));
    if (carry[0].k) {
      const far = m.palmAt(0, new THREE.Vector3()).distanceTo(carry[0].to);
      this.reachK = Math.min(0.2, Math.max(0, miss + (far - 0.03) * 0.12));
    }
    carry[0].k = 1;
    // 具。混ぜる間は底で散らばり、あおると弧を描いて裏返る
    const o = new THREE.Object3D();
    for (let i = 0; i < BITES; i++) {
      const a = i * 2.4 + (k ? STIR : t % LOOP) * 1.6 + Math.floor(t / LOOP),
        r = 0.03 + 0.078 * Math.sqrt((i + 0.5) / BITES),
        f = Math.max(0, Math.min(1, (k - 0.12 - (i % 5) * 0.03) / 0.62)),
        up = 4 * f * (1 - f) * (0.15 + (i % 4) * 0.03);
      o.position.set(Math.cos(a) * r, 0.02 + (i % 3) * 0.008, Math.sin(a) * r);
      pan.localToWorld(o.position);
      o.position.y += up;
      o.rotation.set(f * Math.PI * 2, a, f * 3);
      o.updateMatrix();
      T.food.setMatrixAt(i, o.matrix);
    }
    T.food.instanceMatrix.needsUpdate = true;
    T.food.visible = T.spatula.visible = true;
    // へら。あおる間は、フライパンの外へ上げて待つ
    const w = t * 5.2,
      lift = Math.min(1, k * 6) * Math.min(1, (1 - k) * 6),
      tip = new THREE.Vector3(
        KITCHEN.x - 0.02 + Math.cos(w) * 0.05 - lift * 0.15,
        KITCHEN.top + 0.045 + lift * 0.06,
        KITCHEN.z - 0.04 + Math.sin(w) * 0.05 - lift * 0.12,
      ),
      hand = carry[1].to.set(tip.x - 0.13, tip.y + 0.2, tip.z - 0.17);
    carry[1].k = 1;
    if (t > 0.1) m.palmAt(1, T.spatula.position);
    else T.spatula.position.copy(hand);
    T.spatula.position.x += 0.012;
    T.spatula.position.z += 0.012;
    T.spatula.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tip.sub(T.spatula.position).normalize());
    if (loud && k > 0.15 && Math.max(0, ((was % LOOP) - STIR) / (LOOP - STIR)) <= 0.15) audio.sfx('push');
  }
  /** 模型作りの1コマ：皿の部品をつまみ、塔の上へ運んでのせる */
  private build(t: number) {
    const T = this.world.stage.tools,
      { carry } = this.player.model;
    if (!T) return;
    const k = (t % 2.6) / 2.6,
      ease = (x: number) => {
        const q = Math.max(0, Math.min(1, x));
        return q * q * (3 - 2 * q);
      },
      // 皿でつまむ → 塔へ → そっと置く → 戻る
      go = ease((k - 0.12) / 0.28) - ease((k - 0.72) / 0.24),
      y = DESK.top,
      p = T.part.position.set(
        DESK.x + 0.26 - go * 0.2,
        y + 0.035 + go * 0.215 + Math.sin(go * Math.PI) * 0.06,
        DESK.z + 0.4 + go * 0.05,
      );
    T.part.visible = k > 0.08 && k < 0.7;
    carry[0].to.set(p.x + 0.015, p.y + 0.015, p.z - 0.055);
    carry[1].to.set(DESK.x - 0.085, y + 0.075, DESK.z + 0.44);
    carry[0].k = carry[1].k = 1;
  }
  /** 世話の1コマ：じゃらしの先を追って跳ぶ、背中をとかす */
  private careTick(k: Deed, t: number, was: number, loud: boolean) {
    const T = this.world.stage.cares,
      m = this.player.model,
      { cat, events } = this.world,
      beat = (n: number) => loud && Math.floor(t * n) !== Math.floor(was * n);
    if (!T || (k !== 'feed' && k !== 'play' && k !== 'brush')) return;
    // 食べている間は音を出さない
    if (k === 'feed') return;
    m.group.updateMatrixWorld(true);
    const hand = m.palmAt(1, new THREE.Vector3());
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
    m.carry[1].to.copy(T.brush.position).setY(T.brush.position.y + 0.05);
    m.carry[1].k = 1;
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

  /** 寝て次の週の朝へ。direct なら会社へ直接、でなければ駅から歩く */
  protected morning(direct: boolean) {
    const l = this.life;
    if (l.phase !== 'home') return;
    if (this.testing) {
      l.day = 8;
      this.ui.closeSheet();
      this.goHome();
      return;
    }
    if (!nextDay(l)) {
      this.yearEnd();
      return;
    }
    // 取り立てが来ている日は、会社の前で待ち伏せされる。洋装店へ案内する日も、街から始める
    const seat = direct && !dunning(l) && coachOf(l) !== 0,
      near = direct && !seat;
    this.stroll = !direct;
    this.token++;
    this.grown();
    this.evening = false;
    this.clock = LIFE.startMin + (seat ? 40 : near ? 18 : 0);
    this.job = null;
    this.used = [];
    this.ui.closeSheet();
    this.endCinematic();
    this.loadStage(seat ? 'office' : 'akiba');
    if (seat) l.phase = 'desk';
    this.enter(near ? [...GATE, 0.75] : this.spawn(this.def.id), this.player.maxHp);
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
