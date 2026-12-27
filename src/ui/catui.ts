import {
  BREEDS,
  CAT,
  CAT_IDS,
  CATS,
  FOODS,
  PAW_IDS,
  PAWS,
  PERKS,
  type CatId,
  type PawId,
  type PerkId,
} from '../config/cats';
import { hasPerk, myCat, pawAt, pawPower, pawRest, pawsOf } from '../life/cats';
import { yen, type Life } from '../life/life';
import { ForgeUi } from './forge';
import { pawMark } from './glyphs';

/** 猫の世話。返り値は画面に出す一言 */
export interface CatActions {
  pick(id: CatId): string;
  paw(p: PawId): string;
  feed(i: number): string;
  pat(): string;
}
type Tab = 'cat' | 'paw' | 'care';

/** 猫の画面：猫・手・世話の3枚 */
export abstract class CatUi extends ForgeUi {
  private leaf: Tab = 'cat';

  /** home は、世話ができる自宅かどうか */
  cats(l: Life, a: CatActions, home: boolean, back: () => void) {
    const s = myCat(l),
      c = CATS[l.cat],
      acts: Record<string, () => void> = { back },
      act = (id: string, run: () => string) => {
        acts[id] = () => {
          const said = run(),
            y = this.scroll;
          this.cats(l, a, home, back);
          this.scroll = y;
          this.toast(said, 1.9);
        };
      };
    for (const t of ['cat', 'paw', 'care'] as const)
      acts[`tab-${t}`] = () => {
        this.leaf = t;
        this.cats(l, a, home, back);
      };
    const known = pawsOf(l.cat, s.lv),
      body = {
        cat: () =>
          `<div class="grid">${CAT_IDS.map((id) => {
            const q = l.cats[id];
            act(id, () => a.pick(id));
            return `<button class="btn item${!q && l.money < CAT.adopt ? ' off' : ''}" data-a="${id}"><b>${CATS[id].name}</b><em>${id === l.cat ? '同行中' : q ? `Lv${q.lv}` : yen(CAT.adopt)}</em><small>${BREEDS[CATS[id].breed]}・${CATS[id].coat}</small><small>${CATS[id].nature}</small><small>${pawMark()}得意は${PAWS[CATS[id].best].name}</small></button>`;
          }).join('')}</div>`,
        paw: () =>
          `<div class="grid">${PAW_IDS.map((p) => {
            const has = known.includes(p);
            act(p, () => a.paw(p));
            return `<button class="btn item${has ? '' : ' off'}" data-a="${p}"><b>${pawMark()}${PAWS[p].name}</b><em>${s.paw === p ? 'お気に入り' : has ? (p === c.best ? '得意' : '') : `Lv${pawAt(l.cat, p)}`}</em><small>${PAWS[p].note}</small><small>${pawRest(s, p) ? `使うと${pawRest(s, p)}番休む` : '毎番使える'}</small></button>`;
          }).join('')}</div>`,
        care: () => {
          const ate = l.fed === l.day,
            petted = l.patted === l.day;
          act('pat', () => a.pat());
          return `${home ? '' : '<p>ごはんと遊びは、自宅でできる</p>'}<div class="grid">${FOODS.map((f, i) => {
            act(`food${i}`, () => a.feed(i));
            return `<button class="btn item${!home || ate || l.money < f.cost ? ' off' : ''}" data-a="food${i}"><b>${f.name}</b><em>${ate ? '満腹' : yen(f.cost)}</em><small>経験+${f.xp}　なつき+${f.bond}</small></button>`;
          }).join(
            '',
          )}<button class="btn item${!home || petted ? ' off' : ''}" data-a="pat"><b>なでて遊ぶ</b><em>${petted ? 'また明日' : '無料'}</em><small>経験+${CAT.pat.xp}　なつき+${CAT.pat.bond}</small></button></div><div class="help">${(
            Object.keys(PERKS) as PerkId[]
          )
            .map(
              (k) =>
                `<b class="${hasPerk(s, k) ? 'on' : ''}">Lv${PERKS[k].lv}</b><span>${PERKS[k].name}：${PERKS[k].note}</span>`,
            )
            .join('')}</div>`;
        },
      }[this.leaf](),
      tab = (id: Tab, t: string) =>
        `<button class="btn tab${this.leaf === id ? ' on' : ''}" data-a="tab-${id}">${t}</button>`,
      v = pawPower(l.cat, s),
      hearts = Math.round(s.bond / 20);
    this.open(
      `<div class="arm-head">${pawMark()}<div><b>${c.name}</b><u><s style="width:${s.lv >= CAT.max ? 100 : (s.xp / CAT.need(s.lv)) * 100}%"></s></u></div><em>Lv<strong>${s.lv}</strong>/${CAT.max}</em></div>${body}<div class="to-side purse"><b>${yen(l.money)}</b><p>なつき度 <span class="hearts">${'♥'.repeat(hearts)}${'♡'.repeat(5 - hearts)}</span></p><p>${PAWS[s.paw].name}　効き目${Math.round(v)}</p><p>戦いでは、猫の番に手を選ぶ</p><p>ユニット必殺と奥義の威力 +${s.lv * 2}%</p></div><div class="to-side tabs">${tab('cat', '猫')}${tab('paw', '手')}${tab('care', '世話')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark forge',
      acts,
    );
  }
}
