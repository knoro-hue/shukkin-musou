import { meritOf, PATH_IDS, TRAITS, type PathId } from '../config/crystal';
import { DRILLS, TRAIN } from '../config/training';
import { actsLeft, gainOf } from '../life/training';
import type { Life } from '../life/life';
import type { Row } from '../life/total';
import { WearUi } from './wearui';

/** 自宅の画面で選べること */
export interface HubLink {
  id: string;
  name: string;
  note: string;
  /** 今日はもう済んだ・いまはできない */ done?: boolean;
  go: () => void;
}
/** 自宅の入口の札。押すと、上に中身が開く */
export type HomePage = 'train' | 'fresh' | 'cat' | 'sleep' | 'more';
export interface HubTab {
  id: HomePage | 'room';
  name: string;
  note: string;
  /** 開く中身。無ければ、押したときに go を呼ぶ */ body?: string;
  go?: () => void;
}
/** 上がる前の値も並べる行 */
export interface Change {
  name: string;
  was: string;
  now: string;
}
const fmt = (r: Row) => `${r.v.toLocaleString('ja-JP')}${r.unit}`;

/** 自宅：1枚の画面から、鍛える・休む・整えるを選び、結果を能力の一覧で見る */
export abstract class HomeUi extends WearUi {
  /** いま開いている札。結果から戻ったときも、同じ所を開く */
  protected leafAt: HomePage | null = 'fresh';
  /** 帰ってきた直後は、リフレッシュを開いておく */
  fresh() {
    this.leafAt = 'fresh';
  }
  /** 自宅の入口。部屋を広く見せ、札を押したときだけ中身を開く */
  protected hub(
    head: { title: string; note: string },
    tabs: HubTab[],
    more: string,
    acts: Record<string, () => void>,
    again: () => void,
    rail: string,
  ) {
    const turn = (id: HomePage) => () => {
        this.leafAt = this.leafAt === id ? null : id;
        again();
      },
      run: Record<string, () => void> = { ...acts, 'tab-more': turn('more') },
      open = this.leafAt === 'more' ? more : tabs.find((t) => t.id === this.leafAt)?.body;
    for (const t of tabs) run[`tab-${t.id}`] = t.go ?? turn(t.id as HomePage);
    this.open(
      `<div class="plate hub-head"><b>${head.title}</b><p>${head.note}</p><button class="btn hub-more${this.leafAt === 'more' ? ' on' : ''}" data-a="tab-more">メニュー</button></div>${open ? `<div class="to-side hub-open">${open}</div>` : ''}<div class="to-side rail">${rail}</div><div class="to-side hub-tabs">${tabs
        .map(
          (t) =>
            `<button class="btn${t.id === this.leafAt ? ' on' : ''}" data-a="tab-${t.id}">${t.name}${t.note ? `<small>${t.note}</small>` : ''}</button>`,
        )
        .join('')}</div>`,
      'hub',
      run,
    );
  }
  /** 鍛錬の中身：5つの能力。いまの値と、鍛えた後の値 */
  protected drills(l: Life, acts: Record<string, () => void>, train: (k: PathId) => void) {
    const left = actsLeft(l),
      now = this.total(l);
    return `<div class="hub-left"><b>能力を1つ選んで鍛える</b><span>${left ? `今日あと<b class="rk">${left}</b>回` : '今日はここまで'}</span></div><div class="hub-list">${PATH_IDS.map(
      (k) => {
        const max = l.body[k] >= TRAIN.max,
          v = now.find((r) => r.id === k)!.v;
        acts[`t-${k}`] = () => {
          if (max) this.toast('もう極めている', 1.4);
          else if (!left) this.toast('今日はもう動けない。寝て次の日へ', 1.8);
          else train(k);
        };
        return `<button class="btn hub-row${!left || max ? ' off' : ''}" data-a="t-${k}"><b>${TRAITS[k].name}</b><strong>${v}<i>${max ? '最大' : `→${v + gainOf(l, k)}`}</i></strong><span>${DRILLS[k].name}</span><small>${max ? '―' : meritOf(k, gainOf(l, k))[0].replace(/(?=[+−])/, '<br>')}</small></button>`;
      },
    ).join('')}</div>`;
  }
  /** 選べることを並べる */
  protected links(list: HubLink[], acts: Record<string, () => void>) {
    for (const q of list) acts[q.id] = q.go;
    return `<div class="hub-links">${list.map((q) => `<button class="btn${q.done ? ' off' : ''}" data-a="${q.id}">${q.name}${q.note ? `<small>${q.note}</small>` : ''}</button>`).join('')}</div>`;
  }
  /** 動いている間。触れるととばす。戻り値で進み具合（0〜1）を渡す */
  acting(title: string, note: string, skip: () => void) {
    const el = this.open(
        `<div class="veil"></div><div class="plate hub-head"><b>${title}</b><p>${note}</p></div><div class="to-side act-bar"><i></i></div><p class="to-side act-tip">画面に触れるととばす</p>`,
        'hub act-on',
        {},
      ),
      bar = el.querySelector<HTMLElement>('.act-bar i')!;
    el.querySelector('.veil')!.addEventListener('pointerdown', skip);
    return (k: number) => {
      bar.style.transform = `scaleX(${Math.min(1, k)})`;
    };
  }
  /** 能力の一覧。was があれば、変わった所を「前→後」で光らせる */
  protected sheetOf(l: Life, was?: Row[], more: Change[] = []) {
    const now = this.total(l),
      old = was ?? now,
      wide = (r: Row, i: number) => {
        const up = r.v - old[i].v,
          base = l.body[r.id as PathId];
        return `<div class="big${up ? ' hit' : ''}"><i>${r.name}</i><b>${up ? `${old[i].v}<u>→</u><strong>${r.v}</strong>` : `<strong>${r.v}</strong>`}</b><em>${up ? `+${up}` : ''}</em><small>鍛錬 ${base}　結晶盤 ${r.v - base}<br>${meritOf(r.id as PathId, r.v).join('　')}</small></div>`;
      },
      cell = (name: string, a: string, b: string) =>
        `<span class="${a === b ? '' : 'hit grew'}"><i>${name}</i><b>${a === b ? b : `${a.replace(/[%回]$/, '')}<u>→${b}</u>`}</b></span>`;
    return `<div class="sheet5">${now.slice(0, 5).map(wide).join('')}</div>${more.length ? `<div class="total solo"><div class="rest">${more.map((q) => cell(q.name, q.was, q.now)).join('')}</div></div>` : ''}<div class="total solo"><div class="rest">${now
      .slice(5)
      .map((r, i) => cell(r.name, fmt(old[i + 5]), fmt(r)))
      .join('')}</div></div>`;
  }
  /**
   * 結果。動きを見せたまま、下に変わった所だけを重ねる。
   * was は前の能力の一覧、more はそのほかに変わったこと、top は一番上に出す部品
   */
  grown(
    l: Life,
    title: string,
    said: string,
    was: Row[],
    more: Change[],
    buttons: { text: string; note?: string; go: () => void }[],
    top = '',
  ) {
    const now = this.total(l),
      rows: Change[] = [
        ...now.flatMap((r, i) => (was[i] && r.v !== was[i].v ? [{ name: r.name, was: fmt(was[i]), now: fmt(r) }] : [])),
        ...more.filter((q) => q.was !== q.now),
      ];
    this.open(
      `<div class="plate hub-head"><b>${title}</b><p>${said}</p></div>${top}${rows.length ? `<div class="to-side gains">${rows.map((q) => `<span><i>${q.name}</i><b>${q.was.replace(/[%回]$/, '')}<u>→</u><strong>${q.now}</strong></b></span>`).join('')}</div>` : ''}<div class="to-side gain-go">${buttons.map((b, i) => `<button class="btn${i ? '' : ' main'}" data-a="b${i}">${b.text}${b.note ? `<small>${b.note}</small>` : ''}</button>`).join('')}</div>`,
      'hub',
      Object.fromEntries(buttons.map((b, i) => [`b${i}`, b.go])),
    );
  }
  /** 装備の「能力」の札：いまの合計と、何に効くか */
  protected ability(l: Life, bar: { html: string; acts: Record<string, () => void> }, back: () => void) {
    this.open(
      `<h2>能力</h2>${this.sheetOf(l)}<p class="craft">自宅の鍛錬と、結晶盤で上がる</p>${bar.html}<button class="btn main" data-a="back">もどる</button>`,
      'dark grown',
      { ...bar.acts, back },
    );
  }
}
