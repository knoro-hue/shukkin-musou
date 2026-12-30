import { audio } from '../audio/audio';
import { SHARD_IDS, SHARDS, type Price, type ShardId } from '../config/arms';
import {
  DARK_SHARDS,
  NODES_OF,
  PATH_IDS,
  PATHS,
  RINGS,
  TRAIT_IDS,
  TRAITS,
  type Node,
  type PathId,
  type Traits,
} from '../config/crystal';
import { STORES } from '../config/items';
import { blockOf, isLit, litCount, nextOf } from '../life/crystal';
import { yen, type Life } from '../life/life';
import type { Row } from '../life/total';
import type { Cosmos } from '../render/cosmos';
import { FX, GRADES } from '../config/affix';
import type { Piece } from '../life/arms';
import type { GearId } from '../config/weapons';
import { CommandUi } from './command';

/** 結晶を灯す操作。できたら空文字、できなければ理由が返る */
export type Light = (p: PathId, q: Node) => string;
export const MARK: Record<ShardId, string> = {
  post: '銀',
  meet: '風',
  cost: '雷',
  guts: '炎',
  top: '天',
  trump: '星',
  lr: '覇',
};

/** 押し続けたとき、次の結晶へ進むまで（秒） */
const PACE = 0.42;

/** 結晶盤：螺旋に浮かぶ結晶を、手前から順に灯していく画面 */
export abstract class BoardUi extends CommandUi {
  private path: PathId = 'str';
  private spot: Node | null = null;
  /** 背後に描く宇宙。ゲームの側が渡す */ cosmos: Cosmos | null = null;

  /** 総合ステータス。plus は、灯したつもりの結晶 */ total: (l: Life, plus?: Node) => Row[] = () => [];
  /** 武器の絵。戦いで持つ形を写した画像 */ icon: (g: GearId, kind: number, tier: number) => string = () => '';
  protected art(g: GearId, kind = 0, tier = 0) {
    return `<div class="art"><img src="${this.icon(g, kind, tier)}" alt=""></div>`;
  }
  /** 武器の特殊効果。full なら、効き目の文まで出す */
  protected effects(q: Piece, full = false) {
    return q.fx
      .map(([id, k]) => {
        const name = `<i class="fx g${k}">${GRADES[k] ? `<u>${GRADES[k]}</u>` : ''}${FX[id].name}</i>`;
        return full ? `<span>${name}<small>${FX[id].note(FX[id].v[k])}</small></span>` : name;
      })
      .join('');
  }
  /** 直前に灯して増えた項目 */ private grew: string[] = [];
  /** 総合ステータスの窓。選んだ結晶を灯すと変わる所に、灯した後の値を並べる */
  private totals(l: Life, p: PathId, q: Node | null) {
    const now = this.total(l),
      next = q ? this.total(l, q) : now,
      f = (r: Row) => `${r.v.toLocaleString('ja-JP')}${r.unit}`,
      cell = (r: Row, i: number) =>
        `<span class="${r.path === p ? 'mine' : ''}${next[i].v !== r.v ? ' hit' : ''}${this.grew.includes(r.id) ? ' grew' : ''}"><i>${r.name}</i><b>${f(r)}${next[i].v !== r.v ? `<u>→${f(next[i])}</u>` : ''}</b></span>`,
      L = now.map(cell);
    this.grew = [];
    return `<div class="total"><div class="five">${L.slice(0, 5).join('')}</div><div class="rest">${L.slice(5).join('')}</div></div>`;
  }

  /** 値段。足りないものは赤くする */
  protected price(l: Life, p: Price) {
    const L = SHARD_IDS.filter((id) => p[id]).map(
      (id) =>
        `<span class="${(l.shards[id] ?? 0) < p[id]! ? 'no' : ''}"><i class="shard">${MARK[id]}</i>${p[id]}</span>`,
    );
    if (p.money) L.unshift(`<span class="${l.money < p.money ? 'no' : ''}">${yen(p.money)}</span>`);
    return `<span class="price">${L.join('')}</span>`;
  }
  /** 効き目を文字にする。0 のものは出さない */
  protected traits(t: Partial<Traits>) {
    return TRAIT_IDS.filter((k) => t[k])
      .map((k) => {
        const { name, unit, cut } = TRAITS[k],
          v = t[k]!,
          n = unit === '%' ? +(v * 100).toFixed(1) : Math.round(v * 10) / 10;
        return `<i>${name}${cut ? '−' : '+'}${n.toLocaleString()}${unit}</i>`;
      })
      .join('');
  }

