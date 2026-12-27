import { audio } from '../audio/audio';
import { SHARD_IDS, SHARDS } from '../config/arms';
import { ENCOUNTER, LEVEL } from '../config/battle';
import { orbName } from '../config/orbs';
import { MAX_FOES } from '../config/tuning';
import type { CameraRig } from '../render/camera';
import { need } from '../life/level';
import { yen, type Life } from '../life/life';
import type { Spoils } from '../life/spoils';
import { glyph } from './glyphs';
import { SheetUi } from './sheet';
import type { Screen } from './screen';

/** エンカウント戦の画面：刀で切り裂く移行、敵の紹介、敵の体力、戦績 */
export abstract class BattleUi extends SheetUi {
  onPunch = () => {};
  private bars5: HTMLElement[] = [];
  private pane: HTMLCanvasElement;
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
    for (let i = 0; i < MAX_FOES; i++)
      this.bars5.push(
        add(
          '<div class="foe hide"><b></b><div class="bar"><i class="main"></i></div><div class="bar poise"><i class="main"></i></div></div>',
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
    root.append(this.pane);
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
  foes(list: { x: number; y: number; behind: boolean; name: string; hp: number; guard: number; on: boolean }[]) {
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
      e.style.transform = `translate(${Math.max(74, Math.min(W - 74, p.x * W))}px, ${Math.max(0.2, p.y) * H}px) translate(-50%, -100%)`;
      this.set(`foeN${i}`, p.name, () => {
        e.firstElementChild!.textContent = p.name;
      });
      this.set(`foeH${i}`, Math.round(p.hp * 100), () => {
        e.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${p.hp})`;
      });
      this.set(`foeG${i}`, Math.round(p.guard * 50), () => {
        e.querySelector<HTMLElement>('.poise i')!.style.transform = `scaleX(${p.guard})`;
      });
      this.set(`foeO${i}`, p.on, () => e.classList.toggle('on', p.on));
    });
  }

  // --- 戦績 ---
  spoils(l: Life, was: { lv: number; exp: number }, s: Spoils, n: number, done: () => void) {
    const row = (k: string, v: string) => `<span>${k}</span><b>${v}</b>`,
      items = [
        ...(s.yen ? [row('お金', yen(s.yen, true))] : []),
        ...(s.gems ? [row('ジェム', `+${s.gems}`)] : []),
        ...SHARD_IDS.filter((id) => s.shards[id]).map((id) => row(SHARDS[id].name, `+${s.shards[id]}`)),
        ...s.orbs.map((o) => row('魔晶石', orbName(o.id))),
        ...s.arms.map((a) => row('武器', `★${a.star} ${a.name}`)),
        ...s.grown.map((o) => row('育った石', orbName(o.id))),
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
