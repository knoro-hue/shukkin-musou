import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { INPUT } from '../config/tuning';
import { WORLD } from '../config/world';
import type { CameraRig } from '../render/camera';
import { brushLetter } from '../render/textures';
import { audio } from '../audio/audio';
import type { RunStats, Settings } from '../save/save';
import { DEBT, lessonFee, SHOP, SKILL_MAX, SKILLS, type SkillId } from '../config/grow';
import { HERO_IDS, HEROES, type HeroId } from '../config/heroes';
import { comboList, STYLES, type Key, type StyleId } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import type { Pad } from '../input/input';
import type { Stick } from '../input/stick';
import type { Screen } from './screen';
import { glyph } from './glyphs';
import type { Element as Hue } from '../config/look';
import { FOCUS, LIFE } from '../config/life';
import { REST_IDS, restNeed, RESTS, type RestId } from '../config/rest';
import { dateOf, isHoliday, signed, titleOf, yen, type Focus, type Life, type LogRow } from '../life/life';
import type { Step } from '../story/types';

/** 状況で変わるボタンの絵 */
const ICONS: Record<string, string> = {
  grab: '<path d="M8 15V7a2 2 0 0 1 4 0v5V4a2 2 0 0 1 4 0v8V5a2 2 0 0 1 4 0v8V8a2 2 0 0 1 4 0v10c0 6-3 10-9 10-5 0-7-3-9-7l-3-6c-1-2 2-4 4-1z"/>',
  pickup: '<path d="M16 4v14m-6-6 6 7 6-7" fill="none" stroke-width="4" stroke="currentColor"/><path d="M5 22h22v5H5z"/>',
  talk: '<path d="M4 5h24v16H15l-7 7v-7H4z"/><path d="M9 11h14M9 15.5h9" stroke="var(--cut)" stroke-width="2.4"/>',
  look: '<circle cx="13" cy="13" r="8" fill="none" stroke-width="4" stroke="currentColor"/><path d="m19 19 8 8" stroke-width="5" stroke="currentColor"/>',
};
export const clockText = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const secText = (s: number) => (s < 60 ? `${s.toFixed(1)}秒` : `${Math.floor(s / 60)}分${String(Math.floor(s % 60)).padStart(2, '0')}秒`);

export interface MenuActions {
  /** 主人公選びへ / 選んで始める / 武器を持ち替える */ start(): void; go(h: HeroId): void; carry(id: GearId): void; resume(): void; retry(): void; title(): void; continueRun(): void; practice(): void; settings(s: Settings): void; /** 翌朝へ。near は会社の近くから */ nextDay(near: boolean): void;
}
/** 帰宅後にできること。できなければ false */
export interface NightActions { train(k: SkillId): boolean; buy(id: GearId, price: number): boolean; repay(): boolean }
interface Sheet { el: HTMLElement; back?: () => void }

/** 画面表示の全て（DOM）。ゲーム側の状態は持たない */
export class Ui {
  readonly layer: HTMLElement; readonly pauseBtn: HTMLButtonElement;
  private el: Record<string, HTMLElement> = {};
  private pops: HTMLElement[] = []; private popI = 0; private arrows: HTMLElement[] = [];
  private toastT = 0; private cache = new Map<string, string | number | boolean>();
  private sheet: Sheet | null = null; private hudOn = false;
  portraits: () => Record<BossId | HeroId, string> = () => ({}) as Record<BossId | HeroId, string>;
  /** 選んだ主人公の名前 */ hero = '';
  /** 会話を進める。選択肢では選んだ番号 */
  onTalk: (choice: number) => void = () => {};
  today: () => { life: Life; goal: string } = () => { throw new Error('未設定'); };
  private typing = 0; private talkStep: Step | null = null; private talkBorn = 0;
  onSpecial = () => {}; onGrab = () => {}; onSkip = () => {}; onPause = () => {};
  onPad: (b: Pad, finger: number, at: number) => void = () => {};

