import type { Room } from '../life/room';
import * as THREE from 'three';
import { floorAt } from '../config/hall';
import type { PropKind, StageDef } from '../config/stages';
import { toonMaterial } from '../render/materials';
import { monoGeometry } from '../render/mono';
import { caster } from '../render/shade';
import { FIELD } from '../render/tier';
import { resolve, type Box, type Point } from './collision';
import { CITY_LIGHTS } from './night';
import { vendingModel } from './models';
import { PROPS, type PropSpec } from './props';
import { ARENA_R, CLEAR_R, type Site } from '../config/arenas';
import { GROUND } from '../render/ground';
import { FloorGlow } from './glow';
import { buildScenery, type View } from './scenery';

export interface Prop {
  kind: PropKind;
  spec: PropSpec;
  x: number;
  z: number;
  rot: number;
  hp: number;
  alive: boolean;
  box: Box | null;
  wobble: number;
  child?: Prop;
}
export interface Vending {
  x: number;
  z: number;
  used: boolean;
  mesh: THREE.Group;
  glow: THREE.MeshBasicMaterial;
}

/** 1ステージ分の見た目・当たり・置物を持つ */
export class Stage {
  readonly group = new THREE.Group();
  readonly bounds: Box;
  readonly boxes: Box[] = [];
  props: Prop[] = [];
  vendings: Vending[] = [];
  private scenery: ReturnType<typeof buildScenery>;
  private inst = new Map<PropKind, [THREE.InstancedMesh, THREE.InstancedMesh]>();
  private exitPad: THREE.Mesh;
  private doorOpen = 0;
  private litCount = 0;
  doorState: 'none' | 'closed' | 'opening' | 'open' = 'none';
  private toon = toonMaterial();
  /** 1つだけ置く物の塗り。群れと分けて、描くたびの命令の選び直しを防ぐ */ private solo = toonMaterial();
  private o = new THREE.Object3D();
  /** まだ何も壊れておらず、作ったときのままか。同じ場所から始めるなら、作り直さずに使い回せる */ fresh = true;
  /** 街を動かすコマか、動かしていない時間（秒） */ private beat = false;
  private late = 0;
  /** 技の光を受ける床 */ readonly lit = new FloorGlow();
  /** 戦っている間の、場の中心 */ site: Site | null = null;

  constructor(
    readonly def: StageDef,
    readonly evening = false,
    room?: Room,
  ) {
    this.bounds = { minX: def.minX ?? -def.half, maxX: def.half, minZ: def.zMin, maxZ: def.zMax };
    this.scenery = buildScenery(def, evening, room);
    this.group.add(this.scenery.group);
    this.boxes.push(...this.scenery.boxes);

    const list: StageDef['props'] = [];
    for (const p of def.props) {
      list.push(p);
      if (p.kind === 'desk') list.push({ ...p, kind: 'monitor' });
    }
    for (const p of list) {
      const spec = PROPS[p.kind],
        rot = p.rot ?? 0,
        turned = Math.abs(Math.sin(rot)) > 0.7;
      const w = (turned ? spec.d : spec.w) / 2,
        d = (turned ? spec.w : spec.d) / 2;
      const box = spec.solid ? { minX: p.x - w, maxX: p.x + w, minZ: p.z - d, maxZ: p.z + d } : null;
      if (box) this.boxes.push(box);
      const prop: Prop = {
        kind: p.kind,
        spec,
        x: p.x,
        z: p.z,
        rot,
        hp: spec.hp,
        alive: true,
        box,
        wobble: 0,
      };
      if (p.kind === 'monitor') this.props[this.props.length - 1].child = prop;
      this.props.push(prop);
    }
    for (const kind of new Set(this.props.map((p) => p.kind))) {
      const n = this.props.filter((p) => p.kind === kind).length,
        g = this.tone(PROPS[kind].geo());
      const a = new THREE.InstancedMesh(g, this.toon, n);
      a.frustumCulled = false;
      const c = caster(new THREE.InstancedMesh(g, undefined, n));
      c.instanceMatrix = a.instanceMatrix;
      c.frustumCulled = false;
      this.group.add(a, c);
      this.inst.set(kind, [a, c]);
    }
    this.fill();
    this.group.add(this.lit.mesh);

    const vending = def.vending.length ? this.tone(vendingModel()) : null!;
    for (const v of def.vending) {
      const s = v.x > 0 ? -Math.PI / 2 : Math.PI / 2;
      const mesh = new THREE.Group(),
        geo = vending,
        glow = new THREE.MeshBasicMaterial({ color: 0x80ffd0, transparent: true, opacity: 0.35, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 24).rotateX(-Math.PI / 2), glow);
      ring.position.set(0, 0.03, 0.7);
      mesh.add(new THREE.Mesh(geo, this.solo), caster(new THREE.Mesh(geo)), ring);
      mesh.position.set(v.x, this.level(v.x, v.z), v.z);
      mesh.rotation.y = s;
      this.group.add(mesh);
      this.boxes.push({ minX: v.x - 0.38, maxX: v.x + 0.38, minZ: v.z - 0.55, maxZ: v.z + 0.55 });
      this.vendings.push({ x: v.x, z: v.z, used: false, mesh, glow });
    }
    this.exitPad = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.4, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffe040, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.exitPad.position.y = 0.06;
    this.exitPad.renderOrder = 4;
    this.exitPad.visible = false;
    this.group.add(this.exitPad);
    if (def.crestDoorZ !== undefined) this.doorState = 'closed';
  }

