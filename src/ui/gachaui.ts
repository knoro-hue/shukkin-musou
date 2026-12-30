import { audio, vibrate } from '../audio/audio';
import { KINDS, STAT_IDS, STATS } from '../config/arms';
import { GACHA, GOODS, PACKS } from '../config/gacha';
import { ITEMS } from '../config/items';
import type { GearId } from '../config/weapons';
import { armsOf, type Prize } from '../life/gacha';
import type { Life } from '../life/life';
import type { Cue, Oracle } from '../render/oracle';
import { itemGlyph } from './glyphs';
import { RoomUi } from './roomui';

export interface GachaActions {
  draw(n: 1 | 10): Prize[] | null;
  /** 仮の購入。請求は起きない */ gems(n: number): void;
}
const num = (n: number) => n.toLocaleString('ja-JP');
const pct = (v: number) => `${(v * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
const GEM = '<i class="gem"></i>';

/** 福引の画面。背後の星の門と演出は render/oracle.ts が描く */
export abstract class GachaUi extends RoomUi {
  /** 背後に描く星の門。ゲームの側が渡す */ oracle: Oracle | null = null;

  /** 閉じたら、門を描くのをやめる */
  closeSheet() {
    super.closeSheet();
    this.oracle?.hide();
  }
  gacha(l: Life, a: GachaActions, back: () => void) {
    const again = () => this.gacha(l, a, back),
      el = this.open(
        `<h2>福引所</h2><div class="lure"></div><p class="odds">★5 ${pct(GACHA.rate5)}　★4 ${pct(GACHA.rate4)}　★5確定まで あと<b class="rk">${GACHA.pity - l.pity}回</b></p><div class="to-side purse"><b>${GEM}${num(l.gems)}</b></div><button class="btn main" data-a="ten">10回まわす<small>${GEM}${num(GACHA.ten)}　★4以上が1つ確定</small></button><button class="btn" data-a="one">1回まわす　${GEM}${GACHA.single}</button><div class="row"><button class="btn" data-a="rate">確率</button><button class="btn" data-a="buy">ジェム</button><button class="btn" data-a="back">もどる</button></div>`,
        'dark sky gacha',
        {
          back,
          ten: () => this.pull(l, a, 10, back),
          one: () => this.pull(l, a, 1, back),
          rate: () => this.rates(again),
          buy: () => this.shopGems(l, a, again),
        },
      ),
      box = el.querySelector('.lure')!,
      name = (g: GearId) => {
        box.innerHTML = `<em>★★★★★</em><b>${KINDS[g][3].name}</b><p>${KINDS[g][3].note}</p><i>${l.arms[g]?.kinds.includes(3) ? '入手済み' : '福引だけの名品'}</i>`;
      },
      o = this.oracle;
    if (!o) return;
    o.onLure = name;
    o.idle();
    if (o.lured) name(o.lured);
  }
  private pull(l: Life, a: GachaActions, n: 1 | 10, back: () => void) {
    const got = a.draw(n),
      again = () => this.gacha(l, a, back);
    if (!got) {
      this.shopGems(l, a, again);
      this.toast('ジェムが足りない', 1.8);
      return;
    }
    if (this.oracle) this.draws(got, () => this.prizes(l, a, got, n, back));
    else this.prizes(l, a, got, n, back);
  }
  /** 演出の間。触れると進み、「とばす」で結果へ。初めての★5だけは飛ばさない */
  private draws(got: Prize[], done: () => void) {
    const o = this.oracle!,
      el = this.open(
        '<div class="veil"></div><div class="won" hidden></div><div class="row"><button class="btn" data-a="skip">とばす</button></div>',
        'dark sky show',
        { skip: () => o.skip() },
      ),
      won = el.querySelector<HTMLElement>('.won')!;
    el.querySelector('.veil')!.addEventListener('pointerdown', () => o.tap());
    o.start(got, (c: Cue, i: number) => {
      const q = got[i];
      if (c === 'end') return done();
      if (c === 'start') audio.sfx('charge');
      else if (c === 'rise') {
        audio.sfx('crest');
        vibrate(40);
      } else if (c === 'burst') {
        audio.sfx('break');
        audio.sfx('special');
        vibrate([30, 40, 80]);
      } else if (c === 'crack') {
        audio.sfx('break');
        vibrate(50);
      } else if (c === 'seal') {
        won.hidden = true;
        el.classList.toggle('five', q.star === 5);
        audio.sfx(q.star === 5 ? 'charge' : 'swing');
      } else if (c === 'show') {
        el.classList.remove('five');
        won.className = `won s${q.star}`;
        won.innerHTML = this.card(q, got.length > 1 ? `${i + 1} / ${got.length}` : '');
        won.hidden = false;
        audio.sfx('break');
        audio.sfx(q.star === 5 ? 'clear' : q.star === 4 ? 'perfect' : 'pickup');
        if (q.star > 3) vibrate(q.star === 5 ? [40, 40, 40, 40, 160] : 40);
      }
    });
  }
  /** 当たった1つの説明 */
  private card(q: Prize, at: string) {
    const mod = q.gear && KINDS[q.gear][q.kind!].mod,
      stat = mod
        ? STAT_IDS.filter((id) => mod[id])
            .map((id) => {
              const v = Math.round(mod[id]! * 100);
              return `<i>${STATS[id].name}${v < 0 ? '−' : '+'}${Math.abs(v)}${STATS[id].unit}</i>`;
            })
            .join('')
        : '';
    return `${q.item ? `<div class="thing">${itemGlyph(q.item)}</div>` : ''}<em>${'★'.repeat(q.star)}</em><b>${q.name}</b><p>${q.fresh ? '<strong>NEW</strong>' : ''}${q.note}</p>${stat ? `<div class="sum">${stat}</div>` : ''}<small>${at}　画面に触れて次へ</small>`;
  }
  /** 結果の一覧 */
  private prizes(l: Life, a: GachaActions, got: Prize[], n: 1 | 10, back: () => void) {
    const cost = n === 10 ? GACHA.ten : GACHA.single;
    this.open(
      `<h2>福引の結果</h2><div class="prizes n${n}">${got
        .map(
          (q, i) =>
            `<span class="s${q.star}" style="animation-delay:${i * 0.05}s">${q.fresh ? '<strong>NEW</strong>' : ''}${q.gear ? this.art(q.gear, q.kind) : `<div class="art">${itemGlyph(q.item!)}</div>`}<em>${'★'.repeat(q.star)}</em><b>${q.name}</b><small>${q.fresh ? '新しく入手' : q.note.replace('重なった：', '')}</small></span>`,
        )
        .join(
          '',
        )}</div><div class="to-side purse"><b>${GEM}${num(l.gems)}</b></div><button class="btn main" data-a="more">もう一度<small>${GEM}${num(cost)}</small></button><button class="btn" data-a="back">もどる</button>`,
      'dark sky result',
      { back: () => this.gacha(l, a, back), more: () => this.pull(l, a, n, back) },
    );
    if (this.oracle) this.oracle.on = true;
  }
  private rates(back: () => void) {
    const list = (star: 3 | 4 | 5, rate: number) => {
        const L = armsOf(star);
        return `${L.map(({ g, i }) => KINDS[g][i].name).join('、')}（各${pct(rate / L.length)}）`;
      },
      three = 1 - GACHA.rate5 - GACHA.rate4,
      all = GOODS.reduce((n, q) => n + q[2], 0),
      goods = GOODS.map(([id, n, w]) => `${ITEMS[id].name}×${n} ${pct((three * (1 - GACHA.arm3) * w) / all)}`);
    this.open(
      `<h2>福引の確率</h2><div class="help"><b>★5 ${pct(GACHA.rate5)}</b><span>${list(5, GACHA.rate5)}</span><b>★4 ${pct(GACHA.rate4)}</b><span>${list(4, GACHA.rate4)}</span><b>★3 ${pct(three)}</b><span>${list(3, three * GACHA.arm3)}、${goods.join('、')}</span><b>確定</b><span>★5が出ないまま${GACHA.pity}回目になると、必ず★5。10回まわすと、★4以上が必ず1つ入る</span><b>重なったとき</b><span>★5はランク+${GACHA.dupe5}（ランク30からは覇晶）、★4はランク+${GACHA.dupe4}（ランク30からは${num(GACHA.sell4)}円）、★3は${num(GACHA.sell3)}円</span></div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
  private shopGems(l: Life, a: GachaActions, back: () => void) {
    const acts: Record<string, () => void> = { back };
    this.open(
      `<h2>ジェム</h2><p class="trial">これは仮の売り場です。押してもお金は一切かからず、<br>支払いの情報も聞きません。ジェムだけが増えます</p><div class="grid">${PACKS.map(
        (p, i) => {
          acts[`p${i}`] = () => {
            a.gems(p.gems);
            this.shopGems(l, a, back);
            this.toast(`ジェムが${num(p.gems)}増えた（請求なし）`, 2);
          };
          return `<button class="btn item" data-a="p${i}"><b>${p.name}</b><em>${GEM}${num(p.gems)}</em><small>想定価格 ${p.price} → お試し0円</small></button>`;
        },
      ).join(
        '',
      )}</div><div class="to-side purse"><b>${GEM}${num(l.gems)}</b></div><button class="btn main" data-a="back">もどる</button>`,
      'dark forge',
      acts,
    );
  }
}
