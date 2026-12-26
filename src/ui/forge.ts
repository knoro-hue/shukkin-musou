import {
  GIFTS,
  KINDS,
  NODE_IDS,
  NODES,
  RANK_MAX,
  rankPrice,
  SHARD_IDS,
  SHARDS,
  STAT_IDS,
  STATS,
  type NodeId,
  type Price,
  type StatId,
} from '../config/arms';
import { ARTES } from '../config/artes';
import { STYLES } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { armOf, armState } from '../life/arms';
import { yen, type Life } from '../life/life';
import { glyph } from './glyphs';
import { SheetUi } from './sheet';

/** 武器を育てる操作。できたら空文字、できなければ理由が返る */
export interface ForgeActions {
  rank(g: GearId): string;
  unlock(g: GearId, n: NodeId): string;
  kind(g: GearId, i: number): string;
}
type Tab = 'stat' | 'node' | 'kind';

export const MARK = { post: '役', meet: '会', cost: '経', guts: '根', top: '社', trump: '札' };
const show = (id: StatId, v: number) => {
  const u = STATS[id].unit;
  return u === '%'
    ? `${(v * 100).toFixed(1).replace('.0', '')}%`
    : u === 'cm'
      ? `+${Math.round(v * 100)}cm`
      : `${Math.round(v * 100)}`;
};

/** 武器を鍛える画面：能力・派生・種類の3枚 */
export abstract class ForgeUi extends SheetUi {
  private page: Tab = 'stat';

  /** 値段。足りないものは赤くする */
  protected price(l: Life, p: Price) {
    const L = SHARD_IDS.filter((id) => p[id]).map(
      (id) =>
        `<span class="${(l.shards[id] ?? 0) < p[id]! ? 'no' : ''}"><i class="shard" style="background:${SHARDS[id].color}">${MARK[id]}</i>${p[id]}</span>`,
    );
    if (p.money) L.unshift(`<span class="${l.money < p.money ? 'no' : ''}">${yen(p.money)}</span>`);
    return `<span class="price">${L.join('')}</span>`;
  }
  forge(l: Life, a: ForgeActions, back: () => void) {
    const g = l.gear,
      w = WEAPONS[g],
      s = armState(l, g),
      now = armOf(s, g),
      top = s.rank >= RANK_MAX,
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
        this.page = t;
        this.scroll = 0;
        this.forge(l, a, back);
      };
    act('rank', () => a.rank(g), `ランク${s.rank + 1}になった！`);
    const next = armOf({ ...s, rank: Math.min(RANK_MAX, s.rank + 1) }, g),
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
          }).join('')}</div>`,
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
      }[this.page]();
    const tab = (id: Tab, t: string) =>
      `<button class="btn tab${this.page === id ? ' on' : ''}" data-a="tab-${id}">${t}</button>`;
    this.open(
      `<div class="arm-head">${glyph(w.style, 'light')}<div><b>${KINDS[g][s.kind].name}</b><u><s style="width:${(s.rank / RANK_MAX) * 100}%"></s></u></div><em>ランク<strong>${s.rank}</strong>/${RANK_MAX}</em></div>${body}<div class="to-side purse"><b>${yen(l.money)}</b><div>${SHARD_IDS.map((id) => `<span><i class="shard" style="background:${SHARDS[id].color}">${MARK[id]}</i>${l.shards[id] ?? 0}</span>`).join('')}</div></div><div class="to-side tabs">${tab('stat', '能力')}${tab('node', '派生')}${tab('kind', '種類')}</div><button class="btn main" data-a="rank">${top ? '最高ランク' : `ランクを上げる<small>${this.price(l, rankPrice(s.rank))}</small>`}</button><button class="btn" data-a="where">カケラの集め方</button><button class="btn" data-a="back">もどる</button>`,
      'dark forge',
      {
        ...acts,
        where: () => this.where(l, again),
      },
    );
  }
  /** 派生の名前と説明 */
  private node(g: GearId, id: NodeId): [string, string] {
    const M = STYLES[WEAPONS[g].style].moves;
    if (id === 'arte') return [ARTES[g].name, 'やる気が2本分たまると、必殺が奥義になる'];
    if (id === 'combo1') return [M.x1.name, 'コンボ追加 一：弱の連続技が1段増える'];
    if (id === 'combo2') return [M.y1.name, 'コンボ追加 二：強の連続技が1段増える'];
    if (id === 'combo3') return [M.x2.name, 'コンボ追加 三：弱の連続技がさらに1段増える'];
    const q = GIFTS[g][Number(id.at(-1)) - 1];
    return [q.name, q.note];
  }
  private where(l: Life, back: () => void) {
    this.open(
      `<h2>カケラの集め方</h2><p>強敵を殴り倒すと手に入る。倒すたびに相手も強くなり、落とす数も増えていく</p><div class="help">${SHARD_IDS.map((id) => `<b><i class="shard" style="background:${SHARDS[id].color}">${MARK[id]}</i>${SHARDS[id].name}</b><span>${SHARDS[id].from}　<b class="rk">${l.shards[id] ?? 0}個</b></span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
}