  /** 18階は、備品も白・灰・黒・青だけにそろえる */
  private tone(g: THREE.BufferGeometry) {
    return this.def.theme === 'office' ? monoGeometry(g.clone()) : g;
  }

  /** 床の高さ。街のビルの中だけ 0 以外になる */
  level(x: number, z: number) {
    return this.def.theme === 'akiba' ? floorAt(x + (this.site?.x ?? 0), z + (this.site?.z ?? 0)) : 0;
  }
  /**
   * 主人公のいる階。人・技・カメラは常に高さ0を床として動かし、代わりに景色を下げる。
   * こうすると、戦いや演出の側は階を知らなくてよい
   */
  base = 0;
  rise(x: number, z: number) {
    this.base = this.level(x, z);
    this.group.position.set(-(this.site?.x ?? 0), -this.base, -(this.site?.z ?? 0));
  }
  /** ここで戦う。場の中心が原点に来るよう景色をずらし、中の物と人をどける。null で元へ戻す */
  fight(site: Site | null) {
    this.site = site;
    this.lit.mesh.visible = !!site;
    if (site) this.lit.mesh.position.set(site.x, this.level(0, 0) + GROUND.glow, site.z);
    this.scenery.loft?.(!!site);
    this.open(false);
    this.rise(0, 0);
  }
  /** 主人公が y まで跳び上がったように見せる。人は動かさず、景色を下げる */
  hoist(y: number) {
    this.group.position.y = -y;
    const lights = this.group.getObjectByName(CITY_LIGHTS);
    if (lights) lights.visible = y > 30;
  }
  night() {
    this.scenery.night?.();
  }
  open(on: boolean) {
    this.scenery.open?.(on);
  }
  /** 主人公の床から見た、その場所の床の高さ */
  lift(x: number, z: number) {
    return this.level(x, z) - this.base;
  }

