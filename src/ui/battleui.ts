import { audio } from '../audio/audio';
import { SHARD_IDS, SHARDS } from '../config/arms';
import { ENCOUNTER, LEVEL } from '../config/battle';
import { ORBS } from '../config/orbs';
import { MAX_FOES } from '../config/tuning';
import type { CameraRig } from '../render/camera';
import { need } from '../life/level';
import { yen, type Life } from '../life/life';
import type { Spoils } from '../life/spoils';
import { glyph } from './glyphs';
import { SheetUi } from './sheet';
import type { Screen } from './screen';

/** 割れた画面の破片。中心から放射状に割る */
interface Shard {
  p: [number, number][];
  /** 中心 */ x: number;
  y: number;
  /** 動き出す遅れ（0〜1） */ wait: number;
  spin: number;
  tone: number;
}
const RINGS = [0, 0.16, 0.42, 0.85, 1.5],
  RAYS = 13;

/** エンカウント戦の画面：割れる移行、敵の紹介、敵の体力、戦績 */
export abstract class BattleUi extends SheetUi {
  onPunch = () => {};
  private bars5: HTMLElement[] = [];
  private ringEl: HTMLElement;
  private pane: HTMLCanvasElement;
  private shards: Shard[] = [];
  private run = 0;

  constructor(root: HTMLElement, cam: CameraRig, screen: Screen) {
    super(root, cam, screen);
    const add = (html: string) => {
      root.insertAdjacentHTML('beforeend', html);
      const e = root.lastElementChild as HTMLElement;
      if (e.id) this.el[e.id] = e;
      return e;
    };
    for (let i = 0; i < MAX_FOES; i++)
      this.bars5.push(add('<div class="foe hide"><b></b><div class="bar"><i class="main"></i></div></div>'));
    add('<div id="versus" class="hide"><div class="band"></div><em></em><b></b><span class="lv"></span><p></p></div>');
    this.ringEl = add('<div id="just" class="hide"><u></u><i></i></div>');
    const b = add('<button id="punch" class="act hide" aria-label="殴る"><i class="ic"></i><b>殴る</b></button>');
    b.querySelector('.ic')!.innerHTML = glyph('fists', 'light', '');
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.onPunch();
    });
    this.pane = document.createElement('canvas');
    this.pane.id = 'shatter';
    this.pane.className = 'hide';
    root.append(this.pane);
  }

  // --- 場所による違い ---
  /** 戦いの場にいるときだけ、技のボタンを出す */
  arena(on: boolean) {
    this.set('arena', on, () => {
      this.root.classList.toggle('field', !on);
      this.fighting = on;
      this.pads5();
    });
  }
  hud(on: boolean) {
    super.hud(on);
    if (on) return;
    this.button('punch', false);
    this.foes([]);
    this.just(null);
  }
  punch(on: boolean) {
    this.button('punch', on && this.hudOn);
  }

  // --- 画面が割れる移行 ---
  /** true で割れて幕が閉じ、false で破片が飛び散って開く。null で消す */
  shatter(shut: boolean | null) {
    const c = this.pane,
      id = ++this.run;
    c.classList.toggle('hide', shut === null);
    if (shut === null) return;
    const W = this.root.clientWidth,
      H = this.root.clientHeight,
      k = Math.min(1, 900 / W);
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    if (shut || !this.shards.length) this.shards = this.split(c.width, c.height);
    const g = c.getContext('2d')!,
      sec = shut ? ENCOUNTER.shut : ENCOUNTER.open,
      t0 = performance.now(),
      step = () => {
        if (id !== this.run) return;
        const t = Math.min(1, (performance.now() - t0) / 1000 / sec);
        this.paint(g, c.width, c.height, t, shut);
        if (t < 1) requestAnimationFrame(step);
        else if (!shut) c.classList.add('hide');
      };
    step();
  }
  private split(w: number, h: number): Shard[] {
    const cx = w * 0.5,
      cy = h * 0.46,
      R = Math.hypot(w, h) * 0.62,
      wob = (n: number) => (Math.random() - 0.5) * n,
      grid = RINGS.map((r, j) =>
        Array.from({ length: RAYS }, (_, i): [number, number] => {
          const a = ((i + (j % 2) * 0.5 + (j ? wob(0.5) : 0)) / RAYS) * Math.PI * 2,
            d = j ? R * r * (1 + (j < 4 ? wob(0.3) : 0)) : 0;
          return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
        }),
      ),
      out: Shard[] = [];
    for (let j = 1; j < RINGS.length; j++)
      for (let i = 0; i < RAYS; i++) {
        const n = (i + 1) % RAYS,
          quad = [grid[j - 1][i], grid[j][i], grid[j][n], grid[j - 1][n]],
          cut: [number, number][][] =
            j === 1
              ? [quad]
              : [
                  [quad[0], quad[1], quad[2]],
                  [quad[0], quad[2], quad[3]],
                ];
        for (const p of cut) {
          const x = p.reduce((s, q) => s + q[0], 0) / p.length,
            y = p.reduce((s, q) => s + q[1], 0) / p.length;
          out.push({ p, x, y, wait: Math.random() * 0.3 + j * 0.06, spin: wob(2.4), tone: Math.random() });
        }
      }
    return out;
  }
  private paint(g: CanvasRenderingContext2D, w: number, h: number, t: number, shut: boolean) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    const cx = w / 2,
      cy = h * 0.46;
    // 閉じ切った後と、開く直前は、すき間なく塗る
    if (shut ? t >= 1 : t <= 0) {
      g.fillStyle = '#060b14';
      g.fillRect(0, 0, w, h);
    }
    for (const s of this.shards) {
      const k = Math.max(0, Math.min(1, (t - s.wait) / (1 - 0.55))),
        e = shut ? k * k * (3 - 2 * k) : k * k;
      let size = 1,
        push = 0,
        alpha = 1;
      if (shut) alpha = e;
      else {
        push = e * 1.5;
        size = 1 - e * 0.55;
        alpha = 1 - e;
      }
      if (shut) {
        // 先に白いひびが走る
        const a = Math.min(1, Math.max(0, t * 5 - s.wait * 3)) * (1 - e * 0.6);
        if (a > 0) this.piece(g, s, 0, 1, 0, null, `rgba(232,244,251,${a})`);
      }
      if (alpha <= 0) continue;
      const v = Math.round(6 + s.tone * 14 * (shut ? 1 - e * 0.5 : 1));
      g.globalAlpha = alpha;
      this.piece(
        g,
        { ...s, x: s.x, y: s.y },
        s.spin * push * 0.5,
        size,
        push,
        `rgb(${v},${v + 9},${v + 22})`,
        shut ? null : 'rgba(191,224,240,0.55)',
        cx,
        cy,
      );
      g.globalAlpha = 1;
    }
  }
  private piece(
    g: CanvasRenderingContext2D,
    s: Shard,
    turn: number,
    size: number,
    push: number,
    fill: string | null,
    edge: string | null,
    cx = 0,
    cy = 0,
  ) {
    g.save();
    g.translate(s.x + (s.x - cx) * push, s.y + (s.y - cy) * push);
    g.rotate(turn);
    g.scale(size, size);
    g.beginPath();
    s.p.forEach(([x, y], i) => (i ? g.lineTo(x - s.x, y - s.y) : g.moveTo(x - s.x, y - s.y)));
    g.closePath();
    if (fill) {
      g.fillStyle = g.strokeStyle = fill;
      g.lineWidth = 1.2;
      g.fill();
      g.stroke();
    }
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = 1.4;
      g.stroke();
    }
    g.restore();
  }

  // --- 敵の紹介と体力 ---
  versus(v: { name: string; lv: number; note: string; rare: boolean } | null) {
    const e = this.el.versus;
    e.classList.toggle('hide', !v);
    if (!v) return;
    const q = (s: string) => e.querySelector<HTMLElement>(s)!;
    e.classList.toggle('rare', v.rare);
    q('em').textContent = v.rare ? 'レア敵 出現！' : 'Encounter';
    q('b').textContent = v.name;
    q('.lv').textContent = `Lv ${v.lv}`;
    q('p').textContent = v.note;
    q('.band').animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    for (const [i, s] of ['em', 'b', '.lv', 'p'].entries())
      q(s).animate(
        [
          { transform: 'translateX(-46px)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 240, delay: 120 + i * 70, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' },
      );
  }
  /** 敵の頭の上の、レベルと名前と体力 */
  foes(list: { x: number; y: number; behind: boolean; name: string; hp: number }[]) {
    const W = this.root.clientWidth,
      H = this.root.clientHeight;
    // 重なる名札は、上へずらして読めるようにする
    const done: { x: number; y: number }[] = [];
    for (const p of [...list].sort((a, b) => b.y - a.y)) {
      while (done.some((q) => Math.abs(q.x - p.x) * W < 176 && Math.abs(q.y - p.y) * H < 30)) p.y -= 10 / H;
      done.push(p);
    }
    this.bars5.forEach((e, i) => {
      const p = list[i],
        on = !!p && !p.behind && p.x > -0.05 && p.x < 1.05 && p.y > 0.02 && p.y < 0.95;
      this.set(`foe${i}`, on, () => e.classList.toggle('hide', !on));
      if (!on) return;
      e.style.transform = `translate(${p.x * W}px, ${Math.max(0.2, p.y) * H}px) translate(-50%, -100%)`;
      this.set(`foeN${i}`, p.name, () => {
        e.firstElementChild!.textContent = p.name;
      });
      this.set(`foeH${i}`, Math.round(p.hp * 100), () => {
        e.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${p.hp})`;
      });
    });
  }

  /** 追撃の輪。k は 1 から 0 へ縮み、0 で重なる */
  just(p: { x: number; y: number; k: number; on: boolean; n: number } | null) {
    const e = this.ringEl;
    this.set('just', !!p, () => e.classList.toggle('hide', !p));
    if (!p) return;
    e.style.transform = `translate(${p.x * this.root.clientWidth}px, ${p.y * this.root.clientHeight}px)`;
    this.set('justOn', p.on, () => e.classList.toggle('on', p.on));
    e.querySelector<HTMLElement>('i')!.style.transform = `scale(${1 + p.k * 1.5})`;
  }

  // --- 戦績 ---
  spoils(l: Life, was: { lv: number; exp: number }, s: Spoils, n: number, done: () => void) {
    const row = (k: string, v: string) => `<span>${k}</span><b>${v}</b>`,
      items = [
        ...(s.yen ? [row('お金', yen(s.yen, true))] : []),
        ...(s.gems ? [row('ジェム', `+${s.gems}`)] : []),
        ...SHARD_IDS.filter((id) => s.shards[id]).map((id) => row(SHARDS[id].name, `+${s.shards[id]}`)),
        ...s.orbs.map((o) => row('魔晶石', ORBS[o.id].name)),
        ...s.arms.map((a) => row('武器', `★${a.star} ${a.name}`)),
        ...s.grown.map((o) => row('育った石', ORBS[o.id].name)),
        ...(s.cat ? [row('猫', `Lv${s.cat} に育った`)] : []),
      ],
      e = this.open(
        `<h2>戦闘終了</h2><p class="count">${n}人を早退させた</p><div class="grow"><b class="lv">Lv<i>${was.lv}</i></b><div class="bar"><i class="main"></i></div><em>経験値 +${s.exp}</em></div>${
          s.ups
            ? `<p class="up">レベルアップ！ <span>体力 +${s.ups * LEVEL.hp}　攻撃 +${+(s.ups * LEVEL.power * 100).toFixed(1)}%　全回復</span></p>`
            : ''
        }<div class="got">${items.join('') || '<span>落とし物</span><b>なし</b>'}</div><button class="btn main" data-a="ok">もどる</button>`,
        'spoils',
        { ok: done },
      );
    this.fillExp(e, was, l);
    e.querySelectorAll<HTMLElement>('.got > *').forEach((q, i) =>
      q.animate(
        [
          { opacity: 0, transform: 'translateX(-18px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 180, delay: 350 + (i >> 1) * 80, fill: 'backwards', easing: 'ease-out' },
      ),
    );
  }
  /** 経験値の棒を、上がった分だけ1周ずつ伸ばす */
  private fillExp(e: HTMLElement, was: { lv: number; exp: number }, l: Life) {
    const bar = e.querySelector<HTMLElement>('.grow .bar i')!,
      lv = e.querySelector<HTMLElement>('.lv i')!,
      up = e.querySelector<HTMLElement>('.up'),
      k = (at: number, exp: number) => (at >= LEVEL.max ? 1 : exp / need(at)),
      laps = l.lv - was.lv,
      from = k(was.lv, was.exp),
      total = laps + k(l.lv, l.exp) - from,
      sec = Math.min(1.8, 0.5 + laps * 0.35),
      t0 = performance.now();
    let shown = was.lv;
    if (up) up.style.visibility = 'hidden';
    const step = () => {
      if (!e.isConnected) return;
      const t = Math.min(1, (performance.now() - t0) / 1000 / sec),
        v = from + total * (1 - (1 - t) ** 3),
        lap = Math.min(laps, Math.floor(v + 1e-6));
      bar.style.transform = `scaleX(${t >= 1 ? k(l.lv, l.exp) : Math.min(1, v - lap)})`;
      if (was.lv + lap !== shown) {
        shown = was.lv + lap;
        lv.textContent = String(shown);
        audio.sfx('pickup');
        if (up) up.style.visibility = '';
      }
      if (t < 1) requestAnimationFrame(step);
    };
    step();
  }
}
