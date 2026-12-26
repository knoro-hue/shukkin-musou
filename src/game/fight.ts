import { SAGA } from '../story/saga';
import { DROP_ARM, GACHA } from '../config/gacha';
import { armsOf, giveArm } from '../life/gacha';
import * as THREE from 'three';
import { audio, vibrate } from '../audio/audio';
import { Boss } from '../boss/boss';
import { CostCutBoss } from '../boss/costcut';
import { GutsBoss } from '../boss/guts';
import { HankoBoss } from '../boss/hanko';
import { MeetingBoss } from '../boss/meeting';
import { BOSSES, FINISHER, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import type { EnemyId } from '../config/enemies';
import { LIFE } from '../config/life';
import { ELEMENTS } from '../config/look';
import { JOKER, RIVALS, VILLAINS } from '../config/rivals';
import { Joker } from '../enemy/joker';
import type { Foe } from '../enemy/foe';
import { Mob } from '../enemy/mob';
import { yen } from '../life/life';
import { DROPS, SHARDS } from '../config/arms';
import { CAT, CATS } from '../config/cats';
import { growCat, myCat } from '../life/cats';
import { loot, rematch } from '../life/arms';
import { DEBT } from '../config/grow';
import { LOOKS } from '../story/cast';
import { figure } from '../render/figure';
import { enemyModel } from '../render/models';
import type { CharModel } from '../render/rig';
import { store } from '../save/save';
import { COLLECTOR } from '../story/script';
import { type Actor } from '../story/story';
import { HomeFlow } from './home';

/** 喧嘩と幹部戦 */
export abstract class FightFlow extends HomeFlow {
  protected fin = 0;

  protected finRate = 1;

  // --- 殴る ---
  /** 技を出した先に人がいれば、敵に変える */
  protected provoke(x: number, z: number, dir: number, reach: number) {
    const w = this.world;
    if (w.practice || this.fight || this.mode !== 'play' || w.slotsLeft <= 0) return;
    const a = this.story.inReach(x, z, dir, reach);
    if (a) {
      this.enrage(a);
      return;
    }
    if (w.living.length) return;
    const q = w.stage.takeWalker(x + Math.sin(dir) * 0.9, z + Math.cos(dir) * 0.9, reach * 0.8);
    if (!q) return;
    this.addFoe('walker', q.x, q.z, {
      model: figure({ key: q.look, scale: 1.1 }),
      name: this.def.id === 'office' ? '社員' : '通行人',
      flee: Math.random() < 0.4,
    });
    this.player.draw();
  }

  protected addFoe(
    id: EnemyId,
    x: number,
    z: number,
    c: { model: CharModel; name: string; who?: string; flee?: boolean },
  ) {
    const w = this.world,
      m = id === 'joker' ? new Joker(w, x, z, c) : new Mob(w, id, x, z, w.living.length, c),
      rv = [...RIVALS, ...VILLAINS].find((q) => q.id === c.who);
    if (rv) {
      m.maxHp = m.hp = rv.hp ?? m.hp;
      m.power = rv.power;
      m.quick = rv.speed;
      m.poise = rv.poise;
    }
    if (c.who && c.who in DROPS) {
      const r = rematch(this.life, c.who);
      m.maxHp = m.hp = Math.round(m.hp * r.hp);
      w.fierce = r.power;
      if (r.level) m.name += ` Lv${r.level + 1}`;
    }
    m.dir = m.dirToPlayer;
    w.stage.move(m, m.radius);
    m.sync(0);
    w.foes.push(m);
    w.fx.ring(x, z, 1.4, 0xffffff, 0.4);
    audio.sfx('warn');
  }

  protected enrage(a: Actor) {
    const d = a.def,
      w0 = this.world;
    a.out = true;
    this.story.refresh(null);
    if (this.seated) this.stand();
    if (d.boss) {
      this.startBoss(d.boss);
      return;
    }
    this.addFoe(d.foe, a.x, a.z, { model: d.model(), name: d.name, who: d.id });
    this.player.draw();
    if (d.id === JOKER.id) {
      w0.fx.blaze.boom(a.x, a.z, 2, ELEMENTS.rulers);
    }
    if (this.sagaFight && d.id.startsWith('hiruma'))
      for (let i = 0; i < (d.id === 'hiruma' ? 1 : 2); i++)
        this.addFoe('thug', a.x + (i ? 1.8 : -1.8), a.z - 1.4, {
          model: [LOOKS.oda, LOOKS.student][i](),
          name: '蛭間の用心棒',
        });
    if (d.id === COLLECTOR) {
      const w = this.world,
        n = this.life.repelled,
        m = w.foes[w.foes.length - 1];
      m.maxHp = m.hp = Math.round(m.maxHp * (1 + Math.min(10, n) * DEBT.tougher));
      for (let i = 0; i < Math.min(n, DEBT.helpers); i++)
        this.addFoe('thug', a.x + (i - 1) * 1.6, a.z - 1.6, {
          model: [LOOKS.oda, LOOKS.student, LOOKS.guard][i](),
          name: '取り立て屋の子分',
        });
    }
    this.ui.toast(`${d.name}が怒った！`, 1.6);
  }

  /** 倒した相手に応じた後始末 */
  protected beaten(who: string | undefined, foe: EnemyId) {
    const l = this.life,
      w = this.world,
      office = this.def.theme === 'office' || who === 'reception' || who === 'guard';
    if (who) l.absent.push(who);
    const up = growCat(myCat(l), who && who in DROPS ? CAT.rival : CAT.kill);
    if (up) {
      audio.sfx('meow');
      this.ui.toast(`${CATS[l.cat].name}がLv${myCat(l).lv}に育った！`, 2.2);
    }
    const got = loot(l, who);
    if (got) {
      this.ui.report({ label: `${SHARDS[got.id].name} ×${got.n}・ジェム${GACHA.rival}`, pay: 0, rating: 0 });
      // まれに、武器そのものを落とす
      if (Math.random() < DROP_ARM) {
        const list = armsOf(4),
          { g, i } = list[Math.floor(Math.random() * list.length)],
          q = giveArm(l, g, i, 4);
        this.ui.report({ label: `武器「${q.name}」を落とした！ ${q.note}`, pay: 0, rating: 0 });
        this.grown();
        audio.sfx('clear');
      }
    }
    if (this.sagaFight && who === SAGA[l.saga.at]?.who) {
      this.sagaFight = false;
      // 残った用心棒も一緒に逃げる
      for (const o of w.living) o.takeHit({ dmg: 9999, sx: o.x, sz: o.z + 1, knock: 4, stagger: 1 });
      this.sagaWon();
      return;
    }
    if (foe === 'thug') return;
    if (foe === 'joker') {
      l.jokers = (l.jokers ?? 0) + 1;
      l.money += JOKER.prize;
      this.player.addGauge(100);
      this.ui.report({ label: `${JOKER.name}に勝った！ 賞金${yen(JOKER.prize)}`, pay: 0, rating: 0 });
      audio.sfx('clear');
      w.fx.slow(0.2, 0.8);
      this.save();
      return;
    }
    if (foe === 'collector') {
      l.repelled++;
      l.dueDay = l.day + DEBT.beatDays;
      this.ui.report({ label: `取り立てを追い払った！ ${DEBT.beatDays}日は来ない`, pay: 0, rating: 0 });
      this.save();
      return;
    }
    if (!office) {
      l.sum.street++;
      this.player.addGauge(foe === 'jerk' ? 25 : 8);
      this.ui.report({ label: foe === 'jerk' ? 'スッキリした！ やる気アップ' : '通行人を殴った', pay: 0, rating: 0 });
      this.save();
      return;
    }
    const j = this.job,
      by = j?.by === who,
      to = j?.to === who,
      chief = foe === 'chief' && who !== 'guard';
    if (l.ask && l.ask === who) {
      l.ask = null;
      this.outcome('freed');
      this.player.addGauge(40);
      this.ui.toast('残業は消滅した。胸を張って帰ろう', 2.6);
    } else if (chief) this.outcome(Math.random() < LIFE.punchLuck ? 'lucky' : 'punch');
    else this.outcome('mate');
    if (l.phase === 'job' && (by || to)) {
      if (to) this.outcome('fail');
      this.closeJob();
    }
    if (l.phase !== 'job') this.save();
    w.fx.slow(0.3, 0.4);
  }

  // --- 幹部戦 ---
  protected startBoss(id: BossId) {
    const w = this.world,
      d = this.def,
      p = this.player;
    if (this.seated) this.stand();
    this.fight = id;
    this.ui.quest(null);
    this.ui.way(null);
    w.stage.lock(d.arena!, d.arenaX ?? null);
    if (d.arenaX) w.cam.half = d.arenaX[1];
    w.maxAttackers = 1;
    w.stage.move(p, p.radius);
    this.story.refresh(w.stage.area());
    const z = d.arena![0] + (id === 'H' ? 6.5 : 5),
      b: Boss =
        id === 'M'
          ? new MeetingBoss(w, 0, z)
          : id === 'C'
            ? new CostCutBoss(w, 0, z)
            : id === 'G'
              ? new GutsBoss(w, 0, z)
              : new HankoBoss(w, 0, z);
    this.boss = b;
    const r = rematch(this.life, id);
    b.toughen(r.level, r.hp);
    w.fierce = r.power;
    w.foes.push(b);
    b.sync(1);
    b.model.silhouette(true, id === 'C' ? 0xff60a0 : id === 'G' ? 0xffa040 : 0xff3030);
    if (p.z < z + 3) p.z = z + 5;
    this.setMode('intro');
    p.stick = { x: 0, y: 0, mag: 0 };
    p.setCharging(false, true);
    p.buffer.clear();
    w.clearHazards();
    w.setLight(0x000000, 0x000000, 0x000000, new THREE.Color(BOSSES[id].light.bg).multiplyScalar(4).getHex(), 8, 40);
    w.cam.focus = { x: 0, y: b.model.height * 0.62, z, dist: b.model.height * 2.3, height: b.model.height * 0.35 };
    this.ui.hud(false);
    this.ui.toast('', 0.01);
    audio.play('');
    audio.sfx('warn');
    this.ui.bossIntro(id);
    const tk = ++this.token;
    window.setTimeout(() => {
      if (tk === this.token && this.mode === 'intro') {
        audio.sfx('stamp');
        vibrate(60);
      }
    }, 860);
  }

  protected endIntro() {
    const b = this.boss!,
      l = b.def.light;
    this.token++;
    b.model.silhouette(false);
    this.world.cam.focus = null;
    this.world.cam.yaw = 0;
    this.ui.introOff();
    this.ui.hud(true);
    this.world.setLight(l.sky, l.ground, l.key, l.bg, 22, 60);
    audio.play(b.def.track);
    this.setMode('play');
    this.input.setEnabled(true);
    this.player.draw();
    this.player.buffer.clear();
    this.ui.toast(b.def.hint, 2.4);
  }

  protected onFoeDown(f: Foe) {
    this.ui.popup('早退！', f.x, 2.5, f.z, 'leave');
    if (f instanceof Mob) {
      if (!this.world.living.length && !this.player.special) {
        this.world.fx.slow(0.25, 0.4);
        this.world.fx.punch(0.6);
      }
      this.beaten(f.civil?.who, f.id);
      return;
    }
    if (!(f instanceof Boss)) return;
    const w = this.world;
    w.stats.bossTimes[f.id] = f.fightTime;
    store.recordBoss(f.id, f.fightTime);
    // 残った部下も一緒に早退する
    for (const o of w.living) if (o !== f) o.takeHit({ dmg: 9999, sx: f.x, sz: f.z, knock: 4, stagger: 1 });
    w.fx.slow(0.2, 0.7);
    w.fx.addShake(0.7);
    w.fx.impact = 0.15;
    w.fx.papers(f.x, 2, f.z, 24, 0xffffff, 9);
    vibrate([60, 40, 120]);
    this.setMode('reveal');
    this.player.setCharging(false, true);
    this.ui.hud(false);
    audio.play('');
    this.ui.reveal(f.id);
    w.cam.focus = {
      x: f.x,
      y: f.model.height * 0.55,
      z: f.z,
      dist: f.model.height * 2.6,
      height: f.model.height * 0.9,
    };
  }

  protected endReveal() {
    const b = this.boss!,
      w = this.world;
    this.ui.revealOff();
    w.cam.focus = null;
    w.fx.papers(b.x, 1.5, b.z, 30, 0xffffff, 8);
    w.fx.ring(b.x, b.z, 4, 0xffffff, 0.5);
    audio.sfx('leave');
    b.gone = true;
    this.player.buffer.clear();
    this.boss = null;
    this.ui.boss(null);
    if (b.id === 'H') {
      this.startEnding();
      return;
    }
    w.stage.lock(null);
    w.cam.half = this.def.half;
    this.fight = null;
    this.begin();
    this.player.dropWeapon();
    this.stageLight();
    audio.play(this.def.track);
    audio.sfx('clear');
    this.story.refresh(null);
    this.beaten(b.id, 'chief');
  }

  protected startFinisher() {
    if (this.mode === 'finisher') return;
    const b = this.boss!;
    this.setMode('finisher');
    this.fin = FINISHER.start;
    this.finRate = 1;
    this.player.setCharging(false, true);
    this.player.buffer.clear();
    this.player.stick = { x: 0, y: 0, mag: 0 };
    this.ui.hud(false);
    this.ui.toast('', 0.01);
    this.ui.finisher(this.fin);
    audio.sfx('stamp');
    this.world.fx.slow(0.4, 0.3);
    this.world.cam.focus = { x: (b.x + this.player.x) / 2, y: 2.2, z: b.z, dist: 9.5, height: 4.4 };
  }

  protected updateFinisher(real: number) {
    if (this.modeT < 0.5) return;
    this.fin -= FINISHER.decayPerSec * this.finRate * real;
    if (this.fin <= 0) {
      this.finRate *= FINISHER.easierPerFail;
      this.fin = FINISHER.start;
      audio.sfx('heavy');
      this.world.fx.addShake(0.6);
      vibrate(80);
      this.player.hp = Math.max(1, this.player.hp - FINISHER.failDmg);
      this.ui.toast(TEXT.finisherFail, 1.4);
      this.modeT = 0;
    }
    this.ui.finisher(this.fin);
  }

  protected pushStamp() {
    if (this.modeT < 0.5) return;
    this.fin += FINISHER.perTap;
    audio.sfx('push');
    vibrate(10);
    this.world.fx.addShake(0.12);
    this.ui.finisher(Math.min(1, this.fin), true);
    if (this.fin >= 1) {
      this.ui.finisher(null);
      const b = this.boss!;
      audio.sfx('stamp');
      this.world.fx.burst(b.x, 2.4, b.z + 1, 6);
      this.world.fx.ring(b.x, b.z, 8, 0xff3020, 0.6);
      this.ui.cutin('承認！！', '返却いたします', ELEMENTS.hammer, this.face());
      b.defeat();
    }
  }

  protected startEnding() {
    const w = this.world;
    this.outcome('hanko');
    this.setMode('ending');
    audio.play('result');
    audio.sfx('clear');
    w.setLight(0xffe8d0, 0xa07060, 0xffe0a0, 0xf0a070, 24, 70);
    this.ui.hud(false);
    this.ui.toast(TEXT.shiage, 5);
    w.stage.lock(null);
    w.cam.half = this.def.half;
    this.fight = null;
    const ids: EnemyId[] = ['ghost', 'phone', 'ghostPaper', 'tout', 'ghost', 'phone', 'ghostPaper'];
    this.crowd = ids.map((id, i) => {
      const m = enemyModel(id);
      m.group.position.set((i - 3) * 1.5, 0, this.player.z - 9 - (i % 3) * 1.6);
      w.scene.add(m.group);
      return m;
    });
    w.cam.focus = { x: 0, y: 1.6, z: this.player.z - 1, dist: 8, height: 4 };
  }

  protected onPlayerDown() {
    this.world.stats.deaths++;
    this.tutorial.stop(false);
    this.setMode('dead');
    this.input.setEnabled(false);
    this.world.fx.slow(0.3, 0.8);
    audio.sfx('leave');
    audio.duck(true);
    if (store.data.run) {
      store.data.run.stats.deaths = this.world.stats.deaths;
      store.flush();
    }
  }

  protected onPress() {
    audio.unlock();
    if (this.paused) return;
    if (this.mode === 'intro' && this.modeT > 0.5) this.endIntro();
    else if (this.mode === 'reveal' && this.modeT > 0.9) this.endReveal();
    else if (this.mode === 'finisher') this.pushStamp();
    else if (this.mode === 'focus' && this.modeT > 0.6 && this.focus && !this.focus.done) {
      const r = this.focus.tap();
      audio.sfx(r === 'perfect' ? 'perfect' : r === 'good' ? 'push' : 'guard');
      vibrate(r === 'miss' ? 30 : 12);
      this.ui.focus(this.focus, null, r);
    } else if (this.mode === 'ending' && this.modeT > 1.5) this.yearEnd();
  }
}
