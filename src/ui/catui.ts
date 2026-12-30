import { CARES, CAT, CATS, FOODS, PAW_IDS, PAWS, PERKS, type CareId, type PawId, type PerkId } from '../config/cats';
import { cared, hasPerk, myCat, pawAt, pawPower, pawRest, pawsOf, type CatState } from '../life/cats';
import { yen, type Life } from '../life/life';
import { ForgeUi } from './forge';
import { pawMark } from './glyphs';

/** 猫の世話。返り値は画面に出す一言 */
export interface CatActions {
  paw(p: PawId): string;
  /** 世話を始める。始まれば空文字、できなければ理由。i はごはんの番号 */ care(k: CareId, i?: number): string;
}
type Tab = 'paw' | 'care';
/** 世話の前後で変わったこと */
export interface CatGain {
  was: CatState;
  now: CatState;
  xp: number;
}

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
          const ate = cared(l, 'feed');
          return `${home ? '<p>世話をすると経験がたまり、レベルが上がる。どれも1日1回</p>' : '<p>世話は、自宅でできる</p>'}<div class="grid">${FOODS.map(
            (f, i) => {
              act(`food${i}`, () => a.care('feed', i));
              return `<button class="btn item${!home || ate || l.money < f.cost ? ' off' : ''}" data-a="food${i}"><b>${f.name}</b><em>${ate ? '満腹' : yen(f.cost)}</em><small>経験+${f.xp}　なつき+${f.bond}</small></button>`;
            },
          ).join('')}${(['play', 'brush'] as const)
            .map((k) => {
              const q = CARES[k],
                done = cared(l, k);
              act(k, () => a.care(k));
              return `<button class="btn item${!home || done ? ' off' : ''}" data-a="${k}"><b>${q.name}</b><em>${done ? 'また今度' : '無料'}</em><small>経験+${q.xp}　なつき+${q.bond}</small></button>`;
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
      `<div class="arm-head">${pawMark()}<div><b>${c.name}</b><u><s style="width:${s.lv >= CAT.max ? 100 : (s.xp / CAT.need(s.lv)) * 100}%"></s></u></div><em>Lv<strong>${s.lv}</strong>/${CAT.max}</em></div>${body}<div class="to-side purse"><b>${yen(l.money)}</b><p>なつき度 <span class="hearts">${'♥'.repeat(hearts)}${'♡'.repeat(5 - hearts)}</span></p><p>${PAWS[s.paw].name}　効き目${Math.round(v)}</p><p>戦いでは、猫パンチ・特技・道具から選ぶ</p><p>ユニット必殺と奥義の威力 +${s.lv * 2}%</p></div><div class="to-side tabs">${tab('care', '世話')}${tab('paw', '戦いの手')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark forge',
      acts,
    );
  }

  /** 世話の結果：レベル、経験、覚えたこと */
  catGrown(
    l: Life,
    title: string,
    said: string,
    g: CatGain,
    buttons: { text: string; note?: string; go: () => void }[],
  ) {
    const { was, now } = g,
      up = now.lv - was.lv,
      full = now.lv >= CAT.max,
      n = (v: number) => Math.round(v),
      learnt = [
        ...pawsOf(l.cat, now.lv)
          .filter((p) => !pawsOf(l.cat, was.lv).includes(p))
          .map((p) => `「${PAWS[p].name}」を覚えた`),
        ...(Object.keys(PERKS) as PerkId[])
          .filter((k) => hasPerk(now, k) && !hasPerk(was, k))
          .map((k) => `特技「${PERKS[k].name}」が身についた`),
      ],
      row = (name: string, a: number, b: number, unit = '') =>
        `<b>${name}</b><span>${a}${unit}${a === b ? '' : `→<strong class="rk">${b}${unit}</strong>`}</span>`;
    this.open(
      `<h2>${title}</h2><p>${up ? `<b class="rk">${CATS[l.cat].name}のレベルが${up}上がった！</b>` : said}</p><div class="arm-head">${pawMark()}<div><b>${CATS[l.cat].name}</b><u><s style="width:${full ? 100 : (now.xp / CAT.need(now.lv)) * 100}%"></s></u></div><em>Lv<strong>${up ? `${was.lv}→${now.lv}` : now.lv}</strong></em></div><div class="help cat-gain">${row(
        'なつき度',
        n(was.bond),
        n(now.bond),
      )}${row('猫パンチの威力', n(pawPower(l.cat, was, 'punch')), n(pawPower(l.cat, now, 'punch')))}${row('癒やしの手の回復', n(pawPower(l.cat, was, 'heal')), n(pawPower(l.cat, now, 'heal')))}<b>経験</b><span>+${g.xp}${full ? '（最大）' : `　次のレベルまで あと${CAT.need(now.lv) - now.xp}`}</span></div>${learnt.map((t) => `<p><b class="rk">${t}</b></p>`).join('')}${buttons
        .map(
          (b, i) =>
            `<button class="btn${i ? '' : ' main'}" data-a="b${i}">${b.text}${b.note ? `<small>${b.note}</small>` : ''}</button>`,
        )
        .join('')}`,
      'dark grown',
      Object.fromEntries(buttons.map((b, i) => [`b${i}`, b.go])),
    );
  }
}
