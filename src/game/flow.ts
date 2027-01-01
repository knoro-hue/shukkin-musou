import { TALK_SHOTS, type Mood } from '../config/cutkeys';
import type { Object3D } from 'three';
import { journal } from '../core/journal';
import { rest } from '../render/thrift';
import { peopleMaps } from '../render/people';
import { streetPhotos } from '../render/photo';
import { JERK } from '../config/street';
import { WEAPONS } from '../config/weapons';
import { audio, vibrate } from '../audio/audio';
import { Boss } from '../battle/bosses';
import { World } from '../combat/world';
import { LIFE, type Outcome } from '../config/life';
import { HALL, inHall } from '../config/hall';
import { ROUTE, STAGES, stageIndex, type StageDef, type Theme } from '../config/stages';
import { GRADES } from '../config/look';
import { WORLD } from '../config/world';
import { Input } from '../input/input';
import { type Job } from '../life/jobs';
import { refill } from '../life/plus';
import { myCat } from '../life/cats';
import { bodyOf } from '../life/total';
import { apply, Focus, newLife, type Life } from '../life/life';
import { unseal } from '../render/vault';
import { Avatar, AVATAR, parseVrm } from '../render/vrm';
import { elementOf, imbued, type ElementDef } from '../config/elements';
import { STYLES } from '../config/moves';
import { AVATARS, dyeKey, type Colors, type DyeId } from '../config/avatars';
import { heroModel, suitName } from '../render/models';
import { checkOffline, goOffline, offline } from '../save/offline';
import { shelved, stocked } from '../save/stock';
import { OUTFIT_IDS, OUTFITS, type OutfitId } from '../config/heroes';
import { gainsOf, lookCode, PAJAMA, WARDROBE, type Closet } from '../config/wear';
import { hasLook, isSewn, loadLook, tailor } from '../render/people';
import { Player } from '../player/player';
import { renderCutin, renderCutinLater } from '../render/portraits';
import type { CharModel } from '../render/rig';
import { newStats, store } from '../save/save';
import { SAGA, sagaNow, sagaWhen } from '../story/saga';
import { AIR, Springs } from '../render/spring';
import { Stage } from '../stage/stage';
import { nameOf } from '../story/script';
import { Story, type Target } from '../story/story';
import type { After, Ctx } from '../story/types';
import { Screen } from '../ui/screen';
import { Tutorial } from '../tutorial';
import { Ui, type MenuActions } from '../ui/ui';
import type { Battle } from './battle';
import { hm, LIGHTS, type GoalInfo, type Mode } from './common';
import type { Display } from './display';
import { FOE_FILES, rehearseFoes } from '../render/foebody';

/** 進行の土台：状態、場所の移動、保存、道案内 */
export abstract class Flow {
  readonly world = new World();
  screen!: Screen;
  ui!: Ui;
  input!: Input;
  player!: Player;
  story!: Story;
  protected tutorial!: Tutorial;
  protected display!: Display;
  mode: Mode = 'title';
  paused = false;
  life: Life = newLife(1);
  protected evening = false;
  protected clock = LIFE.startMin;
  protected stageI = 0;
  protected seated = false;
  protected focus: Focus | null = null;

  /** 会話が終わったときの続き */
  protected then: ((a: After) => void) | null = null;
  protected modeT = 0;
  protected talkCd = 0;
  /** 進行中の戦い */ battle: Battle | null = null;
  protected boss: Boss | null = null;
  protected crestT = 0;
  protected crestN = 0;
  protected jokerTold = false;
  protected crowd: CharModel[] = [];
  protected token = 0;
  /** 本筋の戦いの最中か。勝つと次へ進む */
  protected sagaFight = false;
  /** もちゃが新しい遊びを案内している間。街の人は絡んでこない */ protected coaching = false;

  /** いまの仕事と、今日すでに出た仕事 */
  job: Job | null = null;
  protected used: string[] = [];
  protected wayT = 0;
  protected wayAt = 0;
  protected actions!: MenuActions;
  protected faces: Record<string, string> = {};
  /** 先に描いて、すぐ出せる状態で持っておく顔の絵 */ private drawn = new Map<string, HTMLImageElement>();

