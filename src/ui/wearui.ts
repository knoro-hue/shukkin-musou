import { OUTFITS, type OutfitId } from '../config/heroes';
import {
  gainsOf,
  gainText,
  garment,
  PART_IDS,
  SHELF_IDS,
  SHELVES,
  shelfOf,
  suitText,
  WEAR_IDS,
  type ShelfId,
} from '../config/wear';
import { HAIR_IDS, HAIRS, type HairId } from '../config/hairs';
import { STORES } from '../config/items';
import { MALL, SHOP_IDS, SHOP_KINDS, type ShopId } from '../config/mall';
import { isOn, nameOf, owns, priceOf, type AnyWear } from '../life/closet';
import { yen, type Life } from '../life/life';
import { RoomUi } from './roomui';

/** 姿見の見え方。full は、画面いっぱいの全身 */
export type View = 'set' | 'top' | 'low' | 'neck' | 'head' | 'hair' | 'foot' | 'hand' | 'gem' | 'ear' | 'ring' | 'full';
/** 着替えと買い物の操作。できたら空文字、できなければ理由が返る */
export interface WearActions {
  /** 姿見を出す / しまう */ mirror(on: boolean): void;
  /** 姿見で寄る所 */ look(at: View): void;
  /** 姿見を回す。画面の幅に対する割合 */ turn(k: number): void;
  /** 買わずに試着する。null で元の服 */ fit(id: AnyWear | null): void;
  put(id: AnyWear): string;
  buy(id: AnyWear): string;
  /** 部位の服を全部脱ぐ */ strip(): void;
  /** モデルの服を着る。選んでいなければ null */ own: { on: boolean; wear(): void } | null;
}
/** 美容院の操作 */
export interface HairActions extends Pick<WearActions, 'mirror' | 'turn'> {
  /** 髪が見える所へ寄る */ look(): void;
  now(): HairId;
  /** 払わずに試す */ fit(id: HairId): void;
  /** 払う。できたら空文字 */ pay(id: HairId): string;
}
/** 装備の3枚を行き来する札 */
export type GearTab = 'arms' | 'wear' | 'board' | 'body';
const GEAR_TABS: Record<GearTab, string> = { arms: '武器', wear: '服装', board: '結晶盤', body: '能力' };

const isSet = (id: AnyWear): id is OutfitId => id in OUTFITS;
const effect = (id: AnyWear) => (isSet(id) ? suitText(id) : gainText(garment(id)));
const chips = (L: string[]) =>
  L.map((t) => `<i class="${/−/.test(t) && !/受けるダメージ/.test(t) ? 'down' : ''}">${t}</i>`).join('');

/** 服の画面：姿見を見ながら着替える。店では、試着して買う */
export abstract class WearUi extends RoomUi {
  /** 開いている分類。null は全部閉じている */ protected shelf: ShelfId | null = 'top';
  private want: AnyWear | null = null;

  /** 装備の札 */
  protected gearBar(now: GearTab) {
    return `<div class="to-side tabs gear">${(Object.keys(GEAR_TABS) as GearTab[]).map((k) => `<button class="btn tab${k === now ? ' on' : ''}" data-a="gear-${k}">${GEAR_TABS[k]}</button>`).join('')}</div>`;
  }

