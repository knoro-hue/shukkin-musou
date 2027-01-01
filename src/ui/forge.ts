import {
  GIFTS,
  FORM_AT,
  FORMS,
  GEAR_IDS,
  LR_GIFTS,
  LR_MAX,
  NODE_IDS,
  NODES,
  RANK_MAX,
  rankPrice,
  SHARDS,
  STAT_IDS,
  STATS,
  ZEALS,
  type NodeId,
  type StatId,
  type ZealId,
} from '../config/arms';
import { ARTES } from '../config/artes';
import { allTechs } from '../config/moves';
import { FURY } from '../config/turns';
import { WEAPONS, type GearId } from '../config/weapons';
import { alchemyYen, atRisk, locksOf, oddsOf } from '../life/alchemy';
import { armName, armOf, armState, formOf, isLR, slotsOf } from '../life/arms';
import { CATS } from '../config/cats';
import { myCat } from '../life/cats';
import { FX, GRADES } from '../config/affix';
import type { Oracle } from '../render/oracle';
import { audio, vibrate } from '../audio/audio';
import { yen, type Life } from '../life/life';
import { ITEM_IDS, ITEMS, STORES, type ItemId, type StoreId } from '../config/items';
import { held, itemNote } from '../life/items';
import { itemGlyph } from './glyphs';
import { BoardUi, MARK, type Light } from './boardui';

/** 武器を育てる操作。できたら空文字、できなければ理由が返る */
export interface ForgeActions {
  rank(g: GearId): string;
  unlock(g: GearId, n: NodeId): string;
  /** 名前が変わって増えた枠を埋める */ fill(g: GearId): string;
  /** 猫錬金 */ brew(g: GearId): string;
  /** 能力を固定する・外す */ lock(g: GearId, i: number): string;
  /** 結晶盤の結晶を灯す */ light: Light;
  /** 闇商人からカケラを買う */ buyShard(i: number): string;
  /** 強くてニューゲームで、一気に最高まで */ perfect(g: GearId): string;
}
type Tab = 'stat' | 'node' | 'form';

const show = (id: StatId, v: number) => {
  const u = STATS[id].unit;
  return u === '%'
    ? `${(v * 100).toFixed(1).replace('.0', '')}%`
    : u === 'cm'
      ? `+${Math.round(v * 100)}cm`
      : `${Math.round(v * 100)}`;
};

/** 武器を鍛える画面：強さ・派生・進化の3枚 */
export abstract class ForgeUi extends BoardUi {
  private sheetTab: Tab = 'stat';
  /** 猫錬金の背景に描く魔法陣。ゲームの側が渡す */ oracle: Oracle | null = null;

  /** 閉じたら、魔法陣を描くのをやめる */
  closeSheet() {
    super.closeSheet();
    this.oracle?.hide();
  }

