import { CAPS, capName, type Cap } from '../core/governor';
import { journal } from '../core/journal';
import type { Screen } from './screen';
import { audio } from '../audio/audio';
import type { StyleId } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { notes, pack, TAGS, VERDICTS, type MoveKey, type Note, type Tag, type Verdict } from '../save/notes';
import { PAGES, SHOTS, type LookView, type PageId, type ShotId } from '../game/look';
import type { Colors, DyeId } from '../config/avatars';
import { GRADE3, PARTS, type Grade3, type PartKey, type Parts } from '../render/tier';
import { Palette } from './palette';
import { glyph } from './glyphs';

export interface DojoView {
  /** 見た目を確かめているとき */ look: LookView | null;
  gears: { id: GearId; name: string; style: StyleId }[];
  gear: GearId;
  hero: string;
  /** n は書いた感想の数 */ moves: { key: MoveKey; name: string; tag: string; note: string; n: number }[];
  last: MoveKey | null;
  playing: boolean;
  frozen: boolean;
  rate: number;
  loop: boolean;
  /** 木人の数 */ crowd: number;
  t: number;
  phase: string;
  total: number;
  /** 種類ごとの画質 */ parts: Parts;
  /** 目標の枚数 */ cap: Cap;
}
type Written = Pick<Note, 'verdict' | 'tags' | 'text'>;
type Scene = Omit<Note, 'id' | 'at' | keyof Written>;
export interface DojoActs {
  play(k: MoveKey): void;
  again(): void;
  gear(g: GearId): void;
  foes(): void;
  rate(): void;
  loop(): void;
  freeze(): void;
  step(): void;
  /** 止める */ hold(): void;
  note(q: Written): void;
  scene(): Scene | null;
  leave(): void;
  /** 見た目の画面を開く・閉じる */ look(): void;
  page(id: PageId): void;
  pick(id: string): void;
  shot(id: ShotId): void;
  spin(): void;
  rotate(k: number): void;
  settle(): void;
  /** 種類ごとの画質を変える */ grade(k: PartKey, v: Grade3): void;
  /** 目標の枚数を変える */ cap(c: Cap): void;
  colors(): Colors;
  paint(part: DyeId, hex: string): void;
}
const PHASES: Record<string, string> = {
  ANTICIPATION: '溜め',
  STRIKE: '振り抜き',
  IMPACT: '当たり',
  FOLLOW_THROUGH: '余韻',
  RECOVERY: '構え直し',
  SPECIAL: '奥義',
  MOVE: '移動',
  END: '終わり',
};
const phaseName = (p: string) => PHASES[p] ?? p,
  esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`),
  gearName = (g: GearId) => WEAPONS[g]?.name ?? g;

/** 木人道場の画面：下に再生の操作、その上に技の一覧。感想を書く紙は、端末の向きに合わせて出す */
export class DojoUi {
  private el = document.createElement('div');
  private pad: HTMLElement | null = null;
  private key = '';
  private pinned = false;
  /** 操作の一覧を開いている */ private opt = false;
  /** その中の、画質の表を開いている */ private tune = false;
  private clock: HTMLElement;

  constructor(
    root: HTMLElement,
    private screen: Screen,
    private a: DojoActs,
  ) {
    this.el.id = 'dojo';
    this.el.innerHTML =
      '<div class="turn"></div><div class="menu"><div class="gears"></div><div class="list"></div></div><div class="opts"></div><div class="tools"></div><p class="clock"></p>';
    this.clock = this.el.querySelector('.clock')!;
    root.append(this.el);
    root.classList.add('in-dojo');
    this.drag(this.el.querySelector('.list')!);
    this.swivel(this.el.querySelector('.turn')!);
    this.el.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('button')) e.stopPropagation();
    });
    this.el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-d]');
      if (!b) return;
      audio.unlock();
      const [k, v] = b.dataset.d!.split(':');
      this.press(k, v);
    });
  }
  private press(k: string, v: string) {
    const a = this.a;
    // 別の画面へ移る操作と技を選ぶ操作で、操作の一覧を閉じる
    if (['look', 'book', 'write', 'log', 'play', 'menu'].includes(k)) this.opt = false;
    if (k === 'opt') {
      this.opt = !this.opt;
      this.tune = false;
    } else if (k === 'tune') this.tune = !this.tune;
    else if (k === 'cap') a.cap(Number(v) as Cap);
    else if (k.startsWith('g-')) a.grade(k.slice(2) as PartKey, Number(v) as Grade3);
    else if (k === 'play') a.play(v as MoveKey);
    else if (k === 'gear') a.gear(v as GearId);
    else if (k === 'menu') this.pinned = !this.pinned;
    else if (k === 'page') a.page(v as PageId);
    else if (k === 'pick') a.pick(v);
    else if (k === 'shot') a.shot(v as ShotId);
    else if (k === 'write') this.write();
    else if (k === 'book') this.book();
    else if (k === 'log') this.log();
    else
      (
        a[
          k as 'again' | 'foes' | 'rate' | 'loop' | 'freeze' | 'step' | 'leave' | 'look' | 'spin' | 'settle'
        ] as () => void
      )();
    this.key = '';
  }
  close() {
    this.el.parentElement?.classList.remove('in-dojo');
    this.el.remove();
    this.shut();
  }
  /** 何もない所を指でなぞると、姿を回して見られる */
  private swivel(m: HTMLElement) {
    let id = -1,
      at = 0;
    const pos = (e: PointerEvent) => this.screen.at(e.clientX, e.clientY)[0];
    m.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      [id, at] = [e.pointerId, pos(e)];
      m.setPointerCapture?.(id);
    });
    m.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      this.a.rotate((pos(e) - at) / Math.max(1, m.offsetWidth));
      at = pos(e);
    });
    for (const n of ['pointerup', 'pointercancel'] as const) m.addEventListener(n, () => (id = -1));
  }
  /** 見た目を確かめる画面 */
  private showLook(v: LookView) {
    this.clock.textContent = '画面をなぞると回せる';
    this.el.classList.remove('watch');
    const key = JSON.stringify(v);
    if (key === this.key) return;
    this.key = key;
    const list = this.el.querySelector<HTMLElement>('.list')!,
      at = list.dataset.gear === v.page ? list.scrollTop : 0,
      b = (k: string, t: string, on = false, cls = '') =>
        `<button data-d="${k}" class="${on ? 'on' : ''} ${cls}">${t}</button>`;
    list.dataset.gear = v.page;
    this.el.querySelector('.gears')!.innerHTML = (Object.keys(PAGES) as PageId[])
      .map((k) => b(`page:${k}`, PAGES[k], k === v.page))
      .join('');
    if (v.page === 'color') list.replaceChildren(new Palette(this.a.colors, this.a.paint).el);
    else list.innerHTML = v.items.map((q) => b(`pick:${q.id}`, `<b>${esc(q.name)}</b>`, q.on)).join('');
    list.scrollTop = at;
    this.el.querySelector('.tools')!.innerHTML = [
      b('look', '技に戻る'),
      ...(Object.keys(SHOTS) as ShotId[]).map((k) => b(`shot:${k}`, SHOTS[k].name, k === v.shot)),
      b('spin', '自動で回す', v.spin),
      b('settle', 'この姿に決める', false, 'main'),
      b('leave', '終わる'),
    ].join('');
  }
  /** 一覧は、押さずに指でなぞると送れる */
  private drag(m: HTMLElement) {
    let id = -1,
      y = 0,
      top = 0,
      moved = false;
    m.addEventListener('pointerdown', (e) => {
      [id, y, top, moved] = [e.pointerId, this.screen.at(e.clientX, e.clientY)[1], m.scrollTop, false];
    });
    m.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const d = this.screen.at(e.clientX, e.clientY)[1] - y;
      if (Math.abs(d) > 8) moved = true;
      if (moved) m.scrollTop = top - d;
    });
    for (const n of ['pointerup', 'pointercancel'] as const) m.addEventListener(n, () => (id = -1));
    m.addEventListener(
      'click',
      (e) => {
        if (moved) e.stopPropagation();
        moved = false;
      },
      true,
    );
    m.addEventListener('wheel', (e) => (m.scrollTop += e.deltaY), { passive: true });
  }

  /** 毎コマ呼ぶ。変わった所だけを書き直す */
  show(v: DojoView) {
    this.el.classList.toggle('dress', !!v.look);
    this.el.classList.toggle('opt', this.opt && !v.look);
    if (v.look) return this.showLook(v.look);
    this.clock.textContent = v.last ? `${v.t.toFixed(2)}秒　${phaseName(v.phase)}` : '技を選ぶと、木人に打つ';
    // 打っている間と、途中で止めている間は、一覧をしまって技を見せる
    this.el.classList.toggle('watch', v.playing && !this.pinned);
    const key = JSON.stringify([
      v.gear,
      v.hero,
      v.moves.map((m) => m.key + m.n),
      v.last,
      v.frozen,
      v.rate,
      v.loop,
      v.crowd,
      v.total,
      this.pinned,
      this.opt,
      this.tune,
      v.parts,
      v.cap,
    ]);
    if (key === this.key) return;
    this.key = key;
    const list = this.el.querySelector<HTMLElement>('.list')!,
      at = list.dataset.gear === v.gear ? list.scrollTop : 0;
    list.dataset.gear = v.gear;
    this.el.querySelector('.gears')!.innerHTML = v.gears
      .map(
        (g) =>
          `<button data-d="gear:${g.id}" class="${g.id === v.gear ? 'on' : ''}" aria-label="${g.name}">${glyph(g.style, 'light')}</button>`,
      )
      .join('');
    list.innerHTML = v.moves
      .map(
        (m) =>
          `<button data-d="play:${m.key}" class="${m.key === v.last ? 'on' : ''}"><small>${m.tag}</small><b>${m.name}</b>${m.n ? `<em>${m.n}</em>` : ''}</button>`,
      )
      .join('');
    list.scrollTop = at;
    const b = (k: string, t: string, cls = '') => `<button data-d="${k}" class="${cls}">${t}</button>`,
      off = v.last ? '' : 'off';
    // いつも出すのは、よく使う4つだけ。ほかはオプションの中に置き、技の一覧を広く取る
    this.el.querySelector('.tools')!.innerHTML = [
      b('again', 'もう一度', off),
      b('freeze', v.frozen ? '再開' : '一時停止', v.frozen ? 'on' : ''),
      b('write', '感想を書く', `main ${off}`),
      b('opt', this.opt ? '閉じる' : 'オプション', this.opt ? 'on' : ''),
    ].join('');
    const opts = this.el.querySelector('.opts')!;
    opts.classList.toggle('tune', this.opt && this.tune);
    opts.innerHTML = !this.opt
      ? ''
      : this.tune
        ? (Object.keys(PARTS) as PartKey[])
            .map(
              (p) =>
                `<b>${PARTS[p]}</b>${[0, 3, 2, 1].map((n) => b(`g-${p}:${n}`, GRADE3[n], v.parts[p] === n ? 'on' : '')).join('')}`,
            )
            .join('') +
          `<b>目標fps</b>${CAPS.map((c) => b(`cap:${c}`, capName(c), v.cap === c ? 'on' : '')).join('')}` +
          b('tune', 'もどる', 'wide')
        : [
            b('step', '1コマ', off),
            b('rate', `速さ ${v.rate === 1 ? '1' : v.rate === 0.5 ? '1/2' : '1/4'}`, v.rate < 1 ? 'on' : ''),
            b('loop', 'くり返す', v.loop ? 'on' : ''),
            b('foes', `木人 ${v.crowd}`),
            b('menu', '一覧を固定', this.pinned ? 'on' : ''),
            b('look', '見た目'),
            b('book', `感想を渡す${v.total ? ` ${v.total}` : ''}`),
            b('tune', '画質', Object.values(v.parts).some((n) => n) ? 'on' : ''),
            b('log', '重さの記録'),
            b('leave', '終わる'),
          ].join('');
  }

  // --- 感想の紙。文字を打つので、画面の回転に合わせず、端末の向きのまま出す ---
  private shut() {
    (document.activeElement as HTMLElement | null)?.blur();
    this.pad?.remove();
    this.pad = null;
    // 文字盤で押し上げられた画面を戻す
    window.scrollTo(0, 0);
    this.key = '';
  }
  private open(html: string, acts: Record<string, (b: HTMLElement) => void>) {
    this.shut();
    const el = (this.pad = document.createElement('div'));
    el.className = 'native notepad';
    el.innerHTML = `<div class="sheet-in">${html}</div>`;
    el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-n]');
      if (b) acts[b.dataset.n!.split(':')[0]]?.(b);
    });
    // 文字の入力が、ゲームのキー操作にならないようにする
    for (const n of ['keydown', 'keyup'] as const) el.addEventListener(n, (e) => e.stopPropagation());
    document.body.append(el);
    return el;
  }
  /** 重さの記録を渡す */
  private log() {
    const text = journal.text(),
      say = (s: string) => {
        el.querySelector('.said')!.textContent = s;
      },
      el = this.open(
        `<h2>重さの記録</h2><p>直近の3分の、枚数と裏の仕事。Claude の会話に貼り付けるか、ファイルで送る</p>
        <div class="ends"><button data-n="share">ファイルで渡す</button><button data-n="copy" class="main">コピー</button></div><p class="said"></p>
        <textarea class="raw" readonly rows="8">${esc(text)}</textarea><div class="ends"><button data-n="cancel">閉じる</button></div>`,
        {
          copy: () => {
            void copy(text).then((ok) => say(ok ? 'コピーした' : 'コピーできなかった。下の文を選んで写す'));
          },
          share: () => {
            void share(text, 'omosa.txt').then(say);
          },
          cancel: () => this.shut(),
        },
      );
  }
  private write() {
    this.a.hold();
    const s = this.a.scene();
    if (!s) return;
    let verdict: Verdict = 'fix';
    const tags = new Set<Tag>(),
      old = () => notes.of(s.gear, s.key),
      el = this.open(
        `<h2>${s.move}</h2><p>${gearName(s.gear)}　${s.t.toFixed(2)}秒の「${phaseName(s.phase)}」に付ける</p>
        <div class="picks">${(Object.keys(VERDICTS) as Verdict[]).map((k) => `<button data-n="verdict:${k}" class="${k === verdict ? 'on' : ''}">${VERDICTS[k]}</button>`).join('')}</div>
        <div class="picks many">${TAGS.map((t, i) => `<button data-n="tag:${i}">${t}</button>`).join('')}</div>
        <textarea rows="5" placeholder="例：ここは左ひざのほうが良い"></textarea>
        <div class="ends"><button data-n="cancel">やめる</button><button data-n="save" class="main">保存</button></div>
        <div class="olds"></div>`,
        {
          verdict: (b) => {
            verdict = b.dataset.n!.split(':')[1] as Verdict;
            for (const q of b.parentElement!.children) q.classList.toggle('on', q === b);
          },
          tag: (b) => {
            const t = TAGS[Number(b.dataset.n!.split(':')[1])];
            if (!tags.delete(t)) tags.add(t);
            b.classList.toggle('on', tags.has(t));
          },
          cancel: () => this.shut(),
          save: () => {
            this.a.note({ verdict, tags: [...tags], text: el.querySelector('textarea')!.value.trim() });
            audio.sfx('stamp');
            this.shut();
          },
          drop: (b) => {
            notes.drop(b.dataset.n!.split(':')[1]);
            draw();
          },
        },
      ),
      draw = () => {
        el.querySelector('.olds')!.innerHTML = old().length
          ? `<h3>この技に書いた感想</h3>${old().map(row).join('')}`
          : '';
      };
    draw();
  }
  /** 全部の感想。写して渡す */
  private book() {
    this.a.hold();
    const text = () => pack(notes.list, gearName);
    let armed = false;
    const say = (s: string) => {
        el.querySelector('.said')!.textContent = s;
      },
      el = this.open('', {
        copy: () => {
          void copy(text()).then((ok) =>
            say(ok ? 'コピーした。Claude の会話に貼り付けて送る' : 'コピーできなかった。下の文を選んで写す'),
          );
        },
        share: () => {
          void share(text()).then(say);
        },
        drop: (b) => {
          notes.drop(b.dataset.n!.split(':')[1]);
          draw();
        },
        clear: (b) => {
          if (!armed) {
            armed = true;
            b.textContent = 'もう一度押すと全部消える';
            return;
          }
          armed = false;
          notes.clear();
          draw();
        },
        cancel: () => this.shut(),
      }),
      draw = () => {
        const L = notes.list;
        el.firstElementChild!.innerHTML = `<h2>感想を渡す　${L.length}件</h2>${
          L.length
            ? `<p>コピーして、Claude の会話に貼り付けると、読み取って取り込める</p>
          <div class="ends"><button data-n="share">ファイルで渡す</button><button data-n="copy" class="main">コピー</button></div><p class="said"></p>
          <div class="olds">${[...L].reverse().map(row).join('')}</div><textarea class="raw" readonly rows="4">${esc(text())}</textarea>
          <div class="ends"><button data-n="clear">全部消す</button><button data-n="cancel">閉じる</button></div>`
            : '<p>まだない。技を打ち、気になる所で止めて「感想を書く」を押す</p><div class="ends"><button data-n="cancel" class="main">閉じる</button></div>'
        }${notes.kept ? '' : '<p>この端末には保存できない。閉じる前にコピーする</p>'}`;
      };
    draw();
  }
}
const row = (n: Note) =>
  `<div class="old"><p><b>${VERDICTS[n.verdict]}</b>${n.move}　${n.t.toFixed(2)}秒 ${phaseName(n.phase)}${n.tags.length ? `<br>${n.tags.join('・')}` : ''}${n.text ? `<br>${esc(n.text)}` : ''}</p><button data-n="drop:${n.id}">消す</button></div>`;

async function copy(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    // 使えない表示アプリでは、選んで写す
    const raw = document.querySelector<HTMLTextAreaElement>('.notepad .raw');
    if (!raw) return false;
    raw.focus();
    raw.setSelectionRange(0, s.length);
    return document.execCommand('copy');
  }
}
async function share(s: string, name = 'waza-kansou.txt'): Promise<string> {
  const f = new File([s], name, { type: 'text/plain' });
  try {
    if (navigator.canShare?.({ files: [f] })) {
      await navigator.share({ files: [f] });
      return '渡した';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return '';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'ファイルに保存した';
}
