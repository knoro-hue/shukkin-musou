import { PATH_IDS, TRAITS, type PathId } from '../config/crystal';
import { DRILLS, TRAIN } from '../config/training';
import { actsLeft, gainOf } from '../life/training';
import type { Life } from '../life/life';
import type { Row } from '../life/total';
import { WearUi } from './wearui';

/** 自宅の画面で選べること。名前と、下に出す小さな字 */
export interface HubLink {
  id: string;
  name: string;
  note: string;
  /** 今日はもう済んだ */ done?: boolean;
  go: () => void;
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
  /** 自宅の入口 */
  hub(
    l: Life,
    head: { title: string; note: string },
    train: (k: PathId) => void,
    links: HubLink[],
    main: { text: string; note: string; go: () => void },
  ) {
    const left = actsLeft(l),
      acts: Record<string, () => void> = { main: main.go },
      now = this.total(l);
    for (const k of PATH_IDS)
      acts[`t-${k}`] = () => {
        if (l.body[k] >= TRAIN.max) this.toast('もう極めている', 1.4);
        else if (!left) this.toast('今日はもう動けない。寝て次の日へ', 1.8);
        else train(k);
      };
    for (const q of links) acts[q.id] = q.go;
    this.open(
      `<div class="plate hub-head"><b>${head.title}</b><p>${head.note}</p></div><div class="to-side hub-left"><b>能力を1つ選んで鍛える</b><span>${left ? `今日あと<b class="rk">${left}</b>回` : '今日はここまで'}</span></div><div class="to-side hub-list">${PATH_IDS.map(
        (k) => {
          const max = l.body[k] >= TRAIN.max,
            v = now.find((r) => r.id === k)!.v;
          return `<button class="btn hub-row${!left || max ? ' off' : ''}" data-a="t-${k}"><b>${TRAITS[k].name}</b><strong>${v}<i>${max ? '最大' : `→${v + gainOf(l, k)}`}</i></strong><span>${DRILLS[k].name}</span></button>`;
        },
      ).join(
        '',
      )}</div><div class="to-side hub-links">${links.map((q) => `<button class="btn${q.done ? ' off' : ''}" data-a="${q.id}">${q.name}${q.note ? `<small>${q.note}</small>` : ''}</button>`).join('')}</div><button class="btn main" data-a="main">${main.text}<small>${main.note}</small></button>`,
      'hub',
      acts,
    );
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
        return `<div class="big${up ? ' hit' : ''}"><i>${r.name}</i><b>${up ? `${old[i].v}<u>→</u><strong>${r.v}</strong>` : `<strong>${r.v}</strong>`}</b><em>${up ? `+${up}` : ''}</em><small>鍛錬 ${base}　結晶盤 ${r.v - base}</small></div>`;
      },
      cell = (name: string, a: string, b: string) =>
        `<span class="${a === b ? '' : 'hit grew'}"><i>${name}</i><b>${a === b ? b : `${a.replace(/[%回]$/, '')}<u>→${b}</u>`}</b></span>`;
    return `<div class="sheet5">${now.slice(0, 5).map(wide).join('')}</div>${more.length ? `<div class="total solo"><div class="rest">${more.map((q) => cell(q.name, q.was, q.now)).join('')}</div></div>` : ''}<div class="total solo"><div class="rest">${now
      .slice(5)
      .map((r, i) => cell(r.name, fmt(old[i + 5]), fmt(r)))
      .join('')}</div></div>`;
  }
  /** 結果：全体の能力の中で、どこがどう上がったか */
  grown(
    l: Life,
    title: string,
    said: string,
    was: Row[],
    more: Change[],
    buttons: { text: string; note?: string; go: () => void }[],
  ) {
    this.open(
      `<h2>${title}</h2><p>${said}</p>${this.sheetOf(l, was, more)}${buttons.map((b, i) => `<button class="btn${i ? '' : ' main'}" data-a="b${i}">${b.text}${b.note ? `<small>${b.note}</small>` : ''}</button>`).join('')}`,
      'dark grown',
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
