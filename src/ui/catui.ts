import { CARES, CAT, CATS, FOODS, PAW_IDS, PAWS, PERKS, type CareId, type PawId, type PerkId } from '../config/cats';
import { cared, caresLeft, hasPerk, myCat, pawAt, pawPower, pawRest, pawsOf, type CatState } from '../life/cats';
import { yen, type Life } from '../life/life';
import { ForgeUi } from './forge';
import { pawMark } from './glyphs';

/** 猫の世話。返り値は画面に出す一言 */
export interface CatActions {
  paw(p: PawId): string;
  /** 世話を始める。始まれば空文字、できなければ理由。i はごはんの番号 */ care(k: CareId, i?: number): string;
}
type Tab = 'paw' | 'care';

/** 猫の画面：手・世話の2枚 */
export abstract class CatUi extends ForgeUi {
  private leaf: Tab = 'care';

  /** home は、世話ができる自宅かどうか */
  cats(l: Life, a: CatActions, home: boolean, back: () => void) {
    const s = myCat(l),
      c = CATS[l.cat],
      acts: Record<string, () => void> = { back },
      act = (id: string, run: () => string) => {
        acts[id] = () => {
          const said = run(),
            y = this.scroll;
          // 世話が始まったら、画面は動きのほうへ替わっている
          if (!said) return;
          this.cats(l, a, home, back);
          this.scroll = y;
          this.toast(said, 1.9);
        };
      };
    for (const t of ['paw', 'care'] as const)
      acts[`tab-${t}`] = () => {
        this.leaf = t;
        this.cats(l, a, home, back);
      };
    const known = pawsOf(l.cat, s.lv),
      body = {
        paw: () =>
          `<div class="grid">${PAW_IDS.map((p) => {
            const has = known.includes(p);
            act(p, () => a.paw(p));
            return `<button class="btn item${has ? '' : ' off'}" data-a="${p}"><b>${pawMark()}${PAWS[p].name}</b><em>${s.paw === p ? 'お気に入り' : has ? (p === c.best ? '得意' : '') : `Lv${pawAt(l.cat, p)}`}</em><small>${PAWS[p].note}</small><small>${pawRest(s, p) ? `使うと${pawRest(s, p)}番休む` : '毎番使える'}</small></button>`;
          }).join('')}</div>`,
        care: () => {
          const spent = !caresLeft(l);
          return `${home ? '<p>世話をすると経験がたまり、レベルが上がる。1日に1つだけ</p>' : '<p>世話は、自宅でできる</p>'}<div class="grid">${FOODS.map(
            (f, i) => {
              act(`food${i}`, () => a.care('feed', i));
              return `<button class="btn item${!home || spent || l.money < f.cost ? ' off' : ''}" data-a="food${i}"><b>${f.name}</b><em>${spent ? (cared(l, 'feed') ? '満腹' : 'また明日') : yen(f.cost)}</em><small>経験+${f.xp}　なつき+${f.bond}</small></button>`;
            },
          ).join('')}${(['play', 'brush'] as const)
            .map((k) => {
              const q = CARES[k],
                done = !caresLeft(l);
              act(k, () => a.care(k));
              return `<button class="btn item${!home || done ? ' off' : ''}" data-a="${k}"><b>${q.name}</b><em>${done ? 'また明日' : '無料'}</em><small>経験+${q.xp}　なつき+${q.bond}</small></button>`;
            })
            .join('')}</div><div class="help">${(Object.keys(PERKS) as PerkId[])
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
      `<div class="arm-head">${pawMark()}<div><b>${c.name}</b><u><s style="width:${s.lv >= CAT.max ? 100 : (s.xp / CAT.need(s.lv)) * 100}%"></s></u></div><em>Lv<strong>${s.lv}</strong>/${CAT.max}</em></div>${body}<div class="to-side purse"><b>${yen(l.money)}</b><p>なつき度 <span class="hearts">${'♥'.repeat(hearts)}${'♡'.repeat(5 - hearts)}</span></p><p>${PAWS[s.paw].name}　効き目${Math.round(v)}</p><p>戦いでは、猫パンチ・特技・道具から選ぶ</p><p>ユニット奥義と最終奥義の威力 +${s.lv * 2}%</p></div><div class="to-side tabs">${tab('care', '世話')}${tab('paw', '戦いの手')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark forge',
      acts,
    );
  }
  /** 戦いの手を選ぶ画面を開く */
  protected paws(l: Life, a: CatActions, back: () => void) {
    this.leaf = 'paw';
    this.cats(l, a, true, back);
  }
  /** 猫のレベルと、次のレベルまでの経験 */
  protected catBar(l: Life, was = myCat(l)) {
    const s = myCat(l),
      full = s.lv >= CAT.max;
    return `<div class="arm-head cat-bar">${pawMark()}<div><b>${CATS[l.cat].name}</b><u><s style="width:${full ? 100 : (s.xp / CAT.need(s.lv)) * 100}%"></s></u></div><em>Lv<strong>${s.lv > was.lv ? `${was.lv}→${s.lv}` : s.lv}</strong>${full ? '最大' : `あと${CAT.need(s.lv) - s.xp}`}</em></div>`;
  }
  /** 猫の世話の中身：ごはん3種と、遊ぶ・ブラッシング */
  protected careList(l: Life, a: CatActions, acts: Record<string, () => void>, more: () => void) {
    const spent = !caresLeft(l),
      go = (id: string, run: () => string) => {
        acts[id] = () => {
          const no = run();
          if (no) this.toast(no, 1.8);
        };
      };
    acts.paws = more;
    FOODS.forEach((_, i) => go(`food${i}`, () => a.care('feed', i)));
    return `${this.catBar(l)}<div class="hub-links three">${FOODS.map(
      (f, i) =>
        `<button class="btn${spent || l.money < f.cost ? ' off' : ''}" data-a="food${i}">${f.name}<small>${spent ? (cared(l, 'feed') ? '満腹' : 'また明日') : yen(f.cost)}</small><small>経験+${f.xp}</small></button>`,
    ).join('')}${(['play', 'brush'] as const)
      .map((k) => {
        go(k, () => a.care(k));
        return `<button class="btn${spent ? ' off' : ''}" data-a="${k}">${CARES[k].short}<small>${spent ? 'また明日' : '無料'}</small><small>経験+${CARES[k].xp}</small></button>`;
      })
      .join('')}<button class="btn" data-a="paws">戦いの手<small>選ぶ</small></button></div>`;
  }
  /** 世話の前後で変わった所 */
  protected catGains(l: Life, was: CatState) {
    const now = myCat(l),
      n = (v: number) => `${Math.round(v)}`,
      power = (s: CatState, p: PawId) => n(pawPower(l.cat, s, p));
    return [
      { name: 'なつき度', was: n(was.bond), now: n(now.bond) },
      { name: '猫パンチ', was: power(was, 'punch'), now: power(now, 'punch') },
      { name: '癒やしの手', was: power(was, 'heal'), now: power(now, 'heal') },
    ];
  }
  /** 上がったレベルで覚えたこと */
  protected learnt(l: Life, was: CatState) {
    const now = myCat(l);
    return [
      ...pawsOf(l.cat, now.lv)
        .filter((p) => !pawsOf(l.cat, was.lv).includes(p))
        .map((p) => `「${PAWS[p].name}」を覚えた`),
      ...(Object.keys(PERKS) as PerkId[])
        .filter((k) => hasPerk(now, k) && !hasPerk(was, k))
        .map((k) => `「${PERKS[k].name}」が身についた`),
    ];
  }
}
