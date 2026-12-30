import {
  GIFTS,
  KINDS,
  LR_GIFTS,
  LR_MAX,
  NODE_IDS,
  NODES,
  RANK_MAX,
  rankPrice,
  SHARD_IDS,
  SHARDS,
  STAT_IDS,
  STATS,
  ZEALS,
  type NodeId,
  type Price,
  type StatId,
  type ZealId,
} from '../config/arms';
import { ARTES } from '../config/artes';
import { STYLES } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { armOf, armState, isLR } from '../life/arms';
import { yen, type Life } from '../life/life';
import {
  ORB_IDS,
  ORB_KINDS,
  orbName,
  ORBS,
  SOCKET,
  TRAIT_IDS,
  TRAITS,
  type OrbId,
  type OrbKind,
  type Traits,
} from '../config/orbs';
import { orbLv, orbNext, setOrbs, socketsOf, traitsOf, wornOn } from '../life/orbs';
import { ITEM_IDS, ITEMS, STORES, type ItemId, type StoreId } from '../config/items';
import { held, itemNote } from '../life/items';
import { glyph, itemGlyph, orbGlyph } from './glyphs';
import { CommandUi } from './command';

/** 武器を育てる操作。できたら空文字、できなければ理由が返る */
export interface ForgeActions {
  rank(g: GearId): string;
  unlock(g: GearId, n: NodeId): string;
  kind(g: GearId, i: number): string;
  /** 穴に石をはめる。0 で外す */ orb(g: GearId, slot: number, uid: number): string;
  buyOrb(id: OrbId): string;
  /** 強くてニューゲームで、一気に最高まで */ perfect(g: GearId): string;
}
type Tab = 'stat' | 'node' | 'kind' | 'orb';

export const MARK = { post: '銀', meet: '風', cost: '雷', guts: '炎', top: '天', trump: '星', lr: '覇' };
const show = (id: StatId, v: number) => {
  const u = STATS[id].unit;
  return u === '%'
    ? `${(v * 100).toFixed(1).replace('.0', '')}%`
    : u === 'cm'
      ? `+${Math.round(v * 100)}cm`
      : `${Math.round(v * 100)}`;
};

/** 武器を鍛える画面：能力・派生・種類の3枚 */
export abstract class ForgeUi extends CommandUi {
  private sheetTab: Tab = 'stat';