  /** カメラに映る備品だけを並べる。view が無ければ全部 */
  /** カメラからこの距離より近い備品は描かない。戦いのカメラは備品の間も通るので、画面をふさがせない */ clear = 0;
  private fill(v?: View) {
    // 近い順に並べ、影の形は 10m までの分だけ描く。輪郭の線は、画面全体の線描きが受け持つ
    const far = (p: Prop) => (v ? Math.hypot(p.x - v.x, p.z - v.z) : 0),
      list = this.props.filter((p) => p.alive && !this.inRing(p)).sort((p, q) => far(p) - far(q));
    for (const q of v ? this.vendings : []) {
      const d = Math.hypot(q.x - v!.x, q.z - v!.z);
      q.mesh.visible = d > this.clear && !this.inRing(q);
      q.mesh.children[1].visible = d < 10;
    }
    for (const [kind, [a, c]] of this.inst) {
      let n = 0,
        cast = 0;
      for (const p of list) {
        if (p.kind !== kind || (v && far(p) < this.clear)) continue;
        if (v) {
          const dx = p.x - v.x,
            dz = p.z - v.z,
            ahead = dx * v.fx + dz * v.fz;
          if (ahead < -3 || ahead > 60 || Math.abs(dx * v.fz - dz * v.fx) > Math.max(0, ahead) * v.wide + 3) continue;
        }
        this.o.position.set(p.x, this.level(p.x, p.z), p.z);
        this.o.rotation.set(Math.sin(p.wobble * 40) * p.wobble * 0.25, p.rot, Math.cos(p.wobble * 34) * p.wobble * 0.2);
        this.o.updateMatrix();
        a.setMatrixAt(n++, this.o.matrix);
        if (far(p) < 10) cast = n;
      }
      [a.count, c.count] = [n, cast];
      for (const m of [a, c]) m.visible = m.count > 0;
      a.instanceMatrix.needsUpdate = true;
    }
  }

  private inRing(p: Point) {
    return !!this.site && Math.hypot(p.x - this.site.x, p.z - this.site.z) < CLEAR_R;
  }

  /** 壊れたら true */
  damageProp(p: Prop, dmg: number): boolean {
    this.fresh = false;
    if (!p.alive) return false;
    p.hp -= dmg;
    p.wobble = 0.3;
    if (p.hp <= 0) {
      p.alive = false;
      if (p.box) p.box.off = true;
    }
    return !p.alive;
  }

  /** all は結界の中や戦いの間に全部、roof は奥義の間だけ天井を隠す */
  hide(all: boolean, roof: boolean) {
    this.group.visible = !all;
    if (roof === this.roofOff) return;
    this.roofOff = roof;
    this.group.traverse((o) => {
      if (o.userData.roof) o.visible = !roof;
    });
  }
  private roofOff = false;
  /** 今動ける範囲 */
  area(): Box {
    const b = this.bounds;
    return this.doorState === 'closed' || this.doorState === 'opening' ? { ...b, minZ: this.def.crestDoorZ! + 0.3 } : b;
  }
  move(p: Point, r: number) {
    if (this.site) {
      // 戦いの場は丸い
      const d = Math.hypot(p.x, p.z),
        R = ARENA_R - r,
        wall = d > R;
      if (wall) {
        p.x *= R / d;
        p.z *= R / d;
      }
      return { wall, box: null };
    }
    const h = resolve(p, r, this.boxes, this.area());
    if (this.scenery.ground?.push(p, r)) h.wall = true;
    return h;
  }
  /**
   * カメラの置き場所を選ぶための目。返す関数は、from から to へ、机や壁に当たらずに見通せる距離（m）を測る。
   * 机や備品は、ふだん画面に映る分しか並べていないので、測る前に全部を置き直す（次のコマで元に戻る）
   */
  sight(): (from: THREE.Vector3, to: THREE.Vector3) => number {
    this.fill();
    this.scenery.update?.(0, 0);
    const ray = new THREE.Raycaster(),
      L: THREE.Object3D[] = [];
    this.group.updateMatrixWorld();
    this.group.traverseVisible((o) => {
      const m = o as THREE.InstancedMesh;
      // 影だけの形と、骨で動く人は、当たりを正しく測れない
      if (!m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || m.userData.step || !m.layers.test(ray.layers)) return;
      if (m.isInstancedMesh) m.computeBoundingSphere();
      L.push(m);
    });
    return (from, to) => {
      ray.far = from.distanceTo(to);
      ray.set(from, to.clone().sub(from).normalize());
      return ray.intersectObjects(L, false)[0]?.distance ?? ray.far;
    };
  }
  /** 座っている人の向きに、椅子を回す。回せる椅子が無ければ false */
  swivel(x: number, z: number, dir: number): boolean {
    const c = this.props.find((p) => p.kind === 'chair' && p.alive && Math.hypot(p.x - x, p.z - z) < 0.45);
    if (c) c.rot = dir;
    return !!c;
  }
  /** 自宅の湯気 */
  get steam() {
    return this.scenery.steam;
  }
  /** シャワーの磨りガラス越しに見える主人公 */
  get shadow() {
    return this.scenery.shadow;
  }
  /** テレビの番組 */
  get tv() {
    return this.scenery.tv;
  }
  /** 猫の世話の道具 */
  get cares() {
    return this.scenery.cares;
  }
  get tools() {
    return this.scenery.tools;
  }
  get glass() {
    return this.scenery.glass;
  }
  get book() {
    return this.scenery.book;
  }
  tuck(on: boolean, thick = 1) {
    this.scenery.tuck?.(on, thick);
  }
  /** 街の建物の中か */
  get ground() {
    return this.scenery.ground;
  }
  takeWalker(x: number, z: number, r: number, peek = false) {
    if (!peek) this.fresh = false;
    return this.scenery.takeWalker?.(x, z, r, peek) ?? null;
  }

