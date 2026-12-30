import { audio } from '../audio/audio';
import { SHARD_IDS, SHARDS, type Price, type ShardId } from '../config/arms';
import {
  DARK_SHARDS,
  NODES_OF,
  PATH_IDS,
  PATHS,
  RING_LV,
  RINGS,
  TRAIT_IDS,
  TRAITS,
  type Node,
  type PathId,
  type Traits,
} from '../config/crystal';
import { STORES } from '../config/items';
import { blockOf, isLit, isNext, litCount, nextOf, traitsOf } from '../life/crystal';
import { yen, type Life } from '../life/life';
import { CommandUi } from './command';

/** 結晶を灯す操作。できたら空文字、できなければ理由が返る */
export type Light = (p: PathId, q: Node) => string;
export const MARK: Record<ShardId, string> = {
  post: '銀',
  meet: '風',
  cost: '雷',
  guts: '炎',
  top: '天',
  trump: '星',
  lr: '覇',
};

/** 押し続けたとき、次の結晶へ進むまで（秒） */
const PACE = 0.42,
  /** 結晶どうしの角度と、1つごとの高さ */ TURN = 0.72,
  RISE = 0.34;
interface Dot {
  q: Node;
  x: number;
  y: number;
  r: number;
  z: number;
}
const rgba = (hex: string, a: number) =>
  `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join()},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/** 結晶盤：螺旋に浮かぶ結晶を、手前から順に灯していく画面 */
export abstract class BoardUi extends CommandUi {
  private path: PathId = 'blade';
  private spot: Node | null = null;
  /** いま正面に見ている、道の番号。なめらかに追う */ private eye = 0;
  private eyeTo = 0;
  /** 灯した瞬間の光 */ private sparks: { p: PathId; id: string; t: number }[] = [];
  private lit: { p: PathId; at: number; t: number } | null = null;

  /** 値段。足りないものは赤くする */
  protected price(l: Life, p: Price) {
    const L = SHARD_IDS.filter((id) => p[id]).map(
      (id) =>
        `<span class="${(l.shards[id] ?? 0) < p[id]! ? 'no' : ''}"><i class="shard">${MARK[id]}</i>${p[id]}</span>`,
    );
    if (p.money) L.unshift(`<span class="${l.money < p.money ? 'no' : ''}">${yen(p.money)}</span>`);
    return `<span class="price">${L.join('')}</span>`;
  }
  /** 効き目を文字にする。0 のものは出さない */
  protected traits(t: Partial<Traits>) {
    return TRAIT_IDS.filter((k) => t[k])
      .map((k) => {
        const { name, unit, cut } = TRAITS[k],
          v = t[k]!,
          n = unit === '%' ? +(v * 100).toFixed(1) : Math.round(v * 10) / 10;
        return `<i>${name}${cut ? '−' : '+'}${n.toLocaleString()}${unit}</i>`;
      })
      .join('');
  }

  crystal(l: Life, light: Light, bar: { html: string; acts: Record<string, () => void> }, back: () => void) {
    const p = this.path,
      def = PATHS[p],
      list = NODES_OF[p],
      again = () => this.refresh(() => this.crystal(l, light, bar, back)),
      goal = nextOf(l, p);
    if (!this.spot || !list.includes(this.spot)) {
      this.spot = goal ?? list[list.length - 1];
      this.eye = this.eyeTo = this.spot.at;
    }
    const q = this.spot,
      no = blockOf(l, p, q),
      on = isLit(l, p, q),
      acts: Record<string, () => void> = { ...bar.acts, back };
    for (const id of PATH_IDS)
      acts[`path-${id}`] = () => {
        this.path = id;
        this.spot = null;
        again();
      };
    // 押すたびに1つ、押し続けると続けて灯す。灯したら、次の結晶へ移る
    const step = (): boolean => {
      const o = this.spot!,
        bad = light(p, o);
      if (bad) {
        this.toast(bad, 1.4);
        return false;
      }
      this.sparks.push({ p, id: o.id, t: 0 });
      if (!o.side) this.lit = { p, at: o.at, t: 0 };
      audio.sfx(o.big ? 'clear' : 'pickup');
      if (o.big) this.toast(`${o.name}　${this.plain(o)}`, 1.8);
      const n = nextOf(l, p);
      if (n) {
        this.spot = n;
        this.eyeTo = n.at;
      }
      return true;
    };
    const el = this.open(
      `<canvas class="lattice"></canvas><div class="plate path"><b>${def.name}</b><p>${def.note}　環 ${Math.min(RINGS, (goal?.ring ?? RINGS - 1) + 1)} / ${RINGS}　結晶 ${litCount(l, p)} / ${list.filter((o) => !o.side).length}</p><p class="sum">${this.traits(traitsOf(l, p)) || 'まだ何も灯っていない'}</p></div>
      <div class="to-side node-info"><b>${q.side ? `枝：${q.name}` : q.name}</b><em>${on ? '灯っている' : no || '灯せる'}</em><p>${this.traits({ [q.gift[0]]: q.gift[1] })}${on ? '' : this.price(l, q.price)}</p></div>
      <div class="to-side purse"><b>${yen(l.money)}</b><div>${SHARD_IDS.map((id) => `<span><i class="shard">${MARK[id]}</i>${l.shards[id] ?? 0}</span>`).join('')}</div></div>
      <div class="to-side tabs paths">${PATH_IDS.map((id) => `<button class="btn tab${id === p ? ' on' : ''}" data-a="path-${id}" aria-label="${PATHS[id].name}">${PATHS[id].mark}<small>${litCount(l, id)}</small></button>`).join('')}</div>
      ${bar.html}
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn main${no ? ' off' : ''}" data-hold>${on ? '灯っている' : '灯す<small>長押しで続けて</small>'}</button></div>`,
      'dark board',
      acts,
    );
    this.hold(el.querySelector('[data-hold]')!, step, again);
    this.lattice(el.querySelector('canvas')!, l, p, again);
  }
  private plain(q: Node) {
    return this.traits({ [q.gift[0]]: q.gift[1] }).replace(/<[^>]*>/g, '');
  }
  /** 長押し。画面を描き直しても指は離れないので、押した状態はここで持つ */
  private holding = false;
  private hold(b: HTMLElement, step: () => boolean, again: () => void) {
    const run = () => {
      if (!this.holding) return;
      const go = step();
      again();
      if (go) window.setTimeout(run, PACE * 1000);
      else this.holding = false;
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      if (this.holding) return;
      this.holding = true;
      const off = () => {
        this.holding = false;
        window.removeEventListener('pointerup', off);
        window.removeEventListener('pointercancel', off);
      };
      window.addEventListener('pointerup', off);
      window.addEventListener('pointercancel', off);
      // 描き直した後の画面は、いまの指を知らない。最初の1つだけは、ここで灯す
      const go = step();
      again();
      if (go) window.setTimeout(run, PACE * 1000);
      else this.holding = false;
    });
  }

  /** 螺旋を描き続ける。画面が閉じたら止まる */
  private lattice(cv: HTMLCanvasElement, l: Life, p: PathId, again: () => void) {
    const g = cv.getContext('2d')!,
      list = NODES_OF[p],
      { color } = PATHS[p],
      last = list[list.length - 1].at;
    let was = performance.now(),
      dots: Dot[] = [],
      size = '';
    // 背景に漂う光の粒
    const dust = Array.from({ length: 46 }, (_, i) => ({
      x: (i * 0.618) % 1,
      y: (i * 0.377) % 1,
      s: 0.4 + ((i * 0.77) % 1) * 1.4,
      v: 0.008 + ((i * 0.31) % 1) * 0.02,
    }));
    const place = (at: number, side: boolean, W: number, H: number, round?: number, wide = 1) => {
      // 環が上がるほど、ひとまわり大きな輪になる
      const a = round ?? (at - this.eye) * TURN + (side ? 0.3 : 0),
        ring = at / 5,
        R = (1.25 + ring * 0.1) * (side ? 1.5 : wide),
        x = Math.sin(a) * R,
        z = Math.cos(a) * R - 1.25,
        y = (at - this.eye) * RISE + (side ? 0.34 : 0),
        k = 3.1 / (3.1 - z),
        u = Math.min(W * 0.34, H * 0.4);
      return { x: W / 2 + x * k * u, y: H * 0.56 - y * k * u * 0.92, k, z };
    };
    const gem = (x: number, y: number, r: number, on: boolean, next: boolean, big: boolean, t: number, dim: number) => {
      const w = r * (big ? 0.8 : 0.66);
      if (on || next) {
        const q = g.createRadialGradient(x, y, 0, x, y, r * (on ? 2.9 : 2.3));
        q.addColorStop(0, rgba(on ? color : '#d8efff', (on ? 0.62 : 0.3 + 0.16 * Math.sin(t * 5)) * dim));
        q.addColorStop(1, rgba(color, 0));
        g.fillStyle = q;
        g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      }
      const face = (pts: [number, number][], c: string) => {
        g.fillStyle = c;
        g.beginPath();
        for (const [a, b] of pts) g.lineTo(x + a * w, y + b * r);
        g.closePath();
        g.fill();
      };
      const c = on ? color : '#23405c',
        a = dim * (on ? 1 : 0.82);
      // 上下にとがった、4つの面の結晶
      face(
        [
          [0, -1.25],
          [-1, -0.2],
          [0, 0.05],
        ],
        rgba(c, a),
      );
      face(
        [
          [0, -1.25],
          [1, -0.2],
          [0, 0.05],
        ],
        rgba(on ? '#ffffff' : '#3d6485', a * (on ? 0.92 : 1)),
      );
      face(
        [
          [0, 1.25],
          [-1, -0.2],
          [0, 0.05],
        ],
        rgba(on ? '#ffffff' : '#17304a', a * (on ? 0.55 : 1)),
      );
      face(
        [
          [0, 1.25],
          [1, -0.2],
          [0, 0.05],
        ],
        rgba(c, a * 0.86),
      );
      g.strokeStyle = rgba(on ? '#ffffff' : next ? '#e2f4ff' : '#7fb0cc', dim * (on || next ? 0.95 : 0.5));
      g.lineWidth = next ? 2 : 1.2;
      g.beginPath();
      for (const [q, b] of [
        [0, -1.25],
        [1, -0.2],
        [0, 1.25],
        [-1, -0.2],
      ] as const)
        g.lineTo(x + q * w, y + b * r);
      g.closePath();
      g.stroke();
      if (big) {
        g.beginPath();
        g.arc(x, y, r * 1.62, 0, 7);
        g.strokeStyle = rgba(on ? color : '#7fb0cc', dim * 0.7);
        g.lineWidth = 1.2;
        g.stroke();
      }
    };
    const frame = (now: number) => {
      if (!cv.isConnected) return;
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - was) / 1000),
        t = now / 1000,
        dpr = Math.min(2, window.devicePixelRatio || 1),
        W = cv.clientWidth,
        H = cv.clientHeight;
      was = now;
      if (!W || !H) return;
      if (size !== `${W}x${H}`) {
        size = `${W}x${H}`;
        cv.width = W * dpr;
        cv.height = H * dpr;
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.eye += (this.eyeTo - this.eye) * (1 - Math.exp(-7 * dt));
      // 夜空と、道の色のもや
      g.fillStyle = '#050b16';
      g.fillRect(0, 0, W, H);
      const q = g.createRadialGradient(W / 2, H * 0.6, 0, W / 2, H * 0.6, W * 0.8);
      q.addColorStop(0, rgba(color, 0.2));
      q.addColorStop(0.5, rgba('#1b4a78', 0.2));
      q.addColorStop(1, rgba('#050b16', 0));
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
      for (const d of dust) {
        const y = (((d.y - t * d.v + this.eye * 0.03) % 1) + 1) % 1;
        g.fillStyle = rgba('#cfe9fa', 0.16 + 0.3 * Math.abs(Math.sin(t * d.s + d.x * 20)));
        g.beginPath();
        g.arc(d.x * W, y * H, d.s, 0, 7);
        g.fill();
      }
      g.globalCompositeOperation = 'lighter';
      const seen = (at: number) => Math.max(0, 1 - Math.max(0, Math.abs(at - this.eye) - 3.2) / 4),
        n = litCount(l, p);
      // 環の台。同じ環の結晶が乗る、大きな輪
      for (let k = 0; k < RINGS; k++) {
        const mid = k * 5 + 2,
          dim = Math.max(0, 1 - Math.abs(mid - this.eye) / 6.5);
        if (dim <= 0) continue;
        const open = l.lv >= RING_LV[k];
        for (const [m, wide, a] of [
          [1, 1.6, 0.5],
          [0.93, 0.8, 0.35],
          [1.62, 0.8, 0.22],
        ]) {
          g.beginPath();
          for (let i = 0; i <= 60; i++) {
            const q = place(mid, false, W, H, (i / 60) * Math.PI * 2, m);
            g.lineTo(q.x, q.y);
          }
          g.setLineDash(m > 1 ? [2, 7] : []);
          g.strokeStyle = rgba(open ? color : '#5d7f97', dim * a);
          g.lineWidth = wide;
          g.stroke();
        }
        g.setLineDash([]);
      }
      // 結晶をつなぐ光の道
      for (let i = 0; i < last; i++) {
        const dim = Math.min(seen(i), seen(i + 1));
        if (dim <= 0) continue;
        const on = i + 1 < n,
          run = this.lit?.p === p && this.lit.at === i + 1 ? Math.min(1, this.lit.t / 0.32) : 1;
        for (const [c, wide, to] of [
          ['#2c5272', 2.4, 1],
          ...(on
            ? [[color, 4.2, run] as [string, number, number], ['#ffffff', 1.5, run] as [string, number, number]]
            : []),
        ] as [string, number, number][]) {
          g.beginPath();
          for (let k = 0; k <= 12 * to; k++) {
            const o = place(i + k / 12, false, W, H);
            g.lineTo(o.x, o.y);
          }
          const far = place(i + 0.5, false, W, H).k;
          g.strokeStyle = rgba(c, dim * (c === '#2c5272' ? 0.75 : 0.85) * Math.min(1, far));
          g.lineWidth = wide * far;
          g.stroke();
        }
      }
      for (const s of list.filter((o) => o.side)) {
        const dim = seen(s.at);
        if (dim <= 0) continue;
        const a = place(s.at, false, W, H),
          b = place(s.at, true, W, H);
        g.strokeStyle = isLit(l, p, s) ? rgba(color, dim * 0.9) : rgba('#2c5272', dim * 0.75);
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      dots = list
        .filter((o) => seen(o.at) > 0)
        .map((o) => {
          const s = place(o.at, o.side, W, H);
          return { q: o, x: s.x, y: s.y, z: s.z, r: (o.big ? 23 : 15) * s.k };
        })
        .sort((a, b) => a.z - b.z);
      for (const d of dots) {
        const dim = seen(d.q.at) * Math.min(1, 0.45 + 0.4 * (d.z + 2.2));
        gem(d.x, d.y, d.r, isLit(l, p, d.q), isNext(l, p, d.q), d.q.big, t, dim);
        if (d.q === this.spot) {
          // 選んでいる結晶のまわりを、2つの弧が回る
          g.strokeStyle = '#ffffff';
          g.lineWidth = 2;
          for (const k of [0, Math.PI]) {
            g.beginPath();
            g.arc(d.x, d.y, d.r * 2 + 3 + Math.sin(t * 4) * 1.5, t * 1.8 + k, t * 1.8 + k + 1.9);
            g.stroke();
          }
        }
      }
      // 灯した瞬間：広がる輪と、飛び散る光
      if (this.lit) this.lit.t += dt;
      g.globalCompositeOperation = 'lighter';
      for (const s of this.sparks) {
        s.t += dt;
        const d = dots.find((o) => o.q.id === s.id);
        if (!d || s.p !== p) continue;
        const k = s.t / 0.7,
          e = 1 - (1 - Math.min(1, k)) ** 3,
          big = d.q.big ? 1.7 : 1;
        g.strokeStyle = rgba(color, 1 - k);
        g.lineWidth = 5 * (1 - Math.min(1, k)) + 0.5;
        g.beginPath();
        g.arc(d.x, d.y, d.r + e * 74 * big, 0, 7);
        g.stroke();
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4,
            f = (0.5 + ((i * 0.37) % 1)) * e * 92 * big;
          g.fillStyle = rgba(i % 2 ? '#ffffff' : color, 1 - k);
          g.beginPath();
          g.arc(d.x + Math.cos(a) * f, d.y + Math.sin(a) * f - k * 14, 3 * (1 - Math.min(1, k)) + 0.4, 0, 7);
          g.fill();
        }
      }
      this.sparks = this.sparks.filter((s) => s.t < 0.7);
      g.globalCompositeOperation = 'source-over';
    };
    requestAnimationFrame(frame);
    // なぞると螺旋をたどり、触れた結晶を選ぶ
    let id = -1,
      x0 = 0,
      y0 = 0,
      from = 0,
      moved = false;
    const at = (e: PointerEvent): [number, number] => {
      const [x, y] = this.screen.at(e.clientX, e.clientY);
      return [x, y];
    };
    cv.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      [x0, y0] = at(e);
      from = this.eyeTo;
      moved = false;
      cv.setPointerCapture(id);
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const [x, y] = at(e);
      if (Math.hypot(x - x0, y - y0) > 8) moved = true;
      if (moved) this.eyeTo = Math.max(0, Math.min(last, from - (x - x0) / 62 + (y - y0) / 62));
    });
    cv.addEventListener('pointerup', (e) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (moved) return;
      const [x, y] = at(e),
        near = dots
          .map((d) => ({ d, k: Math.hypot(d.x - x, d.y - y) - d.r - (d.z + 1.2) * 6 }))
          .sort((a, b) => a.k - b.k)[0];
      if (!near || near.k > 26) return;
      this.spot = near.d.q;
      this.eyeTo = near.d.q.at;
      audio.sfx('ui');
      again();
    });
    cv.addEventListener('pointercancel', () => (id = -1));
  }

  /** 闇商人の売り場。結晶を灯すカケラを、まとめて売る */
  darkShop(l: Life, buy: (i: number) => string, back: () => void) {
    const again = () => this.refresh(() => this.darkShop(l, buy, back)),
      acts: Record<string, () => void> = { back };
    this.open(
      `<h2>${STORES.dark.name}</h2><p>結晶盤と武器に使うカケラを、足もとを見た値段で売っている</p><div class="grid one">${DARK_SHARDS.map(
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
