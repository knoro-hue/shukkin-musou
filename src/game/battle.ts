import { restShapes } from '../render/smooth';
import { overturn, signed, yen } from '../life/life';
import { tire } from '../life/fatigue';
import * as THREE from 'three';
import { audio } from '../audio/audio';
import { Boss, Joker, summonBoss } from '../battle/bosses';
import { Mob, type Foe } from '../battle/foe';
import { DROPS } from '../config/arms';
import { ARENAS, type ArenaId } from '../config/arenas';
import { FOES } from '../config/voice';
import { INTRO } from './common';
import { billOf } from '../config/bossarts';
import { ENCOUNTER, FIGHT_MIN, FRIENDS, LUNGE, MERCY, RARES, TOUGH, type RareId, type SpoilId } from '../config/battle';
import { FINISHER, type BossId } from '../config/bosses';
import { STAGES, stageIndex } from '../config/stages';
import { TEXT } from '../config/dialogue';
import type { EnemyId } from '../config/enemies';
import { DEBT } from '../config/grow';
import { LIFE } from '../config/life';
import { SHADOW } from '../config/look';
import { graspOf } from '../render/held';
import { renderCat, renderMenace } from '../render/portraits';
import { JOKER, RIVALS, VILLAINS } from '../config/rivals';
import { isGreat } from '../config/foearms';
import { MAX_FOES } from '../config/tuning';
import { dressFoe, undressFoes } from '../render/foebody';
import { BREAK, RANKS } from '../config/turns';
import { dirTo, pick } from '../core/math';
import { AVATAR } from '../render/vrm';
import type { Blaze } from '../render/blaze';
import { HEROES } from '../config/heroes';
import { blizzard, erupt, gather, wreathe, type Span } from '../render/summon';
import { MORPH, RISES } from '../config/flourish';
import { SNOWMELT, VICTORY, victoryAt } from '../config/stance';
import { bladeOf, timeOf, type Blade, type SwingRef } from '../config/swings';
import { SHOTS } from '../render/director';
import { spendItem } from '../life/items';
import { foeForce, rollRare } from '../life/level';
import { collect, type Fallen, type Spoils } from '../life/spoils';
import { figure } from '../render/figure';
import { dummyModel, enemyModel } from '../render/models';
import type { CharModel } from '../render/rig';
import type { Dojo } from './dojo';
import { store } from '../save/save';
import { Stage } from '../stage/stage';
import { LOOKS } from '../story/cast';
import { COLLECTOR, wounded } from '../story/script';
import type { Actor } from '../story/story';
import { HomeFlow } from './home';

/** 戦いに出る1人。負けて再戦するときは、同じ顔ぶれをここから作り直す */
interface Fighter {
  id: EnemyId;
  name: string;
  model: () => CharModel;
  who?: string;
  rare?: RareId | null;
  /** 体力の倍率 */ hp?: number;
}
/** 1回の戦い。元の場所の控えも持つ */
export interface Battle {
  arena: ArenaId;
  team: Fighter[];
  boss: BossId | null;
  /** 自由に始めた喧嘩だけ、途中で逃げられる */ flee: boolean;
  /** 道をふさぐ集団 */ crowd: boolean;
  practice: boolean;
  /** 初戦の手ほどき */ lesson: boolean;
  /** この相手に負けた回数 */ lost: number;
  /** 物語や仕事の相手 */ lead: { who?: string; foe: SpoilId };
  field: Stage;
  /** 元の立ち位置と体の具合。保存にも使う */
  back: { x: number; z: number; dir: number; yaw: number; hp: number; fury: number };
  fallen: Fallen[];
  spoils: Spoils | null;
  /** 逃げ出すまでの、主人公の手番（0 なら逃げない） */ limit: number;
  /** 進み具合。encounter の中で使う */ step: 'hit' | 'shut' | 'load' | 'show' | 'morph';
}
/** 幕の裏で進める、戦いの準備 */
interface Ready {
  /** 組み立て始めた時刻と、敵がそろった時刻（ミリ秒） */ from: number;
  at: number;
  /** 表示に使うプログラムと画像がそろった */ built: boolean;
  /** そろってから、幕の裏で描いた枚数 */ drawn: number;
}
/** 遷移ごとの記録。コンソールへ1行ずつ出し、検査でも使う */
export interface EncounterLog {
  /** 準備にかかった時間（ミリ秒） */ ms: number;
  /** 上限の時間で打ち切った */ late: boolean;
  foes: { name: string; visible: boolean; opacity: number; at: number[] }[];
  cam: number[];
}

/** 敵を紹介する、最初の構図 */
const OPENING = { x: 0, y: 1.25, z: -2.6, dist: 3, height: 0.75, yaw: 0.95 };

/** 属性の音 */
export const VOICE_OF = {
  fire: 'el.fire',
  water: 'el.ice',
  bolt: 'el.bolt',
  wind: 'el.wind',
  rock: 'el.earth',
  dark: 'el.earth',
  light: 'el.light',
} as const;
/** 初戦の後に残っている体力の割合 */
const HURT = 0.35;
/** エンカウント戦：元の場所を隠して戦いの場へ移り、終わると結果を反映して戻る */
export abstract class BattleFlow extends HomeFlow {
  protected dojo!: Dojo;
  private fin = 0;
  private finRate = 1;
  private swept = false;
  /** 戦いを仕掛ける相手の位置 */
  private aimed: { x: number; z: number; a: Actor | null } | null = null;
  private ready: Ready | null = null;
  /** これまでの遷移の記録 */ readonly encounters: EncounterLog[] = [];
  private warned = false;
  private quiet = 0;
  /** 殴り終えたか */
  protected swing = 0;

  // --- 始める ---
  /** 話している相手・目の前の人に殴りかかる */
  protected enrage(a: Actor) {
    const d = a.def;
    if (this.seated) this.stand();
    if (d.boss) {
      this.meet({ arena: 'office', boss: d.boss, team: [], lead: { who: d.boss, foe: 'boss' } }, a);
      return;
    }
    const team: Fighter[] = [
      d,
      ...this.story
        .party(a)
        .filter((q) => q !== a)
        .map((q) => q.def),
    ]
      .slice(0, MAX_FOES)
      .map((q) => ({ id: q.foe, name: q.name, model: q.model, who: q.foe === 'joker' ? JOKER.id : q.id }));
    const helpers = (n: number, name: string) => {
      for (let i = 0; i < n; i++)
        team.push({ id: 'thug', name, model: [LOOKS.oda, LOOKS.student, LOOKS.guard][i % 3] });
    };
    // 最初の戦いは、1対1で、攻撃・防御・技・最終奥義をひととおり教える
    const lesson = !this.life.taught && !this.testing && !this.sagaFight;
    if (this.sagaFight && d.id.startsWith('hiruma')) helpers(d.id === 'hiruma' ? 1 : 2, '蛭間の用心棒');
    else if (lesson) team.length = 1;
    else if (d.id === COLLECTOR) {
      const n = this.life.repelled;
      team[0].hp = 1 + Math.min(10, n) * DEBT.tougher;
      helpers(Math.min(n, DEBT.helpers), '取り立て屋の子分');
    } else if (!this.sagaFight && team.length === 1) this.friends(team);
    const office = this.def.theme === 'office';
    this.meet(
      {
        arena: office ? 'office' : 'street',
        team,
        crowd: d.foe === 'tourist' || d.foe === 'pack',
        lesson,
        flee: !lesson && !office && !this.sagaFight && d.foe !== 'collector',
        lead: { who: d.id, foe: d.foe },
      },
      a,
    );
  }
  /** 最上階で待つ相手に挑む */
  protected challenge() {
    this.meet({ arena: 'office', boss: 'H', team: [], lead: { who: 'H', foe: 'boss' } }, null);
  }
  /** 18階の、名前のない社員に殴りかかる */
  protected punchWalker(q: { look: string; x: number; z: number }) {
    const team: Fighter[] = [{ id: 'walker', name: '社員', model: () => figure({ key: q.look, scale: 1.1 }) }];
    this.friends(team);
    this.meet({ arena: 'office', team, flee: true, lead: { foe: 'walker' } }, null, q);
  }
  /** 近くにいた人が加勢する。まれに、珍しい敵として現れる */
  private friends(team: Fighter[]) {
    const f = team[0],
      [a, b] = FRIENDS[f.id] ?? [0, 0],
      office = this.def.theme === 'office',
      looks = office ? [LOOKS.guard, LOOKS.oda] : [LOOKS.oda, LOOKS.student, LOOKS.alex];
    for (let n = a + Math.floor(Math.random() * (b - a + 1)); n > 0; n--) {
      // 同じ姿の人が並ばないようにする
      const [model] = looks.splice(Math.floor(Math.random() * looks.length), 1);
      team.push({ id: office ? 'mate' : 'walker', name: office ? '社員' : '通りすがり', model });
    }
    if (!(f.who && f.who in DROPS))
      f.rare = rollRare((1 + this.player.traits.rare) * (this.player.can('lure') ? 2 : 1));
  }
  /** 練習。攻めてこない相手と、同じ場所で動きを試す */
  protected practice() {
    this.meet(
      {
        arena: 'street',
        practice: true,
        team: [{ id: 'mate', name: '練習相手', model: LOOKS.oda }],
        lead: { foe: 'mate' },
      },
      null,
    );
  }