  crystal(l: Life, light: Light, bar: { html: string; acts: Record<string, () => void> }, back: () => void) {
    const p = this.path,
      def = PATHS[p],
      list = NODES_OF[p],
      again = () => this.refresh(() => this.crystal(l, light, bar, back)),
      goal = nextOf(l, p);
    if (!this.spot || !list.includes(this.spot)) {
      this.spot = goal ?? list[list.length - 1];
    }
    const q = this.spot,
      no = blockOf(l, p, q),
      on = isLit(l, p, q),
      acts: Record<string, () => void> = { ...bar.acts, back };
    for (const id of PATH_IDS)
      acts[`path-${id}`] = () => {
        this.path = id;
        this.spot = null;
        again();
      };
    // 押すたびに1つ、押し続けると続けて灯す。灯したら、次の結晶へ移る
    const step = (): boolean => {
      const o = this.spot!,
        was = this.total(l),
        bad = light(p, o);
      if (bad) {
        this.toast(bad, 1.4);
        return false;
      }
      this.grew = this.total(l)
        .filter((r, i) => r.v !== was[i].v)
        .map((r) => r.id);
      this.cosmos?.spark(o);
      audio.sfx(o.big ? 'clear' : 'pickup');
      if (o.big) this.toast(`${o.name}　${this.plain(o)}`, 1.8);
      const n = nextOf(l, p);
      if (n) {
        this.spot = n;
        if (this.cosmos) this.cosmos.eyeTo = n.at;
      }
      return true;
    };
    const el = this.open(
      `<div class="lattice"></div><div class="plate path"><b>${def.name}<small>環 ${Math.min(RINGS, (goal?.ring ?? RINGS - 1) + 1)} / ${RINGS}　結晶 ${litCount(l, p)} / ${list.filter((o) => !o.side).length}</small></b><p>${def.note}</p>${this.totals(l, p, on ? null : q)}</div>
      <div class="to-side node-info"><b>${q.side ? `枝：${q.name}` : q.name}</b><em>${on ? '灯っている' : no || '灯せる'}</em><p>${this.traits({ [q.gift[0]]: q.gift[1] })}${on ? '' : this.price(l, q.price)}</p></div>
      <div class="to-side purse"><b>${yen(l.money)}</b><div>${SHARD_IDS.filter((id) => id !== 'lr')
        .map((id) => `<span><i class="shard">${MARK[id]}</i>${l.shards[id] ?? 0}</span>`)
        .join('')}</div></div>
      <div class="to-side tabs paths">${PATH_IDS.map((id) => `<button class="btn tab${id === p ? ' on' : ''}" data-a="path-${id}" aria-label="${PATHS[id].name}">${PATHS[id].mark}<small>${litCount(l, id)}</small></button>`).join('')}</div>
      ${bar.html}
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn main${no ? ' off' : ''}" data-hold>${on ? '灯っている' : '灯す<small>長押しで続けて</small>'}</button></div>`,
      'dark board',
      acts,
    );
    this.hold(el.querySelector('[data-hold]')!, step, again);
    if (!this.cosmos) return;
    this.cosmos.open(l, p, this.spot);
    this.roam(el.querySelector('.lattice')!, p, again);
  }
  private plain(q: Node) {
    return this.traits({ [q.gift[0]]: q.gift[1] }).replace(/<[^>]*>/g, '');
  }
  /** 長押し。画面を描き直しても指は離れないので、押した状態はここで持つ */
  private holding = false;
  private hold(b: HTMLElement, step: () => boolean, again: () => void) {
    const run = () => {
      if (!this.holding) return;
      const go = step();
      again();
      if (go) window.setTimeout(run, PACE * 1000);
      else this.holding = false;
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      if (this.holding) return;
      this.holding = true;
      const off = () => {
        this.holding = false;
        window.removeEventListener('pointerup', off);
        window.removeEventListener('pointercancel', off);
      };
      window.addEventListener('pointerup', off);
      window.addEventListener('pointercancel', off);
      // 描き直した後の画面は、いまの指を知らない。最初の1つだけは、ここで灯す
      const go = step();
      again();
      if (go) window.setTimeout(run, PACE * 1000);
      else this.holding = false;
    });
  }

  /** なぞると螺旋をたどり、触れた結晶を選ぶ */
  private roam(pad: HTMLElement, p: PathId, again: () => void) {
    const c = this.cosmos!,
      last = NODES_OF[p][NODES_OF[p].length - 1].at;
    let id = -1,
      x0 = 0,
      y0 = 0,
      from = 0,
      moved = false;
    pad.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      [x0, y0] = this.screen.at(e.clientX, e.clientY);
      from = c.eyeTo;
      moved = false;
      pad.setPointerCapture(id);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const [x, y] = this.screen.at(e.clientX, e.clientY);
      if (Math.hypot(x - x0, y - y0) > 8) moved = true;
      if (moved) c.eyeTo = Math.max(0, Math.min(last, from - (x - x0) / 62 + (y - y0) / 62));
    });
    pad.addEventListener('pointerup', (e) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (moved) return;
      const [x, y] = this.screen.at(e.clientX, e.clientY),
        q = c.pick(x / this.screen.w, y / this.screen.h);
      if (!q) return;
      this.spot = q;
      c.eyeTo = q.at;
      audio.sfx('ui');
      again();
    });
    pad.addEventListener('pointercancel', () => (id = -1));
  }
  /** 閉じたら、宇宙を描くのをやめる */
  closeSheet() {
    super.closeSheet();
    this.cosmos?.hide();
  }

  /** 闇商人の売り場。結晶を灯すカケラを、まとめて売る */
  darkShop(l: Life, buy: (i: number) => string, back: () => void) {
    const again = () => this.refresh(() => this.darkShop(l, buy, back)),
      acts: Record<string, () => void> = { back };
    this.open(
      `<h2>${STORES.dark.name}</h2><p>結晶盤に使うカケラを、足もとを見た値段で売っている</p><div class="grid one">${DARK_SHARDS.map(
        ([id, n, price], i) => {
          acts[`s${i}`] = () => {
            const no = buy(i);
            again();
            this.toast(no || `${SHARDS[id].name}を${n}個 手に入れた`, 1.6);
          };
          return `<button class="btn item${l.money < price ? ' off' : ''}" data-a="s${i}"><b><i class="shard">${MARK[id]}</i>${SHARDS[id].name} ×${n}</b><em>${yen(price)}</em><small>持っている数 ${l.shards[id] ?? 0}　（ふだんは ${SHARDS[id].from}）</small></button>`;
        },
      ).join(
        '',
      )}</div><div class="to-side purse"><b>${yen(l.money)}</b></div><button class="btn main" data-a="back">店を出る</button>`,
      'dark forge black',
      acts,
    );
  }
}
