import type { Command, Lesson, Phase } from '../battle/fight';
import type { MoveDef, StyleId } from '../config/moves';
import type { ItemId } from '../config/items';
import { CAT, type PawId } from '../config/cats';
import type { CameraRig } from '../render/camera';
import { BattleUi } from './battleui';
import type { ElementId } from '../config/elements';
import type { GearId } from '../config/weapons';
import { elementGlyph, glyph, itemGlyph, pawMark } from './glyphs';
import type { Screen } from './screen';

/** 画面に出す、戦いの今の状態 */
/** 戦いの間、命令の上に出す自分の状態。solo は最終奥義に要る闘気 */
export interface Vital {
  zeal: number;
  zealTop: number;
  fury: number;
  furyTop: number;
  solo: number;
}
export interface FightView {
  vital: Vital;
  /** 初戦の手ほどきの段 */ lesson: Lesson | null;
  phase: Phase;
  style: StyleId;
  attack: string;
  /** 持っている武器と、持ち替えられる武器 */ gear: GearId;
  arms: { id: GearId; style: StyleId; name: string; lv: number }[];
  techs: { m: MoveDef; el: ElementId; more: [string, string][]; cost: number; ok: boolean }[];
  items: { id: ItemId; name: string; note: string; n: number }[];
  /** 最終奥義 */ arte: { name: string; ok: boolean };
  /** 猫の番に選べる手 */ paws: { id: PawId; name: string; note: string; ok: boolean }[];
  /** 猫の通常攻撃の説明 */ punch: string;
  cat: string;
  flee: boolean;
  /** この先の順番 */ order: { name: string; me: boolean }[];
}
type Page = 'main' | 'tech' | 'item' | 'paw';

/** 押し続けてから、詳しい説明が出るまで（ミリ秒） */
const TIP = 380;
/** ターン制の操作：命令の一覧、行動順 */
export abstract class CommandUi extends BattleUi {
  /** 命令。できなければ理由が返る */
  onCommand: (c: Command) => string = () => '';
  /** 武器を持ち替える。番は使わない */ onArm: (id: GearId) => void = () => {};
  private page: Page = 'main';
  private turn: Phase | '' = '';
  private view: FightView | null = null;
  private acts: Record<string, () => void> = {};

