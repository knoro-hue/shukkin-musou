import { DYE_IDS, DYES, type DyeId } from '../config/dyes';
import { AVATAR_IDS, AVATARS, type AvatarId } from '../config/avatars';
import { HAIR_IDS, HAIRS, type HairId } from '../config/hairs';
import { CHECK, CHECKS, nextCheck } from '../config/check';
import { LEVEL } from '../config/battle';
import { need } from '../life/level';
import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { WORLD } from '../config/world';
import type { RunStats, Settings } from '../save/save';
import { DEBT, lessonFee, SHOP, SKILL_MAX, SKILLS, type SkillId } from '../config/grow';
import {
  HERO_IDS,
  HEROES,
  OUTFIT_IDS,
  OUTFITS,
  STARTERS,
  type Choice,
  type HeroId,
  type OutfitDef,
  type OutfitId,
} from '../config/heroes';
import { ELEMENT, ELEMENT_IDS, elementOf } from '../config/elements';
import { moveList, STYLES } from '../config/moves';
import { WEAPONS, type GearId } from '../config/weapons';
import { LIFE } from '../config/life';
import { REST_IDS, restNeed, RESTS, type RestId } from '../config/rest';
import { dateOf, isHoliday, nextOf, signed, titleOf, WEEKS, weekOf, yen, type Life } from '../life/life';
import { glyph, pawMark } from './glyphs';
import type { CatActions } from './catui';
import { GachaUi, type GachaActions } from './gachaui';
import type { RoomActions } from './roomui';
import { CHAPTERS, cluesOf, SAGA, sagaNow } from '../story/saga';
import { comfort } from '../life/room';
import type { ForgeActions } from './forge';
import { BREEDS, CAT_IDS, CATS, PAWS } from '../config/cats';

const secText = (s: number) =>
  s < 60 ? `${s.toFixed(1)}秒` : `${Math.floor(s / 60)}分${String(Math.floor(s % 60)).padStart(2, '0')}秒`;

/** 服装の増減を、変わる所だけ書く */
const stats = (o: OutfitDef) =>
  [
    o.hp && `体力${o.hp > 0 ? '+' : ''}${o.hp}`,
    o.speed !== 1 && `足の速さ${o.speed > 1 ? '+' : ''}${Math.round((o.speed - 1) * 100)}%`,
    o.power !== 1 && `威力${o.power > 1 ? '+' : ''}${Math.round((o.power - 1) * 100)}%`,
    o.taken !== 1 && `受けるダメージ${Math.round((o.taken - 1) * 100)}%`,
  ]
    .filter(Boolean)
    .join('　') || '増減なし';