  /** bar は装備の札。店では無し */
  closet(l: Life, a: WearActions, bar: { html: string; acts: Record<string, () => void> } | null, back: () => void) {
    const shop = !bar,
      again = () => this.refresh(() => this.closet(l, a, bar, back)),
      leave = (go: () => void) => () => {
        a.fit(null);
        a.mirror(false);
        this.want = null;
        go();
      },
      acts: Record<string, () => void> = {
        back: leave(back),
        strip: () => {
          a.strip();
          again();
        },
        own: () => {
          a.own?.wear();
          again();
        },
      };
    for (const [k, f] of Object.entries(bar?.acts ?? {})) acts[k] = leave(f);
    for (const s of SHELF_IDS)
      acts[`shelf-${s}`] = () => {
        this.shelf = this.shelf === s ? null : s;
        again();
      };
    // 分類ごとに、高い順
    const of = (s: ShelfId): AnyWear[] =>
        (WEAR_IDS.filter((id) => shelfOf(id) === s) as AnyWear[])
          .filter((id) => shop || owns(l, id))
          .sort((p, q) => priceOf(q) - priceOf(p)),
      own = shop ? null : a.own,
      cell = (id: AnyWear) => {
        const has = owns(l, id),
          on = isOn(l, id) && !(own?.on && isSet(id)),
          p = priceOf(id);
        acts[id] = () => {
          this.want = id;
          if (shop) a.fit(id);
          else {
            const no = a.put(id);
            if (no) this.toast(no, 1.6);
          }
          again();
        };
        return `<button class="cell${on ? ' on' : ''}${this.want === id ? ' want' : ''}${!has && l.money < p ? ' poor' : ''}" data-a="${id}">${isSet(id) ? '<i></i>' : `<u style="background:${garment(id).dye}"></u>`}<b>${nameOf(id)}</b><em>${on ? '着用中' : has ? (shop ? '購入済' : '') : p.toLocaleString('ja-JP')}</em></button>`;
      },
      rows = SHELF_IDS.map((s) => {
        const list = of(s),
          open = this.shelf === s;
        return `<button class="fold${open ? ' open' : ''}" data-a="shelf-${s}"><b>${SHELVES[s]}</b><em>${list.length}点</em></button>${
          open
            ? `${s === 'top' && own ? `<button class="cell${own.on ? ' on' : ''}" data-a="own"><i></i><b>モデルの服</b><em>${own.on ? '着用中' : ''}</em></button>` : ''}${list.map(cell).join('') || '<p class="none">まだ持っていない</p>'}`
            : ''
        }`;
      }).join(''),
      show = this.want ?? null,
      cloth = show ? (isSet(show) ? OUTFITS[show].cloth : garment(show).cloth) : '',
      layers = PART_IDS.flatMap((p) => (l.closet.on[p] ? [garment(l.closet.on[p]).name] : [])),
      sum = gainText(gainsOf(l.outfit, l.closet.on)),
      has = !!show && owns(l, show),
      poor = !!show && !has && l.money < priceOf(show);
    acts.full = () => this.whole(a, again);
    acts.buy = () => {
      if (!show) {
        this.toast('気になる服を押すと、試着できる', 1.8);
        return;
      }
      const no = has ? (isOn(l, show) ? '' : a.put(show)) : a.buy(show);
      again();
      this.toast(no || (has ? `${nameOf(show)}に着替えた` : `${nameOf(show)}を買って着た！`), 1.8);
    };
    const el = this.open(
      `<div class="plate worn">${shop ? `<b>${STORES.wear.name}</b><p>所持金<br><strong>${yen(l.money)}</strong></p>` : `<b>${own?.on ? 'モデルの服' : OUTFITS[l.outfit].name}</b>${layers.length ? `<p>重ね着${layers.length}点</p>` : ''}<p class="sum">${chips(sum) || '効果なし'}</p>`}</div><button class="peek" data-a="full">全身</button>
      <div class="to-side detail">${show ? `<b>${nameOf(show)}</b><span>${cloth}</span><p>${chips(effect(show))}</p>` : `<span>${shop ? '服を押すと試着。なぞると回る' : '服を押すと着る。もう一度押すと脱ぐ'}</span>`}</div>
      <div class="to-side scroller ledger">${rows}</div>
      ${bar?.html ?? ''}
      <div class="row"><button class="btn" data-a="back">${shop ? '店を出る' : 'もどる'}</button>${shop ? `<button class="btn main${!show || poor || (has && isOn(l, show)) ? ' off' : ''}" data-a="buy">${!show ? '服を選ぶ' : has ? (isOn(l, show) ? '着用中' : '着る') : poor ? 'お金が足りない' : `買う ${yen(priceOf(show))}`}</button>` : `<button class="btn${layers.length ? '' : ' off'}" data-a="strip">重ね着を脱ぐ</button>`}</div>`,
      'pick closet',
      acts,
    );
    this.spin(el, a);
    a.mirror(true);
    const at = this.want ? (isSet(this.want) ? 'top' : shelfOf(this.want)) : 'top',
      wrist = this.want && !isSet(this.want) && garment(this.want).wrist;
    a.look(
      (
        {
          top: 'top',
          spring: 'top',
          summer: 'top',
          pants: 'low',
          skirt: 'low',
          shoes: 'foot',
          ring: 'ring',
          necklace: 'gem',
          ear: 'ear',
          // 手首の物は手元へ、かばんと腕章は上半身へ寄る
          hand: wrist ? 'hand' : 'top',
          face: 'head',
          neck: 'neck',
        } as const
      )[at],
    );
  }
  /** 駅ビルの案内。店を押すとその前まで行き、選んだ店に入る */
  mall(
    l: Life,
    at: ShopId | null,
    clerk: string,
    a: { go(id: ShopId): void; enter(id: ShopId): void; bag(): void; leave(): void },
  ) {
    const acts: Record<string, () => void> = { back: a.leave, bag: a.bag, enter: () => at && a.enter(at) };
    for (const id of SHOP_IDS) acts[id] = () => (id === at ? a.enter(id) : a.go(id));
    this.open(
      `<div class="plate${at ? ' bare' : ''}"><em class="en">Station mall</em><b>${MALL.name}</b><span>所持金 ${yen(l.money)}</span></div>
      <div class="to-side arms n${SHOP_IDS.length} words">${SHOP_IDS.map((id) => `<button class="btn arm${id === at ? ' on' : ''}" data-a="${id}">${SHOP_KINDS[id]}</button>`).join('')}</div>
      <div class="to-side about">${at ? `<h3>${STORES[at].name}</h3><p class="say">${STORES[at].note}</p><p class="say">${clerk}　所持金 ${yen(l.money)}</p>` : '<h3>館内のご案内</h3><p class="say">行きたい店を押すと、その前まで行く。館内にいる間、時計は進まない</p>'}</div>
      <div class="row"><button class="btn" data-a="back">外へ出る</button>${at ? '<button class="btn main" data-a="enter">店に入る</button>' : '<button class="btn" data-a="bag">持ち物</button>'}</div>`,
      'pick mall',
      acts,
    );
  }
  /** 美容院。押すと試せて、払うと決まる。払わずに出ると、元の髪型に戻る */
  hairdo(l: Life, a: HairActions, back: () => void, from = a.now()) {
    const want = a.now(),
      { name, note, price } = HAIRS[want],
      same = want === from,
      poor = l.money < price,
      again = (was = from) => this.refresh(() => this.hairdo(l, a, back, was)),
      acts: Record<string, () => void> = {
        back: () => {
          a.fit(from);
          a.mirror(false);
          back();
        },
        buy: () => {
          if (same) return;
          const no = a.pay(want);
          this.toast(no || `${name}にした！`, 1.8);
          if (!no) again(want);
        },
      };
    for (const id of HAIR_IDS)
      acts[id] = () => {
        a.fit(id);
        again();
      };
    const el = this.open(
      `<div class="plate worn"><b>${STORES.salon.name}</b><p>所持金<br><strong>${yen(l.money)}</strong></p></div>
      <div class="to-side detail"><b>${name}</b><span>${note}</span><p>なぞると回る。試すだけなら無料</p></div>
      <div class="to-side scroller ledger">${HAIR_IDS.map((id) => `<button class="cell${id === from ? ' on' : ''}${id === want ? ' want' : ''}${id !== from && l.money < HAIRS[id].price ? ' poor' : ''}" data-a="${id}"><i></i><b>${HAIRS[id].name}</b><em>${id === from ? 'いまの髪型' : HAIRS[id].price.toLocaleString('ja-JP')}</em></button>`).join('')}</div>
      <div class="row"><button class="btn" data-a="back">店を出る</button><button class="btn main${same || poor ? ' off' : ''}" data-a="buy">${same ? '髪型を選ぶ' : poor ? 'お金が足りない' : `切る ${yen(price)}`}</button></div>`,
      'pick closet',
      acts,
    );
    this.spin(el, a);
    a.mirror(true);
    a.look();
  }
  /** 全身だけを、画面いっぱいに映す */
  private whole(a: WearActions, back: () => void) {
    const el = this.open(
      '<div class="plate worn"><b>全身</b><p>なぞると回る</p></div><button class="btn main" data-a="back">もどる</button>',
      'pick closet whole',
      { back },
    );
    this.spin(el, a);
    a.look('full');
  }
  /** 上の空いた所をなぞると、姿見が回る */
  private spin(el: HTMLElement, a: Pick<WearActions, 'turn'>) {
    const pad = el.querySelector<HTMLElement>('.main')!;
    let id = -1,
      x = 0;
    pad.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      id = e.pointerId;
      x = this.screen.at(e.clientX, e.clientY)[0];
      pad.setPointerCapture(id);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const q = this.screen.at(e.clientX, e.clientY)[0];
      a.turn((q - x) / this.screen.w);
      x = q;
    });
    for (const n of ['pointerup', 'pointercancel'] as const) pad.addEventListener(n, () => (id = -1));
  }
}
