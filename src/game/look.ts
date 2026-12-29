import type { World } from '../combat/world';
import { AVATAR_IDS, AVATARS, type AvatarId } from '../config/avatars';
import { DYE_IDS, DYES, type DyeId } from '../config/dyes';
import { HAIR_IDS, HAIRS, type HairId } from '../config/hairs';
import { HERO_IDS, HEROES, OUTFIT_IDS, OUTFITS, type HeroId, type OutfitId } from '../config/heroes';
import { HOME } from '../config/turns';
import type { Life } from '../life/life';
import { Springs } from '../render/spring';
import type { MenuActions } from '../ui/ui';

/** 見た目を確かめる動き */
export const ACTS = {
  stand: '立つ',
  walk: '歩く',
  run: '走る',
  stop: '急に止まる',
  turn: '振り向く',
  gale: '強い風',
} as const;
export type ActId = keyof typeof ACTS;
/** 寄り方：見る高さ（頭から下へ m）、離れ方 */
export const SHOTS = {
  face: { name: '顔', drop: 0.02, dist: 1 },
  bust: { name: '上半身', drop: 0.28, dist: 1.9 },
  full: { name: '全身', drop: 0.78, dist: 3.5 },
} as const;
export type ShotId = keyof typeof SHOTS;
export const PAGES = { hero: '主人公', model: '顔', hair: '髪型', dye: '髪色', wear: '服装', act: '動き' } as const;
export type PageId = keyof typeof PAGES;

export interface LookView {
  page: PageId;
  items: { id: string; name: string; on: boolean }[];
  shot: ShotId;
  spin: boolean;
}
interface Host {
  world: World;
  life(): Life;
  grown(): void;
  vrm(): MenuActions['vrm'];
}
/** 走り回る円の半径と、速さ（m/秒） */
const ROUND = 2.4,
  PACE: Partial<Record<ActId, number>> = { walk: 1.5, run: 6, stop: 6 };

/** 木人道場の「見た目」：着替えながら、いろいろな動きと角度で姿を確かめる */
export class Look {
  on = false;
  page: PageId = 'model';
  private act: ActId = 'stand';
  private shot: ShotId = 'bust';
  /** 正面からの、見る角度 */ private yaw = 0.35;
  private spin = false;
  private t = 0;
  private a = 0;
  private near = SHOTS.bust.dist as number;
  private drop = SHOTS.bust.drop as number;
  constructor(private h: Host) {}

  open() {
    const { player: p, foes } = this.h.world;
    this.on = true;
    this.t = this.a = 0;
    this.act = 'stand';
    for (const f of foes) f.model.group.visible = false;
    p.stopSpecial();
    p.dropWeapon();
    p.model.neutral();
    this.place(0);
  }
  close() {
    this.on = false;
    Springs.gale = 0;
  }
  choose(id: string) {
    const l = this.h.life(),
      vrm = this.h.vrm();
    if (this.page === 'act') {
      this.act = id as ActId;
      this.t = 0;
      return;
    }
    if (this.page === 'model') {
      if (id === 'off') vrm.off();
      else if (id === 'pick') vrm.pick();
      else vrm.take(id as AvatarId);
      return;
    }
    if (this.page === 'dye') return vrm.dye(id as DyeId);
    if (this.page === 'hair' && id.startsWith('m:')) return vrm.hair(id.slice(2) as AvatarId);
    if (this.page === 'wear' && id === 'own') return vrm.own(true);
    if (this.page === 'hair') vrm.hair('');
    if (this.page === 'wear') vrm.own(false);
    if (this.page === 'hero') l.hero = id as HeroId;
    else if (this.page === 'hair') l.hair = id as HairId;
    else l.outfit = id as OutfitId;
    this.h.grown();
    this.h.world.player.model.closeup = true;
  }
  frame(id: ShotId) {
    this.shot = id;
  }
  /** 指で回す。k は画面の幅に対する割合 */
  rotate(k: number) {
    this.yaw -= k * 5;
    this.spin = false;
  }
  toggleSpin() {
    this.spin = !this.spin;
  }

  update(real: number) {
    const dt = Math.min(real, 0.05);
    this.t += dt;
    this.h.world.time += dt;
    if (this.spin) this.yaw += dt * 0.7;
    this.place(dt);
  }
  private place(dt: number) {
    const { world: w } = this.h,
      p = w.player,
      act = this.act,
      // 急に止まる：走っては止まるのをくり返す
      go = act === 'stop' ? this.t % 3.4 < 1.5 : act === 'walk' || act === 'run',
      v = go ? (PACE[act] ?? 0) : 0;
    this.a += (v / ROUND) * dt;
    p.x = HOME.x + Math.sin(this.a) * ROUND;
    p.z = HOME.z + Math.cos(this.a) * ROUND;
    p.y = 0;
    p.dir = this.a + Math.PI / 2 + (act === 'turn' ? Math.sin(this.t * 4.2) * 1.1 : 0);
    Springs.gale = act === 'gale' ? 0.55 + 0.35 * Math.sin(this.t * 1.7) : 0;
    p.model.pose(go ? (act === 'walk' ? 'walk' : 'run') : 'stand', this.t, 14);
    p.sync(dt);
    const s = SHOTS[this.shot],
      k = dt ? 1 - Math.exp(-8 * dt) : 1;
    this.near += (s.dist - this.near) * k;
    this.drop += (s.drop - this.drop) * k;
    const y = p.model.height - 0.2 - this.drop;
    w.cam.focus = {
      x: p.x,
      z: p.z,
      y,
      dist: this.near,
      height: y + 0.06,
      side: 0,
      // 振り向く間は、顔の向きに付いて回らない
      yaw: this.a + Math.PI / 2 + this.yaw,
      shift: -0.16,
      hard: true,
    };
    w.cam.update(dt || 1 / 60, p, [], 0);
  }

  view(): LookView {
    const l = this.h.life(),
      vrm = this.h.vrm(),
      mine = vrm.name() && !vrm.id(),
      items = {
        hero: HERO_IDS.map((id) => ({ id, name: HEROES[id].name, on: l.hero === id })),
        model: [
          { id: 'off', name: '主人公', on: !vrm.name() },
          ...AVATAR_IDS.map((id) => ({ id: id as string, name: AVATARS[id].name as string, on: vrm.id() === id })),
          { id: 'pick', name: '自分のVRM', on: !!mine },
        ],
        hair: [
          ...(vrm.id()
            ? []
            : HAIR_IDS.map((id) => ({ id: id as string, name: HAIRS[id].name, on: !vrm.hairId() && l.hair === id }))),
          ...(mine
            ? []
            : AVATAR_IDS.map((id) => ({
                id: `m:${id}`,
                name: AVATARS[id].name as string,
                on: (vrm.hairId() || vrm.id()) === id,
              }))),
        ],
        dye: DYE_IDS.map((id) => ({ id, name: DYES[id].name, on: vrm.dyeId() === id })),
        wear: [
          ...OUTFIT_IDS.map((id) => ({
            id: id as string,
            name: OUTFITS[id].name,
            on: !(vrm.id() && vrm.isOwn()) && l.outfit === id,
          })),
          ...(vrm.id() ? [{ id: 'own', name: 'モデルの服', on: vrm.isOwn() }] : []),
        ],
        act: (Object.keys(ACTS) as ActId[]).map((id) => ({ id, name: ACTS[id], on: this.act === id })),
      }[this.page];
    return { page: this.page, items, shot: this.shot, spin: this.spin };
  }
}