  /** 木人道場。練習と同じ場所で、全ての武器と技を試す */
  protected drill() {
    this.meet(
      {
        arena: 'street',
        practice: true,
        team: [{ id: 'mate', name: '木人', model: dummyModel }],
        lead: { foe: 'mate' },
      },
      null,
    );
  }

  protected meet(
    b: Partial<Battle> & Pick<Battle, 'arena' | 'team' | 'lead'>,
    a: Actor | null,
    at?: { x: number; z: number },
  ) {
    const p = this.player;
    if (this.battle) return;
    this.battle = {
      boss: null,
      flee: false,
      crowd: false,
      practice: false,
      lesson: false,
      lost: 0,
      field: this.world.stage,
      back: { x: p.x, z: p.z, dir: p.dir, yaw: this.world.cam.yaw, hp: p.hp, fury: p.fury },
      fallen: [],
      spoils: null,
      limit: 0,
      step: 'hit',
      ...b,
    };
    this.aimed = a ? { x: a.x, z: a.z, a } : at ? { ...at, a: null } : null;
    this.setMode('encounter');
    this.hush();
    this.ui.hud(false);
    this.ui.toast('', 0.01);
    const q = this.aimed;
    if (q) {
      p.dir = dirTo(p.x, p.z, q.x, q.z);
      this.world.cam.focus = this.behind(q);
      this.world.cam.cut();
      p.dropWeapon();
      const ref = ENCOUNTER.swing,
        blade = bladeOf(ref),
        pace = timeOf(blade, p.style.quick * LUNGE.quick),
        go = Math.hypot(q.x - p.x, q.z - p.z) - p.reachOf(ref, 0.45, true);
      p.vivid = false;
      this.lunge = { ref, blade, pace, x: p.x, z: p.z, go: Math.max(0, go), at: pace.lead + ENCOUNTER.hold };
    } else this.battle.step = 'shut';
    if (this.battle.step === 'shut') this.shut();
  }
  /** 主人公の斜め後ろから、背中越しに相手の全身を写す。壁や物に遮られない側を選ぶ */
  private behind(q: { x: number; z: number }) {
    const p = this.player,
      { stage } = this.world,
      sight = stage.sight(),
      up = stage.lift(p.x, p.z),
      from = new THREE.Vector3(),
      to = new THREE.Vector3(),
      V = ENCOUNTER.view,
      // 相手に寄せた所を見る
      x = p.x + (q.x - p.x) * V.aim,
      z = p.z + (q.z - p.z) * V.aim;
    let best = { yaw: p.dir + Math.PI - V.turn[0], dist: 1.6 },
      most = -9;
    for (const turn of V.turn) {
      const yaw = p.dir + Math.PI - turn;
      let clear: number = V.dist;
      // 2人とも、頭から足元まで見えること
      for (const [o, h] of [
        [q, 1.5],
        [q, 0.15],
        [p, 1.5],
        [p, 0.15],
      ] as const) {
        from.set(o.x, up + h, o.z);
        to.set(x + Math.sin(yaw) * (V.dist + 0.3), up + V.up, z + Math.cos(yaw) * (V.dist + 0.3));
        const far = from.distanceTo(to),
          d = sight(from, to);
        if (d < far - 0.05) clear = Math.min(clear, Math.max(1.6, (d / far) * V.dist - 0.2));
      }
      // 店先の台や棚に、カメラがもぐり込まない側を選ぶ
      let tidy = clear;
      for (const k of [1, 0.6]) {
        from.set(x + Math.sin(yaw) * clear * k, up + V.up, z + Math.cos(yaw) * clear * k);
        to.copy(from).setY(up - 0.2);
        if (sight(from, to) < V.up - 0.45) tidy -= 1.5;
      }
      if (tidy > most + 0.3) {
        most = tidy;
        best = { yaw, dist: clear };
      }
    }
    return { x, y: up + V.look, z, height: up + V.up, ...best };
  }
  /** 街で殴りかかる一撃：動き、始まりの場所、進む距離、当たる時刻 */
  private lunge: {
    ref: SwingRef;
    blade: Blade;
    pace: ReturnType<typeof timeOf>;
    x: number;
    z: number;
    go: number;
    at: number;
  } | null = null;
  /** 殴りかかる姿勢。溜めで後ろ足に乗り、全身で踏み込んで振り抜く */
  protected lungePose() {
    const p = this.player,
      L = this.lunge;
    if (!L) return;
    const { pace: q, blade: b } = L,
      past = this.modeT - L.at,
      // 溜めの終わりで止まり、当たった瞬間にも止まる
      t =
        past > 0
          ? Math.max(0, past - ENCOUNTER.stop)
          : past > -q.whip
            ? past
            : past > -q.whip - ENCOUNTER.hold
              ? -q.whip
              : past + ENCOUNTER.hold,
      raw = q.read(t),
      back = Math.max(0, Math.min(LUNGE.back, LUNGE.step - L.go)),
      wind = Math.min(1, Math.max(0, 1 - (-t - q.whip) / Math.max(0.05, q.lead - q.whip))),
      away = back * wind * wind * (3 - 2 * wind),
      k = t >= 0 ? 1 : t < -q.whip ? 0 : (1 + t / q.whip) ** 1.5,
      go = -away * (1 - k) + L.go * k;
    p.x = L.x + Math.sin(p.dir) * go;
    p.z = L.z + Math.cos(p.dir) * go;
    this.world.stage.move(p, p.radius);
    p.strike(L.ref, b, t, raw, q);
  }
  /** 操作を受け付けない場面に入る */
  private hush() {
    const p = this.player;
    this.input.setEnabled(false);
    p.stick = { x: 0, y: 0, mag: 0 };
  }
  private shut() {
    this.battle!.step = 'shut';
    this.modeT = 0;
    audio.sfx('swingHeavy', ENCOUNTER.arm);
    this.cutOut();
  }

  /** いまの画面を一閃で切り裂いて、幕を閉じる */
  private cutOut() {
    this.draw();
    this.ui.slash(true, this.display.canvas);
  }

