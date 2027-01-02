import { audio } from '../audio/audio';
import { WORLD } from '../config/world';
import type { Theme } from '../config/stages';
import type { Focus } from '../render/camera';
import { LiftSet, type Landing } from '../stage/liftset';
import { Flow } from './flow';

/** 舞台を置く所。街からも会社からも離れている */
const SET = { x: 0, z: 400 };
/** 場面の長さ（秒）：乗り込む、昇り降りする、降りる */
const SEC = [3.5, 3.9, 2.6];
/** かごの中の立ち位置と、猫の位置 */
const STAND = -1.15,
  PET = [0.5, -0.9] as const;
const FLOORS: Partial<Record<Theme, [Landing, number, string, string]>> = {
  akiba: ['hall', 3, '3F', 'エレベーターホール'],
  office: ['front', 18, '18F', WORLD.company],
  top: ['top', 32, '最上階', '関係者以外 立入禁止'],
};
const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/** エレベーターの映像。乗り込む → 外の街が流れる → 降りる。触ると、次の場面へ飛ばせる */
export abstract class RideFlow extends Flow {
  private car: LiftSet | null = null;
  private ride = {
    cut: 0,
    t: 0,
    from: 'akiba' as Theme,
    to: 'akiba' as Theme,
    rung: 0,
    load: () => {},
    done: () => {},
  };
  /** 映像の間の、主人公の姿勢 */
  protected ridePose = 'stand';

  /** load は扉が閉まっている間に、done は降りきった後に呼ばれる */
  protected startRide(from: Theme, to: Theme, load: () => void, done: () => void) {
    const a = FLOORS[from]!,
      b = FLOORS[to]!,
      w = this.world;
    this.car?.dispose();
    this.car = new LiftSet(this.evening, [
      [a[0], a[2], a[3]],
      [b[0], b[2], b[3]],
    ]);
    this.car.group.position.set(SET.x, 0, SET.z);
    w.scene.add(this.car.group);
    this.ride = { cut: 0, t: 0, from, to, rung: 0, load, done };
    this.setMode('ride');
    this.hideStage();
    this.ui.hud(false);
    this.player.dropWeapon();
    this.cutTo(0);
  }
  private hideStage() {
    this.world.stage.group.visible = false;
    this.story.group.visible = false;
  }
  private cutTo(n: number) {
    const r = this.ride,
      s = this.car!,
      a = FLOORS[r.from]!,
      b = FLOORS[r.to]!;
    r.cut = n;
    r.t = r.rung = 0;
    if (n === 1) {
      r.load();
      this.hideStage();
      this.setMode('ride');
    }
    s.show(n === 0 ? a[0] : n === 1 ? null : b[0]);
    s.at(n === 2 ? b[1] : a[1], 0, n === 2 ? b[2] : a[2]);
    s.open(0);
    this.pace();
    this.world.cam.cut();
  }
  /** その時刻の、人と扉とカメラ */
  private pace() {
    const r = this.ride,
      s = this.car!,
      t = r.t,
      p = this.player,
      w = this.world,
      a = FLOORS[r.from]!,
      b = FLOORS[r.to]!,
      way = Math.sign(b[1] - a[1]);
    let z = STAND,
      dir = 0,
      cat: [number, number, number, boolean] = [PET[0], PET[1], 0, false];
    this.ridePose = 'stand';
    const cam = (x: number, y: number, cz: number, ty: number, tz: number, fov: number): Focus => ({
      x: SET.x,
      z: SET.z + tz,
      y: ty,
      dist: Math.hypot(x, cz - tz),
      yaw: Math.atan2(x, cz - tz),
      height: y,
      fov,
      hard: true,
      free: true,
    });
    if (r.cut === 0) {
      // 扉が開き、乗り込んで、こちらを向く
      s.open(ease((t - 0.25) / 0.6) * (1 - ease((t - 2.75) / 0.6)));
      const k = Math.min(1, Math.max(0, (t - 0.55) / 1.6));
      z = 2.5 + (STAND - 2.5) * k;
      dir = Math.PI * (1 - ease((t - 2.15) / 0.5));
      if (k > 0 && k < 1) this.ridePose = 'walk';
      const q = Math.min(1, Math.max(0, (t - 0.75) / 1.6));
      cat = [PET[0], 2.9 + (PET[1] - 2.9) * q, Math.PI * (1 - ease((t - 2.35) / 0.4)), q > 0 && q < 1];
      w.cam.focus = cam(-0.75, 1.5, 5.5 - 0.5 * ease(t / 3.4), 1.3, 0, 40);
    } else if (r.cut === 1) {
      // かごの中。奥のガラスの外で、街が流れていく
      const k = ease((t - 0.25) / (SEC[1] - 0.7)),
        f = a[1] + (b[1] - a[1]) * k;
      s.at(f, k < 1 ? way : 0, k >= 1 ? b[2] : undefined);
      const c = t / SEC[1];
      w.cam.focus = cam(-0.95 + 0.5 * c, 1.62 - 0.1 * c, 1.35 - 0.15 * c, 1.3, STAND, 47);
    } else {
      // 扉が開き、降りてくる
      s.open(ease((t - 0.3) / 0.6));
      const k = Math.min(1, Math.max(0, (t - 0.75) / 1.9));
      z = STAND + 3.4 * k;
      if (k > 0) this.ridePose = 'walk';
      const q = Math.max(0, (t - 0.9) / 1.9);
      cat = [PET[0], PET[1] + 3.2 * q, 0, q > 0];
      w.cam.focus = cam(0.9, 1.35, 5.4 - 0.3 * t, 1.25, 0.2, 40);
    }
    p.x = SET.x;
    p.z = SET.z + z;
    p.dir = dir;
    w.cat.ride(SET.x + cat[0], SET.z + cat[1], cat[2], cat[3]);
  }
  protected updateRide(real: number) {
    const r = this.ride;
    if (!this.car) return;
    r.t += Math.min(real, 0.1);
    this.pace();
    const ring = r.cut === 1 ? SEC[1] - 0.45 : r.cut === 0 ? 0.2 : 9;
    if (!r.rung && r.t >= ring) {
      r.rung = 1;
      audio.sfx('elevator');
    }
    if (r.t >= SEC[r.cut]) this.nextRide();
  }
  /** 次の場面へ。触ったときも、ここへ来る */
  protected nextRide() {
    if (!this.car) return;
    if (this.ride.cut < 2) {
      this.cutTo(this.ride.cut + 1);
      return;
    }
    const { done } = this.ride;
    this.endRide();
    done();
  }
  protected endRide() {
    if (!this.car) return;
    this.car.dispose();
    this.car = null;
    this.world.stage.group.visible = true;
    this.story.group.visible = true;
    this.world.cam.focus = null;
  }
}
