import { CAPS } from '../core/cap';
import { GRADE3, PARTS, type Grade3, type PartKey } from '../render/tier';
import { verdictHtml, type Verdict } from './hud';
import { RAIL, railHtml, type RailKey } from './rail';
import { FATIGUE } from '../config/fatigue';
import { tiredText } from '../life/fatigue';
import { caresLeft, myCat, type CatState } from '../life/cats';
import { actsLeft, restsLeft } from '../life/training';
import { screenOf } from '../life/room';
import { TRAIN } from '../config/training';
import { armName, armOf, armState, slotsOf } from '../life/arms';
import { AVATAR_IDS, AVATARS, type AvatarDef, type AvatarId, type Colors, type DyeId } from '../config/avatars';
import { CHECK, CHECKS, nextCheck } from '../config/check';
import { NODES } from '../config/crystal';
import { boardOpen } from '../life/coach';
import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { WORLD } from '../config/world';
import type { RunStats, Settings } from '../save/save';
import { DEBT } from '../config/grow';
import type { PathId } from '../config/crystal';
import { OUTFIT_IDS, OUTFITS, STARTERS, type Choice, type OutfitId } from '../config/heroes';
import { ELEMENT, ELEMENT_IDS, elementOf } from '../config/elements';
import { moveList, STYLES } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { LIFE } from '../config/life';
import { dateOf, nextOf, signed, titleOf, WEEKS, weekOf, yen, type Life } from '../life/life';
import { glyph } from './glyphs';
import { Palette } from './palette';
import type { CatActions } from './catui';
import type { GearTab, WearActions } from './wearui';
import { TestUi } from './testui';
import { suitText } from '../config/wear';
import type { RoomActions } from './roomui';
import { CHAPTERS, cluesOf, SAGA, sagaNow } from '../story/saga';
import type { ForgeActions } from './forge';

const secText = (s: number) =>
  s < 60 ? `${s.toFixed(1)}秒` : `${Math.floor(s / 60)}分${String(Math.floor(s % 60)).padStart(2, '0')}秒`;