  /** カットインの顔。主人公・服装・属性の組み合わせごとに1度だけ描く */
  protected face() {
    const { cut, outfit, element } = this.player,
      key = this.faceKey(element),
      // その属性の絵がまだ無ければ、用意できている別の属性の絵で済ませる。その場で描くと、画面が止まる
      near = [...this.drawn].find(
        ([k]) => k.startsWith(`${cut}-${outfit}-`) && !Object.keys(TALK_SHOTS).some((q) => k.endsWith(`-${q}`)),
      )?.[1].src;
    return this.faces[key] ?? near ?? (this.faces[key] = renderCutin(this.display.renderer, cut, outfit, element));
  }
  /** 会話の決め台詞に出す顔。まだ用意できていなければ技の顔で済ませ、会話の途中では決して描かない */
  protected talkFace(mood: Mood) {
    return this.faces[this.moodKey(mood)] ?? this.face();
  }
  private moodKey(mood: Mood) {
    return `${this.faceKey(this.player.element)}-${mood}`;
  }
  private moodT = 0;
  /** 決め台詞の顔を、1枚ずつ描いておく。会話の前の暗転か、街を歩いている間に済ませる。gap は1枚ごとの間（ミリ秒） */
  protected async warmMoods(gap: number, go = () => true) {
    const turn = ++this.moodT,
      { cut, outfit, element } = this.player,
      // 会話が始まった・着替えたら、やめる
      on = () => turn === this.moodT && this.mode !== 'talk' && this.player.outfit === outfit && !!AVATAR.body && go();
    for (const mood of Object.keys(TALK_SHOTS) as Mood[]) {
      const key = this.moodKey(mood);
      if (this.faces[key]) continue;
      await new Promise((done) => setTimeout(done, gap));
      if (!on()) return;
      await AVATAR.body?.sharpen(this.display.renderer);
      if (!on()) return;
      const im = await renderCutinLater(this.display.renderer, cut, outfit, element, TALK_SHOTS[mood]);
      if (this.player.outfit !== outfit || this.faces[key]) {
        URL.revokeObjectURL(im.src);
        continue;
      }
      this.drawn.set(key, im);
      this.faces[key] = im.src;
    }
  }
  private faceKey(el: ElementDef) {
    const { cut, outfit } = this.player;
    return `${cut}-${outfit}-${el.kind}-${el.a}`;
  }
  /** いまの武器の技が使う属性ぜんぶ。魔導書は術ごとに違う */
  private get inks(): ElementDef[] {
    const { style } = WEAPONS[this.player.own],
      base = imbued(style);
    return style === 'psy'
      ? [base, ...STYLES.psy.techs.map((m) => imbued(style, m.element, m.element && !!m.dark))]
      : [base];
  }
  /** 技のたびに出し入れする、光・残像・空気のゆがみ */
  protected get effects(): Object3D[] {
    const { fx, player } = this.world;
    return [fx.group, fx.blaze.floor, fx.air.scene, player.model.group];
  }
  private warmT = 0;
  /** 奥義の映像とカットインの絵を、使う前に裏で用意する。着替えた・武器を替えた・色を替えたときに呼ぶ */
  /** 姿見の前にいる */ protected get fitting() {
    return false;
  }
  protected warmCuts() {
    window.clearTimeout(this.warmT);
    // 姿見の前では次々に着替える。技の下描きは重いので、離れてから1回だけ行う
    if (this.fitting) return;
    // 続けて選んでいる間は、落ち着くまで待つ
    this.warmT = window.setTimeout(() => void this.prepareCuts().catch((e) => console.warn(e)), 500);
  }
  /** 技や映像の途中には割り込まない */
  private get idle() {
    const F = this.world.fight;
    return this.still <= 0 && !this.player.special && (!F || F.phase === 'command');
  }
  private async prepareCuts() {
    const { player: p, display } = this,
      who = () => `${p.cut}-${p.outfit}-${p.own}`,
      was = who(),
      turn = this.warmT,
      // 着替えや色替えがあれば、そちらの用意に任せてやめる。技の途中なら、終わってからやり直す
      go = () => {
        if (this.warmT !== turn || was !== who() || !AVATAR.body) return false;
        if (this.idle) return true;
        this.warmCuts();
        return false;
      };
    if (!go()) return;
    await journal.span('命令の組み立て', () => display.post.warmAir(this.world.fx.air, this.world.cam.cam));
    if (!go() || !(await journal.span('命令の確かめ', () => display.meet(go)))) return;
    if (
      !(await journal.span('技の下描き', () =>
        display.rehearse(this.world.scene, this.effects, this.world.cam.cam, go),
      ))
    )
      return;
    // 前の服の絵は手放す
    for (const [k, im] of this.drawn) {
      if (k.startsWith(`${p.cut}-${p.outfit}-`)) continue;
      URL.revokeObjectURL(im.src);
      this.drawn.delete(k);
      delete this.faces[k];
    }
    for (const el of this.inks) {
      const key = this.faceKey(el);
      if (this.faces[key]) continue;
      // 1枚ずつ、間を空けて描く
      await new Promise((done) => setTimeout(done, 60));
      await AVATAR.body?.sharpen(display.renderer);
      if (!go()) return;
      const im = await journal.span('顔の絵', () => renderCutinLater(display.renderer, p.cut, p.outfit, el));
      if (this.warmT !== turn || this.faces[key]) {
        URL.revokeObjectURL(im.src);
        if (this.warmT !== turn) return;
        continue;
      }
      this.drawn.set(key, im);
      this.faces[key] = im.src;
    }
    await this.warmMoods(400, () => go() && !this.fighting);
  }

