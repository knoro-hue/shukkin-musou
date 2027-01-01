import { putName } from './named';
import { SHARD_IDS, SHARDS } from '../config/arms';
import { ENCOUNTER } from '../config/battle';
import { ELEMENT, type ElementId } from '../config/elements';
import { MAX_FOES } from '../config/tuning';
import type { CameraRig } from '../render/camera';
import { yen } from '../life/life';
import type { Spoils } from '../life/spoils';
import { glyph } from './glyphs';
import { SheetUi } from './sheet';
import type { Screen } from './screen';

/** 敵の頭の上に出す名前と体力。grand は強敵、bare は名前を外して棒だけ */
interface FoeTag {
  x: number;
  y: number;
  behind: boolean;
  name: string;
  hp: number;
  guard: number;
  on: boolean;
  grand: boolean;
  bare: boolean;
  weak: ElementId | null;
  /** 掛かっている弱体 */ ills: string;
  /** 自分。名前の代わりに体力の数を出し、棒は緑にする */ me?: boolean;
}
/** エンカウント戦の画面：刀で切り裂く移行、敵の紹介、敵の体力、戦績 */
export abstract class BattleUi extends SheetUi {
  onPunch = () => {};
  private bars5: HTMLElement[] = [];
  private pane: HTMLCanvasElement;
  /** 幕の裏で支度をする間、黒い画面に出す合図 */ private veil = document.createElement('div');
  /** 切り裂かれる、直前の画面 */ private still = document.createElement('canvas');
  private run = 0;

