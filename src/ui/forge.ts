import {
  GIFTS,
  KINDS,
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
  type Stats,
  type ZealId,
} from '../config/arms';
import { ARTES } from '../config/artes';
import { STYLES } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { craftOf, scoreOf, starOf, titleOfPiece } from '../life/affix';
import { armOf, armState, isLR, pieceOf, type Piece } from '../life/arms';
import { FORGE, FX, GRADES } from '../config/affix';
import { audio } from '../audio/audio';
import { yen, type Life } from '../life/life';
import { ITEM_IDS, ITEMS, STORES, type ItemId, type StoreId } from '../config/items';
import { held, itemNote } from '../life/items';
import { itemGlyph } from './glyphs';
import { BoardUi, MARK, type Light } from './boardui';

/** 武器を育てる操作。できたら空文字、できなければ理由が返る */
export interface ForgeActions {
  rank(g: GearId): string;
  unlock(g: GearId, n: NodeId): string;
  /** 1本ずつの操作 */ use(g: GearId, uid: number): string;
  recast(g: GearId, uid: number): string;
  undo(g: GearId, uid: number, fx: Piece['fx']): string;
  sell(g: GearId, uid: number): string;
  lock(g: GearId, uid: number): string;
  /** 結晶盤の結晶を灯す */ light: Light;
  /** 闇商人からカケラを買う */ buyShard(i: number): string;
  /** 強くてニューゲームで、一気に最高まで */ perfect(g: GearId): string;
}
type Tab = 'stat' | 'node' | 'kind';

const show = (id: StatId, v: number) => {
  const u = STATS[id].unit;
  return u === '%'
    ? `${(v * 100).toFixed(1).replace('.0', '')}%`
    : u === 'cm'
      ? `+${Math.round(v * 100)}cm`
      : `${Math.round(v * 100)}`;
};