  /** 出会いの場面：素手で殴りかかる → 画面が切り裂かれる → 敵の紹介 */
  protected updateEncounter() {
    const b = this.battle!,
      w = this.world,
      p = this.player,
      T = ENCOUNTER;
    if (b.step === 'hit') {
      const q = this.aimed!;
      const at = this.lunge!.at;
      if (this.modeT >= at - 0.13 && this.swing === 0) {
        this.swing = 1;
        audio.sfx('swingHeavy', T.arm);
      }
      if (this.modeT >= at && this.swing === 1) {
        this.swing = 2;
        const x = p.x + (q.x - p.x) * 0.75,
          z = p.z + (q.z - p.z) * 0.75;
        w.fx.blaze.streak(x, 1.3, z, 7, 0.34, p.hue, 0.3);
        w.fx.blaze.sparks(x, 1.3, z, 18, p.hue, 11, 1);
        w.fx.flash = 0.3;
        this.story.struck = q.a;
        audio.sfx('heavy', T.arm);
      }
      if (this.modeT >= at + T.keep) this.shut();
    } else if (b.step === 'shut') {
      if (this.modeT < T.shut + 0.08) return;
      this.swing = 0;
      this.lunge = null;
      b.step = 'load';
      this.modeT = 0;
      this.stage(b);
    } else if (b.step === 'load') this.awaitReady(b);
    else if (b.step === 'morph') this.updateMorph();
    else {
      // 敵の前から主人公の後ろへ、カメラが回り込む
      const k = Math.min(1, this.modeT / T.show),
        e = k * k * (3 - 2 * k);
      w.cam.focus = {
        x: 0,
        y: 1.25 - e * 0.2,
        z: -2.6 + e * 1.4,
        dist: 3 + e * 4.4,
        height: 0.75 + e * 1.35,
        yaw: 0.95 - e * 0.95,
      };
      if (this.modeT >= T.show) this.morph();
    }
  }

