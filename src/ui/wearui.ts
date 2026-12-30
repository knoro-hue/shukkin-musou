import { OUTFITS, OUTFIT_IDS } from '../config/heroes';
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
import { STORES } from '../config/items';
import { isOn, nameOf, owns, priceOf, type AnyWear } from '../life/closet';
import { yen, type Life } from '../life/life';
import { GachaUi } from './gachaui';

/** 姿見の見え方。full は、画面いっぱいの全身 */
export type View = 'set' | 'top' | 'low' | 'neck' | 'head' | 'full';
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
/** 装備の3枚を行き来する札 */
export type GearTab = 'arms' | 'wear' | 'board' | 'body';
export const GEAR_TABS: Record<GearTab, string> = { arms: '武器', wear: '服装', board: '結晶盤', body: '能力' };

const isSet = (id: AnyWear): id is (typeof OUTFIT_IDS)[number] => id in OUTFITS;
const effect = (id: AnyWear) => (isSet(id) ? suitText(id) : gainText(garment(id)));
const chips = (L: string[]) =>
  L.map((t) => `<i class="${/−/.test(t) && !/受けるダメージ/.test(t) ? 'down' : ''}">${t}</i>`).join('');

/** 服の画面：姿見を見ながら着替える。店では、試着して買う */
export abstract class WearUi extends GachaUi {
  private shelf: ShelfId = 'set';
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
        this.shelf = s;
        this.want = null;
        a.fit(null);
        this.closet(l, a, bar, back);
      };
    const all: AnyWear[] = this.shelf === 'set' ? OUTFIT_IDS : WEAR_IDS.filter((id) => shelfOf(id) === this.shelf),
      list = shop ? all : all.filter((id) => owns(l, id));
    if (this.want && !list.includes(this.want)) this.want = null;
    const own = !shop && this.shelf === 'set' ? a.own : null,
      card = (id: AnyWear) => {
        const has = owns(l, id),
          on = isOn(l, id) && !(own?.on && isSet(id)),
          p = priceOf(id);
        acts[id] = () => {
          if (shop) {
            this.want = id;
            a.fit(id);
          } else {
            this.want = id;
            const no = a.put(id);
            if (no) this.toast(no, 1.6);
          }
          again();
        };
        return `<button class="btn rack${on ? ' on' : ''}${this.want === id ? ' want' : ''}" data-a="${id}">${isSet(id) ? '' : `<u style="background:${garment(id).dye}"></u>`}<b>${nameOf(id)}</b><em class="${!has && l.money < p ? 'no' : ''}">${on ? '着用中' : has ? (shop ? '購入済み' : '着る') : yen(p)}</em><small>${effect(id).join('　')}</small></button>`;
      },
      genres = [...new Set(list.map((id) => (isSet(id) ? '' : garment(id).genre)))],
      rows = genres
        .map(
          (g) =>
            `${g ? `<h4>${g}</h4>` : ''}<div class="racks">${list
              .filter((id) => (isSet(id) ? '' : garment(id).genre) === g)
              .map(card)
              .join('')}</div>`,
        )
        .join(''),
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
      `<button class="peek" data-a="full">全身</button><div class="plate worn">${shop ? `<b>${STORES.wear.name}</b><p>所持金 <strong>${yen(l.money)}</strong></p>` : `<b>${own?.on ? 'モデルの服' : OUTFITS[l.outfit].name}</b><p>${layers.join('・') || '重ね着なし'}</p>`}<p class="sum">${shop ? 'なぞると、鏡の中の自分を回せる' : `<strong>効果の合計</strong>${chips(sum) || 'なし'}`}</p></div>
      ${show || shop ? `<div class="to-side detail">${show ? `<b>${nameOf(show)}</b><span>${cloth}</span><p>${chips(effect(show))}</p>` : `<span>${shop ? '服を押すと試着。気に入ったら買う' : '服を押すと着る。もう一度押すと脱ぐ'}</span>`}</div>` : ''}
      <div class="to-side"><div class="scroller wardrobe">${own ? `<div class="racks"><button class="btn rack${own.on ? ' on' : ''}" data-a="own"><b>モデルの服</b><em>${own.on ? '着用中' : '着る'}</em><small>見た目だけ。効果は選んだ一式のまま</small></button></div>` : ''}${rows || `<p class="none">まだ持っていない。${STORES.wear.name}（駅前の通り）か、家の「買い物」で買える</p>`}</div></div>
      <div class="to-side tabs shelf">${SHELF_IDS.map((s) => `<button class="btn tab${s === this.shelf ? ' on' : ''}" data-a="shelf-${s}">${SHELVES[s]}</button>`).join('')}</div>
      ${bar?.html ?? ''}
      <div class="row"><button class="btn" data-a="back">${shop ? '店を出る' : 'もどる'}</button>${shop ? `<button class="btn main${!show || poor || (has && isOn(l, show)) ? ' off' : ''}" data-a="buy">${!show ? '服を選ぶ' : has ? (isOn(l, show) ? '着用中' : '着る') : poor ? 'お金が足りない' : `買う ${yen(priceOf(show))}`}</button>` : `<button class="btn${layers.length ? '' : ' off'}" data-a="strip">重ね着を脱ぐ</button>`}</div>`,
      'pick closet',
      acts,
    );
    this.spin(el, a);
    a.mirror(true);
    const part = this.want && !isSet(this.want) ? garment(this.want).part : null;
    a.look(
      this.shelf === 'acc'
        ? part === 'hand'
          ? 'top'
          : part === 'neck'
            ? 'neck'
            : 'head'
        : ({ set: 'set', top: 'top', pants: 'low', skirt: 'low' } as const)[this.shelf],
    );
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
  private spin(el: HTMLElement, a: WearActions) {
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