  protected get style() {
    return store.data.style;
  }
  protected get kit() {
    return AVATARS[this.style.who];
  }
  /** モデルを組み立てる順番。重い読み込みを重ねず、いつも1つずつ、最後に選んだものを着る */
  private turn = 0;
  private work: Promise<void> = Promise.resolve();

  /** 服を、モデルのものにするか、選んだ服装にするか */
  protected takeBody(own: boolean) {
    if (this.style.own === own) return;
    this.style.own = own;
    store.flush();
    void this.compose();
  }
  /** モデルの服を着る設定でも、パジャマの間は頭だけを借りる */
  protected get wantsWhole() {
    return !WARDROBE || (this.style.own && !this.cozy);
  }
  private whole: boolean | null = null;
  private inked = 0;
  /** 色を替える。空なら元の色 */
  protected tint(part: DyeId, hex: string) {
    if (part === 'coat' || part === 'pants') {
      const k = this.dyeOf(part);
      if (hex) this.style.dyed[k] = hex;
      else delete this.style.dyed[k];
    } else this.style.colors[part] = hex;
    this.paint();
    // なぞっている間は何度も呼ばれるので、指が止まってから保存する
    window.clearTimeout(this.inked);
    this.inked = window.setTimeout(() => store.flush(), 400);
  }
  private dyeOf(part: 'coat' | 'pants') {
    const { outfit, on } = this.worn;
    return dyeKey(part, {
      outfit,
      item: part === 'coat' ? on.top : on.bottom,
      own: this.whole ? this.style.who : undefined,
    });
  }
  /** いま着ている物の色。服の色は、その服を染めたときだけ付く */
  protected get tints(): Colors {
    const { colors, dyed } = this.style;
    return { ...colors, coat: dyed[this.dyeOf('coat')] ?? '', pants: dyed[this.dyeOf('pants')] ?? '' };
  }
  private paint() {
    AVATAR.colors = this.tints;
    AVATAR.body?.paint(AVATAR.colors);
    this.player.model.paint(AVATAR.colors);
    this.faces = {};
    for (const im of this.drawn.values()) URL.revokeObjectURL(im.src);
    this.drawn.clear();
    this.warmCuts();
  }
  /** 主人公を組み立てて着る */
  protected compose(): Promise<void> {
    const turn = ++this.turn;
    this.ui.vrmChanged();
    return (this.work = this.work.then(async () => {
      if (turn !== this.turn) return;
      const { style } = this,
        whole = (this.whole = this.wantsWhole),
        slow = window.setTimeout(() => this.ui.toast('着替え中', 20), 500);
      try {
        const data = await unseal(await stocked(`models/${style.who}.bin`));
        if (turn !== this.turn) return;
        // 2体分の絵がメモリに重なると、電話では落ちることがある。前のモデルを片づけてから組み立てる
        AVATAR.body?.dispose();
        AVATAR.body = null;
        AVATAR.body = new Avatar(await parseVrm(data, whole ? 'all' : 'head', style.who));
        AVATAR.body.deck(this.worn.on);
        AVATAR.body.relax(whole && this.cozy);
        this.paint();
        this.player.suitUp();
        this.player.sync(0);
        this.dressed();
        window.clearTimeout(slow);
        this.ui.toast('', 0.01);
      } catch (e) {
        console.warn(e);
        window.clearTimeout(slow);
        this.ui.toast('モデルを読み込めませんでした。通信を確かめて、開き直してください', 3);
      }
      this.ui.vrmChanged();
    }));
  }
  /** 起動したとき。主人公を着て、残りの素材は遊んでいる裏で端末に入れる */
  protected async startVrm() {
    // 自分のVRMを選べた頃に、端末へ残したファイルを片づける
    globalThis.indexedDB?.deleteDatabase('shukkin-avatar');
    await this.compose();
    const kept = [
      `models/${this.style.who}.bin`,
      ...FOE_FILES,
      ...(WARDROBE ? OUTFIT_IDS.flatMap((o) => ['bin', 'webp'].map((x) => `people/${this.kit.cut}-${o}.${x}`)) : []),
    ];
    offline.changed = () => this.ui.offline();
    offline.start = () => void goOffline(kept);
    await checkOffline(kept);
  }

