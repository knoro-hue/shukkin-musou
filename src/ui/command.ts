import type { Command, Phase } from '../battle/fight';
import type { MoveDef, StyleId } from '../config/moves';
import type { Spell } from '../life/orbs';
import type { CameraRig } from '../render/camera';
import { BattleUi } from './battleui';
import { glyph, orbGlyph } from './glyphs';
import type { Screen } from './screen';

/** 画面に出す、戦いの今の状態 */
export interface FightView {
  phase: Phase;
  style: StyleId;
  /** 狙っている相手と、替えられるか */ target: string;
  many: boolean;
  attack: string;
  techs: { m: MoveDef; note: string; cost: number; ok: boolean }[];
  spells: { s: Spell; note: string; left: number }[];
  /** 0 使えない、1 必殺、2 奥義 */ special: 0 | 1 | 2;
  flee: boolean;
  /** この先の順番 */ order: { name: string; me: boolean }[];
}
type Page = 'main' | 'tech' | 'magic';

/** ターン制の操作：命令の一覧、行動順 */
export abstract class CommandUi extends BattleUi {
  /** 命令。できなければ理由が返る */
  onCommand: (c: Command) => string = () => '';
  /** 狙う相手を替える */ onTarget = () => {};
  private page: Page = 'main';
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
    add('<div id="act" class="hide"><small></small><b></b><em></em></div>');
    let held: { id: number; x: number; y: number; k: string } | null = null;
    const c = add('<div id="cmd" class="hide"></div>');
    c.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
      e.preventDefault();
      if (!b || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.stopPropagation();
      // 一覧はなぞって送れるよう、離したときに選ぶ
      if (b.classList.contains('row')) held = { id: e.pointerId, y: e.clientY, x: e.clientX, k: b.dataset.k! };
      else this.acts[b.dataset.k!]?.();
    });
    c.addEventListener('pointerup', (e) => {
      const h = held;
      held = null;
      if (h?.id === e.pointerId && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 12) this.acts[h.k]?.();
    });
    c.addEventListener('pointercancel', () => (held = null));
  }

  hud(on: boolean) {
    super.hud(on);
    if (!on) this.fight(null);
  }

  /** 毎コマ呼ぶ。変わった所だけを書き直す */
  fight(v: FightView | null) {
    this.view = v;
    this.show('cmd', v?.phase === 'command');
    this.show('order', v?.phase === 'command' || v?.phase === 'watch');
    if (!v) {
      this.page = 'main';
      this.act(null);
      this.set('cmdKey', '', () => {});
      return;
    }
    if (v.phase !== 'command') this.page = 'main';
    this.set('orderKey', v.order.map((o) => o.name + o.me).join(), () => {
      this.el.order.innerHTML = v.order
        .map((o, i) => `<span class="${o.me ? 'me' : ''}${i ? '' : ' now'}">${o.name}</span>`)
        .join('');
    });
    if (v.phase === 'command') this.commands(v);
  }
  private commands(v: FightView) {
    const key = [
      this.page,
      v.style,
      v.target,
      v.many,
      v.special,
      v.flee,
      v.techs.map((t) => t.m.name + t.ok + t.cost).join(),
      v.spells.map((s) => s.s.name + s.left).join(),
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
    let html = '';
    if (this.page === 'main') {
      html = `<div class="grid2">${[
        b('attack', glyph(v.style, 'light'), '攻撃', v.attack, go({ kind: 'attack' }), 'main'),
        b('tech', glyph(v.style, 'skill'), '技', `${v.techs.length}種`, page('tech')),
        b(
          'magic',
          v.spells[0] ? orbGlyph(v.spells[0].s.id) : '',
          '魔法',
          v.spells.length ? `${v.spells.length}種` : '石なし',
          v.spells.length ? page('magic') : () => this.toast('武器に魔晶石をはめると使える', 1.6),
          v.spells.length ? '' : 'off',
        ),
        b(
          'special',
          glyph(v.style, 'special'),
          v.special === 2 ? '奥義' : '必殺',
          v.special ? '使える' : '溜め途中',
          go({ kind: 'special' }),
          v.special ? 'ready' : 'off',
        ),
        b('guard', glyph(v.style, 'guard'), '防御', '回復あり', go({ kind: 'guard' })),
        v.flee ? b('flee', glyph(v.style, 'dodge'), '逃げる', '必ず成功', go({ kind: 'flee' })) : '',
      ].join('')}</div>`;
    } else {
      const rows =
        this.page === 'tech'
          ? v.techs.map((t, i) => {
              A[`t${i}`] = go({ kind: 'tech', m: t.m });
              return `<button data-k="t${i}" class="row${t.ok ? '' : ' off'}"><b>${t.m.name}</b><em>${t.cost}</em><small>${t.note}</small></button>`;
            })
          : v.spells.map((t, i) => {
              A[`s${i}`] = go({ kind: 'magic', s: t.s });
              return `<button data-k="s${i}" class="row${t.left ? ' off' : ''}"><b>${t.s.name}</b><em>${t.left ? `あと${t.left}` : ''}</em><small>${t.note}</small></button>`;
            });
      A.back = page('main');
      html = `<div class="rows">${rows.join('')}</div><button data-k="back" class="back">もどる</button>`;
    }
    A.aim = () => this.onTarget();
    this.el.cmd.innerHTML = `<button data-k="aim" class="aim${v.many ? '' : ' one'}"><small>狙い</small><b></b>${v.many ? '<em>替える</em>' : ''}</button>${html}`;
    this.el.cmd.querySelector('.aim b')!.textContent = v.target;
  }

  /** キーボードの 1〜6 で選ぶ */
  commandKey(n: number) {
    if (this.view?.phase !== 'command') return;
    const L = [...this.el.cmd.querySelectorAll<HTMLElement>('[data-k]:not(.aim)')];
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