  // --- 変身 ---
  /** 敵を見せ終えたら、スーツから戦う姿へ変わり、武器を構える。タップで飛ばせる */
  private morph() {
    const w = this.world,
      p = this.player;
    this.setMode('encounter');
    this.battle!.step = 'morph';
    this.swing = 0;
    this.spoke = false;
    this.input.setEnabled(true);
    this.ui.versus(null);
    p.conceal();
    p.dir = Math.PI;
    // 武器は、出す前から小さくしておく。出した瞬間に、元の大きさが見えない
    p.weapon?.held.grow(0.01);
    this.spot = p.z;
    // 猫は、カメラの後ろで待たせる。戦いが始まったら、そばへ戻る
    w.cat.settle(p.x + 1.5, p.z - 5.5, Math.PI);
    this.rings = [];
    p.z = this.spot + MORPH.back;
    w.cam.focus = this.morphCam(0);
    w.cam.cut();
    void audio.voice.load(p.hero);
  }
  /** 立ち止まる場所（z） */ private spot = 0;
  /** 体を上がっていく魔法陣 */ private rings: ReturnType<Blaze['circle']>[] = [];
  /** 歩いて来る全身を正面から待ち受け、そのまま切り替えずに、構えた上半身へ寄る */
  private morphCam(t: number) {
    const p = this.player,
      h = p.model.height,
      c = Math.min(1, Math.max(0, (t - MORPH.burst * 0.8) / 1.5)),
      e = c * c * (3 - 2 * c),
      // 歩みには、少し遅れて付いていく。近づいて来るのが分かる
      z = this.spot + (p.z - this.spot) * 0.55;
    return {
      x: p.x,
      z,
      hard: true,
      y: h * (0.52 + 0.2 * e),
      // 武器の先まで収まるように、刀だけは長い分、さらに引く
      dist: 3.7 - (p.own === 'harisen' ? 0.9 : 1.25) * e,
      height: h * (0.5 + 0.22 * e),
      yaw: p.dir - 0.38 + 0.1 * e,
      fov: 40,
    };
  }
  /** 変身の体の動き。歩いて来て、止まりながら戦いの構えに入る */
  protected morphPose() {
    const p = this.player,
      t = this.modeT;
    // 一定の速さで歩き、最後の一歩だけゆるめる
    const k = Math.min(1, t / MORPH.walk),
      soft = 0.16,
      far = k < 1 - soft ? k : 1 - soft / 2 - (1 - k) ** 2 / (2 * soft);
    p.z = this.spot + MORPH.back * (1 - far / (1 - soft / 2));
    if (k < 1 - soft * 0.6) p.model.pose('walk', this.world.time, 14);
    else {
      if (p.weapon) p.weapon.held.strict = true;
      // 双剣のふだんの構えは、刃が左右へ大きくはみ出す。画面に収まる、交差の構えで見せる
      if (p.own === 'rulers') p.model.pose('key:morphRulers', Math.max(0, t - MORPH.walk), 9);
      else p.model.pose(p.stance, this.world.time, 9);
    }
  }
  /** 消える直前の、武器の線 */ private melted: Span[] = [];
  /** 前に光を出した時刻 */ private beatT = 0;
  /** 前のコマからの秒。場面が替わって時刻が戻ったら、1コマぶんにする */
  private passed(t: number) {
    const d = t - this.beatT;
    this.beatT = t;
    return d > 0 && d < 0.1 ? d : 1 / 60;
  }
  /** 変身の言葉を言ったか */ private spoke = false;
  /** 前に言った変身の言葉 */ private rise = Math.floor(Math.random() * RISES.length);
  /** 武器が現れる手。片手の武器は右手だけ */
  private palms() {
    const { id } = this.player.weapon!,
      { bone } = this.player.model;
    return (id === 'rulers' || id === 'fists' ? [bone.handR, bone.handL] : [bone.handR]).map((b) =>
      b.getWorldPosition(new THREE.Vector3()),
    );
  }
  private updateMorph() {
    const w = this.world,
      p = this.player,
      t = this.modeT,
      B = w.fx.blaze,
      el = p.element,
      q = t - MORPH.burst;
    w.cam.focus = this.morphCam(t);
    if (this.swing === 0 && t >= MORPH.rise) {
      const k = Math.min(1, (t - MORPH.rise) / (MORPH.burst - MORPH.rise)),
        top = p.model.height + 0.12,
        y = top * (0.35 * k + 0.65 * k * k * (3 - 2 * k));
      if (!this.rings.length) {
        // 足元に陣が開く
        const sec = MORPH.burst - MORPH.rise;
        this.rings = [
          B.circle(p.x, 0.02, p.z, 1.05, el, sec * 1.45, 2.4),
          B.circle(p.x, 0.02, p.z, 0.72, el, sec * 1.45, -3.4),
        ];
        w.fx.ring(p.x, p.z, 2.2, el.b, 0.5);
        audio.sfx('charge');
        audio.cue(VOICE_OF[el.kind], 0.5, 0.8);
      }
      // 陣は歩く体に付いて上がり、通り過ぎた所から衣装に変わる
      this.rings.forEach((c, i) => c.mesh.position.set(p.x, Math.max(0.03, y - i * 0.1), p.z));
      AVATAR.body?.wipe(y, el.a);
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.283,
          r = 0.35 + Math.random() * 0.6;
        B.puff(
          p.x + Math.cos(a) * r,
          y,
          p.z + Math.sin(a) * r,
          [0, 0.5 + Math.random() * 1.1, 0],
          0.45,
          0.03,
          i ? el.a : el.b,
          2.4,
        );
      }
      if (k >= 1) {
        // 頭の上へ抜けて、変わり終える
        this.swing = 1;
        p.change('armed');
        B.light(p.x, p.z, 5, el.a, 1.5);
        B.sparks(p.x, top, p.z, 26, el, 4, 1);
        w.fx.flash = 0.16;
        audio.cue('draw', 0.6);
      }
    }
    const held = p.weapon?.held,
      dt = this.passed(t),
      F = w.fx;
    // 弾けた直後から、武器の属性の力が手元へ渦を巻く
    if (held && q >= 0 && t < MORPH.grown - 0.2)
      gather(F, p.x, p.z, this.palms(), el, Math.min(1, q / (MORPH.grown - MORPH.burst)), dt);
    if (this.swing === 1 && t >= MORPH.arms && held) {
      this.swing = 2;
      held.grow(0.01);
      held.show(true);
      p.model.grasp = graspOf(held.id);
      for (const h of this.palms()) B.ring(h.x, h.y, h.z, p.dir, 0.42, el, 0.8, true);
      audio.sfx('charge');
      audio.cue(VOICE_OF[el.kind], 0.7, 0.8);
    }
    if (this.swing >= 2 && held) {
      // 握りから先へ、属性をまといながら形になる
      const k = Math.min(1, (t - MORPH.arms) / (MORPH.grown - MORPH.arms)),
        e = k * k * (3 - 2 * k);
      if (this.swing === 2) held.grow(Math.max(0.01, e));
      if (this.swing === 2 && k >= 1) {
        this.swing = 3;
        held.grow(1);
        erupt(F, p.x, p.z, p.dir, held.spans, el, 1);
        F.ring(p.x, p.z, 4, el.b, 0.45);
        F.shock(p.x, 1, p.z);
        F.flash = 0.3;
        F.punch(0.7);
        audio.cue(VOICE_OF[el.kind], 1);
        audio.cue('draw', 0.8);
        audio.cue('boom', 0.5);
      }
      // 現れた後も、構えている間はまとい続ける
      const calm = Math.max(0, 1 - Math.max(0, t - MORPH.grown) / 1.1);
      wreathe(F, held.spans, el, this.swing === 2 ? 0.5 + 0.5 * k : 0.3 + 0.7 * calm, Math.max(0.05, e), t, dt);
    }
    if (!this.spoke && t >= MORPH.line) {
      this.spoke = true;
      // 直前と同じ言葉は続けない
      this.rise = (this.rise + 1 + Math.floor(Math.random() * (RISES.length - 1))) % RISES.length;
      this.ui.boast(RISES[this.rise]);
      audio.say(p.hero, `rise-${this.rise + 1}`);
    }
    if (t >= MORPH.end) this.engage();
  }
  /** 勝った後、武器が先から魔力の光に戻って消える */
  private dissolve() {
    const held = this.player.weapon?.held,
      B = this.world.fx.blaze,
      el = this.player.element,
      t = this.modeT - VICTORY.wait;
    if (!held || this.waved) return;
    const dt = this.passed(this.modeT),
      snow = el.kind === 'water',
      [from, till] = snow ? SNOWMELT : VICTORY.melt;
    if (snow) {
      // 氷の刀は、先から雪に崩れ、吹雪にさらわれて消える。砕けさせない
      const k = (t - from) / (till - from);
      if (held.shown) this.melted = held.spans;
      if (k < 0 || !this.melted.length) return;
      if (!this.gust) {
        this.gust = true;
        audio.cue('el.wind', 0.9);
      }
      blizzard(this.world.fx, this.player.x, this.player.z, this.player.dir, this.melted, k, this.modeT, dt);
      if (k > 1.5) this.waved = true;
      return;
    }
    if (held.shown) {
      // 属性が燃え立ってから、先の方からほどけていく
      const k = Math.min(1, Math.max(0, (t - from) / (till - from)));
      if (t >= 0) wreathe(this.world.fx, held.spans, el, Math.min(1, 0.3 + t * 2), Math.max(0.05, 1 - k), t, dt);
      if (k < 0.9) this.melted = held.spans;
      return;
    }
    this.waved = true;
    const p = this.player;
    erupt(this.world.fx, p.x, p.z, p.dir, this.melted, el, 0.55);
    for (const h of this.palms()) B.flare(h.x, h.y, h.z, 0.4, el, 0.3);
    audio.cue(VOICE_OF[el.kind], 0.8);
    audio.cue('draw', 0.5);
  }

  /** 戦いの場を組み立てて、全員を立たせる */
  private stage(b: Battle) {
    const w = this.world,
      p = this.player,
      A = ARENAS[b.arena];
    this.clearArena();
    w.clearCombat();
    w.fx.clear();
    w.loot.clear();
    this.story.group.visible = false;
    // 最上階だけは狭いので、18階へ下りて戦う
    if (b.field.def.theme !== A.theme) {
      b.field.group.visible = false;
      w.stage = new Stage(STAGES[stageIndex(A.theme)], this.evening);
      w.scene.add(w.stage.group);
    }
    w.arena(A);
    w.practice = b.practice ? 'calm' : null;
    b.fallen = [];
    b.limit = 0;
    // 体力は、戦うたびに全部戻る
    p.reset(0, 3.4, p.maxHp);
    p.model.closeup = true;
    p.draw(true);
    // 戦う姿の材質も、幕の裏で用意しておく。変わる瞬間に止まらない
    p.reveal();
    if (b.boss) this.summon(b.boss);
    else b.team.forEach((f, i) => this.place(f, i, b));
    // 名のある相手の、カットインの顔。戦いの途中で描くと止まるので、幕の裏で描いておく
    if (b.lesson) {
      this.ui.catName = w.cat.name;
      this.ui.catFace ||= renderCat(this.display.renderer, w.cat.id);
    }
    for (const src of this.foeFaces.values()) URL.revokeObjectURL(src);
    this.foeFaces.clear();
    for (const f of w.foes) f.present();
    w.cat.come();
    // 残像の入れ物は、幕の裏で全部作っておく。戦いの途中で新しく作らない
    w.fx.blaze.ready(p.model);
    const c = w.cam;
    c.battle = true;
    c.boxes = [];
    c.ground = null;
    c.room = null;
    c.lift = () => 0;
    c.focus = b.boss ? null : { ...OPENING };
    c.snap(0);
    const r: Ready = (this.ready = { from: performance.now(), at: 0, built: false, drawn: 0 }),
      done = () => {
        if (this.ready !== r) return;
        this.display.upload(w.scene, c.cam);
        // 技の光も、幕の裏で一度描いておく。戦いの途中で用意に止まらない
        void this.display.rehearse(w.scene, this.effects, c.cam);
        r.built = true;
      };
    const close = this.dojo.on ? null : this.vivid(true);
    // 名のある相手には、近くで見せるモデルを着せる。顔のカットインは、着せてから描く
    undressFoes();
    const dressed = Promise.all(
      w.foes.map((f, i) => {
        const who = b.boss ?? b.team[i]?.who ?? '',
          id = who === JOKER.id && f.name.includes(JOKER.names[1]) ? 'joker2' : who;
        return dressFoe(f.model, id, () => this.ready === r);
      }),
    );
    void dressed.then(async () => {
      if (this.ready !== r) return;
      const faces = w.foes
        .filter((f) => f.kit?.phases.length || f.isBoss)
        .map(async (f) => {
          const src = await renderMenace(this.display.renderer, f.model, f.kit?.el ?? SHADOW);
          if (this.ready === r) this.foeFaces.set(f, src);
          else URL.revokeObjectURL(src);
        });
      await Promise.all([this.display.prepare(w.scene, c.cam), close, ...faces]).catch((e) => console.warn(e));
      done();
    });
  }
  /** 幕の裏で画面を描かずに待つ間 */
  protected get veiled() {
    return !!this.ready && !this.ready.built;
  }
  /** 敵とカメラがそろい、幕の裏で実際に描き終えるまで、幕を開けない */
  private awaitReady(b: Battle) {
    const r = this.ready!,
      w = this.world,
      late = this.modeT > ENCOUNTER.wait;
    if (r.built) r.drawn++;
    const seen = w.foes.length > 0 && w.foes.every((f) => f.presented);
    if (seen && !r.at) r.at = performance.now();
    if (!late && !(seen && r.drawn > ENCOUNTER.warm)) return;
    this.ready = null;
    // 待つ間に何かが触っていても、開ける瞬間は必ず初期の姿にする
    for (const f of w.foes) f.present();
    const n = (v: number) => Math.round(v * 100) / 100,
      e: EncounterLog = {
        ms: Math.round(performance.now() - r.from),
        late,
        foes: w.foes.map((f) => ({
          name: f.name || f.id,
          visible: f.model.group.visible,
          opacity: f.model.opacity,
          at: f.model.group.position.toArray().map(n),
        })),
        cam: w.cam.cam.position.toArray().map(n),
      };
    this.encounters.push(e);
    if (this.encounters.length > 50) this.encounters.shift();
    console.info(
      `[encounter] ready=${e.ms}ms loaded=${Math.round((r.at || performance.now()) - r.from)}ms${late ? ' TIMEOUT' : ''} cam=(${e.cam}) ` +
        e.foes.map((f) => `${f.name}: visible=${f.visible} opacity=${f.opacity} pos=(${f.at})`).join(' / '),
    );
    this.player.conceal();
    const star = w.foes[0];
    if (billOf(star.key) && !b.practice) this.entrance(b, star);
    else this.show(b);
    this.ui.slash(false);
  }
  private place(f: Fighter, i: number, b: Battle) {
    const w = this.world,
      [x, z] = RANKS[i],
      c = { model: f.model(), name: (f.rare ? RARES[f.rare].name : '') + f.name, who: f.who },
      m = f.id === 'joker' ? new Joker(w, x, z, c) : new Mob(w, f.id, x, z, i, c),
      rv = [...RIVALS, ...VILLAINS].find((q) => q.id === f.who),
      rare = f.rare ? RARES[f.rare] : null;
    const k = b.practice ? { lv: 1, hp: 1, power: 1, guard: 1, pace: 1 } : foeForce(this.life, f.id, f.who);
    m.lv = k.lv;
    if (rv) {
      m.power = rv.power;
      m.pace *= rv.speed;
      m.poise = rv.poise;
    } else if (f.id === 'maid') m.poise = 3;
    if (f.id === 'joker') m.power = JOKER.power;
    else m.steady(BREAK.mob + m.poise * BREAK.poise);
    m.steady(m.maxGuard * k.guard);
    m.pace *= k.pace;
    const T = b.practice
      ? { hp: 1, power: 1 }
      : TOUGH[
          rv || f.id === 'chief' || f.id === 'joker'
            ? 'strong'
            : f.id === 'maid' || f.id === 'collector'
              ? 'elite'
              : b.team.length > 1
                ? 'crowd'
                : 'mob'
        ];
    m.maxHp = m.hp = Math.round((rv?.hp ?? m.hp) * k.hp * T.hp * (f.hp ?? 1) * (rare?.hp ?? 1));
    m.power *= k.power * T.power * (rare?.power ?? 1);
    if (this.sagaFight || m.kit) m.power *= this.mercy;
    if (rare) {
      m.model.glow.set(rare.color).multiplyScalar(0.16);
      m.shine = rare.color;
      b.limit = rare.limit;
    }
    m.model.closeup = true;
    m.dir = m.dirToPlayer;
    m.sync(0);
    w.foes.push(m);
  }
  /** 名のある相手に負けるたびに、次の威力を下げる倍率 */
  private get mercy() {
    return Math.max(MERCY.min, 1 - MERCY.step * (this.battle?.lost ?? 0));
  }
  /** 敵の名前とレベルを見せる */
  private show(b: Battle) {
    const f = b.team[0],
      rare = f.rare ? RARES[f.rare] : null,
      m = this.world.foes[0],
      n = b.team.length - 1;
    b.step = 'show';
    for (const o of this.world.foes) if (o.voice) void audio.voice.load(o.voice);
    // 始まりの一言。画面の文字と声をそろえる。珍しい敵と幹部は、専用の言葉のまま黙って出す
    const kind = rare || !(m instanceof Mob) ? undefined : m.voice,
      opens = kind ? FOES[kind].lines.open : [],
      nth = Math.floor(Math.random() * opens.length);
    if (kind) audio.say(kind, `open-${nth + 1}`);
    this.modeT = 0;
    audio.play(b.lead.foe === 'joker' ? 'joker' : 'fight');
    audio.sfx(rare ? 'perfect' : 'warn');
    this.input.setEnabled(true);
    this.ui.versus({
      name: m.name,
      more: n ? `ほか${n}人` : '',
      lv: m.lv,
      note: b.practice
        ? '好きなだけ試せる。時計は止まっている'
        : (rare?.line ?? opens[nth] ?? pick(m instanceof Mob ? m.def.lines : [JOKER.lines[0]])),
      rare: !!rare,
    });
    this.world.cam.focus = { ...OPENING };
    this.world.cam.cut();
    const aura = rare ? { kind: 'light' as const, a: rare.color, b: 0xffffff } : SHADOW;
    if (rare || b.lead.foe === 'joker') {
      // 相手の姿を隠さないよう、足元と背中から光らせる
      const B = this.world.fx.blaze;
      B.circle(0, 0, -2.6, 2.4, aura, 1.8, 1.4);
      B.crack(0, -2.6, 2.6, aura, 2);
      B.sparks(0, 0.4, -2.6, 46, aura, 9, 1.4);
      B.pillar(-0.8, -4.6, 0.9, 9, aura, 1.2);
      B.light(0, -2.6, 6, aura.a, 2.2);
    }
  }
  /** 戦い始める */
  private engage() {
    const b = this.battle!;
    // 歩いて来る途中で飛ばしても、立ち位置から始める
    if (b.step === 'morph') {
      this.player.z = this.spot;
      this.world.cat.come();
    }
    this.ui.versus(null);
    this.world.cam.focus = null;
    this.world.cam.yaw = 0;
    this.begin();
    this.player.fight();
    this.warned = false;
    this.quiet = this.swing = 0;
    this.felled = null;
    const f = this.world.startFight();
    f.canFlee = b.flee;
    this.world.gentle = b.lesson;
    if (b.lesson) f.teach();
    f.onFlee = () => this.flee();
    f.onItem = (id) => !!b.practice || spendItem(this.life, id);
    this.world.fx.ring(this.player.x, this.player.z, 3, 0xffffff, 0.4);
    if (this.boss) this.ui.toast(this.boss.boss.hint, 3);
    if (this.dojo.on) this.dojo.begin();
    else if (b.practice) this.tutorial.start();
  }

  // --- 戦っている間 ---
  protected updateBattle(real: number) {
    const b = this.battle!,
      w = this.world;
    const F = w.fight;
    if (b.limit && F && !F.busyTurn) {
      const left = b.limit - F.rounds;
      if (left <= 1 && !this.warned) {
        this.warned = true;
        this.ui.toast('逃げ出しそうだ！ 急げ！', 1.6);
      }
      if (left < 0)
        for (const f of w.living)
          if (f instanceof Mob && f.shine) {
            this.ui.toast(`${f.name}に逃げられた……`, 1.8);
            f.escape();
          }
    }
    // 大技を構えている間は、光をまとい続ける
    for (const f of w.living) if (f.charged) w.fx.blaze.aura(f.x, 0, f.z, f.kit!.el, 0.9, 2);
    for (const f of w.living)
      if (f instanceof Mob && f.shine && Math.random() < real * 14)
        w.fx.blaze.sparks(f.x, 0.6 + Math.random(), f.z, 1, { kind: 'light', a: f.shine, b: 0xffffff }, 1.5);
    // LRの武器は、金の火の粉をまとう
    if (this.player.mine.tier > 3 && this.player.armed && Math.random() < real * 7)
      w.fx.blaze.sparks(
        this.player.x + Math.random() - 0.5,
        0.5 + Math.random(),
        this.player.z,
        1,
        { kind: 'light', a: 0xffc640, b: 0xffffff },
        1.2,
      );
    // 最後の一撃の動きが終わってから、勝利の場面へ移る
    const top = this.felled;
    if (top) {
      // 幹部も、とどめの演出と吹き飛びを見せ切ってから、倒した場面へ移る
      if ((!F?.busy && top.laid) || (this.quiet += real) > 3) this.unveil(top);
    } else if (w.living.length || b.boss) this.quiet = 0;
    else if (!F?.busy || (this.quiet += real) > 2.2) this.win();
  }

  protected onFoeDown(f: Foe) {
    const b = this.battle,
      w = this.world;
    if (!b) return;
    audio.say(f.voice, 'down');
    if (f instanceof Mob) {
      if (f.fled) return;
      const at = b.team.find((q) => q.who === f.civil?.who && q.id === f.id && f.civil?.who),
        rare = f.shine ? (b.team[0].rare ?? null) : null;
      const off = () => this.ui.popup('早退！', f.x, 2.5, f.z, 'leave');
      if (f.hush && w.fight) w.fight.later(f.hush, off);
      else off();
      if (!b.practice) {
        b.fallen.push({ id: f.id, who: at?.who, lv: f.lv, rare });
        w.loot.drop(
          f.x,
          0,
          f.z,
          ...((at?.who && at.who in DROPS ? [36, 60] : rare ? [24, 30] : [6, 9]) as [number, number]),
        );
      }
      // 本筋の相手が倒れたら、残った用心棒も逃げる
      if (this.sagaFight && f.civil?.who === b.lead.who) for (const o of w.living) if (o instanceof Mob) o.escape();
      if (!w.living.length) this.lastBlow(f);
      return;
    }
    if (!(f instanceof Boss)) return;
    b.fallen.push({ id: 'boss', who: f.who, lv: f.lv });
    w.loot.drop(f.x, 0, f.z, 36, 60);
    w.stats.bossTimes[f.who] = f.fightTime;
    if (!this.life.plus && !this.testing) store.recordBoss(f.who, f.fightTime);
    w.fx.slow(0.2, 0.7);
    w.fx.impact = 0.15;
    w.fx.papers(f.x, 2, f.z, 24, 0xffffff, 9);
    if (f.fixed) {
      this.unveil(f);
      return;
    }
    this.felled = f;
    this.quiet = 0;
    this.lastBlow(f);
  }
  /** 名のある相手の、カットインの顔 */ protected foeFaces = new Map<Foe, string>();
  /** とどめを受けて、まだ場面を移していない幹部 */ private felled: Boss | null = null;
  /** 倒した幹部を見せる場面へ移る */
  private unveil(f: Boss) {
    const w = this.world;
    this.felled = null;
    this.setMode('reveal');
    this.hush();
    this.input.setEnabled(true);
    this.ui.hud(false);
    audio.play('');
    this.ui.reveal(f.who);
    const h = f.model.height;
    // 主人公が間に入らないよう、斜め前から写す
    w.cam.focus = {
      x: f.x,
      y: h * 0.55,
      z: f.z,
      dist: h * 2.6,
      height: h * 0.9,
      yaw: dirTo(f.x, f.z, this.player.x, this.player.z) + 0.95,
    };
  }
  /** とどめ。時間を遅くし、低い横顔の構図で見せる */
  private lastBlow(f: Foe) {
    const w = this.world,
      p = this.player;
    if (p.special) return;
    w.fx.slow(0.16, 0.75);
    w.fx.punch(0.8);
    // 手付けの技は、自分のカメラで最後まで見せる
    if (!f.hush) w.fight?.director.play(SHOTS.last, p, f);
  }

  // --- 勝った ---
  private win() {
    const b = this.battle!,
      l = this.life,
      p = this.player;
    this.swept = this.waved = this.gust = false;
    this.melted = [];
    this.setMode('victory');
    // 絵は先に開いておき、画面は、次にカメラが切り替わる所で細かくする
    if (!this.dojo.on) void AVATAR.body?.sharpen(this.display.renderer);
    this.hush();
    this.ui.hud(false);
    this.world.endFight();
    p.y = 0;
    this.tutorial.stop(false);
    if (b.lesson) l.taught = true;
    if (!b.practice) {
      b.spoils = collect(l, b.fallen, b.crowd && b.fallen.length === b.team.length);
      const hp = p.maxHp;
      this.grown();
      p.heal(p.maxHp - hp);
    }
  }
  /** 勝った後に、武器が消え終えたか */ private waved = false;
  /** 刀をさらう風が吹き始めたか */ private gust = false;
  /** 前に言った決め台詞の番号 */ private boast = 0;
  /** 勝った後の段と、その進み具合 */
  protected get victory() {
    return victoryAt(this.modeT);
  }
  protected updateVictory() {
    const b = this.battle!,
      w = this.world,
      p = this.player;
    const [step, k] = this.victory;
    if (step === 'WAIT') return;
    if (!this.swept) {
      // 倒れた相手は光になって消え、勝った姿だけを映す
      this.swept = true;
      // 奥義の氷や障壁が残っていると、決めの姿に突き刺さる
      w.fx.ice.hide();
      w.fx.ward.hide();
      for (const f of w.foes) {
        w.fx.blaze.sparks(f.x, 0.8, f.z, 18, p.element, 4, 1.2);
        f.gone = true;
      }
      w.cam.shot = null;
      w.cam.cut();
      if (!this.dojo.on) void this.vivid(true);
      AVATAR.body?.calm();
      audio.play('result');
      // 決め台詞。同じ言葉を続けない
      const L = HEROES[p.hero].win;
      this.boast = (this.boast + 1 + Math.floor(Math.random() * (L.length - 1))) % L.length;
      audio.say(p.hero, `win-${this.boast + 1}`);
      this.ui.boast(L[this.boast]);
    }
    this.dissolve();
    // 遠くから回り込みながら、決めた顔と姿の斜め前へ寄る。下の戦績に隠れないよう、顔は画面の上へ置く
    const c = Math.min(1, (k * VICTORY.pose) / (VICTORY.pose - 0.5)),
      e = c * c * c * (c * (c * 6 - 15) + 10),
      h = p.model.height,
      V = VICTORY.cam,
      mix = ([a, b]: readonly [number, number]) => a + (b - a) * e;
    AVATAR.body?.light(e);
    w.cam.focus = {
      x: p.x,
      y: h * 0.56 + (h * 0.44 - 0.42) * e,
      z: p.z,
      dist: mix(V.dist),
      height: h + mix(V.rise),
      yaw: p.dir + mix(V.yaw),
      fov: 32,
      shift: 0.17 * e,
    };
    if (step !== 'RESULT_UI' || this.ui.menuOpen) return;
    if (b.practice || !b.fallen.length) {
      this.leave();
      return;
    }
    audio.sfx('pickup');
    this.showSpoils();
  }
  /** 戦績の画面。一時停止から戻ったときも出し直す */
  protected showSpoils() {
    const b = this.battle!;
    this.ui.spoils(b.spoils!, b.fallen.length, () => this.leave());
  }

  /** 負けた後、同じ相手ともう一度 */
  protected rematch() {
    const b = this.battle;
    if (!b) return;
    b.lost++;
    audio.voice.stopAll();
    this.ui.closeSheet();
    this.boss = null;
    this.player.hp = this.player.maxHp;
    this.player.fury = b.back.fury;
    this.setMode('encounter');
    this.hush();
    audio.duck(false);
    this.shut();
  }
  /** 途中で逃げる */
  protected flee() {
    if (!this.battle?.flee) return;
    this.battle.fallen = [];
    this.leave();
    this.ui.toast('その場から逃げ出した', 1.8);
  }

  // --- 元の場所へ ---
  /** テストモードの入口へ戻る（menu.ts） */
  protected abstract openTests(): void;
  /** 戦いの場を片づける。元の場所はまだ隠れたまま */
  private clearArena() {
    const b = this.battle;
    if (!b) return;
    this.world.arena(null);
    if (this.world.stage === b.field) return;
    this.world.stage.dispose();
    this.world.stage = b.field;
  }
  /** 戦いをやめて、隠していた場所を出す */
  protected dropBattle() {
    const b = this.battle,
      w = this.world;
    if (!b) return;
    audio.voice.release();
    this.dojo.stop();
    this.battle = this.ready = null;
    this.swing = 0;
    this.lunge = null;
    this.story.struck = null;
    this.aimed = null;
    w.arena(null);
    if (w.stage !== b.field) w.stage.dispose();
    restShapes();
    w.stage = b.field;
    w.clearCombat();
    w.fx.clear();
    w.loot.clear();
    w.stage.group.visible = this.story.group.visible = true;
    w.practice = null;
    w.gentle = false;
    w.cam.battle = false;
    w.cam.shot = w.cam.focus = null;
    this.player.model.closeup = false;
    this.player.dropWeapon();
    this.player.change('suit');
    this.boss = null;
    this.stageLight();
    this.ui.foes([]);
    this.ui.versus(null);
    this.ui.slash(null);
  }
  /** 幕を閉じて元の場所へ戻り、結果を反映する */
  protected leave() {
    const b = this.battle!,
      tk = ++this.token;
    audio.voice.stopAll();
    this.ui.closeSheet();
    this.setMode('lift');
    this.hush();
    this.ui.hud(false);
    // 最上階の決着は、その場で結びへ進む
    if (b.boss === 'H' && b.fallen.length && !this.testing) {
      this.startEnding();
      return;
    }
    this.cutOut();
    window.setTimeout(
      () => {
        if (tk !== this.token) return;
        const p = this.player;
        this.dropBattle();
        if (this.testing) {
          this.ui.slash(false);
          this.openTests();
          return;
        }
        // 初戦では傷を負う。薬局で手当てをするまで、そのまま
        const hurt = b.lesson && !!b.fallen.length;
        if (hurt) this.life.hurt = true;
        p.reset(b.back.x, b.back.z, p.maxHp * (hurt ? HURT : 1));
        p.dir = b.back.dir;
        this.world.stage.rise(p.x, p.z);
        this.world.cat.come();
        this.world.cam.snap(b.back.yaw);
        this.ui.slash(false);
        // 名残の光と一緒に、スーツへ戻っている
        this.world.fx.blaze.sparks(p.x, 1, p.z, 22, p.element, 2.4, 1.1);
        audio.play(this.def.track);
        this.begin();
        this.input.setEnabled(!this.paused);
        if (b.fallen.length) this.settle(b);
        else if (!b.practice) this.save();
        if (hurt) this.say(wounded, null, () => this.save());
      },
      ENCOUNTER.shut * 1000 + 60,
    );
  }

  /** 勝った相手に応じた後始末 */
  private settle(b: Battle) {
    const l = this.life,
      { who, foe } = b.lead,
      street = this.def.theme === 'akiba' && who !== 'reception' && who !== 'guard';
    for (const f of b.team) if (f.who) l.absent.push(f.who);
    if (b.boss) l.absent.push(b.boss);
    tire(l, b.boss ? 'boss' : 'fight');
    this.grown();
    for (const a of this.story.actors) if (l.absent.includes(a.def.id)) a.out = true;
    this.story.refresh();
    // 朝に戦いすぎると遅刻する。初戦の分は数えない
    if (!b.lesson)
      this.clock = Math.max(
        this.clock,
        Math.min(this.clockCap + (l.phase === 'commute' ? 50 : 0), this.clock + FIGHT_MIN),
      );
    if (this.sagaFight) {
      this.sagaFight = false;
      this.sagaWon();
      return;
    }
    if (foe === 'joker') {
      l.jokers = (l.jokers ?? 0) + 1;
      this.player.addFury(100);
    } else if (foe === 'collector') {
      l.repelled++;
      l.dueDay = l.day + DEBT.beatDays;
      this.ui.report({ label: `取り立てを追い払った！ ${DEBT.beatDays / 7}週間は来ない`, pay: 0, rating: 0 });
    } else if (street) {
      l.sum.street += b.fallen.length;
      this.player.addFury(foe === 'jerk' ? 25 : 10);
      if (foe === 'jerk') this.ui.report({ label: 'スッキリ！ リミットアップ', pay: 0, rating: 0 });
      else if (b.crowd) this.ui.toast('集団をどかした！ 道があいた', 1.8);
    } else {
      this.atWork(who, foe);
      return;
    }
    this.save();
  }
  /** 会社の人を殴った後。仕事や残業の行方が決まる */
  private atWork(who: string | undefined, foe: SpoilId) {
    const l = this.life,
      j = this.job,
      by = !!who && j?.by === who,
      to = !!who && j?.to === who;
    if (this.grudge) {
      const r = overturn(l, this.grudge);
      this.grudge = null;
      this.player.addFury(40);
      audio.sfx('clear');
      this.settleJob({
        job: j?.title ?? '',
        label: r.label,
        good: true,
        rows: [
          ['月給', yen(r.pay, true), r.pay],
          ['評価', signed(r.rating), r.rating],
        ],
      });
      return;
    }
    if (l.ask && l.ask === who) {
      l.ask = null;
      this.outcome('freed');
      this.player.addFury(40);
      this.ui.toast('残業は消滅した。胸を張って帰ろう', 2.6);
    } else {
      const over = l.phase === 'job' && (by || to),
        rows = [
          this.outcome(
            (foe === 'chief' || foe === 'boss') && who !== 'guard'
              ? Math.random() < LIFE.punchLuck
                ? 'lucky'
                : 'punch'
              : 'mate',
            !over,
          ),
        ];
      if (over && to) rows.push(this.outcome('fail', false));
      // 仕事の相手を殴って仕事が終わったときも、成果を見せてから先へ進む
      if (over) {
        const pay = rows.reduce((n, r) => n + r.pay, 0),
          rating = rows.reduce((n, r) => n + r.rating, 0);
        this.settleJob({
          job: j?.title ?? '',
          label: rows[0].label,
          good: pay > 0,
          rows: [
            ['月給', yen(pay, true), pay],
            ['評価', signed(rating), rating],
          ],
        });
      }
    }
    if (l.phase !== 'job') this.save();
  }

  // --- 幹部戦 ---
  private summon(id: BossId) {
    const w = this.world,
      z = id === 'H' ? -3.4 : -3,
      b = summonBoss(w, id, z);
    this.boss = b;
    const k = foeForce(this.life, 'boss', id);
    b.steady(b.maxGuard * k.guard);
    b.pace *= k.pace;
    b.toughen(k.lv, k.hp * TOUGH.boss.hp, k.power * TOUGH.boss.power * this.mercy);
    w.foes.push(b);
    b.model.closeup = true;
    b.sync(1);
  }
  // --- 名のある相手の登場 ---
  /** 登場する相手 */ protected star: Foe | null = null;
  /** 登場の、済ませた区切りの数 */ private cut = 0;
  private tread = 0;
  /** 影だけの姿で歩み寄り、武器を振り下ろした光で正体を現す。負けた後のやり直しでは、現す所から */
  private entrance(b: Battle, f: Foe) {
    const w = this.world,
      c = f.kit?.el.a ?? 0xff3030;
    this.star = f;
    this.cut = this.tread = 0;
    b.step = 'show';
    f.model.silhouette(true, c);
    f.arm?.show(false);
    for (const o of w.foes) {
      if (o.voice) void audio.voice.load(o.voice);
      if (o !== f) o.model.group.visible = false;
    }
    this.setMode('intro');
    if (b.lost) this.modeT = INTRO.raise;
    this.input.setEnabled(true);
    w.setLight(0x000000, 0x000000, 0x000000, new THREE.Color(c).multiplyScalar(0.16).getHex(), 7, 34);
    // 天井や窓の明かりも沈めて、輪郭だけを見せる
    w.fx.blaze.mood(true, c);
    w.fx.blaze.dim = 1;
    audio.play('');
    this.walkIn(0);
    w.cam.cut();
  }
  /** 登場を1コマ進める */
  protected walkIn(real: number) {
    const f = this.star,
      w = this.world,
      { cam } = w,
      B = w.fx.blaze,
      I = INTRO,
      t = this.modeT;
    if (!f) return;
    const h = f.model.height,
      big = f.radius > 1,
      el = f.kit?.el ?? SHADOW,
      z = f.home.z,
      swing = bladeOf('heavy');
    f.dir = 0;
    if (t < I.raise) {
      // 床を鳴らして近づく。足もと → 全身
      const k = t / I.raise,
        far = big ? 2 : 3.6;
      f.x = f.home.x;
      f.z = z - far * (1 - k);
      f.model.pose(big ? f.idlePose : 'walk', w.time, 14);
      if (k * 3 > this.tread) {
        this.tread++;
        audio.sfx('heavy');
        w.fx.dust(f.x, f.z, 0);
        B.light(f.x, f.z, 4, el.a, 1.2);
      }
      cam.focus =
        k < 0.5
          ? { x: 0, y: h * 0.16, z: f.z, dist: h * 1.15, height: h * 0.14, yaw: 0.55, hard: true }
          : { x: 0, y: h * 0.56, z, dist: h * (2.5 - k * 0.4), height: h * 0.2, yaw: -0.3, hard: true };
    } else if (t < I.show) {
      // 顔に寄り、武器を振り上げて、光を集める
      const k = (t - I.raise) / (I.show - I.raise);
      if (this.cut < 1) {
        this.cut = 1;
        f.z = z;
        f.arm?.show(true);
        audio.sfx('warn');
        B.converge(f.x, h * 0.9, z, 60, 4, el);
        B.circle(f.x, 0.02, z, 2.6, el, 1, 3);
      }
      if (big) f.model.pose('robotUpR', t, 12);
      else f.model.pose('swing:heavy', -swing.s.pre * (0.5 + k * 0.5), 14);
      B.aura(f.x, 0, z, el, 0.9, 2);
      cam.focus = {
        x: f.x,
        y: h * 0.84,
        z,
        dist: h * (1.15 - k * 0.15),
        height: h * 0.62,
        yaw: 0.75,
        roll: 0.1 - k * 0.05,
        hard: true,
      };
    } else {
      const q = t - I.show;
      if (this.cut < 2) {
        this.cut = 2;
        this.bare();
        const x = f.x + Math.sin(f.dir) * 1.3,
          y = z + Math.cos(f.dir) * 1.3;
        B.crack(x, y, 2.8, el, 2.4);
        B.light(x, y, 7, el.a, 2.2);
        B.pillar(f.x - 1.7, z - 1.6, 0.6, 8, el, 0.8);
        B.pillar(f.x + 1.7, z - 1.6, 0.6, 8, el, 0.8);
        B.circle(f.x, 0.02, z, 3.2, el, 1.8, 1.5);
        B.dome(x, 0.2, y, 4, el, 0.6);
        B.sparks(x, 0.5, y, 60, el, 12, 1.5);
        w.fx.ring(x, y, 7, el.b, 0.5);
        w.fx.shock(x, 1, y);
        w.fx.flash = 0.5;
        w.fx.punch(0.8);
        audio.sfx('break');
        audio.sfx('shout');
        audio.say(f.voice, 'big');
        const s = billOf(f.key)!;
        this.ui.entrance(s, f.name, f.lv, `#${new THREE.Color(el.a).getHexString()}`);
      }
      // 振り下ろした形を見せてから、構え直す
      if (q < 0.7) f.model.pose(big ? 'robotDownR' : 'swing:heavy', Math.min(swing.s.post * 0.9, q * 1.4), 30);
      else f.model.pose(f.idlePose, w.time, 7);
      const cut = 0.8,
        k = q < cut ? q / cut : Math.min(1, (q - cut) / (I.end - I.show - cut)),
        e = 1 - (1 - k) ** 3,
        // 大型武器は、刃の先まで画面に入るように引く
        great = !!f.arm && isGreat(f.arm.id);
      cam.focus =
        q < cut
          ? {
              x: f.x,
              y: h * 0.46,
              z: z + 0.3,
              dist: h * ((great ? 1.8 : 1.35) + 0.2 * e),
              height: h * 0.26,
              yaw: -0.5 + k * 0.1,
              roll: -0.07 * (1 - k),
              hard: true,
            }
          : great
            ? // 構えた姿を、足元に近い所から見上げる
              {
                x: f.x,
                y: h * (0.9 - 0.04 * e),
                z,
                dist: h * (2.15 - 0.3 * e),
                height: h * 0.3,
                yaw: 0.35,
                roll: 0.05,
                hard: true,
              }
            : // 顔を見上げて、にらみつける表情を写す
              {
                x: f.x,
                y: h * 0.78,
                z,
                dist: h * (0.95 - 0.1 * e),
                height: h * 0.66,
                yaw: -0.3,
                roll: 0.05,
                hard: true,
              };
    }
    f.sync(real);
  }
  /** 影の姿と暗がりを解いて、曲を始める */
  private bare() {
    const f = this.star!;
    f.model.silhouette(false);
    f.arm?.show(true);
    this.world.fx.blaze.mood(false);
    this.world.fx.blaze.dim = 0;
    for (const o of this.world.foes) o.model.group.visible = true;
    this.stageLight();
    audio.play(this.boss?.boss.track ?? f.kit!.track);
  }
  protected endIntro() {
    const f = this.star!;
    this.token++;
    this.bare();
    f.x = f.home.x;
    f.z = f.home.z;
    f.dir = f.dirToPlayer;
    f.sync(0);
    this.star = null;
    this.ui.introOff();
    this.morph();
  }
  protected endReveal() {
    const b = this.boss!,
      w = this.world;
    this.ui.revealOff();
    w.cam.focus = null;
    w.fx.papers(b.x, 1.5, b.z, 30, 0xffffff, 8);
    w.fx.ring(b.x, b.z, 4, 0xffffff, 0.5);
    audio.sfx('leave');
    b.gone = true;
    this.boss = null;
    this.win();
  }

  protected startFinisher() {
    if (this.mode === 'finisher') return;
    const b = this.boss!;
    this.setMode('finisher');
    this.fin = FINISHER.start;
    this.finRate = 1;
    this.hush();
    this.input.setEnabled(true);
    this.ui.hud(false);
    this.ui.toast('', 0.01);
    this.ui.finisher(this.fin);
    audio.sfx('stamp');
    this.world.fx.slow(0.4, 0.3);
    this.world.cam.focus = { x: (b.x + this.player.x) / 2, y: 2.2, z: b.z, dist: 9.5, height: 4.4 };
  }
  protected updateFinisher(real: number) {
    if (this.modeT < 0.5) return;
    this.fin -= FINISHER.decayPerSec * this.finRate * real;
    if (this.fin <= 0) {
      this.finRate *= FINISHER.easierPerFail;
      this.fin = FINISHER.start;
      audio.sfx('heavy');
      this.player.hp = Math.max(1, this.player.hp - FINISHER.failDmg);
      this.ui.toast(TEXT.finisherFail, 1.4);
      this.modeT = 0;
    }
    this.ui.finisher(this.fin);
  }
  private pushStamp() {
    if (this.modeT < 0.5) return;
    this.fin += FINISHER.perTap;
    audio.sfx('push');
    this.ui.finisher(Math.min(1, this.fin), true);
    if (this.fin >= 1) {
      this.ui.finisher(null);
      const b = this.boss!;
      audio.sfx('stamp');
      this.world.fx.burst(b.x, 2.4, b.z + 1, 6);
      this.world.fx.ring(b.x, b.z, 8, 0xff3020, 0.6);
      this.ui.cutin('承認！！', '返却いたします', this.face());
      b.defeat();
    }
  }

  private startEnding() {
    const w = this.world,
      p = this.player;
    this.outcome('hanko');
    p.dropWeapon();
    p.change('suit');
    this.setMode('ending');
    this.input.setEnabled(true);
    audio.play('result');
    audio.sfx('clear');
    w.setLight(0xffe8d0, 0xa07060, 0xffe0a0, 0xf0a070, 24, 70);
    this.ui.toast(TEXT.shiage, 5);
    const ids: EnemyId[] = ['ghost', 'phone', 'ghostPaper', 'tout', 'ghost', 'phone', 'ghostPaper'];
    this.crowd = ids.map((id, i) => {
      const m = enemyModel(id);
      m.group.position.set(p.x + (i - 3) * 1.5, 0, p.z - 9 - (i % 3) * 1.6);
      w.scene.add(m.group);
      return m;
    });
    w.cam.focus = { x: p.x, y: 1.6, z: p.z - 1, dist: 8, height: 4 };
  }

  protected onPlayerDown() {
    this.world.stats.deaths++;
    this.setMode('dead');
    this.input.setEnabled(false);
    this.world.fx.slow(0.3, 0.8);
    audio.sfx('leave');
    audio.duck(true);
    if (store.data.run && !this.testing) {
      store.data.run.stats.deaths = this.world.stats.deaths;
      store.flush();
    }
  }

  protected onPress() {
    audio.unlock();
    if (this.paused) return;
    if (this.mode === 'ride' && this.modeT > 0.4) {
      this.nextRide();
      this.modeT = 0;
      return;
    }
    if (this.mode === 'encounter' && this.battle?.step === 'show' && this.modeT > 0.6) this.morph();
    else if (this.mode === 'encounter' && this.battle?.step === 'morph' && this.modeT > MORPH.skip) this.engage();
    else if (this.mode === 'intro' && this.modeT > 0.5) this.endIntro();
    else if (this.mode === 'reveal' && this.modeT > 0.9) this.endReveal();
    else if (this.mode === 'finisher') this.pushStamp();
    else if (this.mode === 'focus' && this.modeT > 0.6 && this.focus && !this.focus.done) {
      const r = this.focus.tap();
      audio.sfx(r === 'perfect' ? 'perfect' : r === 'good' ? 'push' : 'guard');
      this.ui.focus(this.focus, null, r);
    } else if (this.mode === 'ending' && this.modeT > 1.5) this.yearEnd();
  }
}