  /**
   * 主人公と名のある敵の塗りを、全部の場所の分だけ組み立てておく。読み込みの画面の裏で済ませ、遊び始めてから止めない。
   * 敵のモデルがまだ端末に無い初めての起動では、主人公だけにする。敵は遊んでいる裏で届く
   */
  protected async foresee() {
    const { cam } = this.world.cam;
    await this.display.foresee(this.player.model.group, cam);
    for (const f of ['suit', 'armed'] as const) {
      AVATAR.body?.turn(f);
      this.display.upload(this.world.scene, cam);
    }
    AVATAR.body?.turn('suit');
    if (await shelved(FOE_FILES[0]))
      await rehearseFoes(
        (g) => this.display.foresee(g, cam),
        () => true,
      );
  }
  /** シャワーの後、家を出るまではパジャマで過ごす。能力は、選んでいる服のまま変わらない */
  protected get cozy() {
    const l = this.life;
    return l.phase === 'home' && Math.abs(l.washed) === l.day;
  }
  /** 試着している服。null なら、着ている服のまま */ protected trial: { outfit: OutfitId; on: Closet['on'] } | null =
    null;
  protected get worn() {
    if (WARDROBE && this.cozy && !this.trial) return PAJAMA[this.kit.cut];
    return this.trial ?? { outfit: this.life.outfit, on: this.life.closet.on };
  }
  /** 仕立ての番号。別の服を選んだら、前の分をやめる */ private sewN = 0;
  /** 選んだ服装にする。素材がまだ無ければ、届くまで標準の服で待つ */
  protected dress() {
    if (this.whole !== null && this.whole !== this.wantsWhole) void this.compose();
    AVATAR.body?.deck(this.worn.on);
    // モデルの服のままなら、布だけを部屋着に替える
    AVATAR.body?.relax(this.wantsWhole && this.cozy);
    const { hero } = this.life,
      code = () => lookCode(this.worn.outfit, this.worn.on),
      outfit = code(),
      { cut } = this.kit,
      look = suitName(cut, outfit),
      ready = hasLook(look);
    const turn = ++this.sewN;
    if (ready && this.fitting && !isSewn(look)) {
      // 姿見の前では、画面を止めないよう少しずつ仕立て、出来上がってから着替える
      void tailor(look, () => turn === this.sewN && code() === outfit && this.kit.cut === cut).then(async (ok) => {
        if (!ok) return;
        // 体の形を組むのと、モデルに着せるのも、別のコマに分ける
        const made = heroModel(cut, outfit);
        await new Promise(requestAnimationFrame);
        if (turn !== this.sewN) return made.dispose();
        AVATAR.colors = this.tints;
        this.player.become(hero, cut, outfit, made);
        AVATAR.body?.paint(AVATAR.colors);
        this.dressed();
      });
      return;
    }
    // 着替えの途中では、届くまで今の服のまま待つ
    // 色は服ごとに違う。着替えると同時に、その服の色へ替える
    if (ready) AVATAR.colors = this.tints;
    this.player.become(hero, cut, ready ? outfit : this.player.cut === cut ? this.player.outfit : 'suit');
    if (ready) {
      AVATAR.body?.paint(AVATAR.colors);
      return;
    }
    loadLook(look).then(
      () => {
        if (code() !== outfit || this.kit.cut !== cut) return;
        if (this.fitting) return this.dress();
        AVATAR.colors = this.tints;
        this.player.become(hero, cut, outfit);
        AVATAR.body?.paint(AVATAR.colors);
        this.dressed();
      },
      () => code() === outfit && this.ui.toast('服を読み込めませんでした。通信を確かめてください', 2.4),
    );
  }
  /** 着替えた姿を、出す前に準備しておく */
  protected dressed() {
    void this.display.prepare(this.world.scene, this.world.cam.cam);
    this.warmCuts();
  }

