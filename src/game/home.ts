import { audio } from '../audio/audio';
import { LIFE } from '../config/life';
import { GYM_AT, HOME } from '../config/stages';
import { WORLD } from '../config/world';
import { GYM, RESTS, type GymSkill, type RestId } from '../config/rest';
import {
  dateOf,
  dunning,
  equip,
  isHoliday,
  nextDay,
  payday,
  repay,
  roll,
  settleBill,
  takeRest,
  titleOf,
  train,
  WEEKS,
  weekOf,
  workout,
  yearRank,
  yen,
} from '../life/life';
import { SKILL_MAX, SKILLS, type SkillId } from '../config/grow';
import { WEAPONS } from '../config/weapons';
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
import type { SpotDef } from '../story/types';
import type { NightActions } from '../ui/ui';
import { Stage } from '../stage/stage';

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
    this.room(isHoliday(l.day) ? l.rest : null);
    this.save();
    this.night();
  }

  /** 自宅の部屋。休日の過ごし方に合わせて居場所と姿勢を変える */
  protected room(r: RestId | null) {
    const { hp, gauge } = this.player;
    this.evening = !isHoliday(this.life.day) || !!this.life.rest;
    this.endCinematic();
    this.setMode('home');
    this.ui.hud(false);
    this.input.setEnabled(false);
    this.loadStage('home');
    this.lounge(r, hp, gauge);
  }
  /** 部屋での居場所に落ち着く */
  private lounge(r: RestId | null, hp = this.player.hp, gauge = this.player.gauge) {
    const p = this.player,
      [x, z, dir] = HOME[r === 'sport' || r === 'outing' ? 'floor' : 'sofa'];
    p.reset(x, z, hp, gauge);
    p.dropWeapon();
    p.dir = dir;
    p.stick = { x: 0, y: 0, mag: 0 };
    this.nest(this.life.room);
    this.homePose = r === 'game' ? 'sitWork' : r === 'outing' ? 'cheer' : r === 'sport' ? 'idle' : 'sit';
    if (r === 'sport') {
      p.draw();
      this.demo = { t: 0 };
    }
    this.world.cam.focus =
      isHoliday(this.life.day) && !this.life.rest
        ? { x: x - 0.4, y: 0.8, z, dist: 3.5, height: 1.45, yaw: -0.42, shift: 0.31 }
        : {
            x: x - (r === 'sport' || r === 'outing' ? 0.35 : 0.65),
            y: 0.95,
            z,
            dist: 3.5,
            height: 1.5,
            yaw: -0.42,
            shift: 0.22,
          };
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

  /** 休日の過ごし方を選んだ */
  protected spend(id: RestId) {
    const l = this.life,
      d = RESTS[id],
      k = d.skill,
      res = takeRest(l, id);
    if (!res) return;
    this.player.heal(999);
    this.player.addGauge(d.spirit);
    this.grown();
    this.clock = LIFE.endMin;
    this.save();
    const text = d.after[Math.floor(roll(l.seed, l.day, 80) * d.after.length)],
      tk = ++this.token;
    this.ui.closeSheet();
    this.ui.fade(true, `${d.name}……`);
    audio.sfx('heal');
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.room(id);
      this.ui.fade(true, `${d.name}……`);
      this.save();
    }, 500);
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.ui.fade(false);
      this.night(text);
      if (l.bill) return;
      audio.sfx(res.up ? 'clear' : 'ui');
      this.gained(k, res);
    }, 1300);
  }

  /** 帰宅後。急な出費の知らせが先に来る */
  protected night(said = '') {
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
    if (isHoliday(l.day) && !l.rest) {
      this.ui.holiday(this.actions, l, (id) => this.spend(id));
      return;
    }
    this.roam();
    if (said) this.ui.report({ label: said, pay: 0, rating: 0 });
  }
  /** 能力の経験が入ったことを知らせる */
  private gained(k: SkillId, res: { up: boolean; left: number }) {
    const lv = this.life.skill[k],
      { name } = SKILLS[k];
    this.ui.toast(
      res.up
        ? `${name}が上がった！ Lv${lv}`
        : lv >= SKILL_MAX
          ? `${name}はもう極めている`
          : `${name}の経験がたまった（あと${res.left}回）`,
      2.6,
    );
  }
  /** 能力・武器の買い物・返済 */
  private get deeds(): NightActions {
    const l = this.life,
      keep = () => {
        this.grown();
        this.save();
      };
    return {
      train: (k) => {
        if (!train(l, k)) return false;
        keep();
        audio.sfx('clear');
        this.ui.toast(`${SKILLS[k].name}が上がった！ ${SKILLS[k].done}`, 2.4);
        return true;
      },
      buy: (id, price) => {
        if (!equip(l, id, price)) return false;
        keep();
        audio.sfx('pickup');
        this.ui.toast(`${WEAPONS[id].name}を装備した`, 2);
        return true;
      },
      repay: () => {
        const n = repay(l);
        if (!n) return false;
        keep();
        audio.sfx('clear');
        this.ui.toast(l.debt ? `${yen(n)}返した。残り${yen(l.debt)}` : '借金を完済した！', 2.4);
        return true;
      },
    };
  }

  // --- 部屋を歩く ---
  /** 部屋の中を自由に歩く。器具や家具に近づくと使える */
  private roam(x = -0.45, z = 1.2) {
    const p = this.player;
    this.demo = null;
    this.seated = false;
    p.dropWeapon();
    p.seat(x, z, Math.PI);
    this.homePose = 'stand';
    this.world.cat.come();
    this.follow();
    this.world.cam.snap();
    this.begin();
  }
  /** 手前の壁の外から、部屋の中の主人公を追う */
  protected follow() {
    const p = this.player;
    this.world.cam.focus = { x: p.x * 0.6, y: 0.85, z: -1.1 + (p.z + 1.1) * 0.5, dist: 4.1, height: 2.3, yaw: 0 };
    this.world.cam.yaw = 0;
  }
  /** 使っている器具 */
  protected gym: GymSkill = 'power';
  /** 近くの家具や器具を使う */
  protected use(id: SpotDef['id']) {
    const l = this.life,
      p = this.player,
      back = () => {
        this.homePose = 'stand';
        this.begin();
      },
      open = (show: () => void) => {
        this.setMode('home');
        this.input.setEnabled(false);
        this.ui.hud(false);
        this.homePose = 'stand';
        show();
      };
    if (id === 'bed') open(() => this.ui.bed(this.actions, l, back));
    else if (id === 'shelf') open(() => this.ui.study(l, this.deeds, back));
    else if (id === 'sofa') {
      open(() => this.ui.day(this.actions, l, this.world.stats, this.deeds, () => this.roam(0.55, 0.6)));
      this.lounge(null);
    } else if (id === 'power' || id === 'tough') {
      if (l.gym === l.day) {
        this.ui.toast('今日はもう鍛えた。休むのも筋トレのうち', 2);
        return;
      }
      const at = GYM_AT[id];
      this.gym = id;
      this.startFocus('gym');
      this.seated = false;
      p.seat(at.x, at.z, at.dir);
      if (id === 'tough') p.y = 0.11;
      this.world.cam.focus = {
        x: at.x * 0.86,
        y: 0.5,
        z: at.z,
        dist: 3.2,
        height: 1.5,
        yaw: id === 'power' ? 0.75 : -1.75,
      };
      this.world.cam.cut();
    }
  }
  /** 鍛えている間、バーベルを手の動きに合わせる */
  protected exercise(real: number) {
    const bar = this.world.stage.bar;
    if (this.gym === 'tough' && Math.floor(this.modeT * 2.9) !== Math.floor((this.modeT - real) * 2.9))
      audio.sfx('push');
    if (this.gym !== 'power' || !bar) return;
    const m = this.player.model;
    m.group.updateMatrixWorld(true);
    const [a, b] = ['handL', 'handR'].map((n) => m.bones[BONES.indexOf(n)].getWorldPosition(new THREE.Vector3()));
    bar.position.copy(a).add(b).multiplyScalar(0.5);
  }
  /** 鍛え終えた。出来に応じて経験が入る */
  protected trained(r: 'great' | 'ok' | 'fail') {
    const k = this.gym,
      res = workout(this.life, k, r),
      [x, z] = GYM_AT[k].spot;
    this.player.y = 0;
    this.grown();
    // 棒を台へ戻す
    const bar = this.world.stage.bar,
      P = GYM_AT.power;
    if (bar) bar.position.set(P.x + Math.sin(P.dir) * RACK.z, RACK.y, P.z + Math.cos(P.dir) * RACK.z);
    this.roam(x, z);
    this.save();
    audio.sfx(res?.up ? 'clear' : r === 'fail' ? 'guard' : 'pickup');
    if (r === 'fail') this.ui.toast(GYM[k].miss, 2.4);
    else if (res) this.gained(k, res);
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
    this.player.addGauge(easeGauge(l.room));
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
