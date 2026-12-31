import * as THREE from 'three';
import { angDiff, dirTo, turnTo } from '../core/math';
import { makeCanvas } from '../render/textures';
import type { CharModel } from '../render/rig';
import type { Box } from '../stage/collision';
import { NPCS, SPOTS } from './script';
import type { After, Ctx, NpcDef, SpotDef, Step, Talk } from './types';

export interface Actor {
  def: NpcDef;
  model: CharModel;
  box: Box;
  mark: THREE.Sprite;
  x: number;
  z: number;
  dir: number;
  home: number;
  pose?: string;
  shown: boolean;
  /** 戦っている最中・早退済み */ out: boolean;
}
interface Spot {
  def: SpotDef;
  mesh: THREE.Mesh;
  shown: boolean;
}
export type Target = { kind: 'npc'; a: Actor } | { kind: 'spot'; s: Spot };

const badge = (t: string, bg: string, fg: string) => {
  const [c, g] = makeCanvas(96, 96);
  g.fillStyle = '#4a3426';
  g.beginPath();
  g.arc(48, 48, 46, 0, 7);
  g.fill();
  g.fillStyle = bg;
  g.beginPath();
  g.arc(48, 48, 39, 0, 7);
  g.fill();
  g.fillStyle = fg;
  g.font = '900 60px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, 48, 52);
  const x = new THREE.CanvasTexture(c);
  x.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: x, depthTest: false, fog: false });
};

/** その場にいる人と、座れる場所と、会話 */
export class Story {
  actors: Actor[] = [];
  /** 殴られてのけぞっている人と、それからの秒数 */ struck: Actor | null = null;
  private reel = 0;
  /** 人と印。戦いの間はまとめて隠す */ readonly group = new THREE.Group();
  private spots: Spot[] = [];
  private talk: Talk | null = null;
  step: Step | null = null;
  with: Actor | null = null;
  private after: After = {};
  /** 印を付ける相手と、使える場所 */
  goalId: string | null = null;
  open: SpotDef['id'] | null = null;
  /** 本筋の相手 */ sagaId: string | null = null;
  private mark = badge('!', '#ffc81e', '#4a3426');
  private star = badge('★', '#d8321e', '#fff4d0');
  constructor(
    scene: THREE.Scene,
    /** 床の高さ */ private lift: (x: number, z: number) => number,
    private boxes: () => Box[],
    private ctx: () => Omit<Ctx, 'after'>,
    /** 椅子を、座っている人と一緒に回す。回らない椅子なら false */
    private swivel: (x: number, z: number, dir: number) => boolean,
  ) {
    scene.add(this.group);
  }