  /** 奥義の前に、顔の帯を見せて止まっている残り（秒）。この間は描き直さず、端末を休ませる */ protected still = 0;

  // --- 主人公選び ---
  protected demo: { t: number } | null = null;

  /** ビルの中にいる */
  protected inside = false;

  protected get def(): StageDef {
    return STAGES[this.stageI];
  }

  protected ctx(): Omit<Ctx, 'after'> {
    return {
      life: this.life,
      evening: this.evening,
      fit: this.player.hp > this.player.maxHp * JERK.mercy,
      heal: (v) => {
        this.player.heal(v);
        audio.sfx('heal');
      },
      spirit: (v) => this.player.addGauge(v),
    };
  }

  /** 戦いをやめて元の場所を出す（battle.ts） */
  protected abstract dropBattle(): void;
  /** いまの場面を1コマ描く（game.ts） */ protected abstract draw(): void;

  /** 戦っている最中か */
  get fighting() {
    return this.battle !== null;
  }

  /** いま話しかけたり座ったりできる相手 */
  protected get talkTarget(): Target | null {
    return this.mode === 'play' &&
      !this.fighting &&
      !this.tutorial.active &&
      this.talkCd <= 0 &&
      this.player.state === 'free'
      ? this.story.near(this.player.x, this.player.z)
      : null;
  }

  protected get inRun() {
    return !['title', 'result', 'home'].includes(this.mode);
  }

  protected setMode(m: Mode) {
    if (m !== 'victory') {
      AVATAR.body?.light(0);
      this.ui.boast(null);
    }
    if (m !== 'play') {
      this.player.stopSpecial();
      this.unstill();
    }
    this.mode = m;
    this.modeT = 0;
    if (this.display.keen && !['encounter', 'intro', 'reveal', 'victory'].includes(m)) void this.vivid(false);
  }
  /** 戦いの始まりと勝利の間だけ、画面も主人公の絵も、いちばん細かくする */
  protected vivid(on: boolean) {
    this.display.vivid(on, store.data.settings.cap);
    return AVATAR.body?.vivid(this.display.renderer, on && this.display.post.level === 'full');
  }

  /** 帯を途中でやめる */
  protected unstill() {
    this.still = 0;
    this.ui.cutOff();
  }
  protected begin() {
    this.voices();
    this.setMode('play');
    this.ui.closeSheet();
    this.ui.hud(true);
    this.input.setEnabled(true);
    this.talkCd = 0.4;
  }

  protected endCinematic() {
    this.demo = null;
    this.tutorial.stop(false);
    this.ui.introOff();
    this.ui.revealOff();
    this.ui.finisher(null);
    this.ui.elevator(false);
    this.ui.fade(false);
    this.ui.combo(0);
    this.ui.toast('', 0.01);
    this.ui.focus(null);
    this.world.cam.focus = null;
    for (const m of this.crowd) m.dispose();
    this.crowd = [];
    this.dropBattle();
    this.boss = null;
    this.focus = null;
    this.seated = false;
    this.then = null;
    this.ui.talk(null);
    this.ui.quest(null);
    this.ui.way(null);
  }