  constructor(readonly root: HTMLElement, private cam: CameraRig, private screen: Screen) {
    const mk = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
    const add = (html: string) => { const e = mk(html); root.append(e); if (e.id) this.el[e.id] = e; return e; };
    add('<div id="lines"></div>'); add('<div id="flash"></div>');
    this.layer = add('<div id="layer"></div>');
    add(`<div id="hud" class="hide"><div class="lab">体力</div><div class="bar hp"><i class="lag"></i><i class="main"></i></div><div class="lab">やる気</div><div class="bar gauge"><i class="main"></i></div><div id="clock"><span></span><small></small></div><div id="life"><b></b><span></span><em></em></div></div>`);
    add('<div id="focus" class="hide"><div class="ti"></div><div class="track"><u></u><s></s><i></i></div><div class="msg"></div></div>'); add('<div id="report"></div>');
    add('<div id="boss" class="hide"><div class="nm"></div><div class="bar"><i class="lag"></i><i class="main"></i></div></div>');
    add('<div id="combo" class="hide"></div>'); add('<div id="toast"></div>'); add(`<div id="saved">● ${TEXT.checkpoint}</div>`);
    for (let i = 0; i < 26; i++) this.pops.push(add('<div class="pop"></div>'));
    for (let i = 0; i < 5; i++) this.arrows.push(add('<div class="arrow hide"></div>'));
    add('<div id="quest" class="hide"><b></b><span></span></div>'); add('<div id="way" class="hide"><i></i><span></span></div>'); add('<div id="tag" class="hide"></div>'); add('<div id="got"></div>');
    add('<div id="talk" class="hide"><div class="panel"><div class="nm"></div><div class="tx"></div><div class="op"></div><div class="nx">▼</div></div></div>');
    add('<div id="tut" class="hide"><b></b><em></em></div>'); add('<div id="hand" class="hide"></div>'); add('<div id="stick" class="hide"><i></i></div>'); add('<div id="chain"></div>');
    const PADS: [Pad, string][] = [['light', '弱'], ['heavy', '強'], ['skill', '技'], ['dodge', '回避']];
    for (const [k, t] of PADS) { const b = add(`<button id="p-${k}" class="act pad hide" aria-label="${t}"><i class="ic"></i><b>${t}</b><span></span></button>`); b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.pointerType === 'mouse' && e.button !== 0) return; b.classList.add('on'); this.onPad(k, e.pointerId, e.timeStamp); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) b.addEventListener(n, () => b.classList.remove('on')); }
    add('<button id="special" class="act hide" aria-label="必殺"><i class="ic"></i><b>必殺</b></button>');
    add('<button id="grab" class="act hide" aria-label="つかむ"><i class="ic"><svg viewBox="0 0 32 32" fill="currentColor"></svg></i><b></b></button>');
    this.pauseBtn = add('<button id="pause" class="hide" aria-label="一時停止">❚❚</button>') as HTMLButtonElement;
    add('<button id="skip" class="hide">練習をスキップ</button>');
    add('<div id="cut" class="hide"><div class="band"><u></u><img alt=""><div class="tx"><b></b><span></span></div></div></div>');
    add('<div id="intro" class="hide"><div class="vig"></div><div class="e"></div><div class="v"></div><div class="l"></div></div>');
    add('<div id="reveal" class="hide"><div class="p"><div class="t"></div><div class="n"></div><div class="q"></div></div></div>');
    add(`<div id="fin" class="hide"><div class="st">承認</div><div class="bar"><i class="main"></i></div><div class="msg">${TEXT.finisher}</div></div>`);
    add('<div id="lift"><i></i><i></i><div></div></div>'); add('<div id="fade"><b></b></div>');
    const press = (id: string, f: () => void) => this.el[id].addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); f(); });
    press('special', () => this.onSpecial()); press('grab', () => this.onGrab()); press('pause', () => this.onPause()); press('skip', () => this.onSkip());
    let held: { id: number; opt: HTMLElement | null } | null = null; const optAt = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#talk [data-c]') ?? null);
    this.el.talk.addEventListener('pointerdown', (e) => { if (e.isPrimary) held = { id: e.pointerId, opt: optAt(e) }; });
    this.el.talk.addEventListener('pointerup', (e) => { const h = held; if (!h || h.id !== e.pointerId) return; held = null; const o = optAt(e); if (o === h.opt) this.tapTalk(o); });
    window.addEventListener('keydown', (e) => { if (!this.talkStep || e.repeat || this.menuOpen) return; const n = Number(e.key) - 1, ops = this.el.talk.querySelectorAll<HTMLElement>('[data-c]'); if (ops[n]) this.tapTalk(ops[n]); else if ([' ', 'Enter', 'j', 'e'].includes(e.key)) { e.preventDefault(); this.tapTalk(null); } });
  }

  private set(key: string, v: string | number | boolean, f: () => void) { if (this.cache.get(key) !== v) { this.cache.set(key, v); f(); } }
  private show(id: string, on: boolean) { this.set(`show-${id}`, on, () => this.el[id].classList.toggle('hide', !on)); }

  // --- 戦闘中の表示 ---
  hud(on: boolean) { this.hudOn = on; this.show('hud', on); this.show('pause', on); for (const k of ['light', 'heavy', 'skill', 'dodge']) this.show(`p-${k}`, on); if (!on) { this.show('stick', false); this.el.chain.innerHTML = ''; this.show('boss', false); this.show('combo', false); this.quest(null); this.way(null); this.tag(null); this.action(false, null); this.arrow([]); } }
  bars(hp: number, gauge: number, clock: number, floor: string, start: number) {
    const h = Math.round(hp * 200) / 200, g = Math.round(gauge * 100) / 100, t = clockText(clock);
    this.set('hp', h, () => { this.el.hud.querySelectorAll<HTMLElement>('.hp i').forEach((i) => { i.style.transform = `scaleX(${h})`; }); this.el.hud.querySelector('.hp')!.classList.toggle('low', h < 0.3); });
    this.set('gauge', g, () => { const b = this.el.hud.querySelector<HTMLElement>('.gauge')!; b.classList.toggle('full', g >= 1); (b.firstElementChild as HTMLElement).style.transform = `scaleX(${g})`; });
    this.set('clock', `${t}${floor}`, () => { const c = this.el.hud.querySelector('#clock')!; c.querySelector('span')!.textContent = t; c.querySelector('small')!.textContent = floor; c.classList.toggle('late', start > 0 && clock >= start); c.classList.toggle('hurry', start > 0 && clock < start && clock > start - 4); });
  }
  status(l: Life) {
    const d = dateOf(l.day); this.set('life', `${l.day}/${l.pay}/${l.rating}/${l.debt}`, () => { const e = this.el.hud.querySelector('#life')!; e.querySelector('b')!.textContent = d.text; const m = e.querySelector('span')!; m.textContent = l.debt ? `借金 ${yen(l.debt)}` : `月給 ${yen(l.pay)}`; m.classList.toggle('owe', l.debt > 0); e.querySelector('em')!.textContent = `評価 ${l.rating}`; });
  }
  /** 給料と評価の増減 */
  report(r: LogRow) {
    const e = document.createElement('div'), bad = r.pay < 0 || r.rating < 0, cell = (n: number, t: string) => (n ? `<span class="${n < 0 ? 'down' : 'up'}">${t}</span>` : ''); e.className = bad ? 'bad' : r.pay > 0 || r.rating > 0 ? 'good' : '';
    e.innerHTML = `<b>${r.label}</b>${r.pay || r.rating ? `<p>${cell(r.pay, `月給 ${yen(r.pay, true)}`)}${cell(r.rating, `評価 ${signed(r.rating)}`)}</p>` : ''}`; while (this.el.report.children.length > 1) this.el.report.firstChild!.remove(); this.el.report.append(e);
    e.animate([{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'none', offset: 0.07 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: 3200 }).onfinish = () => e.remove();
  }
  /** 仕事の集中ゲージ。title は始まりだけ、hit は叩いた瞬間だけ渡す */
  focus(f: Focus | null, title: string | null = null, hit: 'perfect' | 'good' | 'miss' | null = null) {
    this.show('focus', !!f); if (!f) return; const e = this.el.focus, q = (s: string) => e.querySelector<HTMLElement>(s)!;
    if (title) { q('.ti').textContent = title; q('.msg').textContent = '緑で止めろ！ 画面をタップ（3回）'; }
    q('.track i').style.left = `${f.pos * 100}%`; if (!f.done) { const u = q('.track u'), s = q('.track s'); u.style.left = `${(f.zone - f.good / 2) * 100}%`; u.style.width = `${f.good * 100}%`; s.style.left = `${(f.zone - FOCUS.perfect / 2) * 100}%`; s.style.width = `${FOCUS.perfect * 100}%`; }
    if (hit) { q('.msg').textContent = `${{ perfect: '完璧！', good: 'よし！', miss: 'ミス…' }[hit]}　${f.round}/${FOCUS.rounds}`; q('.track').animate([{ filter: 'brightness(1.8)', transform: 'scale(1.04)' }, { filter: 'none', transform: 'none' }], { duration: 160 }); }
  }
  boss(name: string | null, hp = 0) {
    this.show('boss', name !== null);
    if (name === null) return;
    const h = Math.round(hp * 300) / 300;
    this.set('bossName', name, () => { this.el.boss.querySelector('.nm')!.textContent = name; });
    this.set('bossHp', h, () => this.el.boss.querySelectorAll<HTMLElement>('i').forEach((i) => { i.style.transform = `scaleX(${h})`; }));
  }
  combo(n: number) {
    this.show('combo', n >= 2 && this.hudOn); if (n < 2) return;
    const c = this.el.combo; c.innerHTML = `${n}<small>連勤</small>`;
    c.animate([{ transform: 'rotate(-7deg) scale(1.5)' }, { transform: 'rotate(-7deg) scale(1)' }], { duration: 130 });
  }
  /** 右下のボタンと左のスティック */
  pads(style: StyleId, thing: string, skill: string, wait: number, ammo: number | null, loading: boolean, st: Stick) {
    // 持っている武器の影絵に差し替える
    this.set('style', style + thing, () => { for (const k of ['light', 'heavy', 'skill', 'dodge'] as const) this.el[`p-${k}`].querySelector('.ic')!.innerHTML = glyph(style, k, thing); this.el.special.querySelector('.ic')!.innerHTML = glyph(style, 'special', thing); });
    this.set('skill', skill, () => { this.el['p-skill'].setAttribute('aria-label', `技：${skill}`); });
    const w = Math.ceil(wait * 40) / 40; this.set('skillW', w, () => { this.el['p-skill'].style.setProperty('--cd', `${w * 360}deg`); this.el['p-skill'].classList.toggle('wait', w > 0); });
    const a = ammo === null ? '' : loading ? '装填' : `${ammo}発`; this.set('ammo', a, () => { this.el['p-light'].querySelector('span')!.textContent = a; this.el['p-light'].classList.toggle('empty', ammo === 0 || loading); });
    this.show('stick', st.active); if (st.active) { this.el.stick.style.transform = `translate(${st.ox}px, ${st.oy}px)`; (this.el.stick.firstElementChild as HTMLElement).style.transform = `translate(${st.x - st.ox}px, ${st.y - st.oy}px)`; }
  }
  /** 出した技を、押した順に並べて見せる */
  chain(name: string, k: Key, first: boolean) {
    const c = this.el.chain; if (first) c.innerHTML = ''; while (c.children.length > 5) c.firstElementChild!.remove();
    const e = document.createElement('span'); e.className = k; e.innerHTML = `<i>${{ l: '弱', h: '強', s: '技', d: '踏込', c: '溜め' }[k]}</i><b>${name}</b>`; c.append(e); e.animate([{ transform: 'translateX(18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 110 }); this.chainT = 1.6;
  }
  private chainT = 0;
  action(special: boolean, ctx: { icon: string; label: string } | null) {
    this.button('special', special);
    this.button('grab', !!ctx);
    if (ctx) this.set('ctx', ctx.icon + ctx.label, () => { this.el.grab.querySelector('svg')!.innerHTML = ICONS[ctx.icon]; this.el.grab.querySelector('b')!.textContent = ctx.label; this.el.grab.setAttribute('aria-label', ctx.label); });
  }
  /** 出た直後の一瞬は触れても下の操作領域へ通す */
  private button(id: string, on: boolean) {
    this.set(`show-${id}`, on, () => { const b = this.el[id]; b.classList.toggle('hide', !on); if (on) { b.classList.add('guard'); window.setTimeout(() => b.classList.remove('guard'), INPUT.buttonGuardMs); } });
  }
  // --- 会話とクエスト ---
  /** 台詞は1文字ずつ出し、1回目のタップで全文、2回目で次へ進む */
  talk(s: Step | null, me = false) {
    const e = this.el.talk; this.talkStep = s; window.clearInterval(this.typing); e.classList.toggle('hide', !s); if (!s) return;
    this.tag(null); this.talkBorn = performance.now(); e.querySelector('.panel')!.classList.toggle('me', me && s.k === 'say');
    const tx = e.querySelector<HTMLElement>('.tx')!, op = e.querySelector<HTMLElement>('.op')!; e.querySelector('.nm')!.textContent = s.who === WORLD.hero ? this.hero : s.who; op.innerHTML = ''; e.classList.toggle('ask', s.k === 'ask'); e.classList.remove('full');
    if (s.k === 'ask') { tx.textContent = s.text; s.options.forEach((t, i) => { const b = document.createElement('button'); b.className = 'btn'; b.dataset.c = String(i); if (t.startsWith('殴')) b.dataset.hit = ''; b.textContent = t; op.append(b); }); e.classList.add('full'); return; }
    let n = 0; tx.textContent = ''; const ch = [...s.text]; this.typing = window.setInterval(() => { n += 2; tx.textContent = ch.slice(0, n).join(''); if (n >= ch.length) { window.clearInterval(this.typing); e.classList.add('full'); } }, 40);
  }
  private tapTalk(opt: HTMLElement | null) {
    const s = this.talkStep; if (!s || performance.now() - this.talkBorn < (s.k === 'ask' ? 260 : 90)) return;
    if (s.k === 'ask') { if (opt) this.onTalk(Number(opt.dataset.c)); return; }
    if (!this.el.talk.classList.contains('full')) { window.clearInterval(this.typing); this.el.talk.querySelector('.tx')!.textContent = s.text; this.el.talk.classList.add('full'); return; }
    this.onTalk(0);
  }
  quest(q: { title: string; goal: string; main: boolean } | null) {
    this.show('quest', !!q); if (!q) return;
    this.set('questText', q.title + q.goal, () => { const e = this.el.quest; e.querySelector('b')!.textContent = q.title; e.querySelector('span')!.textContent = q.goal; e.classList.toggle('side', !q.main); e.animate([{ transform: 'translateX(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220 }); });
  }
  /** 目的地の案内。画面内なら距離、外なら端に矢印 */
  way(p: { x: number; y: number; behind: boolean; dist: number } | null) {
    this.show('way', !!p); if (!p) return;
    const e = this.el.way, W = this.root.clientWidth, H = this.root.clientHeight; let { x, y } = p; if (p.behind) { x = 1 - x; y = 0.6; if (Math.abs(x - 0.5) < 0.5) x = x < 0.5 ? -0.2 : 1.2; }
    const inside = !p.behind && x > 0.05 && x < 0.95 && y > 0.16 && y < 0.8, cx = Math.max(0.05, Math.min(0.95, x)), cy = Math.max(0.34, Math.min(0.46, y));
    e.classList.toggle('in', inside); e.style.transform = `translate(${(inside ? x : cx) * W}px, ${(inside ? y : cy) * H}px)`; if (!inside) (e.firstElementChild as HTMLElement).style.transform = `rotate(${Math.atan2((y - cy) * H, (x - cx) * W || 0.001)}rad)`;
    this.set('wayD', Math.round(p.dist), () => { e.querySelector('span')!.textContent = `${Math.round(p.dist)}m`; });
  }
  tag(p: { name: string; x: number; y: number } | null) { this.show('tag', !!p); if (!p) return; this.set('tagN', p.name, () => { this.el.tag.textContent = p.name; }); this.el.tag.style.transform = `translate(${p.x * this.root.clientWidth}px, ${Math.max(0.14, p.y) * this.root.clientHeight}px) translate(-50%, -100%)`; }
  /** 入手とクエスト完了の知らせ */
  got(text: string, cls = '') { const s = document.createElement('span'); s.className = cls; s.textContent = text; this.el.got.append(s); s.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none', offset: 0.08 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: 2800 }).onfinish = () => s.remove(); }

  popup(text: string, x: number, y: number, z: number, cls = '') {
    const p = this.cam.project(x, y, z); if (p.behind || p.x < -0.1 || p.x > 1.1 || p.y > 0.95) return;
    const e = this.pops[this.popI]; this.popI = (this.popI + 1) % this.pops.length;
    e.className = `pop ${cls}`; e.textContent = text;
    const W = this.root.clientWidth, H = this.root.clientHeight, w = e.offsetWidth;
    const px = Math.max(6, Math.min(W - w - 6, p.x * W - w / 2)), py = Math.max(H * 0.16, Math.min(H * 0.8, p.y * H)), at = (dy: number, s: number) => `translate(${px}px, ${py + dy}px) scale(${s})`;
    const say = cls === 'say' || cls === 'item';
    e.animate(say ? [{ opacity: 1, transform: at(0, 0.6) }, { opacity: 1, transform: at(-8, 1), offset: 0.1 }, { opacity: 1, transform: at(-10, 1), offset: 0.85 }, { opacity: 0, transform: at(-14, 1) }] : [{ opacity: 1, transform: at(6, 1.7) }, { opacity: 1, transform: at(-10, 1), offset: 0.18 }, { opacity: 1, transform: at(-26, 1), offset: 0.7 }, { opacity: 0, transform: at(-44, 0.9) }], { duration: say ? 1500 : 760, easing: 'ease-out' });
  }
  toast(text: string, sec = 2) { this.el.toast.innerHTML = ''; if (!text) return; const s = document.createElement('span'); s.textContent = text; this.el.toast.append(s); s.animate([{ opacity: 0, transform: 'skewX(-6deg) translateX(-30px)' }, { opacity: 1, transform: 'skewX(-6deg)' }], { duration: 120 }); this.toastT = sec; }
  saved() { this.el.saved.style.opacity = '1'; window.setTimeout(() => { this.el.saved.style.opacity = '0'; }, 1300); }
  arrow(list: { x: number; y: number }[]) {
    const W = this.root.clientWidth, H = this.root.clientHeight;
    this.arrows.forEach((a, i) => {
      const p = list[i]; a.classList.toggle('hide', !p); if (!p) return;
      const dx = p.x - 0.5, dy = p.y - 0.45, k = Math.min(0.44 / Math.max(0.001, Math.abs(dx)), 0.3 / Math.max(0.001, Math.abs(dy)));
      a.style.transform = `translate(${(0.5 + dx * k) * W}px, ${(0.45 + dy * k) * H}px) rotate(${Math.atan2(dy * H, dx * W)}rad)`;
    });
  }
  tutorial(step: keyof typeof TEXT.tutorial | null, n = 0) {
    this.show('tut', !!step); this.show('skip', !!step && step !== 'done'); this.show('hand', step === 'move');
    for (const [k, on] of [['light', step === 'attack' || step === 'chain'], ['heavy', step === 'chain'], ['dodge', step === 'dodge'], ['skill', step === 'skill']] as const) this.el[`p-${k}`].classList.toggle('hint', on);
    if (!step) return;
    this.toast('', 0.01);
    this.el.tut.querySelector('b')!.textContent = TEXT.tutorial[step]; this.el.tut.querySelector('em')!.textContent = step === 'done' ? '' : `練習 ${n}/5　時計は止まっています`;
  }
  /** 必殺技のカットイン。顔の帯が走り、技名が叩きつけられる */
  cutin(title: string, line: string, el: Hue, face: string | null) {
    const c = this.el.cut, q = <T extends HTMLElement>(k: string) => c.querySelector<T>(k)!, hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`; c.style.setProperty('--a', hex(el.a)); c.style.setProperty('--b', hex(el.b)); c.style.setProperty('--n', String(title.length)); if (face) q<HTMLImageElement>('img').src = face; c.classList.toggle('arte', !face);
    q('b').innerHTML = [...title].map((t, i) => `<i style="--i:${i}">${t}</i>`).join(''); q('span').textContent = line; c.classList.remove('hide');
    // 顔が無いときは、背後で流れる3Dの映像に技名だけを重ねる
    const wait = face ? 0 : 520, ms = face ? 1150 : 1950, o = { duration: ms, easing: 'cubic-bezier(.15,.9,.25,1)', fill: 'both' as const };
    c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: ms, fill: 'both' }).onfinish = () => c.classList.add('hide');
    if (face) q('.band').animate([{ clipPath: 'polygon(0 50%, 100% 50%, 100% 50%, 0 50%)' }, { clipPath: 'polygon(0 22%, 100% 0, 100% 78%, 0 100%)', offset: 0.14 }, { clipPath: 'polygon(0 22%, 100% 0, 100% 78%, 0 100%)', offset: 0.84 }, { clipPath: 'polygon(0 50%, 100% 50%, 100% 50%, 0 50%)' }], { ...o, easing: 'linear' });
    if (face) q('img').animate([{ transform: 'translateX(60%) scale(1.25)' }, { transform: 'translateX(3%) scale(1.06)', offset: 0.16 }, { transform: 'translateX(-3%) scale(1)', offset: 0.86 }, { transform: 'translateX(-70%)' }], { ...o, easing: 'linear' });
    q('.tx').animate([{ transform: 'translateX(-30%)', opacity: 0 }, { transform: 'none', opacity: 1, offset: face ? 0.28 : 0.2 }, { transform: 'translateX(2%)', opacity: 1 }], { ...o, duration: ms - wait, delay: wait });
    for (const e of c.querySelectorAll<HTMLElement>('b i')) e.animate([{ transform: 'scale(3.4) rotate(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 150, delay: wait + 130 + Number(e.style.getPropertyValue('--i')) * 38, easing: 'cubic-bezier(.2,1.5,.4,1)', fill: 'both' });
  }

  // --- 登場・撃破・とどめ ---
  bossIntro(id: BossId) {
    const e = this.el.intro, b = BOSSES[id]; e.classList.remove('hide'); e.querySelector('canvas')?.remove();
    const q = (s: string) => e.querySelector<HTMLElement>(s)!; q('.v').innerHTML = [...b.ability].map((c) => `<span>${c}</span>`).join(''); q('.e').textContent = b.abilityEn; q('.l').textContent = `「${b.openLine}」`;
    const cv = brushLetter(id, 480, '#ff2030'); e.append(cv);
    const o = (fill: FillMode = 'both') => ({ duration: 170, fill, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    cv.animate([{ opacity: 0, transform: 'scale(3.6) rotate(-14deg)' }, { opacity: 1, transform: 'scale(1) rotate(-5deg)' }], { ...o(), delay: 800 });
    q('.e').animate([{ opacity: 0 }, { opacity: 1 }], { ...o(), delay: 1000 });
    q('.v').animate([{ opacity: 0, transform: 'translateY(-60px)' }, { opacity: 1, transform: 'none' }], { ...o(), delay: 1250 });
    q('.l').animate([{ opacity: 0 }, { opacity: 1 }], { ...o(), delay: 1500 });
  }
  introOff() { this.el.intro.classList.add('hide'); }
  reveal(id: BossId) {
    const b = BOSSES[id], e = this.el.reveal; e.classList.remove('hide');
    e.querySelector('.t')!.textContent = `${b.callName} ── ${b.realTitle}`; e.querySelector('.n')!.textContent = b.realName; e.querySelector('.q')!.textContent = `「${b.defeat}」`;
    e.querySelector('.p')!.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }
  revealOff() { this.el.reveal.classList.add('hide'); }
  finisher(k: number | null, hit = false) {
    this.el.fin.classList.toggle('hide', k === null); if (k === null) return;
    const s = this.el.fin.querySelector<HTMLElement>('.st')!; s.style.transform = `translateY(${22 - k * 62}cqh) scale(${1.12 - k * 0.45})`;
    this.el.fin.querySelector<HTMLElement>('.bar i')!.style.transform = `scaleX(${k})`;
    if (hit) s.animate([{ filter: 'brightness(2.4)' }, { filter: 'none' }], { duration: 90 });
  }
  elevator(on: boolean, text = '', sub = '') { this.el.lift.classList.toggle('shut', on); if (on) this.el.lift.querySelector('div')!.innerHTML = `${text}<small>${sub}</small>`; }
  fade(on: boolean, text = '') { this.el.fade.style.opacity = on ? '1' : '0'; if (on) this.el.fade.firstElementChild!.textContent = text; }
  mirror(on: boolean) { this.root.classList.toggle('left', on); }
  /** 必殺技の間は、操作の表示を隠して上下に帯を出す */
  cinema(on: boolean) { this.set('cinema', on, () => this.layer.classList.toggle('cinema', on)); }
  screenFx(lines: number, flash: boolean) { this.set('lines', Math.round(lines * 10), () => { this.el.lines.style.opacity = String(lines); }); this.set('flash', flash, () => { this.el.flash.style.opacity = flash ? '1' : '0'; }); }
  update(dt: number) { if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.el.toast.innerHTML = ''; if (this.chainT > 0 && (this.chainT -= dt) <= 0) this.el.chain.innerHTML = ''; }

  // --- メニュー ---
  get menuOpen() { return this.sheet !== null; }
  closeSheet() { this.sheet?.el.remove(); this.sheet = null; }
  private open(html: string, cls: string, acts: Record<string, () => void>) {
    this.closeSheet();
    const el = document.createElement('div'); el.className = `sheet ${cls}`; el.innerHTML = html;
    // 横画面では、左に内容、右にボタンを並べる
    const main = document.createElement('div'), side = document.createElement('div'); main.className = 'main'; side.className = 'side'; for (const c of [...el.children]) (c.matches('.btn, .row, .to-side') ? side : main).append(c); el.append(main, side); this.drag(main); this.root.append(el); this.sheet = { el };
    // 直前の連打がそのままボタンを押してしまうのを防ぐ
    const born = performance.now();
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => { if (performance.now() - born < 250) return; audio.unlock(); audio.sfx('ui'); acts[b.dataset.a!]?.(); }));
    return el;
  }
  /** 内容が画面より長いとき、指でなぞって送る */
  private drag(m: HTMLElement) {
    const more = () => m.classList.toggle('more', m.scrollTop + m.clientHeight < m.scrollHeight - 2); requestAnimationFrame(more); m.addEventListener('scroll', more, { passive: true });
    let id = -1, y0 = 0, top = 0, moved = false; m.addEventListener('pointerdown', (e) => { id = e.pointerId; y0 = this.screen.at(e.clientX, e.clientY)[1]; top = m.scrollTop; moved = false; });
    m.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const d = this.screen.at(e.clientX, e.clientY)[1] - y0; if (Math.abs(d) > 8) moved = true; if (moved) m.scrollTop = top - d; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) m.addEventListener(n, () => { id = -1; });
    m.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); moved = false; } }, true); m.addEventListener('wheel', (e) => { m.scrollTop += e.deltaY; }, { passive: true });
  }
  title(a: MenuActions, saved: string | null, s: Settings) {
    const again = () => this.title(a, saved, s); let armed = false;
    const el = this.open(`<div id="logo"><b>${WORLD.title}</b><i>${WORLD.titleNote}</i><br><span>平社員、本日も出勤。</span></div>
      ${saved ? `<button class="btn main" data-a="cont">つづきから<small>${saved}</small></button><button class="btn" data-a="new">はじめから</button>` : '<button class="btn main" data-a="new">出勤する</button>'}
      <div class="row"><button class="btn" data-a="roster">幹部名簿</button><button class="btn" data-a="set">設定</button></div>`, '', {
      cont: () => a.continueRun(), new: () => { if (saved && !armed) { armed = true; el.querySelector('[data-a=new]')!.innerHTML = '保存を消して選び直す<small>もう一度タップ</small>'; } else a.start(); }, roster: () => this.roster(again), set: () => this.settings(a, s, again),
    });
  }
  /** 主人公選び。左では選んだ人が武器の技を見せる */
  heroes(a: MenuActions, id: HeroId, back: () => void, pick: (id: HeroId) => void) {
    const h = HEROES[id], st = STYLES[WEAPONS[h.weapon].style], im = this.portraits(), acts: Record<string, () => void> = { back, go: () => a.go(id) }; for (const k of HERO_IDS) acts[k] = () => pick(k);
    const meter = (t: string, v: number) => `<span>${t}</span><u><s style="width:${Math.round(v * 100)}%"></s></u>`, fast = Math.min(1, 0.075 / st.moves[st.start.l].hitAt + 0.05);
    this.open(`<div class="to-side who">${HERO_IDS.map((k) => `<button class="btn face${k === id ? ' on' : ''}" data-a="${k}" aria-label="${HEROES[k].name}"><img src="${im[k]}" alt=""></button>`).join('')}</div>
      <div class="to-side about"><b>${h.name}</b><em>${h.job}</em><p>「${h.line}」</p><h3>${st.name}</h3><p>${st.note}</p><div class="meters">${meter('体力', (100 + h.hp) / 130)}${meter('速さ', fast)}${meter('間合い', st.range > 6 ? st.range / 12 : 0.25)}${meter('重さ', Math.max(...Object.values(st.moves).map((m) => m.dmg)) / 90)}</div></div>
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn main" data-a="go">この人で出勤</button></div>`, 'pick', acts);
  }
  /** 今の武器の技表 */
  private moves(back: () => void) {
    const id = this.today().life.gear, st = STYLES[WEAPONS[id].style]; this.open(`<h2>技表</h2><p><b class="rk">${st.name}</b>　${st.note}</p><div class="combos">${comboList(WEAPONS[id].style).map(([k, n]) => `<span>${k}</span><b>${n}</b>`).join('')}</div><p>「${st.skill.name}」${st.skill.note}</p><button class="btn main" data-a="back">もどる</button>`, 'dark wide', { back });
  }
  /** 持っている武器の持ち替え */
  private carry(a: MenuActions, back: () => void) {
    const l = this.today().life, acts: Record<string, () => void> = { back }; for (const id of l.owned) acts[id] = () => { if (l.gear !== id) { a.carry(id); this.carry(a, back); } };
    this.open(`<h2>持ち替え</h2><p>ほかの武器は、帰宅後の買い物で手に入る</p><div class="grid">${l.owned.map((id) => `<button class="btn item" data-a="${id}"><b>${WEAPONS[id].name}</b><em>${l.gear === id ? '装備中' : ''}</em><small>${STYLES[WEAPONS[id].style].note}</small></button>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`, 'dark wide', acts);
  }
  pauseMenu(a: MenuActions, s: Settings) {
    const again = () => this.pauseMenu(a, s);
    this.open(`<h2>小休憩</h2><button class="btn main" data-a="res">仕事に戻る</button><div class="row"><button class="btn" data-a="mv">技表</button><button class="btn" data-a="arm">持ち替え</button></div><div class="row"><button class="btn" data-a="q">今日の状況</button><button class="btn" data-a="help">操作説明</button></div><button class="btn" data-a="set">設定</button><div class="row"><button class="btn" data-a="retry">直前の保存から</button><button class="btn" data-a="title">タイトルへ</button></div>`, 'dim', {
      res: () => a.resume(), mv: () => this.moves(again), arm: () => this.carry(a, again), q: () => this.report1(again), help: () => this.help(a, again), set: () => this.settings(a, s, again), retry: () => a.retry(), title: () => a.title(),
    });
  }
  private rows(l: Life) { return l.log.map((r) => `<span>${r.label}</span><b>${r.pay ? yen(r.pay, true) : ''}${r.rating ? ` <i>評価${signed(r.rating)}</i>` : ''}</b>`).join('') || '<span>まだ何も起きていない</span><b></b>'; }
  private report1(back: () => void) {
    const { life: l, goal } = this.today();
    this.open(`<h2>${dateOf(l.day).text}</h2><p>${l.day}日目 / ${LIFE.days}日　${titleOf(l.rating)}${goal ? `<br>今やること：${goal}` : ''}</p><div class="stats"><span>月給</span><b>${yen(l.pay)}</b><span>評価</span><b>${l.rating} / 100</b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>能力</span><b class="sk">${this.skills(l)}</b><span>武器</span><b class="sk">${WEAPONS[l.gear].name}</b></div><h3>今日の出来事</h3><div class="stats log">${this.rows(l)}</div><button class="btn main" data-a="back">もどる</button>`, 'dark', { back });
  }
  /** 一日のまとめ */
  day(a: MenuActions, l: Life, st: RunStats, said: string, n1: NightActions) {
    const again = () => this.day(a, l, st, said, n1), off = isHoliday(l.day), next = l.day < LIFE.days && isHoliday(l.day + 1);
    const last = l.day >= LIFE.days, dp = l.pay - l.start.pay, dr = l.rating - l.start.rating, n = l.day < LIFE.days ? dateOf(l.day + 1) : null;
    this.open(`<h2>${off ? '休日の夜' : 'おつかれさま'}</h2><p>${dateOf(l.day).text}　${l.day}日目 / ${LIFE.days}日　<b class="rk">${titleOf(l.rating)}</b>${said ? `<br>${said}` : ''}</p><div class="stats"><span>月給</span><b>${yen(l.pay)} <i class="${dp < 0 ? 'down' : 'up'}">${dp ? yen(dp, true) : '±0'}</i></b><span>評価</span><b>${l.rating} <i class="${dr < 0 ? 'down' : 'up'}">${dr ? signed(dr) : '±0'}</i></b><span>所持金</span><b>${yen(l.money)}</b>${off ? `<span>能力</span><b class="sk">${this.skills(l)}</b>` : ''}${this.owe(l) || off ? this.owe(l) : `<span>早退させた人（累計）</span><b>${st.kills}人</b>`}</div>
      <h3>今日の出来事</h3><div class="stats log">${this.rows(l)}</div>${last ? '<button class="btn main" data-a="go">一年を振り返る</button>' : `<div class="row">${off ? '' : `<button class="btn" data-a="study">鍛える<small>${l.trained ? '今夜はもう済んだ' : '今夜1つだけ'}</small></button>`}<button class="btn" data-a="shop">買い物<small>武器をそろえる</small></button></div><button class="btn main" data-a="go">翌朝 ${n!.text} へ<small>${next ? '会社は休み。過ごし方を選べる' : `${WORLD.station}から歩いて出勤`}</small></button>${next ? '' : '<button class="btn" data-a="near">会社の近くまで早送り</button>'}`}<button class="btn" data-a="t">保存してタイトルへ</button>`, 'dim day', { study: () => this.study(l, n1, again), shop: () => this.shop(l, n1, again), go: () => a.nextDay(false), near: () => a.nextDay(true), t: () => a.title() });
  }
  /** 休日の過ごし方を選ぶ */
  holiday(a: MenuActions, l: Life, pick: (id: RestId) => void) {
    const acts: Record<string, () => void> = { t: () => a.title() }, cell = (id: RestId) => {
      const d = RESTS[id], k = d.skill, lv = l.skill[k], max = lv >= SKILL_MAX, need = restNeed(lv), no = l.money < d.cost; acts[id] = () => { if (no) this.toast('お金が足りない', 1.6); else pick(id); };
      return `<button class="btn cell rest${no ? ' off' : ''}" data-a="${id}"><b>${d.name}</b><small class="note">${d.note}</small><u><s style="width:${max ? 100 : (l.xp[k] / need) * 100}%"></s></u><em>${SKILLS[k].name} <i>${max ? '最大' : `Lv${lv}→${lv + 1}　あと${need - l.xp[k]}回`}</i></em><small>${d.cost ? yen(d.cost) : '無料'}・やる気+${d.spirit}</small></button>`;
    };
    this.open(`<div class="to-side cap"><h2>今日は休み。どう過ごす？</h2><p>${dateOf(l.day).text}　${l.day}日目　所持金 <b class="rk">${yen(l.money)}</b></p></div><div class="to-side grid">${REST_IDS.map(cell).join('')}</div><button class="btn" data-a="t">保存してタイトルへ</button>`, 'pick rest', acts);
  }
  private owe(l: Life) { return l.debt ? `<span>借金</span><b class="owe">${yen(l.debt)}</b>` : ''; }
  private skills(l: Life) { return (Object.keys(SKILLS) as SkillId[]).map((k) => `${SKILLS[k].name}${l.skill[k]}`).join(' '); }
  /** 急な出費の知らせ */
  bill(l: Life, pay: () => void) {
    const b = l.bill!, rest = Math.max(0, b.cost - l.money);
    this.open(`<h2>急な出費！</h2><p><b class="rk">${b.label}</b><br>${b.text}</p><div class="stats"><span>請求額</span><b>${yen(b.cost)}</b><span>所持金</span><b>${yen(l.money)}</b>${rest ? `<span>足りない分</span><b class="owe">${yen(rest)}</b>` : ''}</div><button class="btn main" data-a="p">${rest ? `借金して払う<small>次の出勤日から取り立てが来る。利息は出勤日ごとに${Math.round(DEBT.interest * 100)}%</small>` : '払う'}</button>`, 'dim day', { p: pay });
  }
  /** 給料で能力を伸ばす */
  private study(l: Life, n: NightActions, back: () => void) {
    const acts: Record<string, () => void> = { back }, cell = (k: SkillId) => {
      const d = SKILLS[k], lv = l.skill[k], fee = lessonFee(lv), max = lv >= SKILL_MAX, no = max || l.trained || l.money < fee; acts[k] = () => { if (no) this.toast(max ? 'もう十分に極めた' : l.trained ? '今夜はもう寝たほうがいい' : 'お金が足りない', 1.6); else if (n.train(k)) this.study(l, n, back); };
      return `<button class="btn cell${no ? ' off' : ''}" data-a="${k}"><b>${d.name} <i>Lv${lv}</i></b><u><s style="width:${(lv / SKILL_MAX) * 100}%"></s></u><small>${d.lesson}<br>${d.effect}</small><em>${max ? '最大' : yen(fee)}</em></button>`;
    };
    this.open(`<h2>鍛える・学ぶ</h2><p>${l.trained ? '今夜はもう済んだ。また明日' : '仕事か、拳か。今夜は1つだけ'}　所持金 <b class="rk">${yen(l.money)}</b></p><div class="grid">${(Object.keys(SKILLS) as SkillId[]).map(cell).join('')}</div><button class="btn main" data-a="back">もどる</button>`, 'dark wide', acts);
  }
  /** 武器の買い物と、借金の返済 */
  private shop(l: Life, n: NightActions, back: () => void) {
    const acts: Record<string, () => void> = { back }, rows = SHOP.map(({ id, price }) => {
      const w = WEAPONS[id], own = l.owned.includes(id), on = l.gear === id, no = !own && l.money < price; acts[id] = () => { if (on) return; if (no) this.toast('お金が足りない', 1.6); else if (n.buy(id, price)) this.shop(l, n, back); };
      return `<button class="btn item${no ? ' off' : ''}" data-a="${id}"><b>${w.name}</b><em>${on ? '装備中' : own ? '持ち替える' : yen(price)}</em><small>${STYLES[w.style].note}</small></button>`;
    }).join('');
    acts.repay = () => { if (n.repay()) this.shop(l, n, back); else this.toast('お金が足りない', 1.6); };
    this.open(`<h2>買い物・返済</h2><p>武器ごとに技が違う。喧嘩になると鞄から出す　所持金 <b class="rk">${yen(l.money)}</b></p><div class="grid">${rows}${l.debt ? `<button class="btn item" data-a="repay"><b>借金を返す</b><em class="owe">${yen(l.debt)}</em><small>${l.money >= l.debt ? '全額返せる' : `手持ちの${yen(l.money)}だけ返す`}</small></button>` : ''}</div><button class="btn main" data-a="back">もどる</button>`, 'dark wide', acts);
  }
  help(a: MenuActions, back: () => void) {
    this.open(`<h2>操作説明</h2><div class="help">${TEXT.help.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn" data-a="pr">その場で練習する</button><button class="btn" data-a="mv">技表</button><button class="btn main" data-a="back">もどる</button>`, 'dark help-sheet', { pr: () => a.practice(), mv: () => this.moves(() => this.help(a, back)), back });
  }
  settings(a: MenuActions, s: Settings, back: () => void) {
    const sw = (k: 'shake' | 'vibrate' | 'leftHand', label: string, on = 'オン', off = 'オフ') => `<div class="set">${label}<button class="btn sw ${s[k] ? 'on' : ''}" data-a="${k}">${s[k] ? on : off}</button></div>`;
    const lv = Math.round(s.volume * 5), draw = () => { a.settings(s); this.settings(a, s, back); }, acts: Record<string, () => void> = { back, cred: () => this.credits(() => this.settings(a, s, back)), full: () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).then(draw, () => this.toast('この環境では全画面にできません', 1.8)); }, shake: () => { s.shake = !s.shake; draw(); }, vibrate: () => { s.vibrate = !s.vibrate; draw(); }, leftHand: () => { s.leftHand = !s.leftHand; draw(); } };
    for (let i = 0; i <= 5; i++) acts[`v${i}`] = () => { s.volume = i / 5; draw(); };
    this.open(`<h2>設定</h2><div class="set">音量<div class="vol">${[0, 1, 2, 3, 4, 5].map((i) => `<button class="${i && i <= lv ? 'on' : ''}" data-a="v${i}">${i}</button>`).join('')}</div></div>${sw('shake', '画面揺れ')}${sw('vibrate', '振動（対応端末のみ）')}${sw('leftHand', 'ボタン配置', '左にボタン', '右にボタン')}${document.fullscreenEnabled ? `<div class="set">全画面<button class="btn sw ${document.fullscreenElement ? 'on' : ''}" data-a="full">${document.fullscreenElement ? 'オン' : 'オフ'}</button></div>` : ''}<div class="row"><button class="btn" data-a="cred">素材の出典</button><button class="btn main" data-a="back">もどる</button></div>`, 'dark', acts);
  }
  /** 素材の出典。README を見ない人にも伝わるように、ゲームの中にも出す */
  private credits(back: () => void) {
    this.open(`<h2>素材の出典</h2><div class="help">${TEXT.credits.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`, 'dark help-sheet', { back });
  }
  gameOver(a: MenuActions, label: string) {
    this.open(`<h2>本日は体調不良</h2><p>目が回った…。少し休めば大丈夫。<br>${label}から再開します</p><button class="btn main" data-a="r">すぐに復帰する</button><button class="btn" data-a="t">タイトルへ</button>`, 'dim', { r: () => a.retry(), t: () => a.title() });
  }
  private cards(times: Partial<Record<BossId, number>>) {
    const im = this.portraits();
    return `<div class="cards">${BOSS_ORDER.map((id) => { const t = times[id], b = BOSSES[id]; return t === undefined ? `<div class="card un"><span class="pic"><img src="${im[id]}" alt=""></span><div><span class="no">？</span></div></div>` : `<div class="card"><span class="pic"><img src="${im[id]}" alt=""></span><div>${b.callName}<br>${b.realName}<br><em>${secText(t)}</em></div></div>`; }).join('')}</div>`;
  }
  private roster(back: () => void) { this.open(`<h2>幹部名簿</h2><p>殴り倒すと正体が明らかになる（最短記録）</p>${this.cards(this.rosterTimes())}<button class="btn main" data-a="back">もどる</button>`, 'dark wide', { back }); }
  rosterTimes: () => Partial<Record<BossId, number>> = () => ({});
  result(a: MenuActions, st: RunStats, l: Life, r: { rank: string; comment: string }, title: string) {
    const m = l.sum, el = this.open(`<h2>365日 勤務報告書</h2><div id="rank"><b>${r.rank}</b><span>${title}<br>${r.comment}</span></div>
      <div class="stats"><span>最終の月給</span><b>${yen(l.pay)}</b><span>評価</span><b>${l.rating} / 100</b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>能力</span><b class="sk">${this.skills(l)}</b><span>やり遂げた仕事</span><b>${m.jobs}件（大成功${m.great}）</b><span>断った / 失敗した</span><b>${m.refuse}件 / ${m.fail}件</b><span>殴った上司 / 同僚 / 街の人</span><b>${m.punch} / ${m.mate} / ${m.street}</b><span>遅刻 / 残業</span><b>${m.late}回 / ${m.overtime}回</b><span>器物損壊額</span><b>${yen(st.damageCost)}</b></div>
      ${this.cards(st.bossTimes)}<button class="btn main" data-a="again">もう一年働く</button><button class="btn" data-a="title">タイトルへ</button>`, 'dark res', { again: () => a.start(), title: () => a.title() });
    el.querySelector('#rank b')!.animate([{ transform: 'scale(4) rotate(20deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 350, fill: 'backwards', easing: 'ease-in' });
  }
}
