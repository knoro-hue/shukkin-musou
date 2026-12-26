import { TEXT } from '../config/dialogue';
import type { Cue, Grade } from '../battle/judge';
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
  rings: { x: number; y: number; k: number; cue: Cue }[];
  /** 受け流せない技 */ heavy: boolean;
}
type Page = 'main' | 'tech' | 'magic';
const WORDS: Record<Grade, string> = { perfect: 'Perfect', good: 'Good', miss: 'Miss' };
const ring = '<div class="ring hide"><u></u><i></i></div>';

/** ターン制の操作：命令の一覧、行動順、縮む輪、かわす・受け流す */
export abstract class CommandUi extends BattleUi {
  /** 命令。できなければ理由が返る */
  onCommand: (c: Command) => string = () => '';
  /** 狙う相手を替える */ onTarget = () => {};
  /** 守りのボタン。at は触れた時刻 */
  onGuard: (k: 'dodge' | 'parry', at: number) => void = () => {};
  private page: Page = 'main';
  private view: FightView | null = null;
  private rings: HTMLElement[];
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
    this.rings = [0, 1, 2].map(() => add(ring));
    add('<div id="grade"><b></b><small></small></div>');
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
    const g = add(
      '<div id="guard" class="hide"><button data-g="parry"><b>受け流す</b><small></small></button><button data-g="dodge"><b>かわす</b><small>画面のどこでも</small></button></div>',
    );
    for (const b of g.querySelectorAll<HTMLElement>('button')) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        b.classList.add('on');
        this.onGuard(b.dataset.g as 'dodge' | 'parry', e.timeStamp);
      });
      for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const)
        b.addEventListener(n, () => b.classList.remove('on'));
    }
    add('<div id="tap" class="hide">輪が重なる瞬間に、画面をタップ</div>');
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
    this.show('guard', v?.phase === 'defend');
    this.show('tap', v?.phase === 'attack' && v.rings.length > 0);
    const W = this.root.clientWidth,
      H = this.root.clientHeight;
    this.rings.forEach((e, i) => {
      const r = v?.rings[i];
      this.set(`ring${i}`, !!r, () => e.classList.toggle('hide', !r));
      if (!r) return;
      const [u, s] = e.children as unknown as [HTMLElement, HTMLElement];
      e.style.transform = `translate(${r.x * W}px, ${r.y * H}px)`;
      // 縮む速さを一定にして、重なる瞬間を読みやすくする
      s.style.transform = `scale(${1 + r.k * 2.1})`;
      s.style.opacity = String(Math.min(1, (1 - r.k) * 3) * (i ? 0.55 : 1));
      u.style.opacity = i ? '0' : '1';
    });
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
    this.set('heavy', v.heavy, () => {
      this.el.guard.classList.toggle('heavy', v.heavy);
      this.el.guard.querySelector('[data-g=parry] small')!.textContent = v.heavy ? '受け流せない' : '成功で反撃';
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
    e.querySelector('em')!.textContent = a.heavy ? 'かわせ！' : '';
    e.animate(
      [
        { transform: 'translateX(-40px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 160, easing: 'ease-out' },
    );
  }
  /** 押したタイミングの判定を、輪の位置に出す */
  grade(c: Cue, x: number, y: number) {
    const e = this.el.grade,
      g = c.grade!;
    e.className = g;
    e.querySelector('b')!.textContent = WORDS[g];
    e.querySelector('small')!.textContent =
      g === 'perfect'
        ? c.kind === 'hit'
          ? ''
          : c.press === 'parry'
            ? TEXT.parry
            : TEXT.perfect
        : c.off < 0
          ? '早い'
          : '遅い';
    const at = `translate(${x * this.root.clientWidth}px, ${y * this.root.clientHeight - 62}px) translate(-50%, -50%)`;
    e.animate(
      [
        { transform: `${at} scale(1.7)`, opacity: 0 },
        { transform: `${at} scale(1)`, opacity: 1, offset: 0.16 },
        { transform: `${at} scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `${at} translateY(-14px)`, opacity: 0 },
      ],
      { duration: 620, easing: 'ease-out', fill: 'both' },
    );
  }
}