  // --- 場所の移動 ---
  protected loadStage(id: Theme) {
    const w = this.world;
    this.dropBattle();
    w.clearCombat();
    w.fx.clear();
    w.loot.clear();
    this.story.clear();
    const was = w.stage as Stage | undefined,
      // 題名の後ろに見えている街から、そのまま始める。作り直すと、画面が1秒近く止まる
      keep = !!was && id !== 'home' && was.def === STAGES[stageIndex(id)] && was.evening === this.evening && was.fresh;
    if (was && !keep) was.dispose();
    this.stageI = stageIndex(id);
    this.jokerTold = false;
    this.crestT = this.crestN = 0;
    this.seated = false;
    this.sagaFight = false;
    const d = this.def,
      out = d.theme === 'akiba';
    if (!keep) {
      w.stage = new Stage(d, this.evening, this.life.room);
      w.scene.add(w.stage.group);
    }
    w.outdoor(out);
    Springs.air.set(...AIR[id]);
    this.inside = out && inHall(this.player.x, this.player.z);
    w.stats ??= newStats();
    w.cam.half = d.half;
    w.cam.boxes = w.stage.boxes;
    w.cam.ground = w.stage.ground ?? null;
    w.cam.lift = (x, z) => w.stage.lift(x, z);
    w.cam.room = out ? null : { minX: -d.half + 0.35, maxX: d.half - 0.35, minZ: d.zMin + 0.4, maxZ: d.zMax + 1 };
    this.story.load(d.id);
    this.stageLight();
    if (!out) w.dropShadow();
    else if (!keep) w.bake(this.display.renderer);
    rest(w.scene, [...peopleMaps(), ...streetPhotos(out)]);
    void this.display.prepare(w.scene, w.cam.cam);
    this.display.upload(w.scene, w.cam.cam);
    audio.play(d.track);
  }

  protected stageLight() {
    this.display.post.grade = GRADES[this.def.theme === 'akiba' && this.evening ? 'evening' : this.def.theme];
    const l = LIGHTS[this.def.theme === 'akiba' && this.evening ? 'evening' : this.def.theme];
    this.world.setLight(l.sky, l.ground, l.key, l.bg, l.near, l.far);
  }

  /** その場所に入ったときの立ち位置 [x, z, カメラの向き]。向き 0 は奥(-z)を見る */
  protected spawn(id: Theme): [number, number, number] {
    if (id === 'akiba') return this.evening ? [HALL.lift.x + 2.4, HALL.lift.z, -Math.PI / 2] : [0, 6.5, 0];
    return id === 'office' ? [0, 10.4, 0] : [0, 2.5, 0];
  }

  protected enter(at: [number, number, number], hp: number, gauge: number) {
    this.player.reset(at[0], at[1], hp, gauge);
    this.player.dir = at[2] + Math.PI;
    this.world.cat.come();
    this.world.cam.snap(at[2]);
  }