  constructor(root: HTMLElement, cam: CameraRig, screen: Screen) {
    super(root, cam, screen);
    const add = (html: string) => {
      root.insertAdjacentHTML('beforeend', html);
      const e = root.lastElementChild as HTMLElement;
      if (e.id) this.el[e.id] = e;
      return e;
    };
    for (let i = 0; i <= MAX_FOES; i++)
      this.bars5.push(
        add(
          '<div class="foe hide"><b></b><div class="bar life"><i class="lag"></i><i class="main"></i></div><div class="bar poise"><i class="main"></i></div><p class="ills"></p></div>',
        ),
      );
    add('<div id="versus" class="hide"><div class="band"></div><em></em><b></b><span class="lv"></span><p></p></div>');
    const b = add('<button id="punch" class="act hide" aria-label="殴る"><i class="ic"></i><b>殴る</b></button>');
    b.querySelector('.ic')!.innerHTML = glyph('fists', 'light');
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.swing();
    });
    this.pane = document.createElement('canvas');
    this.pane.id = 'slash';
    this.pane.className = 'hide';
    this.veil.id = 'veil';
    this.veil.className = 'hide';
    this.veil.innerHTML = '<b>ENCOUNTER</b><i></i>';
    root.append(this.pane, this.veil);
  }

  // --- 場所による違い ---
  /** 戦いの場にいるかで、表示の置き方を変える */
  arena(on: boolean) {
    this.set('arena', on, () => {
      this.root.classList.toggle('field', !on);
    });
  }
  hud(on: boolean) {
    super.hud(on);
    if (on) return;
    this.button('punch', false);
    this.foes([]);
  }
  punch(on: boolean) {
    if (!on) this.unsure();
    this.button('punch', on && this.hudOn);
  }
  /** 殴るボタン。2回押して決める */
  swing() {
    if (!this.el.punch.classList.contains('hide') && this.sure(this.el.punch)) this.onPunch();
  }

  // --- 刀の一閃で画面を切り裂く移行 ---
  /** true でいまの画面（view）が切れて幕が閉じ、false で幕が切れて開く。null で消す */
  slash(shut: boolean | null, view?: HTMLCanvasElement) {
    const c = this.pane,
      id = ++this.run;
    c.classList.toggle('hide', shut === null);
    this.veil.classList.toggle('hide', !shut);
    if (shut === null) return;
    const W = this.root.clientWidth,
      H = this.root.clientHeight,
      k = Math.min(1, 1100 / W);
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    if (shut) {
      this.still.width = c.width;
      this.still.height = c.height;
      if (view) this.still.getContext('2d')!.drawImage(view, 0, 0, c.width, c.height);
    }
    const g = c.getContext('2d')!,
      sec = shut ? ENCOUNTER.shut : ENCOUNTER.open,
      t0 = performance.now(),
      step = () => {
        if (id !== this.run) return;
        const t = Math.min(1, (performance.now() - t0) / 1000 / sec);
        this.sever(g, c.width, c.height, t, shut);
        if (t < 1) requestAnimationFrame(step);
        else if (!shut) c.classList.add('hide');
      };
    step();
  }
  /** 1本の線で上下に分け、線に沿って逆向きにずらす */
  private sever(g: CanvasRenderingContext2D, w: number, h: number, t: number, shut: boolean) {
    const DARK = '#060b14',
      R = Math.hypot(w, h),
      hold = shut ? ENCOUNTER.freeze : 0.12,
      // 線が走る → 止まる → ずれて離れる
      run = Math.min(1, t / (hold * 0.55)),
      k = Math.max(0, (t - hold) / (1 - hold)),
      e = shut ? k * k * k : 1 - (1 - k) ** 2.4;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    if (shut) {
      g.fillStyle = DARK;
      g.fillRect(0, 0, w, h);
      if (t >= 1) return;
    }
    g.translate(w / 2, h * 0.47);
    g.rotate((ENCOUNTER.tilt[shut ? 0 : 1] * Math.PI) / 180);
    const back = (-ENCOUNTER.tilt[shut ? 0 : 1] * Math.PI) / 180;
    for (const s of [-1, 1]) {
      g.save();
      // ずれは線に沿って大きく、離れる向きには小さく始まる
      g.translate(s * e * R * 0.32, s * (e * h * 0.95 + (k > 0 ? 3 : 0)));
      g.beginPath();
      g.rect(-R, s < 0 ? -R : 0, R * 2, R);
      g.clip();
      if (shut) {
        g.rotate(back);
        g.drawImage(this.still, -w / 2, -h * 0.47);
        g.rotate(-back);
        g.fillStyle = `rgba(6,11,20,${0.12 + e * 0.75})`;
        g.fillRect(-R, -R, R * 2, R * 2);
      } else {
        g.fillStyle = DARK;
        g.fillRect(-R, -R, R * 2, R * 2);
      }
      // 切り口の光
      const f = g.createLinearGradient(0, 0, 0, s * h * 0.09);
      f.addColorStop(0, `rgba(214,238,250,${0.85 * (1 - k)})`);
      f.addColorStop(1, 'rgba(214,238,250,0)');
      g.fillStyle = f;
      g.fillRect(-R * run, s < 0 ? -h * 0.09 : 0, R * 2 * run, h * 0.09);
      g.restore();
    }
    // 走る刃の線。先が細く、通った後から細くなって消える
    const tip = -R * 0.62 + R * 1.24 * run,
      thick = h * 0.022 * (1 - k) ** 2;
    if (thick < 0.4) return;
    g.fillStyle = '#fff';
    g.shadowColor = '#bfe6f8';
    g.shadowBlur = 18;
    g.beginPath();
    g.moveTo(-R * 0.62, 0);
    g.quadraticCurveTo(tip * 0.5 - R * 0.1, -thick, tip, 0);
    g.quadraticCurveTo(tip * 0.5 - R * 0.1, thick, -R * 0.62, 0);
    g.fill();
    g.shadowBlur = 0;
  }

  // --- 敵の紹介と体力 ---
  versus(v: { name: string; more?: string; lv: number; note: string; rare: boolean } | null) {
    const e = this.el.versus;
    e.classList.toggle('hide', !v);
    if (!v) return;
    const q = (s: string) => e.querySelector<HTMLElement>(s)!;
    e.classList.toggle('rare', v.rare);
    q('em').textContent = v.rare ? 'レア敵 出現！' : 'Encounter';
    putName(q('b'), v.name);
    if (v.more) {
      const s = document.createElement('small');
      s.className = 'more';
      s.textContent = v.more;
      q('b').append(s);
    }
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
  foes(list: FoeTag[]) {
    const W = this.root.clientWidth,
      H = this.root.clientHeight;
    // 重なる名札は、上へずらして読めるようにする
    const done: FoeTag[] = [];
    for (const p of [...list].sort((a, b) => b.y - a.y)) {
      while (
        done.some(
          (q) =>
            Math.abs(q.x - p.x) * W < (!p.bare ? 176 : p.grand || q.grand ? 160 : 116) &&
            Math.abs(q.y - p.y) * H < (p.bare ? 20 : p.grand || q.grand ? 58 : 42),
        )
      )
        p.y -= 10 / H;
      done.push(p);
    }
    this.bars5.forEach((e, i) => {
      const p = list[i],
        on = !!p && !p.behind && p.x > -0.05 && p.x < 1.05 && p.y > 0.02 && p.y < 0.95;
      this.set(`foe${i}`, on, () => e.classList.toggle('hide', !on));
      if (!on) return;
      const edge = p.grand ? 124 : 78;
      e.style.transform = `translate(${Math.max(edge, Math.min(W - edge, p.x * W))}px, ${Math.max(0.17, p.y) * H}px) translate(-50%, -100%)`;
      this.set(`foeN${i}`, p.name + p.weak, () => {
        const b = e.firstElementChild!;
        // レベルは小さく、名前を主役に
        const [, lv, name] = /^(Lv\d+) (.*)$/.exec(p.name) ?? [];
        putName(b, name ?? p.name);
        if (lv) {
          const small = document.createElement('small');
          small.textContent = lv;
          b.prepend(small);
        }
        if (!p.weak) return;
        const tag = document.createElement('em');
        tag.textContent = `弱点 ${ELEMENT[p.weak].mark}`;
        b.append(tag);
      });
      this.set(`foeM${i}`, !!p.me, () => e.classList.toggle('me', !!p.me));
      if (p.me) this.set('meLow', p.hp < 0.3, () => e.classList.toggle('low', p.hp < 0.3));
      this.set(`foeB${i}`, `${p.grand}${p.bare}`, () => {
        e.classList.toggle('grand', p.grand);
        e.classList.toggle('bare', p.bare);
      });
      this.set(`foeH${i}`, Math.round(p.hp * 200), () => {
        e.querySelectorAll<HTMLElement>('.life i').forEach((q) => (q.style.transform = `scaleX(${p.hp})`));
      });
      this.set(`foeG${i}`, Math.round(p.guard * 50), () => {
        e.querySelector<HTMLElement>('.poise i')!.style.transform = `scaleX(${p.guard})`;
      });
      this.set(`foeI${i}`, p.ills, () => {
        e.querySelector('.ills')!.innerHTML =
          p.ills &&
          p.ills
            .split(' ')
            .map((t) => `<i>${t}</i>`)
            .join('');
      });
      this.set(`foeO${i}`, p.on, () => e.classList.toggle('on', p.on));
    });
  }

  // --- 戦績 ---
  spoils(s: Spoils, n: number, done: () => void) {
    const row = (k: string, v: string) => `<span>${k}</span><b>${v}</b>`,
      items = [
        ...(s.yen ? [row('お金', yen(s.yen, true))] : []),
        ...SHARD_IDS.filter((id) => s.shards[id]).map((id) => row(SHARDS[id].name, `+${s.shards[id]}`)),
        ...(s.cat ? [row('猫', `Lv${s.cat} に育った`)] : []),
      ],
      e = this.open(
        `<h2>戦闘終了</h2><p class="count">${n}人を早退させた</p><div class="got">${items.join('') || '<span>落とし物</span><b>なし</b>'}</div><button class="btn main" data-a="ok">もどる</button>`,
        'spoils',
        { ok: done },
      );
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
}
