import type { Room } from '../life/room';
import * as THREE from 'three';
import { floorAt } from '../config/hall';
import type { PropKind, StageDef } from '../config/stages';
import { WEAPONS, type WeaponId } from '../config/weapons';
import { GeoBag } from '../render/geo';
import { outlineMaterial, toonMaterial } from '../render/materials';
import { weaponGeometry } from '../render/models';
import { repeatTexture } from '../render/textures';
import { resolve, type Box, type Point } from './collision';
import { PROPS, type PropSpec } from './props';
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
  index: number;
  wobble: number;
  child?: Prop;
}
export interface Pickup {
  id: WeaponId;
  x: number;
  z: number;
  mesh: THREE.Group;
  durability: number;
  vy: number;
  y: number;
}
export interface Vending {
  x: number;
  z: number;
  used: boolean;
  mesh: THREE.Group;
  glow: THREE.MeshBasicMaterial;
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** 1ステージ分の見た目・当たり・置物を持つ */
export class Stage {
  readonly group = new THREE.Group();
  readonly bounds: Box;
  readonly boxes: Box[] = [];
  props: Prop[] = [];
  pickups: Pickup[] = [];
  vendings: Vending[] = [];
  private scenery: ReturnType<typeof buildScenery>;
  private inst = new Map<PropKind, [THREE.InstancedMesh, THREE.InstancedMesh]>();
  private gates: THREE.Mesh[] = [];
  private exitPad: THREE.Mesh;
  private doorOpen = 0;
  private litCount = 0;
  locked: [number, number] | null = null;
  private lockedX: [number, number] | null = null;
  doorState: 'none' | 'closed' | 'opening' | 'open' = 'none';
  private toon = toonMaterial();
  private line = outlineMaterial(0.022);
  private o = new THREE.Object3D();

  constructor(
    readonly def: StageDef,
    evening = false,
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
        index: this.props.filter((q) => q.kind === p.kind).length,
        wobble: 0,
      };
      if (p.kind === 'monitor') this.props[this.props.length - 1].child = prop;
      this.props.push(prop);
    }
    for (const kind of new Set(this.props.map((p) => p.kind))) {
      const n = this.props.filter((p) => p.kind === kind).length,
        g = PROPS[kind].geo();
      const a = new THREE.InstancedMesh(g, this.toon, n),
        b = new THREE.InstancedMesh(g, this.line, n);
      a.frustumCulled = b.frustumCulled = false;
      this.group.add(a, b);
      this.inst.set(kind, [a, b]);
    }
    this.props.forEach((p) => this.place(p));