/** 武器を鍛える画面：能力・派生・持ち物の3枚 */
export abstract class ForgeUi extends BoardUi {
  private sheetTab: Tab = 'stat';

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
    for (const t of ['stat', 'node', 'kind'] as const)
      acts[`tab-${t}`] = () => {
        this.sheetTab = t;
        this.scroll = 0;
        this.forge(l, a, back);
      };
    // 次のランクで覚える技
    const learn = STYLES[w.style].techs.find((q) => q.rank === s.rank + 1);
    act(
      'rank',
      () => a.rank(g),
      s.rank === RANK_MAX
        ? `伝説の武器に進化した！「${LR_GIFTS[g].name}」が目を覚ました`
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
            acts.lrgift = () =>
              this.toast(lr ? 'いつも働いている' : `ランク${RANK_MAX}で伝説の武器に進化させると加わる`, 1.8);
            return `<button class="btn item node${lr ? ' got' : ' off'}" data-a="lrgift"><b>${q.name}</b><em>${lr ? '解放済み' : '伝説へ進化'}</em><small>${q.note}</small></button>`;
          })()}</div>`,
        kind: () =>
          `<p class="craft">${this.craft(l)}</p><div class="grid one">${[...s.bag]
            .sort((x, y) => Number(y.uid === s.use) - Number(x.uid === s.use) || scoreOf(g, y) - scoreOf(g, x))
            .map((q) => {
              acts[`p${q.uid}`] = () => this.piece(l, a, g, q.uid, again);
              return `<button class="btn item pic${q.uid === s.use ? ' now' : ''}" data-a="p${q.uid}">${this.art(g, q.kind, now.tier)}<b>${titleOfPiece(g, q)}</b><em>${q.lock ? '鍵　' : ''}${q.uid === s.use ? '装備中' : `★${starOf(g, q.kind)}`}</em><small>${this.effects(q) || '特殊効果なし'}</small></button>`;
            })
            .join('')}</div>`,
      }[this.sheetTab]();
    const tab = (id: Tab, t: string) =>
      `<button class="btn tab${this.sheetTab === id ? ' on' : ''}" data-a="tab-${id}">${t}</button>`;
    const side = `<div class="to-side purse"><b>${yen(l.money)}</b><div><span></span><span><i class="shard">${MARK.lr}</i>${SHARDS.lr.name} ${l.shards.lr ?? 0}</span><span></span></div></div>`,
      head = `<div class="arm-head${lr ? ' lr' : ''}">${this.art(g, now.kind, now.tier)}<div><b>${lr ? '<i>伝説</i>' : ''}${titleOfPiece(g, pieceOf(s))}</b><u><s style="width:${(lr ? (s.rank - RANK_MAX) / (LR_MAX - RANK_MAX) : s.rank / RANK_MAX) * 100}%"></s></u></div><em>ランク<strong>${s.rank}</strong>/${lr ? LR_MAX : RANK_MAX}</em></div>`,
      main = `<button class="btn main" data-a="rank">${top ? '最高ランク' : `${s.rank === RANK_MAX ? '伝説の武器に進化させる' : 'ランクを上げる'}<small>${this.price(l, rankPrice(s.rank))}</small>`}</button>${l.plus ? '<button class="btn" data-a="max">最高まで鍛える</button>' : '<button class="btn" data-a="where">覇晶の集め方</button>'}`;
    this.open(
      `${head}${body}${side}<div class="to-side tabs">${tab('stat', '能力')}${tab('node', '派生')}${tab('kind', `持ち物 ${s.bag.length}`)}</div>${main}<button class="btn" data-a="back">もどる</button>`,
      'dark forge',
      {
        ...acts,
        where: () => this.where(l, again),
      },
    );
  }
  /** 鑑定の段階。引くほど、戦うほど上がる */
  protected craft(l: Life) {
    const { lv, left } = craftOf(l);
    return `鑑定<b class="rk">Lv${lv}</b>${left ? `　次まで${left}` : '　最高'}　引く・倒す・打ち直すほど、良い効果が付きやすい`;
  }
  /** 1本の武器の中身：装備・打ち直し・鍵・手放す */
  private piece(l: Life, a: ForgeActions, g: GearId, uid: number, back: () => void, old?: Piece['fx']) {
    const s = armState(l, g),
      q = s.bag.find((o) => o.uid === uid);
    if (!q) return back();
    const again = () => this.refresh(() => this.piece(l, a, g, uid, back, old)),
      star = starOf(g, q.kind),
      on = q.uid === s.use,
      { mod, note } = KINDS[g][q.kind],
      act = (run: () => string, done: string, leave = false) => {
        const no = run();
        if (leave && !no) back();
        else again();
        this.toast(no || done, 1.6);
      };
    this.open(
      `<div class="piece s${star}">${this.art(g, q.kind, armOf(s, g).tier)}<em>${'★'.repeat(star)}</em><b>${titleOfPiece(g, q)}</b><p>${note}</p>${this.mods(mod)}</div><div class="fxs">${this.effects(q, true) || '<p>特殊効果は付いていない。打ち直すと、1つ以上付く</p>'}</div><p class="craft">${this.craft(l)}</p><div class="to-side purse"><b>${yen(l.money)}</b></div><button class="btn main" data-a="use">${on ? '装備中' : '装備する'}</button><button class="btn" data-a="recast">打ち直す<small>特殊効果を全て付け直す　${yen(FORGE.recastYen[star])}</small></button>${old ? `<button class="btn" data-a="undo">前の効果に戻す<small>${old.map(([id, k]) => `${GRADES[k]}${FX[id].name}`).join('・') || '効果なし'}</small></button>` : ''}<div class="row"><button class="btn" data-a="lock">${q.lock ? '鍵を外す' : '鍵をかける'}</button><button class="btn" data-a="sell">手放す<small>${yen(FORGE.sellYen[star])}</small></button><button class="btn" data-a="back">もどる</button></div>`,
      'dark forge',
      {
        back,
        use: () => (on ? back() : act(() => a.use(g, uid), `${titleOfPiece(g, q)}を装備した`)),
        recast: () => {
          if (q.lock) return this.toast('鍵がかかっている', 1.6);
          const was = q.fx,
            no = a.recast(g, uid),
            top = !no && q.fx.some((f) => f[1] === 2);
          if (!no) old = was;
          act(() => no, '打ち直した');
          if (top) {
            this.toast('極の効果が付いた！', 1.8);
            audio.sfx('clear');
          }
        },
        undo: () => {
          const was = old!;
          old = undefined;
          act(() => a.undo(g, uid, was), '前の効果に戻した');
        },
        lock: () => act(() => a.lock(g, uid), q.lock ? '鍵を外した' : '鍵をかけた'),
        sell: () => act(() => a.sell(g, uid), `${yen(FORGE.sellYen[star])}になった`, true),
      },
    );
  }
  /** 種類ごとの、能力値の増減 */
  protected mods(mod: Partial<Stats>) {
    const L = STAT_IDS.filter((id) => mod[id]).map((id) => {
      const v = Math.round(mod[id]! * 100);
      return `<i>${STATS[id].name}${v < 0 ? '−' : '+'}${Math.abs(v)}${STATS[id].unit}</i>`;
    });
    return L.length ? `<div class="sum">${L.join('')}</div>` : '';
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
    if (id === 'arte') return [ARTES[g].name, '闘気を200までためられ、200で最終奥義を出せる'];
    if (id in ZEALS) return [ZEALS[id as ZealId].name, ZEALS[id as ZealId].note];
    const q = GIFTS[g][Number(id.at(-1)) - 1];
    return [q.name, q.note];
  }
  private where(l: Life, back: () => void) {
    const from: [string, string][] = [
      ['必ず', 'プレジデント1個、ジョーカー2個、御堂・最上階の主 3個、伝説の敵1個'],
      ['たまに', 'エグゼクティブ・オフィサー 35%、リーダー 10〜15%'],
      ['福引', 'ランク30からは、重なった★5が1個になる'],
    ];
    this.open(
      `<h2>覇晶の集め方</h2><p>武器はお金だけでランク30まで鍛えられる。その先の「伝説の武器」に進化させ、50まで鍛える節目に、覇晶が要る　<b class="rk">いま${l.shards.lr ?? 0}個</b></p><div class="help">${from.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
}