  /** 値段。足りないものは赤くする */
  protected price(l: Life, p: Price) {
    const L = SHARD_IDS.filter((id) => p[id]).map(
      (id) =>
        `<span class="${(l.shards[id] ?? 0) < p[id]! ? 'no' : ''}"><i class="shard">${MARK[id]}</i>${p[id]}</span>`,
    );
    if (p.money) L.unshift(`<span class="${l.money < p.money ? 'no' : ''}">${yen(p.money)}</span>`);
    return `<span class="price">${L.join('')}</span>`;
  }
  /** 魔晶石をはめる画面。bar は装備の札（wearui.ts） */
  orbs(l: Life, a: ForgeActions, bar: { html: string; acts: Record<string, () => void> }, back: () => void) {
    this.sheetTab = 'orb';
    this.forge(l, a, back, bar);
  }
  forge(
    l: Life,
    a: ForgeActions,
    back: () => void,
    bar: { html: string; acts: Record<string, () => void> } | null = null,
  ) {
    if (!bar && this.sheetTab === 'orb') this.sheetTab = 'stat';
    const g = l.gear,
      w = WEAPONS[g],
      s = armState(l, g),
      now = armOf(s, g),
      lr = isLR(s),
      top = s.rank >= LR_MAX,
      acts: Record<string, () => void> = { back },
      again = () => {
        const y = this.scroll;
        this.forge(l, a, back, bar);
        this.scroll = y;
      },
      act = (id: string, run: () => string, done: string) => {
        acts[id] = () => {
          const no = run();
          again();
          this.toast(no || done, 1.8);
        };
      };
    for (const t of ['stat', 'node', 'kind'] as const)
      acts[`tab-${t}`] = () => {
        this.sheetTab = t;
        this.scroll = 0;
        this.forge(l, a, back, bar);
      };
    // 次のランクで覚える技
    const learn = STYLES[w.style].techs.find((q) => q.rank === s.rank + 1);
    act(
      'rank',
      () => a.rank(g),
      s.rank === RANK_MAX
        ? `LRに進化した！「${LR_GIFTS[g].name}」が目を覚ました`
        : `ランク${s.rank + 1}になった！${learn ? `「${learn.name}」を覚えた` : ''}`,
    );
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
            return `<button class="btn item node${has ? ' got' : low ? ' off' : ''}" data-a="${id}"><b>${name}</b><em>${has ? '解放済み' : `ランク${d.rank}`}</em><small>${note}</small>${has ? '' : `<small>${this.price(l, d.price)}</small>`}</button>`;
          }).join('')}${(() => {
            const q = LR_GIFTS[g];
            acts.lrgift = () => this.toast(lr ? 'いつも働いている' : `ランク${RANK_MAX}でLRに進化させると加わる`, 1.8);
            return `<button class="btn item node${lr ? ' got' : ' off'}" data-a="lrgift"><b>${q.name}</b><em>${lr ? '解放済み' : 'LR進化'}</em><small>${q.note}</small></button>`;
          })()}</div>`,
        kind: () =>
          `<div class="grid one">${KINDS[g]
            .map((k, i) => {
              const own = s.kinds.includes(i),
                mods = STAT_IDS.filter((id) => k.mod[id])
                  .map((id) => {
                    const v = Math.round(k.mod[id]! * 100);
                    return `<span class="${v < 0 ? 'down' : 'yes'}">${STATS[id].name}${v < 0 ? '−' : '+'}${Math.abs(v)}${STATS[id].unit}</span>`;
                  })
                  .join('');
              act(`kind${i}`, () => a.kind(g, i), `${k.name}に替えた`);
              return `<button class="btn item" data-a="kind${i}"><b>${k.name}</b><em>${s.kind === i ? '使用中' : own ? '替える' : k.prize ? '福引★5' : this.price(l, k.price)}</em><small>${k.note}${mods ? `　<span class="price">${mods}</span>` : ''}</small></button>`;
            })
            .join('')}</div>`,
        orb: () => this.sockets(l, g, a, act, acts, again),
      }[this.sheetTab]();
    const tab = (id: Tab, t: string) =>
      `<button class="btn tab${this.sheetTab === id ? ' on' : ''}" data-a="tab-${id}">${t}</button>`;
    const orb = this.sheetTab === 'orb',
      side = orb
        ? `${this.fitted(l, g)}`
        : `<div class="to-side purse"><b>${yen(l.money)}</b><div>${SHARD_IDS.map((id) => `<span><i class="shard">${MARK[id]}</i>${l.shards[id] ?? 0}</span>`).join('')}</div></div>`,
      head = `<div class="arm-head${lr ? ' lr' : ''}">${glyph(w.style, 'light')}<div><b>${lr ? '<i>LR</i>' : ''}${KINDS[g][s.kind].name}</b><u><s style="width:${(lr ? (s.rank - RANK_MAX) / (LR_MAX - RANK_MAX) : s.rank / RANK_MAX) * 100}%"></s></u></div><em>ランク<strong>${s.rank}</strong>/${lr ? LR_MAX : RANK_MAX}</em></div>`,
      main = orb
        ? '<button class="btn main" data-a="shop">魔晶石の店</button>'
        : `<button class="btn main" data-a="rank">${top ? '最高ランク' : `${s.rank === RANK_MAX ? 'LRに進化させる' : 'ランクを上げる'}<small>${this.price(l, rankPrice(s.rank))}</small>`}</button>${l.plus ? '<button class="btn" data-a="max">最高まで鍛える</button>' : '<button class="btn" data-a="where">カケラの集め方</button>'}`;
    this.open(
      `${orb ? `<h2>魔晶石</h2><p>${KINDS[g][s.kind].name}（ランク${s.rank}）にはめる</p>` : head}${body}${side}${bar ? bar.html : `<div class="to-side tabs">${tab('stat', '能力')}${tab('node', '派生')}${tab('kind', '種類')}</div>`}${main}<button class="btn" data-a="back">もどる</button>`,
      'dark forge',
      {
        ...acts,
        ...bar?.acts,
        where: () => this.where(l, again),
        shop: () => this.orbShop(l, (id) => a.buyOrb(id), again),
      },
    );
  }
  private hole = 0;
  private orbKind: OrbKind | 'all' = 'all';
  /** 魔晶石をはめる1枚。穴と分類は動かず、下の表だけが送れる */
  private sockets(
    l: Life,
    g: GearId,
    a: ForgeActions,
    act: (id: string, run: () => string, done: string) => void,
    acts: Record<string, () => void>,
    again: () => void,
  ) {
    const S = setOrbs(l, g),
      n = socketsOf(armState(l, g).rank);
    if (this.hole >= n) this.hole = 0;
    const holes = SOCKET.at
        .map((rank, i) => {
          const o = S[i];
          acts[`hole${i}`] = () => {
            if (i >= n) {
              this.toast(`ランク${rank}で開く`, 1.6);
              return;
            }
            this.hole = i;
            again();
          };
          return `<button class="hole${o ? ' set' : ''}${i === this.hole ? ' on' : ''}${i >= n ? ' shut' : ''}" data-a="hole${i}" aria-label="穴${i + 1}">${o ? orbGlyph(o.id) : i >= n ? `<small>ランク<br>${rank}</small>` : ''}</button>`;
        })
        .join(''),
      now = S[this.hole];
    if (now) act('off', () => a.orb(g, this.hole, 0), '外した');
    // 同じ石・同じ育ち・同じ付け先は、1行にまとめて個数で見せる
    const rows = new Map<string, { uids: number[]; id: OrbId; lv: number; next: number; on: GearId | null }>();
    for (const o of l.orbs) {
      const on = wornOn(l, o.uid),
        key = [o.id, o.xp, on ? o.uid : 0].join(),
        r = rows.get(key);
      if (r) r.uids.push(o.uid);
      else rows.set(key, { uids: [o.uid], id: o.id, lv: orbLv(o), next: orbNext(o), on });
    }
    const list = [...rows.values()]
      .filter((r) => this.orbKind === 'all' || ORBS[r.id].kind === this.orbKind)
      // いまの武器にはめてある石を先頭に、あとは値の張る順
      .sort(
        (p, q) =>
          Number(q.on === g) - Number(p.on === g) ||
          ORBS[q.id].price - ORBS[p.id].price ||
          q.lv - p.lv ||
          q.next - p.next,
      );
    return `<div class="holes">${holes}</div>${this.kinds(acts, again)}<div class="ledger bag"><p><span>魔晶石</span><span>効果</span><span>Lv</span><span>装着先</span><span>数</span></p><div class="scroller">${
      list
        .map((r) => {
          const u = r.uids[0],
            here = now?.uid === u;
          act(
            `orb${u}`,
            () => {
              const no = a.orb(g, this.hole, here ? 0 : u);
              // はめたら、次の空いた穴へ進む
              if (!no && !here) {
                const free = setOrbs(l, g).findIndex((q) => !q);
                if (free >= 0) this.hole = free;
              }
              return no;
            },
            here ? '外した' : `${orbName(r.id)}をはめた`,
          );
          return `<button class="line${r.on === g ? ' got' : ''}${here ? ' on' : ''}" data-a="orb${u}"><b>${orbGlyph(r.id)}${ORBS[r.id].name}</b><span>${this.effect(r.id, r.lv)}</span><em>${r.lv}<u><s style="width:${r.next * 100}%"></s></u></em><span>${r.on === g ? `穴${S.findIndex((q) => q?.uid === u) + 1}` : r.on ? KINDS[r.on][armState(l, r.on).kind].name : 'なし'}</span><em>${r.uids.length}</em></button>`;
        })
        .join('') || '<p class="none">この分類の石は、まだ持っていない</p>'
    }</div></div>`;
  }
  /** 魔晶石の画面の右側：選んでいる穴と、はめた石の合計 */
  private fitted(l: Life, g: GearId) {
    const o = setOrbs(l, g)[this.hole];
    return `<div class="to-side fitted"><p><b>穴${this.hole + 1}　${o ? `${ORBS[o.id].name}　Lv${orbLv(o)}` : '空き'}</b>${o ? '<button class="link" data-a="off">外す</button>' : ''}</p><small>${o ? '表の石を押すと入れ替わる' : '表の石を押すとはまる'}</small><p class="sum"><b>合計</b>${this.traits(traitsOf(l, g)) || 'なし'}</p></div>`;
  }
  /** 分類の札 */
  private kinds(acts: Record<string, () => void>, again: () => void) {
    return `<div class="tabs kinds">${(['all', ...Object.keys(ORB_KINDS)] as (OrbKind | 'all')[])
      .map((k) => {
        acts[`kind-${k}`] = () => {
          this.orbKind = k;
          again();
          this.scroll = 0;
        };
        return `<button class="tab${this.orbKind === k ? ' on' : ''}" data-a="kind-${k}">${k === 'all' ? '全部' : ORB_KINDS[k]}</button>`;
      })
      .join('')}</div>`;
  }
  /** 効き目を文字にする。0 のものは出さない */
  private traits(t: Partial<Traits>) {
    return TRAIT_IDS.filter((k) => t[k])
      .map((k) => {
        const { name, unit, cut } = TRAITS[k],
          v = t[k]!,
          n = unit === '%' ? Math.round(Math.abs(v) * 100) : Math.abs(v);
        return `<i>${name}${v < 0 !== !!cut ? '−' : '+'}${n.toLocaleString()}${unit}</i>`;
      })
      .join('');
  }
  private effect(id: OrbId, lv: number) {
    return this.traits(
      Object.fromEntries(TRAIT_IDS.map((k) => [k, ORBS[id].fx[k]?.[lv - 1] ?? 0])) as unknown as Partial<Traits>,
    );
  }
  private pick: OrbId = 'ruin';
  /** 魔晶石の売り場。dark は闇商人で、禁断の石も並ぶ */
  orbShop(l: Life, buy: (id: OrbId) => string, back: () => void, dark = false) {
    const again = () => {
        const y = this.scroll;
        this.orbShop(l, buy, back, dark);
        this.scroll = y;
      },
      acts: Record<string, () => void> = { back },
      goods = ORB_IDS.filter((id) => dark || !ORBS[id].dark)
        .filter((id) => this.orbKind === 'all' || ORBS[id].kind === this.orbKind)
        .sort((p, q) => ORBS[q].price - ORBS[p].price);
    if (!goods.includes(this.pick)) this.pick = goods[0] ?? 'power';
    const own = (id: OrbId) => l.orbs.filter((o) => o.id === id).length,
      d = ORBS[this.pick],
      poor = l.money < d.price;
    acts.buy = () => {
      const no = buy(this.pick);
      again();
      this.toast(no || `${orbName(this.pick)}を手に入れた`, 1.8);
    };
    this.open(
      `${dark ? `<h2>${STORES.dark.name}</h2>` : '<h2>魔晶石の店</h2>'}${this.kinds(acts, again)}<div class="ledger"><p><span>魔晶石</span><span>効果（Lv1）</span><span>値段</span><span>所持</span></p><div class="scroller">${
        goods
          .map((id) => {
            acts[id] = () => {
              this.pick = id;
              again();
            };
            return `<button class="line${id === this.pick ? ' on' : ''}" data-a="${id}"><b>${orbGlyph(id)}${ORBS[id].name}</b><span>${this.effect(id, 1)}</span><em class="${l.money < ORBS[id].price ? 'no' : ''}">${yen(ORBS[id].price)}</em><em>${own(id)}</em></button>`;
          })
          .join('') || '<p class="none">この分類の石は、置いていない</p>'
      }</div></div><div class="to-side purse"><b>${yen(l.money)}</b></div>${
        goods.length
          ? `<div class="to-side fitted"><p><b>${orbName(this.pick)}</b></p><small>${d.note}</small><p class="sum"><b>育つと（Lv3）</b>${this.effect(this.pick, 3)}</p></div><button class="btn main${poor ? ' off' : ''}" data-a="buy">買う<small>${yen(d.price)}</small></button>`
          : ''
      }<button class="btn" data-a="back">${dark ? '店を出る' : 'もどる'}</button>`,
      `dark forge${dark ? ' black' : ''}`,
      acts,
    );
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
        }).join('') || '<p>何も持っていない。街の薬局・バーガー店・喫茶店で買える</p>'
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
    if (id === 'arte') return [ARTES[g].name, '闘気を200までためられ、200で奥義を出せる'];
    if (id in ZEALS) return [ZEALS[id as ZealId].name, ZEALS[id as ZealId].note];
    const q = GIFTS[g][Number(id.at(-1)) - 1];
    return [q.name, q.note];
  }
  private where(l: Life, back: () => void) {
    this.open(
      `<h2>カケラの集め方</h2><p>銀・風・雷・炎は誰からでも出る。役職者は大量に落とす。覇晶は、ランク30の先「LR」に使う</p><div class="help">${SHARD_IDS.map((id) => `<b><i class="shard">${MARK[id]}</i>${SHARDS[id].name}</b><span>${SHARDS[id].from}　<b class="rk">${l.shards[id] ?? 0}個</b></span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
}