  constructor(root: HTMLElement, cam: CameraRig, screen: Screen) {
    super(root, cam, screen);
    const add = (html: string) => {
      root.insertAdjacentHTML('beforeend', html);
      const e = root.lastElementChild as HTMLElement;
      if (e.id) this.el[e.id] = e;
      return e;
    };
    add('<div id="order" class="hide"></div>');
    const g = (k: string, name: string) =>
      `<div class="v ${k}"><b>${name}</b><span><strong></strong></span><div class="tube"><i class="lag"></i><i class="main"></i></div></div>`;
    add(`<div id="vital" class="hide">${g('zl', '気力')}${g('fy', '闘気')}</div>`);
    add('<div id="act" class="hide"><small></small><b></b><em></em></div>');
    let held: { id: number; x: number; y: number; k: string; t: number } | null = null;
    add('<div id="tip" class="hide"></div>');
    const c = add('<div id="cmd" class="hide"></div>');
    c.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
      e.preventDefault();
      if (!b || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.stopPropagation();
      // 一覧はなぞって送れるよう、離したときに選ぶ
      if (b.classList.contains('row')) {
        // 押し続けると、選ばずに詳しい説明を出す
        const k = b.dataset.k!;
        window.clearTimeout(held?.t);
        held = { id: e.pointerId, y: e.clientY, x: e.clientX, k, t: window.setTimeout(() => this.tip(k), TIP) };
      } else this.acts[b.dataset.k!]?.();
    });
    c.addEventListener('pointerup', (e) => {
      const h = held;
      held = null;
      window.clearTimeout(h?.t);
      if (this.tipped) return this.tip(null);
      if (h?.id === e.pointerId && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 12) this.acts[h.k]?.();
    });
    c.addEventListener('pointercancel', () => {
      window.clearTimeout(held?.t);
      held = null;
      this.tip(null);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  hud(on: boolean) {
    super.hud(on);
    if (!on) this.fight(null);
  }

  private tipped = false;
  /** 技の詳しい説明。一覧の上に浮かべ、指を離すと消える */
  private tip(k: string | null) {
    const t = k === null ? undefined : this.view?.techs[Number(/^t(\d+)$/.exec(k)?.[1])];
    this.tipped = !!t;
    this.show('tip', !!t);
    if (!t) return;
    this.el.tip.innerHTML = `<h3>${elementGlyph(t.el)}${t.m.name}<em>気力${t.cost}</em></h3>${t.more.map(([a, b]) => `<p><b>${a}</b>${b}</p>`).join('')}`;
    this.el.tip.style.setProperty('--rise', `${this.tall + 6}px`);
  }
  /** 毎コマ呼ぶ。変わった所だけを書き直す */
  fight(v: FightView | null) {
    this.view = v;
    const mine = v?.phase === 'command' || v?.phase === 'cat';
    this.show('cmd', mine);
    this.show('order', mine || v?.phase === 'watch');
    this.show('vital', !!v);
    const step = v?.lesson ?? null;
    this.set('lesson', step ?? '', () => {
      this.lesson(step);
      this.el.cmd.dataset.lesson = step ?? '';
    });
    if (!mine && this.tipped) this.tip(null);
    if (!v) {
      this.page = 'main';
      this.act(null);
      this.set('cmdKey', '', () => {});
      return;
    }
    // 番が替わったら、最初の一覧へ戻す
    if (v.phase !== this.turn) this.page = 'main';
    this.turn = v.phase;
    this.set('orderKey', v.order.map((o) => o.name + o.me).join(), () => {
      this.el.order.innerHTML = v.order
        .map((o, i) => `<span class="${o.me ? 'me' : ''}${i ? '' : ' now'}">${o.name.split(' ').pop()}</span>`)
        .join('');
    });
    if (mine) this.commands(v);
    // 命令の一覧のすぐ上に乗せる。一覧が無い間は、画面の下の端へ下ろす
    this.set('rise', mine ? this.tall : 0, () =>
      this.el.vital.style.setProperty('--rise', `${mine ? this.tall + 6 : 0}px`),
    );
    this.vitals(v.vital);
  }
  /** 命令の一覧の丈 */ private tall = 0;
  /** 自分の気力・闘気。体力は頭の上に出す */
  private vitals(q: Vital) {
    const e = this.el.vital,
      put = (k: string, now: number, top: number) =>
        this.set(`v-${k}`, `${Math.ceil(now)}/${top}`, () => {
          const d = e.querySelector<HTMLElement>(`.${k}`)!,
            r = Math.max(0, Math.min(1, now / top));
          d.querySelector('strong')!.textContent = `${Math.ceil(now)}`;
          d.querySelectorAll<HTMLElement>('i').forEach((i) => (i.style.transform = `scaleX(${r})`));
        });
    put('zl', Math.floor(q.zeal), q.zealTop);
    put('fy', Math.floor(q.fury), q.furyTop);
    this.set('v-lit', q.fury >= q.solo, () => e.querySelector('.fy')!.classList.toggle('lit', q.fury >= q.solo));
    this.set('v-mark', q.solo < q.furyTop ? q.solo / q.furyTop : 0, () => {
      const t = e.querySelector<HTMLElement>('.fy .tube')!;
      t.classList.toggle('two', q.solo < q.furyTop);
      t.style.setProperty('--mark', `${(q.solo / q.furyTop) * 100}%`);
    });
  }
  private commands(v: FightView) {
    const key = [
      this.page,
      v.lesson,
      v.phase,
      v.style,
      v.arms.map((q) => q.id + q.lv).join(),
      v.arte.name + v.arte.ok,
      v.phase === 'cat' && v.paws.map((q) => q.id + q.note).join(),
      v.flee,
      v.techs.map((t) => t.m.name + t.ok + t.cost).join(),
      v.items.map((s) => s.id + s.n).join(),
    ].join('/');
    this.set('cmdKey', key, () => this.draw(v));
  }
  private draw(v: FightView) {
    const A: Record<string, () => void> = (this.acts = {}),
      go = (c: Command) => () => {
        const no = this.onCommand(c);
        if (no) this.toast(no, 1.4);
      },
      page = (p: Page) => () => {
        this.page = p;
        if (this.view) this.commands(this.view);
      },
      b = (k: string, icon: string, label: string, sub: string, run: () => void, cls = '') => {
        A[k] = run;
        return `<button data-k="${k}" class="${cls}"><i>${icon}</i><b>${label}</b><small>${sub}</small></button>`;
      };
    const row = (k: string, name: string, tag: string | number, note: string, ok: boolean, run: () => void) => {
      A[k] = run;
      return `<button data-k="${k}" class="row${ok ? '' : ' off'}"><b>${name}</b><em>${tag}</em>${note && `<small>${note}</small>`}</button>`;
    };
    let html = '';
    const bag = () =>
      b(
        'item',
        itemGlyph('bag'),
        '道具',
        v.items.length ? `${v.items.reduce((n, q) => n + q.n, 0)}個` : 'なし',
        v.items.length ? page('item') : () => this.toast('駅ビルの薬局や喫茶店で買える', 1.6),
        v.items.length ? '' : 'off',
      );
    if (v.phase === 'cat' && this.page === 'main') {
      // 猫の番：通常攻撃、覚えている手、道具で助ける、見守る
      const ready = v.paws.some((q) => q.ok);
      html = `<div class="pal">${pawMark()}<b>${v.cat}の番</b></div><div class="grid2 two">${[
        b('punch', pawMark(), '猫パンチ', v.punch, go({ kind: 'paw', id: 'punch' }), 'main'),
        b('paw', glyph('fists', 'skill'), '特技', `${v.paws.length}種`, page('paw'), ready ? '' : 'off'),
        bag(),
        b('watch', glyph(v.style, 'guard'), '見守る', `気力+${CAT.watch}`, go({ kind: 'watch' })),
      ].join('')}</div>`;
    } else if (this.page === 'main') {
      html = `<div class="grid2">${[
        b('attack', glyph(v.style, 'light'), '攻撃', v.attack, go({ kind: 'attack' }), 'main'),
        b('tech', glyph(v.style, 'skill'), '技', `${v.techs.length}種`, page('tech')),
        bag(),
        b(
          'special',
          glyph(v.style, 'special'),
          '最終奥義',
          v.arte.ok ? v.arte.name : '溜め途中',
          go({ kind: 'special' }),
          v.arte.ok ? 'ready' : 'off',
        ),
        b('guard', glyph(v.style, 'guard'), '防御', '回復あり', go({ kind: 'guard' })),
        v.flee ? b('flee', glyph(v.style, 'dodge'), '逃げる', '必ず成功', go({ kind: 'flee' })) : '',
      ].join('')}</div>`;
    } else {
      const rows =
        this.page === 'tech'
          ? v.techs.map((t, i) =>
              row(`t${i}`, elementGlyph(t.el) + t.m.name, t.cost, '', t.ok, go({ kind: 'tech', m: t.m })),
            )
          : this.page === 'paw'
            ? v.paws.map((q) => row(`paw-${q.id}`, q.name, '', q.note, q.ok, go({ kind: 'paw', id: q.id })))
            : v.items.map((t) => row(t.id, t.name, t.n, t.note, true, go({ kind: 'item', id: t.id })));
      A.back = page('main');
      html = `<div class="rows">${rows.join('')}</div>`;
    }
    let arms = '';
    // 武器の札。一覧からも技からも、全部の武器へすぐ替えられる
    if (v.phase === 'command' && v.arms.length && this.page !== 'item') {
      const tabs = v.arms.map((q) => {
        A[`arm-${q.id}`] = () => this.onArm(q.id);
        return `<button data-k="arm-${q.id}" class="arm${q.id === v.gear ? ' on' : ''}" aria-label="${q.name}">${q.name}</button>`;
      });
      arms = `<div class="armrow">${tabs.join('')}</div>`;
    }
    A.menu = () => this.onPause();
    if (v.lesson && this.page === 'main')
      html = html.replace(/data-k="(\w+)" class="/g, (q, k) => `${q}${k === v.lesson ? 'hint ' : 'off '}`);
    this.el.cmd.classList.toggle('wide', this.page !== 'main');
    this.el.cmd.innerHTML = `${arms}${html}<div class="foot"><button data-k="menu" class="menu">メニュー</button>${this.page === 'main' ? '' : '<button data-k="back" class="back">もどる</button>'}</div>`;
    this.tall = this.el.cmd.offsetHeight;
  }

  /** キーボードの 1〜6 で選ぶ */
  commandKey(n: number) {
    if (this.view?.phase !== 'command' && this.view?.phase !== 'cat') return;
    const L = [...this.el.cmd.querySelectorAll<HTMLElement>('[data-k]:not(.menu):not(.back):not(.arm)')];
    this.acts[L[n]?.dataset.k ?? '']?.();
  }
  /** 敵が出す技の名前。null で消す */
  act(a: { who: string; name: string; heavy: boolean } | null) {
    this.show('act', !!a);
    if (!a) return;
    const e = this.el.act;
    e.querySelector('small')!.textContent = a.who;
    e.querySelector('b')!.textContent = a.name;
    e.querySelector('em')!.textContent = a.heavy ? '大技' : '';
    e.animate(
      [
        { transform: 'translateX(-40px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 160, easing: 'ease-out' },
    );
  }
}
