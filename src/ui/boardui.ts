import { audio } from '../audio/audio';
import { SHARD_IDS, SHARDS, type Price, type ShardId } from '../config/arms';
import {
  AROUND,
  DARK_SHARDS,
  giftText,
  boonText,
  NODES,
  WEB,
  PATHS,
  TRAITS,
  amount,
  type Node,
  type TraitId,
} from '../config/crystal';
import { STORES } from '../config/items';
import { adviseOf, blockOf, isLit, isNext, ringsOf } from '../life/crystal';
import { yen, type Life } from '../life/life';
import type { Row } from '../life/total';
import { ZOOM, type Cosmos } from '../render/cosmos';
import { FX, GRADES } from '../config/affix';
import type { Slot } from '../life/arms';
import type { GearId } from '../config/weapons';
import { CommandUi } from './command';

/** 結晶を灯す操作。できたら空文字、できなければ理由が返る */
export type Light = (q: Node | 'all') => string;
export const MARK: Record<ShardId, string> = {
  post: '銀',
  meet: '風',
  cost: '雷',
  guts: '炎',
  top: '天',
  trump: '星',
  lr: '覇',
};

/** 結晶盤：蜘蛛の巣の交わる所に並ぶ結晶を、内側から順に灯していく画面 */
export abstract class BoardUi extends CommandUi {
  private spot: Node | null = null;
  /** 背後に描く宇宙。ゲームの側が渡す */ cosmos: Cosmos | null = null;