  forge(l: Life, a: ForgeActions, back: () => void) {
    const g = l.gear,
      w = WEAPONS[g],
      s = armState(l, g),
      now = armOf(s, g),
      lr = isLR(s),
      top = s.rank >= LR_MAX,
      acts: Record<string, () => void> = { back },
      again = () => {
        const y = this.scroll;
        this.forge(l, a, back);
        this.scroll = y;
      },
      act = (id: string, run: () => string, done: string) => {
        acts[id] = () => {
          const no = run();
          again();
          this.toast(no || done, 1.8);
        };
      };
    for (const t of ['stat', 'node', 'form'] as const)
      acts[`tab-${t}`] = () => {
        this.sheetTab = t;
        this.scroll = 0;
        this.forge(l, a, back);
      };
    // 次のレベルで覚える技
    const learn = allTechs(w.style).find((q) => q.rank === s.rank + 1),
      grows = FORM_AT.includes(s.rank + 1);
    act('rank', () => a.rank(g), `レベル${s.rank + 1}になった！${learn ? `「${learn.name}」を覚えた` : ''}`);
    // 名前が変わるときは、大きく見せる
    if (grows)
      acts.rank = () => {
        const was = armName(l, g),
          no = a.rank(g);
        if (no) return this.toast(no, 1.8);
        this.evolve(l, a, g, was, () => this.forge(l, a, back));
      };
    act('max', () => a.perfect(g), '極めた！ 全ての技と派生が使える');
    const next = armOf({ ...s, rank: Math.min(LR_MAX, s.rank + 1) }, g),
      body = {
        stat: () =>
          `<div class="params">${STAT_IDS.map((id) => {
            const n = show(id, next[id]),
              v = show(id, now[id]);
            return `<span>${STATS[id].name}</span><b>${v}${n !== v ? `<i>→${n}</i>` : ''}</b><small>${STATS[id].note}</small>`;
          }).join('')}</div>`,
        node: () =>
          `<div class="grid">${NODE_IDS.map((id) => {
            const d = NODES[id],
              has = s.nodes.includes(id),
              low = s.rank < d.rank,
              [name, note] = this.node(g, id);
            act(id, () => a.unlock(g, id), `「${name}」を解放した！`);
            return `<button class="btn item node${has ? ' got' : low ? ' off' : ''}" data-a="${id}"><b>${name}</b><em>${has ? '解放済み' : `レベル${d.rank}`}</em><small>${note}</small>${has ? '' : `<small>${this.price(l, d.price)}</small>`}</button>`;
          }).join('')}${(() => {
            const q = LR_GIFTS[g];
            acts.lrgift = () =>
              this.toast(lr ? 'いつも働いている' : `レベル${RANK_MAX + 1}で伝説の武器に進化させると加わる`, 1.8);
            return `<button class="btn item node${lr ? ' got' : ' off'}" data-a="lrgift"><b>${q.name}</b><em>${lr ? '解放済み' : '伝説へ進化'}</em><small>${q.note}</small></button>`;
          })()}</div>`,
        form: () =>
          `<div class="grid one">${FORMS[g].names
            .map((n, i) => {
              const on = i === formOf(s),
                open = i <= formOf(s);
              acts[`f${i}`] = () => this.toast(open ? '手に入れた名前' : `レベル${FORM_AT[i]}で、この姿に変わる`, 1.6);
              return `<button class="btn item pic${on ? ' now' : open ? '' : ' off'}" data-a="f${i}">${this.art(g, Math.min(3, i), i)}<b>${n}</b><em>${on ? 'いまの姿' : `Lv${FORM_AT[i]}`}</em><small>能力の枠 ${i + 1}</small></button>`;
            })
            .join('')}</div>`,
      }[this.sheetTab]();
    const tab = (id: Tab, t: string) =>
      `<button class="btn tab${this.sheetTab === id ? ' on' : ''}" data-a="tab-${id}">${t}</button>`;
    const side = `<div class="to-side purse"><b>${yen(l.money)}</b><div><span></span><span><i class="shard">${MARK.lr}</i>${SHARDS.lr.name} ${l.shards.lr ?? 0}</span><span></span></div></div>`,
      head = `<div class="arm-head${lr ? ' lr' : ''}">${this.art(g, now.kind, now.tier)}<div><b>${lr ? '<i>伝説</i>' : ''}${armName(l, g)}</b><u><s style="width:${(s.rank / LR_MAX) * 100}%"></s></u></div><em>Lv<strong>${s.rank}</strong>/${LR_MAX}</em></div><div class="fxs">${this.effects(s.fx, true)}${s.fx.length < slotsOf(s) ? `<span><i class="fx none">空き枠</i><small>猫錬金で、能力が付く</small></span>` : ''}</div>`,
      main = `<button class="btn main" data-a="rank">${top ? '最高レベル' : `${s.rank === RANK_MAX ? '伝説の武器に進化させる' : grows ? 'レベルを上げて進化させる' : 'レベルを上げる'}<small>${this.price(l, rankPrice(s.rank))}</small>`}</button>${l.plus ? '<button class="btn" data-a="max">最高まで鍛える</button>' : ''}<button class="btn" data-a="brew">猫錬金<small>能力を付ける・付け直す</small></button>`;
    this.open(
      `${head}${body}${side}<div class="to-side tabs">${tab('stat', '強さ')}${tab('node', '派生')}${tab('form', '進化')}</div>${main}${s.rank >= RANK_MAX - 4 && !top ? '<div class="row"><button class="btn" data-a="where">覇晶の集め方</button><button class="btn" data-a="back">もどる</button></div>' : '<button class="btn" data-a="back">もどる</button>'}`,
      'dark forge',
      {
        ...acts,
        brew: () => this.brew(l, a, again),
        where: () => this.where(l, again),
      },
    );
  }
  /** 猫錬金：猫の魔力で、武器の能力を付け直す */
  brew(l: Life, a: ForgeActions, back: () => void, g: GearId = l.gear) {
    const s = armState(l, g),
      arm = armOf(s, g),
      n = slotsOf(s),
      held = locksOf(l, g),
      cost = alchemyYen(l, g),
      full = held >= n,
      [os, oa, ob] = oddsOf(l),
      pct = (v: number) => `${Math.round(v * 100)}%`,
      next = FORM_AT[n],
      again = () => this.refresh(() => this.brew(l, a, back, g)),
      turn = (k: number) => () =>
        this.brew(l, a, back, GEAR_IDS[(GEAR_IDS.indexOf(g) + k + GEAR_IDS.length) % GEAR_IDS.length]),
      acts: Record<string, () => void> = { back, prev: turn(-1), next: turn(1) },
      rows = Array.from({ length: n }, (_, i) => {
        const q = s.fx[i];
        if (!q) return '<div class="charm none"><b>空き枠</b><small>錬金すると、能力が付く</small></div>';
        acts[`s${i}`] = () => {
          const no = a.lock(g, i);
          again();
          if (no) this.toast(no, 1.4);
        };
        return `<button class="charm g${q.g}${q.lock ? ' held' : ''}" data-a="s${i}"><u>${GRADES[q.g]}</u><b>${FX[q.id].name}</b><em>${q.lock ? '固定中' : '固定する'}</em><small>${FX[q.id].note(FX[q.id].v[q.g])}</small></button>`;
      }).join('');
    let sure = false;
    acts.go = () => {
      if (full) return this.toast('全て固定してある', 1.6);
      if (l.money < cost) return this.toast('お金が足りない', 1.6);
      const risk = atRisk(l, g);
      if (risk && !sure) {
        sure = true;
        this.toast(`Sの「${FX[risk.id].name}」が固定されていない。もう一度押すと、付け直す`, 2.6);
        return;
      }
      const no = a.brew(g);
      if (no) return this.toast(no, 1.6);
      this.magic(Math.max(...s.fx.filter((q) => !q.lock).map((q) => q.g)), again);
    };
    this.open(
      `<h2>猫錬金</h2><div class="vat"><b>${armName(l, g)}</b><i>Lv${s.rank}　能力の枠 ${n}${next ? `（Lv${next}で＋1）` : ''}</i></div><div class="charms">${rows}</div><div class="to-side purse"><b>${yen(l.money)}</b><p class="odds">${CATS[l.cat].name} Lv${myCat(l).lv} の魔力　S ${pct(os)}　A ${pct(oa)}　B ${pct(ob)}</p></div><button class="btn main${full || l.money < cost ? ' off' : ''}" data-a="go">錬金する<small>${yen(cost)}${held ? `　固定${held}つで${held + 1}倍` : ''}</small></button><div class="row"><button class="btn" data-a="prev">前の武器</button><button class="btn" data-a="next">次の武器</button><button class="btn" data-a="back">もどる</button></div>`,
      'dark sky brew',
      acts,
    );
    this.oracle?.show(g, arm.kind, arm.tier);
  }
  /** 魔法の演出。画面に触れると早送りになる */
  private magic(best: number, done: () => void) {
    const o = this.oracle;
    if (!o) return done();
    const el = this.open('<div class="veil"></div>', 'dark sky show', {});
    el.querySelector('.veil')!.addEventListener('pointerdown', () => o.tap());
    audio.sfx('charge');
    audio.sfx('meow');
    o.brew(best, (c) => {
      if (c === 'rise') {
        audio.sfx('crest');
        vibrate(40);
        return;
      }
      audio.sfx('break');
      audio.sfx(best === 3 ? 'clear' : best === 2 ? 'perfect' : 'pickup');
      vibrate(best === 3 ? [40, 40, 40, 40, 160] : 30);
      done();
    });
  }
  /** 武器の名前が変わり、能力の枠が増える */
  private evolve(l: Life, a: ForgeActions, g: GearId, was: string, done: () => void) {
    const s = armState(l, g),
      n = s.fx.length;
    a.fill(g);
    const arm = armOf(s, g),
      card = () => {
        this.open(
          `<div class="won"><small>${was}</small><b>${armName(l, g)}</b><p>${isLR(s) && s.rank === RANK_MAX + 1 ? `伝説の武器に進化した！「${LR_GIFTS[g].name}」が目を覚ました` : '武器が進化した！'}　能力の枠 ${slotsOf(s) - 1} → ${slotsOf(s)}</p><div class="fxs">${this.effects(s.fx.slice(n), true)}</div></div><button class="btn main" data-a="ok">よし</button>`,
          'dark sky rose',
          { ok: done },
        );
        this.oracle?.show(g, arm.kind, arm.tier);
      };
    this.oracle?.show(g, arm.kind, arm.tier);
    this.magic(3, card);
  }
  /** 店の売り場。買うたびに描き直す */
  store(l: Life, id: StoreId, buy: (i: ItemId) => string, bag: () => void, back: () => void) {
    const s = STORES[id],
      acts: Record<string, () => void> = { back, bag };
    this.open(
      `<h2>${s.name}</h2><p>${s.note}</p><div class="grid">${ITEM_IDS.filter((i) => ITEMS[i].store === id)
        .map((i) => {
          acts[i] = () => {
            const no = buy(i);
            this.store(l, id, buy, bag, back);
            this.toast(no || `${ITEMS[i].name}を買った`, 1.4);
          };
          return this.good(
            i,
            `<em class="${l.money < ITEMS[i].price ? 'no' : ''}">${yen(ITEMS[i].price)}</em>`,
            l.bag[i] ?? 0,
          );
        })
        .join(
          '',
        )}</div><div class="to-side purse"><b>${yen(l.money)}</b></div><button class="btn main" data-a="back">店を出る</button><button class="btn" data-a="bag">持ち物</button>`,
      'dark',
      acts,
    );
  }
  /** 持ち物。その場で使える */
  bag(l: Life, body: () => string, use: (i: ItemId) => string, back: () => void) {
    const acts: Record<string, () => void> = { back },
      L = held(l);
    this.open(
      `<h2>持ち物</h2><p>${body()}</p><div class="grid">${
        L.map(({ id, n }) => {
          acts[id] = () => {
            const no = use(id);
            this.bag(l, body, use, back);
            this.toast(no || `${ITEMS[id].name}を使った`, 1.4);
          };
          return this.good(id, '<em>使う</em>', n);
        }).join('') || '<p>何も持っていない。駅ビルの薬局・バーガー店・喫茶店で買える</p>'
      }</div><button class="btn main" data-a="back">もどる</button>`,
      'dark',
      acts,
    );
  }
  private good(id: ItemId, right: string, n: number) {
    return `<button class="btn item orb" data-a="${id}">${itemGlyph(id)}<b>${ITEMS[id].name}</b>${right}<small>${itemNote(id)}　×${n}</small></button>`;
  }
  /** 派生の名前と説明 */
  private node(g: GearId, id: NodeId): [string, string] {
    if (id === 'arte') return [ARTES[g].name, `闘気${FURY.arte}で、最終奥義を出せる`];
    if (id in ZEALS) return [ZEALS[id as ZealId].name, ZEALS[id as ZealId].note];
    const q = GIFTS[g][Number(id.at(-1)) - 1];
    return [q.name, q.note];
  }
  private where(l: Life, back: () => void) {
    const from: [string, string][] = [
      ['必ず', 'プレジデント1個、ジョーカー2個、御堂・最上階の主 3個、伝説の敵1個'],
      ['たまに', 'エグゼクティブ・オフィサー 35%、リーダー 10〜15%'],
    ];
    this.open(
      `<h2>覇晶の集め方</h2><p>武器はお金だけでレベル29まで鍛えられる。30で「伝説の武器」に進化させ、50まで鍛える節目に、覇晶が要る　<b class="rk">いま${l.shards.lr ?? 0}個</b></p><div class="help">${from.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
}
