import type { Lesson } from '../battle/fight';
import { sparks } from './sparks';
import { railHtml, type RailKey } from './rail';
import { canBrew } from '../life/alchemy';
import { FATIGUE } from '../config/fatigue';
import { putName } from './named';
import { audio } from '../audio/audio';
import { CHECK } from '../config/check';
import { BOSSES, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { INPUT } from '../config/tuning';
import { WORLD } from '../config/world';
import type { CameraRig } from '../render/camera';
import type { Bill } from '../config/bossarts';
import type { Stick } from '../input/stick';
import { pawMark } from './glyphs';
import type { Screen } from './screen';
import { FOCUS } from '../config/life';
import { dateOf, signed, yen, type Focus, type Life, type LogRow } from '../life/life';
import type { Step } from '../story/types';

/** 状況で変わるボタンの絵 */
const ICONS: Record<string, string> = {
  talk: '<path d="M4 5h24v16H15l-7 7v-7H4z"/><path d="M9 11h14M9 15.5h9" stroke="var(--cut)" stroke-width="2.4"/>',
  look: '<circle cx="13" cy="13" r="8" fill="none" stroke-width="4" stroke="currentColor"/><path d="m19 19 8 8" stroke-width="5" stroke="currentColor"/>',
};
const clockText = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

/** 遊んでいる間の表示とボタン、会話。ゲーム側の状態は持たない */
/** 画面の下と、右の縦の札 */
export type DockKey = RailKey | 'bag' | 'menu';

/** 仕事の成果。rows は [名前, 増減の文字, 増減] */
export interface Verdict {
  job: string;
  label: string;
  good: boolean;
  rows: [string, string, number][];
}
export const verdictHtml = (v: Verdict) =>
  `<small>${v.job}</small><b>${v.label}</b><p>${v.rows.map(([k, t, n]) => `<span class="${n < 0 ? 'down' : n ? 'up' : ''}"><i>${k}</i>${n ? t : '±0'}</span>`).join('')}</p>`;

export abstract class Hud {
  readonly layer: HTMLElement;
  readonly pauseBtn: HTMLButtonElement;
  protected el: Record<string, HTMLElement> = {};
  protected pops: HTMLElement[] = [];
  protected popI = 0;
  private lately: { x: number; y: number; w: number; h: number; t: number }[] = [];
  protected toastT = 0;
  protected cache = new Map<string, string | number | boolean>();
  protected hudOn = false;
  portraits: () => Record<BossId, string> = () => ({}) as Record<BossId, string>;
  /** 手ほどきをする猫の、顔と名前 */ catFace = '';
  catName = '';
  /** 選んだ主人公の名前 */ hero = '';
  /** 会話を進める。選択肢では選んだ番号 */
  onTalk: (choice: number) => void = () => {};
  today: () => { life: Life; goal: string } = () => {
    throw new Error('未設定');
  };
  protected typing = 0;
  protected talkStep: Step | null = null;
  protected talkBorn = 0;
  /** もちゃの吹き出しを押した / 案内の札を押した */ onTip = () => {};
  onAsk = () => {};
  /** 本筋の帯を押した */ onTale = () => {};
  /** 案内を畳んだ・開いた */ onFold: (shut: boolean) => void = () => {};
  onGrab = () => {};
  onSkip = () => {};
  onPause = () => {};
  /** 画面の下のボタン */ onDock: (k: DockKey) => void = () => {};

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
      `<div id="hud" class="hide"><div class="lab">体力</div><div class="bar hp"><i class="lag"></i><i class="main"></i></div><div class="lab">リミット<b class="rage"></b></div><div class="bar gauge fury"><i class="main"></i></div><div id="clock"><span></span><small></small></div><div id="life"><b></b><em></em><span></span><small class="pay"></small><small class="owe"></small><i></i></div></div>`,
    );
    add(
      '<div id="focus" class="hide"><div class="ti"></div><div class="track"><u></u><s></s><i></i></div><div class="msg"></div></div>',
    );
    add('<div id="report"></div>');
    add('<div id="combo" class="hide"></div>');
    add('<div id="toast"></div>');
    add(`<div id="saved">● ${TEXT.checkpoint}</div>`);
    for (let i = 0; i < 26; i++) this.pops.push(add('<div class="pop"></div>'));
    add(
      '<div id="quest" class="hide"><button class="tale" aria-label="メインストーリー"><i>★</i><div><b></b><span></span></div><em>進む</em></button><div class="lead"><button class="run" aria-label="行き先まで自動で歩く"><i></i><div><b></b><small></small><span></span></div></button><button class="fold" aria-label="案内を開く・閉じる"></button></div></div>',
    );
    add('<div id="way" class="hide"><i></i><span></span></div>');
    add('<div id="tag" class="hide"></div>');
    add(
      `<button id="mocha" class="hide" aria-label="もちゃの話。押すと閉じる"><b>${pawMark()}もちゃ</b><span></span><i></i></button>`,
    );
    add('<div id="got"></div>');
    add(
      '<div id="talk" class="hide"><div class="panel"><div class="nm"></div><div class="tx"></div><div class="op"></div><div class="nx">▼</div></div></div>',
    );
    add(
      '<div id="tut" class="hide"><div class="who"><img alt=""><span></span></div><b></b><em></em></div>',
    ).addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.el.tut.classList.contains('lesson')) this.told();
    });
    add('<div id="stick" class="hide"><i></i></div>');
    add('<div id="chain"></div>');
    add('<div id="fps"></div>');
    add(
      '<button id="grab" class="act hide" aria-label="話す"><i class="ic"><svg viewBox="0 0 32 32" fill="currentColor"></svg></i><b></b></button>',
    );
    this.pauseBtn = add('<button id="pause" class="hide" aria-label="一時停止"></button>') as HTMLButtonElement;
    add(`<div id="rail" class="hide">${railHtml('data-k')}</div>`);
    add(
      '<div id="dock" class="hide"><button data-k="bag">持ち物</button><button data-k="menu">メニュー</button></div>',
    );
    add('<button id="skip" class="hide">練習をスキップ</button>');
    add('<div id="verse"></div>');
    add('<div id="boast"></div>');
    add('<div id="headline"></div>');
    add(
      '<div id="cut" class="hide"><div class="band"><u></u><img class="face" alt=""><img class="lip" alt=""><img class="lip" alt=""><div class="tx"><b></b><span></span></div></div><div class="arc"></div><div class="plate"><em></em><b></b></div></div>',
    );
    add(
      '<div id="intro" class="hide"><div class="vig"></div><div class="e"></div><div class="v"></div><div class="n"></div><div class="l"></div></div>',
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
    press('mocha', () => this.onTip());
    const quest = (k: string, f: () => void) =>
      this.el.quest.querySelector(k)!.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        f();
      });
    quest('.tale', () => this.onTale());
    quest('.run', () => this.onAsk());
    quest('.fold', () => {
      audio.sfx('ui');
      this.onFold(this.el.quest.classList.toggle('shut'));
    });
    press('grab', () => this.onGrab());
    press('pause', () => this.onPause());
    press('skip', () => this.onSkip());
    const dock = (e: PointerEvent) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      e.stopPropagation();
      e.preventDefault();
      if (k) this.onDock(k as DockKey);
    };
    this.el.dock.addEventListener('pointerdown', dock);
    this.el.rail.addEventListener('pointerdown', dock);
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

  /** 確認用の表示で、次の武器へ */ onSwap = () => {};
  /** 確認用の表示。false で消す */
  probe(v: false | { weapon: string; clip: string; fix: boolean; clamp: boolean; line: string }) {
    if (!v && !this.el.probe) return;
    if (!this.el.probe) {
      this.el.probe = document.createElement('div');
      this.el.probe.id = 'probe';
      this.root.append(this.el.probe);
      this.el.probe.addEventListener('pointerdown', (e) => {
        const k = (e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p;
        e.stopPropagation();
        if (k === 'swap') this.onSwap();
        if (k === 'fix') CHECK.now = CHECK.now === 'raw' ? 'off' : 'raw';
        if (k === 'clamp') CHECK.clamp = !CHECK.clamp;
      });
    }
    this.el.probe.classList.toggle('hide', !v);
    if (!v) return;
    this.set('probe', [v.weapon, v.clip, v.fix, v.clamp].join(), () => {
      const sw = (k: string, t: string, on: boolean) =>
        `<button data-p="${k}" class="${on ? 'on' : ''}">${t} ${on ? 'ON' : 'OFF'}</button>`;
      this.el.probe.innerHTML = `<p>武器 ${v.weapon}</p><p>動き ${v.clip}</p><p class="line"></p><div><button data-p="swap">次の武器</button>${sw('fix', '補正', v.fix)}${sw('clamp', '姿勢の上限', v.clamp)}</div>`;
    });
    this.set('probeLine', v.line + v.clip, () => (this.el.probe.querySelector('.line')!.textContent = v.line));
  }

  // --- 戦闘中の表示 ---
  hud(on: boolean) {
    this.hudOn = on;
    this.show('hud', on);
    this.show('pause', on);
    this.show('dock', on);
    this.show('rail', on);
    if (!on) {
      this.show('stick', false);
      this.el.chain.innerHTML = '';
      this.show('combo', false);
      this.quest(null);
      this.way(null);
      this.tag(null);
      this.bubble(null);
      this.action(null);
    }
  }
  /** fury はリミットの数、mark は最終奥義が使える量の目印の位置（0〜1、0 なら出さない）、solo は最終奥義に要る量 */
  bars(
    hp: number,
    fury: number,
    full: number,
    mark: number,
    solo: number,
    clock: number,
    floor: string,
    start: number,
  ) {
    const h = Math.round(hp * 200) / 200,
      t = clockText(clock);
    this.set('hp', h, () => {
      this.el.hud.querySelectorAll<HTMLElement>('.hp i').forEach((i) => {
        i.style.transform = `scaleX(${h})`;
      });
      this.el.hud.querySelector('.hp')!.classList.toggle('low', h < 0.3);
    });
    this.set('fury', `${fury}/${full}`, () => {
      const b = this.el.hud.querySelector<HTMLElement>('.fury')!;
      b.classList.toggle('full', fury >= solo);
      (b.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, fury / full)})`;
      this.el.hud.querySelector('.rage')!.textContent = `${fury}`;
    });
    this.set('two', mark, () => {
      const b = this.el.hud.querySelector<HTMLElement>('.fury')!;
      b.classList.toggle('two', mark > 0);
      b.style.setProperty('--mark', `${mark * 100}%`);
    });
    this.set('clock', `${t}${floor}`, () => {
      const c = this.el.hud.querySelector('#clock')!;
      c.querySelector('span')!.textContent = t;
      c.querySelector('small')!.textContent = floor;
      c.classList.toggle('late', start > 0 && clock >= start);
      c.classList.toggle('hurry', start > 0 && clock < start && clock > start - 4);
    });
  }
  /** 1秒に描いた枚数。null で消す */
  fps(text: string | null) {
    this.set('fps', text ?? '', () => {
      this.el.fps.textContent = text ?? '';
    });
  }
  status(l: Life) {
    const d = dateOf(l.day);
    this.set('life', `${l.day}/${l.pay}/${l.rating}/${l.debt}/${l.web.length}/${l.tired}/${l.money}/${l.gear}`, () => {
      this.el.rail.querySelector('[data-k=brew]')!.classList.toggle('lit', canBrew(l));
      const e = this.el.hud.querySelector('#life')!;
      e.querySelector('b')!.textContent = d.text;
      const m = e.querySelector('span')!;
      m.textContent = `所持金 ${yen(l.money)}`;
      e.querySelector('.pay')!.textContent = `月給 ${yen(l.pay)}`;
      const o = e.querySelector('.owe')!;
      o.textContent = `借金 ${yen(l.debt)}`;
      o.classList.toggle('hide', !l.debt);
      e.querySelector('em')!.textContent = `評価 ${l.rating}`;
      // 能力に響くほど疲れているときだけ出す
      const i = e.querySelector('i')!;
      i.textContent = `疲労 ${l.tired}%`;
      i.classList.toggle('hide', l.tired <= FATIGUE.free);
    });
  }
  /** 仕事の成果の札。上司のひと言を読んでいる間、出したままにする。null で片づける */
  verdict(v: Verdict | null) {
    this.el.report.parentElement!.querySelector('#verdict')?.remove();
    if (!v) return;
    const e = document.createElement('div');
    e.id = 'verdict';
    e.className = v.good ? 'good' : 'bad';
    e.innerHTML = verdictHtml(v);
    this.el.report.after(e);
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
  combo(n: number) {
    this.show('combo', n >= 2 && this.hudOn);
    if (n < 2) return;
    const c = this.el.combo;
    c.innerHTML = `${n}<small>連勤</small>`;
    c.animate([{ transform: 'skewX(-8deg) scale(1.5)' }, { transform: 'skewX(-8deg) scale(1)' }], { duration: 130 });
  }
  /** 左の移動スティック */
  stick(st: Stick) {
    this.show('stick', st.active);
    if (!st.active) return;
    this.el.stick.classList.toggle('deep', st.value.dash);
    this.el.stick.style.transform = `translate(${st.ox}px, ${st.oy}px)`;
    (this.el.stick.firstElementChild as HTMLElement).style.transform =
      `translate(${st.x - st.ox}px, ${st.y - st.oy}px)`;
  }
  /** 出した技の名前 */
  chain(name: string, first: boolean) {
    const c = this.el.chain,
      n = first ? 1 : Number(c.dataset.n ?? 0) + 1;
    c.dataset.n = String(n);
    c.innerHTML = '';
    const e = document.createElement('span');
    e.innerHTML = `<i>${n}</i><b>${name}</b>`;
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
  action(ctx: { icon: string; label: string } | null) {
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
    this.unsure();
    window.clearInterval(this.typing);
    e.classList.toggle('hide', !s);
    if (!s) return;
    this.tag(null);
    this.talkBorn = performance.now();
    e.querySelector('.panel')!.classList.toggle('me', me && s.k === 'say');
    const tx = e.querySelector<HTMLElement>('.tx')!,
      op = e.querySelector<HTMLElement>('.op')!;
    putName(e.querySelector('.nm')!, s.who === WORLD.hero ? this.hero : s.who);
    op.innerHTML = '';
    e.classList.toggle('ask', s.k === 'ask');
    e.classList.remove('full');
    if (s.k === 'ask') {
      tx.textContent = s.text;
      s.options.forEach((t, i) => {
        const b = document.createElement('button');
        b.className = 'btn';
        b.dataset.c = String(i);
        if (i === s.hit) b.dataset.hit = '';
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
  /** 手を出す前の念押し。1回目は文字を変えて待ち、間を置いた2回目で true */
  private asked: { e: HTMLElement; was: string; at: number; off: number } | null = null;
  protected sure(e: HTMLElement): boolean {
    const q = this.asked,
      ms = performance.now();
    if (q?.e === e) {
      if (ms - q.at < INPUT.sureMs[0]) return false;
      this.unsure();
      return true;
    }
    this.unsure();
    const t = e.querySelector('b') ?? e;
    this.asked = { e, was: t.textContent!, at: ms, off: window.setTimeout(() => this.unsure(), INPUT.sureMs[1]) };
    t.textContent = t === e ? `もう一度で「${t.textContent}」` : 'もう一度';
    e.classList.add('sure');
    audio.sfx('warn');
    return false;
  }
  protected unsure() {
    const q = this.asked;
    if (!q) return;
    this.asked = null;
    window.clearTimeout(q.off);
    (q.e.querySelector('b') ?? q.e).textContent = q.was;
    q.e.classList.remove('sure');
  }
  protected tapTalk(opt: HTMLElement | null) {
    const s = this.talkStep;
    if (!s || performance.now() - this.talkBorn < (s.k === 'ask' ? 260 : 90)) return;
    if (s.k === 'ask') {
      if (opt && (opt.dataset.hit === undefined || this.sure(opt))) this.onTalk(Number(opt.dataset.c));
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
  /** 行き先の帯 q と、その上に別枠で出す本筋の帯 tale */
  quest(
    q: { title: string; goal: string; auto?: boolean } | null,
    tale: { title: string; goal: string; lit: boolean } | null = null,
  ) {
    this.show('quest', !!q);
    if (!q) return;
    this.set('tale', tale ? tale.title + tale.goal + tale.lit : '', () => {
      const e = this.el.quest.querySelector<HTMLElement>('.tale')!;
      e.classList.toggle('hide', !tale);
      this.el.quest.classList.toggle('lit', !!tale?.lit);
      if (!tale) return;
      e.querySelector('b')!.textContent = tale.title;
      e.querySelector('span')!.textContent = tale.goal;
      if (!tale.lit) return;
      audio.sfx('pickup');
      e.animate([{ scale: 0.8, opacity: 0 }, { scale: 1.06, opacity: 1, offset: 0.6 }, { scale: 1 }], {
        duration: 420,
        easing: 'ease-out',
      });
    });
    this.set('questAuto', String(!!q.auto), () => {
      const e = this.el.quest;
      e.classList.toggle('auto', !!q.auto);
      e.querySelector('small')!.textContent = q.auto ? '移動中' : '自動移動';
    });
    this.set('questText', q.title + q.goal, () => {
      const e = this.el.quest.querySelector<HTMLElement>('.lead')!;
      e.querySelector('b')!.textContent = q.title;
      e.querySelector('span')!.textContent = q.goal;
      e.animate(
        [
          { transform: `translateX(${this.root.classList.contains('left') ? -24 : 24}px)`, opacity: 0 },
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
      cx = Math.max(0.08, Math.min(0.92, x)),
      // 上のボタンと、下の案内の帯の間
      cy = Math.max(0.58, Math.min(0.64, y));
    e.classList.toggle('in', inside);
    e.style.transform = `translate(${(inside ? x : cx) * W}px, ${(inside ? y : cy) * H}px)`;
    if (!inside)
      (e.firstElementChild as HTMLElement).style.transform =
        `rotate(${Math.atan2((y - cy) * H, (x - cx) * W || 0.001)}rad)`;
    this.set('wayD', Math.round(p.dist), () => {
      e.querySelector('span')!.textContent = `${Math.round(p.dist)}m`;
    });
  }
  /** もちゃの吹き出し。頭の上に出し、画面の外にいるときは左の端に置く */
  bubble(p: { text: string; x: number; y: number; behind: boolean; low: number } | null) {
    this.show('mocha', !!p);
    if (!p) return;
    const e = this.el.mocha,
      W = this.root.clientWidth,
      H = this.root.clientHeight;
    this.set('mochaText', p.text, () => {
      e.querySelector('span')!.textContent = p.text;
      e.animate([{ scale: 0.7, opacity: 0 }, { scale: 1.04, opacity: 1, offset: 0.7 }, { scale: 1 }], {
        duration: 260,
        easing: 'ease-out',
      });
    });
    const w = e.offsetWidth,
      h = e.offsetHeight,
      away = p.behind || p.x < 0.02 || p.x > 0.98 || p.y > 1.05,
      top = H * 0.2,
      x = away ? 12 : Math.max(10, Math.min(W - w - 10, p.x * W - w * 0.4)),
      y = away ? H * 0.42 - h : Math.max(top, Math.min(H * p.low - h, p.y * H - h - 14));
    // しっぽは、体が見えていて、吹き出しがその真上にあるときだけ
    e.classList.toggle('far', away || p.y * H < y + h);
    e.style.setProperty('--tail', `${Math.max(18, Math.min(w - 30, p.x * W - x - 8))}px`);
    e.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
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
      { duration: say ? 1500 : cls === 'heal' ? 1250 : 760, easing: 'ease-out' },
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
  tutorial(step: keyof typeof TEXT.tutorial | null, n = 0) {
    this.show('tut', !!step);
    this.show('skip', !!step && step !== 'done');
    if (!step) return;
    this.toast('', 0.01);
    this.el.skip.textContent = '練習をスキップ';
    this.el.tut.querySelector('b')!.textContent = TEXT.tutorial[step];
    this.el.tut.querySelector('em')!.textContent = step === 'done' ? '' : `練習 ${n}/3　時計は止まっています`;
  }
  /** 初戦の手ほどき。null で消す */
  protected lesson(step: Lesson | null) {
    this.show('tut', !!step);
    this.show('skip', !!step);
    this.el.tut.classList.toggle('lesson', !!step);
    if (!step) {
      window.clearTimeout(this.readT);
      return;
    }
    const [say, note] = TEXT.lesson[step],
      n = { attack: 1, brace: 1, guard: 2, hold: 2, tech: 3, special: 4 }[step];
    this.toast('', 0.01);
    this.el.tut.querySelector('b')!.textContent = say;
    this.el.tut.querySelector('em')!.textContent = note;
    const who = this.el.tut.querySelector<HTMLElement>('.who')!;
    who.querySelector('img')!.src = this.catFace;
    who.querySelector('span')!.textContent = `${this.catName}　${n}/4`;
    this.el.skip.textContent = '手ほどきをとばす';
    // 読む間だけ真ん中に出し、触れるか、読み終わるころに消える
    const t = this.el.tut;
    t.classList.remove('read');
    window.clearTimeout(this.readT);
    const sec = this.onTell(step);
    this.readT = window.setTimeout(
      () => this.told(),
      // 声が鳴れば、言い終わるまで。鳴らなければ、読む時間だけ待つ
      sec ? sec * 1000 + 350 : 1600 + (say.length + note.length) * 95,
    );
  }
  private readT = 0;
  /** 手ほどきを声で言う。声の長さ（秒）を返す。鳴らなければ 0 */ onTell: (step: Lesson) => number = () => 0;
  /** 手ほどきを読み終えた。止めていた戦いを進める */ onTold: () => void = () => {};
  private told() {
    window.clearTimeout(this.readT);
    if (this.el.tut.classList.contains('read')) return;
    this.el.tut.classList.add('read');
    this.onTold();
  }
  /** 詠唱と決め台詞の字幕。詠唱は1文字ずつ浮かび、決め台詞は一度に大きく出る */
  verse(text: string, hit: boolean) {
    const e = this.el.verse,
      n = text.length,
      ms = hit ? 1500 : 1100;
    // 全角の空きは、行の切れ目
    e.innerHTML = [...text].map((t) => (t === '　' ? '<br>' : `<i>${t}</i>`)).join('');
    e.classList.toggle('hit', hit);
    e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], { duration: ms, fill: 'both' });
    [...e.children].forEach((c, i) =>
      c.animate(
        hit
          ? [
              { opacity: 0, transform: 'scale(1.7)' },
              { opacity: 1, transform: 'none' },
            ]
          : [
              { opacity: 0, transform: 'translateY(6px)' },
              { opacity: 1, transform: 'none' },
            ],
        { duration: hit ? 130 : 180, delay: hit ? 0 : (i / n) * 520, fill: 'both' },
      ),
    );
  }
  /** 勝った後の決め台詞。顔の横に、縦書きで残す。null で消す */
  boast(text: string | null) {
    const e = this.el.boast;
    // 読点と句点で行を替え、2行目からは少し下げる。2文字だけの行は、次の行につなぐ
    e.innerHTML = (text ?? '')
      .replace(/([、。]..)、/g, '$1')
      .split(/[、。]/)
      .filter(Boolean)
      .map((q) => `<p>${[...q].map((t) => `<i>${t}</i>`).join('')}</p>`)
      .join('');
    [...e.querySelectorAll('i')].forEach((c, i) =>
      c.animate(
        [
          { opacity: 0, transform: 'translateX(10px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 220, delay: 120 + i * 45, fill: 'backwards', easing: 'ease-out' },
      ),
    );
  }
  /** 技名を、画面の上に大きく太く出す */
  headline(name: string, sec: number) {
    const e = this.el.headline;
    e.style.setProperty('--n', String([...name].length));
    e.innerHTML = [...name].map((c) => `<i>${c}</i>`).join('');
    e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: sec * 1000, fill: 'both' });
    [...e.children].forEach((c, i) =>
      c.animate(
        [
          { opacity: 0, transform: 'scale(2.2)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 150, delay: i * 70, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'both' },
      ),
    );
  }
  /** 帯をすぐに消す */
  cutOff() {
    const c = this.el.cut;
    for (const a of c.getAnimations({ subtree: true })) a.cancel();
    c.classList.add('hide');
  }
  /** 最後の一撃の前の帯。顔を大きく写し、決め台詞を画面いっぱいに叩きつける */
  finale(text: string, face: string, long: number, grand: boolean, foe = '') {
    const c = this.el.cut,
      q = <T extends HTMLElement>(k: string) => c.querySelector<T>(k)!,
      L = [...text];
    this.cutOff();
    c.classList.add('grand', 'finale');
    c.classList.toggle('menacing', !!foe);
    c.style.setProperty('--foe', foe);
    c.classList.toggle('last', grand);
    q('.arc').innerHTML = sparks();
    q('.plate em').textContent = q('span').textContent = q('.band b').innerHTML = '';
    // 長い言葉は、読点や「！」の切れ目で行を分ける
    const rows =
      L.length > 7 ? (text.match(/[^、！。　]+[、！。　]*/g) ?? [text]).map((t) => t.replace(/[、。　]$/, '')) : [text];
    c.style.setProperty('--n', String(Math.max(4, ...rows.map((t) => [...t].length))));
    let n = 0;
    q('.plate b').innerHTML = rows
      .map((r) => `<s>${[...r].map((t) => `<i style="--i:${n++}">${t}</i>`).join('')}</s>`)
      .join('');
    this.portrait(face, !!foe);
    c.classList.remove('hide');
    c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.94 }, { opacity: 0 }], {
      duration: long,
      fill: 'both',
    }).onfinish = () => c.classList.add('hide');
    q('.band').animate(
      [
        { clipPath: 'polygon(0 50%, 100% 44%, 100% 46%, 0 52%)' },
        { clipPath: 'polygon(0 9%, 100% 0, 100% 91%, 0 100%)', offset: 0.1 },
        { clipPath: 'polygon(0 9%, 100% 0, 100% 91%, 0 100%)' },
      ],
      { duration: long, fill: 'both' },
    );
    for (const im of c.querySelectorAll('img'))
      im.animate(
        [
          { transform: 'translateX(-30%) scale(1.5)' },
          { transform: 'none', offset: 0.13 },
          { transform: 'translateX(1.5%) scale(1.07)' },
        ],
        { duration: long, fill: 'both' },
      );
    // 1文字ずつ、奥から叩きつける
    const each = Math.min(48, (long * 0.42) / n);
    for (const e of q('.plate').querySelectorAll<HTMLElement>('i'))
      e.animate(
        [
          { transform: 'scale(4.2) rotate(-14deg)', opacity: 0 },
          { transform: 'scale(0.92)', opacity: 1, offset: 0.7 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 170, delay: 90 + Number(e.style.getPropertyValue('--i')) * each, fill: 'both' },
      );
  }
  private speaks = false;
  /** 顔の絵を替える。口を動かせるのは、主人公の技の顔だけ */
  private portrait(face: string, foe: boolean) {
    this.el.cut.querySelector<HTMLImageElement>('.face')!.src = face;
    this.speaks = !foe;
    this.mouth(0);
  }
  /** 口を動かさない顔にする */
  mute() {
    this.speaks = false;
    this.mouth(0);
  }
  /** 技の顔に重ねる、半開きと全開の口 */
  lips(src: string[]) {
    this.el.cut.querySelectorAll<HTMLImageElement>('.lip').forEach((im, i) => {
      if (src[i]) im.src = src[i];
      else im.removeAttribute('src');
    });
  }
  /** 声の大きさ（0〜1）に合わせて、口を開け閉めする */
  mouth(level: number) {
    const k = !this.speaks || level < 0.14 ? 0 : level < 0.45 ? 1 : 2;
    this.set('mouth', k, () =>
      this.el.cut
        .querySelectorAll<HTMLElement>('.lip')
        .forEach((im, i) => (im.style.opacity = i + 1 === k ? '1' : '0')),
    );
  }
  /** 顔の帯。rank（奥義・最終奥義）を渡すと、帯のふちに電撃を走らせ、技名は下の帯に大きく出す */
  cutin(title: string, line: string, face: string, long = 1150, rank = '', foe = '') {
    const c = this.el.cut,
      q = <T extends HTMLElement>(k: string) => c.querySelector<T>(k)!;
    // 技名は「・」で2行に分け、顔のない右側に置く
    const parts = rank ? [title] : title.split('・');
    let n = 0;
    c.classList.remove('finale', 'last');
    c.classList.toggle('grand', !!rank);
    c.classList.toggle('menacing', !!foe);
    c.style.setProperty('--foe', foe);
    q('.arc').innerHTML = rank ? sparks() : '';
    q('.plate em').textContent = rank;
    c.style.setProperty('--n', String(Math.max(4, ...parts.map((t) => [...t].length))));
    this.portrait(face, !!foe);
    q('.band b').innerHTML = q('.plate b').innerHTML = '';
    q(rank ? '.plate b' : '.band b').innerHTML = parts
      .map((q) => `<s>${[...q].map((t) => `<i style="--i:${n++}">${t}</i>`).join('')}</s>`)
      .join('');
    // 技名を名乗るだけの一言は、下の大きな技名と重ねて出さない
    q('span').textContent = line === title || (rank && line.includes(title)) ? '' : line;
    c.classList.remove('hide');
    const o = { duration: long, easing: 'cubic-bezier(.15,.9,.25,1)', fill: 'both' as const };
    c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], {
      duration: long,
      fill: 'both',
    }).onfinish = () => c.classList.add('hide');
    q('.band').animate(
      [
        { clipPath: 'polygon(0 50%, 100% 50%, 100% 50%, 0 50%)' },
        { clipPath: 'polygon(0 9%, 100% 0, 100% 91%, 0 100%)', offset: 0.14 },
        { clipPath: 'polygon(0 9%, 100% 0, 100% 91%, 0 100%)', offset: 0.84 },
        { clipPath: 'polygon(0 50%, 100% 50%, 100% 50%, 0 50%)' },
      ],
      { ...o, easing: 'linear' },
    );
    for (const im of c.querySelectorAll('img'))
      im.animate(
        [
          { transform: 'translateX(50%) scale(1.2)' },
          { transform: 'translateX(2%) scale(1.05)', offset: 0.16 },
          { transform: 'translateX(-1%) scale(1)', offset: 0.86 },
          { transform: 'translateX(-70%)' },
        ],
        { ...o, easing: 'linear' },
      );
    q('.tx').animate(
      [
        { transform: 'translateX(-30%)', opacity: 0 },
        { transform: 'none', opacity: 1, offset: 0.28 },
        { transform: 'translateX(2%)', opacity: 1 },
      ],
      o,
    );
    if (rank)
      q('.plate').animate(
        [
          { transform: 'translateX(110%)' },
          { transform: 'translateX(1.5%)', offset: 0.14 },
          { transform: 'translateX(-1.5%)', offset: 0.88 },
          { transform: 'translateX(-110%)' },
        ],
        { ...o, easing: 'linear' },
      );
    for (const e of c.querySelectorAll<HTMLElement>('b i'))
      e.animate(
        [
          { transform: 'scale(3.4) rotate(-12deg)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: 150,
          delay: 130 + Number(e.style.getPropertyValue('--i')) * 38,
          easing: 'cubic-bezier(.2,1.5,.4,1)',
          fill: 'both',
        },
      );
  }

  // --- 登場・撃破・とどめ ---
  /** 名のある相手の登場。異名を縦に、名前と開口一番を下に出す。foe はその相手の色 */
  entrance(b: Bill, name: string, lv: number, foe: string) {
    const e = this.el.intro,
      q = (s: string) => e.querySelector<HTMLElement>(s)!;
    e.classList.remove('hide');
    e.style.setProperty('--foe', foe);
    q('.v').innerHTML = [...b.title].map((c) => `<span>${c}</span>`).join('');
    q('.e').textContent = `${b.en}　Lv.${lv}`;
    putName(q('.n'), name);
    q('.l').textContent = `「${b.line}」`;
    [...q('.v').children].forEach((c, i) =>
      c.animate(
        [
          { opacity: 0, transform: 'scale(2.8)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 150, delay: 120 + i * 45, fill: 'both', easing: 'cubic-bezier(.2,1.4,.4,1)' },
      ),
    );
    const slide = (s: string, x: string, delay: number) =>
      q(s).animate(
        [
          { opacity: 0, transform: `translateX(${x})` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 200, delay, fill: 'both', easing: 'ease-out' },
      );
    slide('.e', '-40px', 200);
    slide('.n', '-60px', 380);
    slide('.l', '40px', 620);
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
  mirror(on: boolean, shut = false) {
    this.root.classList.toggle('left', on);
    this.el.quest.classList.toggle('shut', shut);
  }
  /** 奥義の間は、操作の表示を隠して上下に帯を出す */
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
