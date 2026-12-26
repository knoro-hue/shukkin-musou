import { audio } from '../audio/audio';
import { KINDS, SHARDS } from '../config/arms';
import { GACHA, GOODS3, GOODS4, PACKS, type Goods } from '../config/gacha';
import { WEAPONS } from '../config/weapons';
import { armsOf, type Prize } from '../life/gacha';
import type { Life } from '../life/life';
import { MARK } from './forge';
import { glyph, orbGlyph } from './glyphs';
import { RoomUi } from './roomui';

export interface GachaActions {
  draw(n: 1 | 10): Prize[] | null;
  /** 仮の購入。請求は起きない */ gems(n: number): void;
}
const num = (n: number) => n.toLocaleString('ja-JP');
const pct = (v: number) => `${(v * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
const GEM = '<i class="gem"></i>';

/** 福引の画面 */
export abstract class GachaUi extends RoomUi {
  gacha(l: Life, a: GachaActions, back: () => void) {
    const again = () => this.gacha(l, a, back),
      pull = (n: 1 | 10) => () => {
        const got = a.draw(n);
        if (got) this.prizes(l, a, got, n, back);
        else {
          this.shopGems(l, a, again);
          this.toast('ジェムが足りない', 1.8);
        }
      };
    this.open(
      `<h2>福引所</h2><div class="stand"><div class="drum"><u></u></div><div class="lure">${armsOf(5)
        .map(
          ({ g, i }) =>
            `<span class="${l.arms[g]?.kinds.includes(i) ? 'got' : ''}">${glyph(WEAPONS[g].style, 'light')}<b>${KINDS[g][i].name}</b></span>`,
        )
        .join(
          '',
        )}</div></div><p>★5は限定の武器${armsOf(5).length}種。重なるとランク+${GACHA.dupe5}<br>★5確定まで あと<b class="rk">${GACHA.pity - l.pity}回</b></p><div class="to-side purse"><b>${GEM}${num(l.gems)}</b><p>出勤・大成功・強敵退治でもらえる</p></div><button class="btn main" data-a="ten">10回まわす<small>${GEM}${num(GACHA.ten)}　★4以上が1つ確定</small></button><button class="btn" data-a="one">1回まわす　${GEM}${GACHA.single}</button><div class="row"><button class="btn" data-a="rate">確率</button><button class="btn" data-a="buy">ジェム</button></div><button class="btn" data-a="back">もどる</button>`,
      'dark forge gacha',
      { back, ten: pull(10), one: pull(1), rate: () => this.rates(again), buy: () => this.shopGems(l, a, again) },
    );
  }
  /** 当たりの発表 */
  private prizes(l: Life, a: GachaActions, got: Prize[], n: 1 | 10, back: () => void) {
    const top = Math.max(...got.map((q) => q.star)),
      cost = n === 10 ? GACHA.ten : GACHA.single,
      again = () => this.gacha(l, a, back),
      art = (q: Prize) =>
        q.gear
          ? glyph(WEAPONS[q.gear].style, 'light')
          : q.orb
            ? orbGlyph(q.orb)
            : q.goods!.shard
              ? `<i class="shard">${MARK[q.goods!.shard]}</i>`
              : '<i class="shard">円</i>',
      el = this.open(
        `<div class="stand roll s${top}"><div class="drum"><u></u></div><i class="ball"></i></div><div class="prizes n${n}">${got
          .map(
            (q, i) =>
              `<span class="s${q.star}" style="animation-delay:${1.5 + i * 0.09}s"><em>${'★'.repeat(q.star)}</em>${art(q)}<b>${q.name}</b><small>${q.note}</small></span>`,
          )
          .join(
            '',
          )}</div><div class="to-side purse"><b>${GEM}${num(l.gems)}</b></div><button class="btn main" data-a="more">もう一度<small>${GEM}${num(cost)}</small></button><button class="btn" data-a="back">もどる</button>`,
        'dark forge gacha',
        {
          back: again,
          more: () => {
            const next = a.draw(n);
            if (next) this.prizes(l, a, next, n, back);
            else {
              this.shopGems(l, a, again);
              this.toast('ジェムが足りない', 1.8);
            }
          },
        },
      ),
      cue = (ms: number, run: () => void) => window.setTimeout(() => el.isConnected && run(), ms);
    audio.sfx('swing');
    cue(550, () => audio.sfx('swing'));
    cue(1050, () => audio.sfx('pickup'));
    cue(1500, () => audio.sfx(top === 5 ? 'clear' : top === 4 ? 'pickup' : 'ui'));
  }
  private rates(back: () => void) {
    const rest = (star: 3 | 4) => (star === 4 ? GACHA.rate4 * (1 - GACHA.arm4) : 1 - GACHA.rate5 - GACHA.rate4),
      list = (g: Goods[], star: 3 | 4) => {
        const all = g.reduce((n, q) => n + q.w, 0);
        return g
          .map(
            (q) =>
              `${q.orb ? '魔晶石×1' : q.shard ? `${SHARDS[q.shard].name}×${q.n}` : `${num(q.money!)}円`} ${pct((rest(star) * q.w) / all)}`,
          )
          .join('、');
      },
      five = armsOf(5),
      four = armsOf(4),
      name = (q: { g: keyof typeof KINDS; i: number }) => KINDS[q.g][q.i].name;
    this.open(
      `<h2>福引の確率</h2><div class="help"><b>★5 ${pct(GACHA.rate5)}</b><span>${five.map(name).join('、')}（各${pct(GACHA.rate5 / five.length)}）</span><b>★4 ${pct(GACHA.rate4)}</b><span>${four.map(name).join('、')}（各${pct((GACHA.rate4 * GACHA.arm4) / four.length)}）、${list(GOODS4, 4)}</span><b>★3 ${pct(rest(3))}</b><span>${list(GOODS3, 3)}</span><b>確定</b><span>★5が出ないまま${GACHA.pity}回目になると、必ず★5。10回まわすと、★4以上が必ず1つ入る</span></div><button class="btn main" data-a="back">もどる</button>`,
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
