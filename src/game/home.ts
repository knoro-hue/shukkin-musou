import { audio } from '../audio/audio';
import { LIFE } from '../config/life';
import { GYM_AT, HOME } from '../config/stages';
import { WORLD } from '../config/world';
import { DRILLS, TRAIN } from '../config/training';
import { TRAITS, type PathId } from '../config/crystal';
import { actsLeft, drill, sleepWell } from '../life/training';
import { totalOf } from '../life/total';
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
import * as THREE from 'three';
import { store } from '../save/save';
import { sagaNow } from '../story/saga';
import { COLLECTOR, leaving, MONTHLY } from '../story/script';
import { hm } from './common';
import { WorkFlow } from './work';
import { easeGauge, type Room } from '../life/room';
import { BONES } from '../render/motion';
import { perch } from '../stage/furniture';
import { RACK } from '../stage/home';
import type { NightActions } from '../ui/ui';
import { Stage } from '../stage/stage';

/** ベッドに寝る場所の微調整：頭の側へのずれ、高さ、向き */
const SLEEP = { z: -0.06, y: 0.42, dir: 0 };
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
  /** ソファに落ち着く。下半分は画面の札なので、部屋は上へ寄せて見せる */
  private lounge() {
    const p = this.player,
      [x, z, dir] = HOME.sofa;
    this.move = null;
    this.demo = null;
    p.dropWeapon();
    p.seat(x, z, dir);
    p.stick = { x: 0, y: 0, mag: 0 };
    this.nest(this.life.room);
    this.homePose = 'sit';
    this.world.cam.focus = { x: x - 0.5, y: 0.72, z, dist: 3.3, height: 1.45, yaw: -0.42, shift: 0.13 };
    this.world.cam.snap();
  }

  /** 猫が寝ている高さ */
  protected bedY = 0;
  /** 家具を置き直した部屋を見せる */
  protected look(r: Room) {
    const w = this.world;
    w.stage.dispose();
    w.stage = new Stage(this.def, this.evening, r);
    w.scene.add(w.stage.group);
    this.nest(r);
    w.cam.focus = { x: 0, y: 0.85, z: -1.5, dist: 4.3, height: 1.9, yaw: -0.12, shift: 0.27 };
  }
  /** 猫の寝床。キャットタワーがあれば、その上 */
  private nest(r: Room) {
    const [x, y, z] = perch(r.corner, this.def.zMin);
    this.bedY = y;
    this.world.cat.settle(x, z, 0.5);
  }

  /** 帰宅後。急な出費の知らせが先に来る */
  protected night() {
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

  // --- 鍛える・寝る：動きを見せてから、能力の一覧で結果を見せる ---
  /** 見せている動き。t は経った秒、end は終えたときにすること */
  private move: { k: PathId | 'sleep'; t: number; sec: number; show: (k: number) => void; end: () => void } | null =
    null;
  private act(k: PathId | 'sleep', title: string, note: string, sec: number, end: () => void) {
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
      at(g.x, g.z, g.dir, k === 'str' ? 'squat' : 'jog', k === 'vit' ? 0.11 : 0);
      cam.focus = { x: g.x * 0.86, y: 0.85, z: g.z, dist: 3.1, height: 1.5, yaw: k === 'str' ? 0.75 : -1.75 };
    } else if (k === 'sleep') {
      const x = this.def.half - 0.62,
        z = this.def.zMin + 1.1;
      at(x, z + SLEEP.z, SLEEP.dir, 'lie', SLEEP.y);
      cam.focus = { x: x - 0.25, y: 0.62, z: z + 0.1, dist: 2.7, height: 1.75, yaw: -0.75 };
    } else {
      const [x, z] = HOME.floor;
      at(x, z, 0.35, k === 'luck' ? 'cheer' : 'stand');
      if (k === 'dex') {
        p.draw(true);
        this.demo = { t: 0 };
      }
      if (k === 'int') {
        p.draw(true, 'psy');
        this.homePose = p.stance;
      }
      if (k === 'luck') cat.settle(x + 0.75, z + 0.25, 0.2);
      cam.focus = { x, y: 0.92, z, dist: k === 'dex' ? 3.5 : 3, height: 1.4, yaw: 0.1 };
    }
    cam.snap();
    const done = () => {
      if (!this.move) return;
      this.move = null;
      this.demo = null;
      end();
    };
    this.move = { k, t: 0, sec, end: done, show: this.ui.acting(title, note, done) };
  }
  private train(k: PathId) {
    const l = this.life,
      kit = this.kit,
      was = totalOf(l, kit),
      d = DRILLS[k];
    audio.sfx('swing');
    this.act(k, d.name, `${TRAITS[k].name}を鍛えている……`, TRAIN.sec, () => {
      const got = drill(l, k);
      this.rackUp();
      this.grown();
      this.save();
      this.lounge();
      if (!got) {
        this.night();
        return;
      }
      audio.sfx(got.great ? 'clear' : 'perfect');
      const left = actsLeft(l);
      this.ui.grown(
        l,
        `${d.name}${got.great ? '　大成功！' : ''}`,
        `<b class="rk">${TRAITS[k].name}が${got.n}上がった</b>　${d.done[Math.floor(Math.random() * d.done.length)]}`,
        was,
        [],
        [
          {
            text: '自宅へもどる',
            note: left ? `あと${left}回鍛えられる` : '今日の鍛錬は終わり',
            go: () => this.night(),
          },
          ...(left && l.body[k] < TRAIN.max ? [{ text: `もう一度${d.name}`, go: () => this.train(k) }] : []),
        ],
      );
    });
  }
  private sleep() {
    const l = this.life,
      p = this.player,
      was = totalOf(l, this.kit),
      body = () => [`${Math.ceil(p.hp)}`, `${Math.floor(p.gauge)}`],
      a = body();
    audio.sfx('heal');
    this.act('sleep', 'おやすみ', '体を休めている……', TRAIN.sec, () => {
      const up = sleepWell(l);
      this.grown();
      p.heal(1e6);
      p.addGauge(TRAIN.sleepZeal + easeGauge(l.room));
      this.save();
      this.ui.fade(false);
      const b = body(),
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
        [
          { name: 'いまのHP', was: a[0], now: b[0] },
          { name: 'やる気', was: a[1], now: b[1] },
        ],
        off
          ? [
              { text: `${next}　出勤する`, note: `${WORLD.station}から歩く`, go: () => this.morning(false) },
              { text: '会社の近くまで早送り', go: () => this.morning(true) },
            ]
          : [{ text: `${next}　休日へ`, note: '会社は休み。もう一度鍛えられる', go: () => this.morning(false) }],
      );
    });
  }
  /** 動きの1コマ：バーベルを手に合わせ、足音を鳴らし、時間が来たら結果へ */
  protected homeTick(real: number) {
    const d = this.move;
    if (!d) return;
    const was = d.t;
    d.t += real;
    d.show(d.t / d.sec);
    if (d.k === 'vit' && Math.floor(d.t * 2.9) !== Math.floor(was * 2.9)) audio.sfx('push');
    if (d.k === 'int' && Math.floor(d.t / 1.1) !== Math.floor(was / 1.1)) audio.sfx('paper');
    if (d.k === 'sleep' && d.t > d.sec - 1 && was <= d.sec - 1) this.ui.fade(true, '……');
    const { bar } = this.world.stage;
    if (d.k === 'str' && bar) {
      const m = this.player.model;
      m.group.updateMatrixWorld(true);
      const [a, b] = ['handL', 'handR'].map((n) => m.bones[BONES.indexOf(n)].getWorldPosition(new THREE.Vector3()));
      bar.position.copy(a).add(b).multiplyScalar(0.5);
    }
    if (d.t >= d.sec) d.end();
  }
  /** 棒を台へ戻す */
  private rackUp() {
    const { bar } = this.world.stage,
      P = GYM_AT.power;
    if (bar) bar.position.set(P.x + Math.sin(P.dir) * RACK.z, RACK.y, P.z + Math.cos(P.dir) * RACK.z);
  }

  /** 寝て次へ。near なら会社の前から */
  protected morning(near: boolean) {
    const l = this.life;
    if (l.phase !== 'home') return;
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
