import { store } from '../save/save';
import { journal } from '../core/journal';
import type { Screen } from '../ui/screen';
import type { World } from '../combat/world';
import type { Command } from '../battle/fight';
import { Mob } from '../battle/foe';
import { RANK_MAX } from '../config/arms';
import { elementOf, type ElementId } from '../config/elements';
import { describe, GRAND_TECH, STYLES } from '../config/moves';
import { BREAK, HOME, RANKS } from '../config/turns';
import { WEAPONS, type GearId } from '../config/weapons';
import { armState } from '../life/arms';
import { newLife, type Life } from '../life/life';
import { empower, perfect } from '../life/plus';
import { dummyModel } from '../render/models';
import { notes, type MoveKey } from '../save/notes';
import { DojoUi, type DojoView } from '../ui/dojoui';
import type { MenuActions } from '../ui/ui';
import { Look } from './look';

export const GEARS = Object.keys(WEAPONS) as GearId[];
/** 再生の速さ */ const RATES = [1, 0.5, 0.25];
/** くり返すとき、次に打つまで（秒） */ const REST = 0.7;

/** 何も失わない、全部を極めた体。保存には残さない */
export function master(): Life {
  const l = empower(newLife(1));
  for (const g of GEARS) {
    armState(l, g);
    perfect(l, g, RANK_MAX);
  }
  return l;
}

interface Host {
  world: World;
  life(): Life;
  /** 持ち物の変化を体に反映する */ grown(): void;
  /** 奥義の前の映像を打ち切る */ cut(): void;
  leave(): void;
  /** 画質の設定を変えた */ tuned(): void;
  vrm(): MenuActions['vrm'];
}

/** 木人道場：木人を相手に、全ての武器と技を好きなだけ試し、気づいたことを書き残す */
export class Dojo {
  on = false;
  /** 止めている */ frozen = false;
  /** 止めたまま進める、残りのコマ数 */ steps = 0;
  private rateI = 0;
  private loop = false;
  private last: MoveKey | null = null;
  private want: MoveKey | null = null;
  /** 技を選んだ時刻（戦いの時計） */ private from = 0;
  private going = false;
  private rest = 0;
  private ui: DojoUi | null = null;
  /** 見た目を確かめる画面 */ readonly look: Look;
  constructor(
    private h: Host,
    private root: HTMLElement,
    private screen: Screen,
  ) {
    this.look = new Look(h);
  }
  get rate() {
    return RATES[this.rateI];
  }
  /** 技を選んでからの秒数 */
  get t() {
    const F = this.h.world.fight;
    return this.last && F ? Math.max(0, F.clock - this.from) : 0;
  }
  get playing() {
    return this.going || !!this.want;
  }

  /** 木人の前に立った */
  begin() {
    const { world: w } = this.h;
    w.practice = 'free';
    this.last = this.want = null;
    this.going = this.frozen = false;
    this.rateI = this.steps = 0;
    this.ui ??= new DojoUi(this.root, this.screen, {
      play: (k) => this.play(k),
      again: () => this.last && this.play(this.last),
      gear: (g) => this.gear(g),
      foes: () => this.crowd(w.foes.length > 1 ? 1 : RANKS.length),
      rate: () => (this.rateI = (this.rateI + 1) % RATES.length),
      loop: () => (this.loop = !this.loop),
      freeze: () => this.freeze(!this.frozen),
      step: () => {
        this.freeze(true);
        this.steps++;
      },
      hold: () => this.freeze(true),
      note: (q) => {
        const s = this.scene();
        if (s) notes.add({ ...s, ...q });
      },
      scene: () => this.scene(),
      leave: () => this.h.leave(),
      look: () => {
        if (this.look.on) {
          this.look.close();
          this.dress();
          return;
        }
        this.freeze(false);
        this.reset();
        this.last = this.want = null;
        this.look.open();
      },
      page: (id) => (this.look.page = id),
      pick: (id) => this.look.choose(id),
      shot: (id) => this.look.frame(id),
      spin: () => this.look.toggleSpin(),
      rotate: (k) => this.look.rotate(k),
      grade: (k, v) => {
        store.data.settings.parts[k] = v;
        this.h.tuned();
      },
      cap: (c) => {
        store.data.settings.cap = c;
        this.h.tuned();
      },
    });
    // 全体攻撃の届き方が分かるよう、始めから大勢を並べる
    this.crowd(RANKS.length);
    this.show();
  }
  stop() {
    if (!this.on) return;
    this.on = this.frozen = false;
    this.look.close();
    this.ui?.close();
    this.ui = null;
  }
  private freeze(on: boolean) {
    this.frozen = on;
    this.steps = 0;
  }