  /** 今使える出入口に輪を出す */
  showExit(d: { x: number; z: number } | null) {
    this.exitPad.visible = !!d;
    if (d) {
      this.exitPad.position.set(d.x, this.level(d.x, d.z) + 0.06, d.z);
    }
  }

  /** 紋章を灯して扉を開ける */
  lightCrests(n: number): number {
    if (n) this.fresh = false;
    const c = this.scenery.crests ?? [];
    for (; this.litCount < Math.min(n, c.length); this.litCount++)
      c[this.litCount].color.copy(c[this.litCount].userData.lit as THREE.Color);
    return this.litCount;
  }
  openDoor(instant = false) {
    this.fresh = false;
    if (this.doorState === 'none') return;
    if (instant) {
      this.lightCrests(3);
      this.doorState = 'open';
      this.doorOpen = 1;
      if (this.scenery.door) this.scenery.door.position.y = -4.4;
    } else if (this.doorState === 'closed') this.doorState = 'opening';
  }

  update(t: number, dt: number, v?: View) {
    const c = this.site,
      view = v && c ? { ...v, x: v.x + c.x, z: v.z + c.z, px: v.px + c.x, pz: v.pz + c.z, ring: c } : v;
    this.lit.update(dt);
    // 街の人や車は、2コマに1回だけ動かす
    this.late += dt;
    if ((this.beat = !this.beat)) {
      this.scenery.update(t, this.late, view);
      this.late = 0;
    }
    for (const p of this.props) if (p.wobble > 0) p.wobble = Math.max(0, p.wobble - dt);
    this.fill(view);
    for (const v of this.vendings) v.glow.opacity = v.used ? 0 : 0.35 + Math.sin(t * 4) * 0.2;
    if (this.exitPad.visible) this.exitPad.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
    if (this.doorState === 'opening') {
      this.doorOpen += dt / 1.1;
      if (this.scenery.door) this.scenery.door.position.y = -4.4 * Math.min(1, this.doorOpen) ** 2;
      if (this.doorOpen >= 1) this.doorState = 'open';
    }
  }

  private lands: THREE.Object3D[] | null = null;
  /** 地面にあたる、平らで広い形。建物と別の細かさで描くために分ける */
  get land(): THREE.Object3D[] {
    if (this.lands) return this.lands;
    const L: THREE.Object3D[] = [],
      b = new THREE.Box3(),
      s = new THREE.Vector3();
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (!m.layers.isEnabled(0)) return;
      // 地面に重ねる光や影は、広さによらず地面と一緒に描く
      const over = (m.material as THREE.Material).transparent;
      if (!m.geometry.attributes.position?.count) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      b.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld).getSize(s);
      if (s.y > 0.8 || (!over && s.x * s.z < 60) || b.min.y > (over ? 0.6 : 1)) return;
      m.layers.enable(FIELD);
      L.push(m);
    });
    return (this.lands = L);
  }
  dispose() {
    this.group.removeFromParent();
    this.scenery.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        if (m.material !== this.toon && m.material !== this.solo) {
          const mat = m.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.toon.dispose();
    this.solo.dispose();
  }
}