  clear() {
    for (const a of this.actors) {
      a.model.dispose();
      a.mark.removeFromParent();
      a.box.off = true;
    }
    for (const s of this.spots) {
      s.mesh.removeFromParent();
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
    }
    this.actors = [];
    this.spots = [];
    this.talk = null;
    this.step = null;
    this.with = null;
    this.after = {};
    this.goalId = this.open = null;
  }
  load(stage: string) {
    this.clear();
    const c = this.ctx();
    for (const npc of NPCS)
      if (npc.stage === stage && (npc.when?.(c.life, c.evening) ?? true) && !c.life.absent.includes(npc.id)) {
        const [x, z, dir] = npc.at?.(c.life, c.evening) ?? [npc.x, npc.z, npc.dir],
          def = { ...npc, x, z, dir },
          model = def.model(),
          box: Box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, person: true },
          mark = new THREE.Sprite(this.mark);
        mark.visible = false;
        mark.renderOrder = 6;
        const a: Actor = {
          def,
          model,
          box,
          mark,
          x: def.x,
          z: def.z,
          dir: def.dir,
          home: def.dir,
          pose: def.pose,
          shown: true,
          out: false,
        };
        this.place(a, def.x, def.z, def.dir, def.pose);
        model.pose(def.pose ?? 'stand', 0, 999);
        model.update(1);
        this.boxes().push(box);
        this.group.add(model.group, mark);
        this.actors.push(a);
      }
    for (const def of SPOTS)
      if (def.stage === stage) {
        const mesh = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.56, 24).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0xffc81e, transparent: true, opacity: 0.9, depthWrite: false }),
        );
        mesh.position.set(def.x, 0.05, def.z);
        mesh.renderOrder = 4;
        mesh.visible = false;
        this.group.add(mesh);
        this.spots.push({ def, mesh, shown: false });
      }
  }
  /** 人を移す */
  place(a: Actor, x: number, z: number, dir: number, pose?: string) {
    const r = a.def.boss ? 0.55 : 0.3;
    a.x = x;
    a.z = z;
    a.dir = a.home = dir;
    a.pose = pose;
    Object.assign(a.box, { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    a.model.group.position.set(x, 0, z);
    a.model.group.rotation.y = dir;
  }
  /** 元の場所へ戻す */
  home(a: Actor) {
    this.place(a, a.def.x, a.def.z, a.def.dir, a.def.pose);
  }
  /** 早退した人を消す */
  refresh() {
    for (const a of this.actors) {
      a.shown = !a.out;
      a.model.group.visible = a.shown;
      a.box.off = !a.shown;
      if (!a.shown) a.mark.visible = false;
    }
  }
  actor(id: string | null) {
    return this.actors.find((a) => a.def.id === id);
  }
  /** 同じ集団の、まだここにいる人 */
  party(a: Actor) {
    return a.def.party ? this.actors.filter((q) => q.def.party === a.def.party && !q.out) : [];
  }
  point(id: string): { x: number; z: number; y: number } | null {
    const a = this.actor(id),
      s = SPOTS.find((q) => q.id === id);
    return a ? { x: a.x, z: a.z, y: a.model.height + 0.45 } : s ? { x: s.x, z: s.z, y: 1.4 } : null;
  }

  near(x: number, z: number): Target | null {
    const spot = this.spots
      .map((s) => ({ s, d: s.shown ? Math.hypot(s.def.x - x, s.def.z - z) : Infinity }))
      .sort((a, b) => a.d - b.d)[0];
    if (spot && spot.d < (spot.s.def.stage === 'home' ? 1 : 1.5)) return { kind: 'spot', s: spot.s };
    let best: Target | null = null,
      bd = Infinity;
    for (const a of this.actors)
      if (a.shown) {
        const d = Math.hypot(a.x - x, a.z - z) - (a.def.boss ? 0.5 : 0);
        if (d < 2.4 && d < bd) {
          bd = d;
          best = { kind: 'npc', a };
        }
      }
    return best;
  }
  /** 拳の届く所にいる人 */
  inReach(x: number, z: number, dir: number, reach: number): Actor | null {
    let best: Actor | null = null,
      bd = reach;
    for (const a of this.actors)
      if (a.shown) {
        const d = Math.hypot(a.x - x, a.z - z) - 0.35;
        if (d < bd && (d < 0.4 || angDiff(dirTo(x, z, a.x, a.z), dir) < 1.15)) {
          bd = d;
          best = a;
        }
      }
    return best;
  }

  // --- 会話 ---
  begin(t: (c: Ctx) => Talk, a: Actor | null) {
    this.after = {};
    this.with = a;
    this.talk = t({ ...this.ctx(), after: this.after });
    this.next(0);
  }
  /** 次の台詞へ。終わったら null */
  next(choice: number): Step | null {
    const r = this.talk?.next(choice);
    this.step = r && !r.done ? r.value : null;
    if (!this.step) this.talk = null;
    return this.step;
  }
  end(): After {
    const a = this.after;
    this.after = {};
    this.with = null;
    this.step = null;
    return a;
  }

  update(dt: number, t: number, p: { x: number; z: number }, cam: { x: number; z: number }, seated = false) {
    // 細かい形で描くのは、カメラに近い2人まで
    const range = (a: Actor) => (a.shown ? Math.hypot(a.x - cam.x, a.z - cam.z) : Infinity);
    let first = Infinity,
      second = Infinity;
    for (const a of this.actors) {
      const r = range(a);
      if (r < first) [first, second] = [r, first];
      else if (r < second) second = r;
    }
    // のけぞりが終わったら、滑った分を元の場所へ戻す
    if (!this.struck && this.reel) {
      this.reel = 0;
      for (const a of this.actors) a.model.group.position.set(a.x, 0, a.z);
    }
    for (const a of this.actors) {
      if (!a.shown) continue;
      const d = Math.hypot(a.x - p.x, a.z - p.z),
        g = a.model.group,
        me = this.with === a,
        talking = this.step !== null;
      const far = range(a),
        back = !talking && !seated && (a.x - cam.x) * (p.x - cam.x) + (a.z - cam.z) * (p.z - cam.z) < 0;
      const up = this.lift(a.x, a.z);
      g.position.y = up;
      g.visible = far < 36 && Math.abs(up) < 4 && !back && (far > 1.1 || me);
      a.model.portrait = me;
      a.model.detail(me || (far < 5.5 && far <= second));
      const saga = this.sagaId === a.def.id;
      a.mark.material = saga ? this.star : this.mark;
      a.mark.visible = (saga || this.goalId === a.def.id) && !talking && g.visible;
      if (a.mark.visible) {
        const s = 0.42 + Math.min(0.9, far * 0.018);
        a.mark.scale.setScalar(s);
        a.mark.position.set(a.x, up + a.model.height + 0.3 + s / 2 + Math.sin(t * 4) * 0.06, a.z);
      }
      if (!g.visible) continue;
      // 近づくとこちらを向き、話している間は身振りと口を付ける
      const sit = a.pose === 'sitWork' || a.pose === 'sit';
      let want = me || (d < 2.6 && !sit) ? dirTo(a.x, a.z, p.x, p.z) : a.home;
      // 座ったままこちらを向くときは、椅子ごと回る。回らない椅子では、体をひねれる分だけ
      if (sit && me && !this.swivel(a.x, a.z, a.dir)) {
        const twist = Math.atan2(Math.sin(want - a.home), Math.cos(want - a.home));
        want = a.home + Math.max(-0.5, Math.min(0.5, twist));
      }
      if (Math.abs(angDiff(a.dir, want)) > 0.02) {
        a.dir = turnTo(a.dir, want, (sit ? 3 : 5) * dt);
        if (sit) this.swivel(a.x, a.z, a.dir);
      }
      g.rotation.y = a.dir;
      const speak = me && this.step?.k === 'say' && this.step.who.startsWith(a.def.name);
      a.model.talking = speak || (a.pose === 'call' && d < 9);
      if (a === this.struck) {
        // 斬られて、浮きながら後ろへ吹き飛ぶ
        this.reel += dt;
        const k = Math.min(0.62, this.reel),
          back = 2.4 * k;
        g.position.y = up + Math.max(0, 2.9 * k - 5 * k * k);
        g.position.x = a.x - Math.sin(a.dir) * back;
        g.position.z = a.z - Math.cos(a.dir) * back;
        a.model.pose('knock', 0.06 + k * 0.5, 40);
        a.model.update(dt);
        continue;
      }
      a.model.pose(
        sit
          ? me
            ? 'sitTalk'
            : a.pose!
          : speak && !a.pose
            ? Math.sin(t * 1.3 + a.x) > -0.2
              ? 'talk'
              : 'stand'
            : (a.pose ?? 'stand'),
        t + a.x,
        8,
      );
      a.model.update(dt);
    }
    for (const s of this.spots) {
      s.shown = s.def.stage === 'home' ? !seated : s.def.id === this.open;
      s.mesh.visible = s.shown;
      if (s.shown) s.mesh.scale.setScalar((s.def.stage === 'home' ? 0.6 : 1) + Math.sin(t * 5) * 0.1);
    }
  }
}