  /** 扉を閉めて場所を変える */
  protected travel(to: Theme, title: string, sub: string, after?: () => void) {
    this.setMode('lift');
    this.input.setEnabled(false);
    this.world.endFight();
    this.ui.quest(null);
    this.ui.way(null);
    this.ui.tag(null);
    audio.sfx('elevator');
    vibrate(20);
    this.ui.elevator(true, title, sub);
    const tk = ++this.token,
      { hp, gauge } = this.player;
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.loadStage(to);
      this.enter(this.spawn(to), Math.min(this.player.maxHp, hp + 15), gauge);
      after?.();
      this.save();
    }, 700);
    window.setTimeout(() => {
      if (tk !== this.token) return;
      this.ui.elevator(false);
      this.begin();
      this.input.setEnabled(!this.paused);
      this.ui.toast(this.def.name, 1.8);
    }, 1700);
  }

  /** 能力と装備を体に反映する */
  /** 主人公と、いま持っている武器の声を先に読む */
  private voices() {
    void audio.voice.equip(this.life.hero, WEAPONS[this.life.gear].style);
  }

  protected grown() {
    refill(this.life);
    const l = this.life,
      p = this.player,
      h = this.kit;
    l.hero = h.voice;
    if (this.mode !== 'title') this.voices();
    const b = bodyOf(l, h),
      { arm } = b;
    p.maxHp = b.hp;
    p.hp = Math.min(p.hp, p.maxHp);
    p.power = b.power;
    p.speed = b.speed;
    p.nimble = b.nimble;
    p.taken = b.taken;
    p.thrift = b.thrift;
    p.traits = b.traits;
    p.abilities = b.abilities;
    this.dress();
    if (p.own !== l.gear || p.mine.kind !== arm.kind || p.mine.tier !== arm.tier) {
      p.dropWeapon();
      p.own = l.gear;
    }
    p.mine = arm;
    this.warmCuts();
    l.element = elementOf(WEAPONS[l.gear].style);
    p.element = imbued(WEAPONS[l.gear].style);
    this.world.cat.become(l.cat, myCat(l));
    this.ui.hero = h.name;
  }

  private brawl = false;
  /** 喧嘩の始まりと終わりに働く、服装の能力 */
  protected outfitTurn() {
    const on = this.fighting && this.mode === 'play' && !this.battle!.practice;
    // 登場や決着の場面では切り替えない
    if (this.fighting && !on) return;
    if (on === this.brawl) return;
    this.brawl = on;
    const p = this.player,
      { outfit } = this.life,
      o = OUTFITS[outfit];
    if (on) {
      p.addGauge(gainsOf(outfit, this.life.closet.on).start);
    }
    if (on && outfit === 'three') void 0;
    else if (!on && outfit === 'tweed' && !p.isDown && p.hp < p.maxHp) p.heal(o.value);
    else return;
    this.ui.toast(`${o.name}「${o.skill}」`, 1.3);
  }

  /** テストモードで試しているもの。この間は、何も保存に残さない */ protected testing: 'home' | 'boss' | null = null;
  /** 駅ビルへ入る前の、街の場所と体の具合 */
  protected outside: {
    x: number;
    z: number;
    dir: number;
    yaw: number;
    hp: number;
    gauge: number;
    fury: number;
  } | null = null;
  protected save(fresh = false) {
    refill(this.life);
    if (this.testing) return;
    const p = this.player,
      // 戦いの途中なら、始める前の場所と体の具合を残す
      // 駅ビルにいる間は、入る前の街の場所を残す
      at = this.battle?.back ??
        this.outside ?? { x: p.x, z: p.z, yaw: this.world.cam.yaw, hp: p.hp, gauge: p.gauge, fury: p.fury };
    store.saveRun({
      life: { ...this.life, job: null },
      stage: this.outside ? stageIndex('akiba') : this.stageI,
      evening: this.evening,
      hp: at.hp,
      gauge: at.gauge,
      fury: at.fury,
      clock: this.clock,
      stats: this.world.stats,
      pos: fresh ? undefined : [at.x, at.z, at.yaw],
    });
    if (!fresh) this.ui.saved();
  }

  /** 時計が自然に進む上限。用事が済むまで、次の区切りを越えない */
  protected get clockCap() {
    const l = this.life;
    return l.phase === 'leave'
      ? 23 * 60
      : l.phase === 'desk' && l.slot > 0
        ? LIFE.slots[l.slot] - 5
        : l.phase === 'job'
          ? LIFE.endMin - 10
          : LIFE.slots[0] - 5;
  }

  // --- 今やること ---
  /** 自宅の中にいる */
  protected get atHome() {
    return this.def.theme === 'home' && this.life.phase === 'home';
  }
  /** 使える出入口。行き先が無いときは null */
  protected get door(): { x: number; z: number; r: number } | null {
    const d = this.def,
      l = this.life;
    if (d.theme === 'akiba') return d.doors[this.evening ? 1 : 0];
    return d.theme === 'office' && l.phase === 'leave' ? d.doors[0] : null;
  }

  /** 本筋の行き先。いまの場所で進められるときだけ */
  get saga(): GoalInfo | null {
    const s = sagaNow(this.life);
    if (!s || !['desk', 'leave'].includes(this.life.phase)) return null;
    const here = this.def.theme === 'office' ? 'office' : this.def.theme === 'akiba' && this.evening ? 'akiba' : null,
      a = this.story.actor(s.who);
    if (here !== s.stage || !a?.shown) return null;
    return {
      title: `メインストーリー ${'一二三四五六'[s.ch - 1]}章`,
      text: s.goal,
      x: a.x,
      z: a.z,
      y: a.model.height + 0.45,
      id: s.who,
    };
  }
  /** 本筋の帯。進められる間は光り、進められない日は続きの時期だけを出す。完結したら出さない */
  protected get tale(): { title: string; goal: string; lit: boolean } | null {
    const g = this.saga;
    if (g) return { title: g.title, goal: g.text, lit: true };
    if (!SAGA[this.life.saga.at]) return null;
    return { title: 'メインストーリー', goal: sagaWhen(this.life, this.def.theme, this.evening), lit: false };
  }
  get goal(): GoalInfo | null {
    const l = this.life,
      d = this.def,
      at = (title: string, text: string, id: string): GoalInfo => {
        const q = this.story.point(id)!;
        return { title, text, ...q, id };
      },
      dr = this.door,
      go = (title: string, text: string): GoalInfo => ({ title, text, x: dr!.x, z: dr!.z, y: 1.8, id: 'door' });
    if (d.theme === 'akiba')
      return this.evening
        ? go('退勤', `${WORLD.station}へ帰る`)
        : go('出勤', inHall(this.player.x, this.player.z) ? '3階のエレベーターで18階へ' : `${WORLD.building}へ向かう`);
    if (d.theme === 'home') return null;
    if (d.theme !== 'office') return null;
    const t = this.job;
    if (l.phase === 'leave') return go('退勤', 'エレベーターへ');
    if (t?.kind === 'errand') return at(t.title, `${nameOf(t.to!)}に渡す`, t.to!);
    if (t?.kind === 'meeting') return at(t.title, '会議室で着席する', 'meet');
    return at('勤務', l.slot === 0 ? '自分の席に着く' : `席で次の仕事を待つ（${hm(LIFE.slots[l.slot])}）`, 'seat');
  }

  /** 街では、見通せる一番先の曲がり角を指す。距離は道のり */
  wayPoint(g: GoalInfo): { x: number; y: number; z: number; dist: number } {
    const p = this.player,
      gr = this.world.stage.ground,
      direct = { x: g.x, y: g.y + this.world.stage.lift(g.x, g.z), z: g.z, dist: Math.hypot(g.x - p.x, g.z - p.z) };
    if (!gr || g.id !== 'door') return direct;
    const R = this.evening ? [...ROUTE.out].reverse() : ROUTE.in,
      st = this.world.stage,
      up = (y: number, x: number, z: number) => y + st.lift(x, z),
      clear = ([x, z]: [number, number]) => {
        const d = Math.hypot(x - p.x, z - p.z),
          n = Math.ceil(d);
        for (let i = 1; i < n; i++)
          if (gr.clear(p.x + ((x - p.x) * i) / n, p.z + ((z - p.z) * i) / n) < 0.6) return false;
        return d < 60;
      };
    if ((this.wayT -= 1) <= 0) {
      this.wayT = 12;
      let k = -1;
      for (let i = R.length - 1; i >= 0; i--)
        if (clear(R[i])) {
          k = i;
          break;
        }
      if (k < 0) {
        let bd = Infinity;
        R.forEach(([x, z], i) => {
          const d = Math.hypot(x - p.x, z - p.z);
          if (d < bd) {
            bd = d;
            k = i;
          }
        });
      }
      this.wayAt = k;
    }
    const k = Math.min(this.wayAt, R.length - 1),
      [x, z] = R[k];
    let dist = Math.hypot(x - p.x, z - p.z);
    for (let i = k; i < R.length - 1; i++) dist += Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]);
    return { x, y: up(1.8, x, z), z, dist };
  }

  /** 給料と評価に反映して知らせる */
  protected outcome(k: Outcome, show = true) {
    const r = apply(this.life, k),
      good = r.pay > 0 || r.rating > 0;
    if (show) this.ui.report(r);
    audio.sfx(good ? 'clear' : r.pay < 0 || r.rating < 0 ? 'guard' : 'ui');
    if (!good && r.pay < 0) vibrate(40);
    return r;
  }
}