/** 髪色のボタンに付ける色見本 */
/** キャラの顔の絵 */
const shot = (id: AvatarId) => `${import.meta.env.BASE_URL}models/${id}.webp`;
export interface MenuActions {
  /** 武器を鍛える */ forge: ForgeActions;
  /** 猫の世話 */ cat: CatActions;
  /** 部屋の模様替え */ room: RoomActions;
  /** 持ち物を開く */ bag(back: () => void): void;
  /** 主人公選びへ / 選んで始める / 武器を持ち替える */ start(plus?: boolean): void;
  go(c: Choice): void;
  /** 題名から見た目を決める / 決めて題名へ戻る */ edit(): void;
  settle(): void;
  /** 着替えと服の買い物 */ wear: WearActions;
  /** 題名の画面で選べる一式 */ sets(): readonly OutfitId[];
  /** キャラ：用意した中から選ぶ、端末のファイルを選ぶ、服と色を替える */ vrm: {
    take(id: AvatarId): void;
    pick(): void;
    /** モデルの服を着る */ own(on: boolean): void;
    isOwn(): boolean;
    paint(part: DyeId, hex: string): void;
    colors(): Colors;
    /** 選んでいるキャラ。自分のVRMなら空 */ id(): AvatarId | '';
    /** 声と体の強さの元 */ kit(): AvatarDef;
  };
  carry(id: GearId): void;
  resume(): void;
  retry(): void;
  /** 保存した所からやり直す */ reload(): void;
  /** 戦いから逃げる */ flee(): void;
  title(): void;
  continueRun(): void;
  /** もう一方の保存の続き */ other(): void;
  practice(): void;
  /** テストモードを開く / 試している間か */ tests(): void;
  testing(): boolean;
  settings(s: Settings): void;
  /** 画面を読み込み直す */ renew(): void;
  /** 翌朝へ。near は会社の近くから */ nextDay(near: boolean): void;
}
/** 題名に出す保存の説明 */
export interface Kept {
  note: string;
  plus: boolean;
}
/** 帰宅後にできること。できなければ false */
export interface NightActions {
  train(k: PathId): void;
  sleep(): void;
  shower(): void;
  cook(): void;
  /** テレビを見る・猫とゴロゴロする */ watch(): void;
  cuddle(): void;
  repay(): boolean;
}
/** メニューの中身：題名・主人公選び・設定・自宅・結果 */
export class Ui extends TestUi {
  title(a: MenuActions, run: Kept | null, shelf: Kept | null, s: Settings) {
    const again = () => this.title(a, run, shelf, s),
      kept = (plus: boolean) => [run, shelf].some((q) => q?.plus === plus),
      name = { new: run ? 'はじめから' : '出勤する', plus: '強くてニューゲーム' };
    let armed = '';
    const begin = (id: 'new' | 'plus') => () => {
        const plus = id === 'plus';
        // 同じ始め方の保存があるときだけ、消す前に確かめる
        if (!kept(plus) || armed === id) {
          a.start(plus);
          return;
        }
        for (const k of ['new', 'plus'] as const)
          el.querySelector(`[data-a=${k}]`)!.innerHTML = k === id ? '保存を消す<small>もう一度タップ</small>' : name[k];
        armed = id;
      },
      el = this.open(
        `<div id="logo"><em class="en">Punch in, fight on</em><b>${WORLD.title}</b><i>${WORLD.titleNote}</i><br><span>平社員、本日も出勤。</span></div>
      ${run ? `<button class="btn main" data-a="cont">つづきから<small>${run.note}</small></button>` : `<button class="btn main" data-a="new">${name.new}</button>`}
      ${shelf ? `<button class="btn" data-a="other">${shelf.plus ? '強くての続き' : 'ふつうの続き'}<small>${shelf.note}</small></button>` : ''}
      <div class="row">${run ? `<button class="btn" data-a="new">${name.new}</button>` : ''}<button class="btn" data-a="plus">${name.plus}</button></div>
      <div class="row"><button class="btn" data-a="style">キャラ設定</button><button class="btn" data-a="test">テストモード</button></div>
      <div class="row"><button class="btn" data-a="roster">エグゼクティブ名簿</button><button class="btn" data-a="set">設定</button></div>`,
        '',
        {
          cont: () => a.continueRun(),
          other: () => a.other(),
          new: begin('new'),
          plus: begin('plus'),
          style: () => {
            this.tab = 'wear';
            a.edit();
          },
          test: () => a.tests(),
          roster: () => this.roster(again),
          set: () => this.settings(a, s, again),
        },
      );
  }
  /** 題名の「キャラ設定」から開いているか。武器は、出勤するときに選ぶ */ editing = false;
  /** 髪型を選んでいるか */ get onColor() {
    return this.tab === 'color';
  }
  private tab: 'arms' | 'wear' | 'color' = 'arms';
  /** 主人公選び。左では選んだ人が武器の技を見せる。武器・属性・服装は札で切り替える */
  heroes(a: MenuActions, c: Choice, back: () => void, pick: (c: Choice) => void) {
    if (this.editing && this.tab === 'arms') this.tab = 'wear';
    const h = a.vrm.kit(),
      st = STYLES[WEAPONS[c.weapon].style],
      el = ELEMENT[elementOf(WEAPONS[c.weapon].style)],
      wear = OUTFITS[c.outfit],
      mine = !a.vrm.id(),
      own = a.vrm.isOwn(),
      acts: Record<string, () => void> = { back, go: () => (this.editing ? a.settle() : a.go(c)) };
    for (const tab of ['arms', 'wear', 'color'] as const)
      acts[`tab-${tab}`] = () => {
        this.tab = tab;
        pick(c);
      };
    for (const weapon of STARTERS)
      acts[weapon] = () => pick({ ...c, weapon, element: elementOf(WEAPONS[weapon].style) });
    Object.assign(
      acts,
      this.vrmActs(a, () => pick(c)),
    );
    const sets = this.editing ? a.sets() : OUTFIT_IDS;
    for (const outfit of sets)
      acts[outfit] = () => {
        a.vrm.own(false);
        pick({ ...c, outfit });
      };
    const cell = (id: string, on: boolean, label: string, inside: string, look = '') =>
        `<button class="btn arm${on ? ' on' : ''}" data-a="${id}" aria-label="${label}"${look}>${inside}</button>`,
      meter = (t: string, v: number) =>
        `<span>${t}</span><u><s style="width:${Math.round(Math.min(1, v) * 100)}%"></s></u>`,
      tab = (id: string, label: string, now: string) =>
        `<button class="btn tab${this.tab === id ? ' on' : ''}" data-a="tab-${id}">${label}${now}</button>`,
      power = st.attack.dmg / 54,
      crush = Math.max(...st.techs.map((m) => m.crush)) / 12;
    const [list, about] = {
      arms: [
        STARTERS.map((k) => cell(k, k === c.weapon, WEAPONS[k].name, glyph(WEAPONS[k].style, 'light'))),
        `<h3>${st.name}</h3><p class="say">${st.note}</p><p class="say">属性：${c.weapon === 'psy' ? '術ごとに全属性' : `${el.mark}　${el.note}`}</p><div class="meters">${meter('速さ', (st.quick - 0.7) / 0.5)}${meter('威力', power)}${meter('崩し', crush)}</div>`,
      ],
      wear: [
        [
          ...sets.map((k) => cell(k, (mine || !own) && k === c.outfit, OUTFITS[k].name, OUTFITS[k].name)),
          ...(mine ? [] : [cell('vrm-own', own, 'モデルの服', 'モデルの服')]),
        ],
        mine
          ? '<p class="say">自分のVRMは丸ごと着るので、服装は見た目に出ない。効果は付く</p>'
          : own
            ? '<p class="say">見た目だけモデルの服にする。効果は、選んである服装のまま</p>'
            : `<h3>${wear.name}「${wear.skill}」</h3><p class="say">${suitText(c.outfit).join('　')}</p><div class="meters">${this.body(
                h,
                c.outfit,
              )
                .map(([t, v]) => meter(t, v))
                .join('')}</div>`,
      ],
      color: [[], ''],
    }[this.tab] as [string[], string];
    this.open(
      `<div class="plate"><em class="en">${h.en}</em><b>${mine ? '自分のVRM' : `${h.name}<small>${h.read}</small>`}</b><span>${mine ? '' : `${h.job}　${h.note}`}</span></div><div class="to-side who">${AVATAR_IDS.map((k) => `<button class="btn face${k === a.vrm.id() ? ' on' : ''}" data-a="vrm-${k}" aria-label="${AVATARS[k].name}"><img src="${shot(k)}" alt=""></button>`).join('')}<button class="btn face own${mine ? ' on' : ''}" data-a="vrm-pick">自分の<br>VRM</button></div>
      <div class="to-side tabs">${this.editing ? '' : tab('arms', '武器', '')}${tab('wear', '服装', '')}${tab('color', 'カラー', '')}</div>
      <div class="to-side arms n${list.length}${this.tab === 'arms' ? '' : ' words'}">${list.join('')}</div>
      <div class="to-side about">${about}</div>
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn main" data-a="go">${this.editing ? 'この姿に決める' : c.plus ? '強くて出勤' : 'この人で出勤'}</button></div>`,
      'pick',
      acts,
    );
    if (this.tab === 'color') this.fill('.about', a);
  }
  /** カラーパレットを置く */
  private fill(at: string, a: MenuActions) {
    document.querySelector(`.sheet ${at}`)!.replaceChildren(new Palette(a.vrm.colors, a.vrm.paint).el);
  }
  /** 主人公と服装を合わせた体の強さ。0〜1 の目盛り */
  private body(h: AvatarDef, outfit: OutfitId): [string, number][] {
    const o = OUTFITS[outfit];
    return [
      ['体力', (100 + h.hp + o.hp) / 160],
      ['足', (h.speed * o.speed - 0.8) / 0.5],
      ['威力', (h.power * o.power - 0.7) / 0.6],
      ['守り', (1.35 - o.taken) / 0.55],
    ];
  }
  /** 今の武器の技表 */
  private moves(back: () => void) {
    const id = this.today().life.gear,
      st = STYLES[WEAPONS[id].style];
    const rank = this.today().life.arms[id]?.rank ?? 1;
    this.open(
      `<h2>技表</h2><p><b class="rk">${st.name}</b>　${st.note}</p><div class="combos arts">${moveList(
        WEAPONS[id].style,
      )
        .map(
          ([k, n, note, need, read]) =>
            `<span>${k}</span><b class="${need > rank ? 'yet' : ''}">${n}<small>${need > rank ? `レベル${need}で覚える` : `${read ? `${read}<br>` : ''}${note}`}</small></b>`,
        )
        .join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back },
    );
  }
  /** 右の縦の札から、その画面を直に開く */
  shortcut(k: RailKey, a: MenuActions, back: () => void) {
    if (k === 'brew') this.brew(this.today().life, a.forge, back);
    else this.gear(a, back, k, true);
  }
  /** 案内で洋装店を開く。買いやすい上着の棚から見せる */
  dress(...a: Parameters<Ui['closet']>) {
    this.shelf = 'top';
    this.closet(...a);
  }
  /** 案内の間、押す所を光らせる */
  coach(on: boolean) {
    document.getElementById('app')!.classList.toggle('coached', on);
  }
  /** 装備：武器・服装・結晶盤を、下の札で行き来する */
  gear(a: MenuActions, back: () => void, tab: GearTab = 'arms', direct = false) {
    const l = this.today().life;
    if (tab === 'board' && !boardOpen(l)) {
      this.toast('結晶盤は、まだ眠っている。3週目の朝に目を覚ます', 2.2);
      if (direct) back();
      return;
    }
    const bar = {
      html: this.gearBar(tab),
      acts: Object.fromEntries(
        (['arms', 'wear', 'board', 'body'] as const).map((k) => [
          `gear-${k}`,
          () => k !== tab && this.gear(a, back, k),
        ]),
      ) as Record<string, () => void>,
    };
    if (tab === 'arms' && l.merged) {
      delete l.merged;
      window.setTimeout(
        () => this.toast('武器を5つにまとめ、良い能力を引き継いだ。残りとジェムはお金で返した', 5),
        300,
      );
    }
    if (tab === 'wear') return this.closet(l, a.wear, bar, back);
    if (tab === 'body') return this.ability(l, bar, back);
    if (tab === 'board') return this.crystal(l, a.forge.light, bar, back);
    const acts: Record<string, () => void> = {
      ...bar.acts,
      back,
      forge: () => this.forge(l, a.forge, () => this.gear(a, back)),
    };
    for (const id of l.owned)
      acts[id] = () => {
        if (l.gear === id) return;
        a.carry(id);
        this.gear(a, back);
      };
    this.open(
      `<h2>武器</h2><p>押すと持ち替える。お金でレベルを上げ、猫錬金で能力を付ける</p><div class="grid one">${[l.gear, ...l.owned.filter((q) => q !== l.gear)].map((id) => `<button class="btn item pic${l.gear === id ? ' now' : ''}" data-a="${id}">${this.held(l, id)}<em>${l.gear === id ? '装備中　' : ''}Lv${armState(l, id).rank}</em>${this.chips(l, id)}</button>`).join('')}</div>${bar.html}<button class="btn main" data-a="forge">${armName(l, l.gear)}を鍛える<small>レベル・派生・能力</small></button><button class="btn" data-a="back">もどる</button>`,
      'dark',
      acts,
    );
  }
  /** 武器の絵と名前 */
  private held(l: Life, id: GearId) {
    const q = armOf(armState(l, id), id);
    return `${this.art(id, q.kind, q.tier)}<b>${armName(l, id)}</b>`;
  }
  /** 付いている能力と、空いている枠。装備中の武器は、効き目の文まで出す */
  private chips(l: Life, id: GearId) {
    const s = armState(l, id),
      free = slotsOf(s) - s.fx.length,
      none = free > 0 ? `<i class="fx none">空き枠${free > 1 ? `×${free}` : ''}</i>` : '';
    return l.gear === id && s.fx.length
      ? `<small class="fxs">${this.effects(s.fx, true)}${none ? `<span>${none}</span>` : ''}</small>`
      : `<small>${this.effects(s.fx)}${none}</small>`;
  }
  /** 戦いの途中の持ち替え。服と結晶盤は、終わってから */
  private swap(a: MenuActions, back: () => void) {
    const l = this.today().life,
      acts: Record<string, () => void> = { back };
    for (const id of l.owned)
      acts[id] = () => {
        if (l.gear === id) return;
        a.carry(id);
        this.swap(a, back);
      };
    this.open(
      `<h2>武器</h2><p>服と結晶盤は、喧嘩のあとで</p><div class="grid one">${[l.gear, ...l.owned.filter((q) => q !== l.gear)].map((id) => `<button class="btn item pic${l.gear === id ? ' now' : ''}" data-a="${id}">${this.held(l, id)}<em>${l.gear === id ? '装備中' : `Lv${armState(l, id).rank}`}</em>${this.chips(l, id)}</button>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark',
      acts,
    );
  }
  /** VRM のボタン。読み込みが終わったら、開いている画面を描き直す */
  private vrmActs(a: MenuActions, again: () => void): Record<string, () => void> {
    this.redraw = again;
    return {
      'vrm-pick': () => a.vrm.pick(),
      'vrm-own': () => a.vrm.own(true),
      ...Object.fromEntries(AVATAR_IDS.map((k) => [`vrm-${k}`, () => a.vrm.take(k)])),
    };
  }
  private redraw: () => void = () => {};
  /** 見た目を選ぶ画面を開いていれば、描き直す */
  vrmChanged() {
    if (document.querySelector('[data-a^=vrm]')) this.refresh(this.redraw);
  }
  /** キャラと色を替える */
  private guise(a: MenuActions, back: () => void) {
    const now = a.vrm.id(),
      item = (id: string, name: string, on: boolean, note: string) =>
        `<button class="btn item" data-a="${id}"><b>${name}</b><em>${on ? '使用中' : ''}</em><small>${note}</small></button>`;
    this.open(
      `<h2>姿</h2><div class="grid three">${AVATAR_IDS.map((k) => item(`vrm-${k}`, AVATARS[k].name, now === k, AVATARS[k].note)).join('')}${item('vrm-pick', '自分のVRM', !now, '端末にある3Dモデルを使う')}</div><h3>カラー</h3><div class="paints"></div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back, ...this.vrmActs(a, () => this.guise(a, back)) },
    );
    this.fill('.paints', a);
  }
  /** 属性の説明。武器ごとに決まっていて、弱点を突くには武器を持ち替える */
  private imbue(back: () => void) {
    const by = (id: string) =>
      STARTERS.filter((g) => g !== 'psy' && elementOf(WEAPONS[g].style) === id).map(
        (g) => STYLES[WEAPONS[g].style].name,
      );
    this.open(
      `<h2>属性</h2><p>武器ごとに決まっている。強敵の弱点は体力の上に出て、合わせると威力が1.35倍</p><div class="grid one">${ELEMENT_IDS.map((id) => `<div class="btn item"><b><i class="mark">${ELEMENT[id].mark}</i>${ELEMENT[id].name}</b><em>${[...by(id), '魔導書の術'].join('・')}</em><small>${ELEMENT[id].note}</small></div>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back },
    );
  }
  /** fight は戦いの間、flee は逃げられるとき */
  pauseMenu(a: MenuActions, s: Settings, fight = false, flee = false) {
    const again = () => this.pauseMenu(a, s, fight, flee);
    this.open(
      `<h2>${fight ? '小休憩' : 'メニュー'}</h2><div class="row"><button class="btn" data-a="q">状況</button><button class="btn" data-a="set">設定</button></div>${fight ? '<div class="row"><button class="btn" data-a="mv">技表</button><button class="btn" data-a="arm">武器を替える</button></div>' : '<div class="row"><button class="btn" data-a="saga">物語</button><button class="btn" data-a="brew">猫錬金</button><button class="btn" data-a="cat">猫</button></div><div class="row big"><button class="btn" data-a="bag">持ち物</button><button class="btn" data-a="mv">技表</button></div><div class="row big"><button class="btn" data-a="arm">武器</button><button class="btn" data-a="wear">服装</button><button class="btn" data-a="orb">結晶盤</button></div>'}${flee ? '<button class="btn" data-a="flee">逃げる</button>' : ''}<button class="btn main" data-a="res">${fight ? '戦いに戻る' : 'もどる'}</button>`,
      'dim menu',
      {
        res: () => a.resume(),
        flee: () => a.flee(),
        bag: () => a.bag(again),
        mv: () => this.moves(again),
        arm: () => (fight ? this.swap(a, again) : this.gear(a, again, 'arms')),
        wear: () => this.gear(a, again, 'wear'),
        orb: () => this.gear(a, again, 'board'),
        cat: () => this.cats(this.today().life, a.cat, false, again),
        brew: () => this.brew(this.today().life, a.forge, again),
        saga: () => this.tale(again),
        q: () => this.report1(again),
        set: () => this.settings(a, s, again, true),
      },
    );
  }
  private rows(l: Life) {
    return (
      l.log
        .map(
          (r) =>
            `<span>${r.label}</span><b>${r.pay ? yen(r.pay, true) : ''}${r.rating ? ` <i>評価${signed(r.rating)}</i>` : ''}</b>`,
        )
        .join('') || '<span>まだ何も起きていない</span><b></b>'
    );
  }
  /** 物語のあらすじと、集めた証拠 */
  tale(back: () => void) {
    const l = this.today().life,
      s = SAGA[l.saga.at],
      clues = cluesOf(l),
      ch = s?.ch ?? CHAPTERS.length + 1;
    this.open(
      `<h2>押していない判</h2><p>${s ? `<b class="rk">第${'一二三四五六'[ch - 1]}章 ${CHAPTERS[ch - 1][0]}</b><br>次：${s.goal}${sagaNow(l) ? '' : '（次の出勤日から）'}` : '<b class="rk">完結</b><br>専務の不正と、ドロン倉庫の脱税を暴いた'}</p><h3>これまで</h3><div class="help">${
        CHAPTERS.slice(0, ch - 1)
          .map(([t, n], i) => `<b>${i + 1}章</b><span>${t}：${n}</span>`)
          .join('') || '<b>序</b><span>まだ、何も起きていない</span>'
      }</div><h3>証拠</h3><div class="help">${clues.map(([t, n], i) => `<b>${i + 1}</b><span>${t}：${n}</span>`).join('') || '<b>―</b><span>まだ無い</span>'}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
  private report1(back: () => void) {
    const { life: l, goal } = this.today();
    this.open(
      `<h2>${dateOf(l.day).text}</h2><p>第${weekOf(l.day)}週 / ${WEEKS}週　${titleOf(l.rating)}${goal ? `<br>今やること：${goal}` : ''}</p><div class="stats"><span>結晶盤</span><b>${l.web.length} / ${NODES.length}</b><span>月給</span><b>${yen(l.pay)}</b><span>評価</span><b>${l.rating} / 100</b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>能力</span><b class="sk">${this.total(
        l,
      )
        .slice(0, 5)
        .map((q) => `${q.name}${q.v}`)
        .join(
          ' ',
        )}</b><span>武器・属性</span><b class="sk">${armName(l, l.gear)}・${ELEMENT[l.element].name}</b><span>服装</span><b class="sk">${OUTFITS[l.outfit].name}「${OUTFITS[l.outfit].skill}」</b></div><h3>今日の出来事</h3><div class="stats log">${this.rows(l)}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark',
      { back },
    );
  }
  /** 自宅。札は5つで、押すと中身が開く。身支度や設定は、右上の「メニュー」にまとめる */
  day(a: MenuActions, l: Life, st: RunStats, n: NightActions, s: Settings) {
    const again = () => this.day(a, l, st, n, s),
      last = l.day >= LIFE.days,
      next = dateOf(nextOf(l.day)),
      left = actsLeft(l),
      washed = l.washed === l.day,
      ate = l.ate === l.day,
      seen = l.watched === l.day,
      lazed = l.lazed === l.day,
      music = !screenOf(l.room),
      baths = restsLeft(l),
      cares = caresLeft(l),
      acts: Record<string, () => void> = {
        ...Object.fromEntries(
          (Object.keys(RAIL) as RailKey[]).map((k) => [`rail-${k}`, () => this.shortcut(k, a, again)]),
        ),
        yes: () => n.sleep(),
        no: () => {
          this.leafAt = null;
          again();
        },
      },
      rest = [
        left && `鍛錬あと${left}回`,
        baths && `リフレッシュあと${baths}回`,
        cares && `猫の世話あと${cares}回`,
      ].filter(Boolean);
    this.hub(
      {
        title: `自宅・夜${a.testing() ? '（テスト）' : ''}`,
        note: `${dateOf(l.day).text}　第${weekOf(l.day)}週<br>${yen(l.money)}${l.debt ? `　借金 ${yen(l.debt)}` : ''}<br>${tiredText(l)}`,
      },
      [
        {
          id: 'train',
          name: '鍛錬',
          note: left ? `あと${left}回` : '終わり',
          body: this.drills(l, acts, (k) => n.train(k)),
        },
        {
          id: 'fresh',
          name: 'リフレッシュ',
          note: baths ? `あと${baths}回` : '終わり',
          body: this.links(
            [
              {
                id: 'wash',
                name: 'シャワー',
                note: washed
                  ? '今日はもう浴びた'
                  : `疲労-${FATIGUE.rest.shower}　やる気+${TRAIN.shower.zeal}<br>鍛錬1回の伸び+${TRAIN.shower.gain}`,
                done: washed || !baths,
                go: () => n.shower(),
              },
              {
                id: 'cook',
                name: `料理 ${yen(TRAIN.meal.yen)}`,
                note: ate ? '今日はもう食べた' : `疲労-${FATIGUE.rest.meal}　HP+${TRAIN.meal.heal * 100}%`,
                done: ate || !baths,
                go: () => n.cook(),
              },
              {
                id: 'tv',
                name: music ? 'レコードを聴く' : 'テレビを見る',
                note: seen
                  ? music
                    ? '今日はもう聴いた'
                    : '今日はもう見た'
                  : `疲労-${FATIGUE.rest.tv}　やる気+${TRAIN.tv.zeal}`,
                done: seen || !baths,
                go: () => n.watch(),
              },
              {
                id: 'cuddle',
                name: '猫とゴロゴロする',
                note: lazed ? '今日はもう満足' : `疲労-${FATIGUE.rest.cuddle}　なつき度+${TRAIN.cuddle.bond}`,
                done: lazed || !baths,
                go: () => n.cuddle(),
              },
            ],
            acts,
          ).replace('hub-links', 'hub-links two'),
        },
        {
          id: 'cat',
          name: '猫の世話',
          note: cares ? `あと${cares}回` : '終わり',
          body: this.careList(l, a.cat, acts, () => this.paws(l, a.cat, again)),
        },
        { id: 'room', name: '模様替え', note: '', go: () => this.decorate(l, a.room, again) },
        last
          ? { id: 'sleep', name: '一年を振り返る', note: '', go: () => a.nextDay(false) }
          : {
              id: 'sleep',
              name: '寝る',
              note: '次の週へ',
              body: `<div class="hub-ask"><b>本当に寝ますか？</b><p>週末は自動で過ぎ、${next.text}の朝になります${rest.length ? `<br>残り：${rest.join('・')}` : ''}</p><div class="hub-links two"><button class="btn main" data-a="yes">寝る</button><button class="btn" data-a="no">まだ寝ない</button></div></div>`,
            },
      ],
      this.links(
        [
          { id: 'bag', name: '持ち物', note: '', go: () => a.bag(again) },
          { id: 'shop', name: '買い物', note: l.debt ? '返済' : '', go: () => this.shop(l, n, a.wear, again) },
          { id: 'log', name: '記録', note: '', go: () => this.diary(a, l, st, again) },
          { id: 'set', name: '設定', note: '', go: () => this.settings(a, s, again, true) },
          ...(a.testing() ? [{ id: 'end', name: 'テストを終える', note: '', go: () => a.tests() }] : []),
        ],
        acts,
      ).replace('hub-links', 'hub-links two'),
      acts,
      again,
      railHtml('data-a', l),
    );
  }
  /** 猫の世話の結果。動きに重ねて、レベルと変わった所を出す */
  catGrown(l: Life, title: string, said: string, was: CatState, go: () => void) {
    const up = myCat(l).lv - was.lv,
      got = this.learnt(l, was);
    this.grown(
      l,
      title,
      `${up ? `<b class="rk">レベルが${up}上がった！</b>` : said}${got.length ? `<br><b class="rk">${got.join('<br>')}</b>` : ''}`,
      [],
      this.catGains(l, was),
      [{ text: 'もどる', go }],
      `<div class="to-side">${this.catBar(l, was)}</div>`,
    );
  }
  /** 仕事の成果。押すまで次へ進まない */
  judged(v: Verdict, next: string, go: () => void) {
    this.open(
      `<h2>仕事の成果</h2><div class="verdict ${v.good ? 'good' : 'bad'}">${verdictHtml(v)}</div><button class="btn main" data-a="ok">${next}</button>`,
      'dim judged',
      { ok: go },
    );
  }
  /** 今日の増減と出来事 */
  private diary(a: MenuActions, l: Life, st: RunStats, back: () => void) {
    const dp = l.pay - l.start.pay,
      dr = l.rating - l.start.rating;
    this.open(
      `<h2>今日の記録</h2><p>${dateOf(l.day).text}　第${weekOf(l.day)}週 / ${WEEKS}週　<b class="rk">${titleOf(l.rating)}</b></p><div class="stats"><span>月給</span><b>${yen(l.pay)} <i class="${dp < 0 ? 'down' : 'up'}">${dp ? yen(dp, true) : '±0'}</i></b><span>評価</span><b>${l.rating} <i class="${dr < 0 ? 'down' : 'up'}">${dr ? signed(dr) : '±0'}</i></b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>早退させた人（累計）</span><b>${st.kills}人</b></div><h3>今日の出来事</h3><div class="stats log">${this.rows(l)}</div><button class="btn main" data-a="back">もどる</button><button class="btn" data-a="t">保存してタイトルへ</button>`,
      'dark day',
      { back, t: () => a.title() },
    );
  }
  private owe(l: Life) {
    return l.debt ? `<span>借金</span><b class="owe">${yen(l.debt)}</b>` : '';
  }
  /** 急な出費の知らせ */
  bill(l: Life, pay: () => void) {
    const b = l.bill!,
      rest = Math.max(0, b.cost - l.money);
    this.open(
      `<h2>急な出費！</h2><p><b class="rk">${b.label}</b><br>${b.text}</p><div class="stats"><span>請求額</span><b>${yen(b.cost)}</b><span>所持金</span><b>${yen(l.money)}</b>${rest ? `<span>足りない分</span><b class="owe">${yen(rest)}</b>` : ''}</div><button class="btn main" data-a="p">${rest ? `借金して払う<small>次の出勤日から取り立てが来る。利息は1週ごとに${Math.round(DEBT.interest * 100)}%</small>` : '払う'}</button>`,
      'dim day',
      { p: pay },
    );
  }
  /** 服の通販と、借金の返済 */
  private shop(l: Life, n: NightActions, dress: WearActions, back: () => void) {
    this.open(
      `<h2>服と返済</h2><p>所持金 <b class="rk">${yen(l.money)}</b></p><div class="grid one">${l.debt ? `<button class="btn item" data-a="repay"><b>借金を返す</b><em class="owe">${yen(l.debt)}</em><small>${l.money >= l.debt ? '全額返せる' : `手持ちの${yen(l.money)}だけ返す`}</small></button>` : ''}<button class="btn item" data-a="dress"><b>服の通販</b><em>見る</em><small>上着・パンツ・スカート・飾り</small></button></div><button class="btn main" data-a="back">もどる</button>`,
      'dark',
      {
        back,
        dress: () => this.closet(l, dress, null, () => this.shop(l, n, dress, back)),
        repay: () => {
          if (n.repay()) this.shop(l, n, dress, back);
          else this.toast('お金が足りない', 1.6);
        },
      },
    );
  }
  help(a: MenuActions, back: () => void) {
    this.open(
      `<h2>操作説明</h2><div class="help">${TEXT.help.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn" data-a="pr">その場で練習する</button><button class="btn" data-a="mv">技表</button><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { pr: () => a.practice(), mv: () => this.moves(() => this.help(a, back)), back },
    );
  }
  /** play は遊んでいる途中か。操作の説明・姿・やり直し・終了も、ここにまとめる */
  settings(a: MenuActions, s: Settings, back: () => void, play = false) {
    const sw = (
      k: 'voice' | 'shake' | 'vibrate' | 'leftHand' | 'fxaa' | 'fps',
      label: string,
      on = 'オン',
      off = 'オフ',
    ) =>
      `<div class="set">${label}<button class="btn sw ${s[k] ? 'on' : ''}" data-a="${k}">${s[k] ? on : off}</button></div>`;
    const lv = Math.round(s.volume * 5),
      draw = () => {
        const at = this.sheet?.el.querySelector('.main')?.scrollTop ?? 0;
        a.settings(s);
        this.settings(a, s, back, play);
        // 押した行が画面から逃げないよう、送った位置を保つ
        this.sheet!.el.querySelector('.main')!.scrollTop = at;
      },
      acts: Record<string, () => void> = {
        back,
        help: () => this.help(a, () => this.settings(a, s, back, play)),
        mark: () => this.imbue(() => this.settings(a, s, back, play)),
        hair: () => this.guise(a, () => this.settings(a, s, back, play)),
        retry: () => a.reload(),
        title: () => a.title(),
        cred: () => this.credits(() => this.settings(a, s, back, play)),
        full: () => {
          void (
            document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
          ).then(draw, () => this.toast('この環境では全画面にできません', 1.8));
        },
        fps: () => {
          s.fps = !s.fps;
          draw();
        },
        fxaa: () => {
          s.fxaa = !s.fxaa;
          draw();
        },
        again: () => {
          a.renew();
          this.toast('画面を読み込み直しました', 1.6);
        },
        voice: () => {
          s.voice = !s.voice;
          draw();
        },
        shake: () => {
          s.shake = !s.shake;
          draw();
        },
        vibrate: () => {
          s.vibrate = !s.vibrate;
          draw();
        },
        leftHand: () => {
          s.leftHand = !s.leftHand;
          draw();
        },
        check: () => {
          nextCheck();
          draw();
        },
        panel: () => {
          CHECK.panel = !CHECK.panel;
          draw();
        },
        cap: () => {
          s.cap = CAPS[(CAPS.indexOf(s.cap) + 1) % CAPS.length];
          draw();
        },
      };
    const KINDS = Object.keys(PARTS) as PartKey[];
    for (const k of KINDS)
      acts[`q-${k}`] = () => {
        s.parts[k] = (s.parts[k] === 1 ? 3 : s.parts[k] - 1) as Grade3;
        draw();
      };
    const GLOSS = ['肌', '髪（天使の輪）', '服'];
    GLOSS.forEach((_, i) => {
      acts[`g${i}`] = () => {
        s.gloss[i] = (s.gloss[i] + 1) % 4;
        draw();
      };
    });
    for (let i = 0; i <= 5; i++)
      acts[`v${i}`] = () => {
        s.volume = i / 5;
        draw();
      };
    this.open(
      `<h2>設定</h2>${sw('leftHand', '利き手（画面を左右反転）', '左利き', '右利き')}<div class="set">音量<div class="vol">${[0, 1, 2, 3, 4, 5].map((i) => `<button class="${i && i <= lv ? 'on' : ''}" data-a="v${i}">${i}</button>`).join('')}</div></div>${sw('voice', '声')}${KINDS.map((k) => `<div class="set">画質：${PARTS[k]}<button class="btn sw on" data-a="q-${k}">${GRADE3[s.parts[k]]}</button></div>`).join('')}<div class="set">上限fps<button class="btn sw on" data-a="cap">${s.cap}</button></div>${sw('fxaa', '輪郭をなめらかに（FXAA）')}${sw('fps', 'fpsの表示')}${sw('shake', '画面揺れ')}${sw('vibrate', '振動（対応端末のみ）')}${document.fullscreenEnabled ? `<div class="set">全画面<button class="btn sw ${document.fullscreenElement ? 'on' : ''}" data-a="full">${document.fullscreenElement ? 'オン' : 'オフ'}</button></div>` : ''}${GLOSS.map((t, i) => `<div class="set">ツヤ：${t}<button class="btn sw ${s.gloss[i] ? 'on' : ''}" data-a="g${i}">${['なし', '控えめ', '標準', '強め'][s.gloss[i]]}</button></div>`).join('')}<div class="set">動きの確認<button class="btn sw ${CHECK.now === 'off' ? '' : 'on'}" data-a="check">${CHECKS[CHECK.now]}</button></div>${`<div class="set">武器と動きの表示<button class="btn sw ${CHECK.panel ? 'on' : ''}" data-a="panel">${CHECK.panel ? 'オン' : 'オフ'}</button></div>`}<div class="row"><button class="btn" data-a="again">画面を再読み込み</button><button class="btn" data-a="cred">素材の出典</button></div>${play ? '<div class="row"><button class="btn" data-a="help">操作</button><button class="btn" data-a="mark">属性</button><button class="btn" data-a="hair">姿</button></div><div class="row"><button class="btn" data-a="retry">保存から再開</button><button class="btn" data-a="title">タイトルへ</button></div>' : ''}<button class="btn main" data-a="back">もどる</button>`,
      'dark',
      acts,
    );
  }
  /** 素材の出典。README を見ない人にも伝わるように、ゲームの中にも出す */
  private credits(back: () => void) {
    this.open(
      `<h2>素材の出典</h2><div class="help">${TEXT.credits.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { back },
    );
  }
  /** fight は戦いに負けたとき */
  gameOver(a: MenuActions, fight: boolean) {
    this.open(
      `<h2>本日は体調不良</h2><p>目が回った…。少し休めば大丈夫。</p><button class="btn main" data-a="r">${fight ? 'もう一度戦う' : 'すぐに復帰する'}</button>${fight ? `<button class="btn" data-a="l">${a.testing() ? 'テストモードへ戻る' : '保存した所から'}</button>` : ''}<button class="btn" data-a="t">タイトルへ</button>`,
      'dim',
      { r: () => a.retry(), l: () => (a.testing() ? a.tests() : a.reload()), t: () => a.title() },
    );
  }
  private cards(times: Partial<Record<BossId, number>>) {
    const im = this.portraits();
    return `<div class="cards">${BOSS_ORDER.map((id) => {
      const t = times[id],
        b = BOSSES[id];
      return t === undefined
        ? `<div class="card un"><span class="pic"><img src="${im[id]}" alt=""></span><div><span class="no">？</span></div></div>`
        : `<div class="card"><span class="pic"><img src="${im[id]}" alt=""></span><div>${b.callName}<br>${b.realName}<br><em>${secText(t)}</em></div></div>`;
    }).join('')}</div>`;
  }
  private roster(back: () => void) {
    this.open(
      `<h2>エグゼクティブ名簿</h2><p>殴り倒すと正体が明らかになる（最短記録）</p>${this.cards(this.rosterTimes())}<button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back },
    );
  }
  rosterTimes: () => Partial<Record<BossId, number>> = () => ({});
  result(a: MenuActions, st: RunStats, l: Life, r: { rank: string; comment: string }, title: string) {
    const m = l.sum,
      el = this.open(
        `<h2>365日 勤務報告書</h2><div id="rank"><b>${r.rank}</b><span>${title}<br>${r.comment}</span></div>
      <div class="stats"><span>最終の月給</span><b>${yen(l.pay)}</b><span>評価</span><b>${l.rating} / 100</b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>能力</span><b class="sk">${this.total(
        l,
      )
        .slice(0, 5)
        .map((q) => `${q.name}${q.v}`)
        .join(
          ' ',
        )}</b><span>やり遂げた仕事</span><b>${m.jobs}件（大成功${m.great}）</b><span>断った / 失敗した</span><b>${m.refuse}件 / ${m.fail}件</b><span>殴った上司 / 同僚 / 街の人</span><b>${m.punch} / ${m.mate} / ${m.street}</b><span>遅刻 / 残業</span><b>${m.late}回 / ${m.overtime}回</b><span>器物損壊額</span><b>${yen(st.damageCost)}</b></div>
      ${this.cards(st.bossTimes)}<button class="btn main" data-a="again">もう一年働く</button><button class="btn" data-a="title">タイトルへ</button>`,
        'dark res',
        { again: () => a.start(l.plus), title: () => a.title() },
      );
    el.querySelector('#rank b')!.animate(
      [
        { transform: 'scale(4) rotate(20deg)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 260, delay: 350, fill: 'backwards', easing: 'ease-in' },
    );
  }
}