  /** 総合ステータス。plus は、灯したつもりの結晶たち */ total: (l: Life, plus?: Node[]) => Row[] = () => [];
  /** 武器の絵。戦いで持つ形を写した画像 */ icon: (g: GearId, kind: number, tier: number) => string = () => '';
  protected art(g: GearId, kind = 0, tier = 0) {
    return `<div class="art"><img src="${this.icon(g, kind, tier)}" alt=""></div>`;
  }
  /** 武器の能力。full なら、効き目の文まで出す */
  protected effects(L: Slot[], full = false) {
    return L.map((q) => {
      const name = `<i class="fx g${q.g}"><u>${GRADES[q.g]}</u>${FX[q.id].name}</i>`;
      return full ? `<span>${name}<small>${FX[q.id].note(FX[q.id].v[q.g])}</small></span>` : name;
    }).join('');
  }
  /** 値段。足りないものは薄くする。have なら、持っている数も並べる */
  protected price(l: Life, p: Price, have = false) {
    const L = SHARD_IDS.filter((id) => p[id]).map(
      (id) =>
        `<span class="${(l.shards[id] ?? 0) < p[id]! ? 'no' : ''}"><i class="shard">${MARK[id]}</i>${p[id]}${have ? `<small>/${l.shards[id] ?? 0}</small>` : ''}</span>`,
    );
    if (p.money)
      L.unshift(
        `<span class="${l.money < p.money ? 'no' : ''}">${yen(p.money)}${have ? `<small>/${yen(l.money)}</small>` : ''}</span>`,
      );
    return `<span class="price">${L.join('')}</span>`;
  }
  crystal(l: Life, light: Light, bar: { html: string; acts: Record<string, () => void> }, back: () => void) {
    const again = () => this.refresh(() => this.crystal(l, light, bar, back)),
      q = (this.spot ??= NODES.find((o) => isNext(l, o)) ?? NODES[0]),
      on = isLit(l, q.id),
      open = ringsOf(l),
      no = blockOf(l, q),
      c = this.cosmos,
      boon = q.boon && boonText(q.boon, l.gear),
      acts: Record<string, () => void> = {
        ...bar.acts,
        back,
        all: () =>
          c!.to.z > 45 ? c!.look(q.x, q.y, ZOOM.home) : c!.look(0, 0, c!.whole(this.screen.w, this.screen.h)),
        advise: () => this.advise(l, light, again),
        light: () => {
          const bad = light(q);
          if (bad) {
            this.toast(bad, 1.4);
            return;
          }
          c?.spark(q);
          // 続けて灯せるように、1つ外側へ移る
          this.spot = NODES.find((o) => o.spoke === q.spoke && o.ring === q.ring + 1 && isNext(l, o)) ?? q;
          audio.sfx(q.size ? 'clear' : 'pickup');
          if (q.ability || boon) this.toast(`能力「${boon ? boon[0] : q.name}」を身につけた`, 2);
          again();
        },
      };
    for (const p of AROUND)
      acts[`path-${p}`] = () => {
        // その方向の4本を、内から外まで収める
        const a = (AROUND.indexOf(p) / AROUND.length) * Math.PI * 2;
        c?.look(Math.sin(a) * 11.4, Math.cos(a) * 11.4, 27);
      };
    // 灯すと変わる能力。前と後を並べる
    const now = this.total(l),
      next = on ? now : this.total(l, [q]),
      f = (r: Row) => r.v.toLocaleString('ja-JP'),
      diff = now.flatMap((r, i) =>
        next[i].v === r.v
          ? []
          : [`<span><i>${r.name}</i><b>${f(r)}<u>→</u><strong>${f(next[i])}${r.unit}</strong></b></span>`],
      ),
      colour = (o: Node) => PATHS[o.path].color,
      tag = (o: Node) => {
        const [k, v] = (Object.entries(o.gifts) as [TraitId, number][])[0] ?? [];
        if (o.boon) return boonText(o.boon, l.gear)[0];
        return o.ability ? o.name : `${TRAITS[k].name}<b>${amount(k, v)}</b>`;
      },
      count = (p: string) => l.web.filter((id) => id.startsWith(p)).length;
    const el = this.open(
      `<div class="lattice"><div class="tags">${NODES.map((o) => `<i class="t${o.size}${o.ability ? ' tip' : ''}${isLit(l, o.id) ? ' on' : isNext(l, o) ? ' next' : o.ring > open ? ' shut' : ''}${o === q ? ' pick' : ''}" style="--x:${o.x.toFixed(2)};--y:${(-o.y).toFixed(2)};--c:${colour(o)}">${tag(o)}</i>`).join('')}${AROUND.map(
        (p, i) => {
          const a = (i / AROUND.length) * Math.PI * 2;
          return `<i class="area" style="--x:${(Math.sin(a) * 3).toFixed(2)};--y:${(-Math.cos(a) * 3).toFixed(2)};--c:${PATHS[p].color}">${PATHS[p].name}<b>${count(p)}</b></i>`;
        },
      ).join('')}</div></div>
      <div class="plate path"><b>結晶盤<small>${l.web.length} / ${NODES.length}　${open < WEB.rings ? `輪${open}まで・次は${open}章の後` : '全ての輪が開いた'}</small></b><button class="wide" data-a="all">全体</button></div>
      <div class="to-side node-info" style="--c:${colour(q)}"><b>${q.ability || q.boon ? '<small>能力</small>' : ''}${boon ? boon[0] : q.name}</b><em>${on ? '灯っている' : no || '灯せる'}</em><p class="does">${boon ? `${boon[1]}　${giftText(q)}` : giftText(q)}</p>${diff.length ? `<div class="diff">${diff.slice(0, 6).join('')}</div>` : ''}${on ? '' : `<p>${this.price(l, q.price, true)}</p>`}</div>
      <div class="to-side tabs paths">${AROUND.map((p) => `<button class="btn tab" style="--c:${PATHS[p].color}" data-a="path-${p}" aria-label="${PATHS[p].name}">${PATHS[p].mark}<small>${count(p)}</small></button>`).join('')}</div>
      ${bar.html}
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn advise" data-a="advise">おすすめ<small>まとめて解放</small></button><button class="btn main${no ? ' off' : ''}" data-a="light">${on ? '灯っている' : '灯す'}</button></div>`,
      'dark board',
      acts,
    );
    if (l.rebuilt) {
      delete l.rebuilt;
      this.toast('結晶盤が新しくなった。前に使った分は、返してある', 4);
    }
    if (!c) return;
    const tags = el.querySelector<HTMLElement>('.tags')!;
    let unit = 0;
    c.onView = (v) => {
      tags.style.transform = `translate(${v.x}px, ${v.y}px)`;
      if (Math.abs(v.unit - unit) < 0.02) return;
      unit = v.unit;
      tags.style.setProperty('--u', `${unit}px`);
      // 引いたときは、文字を減らして全体の形を見せる
      tags.className = `tags${unit < 26 ? ' mid' : ''}${unit < 18 ? ' far' : ''}`;
    };
    c.open(l, q, on || no ? [] : [q]);
    c.update(0, this.screen.w, this.screen.h);
    this.roam(el.querySelector('.lattice')!, again);
  }
  /** おすすめをまとめて灯す前に、何が増えて、いくら掛かるかを見せる */
  private advise(l: Life, light: Light, back: () => void) {
    const L = adviseOf(l);
    if (!L.length) {
      this.toast('いま灯せる結晶は無い。お金かカケラをためよう', 1.8);
      return;
    }
    const cost: Price = {};
    for (const q of L)
      for (const [k, v] of Object.entries(q.price) as [keyof Price, number][]) cost[k] = (cost[k] ?? 0) + v;
    const now = this.total(l),
      next = this.total(l, L),
      f = (r: Row) => r.v.toLocaleString('ja-JP'),
      diff = now.flatMap((r, i) =>
        next[i].v === r.v
          ? []
          : [`<span><i>${r.name}</i><b>${f(r)}<u>→</u><strong>${f(next[i])}${r.unit}</strong></b></span>`],
      ),
      gain = L.flatMap((q) => [...(q.ability ? [q.name] : []), ...(q.boon ? [boonText(q.boon, l.gear)[0]] : [])]);
    this.open(
      `<h2>おすすめ解放</h2><p>いまのお金とカケラで、${L.length}個の結晶をまとめて灯す</p>${gain.length ? `<h3>身につく能力</h3><p class="rk">${gain.join('　')}</p>` : ''}<h3>上がる能力値</h3><div class="gains">${diff.join('')}</div><h3>使う分</h3><p>${this.price(l, cost, true)}</p><div class="row"><button class="btn" data-a="back">やめる</button><button class="btn main" data-a="go">まとめて灯す</button></div>`,
      'dark',
      {
        back,
        go: () => {
          const bad = light('all');
          if (!bad) {
            for (const q of L) this.cosmos?.spark(q);
            audio.sfx('clear');
          }
          back();
          this.toast(bad || `${L.length}個の結晶を灯した`, 2);
        },
      },
    );
  }
  /** なぞると盤が動き、2本指で寄る・引く。触れた結晶を選ぶ */
  private roam(pad: HTMLElement, again: () => void) {
    const c = this.cosmos!,
      { screen } = this,
      on = new Map<number, [number, number]>(),
      mid = (): [number, number, number] => {
        const L = [...on.values()],
          [a, b] = [L[0], L[1] ?? L[0]];
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])];
      };
    let was = [0, 0, 0],
      from = [0, 0],
      moved = false;
    const zoom = (x: number, y: number, z: number) => {
      // 指の下の場所が動かないように寄る
      const [a, b] = c.spotAt(x, y, screen.w, screen.h),
        to = Math.max(ZOOM.near, Math.min(ZOOM.far, z)),
        k = to / c.to.z;
      c.look(a + (c.to.x - a) * k, b + (c.to.y - b) * k, to, true);
    };
    pad.addEventListener('pointerdown', (e) => {
      const p = screen.at(e.clientX, e.clientY);
      if (!on.size) {
        moved = false;
        from = p;
      } else moved = true;
      on.set(e.pointerId, p);
      was = mid();
      pad.setPointerCapture(e.pointerId);
    });
    pad.addEventListener('pointermove', (e) => {
      if (!on.has(e.pointerId)) return;
      on.set(e.pointerId, screen.at(e.clientX, e.clientY));
      const [x, y, d] = mid();
      if (Math.hypot(x - from[0], y - from[1]) > 8) moved = true;
      if (!moved) return;
      const [a, b] = c.spotAt(was[0], was[1], screen.w, screen.h),
        [a1, b1] = c.spotAt(x, y, screen.w, screen.h);
      c.look(c.to.x + a - a1, c.to.y + b - b1, c.to.z, true);
      if (on.size > 1 && was[2] > 10 && d > 10) zoom(x, y, (c.to.z * was[2]) / d);
      was = [x, y, d];
    });
    const up = (e: PointerEvent) => {
      if (!on.delete(e.pointerId)) return;
      if (on.size) {
        was = mid();
        return;
      }
      if (moved || e.type === 'pointercancel') return;
      const [x, y] = screen.at(e.clientX, e.clientY),
        q = c.pick(x, y, screen.w, screen.h);
      if (!q) return;
      this.spot = q;
      if (c.to.z > 30) c.look(q.x, q.y, ZOOM.home);
      audio.sfx('ui');
      again();
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    pad.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        zoom(...screen.at(e.clientX, e.clientY), c.to.z * (1 + Math.sign(e.deltaY) * 0.12));
      },
      { passive: false },
    );
  }
  /** 閉じたら、宇宙を描くのをやめる */
  closeSheet() {
    super.closeSheet();
    this.cosmos?.hide();
  }

  /** 闇商人の売り場。結晶を灯すカケラを、まとめて売る */
  darkShop(l: Life, buy: (i: number) => string, back: () => void) {
    const again = () => this.refresh(() => this.darkShop(l, buy, back)),
      acts: Record<string, () => void> = { back };
    this.open(
      `<h2>${STORES.dark.name}</h2><p>結晶盤に使うカケラを、足もとを見た値段で売っている</p><div class="grid one">${DARK_SHARDS.map(
        ([id, n, price], i) => {
          acts[`s${i}`] = () => {
            const no = buy(i);
            again();
            this.toast(no || `${SHARDS[id].name}を${n}個 手に入れた`, 1.6);
          };
          return `<button class="btn item${l.money < price ? ' off' : ''}" data-a="s${i}"><b><i class="shard">${MARK[id]}</i>${SHARDS[id].name} ×${n}</b><em>${yen(price)}</em><small>持っている数 ${l.shards[id] ?? 0}　（ふだんは ${SHARDS[id].from}）</small></button>`;
        },
      ).join(
        '',
      )}</div><div class="to-side purse"><b>${yen(l.money)}</b></div><button class="btn main" data-a="back">店を出る</button>`,
      'dark forge black',
      acts,
    );
  }
}
