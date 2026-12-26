import { audio } from '../audio/audio';
import { LIFE } from '../config/life';
import { HOME } from '../config/stages';
import { WORLD } from '../config/world';
import { RESTS, type RestId } from '../config/rest';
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
  yearRank,
  yen,
} from '../life/life';
import { SKILL_MAX, SKILLS } from '../config/grow';
import { WEAPONS } from '../config/weapons';
import { store } from '../save/save';
import { COLLECTOR, leaving, MONTHLY } from '../story/script';
import { hm } from './common';
import { WorkFlow } from './work';
import { easeGauge, type Room } from '../life/room';
import { perch } from '../stage/furniture';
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
    const p = this.player,
      { hp, gauge } = p;
    this.evening = !isHoliday(this.life.day) || !!this.life.rest;
    this.endCinematic();
    this.setMode('home');
    this.ui.hud(false);
    this.input.setEnabled(false);
    this.loadStage('home');
    const [x, z, dir] = HOME[r === 'sport' || r === 'outing' ? 'floor' : 'sofa'];
    p.reset(x, z, hp, gauge);
    p.dropWeapon();
    p.dir = dir;
    p.stick = { x: 0, y: 0, mag: 0 };
    this.nest(this.life.room);
    this.homePose = r === 'game' ? 'sitWork' : r === 'outing' ? 'cheer' : r === 'sport' ? 'idle' : 'sit';
    if (r === 'sport') {
      p.draw();
      this.demo = { t: 0.5, i: 0 };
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
      audio.sfx(res.up ? 'clear' : 'ui');
      this.ui.toast(
        res.up
          ? `${SKILLS[k].name}が上がった！ Lv${l.skill[k]}`
          : l.skill[k] >= SKILL_MAX
            ? `${SKILLS[k].name}はもう極めている`
            : `${SKILLS[k].name}の経験がたまった（あと${res.left}回）`,
        2.6,
      );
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
    this.ui.day(this.actions, l, this.world.stats, said, {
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
        this.ui.toast(id === 'fists' ? '武器は家に置いた' : `${WEAPONS[id].name}を鞄に入れた`, 2);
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
    });
  }

  /** 翌朝。near なら会社の前から */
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
      `${d.text}　${l.day}日目${d.date === 1 || (d.week === '月' && d.date <= 3) ? `　${MONTHLY[d.month]}` : dunning(l) ? '　取り立てが来ている……' : ''}`,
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