    for (const w of def.weapons) this.dropWeapon(w.id, w.x, w.z, WEAPONS[w.id].durability);
    for (const v of def.vending) {
      const s = v.x > 0 ? -Math.PI / 2 : Math.PI / 2,
        g = new GeoBag()
          .box(1.1, 2.0, 0.75, 0xd82838, { p: [0, 1, 0] })
          .box(0.95, 0.9, 0.05, 0x18202c, { p: [0, 1.4, 0.37] })
          .box(0.7, 0.2, 0.05, 0x18202c, { p: [0, 0.35, 0.37] });
      for (let i = 0; i < 8; i++)
        g.box(0.13, 0.26, 0.06, [0x40e060, 0x40a0ff, 0xffd020, 0xff70a0][i % 4], {
          p: [-0.33 + (i % 4) * 0.22, 1.6 - Math.floor(i / 4) * 0.42, 0.4],
        });
      const mesh = new THREE.Group(),
        geo = g.build(),
        glow = new THREE.MeshBasicMaterial({ color: 0x80ffd0, transparent: true, opacity: 0.35, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 24).rotateX(-Math.PI / 2), glow);
      ring.position.set(0, 0.03, 0.7);
      mesh.add(new THREE.Mesh(geo, this.toon), new THREE.Mesh(geo, this.line), ring);
      mesh.position.set(v.x, this.level(v.x, v.z), v.z);
      mesh.rotation.y = s;
      this.group.add(mesh);
      this.boxes.push({ minX: v.x - 0.38, maxX: v.x + 0.38, minZ: v.z - 0.55, maxZ: v.z + 0.55 });
      this.vendings.push({ x: v.x, z: v.z, used: false, mesh, glow });
    }
    const tape = repeatTexture(
      (g, s) => {
        g.fillStyle = '#ffd400';
        g.fillRect(0, 0, s, s);
        g.fillStyle = '#181010';
        for (let i = -1; i < 3; i++) {
          g.beginPath();
          g.moveTo(i * 64, s);
          g.lineTo(i * 64 + 32, s);
          g.lineTo(i * 64 + 96, 0);
          g.lineTo(i * 64 + 64, 0);
          g.fill();
        }
      },
      def.half * 2,
      1,
    );
    for (let i = 0; i < (def.arenaX ? 4 : 2); i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(def.half * 2, 0.3),
        new THREE.MeshBasicMaterial({ map: tape, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
      );
      m.position.y = 0.75;
      m.visible = false;
      this.gates.push(m);
      this.group.add(m);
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

  /** 床の高さ。街のビルの中だけ 0 以外になる */
  level(x: number, z: number) {
    return this.def.theme === 'akiba' ? floorAt(x, z) : 0;
  }
  /**
   * 主人公のいる階。人・技・カメラは常に高さ0を床として動かし、代わりに景色を下げる。
   * こうすると、戦いや演出の側は階を知らなくてよい
   */
  base = 0;
  rise(x: number, z: number) {
    this.base = this.level(x, z);
    this.group.position.y = -this.base;
  }
  /** 主人公の床から見た、その場所の床の高さ */
  lift(x: number, z: number) {
    return this.level(x, z) - this.base;
  }

  private place(p: Prop) {
    const [a, b] = this.inst.get(p.kind)!;
    if (!p.alive) {
      a.setMatrixAt(p.index, ZERO);
      b.setMatrixAt(p.index, ZERO);
    } else {
      this.o.position.set(p.x, this.level(p.x, p.z), p.z);
      this.o.rotation.set(Math.sin(p.wobble * 40) * p.wobble * 0.25, p.rot, Math.cos(p.wobble * 34) * p.wobble * 0.2);
      this.o.updateMatrix();
      a.setMatrixAt(p.index, this.o.matrix);
      b.setMatrixAt(p.index, this.o.matrix);
    }
    a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
  }

  /** 壊れたら true */
  damageProp(p: Prop, dmg: number): boolean {
    if (!p.alive) return false;
    p.hp -= dmg;
    p.wobble = 0.3;
    if (p.hp <= 0) {
      p.alive = false;
      if (p.box) p.box.off = true;
    }
    this.place(p);
    return !p.alive;
  }

  lock(range: [number, number] | null, x: [number, number] | null = null) {
    this.locked = range;
    this.lockedX = range ? x : null;
    const [x0, x1] = x ?? [-this.def.half, this.def.half];
    this.gates.forEach((g, i) => {
      g.visible = !!range;
      if (!range) return;
      if (i < 2) {
        g.position.set((x0 + x1) / 2, 0.75, range[i]);
        g.scale.x = (x1 - x0) / (this.def.half * 2);
      } else {
        g.visible = !!x;
        g.rotation.y = Math.PI / 2;
        g.position.set(i === 2 ? x0 : x1, 0.75, (range[0] + range[1]) / 2);
        g.scale.x = (range[1] - range[0]) / (this.def.half * 2);
      }
    });
  }
  /** 今動ける範囲 */
  /** all は結界の中で全部、roof は必殺技の間だけ天井を隠す */
  hide(all: boolean, roof: boolean) {
    this.group.visible = !all;
    if (roof === this.roofOff) return;
    this.roofOff = roof;
    this.group.traverse((o) => {
      if (o.userData.roof) o.visible = !roof;
    });
  }
  private roofOff = false;
  area(): Box {
    const b = this.bounds;
    let minZ = b.minZ;
    if (this.doorState === 'closed' || this.doorState === 'opening') minZ = this.def.crestDoorZ! + 0.3;
    if (!this.locked) return minZ === b.minZ ? b : { ...b, minZ };
    return {
      minX: this.lockedX?.[0] ?? b.minX,
      maxX: this.lockedX?.[1] ?? b.maxX,
      minZ: Math.max(minZ, this.locked[0]),
      maxZ: this.locked[1],
    };
  }
  move(p: Point, r: number) {
    const h = resolve(p, r, this.boxes, this.area());
    if (this.scenery.ground?.push(p, r)) h.wall = true;
    return h;
  }
  /** 街の建物の中か */
  get ground() {
    return this.scenery.ground;
  }
  takeWalker(x: number, z: number, r: number, peek = false) {
    return this.scenery.takeWalker?.(x, z, r, peek) ?? null;
  }

  dropWeapon(id: WeaponId, x: number, z: number, durability: number) {
    const g = weaponGeometry(id),
      mesh = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.62, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    ring.position.y = 0.02;
    mesh.add(new THREE.Mesh(g, this.toon), new THREE.Mesh(g, this.line), ring);
    const p = { x, z };
    resolve(p, 0.45, this.boxes, this.bounds);
    mesh.position.set(p.x, this.level(p.x, p.z), p.z);
    this.group.add(mesh);
    this.pickups.push({ id, x: p.x, z: p.z, mesh, durability, vy: 0, y: 0 });
  }
  removePickup(p: Pickup) {
    this.pickups = this.pickups.filter((q) => q !== p);
    p.mesh.removeFromParent();
    (p.mesh.children[0] as THREE.Mesh).geometry.dispose();
    const ring = p.mesh.children[2] as THREE.Mesh;
    ring.geometry.dispose();
    (ring.material as THREE.Material).dispose();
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
    const c = this.scenery.crests ?? [];
    for (; this.litCount < Math.min(n, c.length); this.litCount++)
      c[this.litCount].color.copy(c[this.litCount].userData.lit as THREE.Color);
    return this.litCount;
  }
  openDoor(instant = false) {
    if (this.doorState === 'none') return;
    if (instant) {
      this.lightCrests(3);
      this.doorState = 'open';
      this.doorOpen = 1;
      if (this.scenery.door) this.scenery.door.position.y = -4.4;
    } else if (this.doorState === 'closed') this.doorState = 'opening';
  }

  update(t: number, dt: number, view?: View) {
    this.scenery.update(t, dt, view);
    for (const p of this.props)
      if (p.wobble > 0) {
        p.wobble = Math.max(0, p.wobble - dt);
        if (p.alive) this.place(p);
      }
    for (const p of this.pickups) {
      p.mesh.children[0].rotation.y = p.mesh.children[1].rotation.y = t * 1.2;
      p.mesh.children[0].position.y = p.mesh.children[1].position.y = 0.12 + Math.sin(t * 3) * 0.06;
    }
    for (const v of this.vendings) v.glow.opacity = v.used ? 0 : 0.35 + Math.sin(t * 4) * 0.2;
    if (this.exitPad.visible) this.exitPad.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
    if (this.doorState === 'opening') {
      this.doorOpen += dt / 1.1;
      if (this.scenery.door) this.scenery.door.position.y = -4.4 * Math.min(1, this.doorOpen) ** 2;
      if (this.doorOpen >= 1) this.doorState = 'open';
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const p of [...this.pickups]) this.removePickup(p);
    this.scenery.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        if (m.material !== this.toon && m.material !== this.line) {
          const mat = m.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.toon.dispose();
    this.line.dispose();
  }
}
