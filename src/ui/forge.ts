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
  ZEALS,
  type NodeId,
  type Price,
  type StatId,
  type ZealId,
} from '../config/arms';
import { ARTES } from '../config/artes';
import { STYLES, TIERS } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { armOf, armState } from '../life/arms';
import { yen, type Life } from '../life/life';
import { KIND_NAME, ORB_IDS, ORBS, SOCKET, type OrbId } from '../config/orbs';
import { orbLv, orbName, orbNext, setOrbs, socketsOf, wornOn, type Orb } from '../life/orbs';
import { glyph, orbGlyph } from './glyphs';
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

export const MARK = { post: '銀', meet: '風', cost: '雷', guts: '炎', top: '天', trump: '星' };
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
    for (const t of ['stat', 'node', 'kind', 'orb'] as const)
      acts[`tab-${t}`] = () => {
        this.sheetTab = t;
        this.scroll = 0;
        this.forge(l, a, back);
      };
    // 次のランクで覚える技
    const learn = STYLES[w.style].techs[TIERS.findIndex((q) => q.rank === s.rank + 1)];
    act('rank', () => a.rank(g), `ランク${s.rank + 1}になった！${learn ? `「${learn.name}」を覚えた` : ''}`);
    act('max', () => a.perfect(g), '極めた！ 全ての技と派生が使える');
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
        orb: () => this.sockets(l, g, a, act, acts, again),
      }[this.sheetTab]();
    const tab = (id: Tab, t: string) =>
      `<button class="btn tab${this.sheetTab === id ? ' on' : ''}" data-a="tab-${id}">${t}</button>`;
    this.open(
      `<div class="arm-head">${glyph(w.style, 'light')}<div><b>${KINDS[g][s.kind].name}</b><u><s style="width:${(s.rank / RANK_MAX) * 100}%"></s></u></div><em>ランク<strong>${s.rank}</strong>/${RANK_MAX}</em></div>${body}<div class="to-side purse"><b>${yen(l.money)}</b><div>${SHARD_IDS.map((id) => `<span><i class="shard">${MARK[id]}</i>${l.shards[id] ?? 0}</span>`).join('')}</div></div><div class="to-side tabs">${tab('stat', '能力')}${tab('node', '派生')}${tab('kind', '種類')}${tab('orb', '魔晶')}</div><button class="btn main" data-a="${this.sheetTab === 'orb' ? 'shop' : 'rank'}">${this.sheetTab === 'orb' ? '魔晶石の店' : top ? '最高ランク' : `ランクを上げる<small>${this.price(l, rankPrice(s.rank))}</small>`}</button>${l.plus ? '<button class="btn" data-a="max">最高まで鍛える</button>' : '<button class="btn" data-a="where">カケラの集め方</button>'}<button class="btn" data-a="back">もどる</button>`,
      'dark forge',
      {
        ...acts,
        where: () => this.where(l, again),
        shop: () => this.orbShop(l, a, again),
      },
    );
  }
  private hole = 0;
  /** 魔晶石をはめる1枚。穴を選んでから、下の石を押す */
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
    const hole = (i: number) => {
        const o = S[i];
        acts[`hole${i}`] = () => {
          if (i >= n) {
            this.toast(`ランク${SOCKET.at[i]}で開く`, 1.6);
            return;
          }
          this.hole = i;
          again();
        };
        return `<button class="hole${o ? ` ${ORBS[o.id].kind}` : ''}${i === this.hole ? ' on' : ''}${i >= n ? ' shut' : ''}" data-a="hole${i}" aria-label="穴${i + 1}">${o ? orbGlyph(o.id) : i >= n ? `<small>ランク<br>${SOCKET.at[i]}</small>` : ''}</button>`;
      },
      now = S[this.hole],
      list = [...l.orbs].sort((p, q) => ORB_IDS.indexOf(p.id) - ORB_IDS.indexOf(q.id) || q.xp - p.xp);
    if (now) act('off', () => a.orb(g, this.hole, 0), '外した');
    return `<div class="holes">${[0, 2, 4].map((i) => `<div class="pair">${hole(i)}<u></u>${hole(i + 1)}</div>`).join('')}</div><p class="hint">${
      now ? this.effect(now) : '空いている穴。下の石を押すとはまる。線でつながった支援石は、隣の魔法を強くする'
    }${now ? '　<button class="link" data-a="off">外す</button>' : ''}</p><div class="grid orbs">${list
      .map((o) => {
        const on = wornOn(l, o.uid),
          here = now?.uid === o.uid;
        act(
          `orb${o.uid}`,
          () => {
            const no = a.orb(g, this.hole, here ? 0 : o.uid);
            // はめたら、次の空いた穴へ進む
            if (!no && !here) {
              const free = setOrbs(l, g).findIndex((q) => !q);
              if (free >= 0) this.hole = free;
            }
            return no;
          },
          here ? '外した' : `${ORBS[o.id].name}をはめた`,
        );
        return `<button class="btn item orb${on === g ? ' got' : ''}" data-a="orb${o.uid}">${orbGlyph(o.id)}<b>${ORBS[o.id].name}</b><em>Lv${orbLv(o)}</em><small>${this.effect(o)}</small><u><s style="width:${orbNext(o) * 100}%"></s></u>${on ? `<small>装着中：${KINDS[on][armState(l, on).kind].name}</small>` : ''}</button>`;
      })
      .join('')}</div>`;
  }
  /** その石の、いまの効き目 */
  private effect(o: Orb) {
    const d = ORBS[o.id],
      v = d.value[orbLv(o) - 1],
      p = (n: number) => `${Math.round(n * 100)}%`;
    if (d.kind === 'magic')
      return o.id === 'cure'
        ? `${orbName(o)}：体力を${v}回復`
        : `${orbName(o)}：威力${v}${d.hits![orbLv(o) - 1] > 1 ? `×${d.hits![orbLv(o) - 1]}` : ''}`;
    return (
      {
        all: `周りの敵にも、${p(v)}の威力で届く`,
        twin: `続けて${p(v)}の威力で放つ`,
        drain: `与えた分の${p(v)}を回復`,
        swift: `待つ手番が${p(1 - v)}減る`,
        power: `攻撃力+${p(v)}`,
        keen: `会心率+${p(v)}`,
        life: `最大体力+${v}`,
        zeal: `やる気のたまり+${p(v)}`,
        haste: `技の消費と魔法の待ち−${p(v)}`,
        guard: `受けるダメージ−${p(v)}`,
      } as Partial<Record<OrbId, string>>
    )[o.id]!;
  }
  private orbShop(l: Life, a: ForgeActions, back: () => void) {
    const acts: Record<string, () => void> = { back };
    this.open(
      `<h2>魔晶石の店</h2><p>武器の穴にはめると、魔法や能力が使える。敵を倒すと石も育つ。強敵がまれに落とす</p><div class="grid orbs">${ORB_IDS.map(
        (id) => {
          const d = ORBS[id],
            n = l.orbs.filter((o) => o.id === id).length;
          acts[id] = () => {
            const y = this.scroll,
              no = a.buyOrb(id);
            this.orbShop(l, a, back);
            this.scroll = y;
            this.toast(no || `${d.name}を手に入れた`, 1.8);
          };
          return `<button class="btn item orb" data-a="${id}">${orbGlyph(id)}<b>${d.name}</b><em class="${l.money < d.price ? 'no' : ''}">${yen(d.price)}</em><small>${KIND_NAME[d.kind]}　${d.note}${n ? `　所持${n}` : ''}</small></button>`;
        },
      ).join(
        '',
      )}</div><div class="to-side purse"><b>${yen(l.money)}</b></div><button class="btn main" data-a="back">もどる</button>`,
      'dark forge',
      acts,
    );
  }
  /** 派生の名前と説明 */
  private node(g: GearId, id: NodeId): [string, string] {
    if (id === 'arte') return [ARTES[g].name, 'やる気が2本分たまると、必殺が奥義になる'];
    if (id in ZEALS) return [ZEALS[id as ZealId].name, ZEALS[id as ZealId].note];
    const q = GIFTS[g][Number(id.at(-1)) - 1];
    return [q.name, q.note];
  }
  private where(l: Life, back: () => void) {
    this.open(
      `<h2>カケラの集め方</h2><p>強敵を殴り倒すと手に入る。倒すたびに相手も強くなり、落とす数も増えていく</p><div class="help">${SHARD_IDS.map((id) => `<b><i class="shard">${MARK[id]}</i>${SHARDS[id].name}</b><span>${SHARDS[id].from}　<b class="rk">${l.shards[id] ?? 0}個</b></span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
}