  /** いつでも打てる。途中なら、打ち切って初めの姿からやり直す */
  play(k: MoveKey) {
    this.freeze(false);
    this.reset();
    this.want = this.last = k;
    journal.note(`技 ${this.h.life().gear}:${k}`);
  }
  /** 立ち位置・姿勢・光を、全て初めに戻す */
  private reset() {
    const { world: w } = this.h,
      p = w.player;
    this.h.cut();
    p.stopSpecial();
    p.sheer();
    w.fx.clear();
    w.fx.stop = 0;
    w.fx.slow(1, 0);
    w.combo = 0;
    p.x = HOME.x;
    p.z = HOME.z;
    p.y = 0;
    p.model.neutral();
    p.fight();
    for (const f of w.foes) f.present();
    w.cat.come();
    this.going = false;
    this.rest = 0;
    w.startFight();
  }
  private gear(g: GearId) {
    const l = this.h.life();
    if (l.gear === g) return;
    l.gear = g;
    journal.note(`持ち替え ${g}`);
    if (!l.owned.includes(g)) l.owned.push(g);
    this.dress();
  }
  /** 持ち替えた・着替えた姿で構え直す */
  private dress() {
    const { player: p, fx } = this.h.world;
    this.freeze(false);
    p.stopSpecial();
    this.h.grown();
    p.model.closeup = true;
    p.draw(true);
    fx.blaze.ready(p.model);
    this.last = this.want = null;
    this.reset();
  }
  private crowd(n: number) {
    const { world: w } = this.h;
    while (w.foes.length > n) {
      const f = w.foes.pop()!;
      w.scene.remove(f.model.group);
      f.dispose();
    }
    while (w.foes.length < n) {
      const i = w.foes.length,
        f = new Mob(w, 'mate', ...RANKS[i], i, { model: dummyModel(), name: '木人', bare: true });
      f.steady(BREAK.mob);
      f.model.closeup = true;
      f.present();
      w.foes.push(f);
    }
    this.reset();
  }

  /** 1歩ごとに呼ぶ */
  update(real: number) {
    const F = this.h.world.fight,
      p = this.h.world.player;
    if (!this.on || !F || !this.ui) return;
    if (F.phase === 'command' && !p.special) {
      if (this.going) {
        // 打ち終えて、自分の番が戻った
        this.going = false;
        this.rest = REST;
      }
      if (!this.want && this.loop && this.last && (this.rest -= real) <= 0) {
        this.reset();
        this.want = this.last;
      } else if (this.want) {
        p.gauge = p.gaugeTop;
        p.fury = p.furyTop;
        const no = F.choose(this.command(this.want));
        this.want = null;
        this.from = F.clock;
        this.going = !no;
      }
    }
  }
  /** 毎コマ、止めている間も呼ぶ */
  show() {
    this.ui?.show(this.view());
  }
  private command(k: MoveKey): Command {
    const F = this.h.world.fight!;
    if (k === 'attack') return { kind: 'attack' };
    if (k === 'arte') return { kind: 'special' };
    if (k === 'solo') return { kind: 'tech', m: GRAND_TECH[this.h.world.player.styleId] };
    return { kind: 'tech', m: F.techs[Number(k.slice(1))] };
  }
  /** いまの武器の、全部の技 */
  moves(): { key: MoveKey; name: string; tag: string; note: string; el: ElementId }[] {
    const p = this.h.world.player,
      st = STYLES[p.styleId],
      last = GRAND_TECH[p.styleId],
      arte = p.finisher('arte'),
      el = elementOf(p.styleId);
    return [
      { key: 'attack', name: st.attack.name, tag: '攻撃', note: '', el },
      ...st.techs.map((m, i) => ({
        key: `t${i}` as const,
        name: m.name,
        tag: `技${i + 1}`,
        note: describe(m),
        el: m.element ?? el,
      })),
      { key: 'solo', name: last.name, tag: `技${st.techs.length + 1}`, note: describe(last), el: last.element ?? el },
      { key: 'arte', name: arte.name, tag: '最終奥義', note: arte.read ?? '', el },
    ];
  }
  /** 感想に添える、いまの場面 */
  scene() {
    const { world: w } = this.h,
      p = w.player,
      key = this.last;
    if (!key) return null;
    return {
      build: __BUILD__,
      hero: p.hero,
      gear: p.own,
      key,
      move: this.moves().find((m) => m.key === key)?.name ?? key,
      t: Math.round(this.t * 1000) / 1000,
      phase: p.special ? 'SPECIAL' : (p.line.phase ?? (this.going ? 'MOVE' : 'END')),
      pose: p.model.posed,
      foes: w.foes.length,
    };
  }
  private view(): DojoView {
    const p = this.h.world.player;
    return {
      look: this.look.on ? this.look.view() : null,
      gears: GEARS.map((id) => ({ id, name: WEAPONS[id].name, style: WEAPONS[id].style })),
      gear: p.own,
      hero: p.hero,
      moves: this.moves().map((m) => ({ ...m, n: notes.of(p.own, m.key).length })),
      last: this.last,
      playing: this.playing,
      frozen: this.frozen,
      rate: this.rate,
      loop: this.loop,
      crowd: this.h.world.foes.length,
      t: this.t,
      phase: this.scene()?.phase ?? '',
      total: notes.list.length,
      parts: { ...store.data.settings.parts },
      cap: store.data.settings.cap,
    };
  }
}