/** 外から来た文字を、画面にそのまま出せる形にする */
const plain = (s: string) => s.slice(0, 24).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** 髪色のボタンに付ける色見本 */
const swatch = (k: DyeId) => (DYES[k].hex ? ` style="border-left:7px solid ${DYES[k].hex}"` : '');
export interface MenuActions {
  /** 武器を鍛える */ forge: ForgeActions;
  /** 猫の世話 */ cat: CatActions;
  /** 部屋の模様替え */ room: RoomActions;
  /** 福引 */ gacha: GachaActions;
  /** 持ち物を開く */ bag(back: () => void): void;
  /** 主人公選びへ / 選んで始める / 武器を持ち替える */ start(plus?: boolean): void;
  go(c: Choice): void;
  /** 題名から見た目を決める / 決めて題名へ戻る */ style(): void;
  settle(): void;
  /** 着替える */ wear(id: OutfitId): void;
  /** 髪型を替える */ cut(id: HairId): void;
  /** 3Dモデル：用意した中から選ぶ、ファイルを選ぶ、脱ぐ、着ているものの名前と、用意したものならその id */ vrm: {
    take(id: AvatarId): void;
    /** モデルの髪を借りる（空で返す） */ hair(id: AvatarId | ''): void;
    hairId(): string;
    /** モデルの服を着る */ own(on: boolean): void;
    isOwn(): boolean;
    /** 髪の色 */ dye(id: DyeId): void;
    dyeId(): DyeId;
    pick(): void;
    off(): void;
    name(): string;
    id(): string;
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
  /** 木人道場を開く */ dojo(): void;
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
  train(k: SkillId): boolean;
  buy(id: GearId, price: number): boolean;
  repay(): boolean;
}
/** メニューの中身：題名・主人公選び・設定・自宅・結果 */
export class Ui extends GachaUi {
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
      <div class="row"><button class="btn" data-a="style">キャラ設定</button><button class="btn" data-a="dojo">木人道場</button></div>
      <div class="row"><button class="btn" data-a="roster">幹部名簿</button><button class="btn" data-a="set">設定</button></div>`,
        '',
        {
          cont: () => a.continueRun(),
          other: () => a.other(),
          new: begin('new'),
          plus: begin('plus'),
          style: () => {
            this.tab = 'model';
            a.style();
          },
          dojo: () => a.dojo(),
          roster: () => this.roster(again),
          set: () => this.settings(a, s, again),
        },
      );
  }
  /** 猫を選ぶ札を開いているか */
  /** 題名の「キャラ設定」から開いているか。武器と猫は、出勤するときに選ぶ */ editing = false;
  /** 髪型を選んでいるか */ get onHair() {
    return this.tab === 'hair' || this.tab === 'dye' || this.tab === 'model';
  }
  get onCats() {
    return this.tab === 'cat';
  }
  private tab: 'arms' | 'wear' | 'hair' | 'dye' | 'model' | 'cat' = 'arms';
  /** 主人公選び。左では選んだ人が武器の技を見せる。武器・属性・服装は札で切り替える */
  heroes(a: MenuActions, c: Choice, back: () => void, pick: (c: Choice) => void) {
    if (this.editing && (this.tab === 'arms' || this.tab === 'cat')) this.tab = 'model';
    const h = HEROES[c.hero],
      st = STYLES[WEAPONS[c.weapon].style],
      el = ELEMENT[elementOf(WEAPONS[c.weapon].style)],
      wear = OUTFITS[c.outfit],
      im = this.portraits(),
      worn = a.vrm.name(),
      mine = !!worn && !a.vrm.id(),
      own = !!a.vrm.id() && a.vrm.isOwn(),
      lent = (a.vrm.hairId() || a.vrm.id()) as AvatarId | '',
      acts: Record<string, () => void> = { back, go: () => (this.editing ? a.settle() : a.go(c)) };
    for (const tab of ['arms', 'wear', 'hair', 'dye', 'model', 'cat'] as const)
      acts[`tab-${tab}`] = () => {
        this.tab = tab;
        pick(c);
      };
    for (const hero of HERO_IDS) acts[hero] = () => pick({ ...c, hero });
    for (const weapon of STARTERS)
      acts[weapon] = () => pick({ ...c, weapon, element: elementOf(WEAPONS[weapon].style) });
    Object.assign(
      acts,
      this.vrmActs(a, () => pick(c)),
    );
    for (const outfit of OUTFIT_IDS)
      acts[outfit] = () => {
        a.vrm.own(false);
        pick({ ...c, outfit });
      };
    for (const hair of HAIR_IDS)
      acts[`hair-${hair}`] = () => {
        a.vrm.hair('');
        pick({ ...c, hair });
      };
    for (const cat of CAT_IDS) acts[`cat-${cat}`] = () => pick({ ...c, cat });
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
          ...OUTFIT_IDS.map((k) => cell(k, !own && k === c.outfit, OUTFITS[k].name, OUTFITS[k].name)),
          ...(a.vrm.id() ? [cell('vrm-own', own, 'モデルの服', 'モデルの服')] : []),
        ],
        mine
          ? '<p class="say">自分のVRMは丸ごと着るので、服装は見た目に出ない。効果は付く</p>'
          : own
            ? '<p class="say">見た目だけモデルの服にする。効果は、選んである服装のまま</p>'
            : `<h3>${wear.name}「${wear.skill}」</h3>${a.vrm.id() ? '' : `<p class="say">${wear.cloth}</p>`}<p class="say">${wear.note}</p><div class="meters">${this.body(
                c.hero,
                c.outfit,
              )
                .map(([t, v]) => meter(t, v))
                .join('')}</div>`,
      ],
      hair: [
        [
          ...(a.vrm.id()
            ? []
            : HAIR_IDS.map((k) => cell(`hair-${k}`, !a.vrm.hairId() && k === c.hair, HAIRS[k].name, HAIRS[k].name))),
          ...(mine ? [] : AVATAR_IDS.map((k) => cell(`vrmhair-${k}`, k === lent, AVATARS[k].name, AVATARS[k].name))),
        ],
        `<p class="say">${mine ? '自分のVRMを着ている間は、髪型は変わらない' : lent ? AVATARS[lent].hair : HAIRS[c.hair].note}</p>`,
      ],
      dye: [
        DYE_IDS.map((k) => cell(`dye-${k}`, k === a.vrm.dyeId(), DYES[k].name, DYES[k].name, swatch(k))),
        '<p class="say">髪とまゆの色。リボンなどの飾りは染まらない</p>',
      ],
      model: [
        [
          cell('vrm-off', !worn, '主人公', '主人公'),
          ...AVATAR_IDS.map((k) => cell(`vrm-${k}`, a.vrm.id() === k, AVATARS[k].name, AVATARS[k].name)),
          cell('vrm-pick', mine, '自分のVRM', '自分のVRM'),
        ],
        `<p class="say">${mine ? `${plain(worn)}を丸ごと使用中` : a.vrm.id() ? '髪型・髪色・服装は、別の札で替えられる' : '顔と髪をモデルに替える。体は主人公の服のまま。動きと強さも変わらない'}</p>`,
      ],
      cat: [
        CAT_IDS.map((k) => cell(`cat-${k}`, k === c.cat, CATS[k].name, CATS[k].name)),
        `<h3>${CATS[c.cat].name}</h3><p class="say">${BREEDS[CATS[c.cat].breed]}・${CATS[c.cat].coat}</p><p class="say">${CATS[c.cat].nature}</p><p class="say">${pawMark()}${PAWS[CATS[c.cat].best].name}：${PAWS[CATS[c.cat].best].note}</p>`,
      ],
    }[this.tab] as [string[], string];
    this.open(
      `<div class="plate"><em class="en">${h.en}</em><b>${h.name}</b><span>${h.job}</span></div><div class="to-side who">${HERO_IDS.map((k) => `<button class="btn face${k === c.hero ? ' on' : ''}" data-a="${k}" aria-label="${HEROES[k].name}"><img src="${im[k]}" alt=""></button>`).join('')}</div>
      <div class="to-side tabs">${this.editing ? '' : tab('arms', '武器', '')}${tab('wear', '服装', '')}${tab('model', '顔', '')}${tab('hair', '髪型', '')}${tab('dye', '髪色', '')}${this.editing ? '' : tab('cat', '猫', '')}</div>
      <div class="to-side arms n${list.length}${this.tab === 'arms' ? '' : ' words'}">${list.join('')}</div>
      <div class="to-side about">${about}</div>
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn main" data-a="go">${this.editing ? 'この姿に決める' : c.plus ? '強くて出勤' : 'この人で出勤'}</button></div>`,
      'pick',
      acts,
    );
  }
  /** 主人公と服装を合わせた体の強さ。0〜1 の目盛り */
  private body(hero: HeroId, outfit: OutfitId): [string, number][] {
    const h = HEROES[hero],
      o = OUTFITS[outfit];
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
            `<span>${k}</span><b class="${need > rank ? 'yet' : ''}">${n}<small>${need > rank ? `ランク${need}で覚える` : `${read ? `${read}<br>` : ''}${note}`}</small></b>`,
        )
        .join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back },
    );
  }
  /** 持っている武器の持ち替え */
  private carry(a: MenuActions, back: () => void) {
    const l = this.today().life,
      acts: Record<string, () => void> = { back, forge: () => this.forge(l, a.forge, () => this.carry(a, back)) };
    for (const id of l.owned)
      acts[id] = () => {
        if (l.gear !== id) {
          a.carry(id);
          this.carry(a, back);
        }
      };
    this.open(
      `<h2>持ち替え</h2><p>ほかの武器は、帰宅後の買い物で手に入る</p><div class="grid">${l.owned.map((id) => `<button class="btn item" data-a="${id}"><b>${WEAPONS[id].name}</b><em>${l.gear === id ? '装備中　' : ''}ランク${l.arms[id]?.rank ?? 1}</em><small>${STYLES[WEAPONS[id].style].note}</small></button>`).join('')}</div><button class="btn main" data-a="forge">鍛える</button><button class="btn" data-a="back">もどる</button>`,
      'dark wide',
      acts,
    );
  }
  /** 着替え */
  private wear(a: MenuActions, back: () => void) {
    const now = this.today().life.outfit;
    const acts: Record<string, () => void> = { back };
    for (const id of OUTFIT_IDS)
      acts[id] = () => {
        a.wear(id);
        this.wear(a, back);
      };
    this.open(
      `<h2>着替え</h2><p>${OUTFITS[now].name}：${stats(OUTFITS[now])}</p><div class="grid">${OUTFIT_IDS.map((id) => `<button class="btn item" data-a="${id}"><b>${OUTFITS[id].name}</b><em>${now === id ? '着用中' : OUTFITS[id].skill}</em><small>${OUTFITS[id].cloth}<br>${OUTFITS[id].note}</small></button>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      acts,
    );
  }
  /** VRM のボタン。読み込みが終わったら、開いている画面を描き直す */
  private vrmActs(a: MenuActions, again: () => void): Record<string, () => void> {
    this.redraw = again;
    return {
      'vrm-pick': () => a.vrm.pick(),
      'vrm-off': () => a.vrm.off(),
      'vrm-own': () => a.vrm.own(true),
      'vrm-suit': () => a.vrm.own(false),
      ...Object.fromEntries(AVATAR_IDS.map((k) => [`vrm-${k}`, () => a.vrm.take(k)])),
      ...Object.fromEntries(AVATAR_IDS.map((k) => [`vrmhair-${k}`, () => a.vrm.hair(k)])),
      ...Object.fromEntries(DYE_IDS.map((k) => [`dye-${k}`, () => a.vrm.dye(k)])),
    };
  }
  private redraw: () => void = () => {};
  /** 見た目を選ぶ画面を開いていれば、描き直す */
  vrmChanged() {
    if (document.querySelector('[data-a^=vrm],[data-a^=dye-],[data-a=tab-hair]')) this.refresh(this.redraw);
  }
  /** 髪型を替える */
  private cut(a: MenuActions, back: () => void) {
    const now = this.today().life.hair,
      { vrm } = a,
      worn = vrm.name(),
      face = vrm.id(),
      mine = !!worn && !face,
      acts: Record<string, () => void> = { back, ...this.vrmActs(a, () => this.cut(a, back)) },
      item = (id: string, name: string, on: boolean, note = '', look = '') =>
        `<button class="btn item" data-a="${id}"${look}><b>${name}</b><em>${on ? '使用中' : ''}</em><small>${note}</small></button>`,
      part = (title: string, list: string[]) => `<h3>${title}</h3><div class="grid three">${list.join('')}</div>`;
    for (const id of HAIR_IDS)
      acts[`hair-${id}`] = () => {
        vrm.hair('');
        a.cut(id);
        this.cut(a, back);
      };
    const faces = part('顔', [
        item('vrm-off', '主人公', !worn, '元の顔'),
        ...AVATAR_IDS.map((k) => item(`vrm-${k}`, AVATARS[k].name, face === k, AVATARS[k].note)),
        item('vrm-pick', '自分のVRM', mine, '端末にある3Dモデルを丸ごと使う'),
      ]),
      hairs = part('髪型', [
        ...(face
          ? []
          : HAIR_IDS.map((id) => item(`hair-${id}`, HAIRS[id].name, !vrm.hairId() && now === id, HAIRS[id].note))),
        ...AVATAR_IDS.map((k) => item(`vrmhair-${k}`, AVATARS[k].name, k === (vrm.hairId() || face), AVATARS[k].hair)),
      ]),
      dyes = part(
        '髪色',
        DYE_IDS.map((k) => item(`dye-${k}`, DYES[k].name, k === vrm.dyeId(), '', swatch(k))),
      ),
      bodies = part('体', [
        item('vrm-suit', '主人公の服', !vrm.isOwn(), '「服装」で選んだ服'),
        item('vrm-own', 'モデルの服', vrm.isOwn(), '見た目だけ替わる'),
      ]);
    this.open(
      `<h2>見た目</h2>${faces}${mine ? '' : hairs}${dyes}${face ? bodies : ''}<button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      acts,
    );
  }
  /** 属性の説明。武器ごとに決まっていて、弱点を突くには武器を持ち替える */
  private imbue(back: () => void) {
    const by = (id: string) =>
      STARTERS.filter((g) => g !== 'psy' && elementOf(WEAPONS[g].style) === id).map(
        (g) => STYLES[WEAPONS[g].style].name,
      );
    this.open(
      `<h2>属性</h2><p>武器ごとに決まっている。強敵の弱点は体力の上に出て、合わせると威力が1.35倍</p><div class="grid three">${ELEMENT_IDS.map((id) => `<div class="btn item"><b><i class="mark">${ELEMENT[id].mark}</i>${ELEMENT[id].name}</b><em>${[...by(id), '魔導書の術'].join('・')}</em><small>${ELEMENT[id].note}</small></div>`).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back },
    );
  }
  /** fight は戦いの間、flee は逃げられるとき */
  pauseMenu(a: MenuActions, s: Settings, fight = false, flee = false) {
    const again = () => this.pauseMenu(a, s, fight, flee);
    this.open(
      `<h2>小休憩</h2><button class="btn main" data-a="res">${fight ? '戦いに戻る' : '仕事に戻る'}</button>${flee ? '<button class="btn" data-a="flee">逃げる</button>' : ''}${fight ? '' : '<button class="btn" data-a="bag">持ち物</button>'}<div class="row"><button class="btn" data-a="mv">技表</button><button class="btn" data-a="arm">武器</button><button class="btn" data-a="wear">服装</button><button class="btn" data-a="hair">姿</button><button class="btn" data-a="mark">属性</button></div><div class="row"><button class="btn" data-a="gacha">福引</button><button class="btn" data-a="saga">物語</button><button class="btn" data-a="cat">猫</button><button class="btn" data-a="q">状況</button><button class="btn" data-a="help">操作</button></div><button class="btn" data-a="set">設定</button><div class="row"><button class="btn" data-a="retry">保存から再開</button><button class="btn" data-a="title">タイトルへ</button></div>`,
      'dim',
      {
        res: () => a.resume(),
        flee: () => a.flee(),
        bag: () => a.bag(again),
        mv: () => this.moves(again),
        arm: () => this.carry(a, again),
        wear: () => this.wear(a, again),
        hair: () => this.cut(a, again),
        mark: () => this.imbue(again),
        cat: () => this.cats(this.today().life, a.cat, false, again),
        gacha: () => this.gacha(this.today().life, a.gacha, again),
        saga: () => this.saga(again),
        q: () => this.report1(again),
        help: () => this.help(a, again),
        set: () => this.settings(a, s, again),
        retry: () => a.reload(),
        title: () => a.title(),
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
  private saga(back: () => void) {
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
      `<h2>${dateOf(l.day).text}</h2><p>第${weekOf(l.day)}週 / ${WEEKS}週　${titleOf(l.rating)}${goal ? `<br>今やること：${goal}` : ''}</p><div class="stats"><span>レベル</span><b>${l.lv}${l.lv < LEVEL.max ? ` <i>あと${need(l.lv) - l.exp}</i>` : ''}</b><span>月給</span><b>${yen(l.pay)}</b><span>評価</span><b>${l.rating} / 100</b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>能力</span><b class="sk">${this.skills(l)}</b><span>武器・属性</span><b class="sk">${WEAPONS[l.gear].name}・${ELEMENT[l.element].name}</b><span>服装</span><b class="sk">${OUTFITS[l.outfit].name}「${OUTFITS[l.outfit].skill}」</b></div><h3>今日の出来事</h3><div class="stats log">${this.rows(l)}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark',
      { back },
    );
  }
  /** 一日のまとめ */
  day(a: MenuActions, l: Life, st: RunStats, n1: NightActions, walk: () => void) {
    const again = () => this.day(a, l, st, n1, walk),
      off = isHoliday(l.day);
    const last = l.day >= LIFE.days,
      dp = l.pay - l.start.pay,
      dr = l.rating - l.start.rating;
    this.open(
      `<h2>${off ? '休日の夜' : 'おつかれさま'}</h2><p>${dateOf(l.day).text}　第${weekOf(l.day)}週 / ${WEEKS}週　<b class="rk">${titleOf(l.rating)}</b></p><div class="stats"><span>月給</span><b>${yen(l.pay)} <i class="${dp < 0 ? 'down' : 'up'}">${dp ? yen(dp, true) : '±0'}</i></b><span>評価</span><b>${l.rating} <i class="${dr < 0 ? 'down' : 'up'}">${dr ? signed(dr) : '±0'}</i></b><span>所持金</span><b>${yen(l.money)}</b>${off ? `<span>能力</span><b class="sk">${this.skills(l)}</b>` : ''}${this.owe(l) || off ? this.owe(l) : `<span>早退させた人（累計）</span><b>${st.kills}人</b>`}</div>
      <h3>今日の出来事</h3><div class="stats log">${this.rows(l)}</div>${last ? '<button class="btn main" data-a="go">一年を振り返る</button>' : `<div class="row four">${off ? '' : `<button class="btn" data-a="study">自分<small>${l.trained ? '済み' : '鍛える'}</small></button>`}<button class="btn" data-a="forge">武器<small>ランク${l.arms[l.gear]?.rank ?? 1}</small></button><button class="btn" data-a="cat">猫<small>${l.fed === l.day ? '満腹' : 'ごはん'}</small></button><button class="btn" data-a="shop">買い物<small>${l.debt ? '返済' : '武器'}</small></button><button class="btn" data-a="room">部屋<small>快適さ${comfort(l.room)}</small></button><button class="btn" data-a="gacha">福引<small>${l.gems >= 1000 ? '10回できる' : `ジェム${l.gems}`}</small></button></div><button class="btn main" data-a="walk">部屋を歩く</button><button class="btn" data-a="bed">寝る</button>`}<button class="btn" data-a="t">保存してタイトルへ</button>`,
      'dim day',
      {
        study: () => this.study(l, n1, again),
        shop: () => this.shop(l, n1, again),
        forge: () => this.forge(l, a.forge, again),
        cat: () => this.cats(l, a.cat, true, again),
        room: () => this.decorate(l, a.room, again),
        gacha: () => this.gacha(l, a.gacha, again),
        go: () => a.nextDay(false),
        walk,
        bed: () => this.bed(a, l, again),
        t: () => a.title(),
      },
    );
  }
  /** 寝て、次の週末か出勤日へ進む */
  bed(a: MenuActions, l: Life, back: () => void) {
    const off = isHoliday(l.day),
      n = dateOf(nextOf(l.day));
    this.open(
      `<h2>寝る</h2><p>${dateOf(l.day).text}　第${weekOf(l.day)}週 / ${WEEKS}週<br>次は ${n.text}　${off ? '新しい週の出勤日' : '週末。会社は休み'}</p><button class="btn main" data-a="go">${n.text} へ<small>${off ? `${WORLD.station}から歩いて出勤` : '過ごし方を選べる'}</small></button>${off ? '<button class="btn" data-a="near">会社の近くまで早送り</button>' : ''}<button class="btn" data-a="back">まだ起きている</button>`,
      'dim day',
      { go: () => a.nextDay(false), near: () => a.nextDay(true), back },
    );
  }
  /** 休日の過ごし方を選ぶ */
  holiday(a: MenuActions, l: Life, pick: (id: RestId) => void) {
    const acts: Record<string, () => void> = { t: () => a.title() },
      cell = (id: RestId) => {
        const d = RESTS[id],
          k = d.skill,
          lv = l.skill[k],
          max = lv >= SKILL_MAX,
          need = restNeed(lv),
          no = l.money < d.cost;
        acts[id] = () => {
          if (no) this.toast('お金が足りない', 1.6);
          else pick(id);
        };
        return `<button class="btn cell rest${no ? ' off' : ''}" data-a="${id}"><b>${d.name}</b><small class="note">${d.note}</small><u><s style="width:${max ? 100 : (l.xp[k] / need) * 100}%"></s></u><em>${SKILLS[k].name} <i>${max ? '最大' : `Lv${lv}→${lv + 1}　あと${need - l.xp[k]}回`}</i></em><small>${d.cost ? yen(d.cost) : '無料'}・やる気+${d.spirit}</small></button>`;
      };
    this.open(
      `<div class="to-side cap"><h2>週末。どう過ごす？</h2><p>${dateOf(l.day).text}　第${weekOf(l.day)}週　所持金 <b class="rk">${yen(l.money)}</b></p></div><div class="to-side grid">${REST_IDS.map(cell).join('')}</div><button class="btn" data-a="t">保存してタイトルへ</button>`,
      'pick rest',
      acts,
    );
  }
  private owe(l: Life) {
    return l.debt ? `<span>借金</span><b class="owe">${yen(l.debt)}</b>` : '';
  }
  private skills(l: Life) {
    return (Object.keys(SKILLS) as SkillId[]).map((k) => `${SKILLS[k].name}${l.skill[k]}`).join(' ');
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
  /** 給料で能力を伸ばす */
  study(l: Life, n: NightActions, back: () => void) {
    const acts: Record<string, () => void> = { back },
      cell = (k: SkillId) => {
        const d = SKILLS[k],
          lv = l.skill[k],
          fee = lessonFee(lv),
          max = lv >= SKILL_MAX,
          no = max || l.trained || l.money < fee;
        acts[k] = () => {
          if (no) this.toast(max ? 'もう十分に極めた' : l.trained ? '今夜はもう十分に学んだ' : 'お金が足りない', 1.6);
          else if (n.train(k)) this.study(l, n, back);
        };
        return `<button class="btn cell${no ? ' off' : ''}" data-a="${k}"><b>${d.name} <i>Lv${lv}</i></b><u><s style="width:${(lv / SKILL_MAX) * 100}%"></s></u><small>${d.lesson}<br>${d.effect}</small><em>${max ? '最大' : yen(fee)}</em></button>`;
      };
    this.open(
      `<h2>鍛える・学ぶ</h2><p>${l.trained ? '今夜はもう済んだ。また今度' : '仕事か、拳か。今夜は1つだけ'}　所持金 <b class="rk">${yen(l.money)}</b></p><div class="grid">${(Object.keys(SKILLS) as SkillId[]).map(cell).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      acts,
    );
  }
  /** 武器の買い物と、借金の返済 */
  private shop(l: Life, n: NightActions, back: () => void) {
    const acts: Record<string, () => void> = { back },
      rows = SHOP.map(({ id, price }) => {
        const w = WEAPONS[id],
          own = l.owned.includes(id),
          on = l.gear === id,
          no = !own && l.money < price;
        acts[id] = () => {
          if (on) return;
          if (no) this.toast('お金が足りない', 1.6);
          else if (n.buy(id, price)) this.shop(l, n, back);
        };
        return `<button class="btn item${no ? ' off' : ''}" data-a="${id}"><b>${w.name}</b><em>${on ? '装備中' : own ? '持ち替える' : yen(price)}</em><small>${STYLES[w.style].note}</small></button>`;
      }).join('');
    acts.repay = () => {
      if (n.repay()) this.shop(l, n, back);
      else this.toast('お金が足りない', 1.6);
    };
    this.open(
      `<h2>買い物・返済</h2><p>武器ごとに技が違う。喧嘩になると鞄から出す　所持金 <b class="rk">${yen(l.money)}</b></p><div class="grid">${l.debt ? `<button class="btn item" data-a="repay"><b>借金を返す</b><em class="owe">${yen(l.debt)}</em><small>${l.money >= l.debt ? '全額返せる' : `手持ちの${yen(l.money)}だけ返す`}</small></button>` : ''}${rows}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      acts,
    );
  }
  help(a: MenuActions, back: () => void) {
    this.open(
      `<h2>操作説明</h2><div class="help">${TEXT.help.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div><button class="btn" data-a="pr">その場で練習する</button><button class="btn" data-a="mv">技表</button><button class="btn main" data-a="back">もどる</button>`,
      'dark help-sheet',
      { pr: () => a.practice(), mv: () => this.moves(() => this.help(a, back)), back },
    );
  }
  settings(a: MenuActions, s: Settings, back: () => void) {
    const sw = (k: 'voice' | 'shake' | 'vibrate' | 'leftHand' | 'fxaa', label: string, on = 'オン', off = 'オフ') =>
      `<div class="set">${label}<button class="btn sw ${s[k] ? 'on' : ''}" data-a="${k}">${s[k] ? on : off}</button></div>`;
    const lv = Math.round(s.volume * 5),
      draw = () => {
        const at = this.sheet?.el.querySelector('.main')?.scrollTop ?? 0;
        a.settings(s);
        this.settings(a, s, back);
        // 押した行が画面から逃げないよう、送った位置を保つ
        this.sheet!.el.querySelector('.main')!.scrollTop = at;
      },
      acts: Record<string, () => void> = {
        back,
        cred: () => this.credits(() => this.settings(a, s, back)),
        full: () => {
          void (
            document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
          ).then(draw, () => this.toast('この環境では全画面にできません', 1.8));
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
        quality: () => {
          s.quality = s.quality === 'auto' ? 'smooth' : s.quality === 'smooth' ? 'high' : 'auto';
          draw();
        },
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
      `<h2>設定</h2><div class="set">音量<div class="vol">${[0, 1, 2, 3, 4, 5].map((i) => `<button class="${i && i <= lv ? 'on' : ''}" data-a="v${i}">${i}</button>`).join('')}</div></div>${sw('voice', '声')}<div class="set">画質<button class="btn sw on" data-a="quality">${{ auto: '自動', smooth: 'なめらか優先', high: 'きれい優先' }[s.quality]}</button></div>${sw('fxaa', '輪郭をなめらかに（FXAA）')}${sw('shake', '画面揺れ')}${sw('vibrate', '振動（対応端末のみ）')}${sw('leftHand', 'ボタン配置', '左にボタン', '右にボタン')}${document.fullscreenEnabled ? `<div class="set">全画面<button class="btn sw ${document.fullscreenElement ? 'on' : ''}" data-a="full">${document.fullscreenElement ? 'オン' : 'オフ'}</button></div>` : ''}${GLOSS.map((t, i) => `<div class="set">ツヤ：${t}<button class="btn sw ${s.gloss[i] ? 'on' : ''}" data-a="g${i}">${['なし', '控えめ', '標準', '強め'][s.gloss[i]]}</button></div>`).join('')}<div class="set">動きの確認<button class="btn sw ${CHECK.now === 'off' ? '' : 'on'}" data-a="check">${CHECKS[CHECK.now]}</button></div>${`<div class="set">武器と動きの表示<button class="btn sw ${CHECK.panel ? 'on' : ''}" data-a="panel">${CHECK.panel ? 'オン' : 'オフ'}</button></div>`}<div class="row"><button class="btn" data-a="again">画面を読み込み直す</button><button class="btn" data-a="cred">素材の出典</button><button class="btn main" data-a="back">もどる</button></div>`,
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
      `<h2>本日は体調不良</h2><p>目が回った…。少し休めば大丈夫。</p><button class="btn main" data-a="r">${fight ? 'もう一度戦う' : 'すぐに復帰する'}</button>${fight ? '<button class="btn" data-a="l">保存した所から</button>' : ''}<button class="btn" data-a="t">タイトルへ</button>`,
      'dim',
      { r: () => a.retry(), l: () => a.reload(), t: () => a.title() },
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
      `<h2>幹部名簿</h2><p>殴り倒すと正体が明らかになる（最短記録）</p>${this.cards(this.rosterTimes())}<button class="btn main" data-a="back">もどる</button>`,
      'dark wide',
      { back },
    );
  }
  rosterTimes: () => Partial<Record<BossId, number>> = () => ({});
  result(a: MenuActions, st: RunStats, l: Life, r: { rank: string; comment: string }, title: string) {
    const m = l.sum,
      el = this.open(
        `<h2>365日 勤務報告書</h2><div id="rank"><b>${r.rank}</b><span>${title}<br>${r.comment}</span></div>
      <div class="stats"><span>最終の月給</span><b>${yen(l.pay)}</b><span>評価</span><b>${l.rating} / 100</b><span>所持金</span><b>${yen(l.money)}</b>${this.owe(l)}<span>能力</span><b class="sk">${this.skills(l)}</b><span>やり遂げた仕事</span><b>${m.jobs}件（大成功${m.great}）</b><span>断った / 失敗した</span><b>${m.refuse}件 / ${m.fail}件</b><span>殴った上司 / 同僚 / 街の人</span><b>${m.punch} / ${m.mate} / ${m.street}</b><span>遅刻 / 残業</span><b>${m.late}回 / ${m.overtime}回</b><span>器物損壊額</span><b>${yen(st.damageCost)}</b></div>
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
