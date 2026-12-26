import { BOSSES, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { INPUT } from '../config/tuning';
import { WORLD } from '../config/world';
import type { CameraRig } from '../render/camera';
import { brushLetter } from '../render/textures';
import { ELEMENT, type ElementId } from '../config/elements';
import { type HeroId } from '../config/heroes';
import { type Key, type StyleId } from '../config/moves';
import type { Pad } from '../input/input';
import type { Stick } from '../input/stick';
import type { Screen } from './screen';
import { glyph, orbGlyph } from './glyphs';
import type { SpellId } from '../config/orbs';
import { FOCUS } from '../config/life';
import { dateOf, signed, yen, type Focus, type Life, type LogRow } from '../life/life';
import type { Step } from '../story/types';

/** 状況で変わるボタンの絵 */
const ICONS: Record<string, string> = {
  grab: '<path d="M8 15V7a2 2 0 0 1 4 0v5V4a2 2 0 0 1 4 0v8V5a2 2 0 0 1 4 0v8V8a2 2 0 0 1 4 0v10c0 6-3 10-9 10-5 0-7-3-9-7l-3-6c-1-2 2-4 4-1z"/>',
  pickup:
    '<path d="M16 4v14m-6-6 6 7 6-7" fill="none" stroke-width="4" stroke="currentColor"/><path d="M5 22h22v5H5z"/>',
  talk: '<path d="M4 5h24v16H15l-7 7v-7H4z"/><path d="M9 11h14M9 15.5h9" stroke="var(--cut)" stroke-width="2.4"/>',
  look: '<circle cx="13" cy="13" r="8" fill="none" stroke-width="4" stroke="currentColor"/><path d="m19 19 8 8" stroke-width="5" stroke="currentColor"/>',
};
export const clockText = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

/** 遊んでいる間の表示とボタン、会話。ゲーム側の状態は持たない */
export abstract class Hud {
  readonly layer: HTMLElement;
  readonly pauseBtn: HTMLButtonElement;
  protected el: Record<string, HTMLElement> = {};
  protected pops: HTMLElement[] = [];
  protected popI = 0;
  protected arrows: HTMLElement[] = [];
  private lately: { x: number; y: number; w: number; h: number; t: number }[] = [];
  protected toastT = 0;
  protected cache = new Map<string, string | number | boolean>();
  protected hudOn = false;
  /** 戦いの場にいる */ protected fighting = false;
  portraits: () => Record<BossId | HeroId, string> = () => ({}) as Record<BossId | HeroId, string>;
  /** 選んだ主人公の名前 */ hero = '';
  /** 会話を進める。選択肢では選んだ番号 */
  onTalk: (choice: number) => void = () => {};
  today: () => { life: Life; goal: string } = () => {
    throw new Error('未設定');
  };
  protected typing = 0;
  protected talkStep: Step | null = null;
  protected talkBorn = 0;
  onSpecial = () => {};
  onGrab = () => {};
  onSkip = () => {};
  onPause = () => {};
  onPad: (b: Pad, finger: number, at: number) => void = () => {};

  constructor(
    readonly root: HTMLElement,
    protected cam: CameraRig,
    protected screen: Screen,
  ) {
    const mk = (html: string) => {
      const t = document.createElement('template');
      t.innerHTML = html.trim();
      return t.content.firstElementChild as HTMLElement;
    };
    const add = (html: string) => {
      const e = mk(html);
      root.append(e);
      if (e.id) this.el[e.id] = e;
      return e;
    };
    add('<div id="lines"></div>');
    add('<div id="flash"></div>');
    this.layer = add('<div id="layer"></div>');
    add(
      `<div id="hud" class="hide"><div class="lab">体力</div><div class="bar hp"><i class="lag"></i><i class="main"></i></div><div class="lab">やる気</div><div class="bar gauge"><i class="main"></i></div><div id="clock"><span></span><small></small></div><div id="life"><u></u><b></b><span></span><em></em></div></div>`,
    );
    add(
      '<div id="focus" class="hide"><div class="ti"></div><div class="track"><u></u><s></s><i></i></div><div class="msg"></div></div>',
    );
    add('<div id="report"></div>');
    add(
      '<div id="boss" class="hide"><div class="nm"></div><div class="bar"><i class="lag"></i><i class="main"></i></div></div>',
    );
    add('<div id="combo" class="hide"></div>');
    add('<div id="toast"></div>');
    add(`<div id="saved">● ${TEXT.checkpoint}</div>`);
    for (let i = 0; i < 26; i++) this.pops.push(add('<div class="pop"></div>'));
    for (let i = 0; i < 5; i++) this.arrows.push(add('<div class="arrow hide"></div>'));
    add('<div id="quest" class="hide"><b></b><span></span></div>');
    add('<div id="aim" class="hide"><i></i></div>');
    add('<div id="way" class="hide"><i></i><span></span></div>');
    add('<div id="tag" class="hide"></div>');
    add('<div id="got"></div>');
    add(
      '<div id="talk" class="hide"><div class="panel"><div class="nm"></div><div class="tx"></div><div class="op"></div><div class="nx">▼</div></div></div>',
    );
    add('<div id="tut" class="hide"><b></b><em></em></div>');
    add('<div id="hand" class="hide"></div>');
    add('<div id="stick" class="hide"><i></i></div>');
    add('<div id="chain"></div>');
    const PADS: [Pad, string][] = [
      ['light', '弱'],
      ['heavy', '強'],
      ['skill', '技'],
      ['dodge', '回避'],
      ['magic', '魔法'],
    ];
    for (const [k, t] of PADS) {
      const b = add(
        `<button id="p-${k}" class="act pad hide" aria-label="${t}"><i class="ic"></i><b>${t}</b><span></span></button>`,
      );
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        b.classList.add('on');
        this.onPad(k, e.pointerId, e.timeStamp);
      });
      for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const)
        b.addEventListener(n, () => b.classList.remove('on'));
    }
    add('<button id="special" class="act hide" aria-label="必殺"><i class="ic"></i><b>必殺</b></button>');
    add(
      '<button id="grab" class="act hide" aria-label="つかむ"><i class="ic"><svg viewBox="0 0 32 32" fill="currentColor"></svg></i><b></b></button>',
    );
    this.pauseBtn = add('<button id="pause" class="hide" aria-label="一時停止"></button>') as HTMLButtonElement;
    add('<button id="skip" class="hide">練習をスキップ</button>');
    add(
      '<div id="cut" class="hide"><div class="band"><u></u><img alt=""><div class="tx"><b></b><span></span></div></div></div>',
    );
    add(
      '<div id="intro" class="hide"><div class="vig"></div><div class="e"></div><div class="v"></div><div class="l"></div></div>',
    );
    add(
      '<div id="reveal" class="hide"><div class="p"><div class="t"></div><div class="n"></div><div class="q"></div></div></div>',
    );
    add(
      `<div id="fin" class="hide"><div class="st">承認</div><div class="bar"><i class="main"></i></div><div class="msg">${TEXT.finisher}</div></div>`,
    );
    add('<div id="lift"><i></i><i></i><div></div></div>');
    add('<div id="fade"><b></b></div>');
    const press = (id: string, f: () => void) =>
      this.el[id].addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        f();
      });
    press('special', () => this.onSpecial());
    press('grab', () => this.onGrab());
    press('pause', () => this.onPause());
    press('skip', () => this.onSkip());
    let held: { id: number; opt: HTMLElement | null } | null = null;
    const optAt = (e: PointerEvent) =>
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#talk [data-c]') ?? null;
    this.el.talk.addEventListener('pointerdown', (e) => {
      if (e.isPrimary) held = { id: e.pointerId, opt: optAt(e) };
    });
    this.el.talk.addEventListener('pointerup', (e) => {
      const h = held;
      if (!h || h.id !== e.pointerId) return;
      held = null;
      const o = optAt(e);
      if (o === h.opt) this.tapTalk(o);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.talkStep || e.repeat || this.menuOpen) return;
      const n = Number(e.key) - 1,
        ops = this.el.talk.querySelectorAll<HTMLElement>('[data-c]');
      if (ops[n]) this.tapTalk(ops[n]);
      else if ([' ', 'Enter', 'j', 'e'].includes(e.key)) {
        e.preventDefault();
        this.tapTalk(null);
      }
    });
  }

  protected set(key: string, v: string | number | boolean, f: () => void) {
    if (this.cache.get(key) !== v) {
      this.cache.set(key, v);
      f();
    }
  }
  protected show(id: string, on: boolean) {
    this.set(`show-${id}`, on, () => this.el[id].classList.toggle('hide', !on));
  }

  // --- 戦闘中の表示 ---
  hud(on: boolean) {
    this.hudOn = on;
    this.show('hud', on);
    this.show('pause', on);
    this.pads5();
    if (!on) {
      this.show('stick', false);
      this.show('p-magic', false);
      this.aim(null);
      this.el.chain.innerHTML = '';
      this.show('boss', false);
      this.show('combo', false);
      this.quest(null);
      this.way(null);
      this.tag(null);
      this.action(0, null);
      this.arrow([]);
    }
  }
  protected pads5() {
    for (const k of ['light', 'heavy', 'skill', 'dodge']) this.show(`p-${k}`, this.hudOn && this.fighting);
  }
  /** two はやる気を2本分ためられるとき */
  bars(hp: number, gauge: number, two: boolean, clock: number, floor: string, start: number) {
    const h = Math.round(hp * 200) / 200,
      g = Math.round(gauge * 100) / 100,
      t = clockText(clock);
    this.set('hp', h, () => {
      this.el.hud.querySelectorAll<HTMLElement>('.hp i').forEach((i) => {
        i.style.transform = `scaleX(${h})`;
      });
      this.el.hud.querySelector('.hp')!.classList.toggle('low', h < 0.3);
    });
    this.set('gauge', g, () => {
      const b = this.el.hud.querySelector<HTMLElement>('.gauge')!;
      b.classList.toggle('full', g >= 1);
      (b.firstElementChild as HTMLElement).style.transform = `scaleX(${g})`;
    });
    this.set('two', two, () => this.el.hud.querySelector('.gauge')!.classList.toggle('two', two));
    this.set('clock', `${t}${floor}`, () => {
      const c = this.el.hud.querySelector('#clock')!;
      c.querySelector('span')!.textContent = t;
      c.querySelector('small')!.textContent = floor;
      c.classList.toggle('late', start > 0 && clock >= start);
      c.classList.toggle('hurry', start > 0 && clock < start && clock > start - 4);
    });
  }
  status(l: Life) {
    const d = dateOf(l.day);
    this.set('life', `${l.day}/${l.pay}/${l.rating}/${l.debt}/${l.lv}`, () => {
      const e = this.el.hud.querySelector('#life')!;
      e.querySelector('b')!.textContent = d.text;
      const m = e.querySelector('span')!;
      m.textContent = l.debt ? `借金 ${yen(l.debt)}` : `月給 ${yen(l.pay)}`;
      m.classList.toggle('owe', l.debt > 0);
      e.querySelector('em')!.textContent = `評価 ${l.rating}`;
      e.querySelector('u')!.textContent = `Lv ${l.lv}`;
    });
  }
  /** 給料と評価の増減 */
  report(r: LogRow) {
    const e = document.createElement('div'),
      bad = r.pay < 0 || r.rating < 0,
      cell = (n: number, t: string) => (n ? `<span class="${n < 0 ? 'down' : 'up'}">${t}</span>` : '');
    e.className = bad ? 'bad' : r.pay > 0 || r.rating > 0 ? 'good' : '';
    e.innerHTML = `<b>${r.label}</b>${r.pay || r.rating ? `<p>${cell(r.pay, `月給 ${yen(r.pay, true)}`)}${cell(r.rating, `評価 ${signed(r.rating)}`)}</p>` : ''}`;
    while (this.el.report.children.length > 1) this.el.report.firstChild!.remove();
    this.el.report.append(e);
    e.animate(
      [
        { opacity: 0, transform: 'scale(1.5)' },
        { opacity: 1, transform: 'none', offset: 0.07 },
        { opacity: 1, offset: 0.9 },
        { opacity: 0 },
      ],
      { duration: 3200 },
    ).onfinish = () => e.remove();
  }
  /** 仕事の集中ゲージ。title は始まりだけ、hit は叩いた瞬間だけ渡す */
  focus(f: Focus | null, title: string | null = null, hit: 'perfect' | 'good' | 'miss' | null = null) {
    this.show('focus', !!f);
    if (!f) return;
    const e = this.el.focus,
      q = (s: string) => e.querySelector<HTMLElement>(s)!;
    if (title) {
      q('.ti').textContent = title;
      q('.msg').textContent = '光る帯で止めろ！ 画面をタップ（3回）';
    }
    q('.track i').style.left = `${f.pos * 100}%`;
    if (!f.done) {
      const u = q('.track u'),
        s = q('.track s');
      u.style.left = `${(f.zone - f.good / 2) * 100}%`;
      u.style.width = `${f.good * 100}%`;
      s.style.left = `${(f.zone - FOCUS.perfect / 2) * 100}%`;
      s.style.width = `${FOCUS.perfect * 100}%`;
    }
    if (hit) {
      q('.msg').textContent =
        `${{ perfect: '完璧！', good: 'よし！', miss: 'ミス…' }[hit]}　${f.round}/${FOCUS.rounds}`;
      q('.track').animate(
        [
          { filter: 'brightness(1.8)', transform: 'scale(1.04)' },
          { filter: 'none', transform: 'none' },
        ],
        { duration: 160 },
      );
    }
  }
  boss(name: string | null, hp = 0, weak: ElementId | null = null) {
    this.show('boss', name !== null);
    if (name === null) return;
    const h = Math.round(hp * 300) / 300;
    this.set('bossName', name + weak, () => {
      const nm = this.el.boss.querySelector('.nm')!;
      nm.textContent = name;
      if (!weak) return;
      const tag = document.createElement('em');
      tag.textContent = `弱点 ${ELEMENT[weak].mark}`;
      nm.append(tag);
    });
    this.set('bossHp', h, () =>
      this.el.boss.querySelectorAll<HTMLElement>('i').forEach((i) => {
        i.style.transform = `scaleX(${h})`;
      }),
    );
  }
  combo(n: number) {
    this.show('combo', n >= 2 && this.hudOn);
    if (n < 2) return;
    const c = this.el.combo;
    c.innerHTML = `${n}<small>連勤</small>`;
    c.animate([{ transform: 'skewX(-8deg) scale(1.5)' }, { transform: 'skewX(-8deg) scale(1)' }], { duration: 130 });
  }
  /** 右下のボタンと左のスティック */
  pads(style: StyleId, thing: string, skill: string, wait: number, ammo: number | null, loading: boolean, st: Stick) {
    // 持っている武器の影絵に差し替える
    this.set('style', style + thing, () => {
      for (const k of ['light', 'heavy', 'skill', 'dodge'] as const)
        this.el[`p-${k}`].querySelector('.ic')!.innerHTML = glyph(style, k, thing);
      this.el.special.querySelector('.ic')!.innerHTML = glyph(style, 'special', thing);
    });
    this.set('skill', skill, () => {
      this.el['p-skill'].setAttribute('aria-label', `技：${skill}`);
    });
    const w = Math.ceil(wait * 40) / 40;
    this.set('skillW', w, () => {
      this.el['p-skill'].style.setProperty('--cd', `${w * 360}deg`);
      this.el['p-skill'].classList.toggle('wait', w > 0);
    });
    const a = ammo === null ? '' : loading ? '装填' : `${ammo}発`;
    this.set('ammo', a, () => {
      this.el['p-light'].querySelector('span')!.textContent = a;
      this.el['p-light'].classList.toggle('empty', ammo === 0 || loading);
    });
    this.show('stick', st.active);
    if (st.active) {
      this.el.stick.style.transform = `translate(${st.ox}px, ${st.oy}px)`;
      (this.el.stick.firstElementChild as HTMLElement).style.transform =
        `translate(${st.x - st.ox}px, ${st.y - st.oy}px)`;
    }
  }
  /** 魔法のボタン。石が無ければ出さない */
  magic(s: { id: SpellId; name: string } | null, wait: number) {
    this.show('p-magic', !!s);
    if (!s) return;
    const e = this.el['p-magic'];
    this.set('spell', s.name, () => {
      e.querySelector('.ic')!.innerHTML = orbGlyph(s.id);
      e.setAttribute('aria-label', `魔法：${s.name}`);
    });
    const w = Math.ceil(wait * 40) / 40;
    this.set('spellW', w, () => {
      e.style.setProperty('--cd', `${w * 360}deg`);
      e.classList.toggle('wait', w > 0);
    });
  }
  /** 照準。near は射程の中にいるとき */
  aim(p: { x: number; y: number; near: boolean; key: number } | null) {
    this.show('aim', !!p);
    if (!p) return;
    const e = this.el.aim;
    e.style.transform = `translate(${p.x * this.root.clientWidth}px, ${p.y * this.root.clientHeight}px)`;
    this.set('aimNear', p.near, () => e.classList.toggle('far', !p.near));
    this.set('aimKey', p.key, () =>
      e.firstElementChild!.animate([{ transform: 'scale(2.4) rotate(45deg)', opacity: 0 }, {}], {
        duration: 160,
        easing: 'ease-out',
      }),
    );
  }
  /** 出した技を、押した順に並べて見せる */
  chain(name: string, k: Key, first: boolean) {
    const c = this.el.chain;
    if (first) c.innerHTML = '';
    while (c.children.length > 5) c.firstElementChild!.remove();
    const e = document.createElement('span');
    e.className = k;
    e.innerHTML = `<i>${{ l: '弱', h: '強', s: '技', d: '踏込', c: '溜め', m: '魔' }[k]}</i><b>${name}</b>`;
    c.append(e);
    e.animate(
      [
        { transform: 'translateX(18px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 110 },
    );
    this.chainT = 1.6;
  }
  protected chainT = 0;
  /** special が 2 のときは奥義 */
  action(special: 0 | 1 | 2, ctx: { icon: string; label: string } | null) {
    this.button('special', special > 0);
    if (special)
      this.set('arte', special, () => {
        this.el.special.classList.toggle('arte', special === 2);
        this.el.special.querySelector('b')!.textContent = special === 2 ? '奥義' : '必殺';
      });
    this.button('grab', !!ctx);
    if (ctx)
      this.set('ctx', ctx.icon + ctx.label, () => {
        this.el.grab.querySelector('svg')!.innerHTML = ICONS[ctx.icon];
        this.el.grab.querySelector('b')!.textContent = ctx.label;
        this.el.grab.setAttribute('aria-label', ctx.label);
      });
  }
  /** 出た直後の一瞬は触れても下の操作領域へ通す */
  protected button(id: string, on: boolean) {
    this.set(`show-${id}`, on, () => {
      const b = this.el[id];
      b.classList.toggle('hide', !on);
      if (on) {
        b.classList.add('guard');
        window.setTimeout(() => b.classList.remove('guard'), INPUT.buttonGuardMs);
      }
    });
  }
  // --- 会話とクエスト ---
  /** 台詞は1文字ずつ出し、1回目のタップで全文、2回目で次へ進む */
  talk(s: Step | null, me = false) {
    const e = this.el.talk;
    this.talkStep = s;
    window.clearInterval(this.typing);
    e.classList.toggle('hide', !s);
    if (!s) return;
    this.tag(null);
    this.talkBorn = performance.now();
    e.querySelector('.panel')!.classList.toggle('me', me && s.k === 'say');
    const tx = e.querySelector<HTMLElement>('.tx')!,
      op = e.querySelector<HTMLElement>('.op')!;
    e.querySelector('.nm')!.textContent = s.who === WORLD.hero ? this.hero : s.who;
    op.innerHTML = '';
    e.classList.toggle('ask', s.k === 'ask');
    e.classList.remove('full');
    if (s.k === 'ask') {
      tx.textContent = s.text;
      s.options.forEach((t, i) => {
        const b = document.createElement('button');
        b.className = 'btn';
        b.dataset.c = String(i);
        if (t.startsWith('殴')) b.dataset.hit = '';
        b.textContent = t;
        op.append(b);
      });
      e.classList.add('full');
      return;
    }
    let n = 0;
    tx.textContent = '';
    const ch = [...s.text];
    this.typing = window.setInterval(() => {
      n += 2;
      tx.textContent = ch.slice(0, n).join('');
      if (n >= ch.length) {
        window.clearInterval(this.typing);
        e.classList.add('full');
      }
    }, 40);
  }
  protected tapTalk(opt: HTMLElement | null) {
    const s = this.talkStep;
    if (!s || performance.now() - this.talkBorn < (s.k === 'ask' ? 260 : 90)) return;
    if (s.k === 'ask') {
      if (opt) this.onTalk(Number(opt.dataset.c));
      return;
    }
    if (!this.el.talk.classList.contains('full')) {
      window.clearInterval(this.typing);
      this.el.talk.querySelector('.tx')!.textContent = s.text;
      this.el.talk.classList.add('full');
      return;
    }
    this.onTalk(0);
  }
  quest(q: { title: string; goal: string; main: boolean } | null) {
    this.show('quest', !!q);
    if (!q) return;
    this.set('questText', q.title + q.goal, () => {
      const e = this.el.quest;
      e.querySelector('b')!.textContent = q.title;
      e.querySelector('span')!.textContent = q.goal;
      e.classList.toggle('side', !q.main);
      e.animate(
        [
          { transform: 'translateX(-24px)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 220 },
      );
    });
  }
  /** 目的地の案内。画面内なら距離、外なら端に矢印 */
  way(p: { x: number; y: number; behind: boolean; dist: number } | null) {
    this.show('way', !!p);
    if (!p) return;
    const e = this.el.way,
      W = this.root.clientWidth,
      H = this.root.clientHeight;
    let { x, y } = p;
    if (p.behind) {
      x = 1 - x;
      y = 0.6;
      if (Math.abs(x - 0.5) < 0.5) x = x < 0.5 ? -0.2 : 1.2;
    }
    const inside = !p.behind && x > 0.05 && x < 0.95 && y > 0.16 && y < 0.8,
      cx = Math.max(0.05, Math.min(0.95, x)),
      cy = Math.max(0.34, Math.min(0.46, y));
    e.classList.toggle('in', inside);
    e.style.transform = `translate(${(inside ? x : cx) * W}px, ${(inside ? y : cy) * H}px)`;
    if (!inside)
      (e.firstElementChild as HTMLElement).style.transform =
        `rotate(${Math.atan2((y - cy) * H, (x - cx) * W || 0.001)}rad)`;
    this.set('wayD', Math.round(p.dist), () => {
      e.querySelector('span')!.textContent = `${Math.round(p.dist)}m`;
    });
  }
  tag(p: { name: string; x: number; y: number } | null) {
    this.show('tag', !!p);
    if (!p) return;
    this.set('tagN', p.name, () => {
      this.el.tag.textContent = p.name;
    });
    this.el.tag.style.transform = `translate(${p.x * this.root.clientWidth}px, ${Math.max(0.14, p.y) * this.root.clientHeight}px) translate(-50%, -100%)`;
  }
  /** 入手とクエスト完了の知らせ */
  got(text: string, cls = '') {
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    this.el.got.append(s);
    s.animate(
      [
        { opacity: 0, transform: 'translateY(16px)' },
        { opacity: 1, transform: 'none', offset: 0.08 },
        { opacity: 1, offset: 0.88 },
        { opacity: 0 },
      ],
      { duration: 2800 },
    ).onfinish = () => s.remove();
  }

  popup(text: string, x: number, y: number, z: number, cls = '') {
    const p = this.cam.project(x, y, z);
    if (p.behind || p.x < -0.1 || p.x > 1.1 || p.y > 0.95) return;
    const e = this.pops[this.popI];
    this.popI = (this.popI + 1) % this.pops.length;
    e.className = `pop ${cls}`;
    e.textContent = text;
    const W = this.root.clientWidth,
      H = this.root.clientHeight,
      w = e.offsetWidth,
      h = e.offsetHeight,
      now = performance.now();
    const px = Math.max(6, Math.min(W - w - 6, p.x * W - w / 2)),
      free = (y: number) =>
        !this.lately.some((q) => Math.abs(q.x - px - w / 2) < (q.w + w) / 2 && Math.abs(q.y - y) < (q.h + h) * 0.42),
      at = (dy: number, s: number) => `translate(${px}px, ${py + dy}px) scale(${s})`;
    let py = Math.max(H * 0.16, Math.min(H * 0.8, p.y * H));
    // 出たばかりの文字と重なるなら、空いている所へずらす
    this.lately = this.lately.filter((q) => now - q.t < 380);
    for (let i = 1; i < 14 && !free(py); i++) {
      const y = py + (i % 2 ? -1 : 1) * i * 11;
      if (y > H * 0.1 && y < H * 0.82) py = y;
    }
    this.lately.push({ x: px + w / 2, y: py, w, h, t: now });
    const say = cls === 'say' || cls === 'item';
    e.animate(
      say
        ? [
            { opacity: 1, transform: at(0, 0.6) },
            { opacity: 1, transform: at(-8, 1), offset: 0.1 },
            { opacity: 1, transform: at(-10, 1), offset: 0.85 },
            { opacity: 0, transform: at(-14, 1) },
          ]
        : [
            { opacity: 1, transform: at(6, 1.7) },
            { opacity: 1, transform: at(-10, 1), offset: 0.18 },
            { opacity: 1, transform: at(-26, 1), offset: 0.7 },
            { opacity: 0, transform: at(-44, 0.9) },
          ],
      { duration: say ? 1500 : 760, easing: 'ease-out' },
    );
  }
  toast(text: string, sec = 2) {
    this.el.toast.innerHTML = '';
    if (!text) return;
    const s = document.createElement('span');
    s.textContent = text;
    this.el.toast.append(s);
    s.animate(
      [
        { opacity: 0, transform: 'translateX(-30px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 120 },
    );
    this.toastT = sec;
  }
  saved() {
    this.el.saved.style.opacity = '1';
    window.setTimeout(() => {
      this.el.saved.style.opacity = '0';
    }, 1300);
  }
  arrow(list: { x: number; y: number }[]) {
    const W = this.root.clientWidth,
      H = this.root.clientHeight;
    this.arrows.forEach((a, i) => {
      const p = list[i];
      a.classList.toggle('hide', !p);
      if (!p) return;
      const dx = p.x - 0.5,
        dy = p.y - 0.45,
        k = Math.min(0.44 / Math.max(0.001, Math.abs(dx)), 0.3 / Math.max(0.001, Math.abs(dy)));
      a.style.transform = `translate(${(0.5 + dx * k) * W}px, ${(0.45 + dy * k) * H}px) rotate(${Math.atan2(dy * H, dx * W)}rad)`;
    });
  }
  tutorial(step: keyof typeof TEXT.tutorial | null, n = 0) {
    this.show('tut', !!step);
    this.show('skip', !!step && step !== 'done');
    this.show('hand', step === 'move');
    for (const [k, on] of [
      ['light', step === 'attack' || step === 'chain' || step === 'just'],
      ['heavy', step === 'chain'],
      ['dodge', step === 'dodge'],
      ['skill', step === 'skill'],
    ] as const)
      this.el[`p-${k}`].classList.toggle('hint', on);
    if (!step) return;
    this.toast('', 0.01);
    this.el.tut.querySelector('b')!.textContent = TEXT.tutorial[step];
    this.el.tut.querySelector('em')!.textContent = step === 'done' ? '' : `練習 ${n}/6　時計は止まっています`;
  }
  /** 必殺技のカットイン。顔の帯が走り、技名が叩きつけられる */
  cutin(title: string, line: string, face: string | null, long = 1150) {
    const c = this.el.cut,
      q = <T extends HTMLElement>(k: string) => c.querySelector<T>(k)!;
    c.style.setProperty('--n', String(title.length));
    if (face) q<HTMLImageElement>('img').src = face;
    c.classList.toggle('arte', !face);
    q('b').innerHTML = [...title].map((t, i) => `<i style="--i:${i}">${t}</i>`).join('');
    q('span').textContent = line;
    c.classList.remove('hide');
    // 顔が無いときは、背後で流れる3Dの映像に技名だけを重ねる
    const wait = face ? 0 : 520,
      ms = face ? long : 1950,
      o = { duration: ms, easing: 'cubic-bezier(.15,.9,.25,1)', fill: 'both' as const };
    c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: ms, fill: 'both' }).onfinish =
      () => c.classList.add('hide');
    if (face)
      q('.band').animate(
        [
          { clipPath: 'polygon(0 50%, 100% 50%, 100% 50%, 0 50%)' },
          { clipPath: 'polygon(0 22%, 100% 0, 100% 78%, 0 100%)', offset: 0.14 },
          { clipPath: 'polygon(0 22%, 100% 0, 100% 78%, 0 100%)', offset: 0.84 },
          { clipPath: 'polygon(0 50%, 100% 50%, 100% 50%, 0 50%)' },
        ],
        { ...o, easing: 'linear' },
      );
    if (face)
      q('img').animate(
        [
          { transform: 'translateX(60%) scale(1.25)' },
          { transform: 'translateX(3%) scale(1.06)', offset: 0.16 },
          { transform: 'translateX(-3%) scale(1)', offset: 0.86 },
          { transform: 'translateX(-70%)' },
        ],
        { ...o, easing: 'linear' },
      );
    q('.tx').animate(
      [
        { transform: 'translateX(-30%)', opacity: 0 },
        { transform: 'none', opacity: 1, offset: face ? 0.28 : 0.2 },
        { transform: 'translateX(2%)', opacity: 1 },
      ],
      { ...o, duration: ms - wait, delay: wait },
    );
    for (const e of c.querySelectorAll<HTMLElement>('b i'))
      e.animate(
        [
          { transform: 'scale(3.4) rotate(-12deg)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: 150,
          delay: wait + 130 + Number(e.style.getPropertyValue('--i')) * 38,
          easing: 'cubic-bezier(.2,1.5,.4,1)',
          fill: 'both',
        },
      );
  }

  // --- 登場・撃破・とどめ ---
  bossIntro(id: BossId) {
    const e = this.el.intro,
      b = BOSSES[id];
    e.classList.remove('hide');
    e.querySelector('canvas')?.remove();
    const q = (s: string) => e.querySelector<HTMLElement>(s)!;
    q('.v').innerHTML = [...b.ability].map((c) => `<span>${c}</span>`).join('');
    q('.e').textContent = b.abilityEn;
    q('.l').textContent = `「${b.openLine}」`;
    const cv = brushLetter(id, 480, '#e8f4fb');
    e.append(cv);
    const o = (fill: FillMode = 'both') => ({ duration: 170, fill, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    cv.animate(
      [
        { opacity: 0, transform: 'scale(3.6) rotate(-14deg)' },
        { opacity: 1, transform: 'scale(1) rotate(-5deg)' },
      ],
      { ...o(), delay: 800 },
    );
    q('.e').animate([{ opacity: 0 }, { opacity: 1 }], { ...o(), delay: 1000 });
    q('.v').animate(
      [
        { opacity: 0, transform: 'translateY(-60px)' },
        { opacity: 1, transform: 'none' },
      ],
      { ...o(), delay: 1250 },
    );
    q('.l').animate([{ opacity: 0 }, { opacity: 1 }], { ...o(), delay: 1500 });
  }
  introOff() {
    this.el.intro.classList.add('hide');
  }
  reveal(id: BossId) {
    const b = BOSSES[id],
      e = this.el.reveal;
    e.classList.remove('hide');
    e.querySelector('.t')!.textContent = `${b.callName} ── ${b.realTitle}`;
    e.querySelector('.n')!.textContent = b.realName;
    e.querySelector('.q')!.textContent = `「${b.defeat}」`;
    e.querySelector('.p')!.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], {
      duration: 220,
      easing: 'ease-out',
    });
  }
  revealOff() {
    this.el.reveal.classList.add('hide');
  }
  finisher(k: number | null, hit = false) {
    this.el.fin.classList.toggle('hide', k === null);
    if (k === null) return;
    const s = this.el.fin.querySelector<HTMLElement>('.st')!;
    s.style.transform = `translateY(${22 - k * 62}cqh) scale(${1.12 - k * 0.45})`;
    this.el.fin.querySelector<HTMLElement>('.bar i')!.style.transform = `scaleX(${k})`;
    if (hit) s.animate([{ filter: 'brightness(2.4)' }, { filter: 'none' }], { duration: 90 });
  }
  elevator(on: boolean, text = '', sub = '') {
    this.el.lift.classList.toggle('shut', on);
    if (on) this.el.lift.querySelector('div')!.innerHTML = `${text}<small>${sub}</small>`;
  }
  /** 章の題 */
  chapter(no: string, title: string, note: string) {
    const e = document.createElement('div');
    e.className = 'chapter';
    e.innerHTML = `<em>${no}</em><b>${title}</b><span>${note}</span>`;
    this.root.append(e);
    e.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], {
      duration: 2800,
      fill: 'both',
    }).onfinish = () => e.remove();
  }
  fade(on: boolean, text = '') {
    this.el.fade.style.opacity = on ? '1' : '0';
    if (on) this.el.fade.firstElementChild!.textContent = text;
  }
  mirror(on: boolean) {
    this.root.classList.toggle('left', on);
  }
  /** 必殺技の間は、操作の表示を隠して上下に帯を出す */
  cinema(on: boolean) {
    this.set('cinema', on, () => this.layer.classList.toggle('cinema', on));
  }
  screenFx(lines: number, flash: boolean) {
    this.set('lines', Math.round(lines * 10), () => {
      this.el.lines.style.opacity = String(lines);
    });
    this.set('flash', flash, () => {
      this.el.flash.style.opacity = flash ? '1' : '0';
    });
  }
  update(dt: number) {
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.el.toast.innerHTML = '';
    if (this.chainT > 0 && (this.chainT -= dt) <= 0) this.el.chain.innerHTML = '';
  }

  /** 上にメニューが開いているか */
  abstract get menuOpen(): boolean;
}
