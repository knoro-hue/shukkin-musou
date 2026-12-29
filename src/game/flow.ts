import { WEAPONS } from '../config/weapons';
import { audio, vibrate } from '../audio/audio';
import { Boss } from '../battle/bosses';
import { World } from '../combat/world';
import { LEVEL } from '../config/battle';
import { LIFE, type Outcome } from '../config/life';
import { HALL, inHall } from '../config/hall';
import { ROUTE, STAGES, stageIndex, type StageDef, type Theme } from '../config/stages';
import { GRADES } from '../config/look';
import { Cinema } from '../render/cinema';
import { PLAYER } from '../config/tuning';
import { WORLD } from '../config/world';
import { Input } from '../input/input';
import { type Job } from '../life/jobs';
import { refill } from '../life/plus';
import { myCat } from '../life/cats';
import { armOf, armState } from '../life/arms';
import { traitsOf } from '../life/orbs';
import { apply, Focus, newLife, type Life } from '../life/life';
import { SKILL_UP } from '../config/grow';
import { Avatar, AVATAR, parseVrm, type Part, type VrmBody } from '../render/vrm';
import { dropAvatar, keepAvatar, keptAvatar } from '../save/avatar';
import { elementOf, imbued } from '../config/elements';
import { DYES, type DyeId } from '../config/dyes';
import { AVATARS, type AvatarId } from '../config/avatars';
import { lookName } from '../config/hairs';
import { HEROES, OUTFITS } from '../config/heroes';
import { hasLook, loadLook } from '../render/people';
import { Player } from '../player/player';
import { renderCutin } from '../render/portraits';
import type { CharModel } from '../render/rig';
import { newStats, store } from '../save/save';
import { sagaNow } from '../story/saga';
import { AIR, Springs } from '../render/spring';
import { easeHp } from '../life/room';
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
  protected focusFor: 'job' | 'overtime' | 'gym' = 'job';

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

  /** いまの仕事と、今日すでに出た仕事 */
  job: Job | null = null;
  protected used: string[] = [];
  protected wayT = 0;
  protected wayAt = 0;
  protected actions!: MenuActions;
  protected faces: Record<string, string> = {};

  /** カットインの顔。主人公・服装・属性の組み合わせごとに1度だけ描く */
  protected face() {
    const { hero, outfit, hair, element } = this.player;
    return (this.faces[`${AVATAR.body ? 'vrm' : lookName(hero, outfit, hair)}-${element.kind}`] ??= renderCutin(
      this.display.renderer,
      hero,
      outfit,
      element,
      hair,
    ));
  }

  /** 顔と髪を借りているモデル。空なら主人公の顔 */ protected avatar: AvatarId | '' = '';
  /** 端末から選んだ VRM。丸ごと着る */ protected file: ArrayBuffer | null = null;
  private wearing = 0;
  private stock = new Map<AvatarId, Promise<ArrayBuffer>>();
  protected get parts() {
    return store.data.parts;
  }
  private fetchModel(id: AvatarId) {
    const old = this.stock.get(id);
    if (old) return old;
    const get = fetch(`./models/${id}.vrm`).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.arrayBuffer();
    });
    // 続けて組み替えるときのために、最近の2つだけ持っておく
    this.stock.set(id, get);
    if (this.stock.size > 2) this.stock.delete(this.stock.keys().next().value!);
    get.catch(() => this.stock.delete(id));
    return get;
  }
  /** 顔をモデルに替える。体は、いまの組み合わせのまま */
  protected takeVrm(id: AvatarId) {
    if (this.avatar === id) return;
    const { avatar, file } = this,
      { hair } = this.parts;
    this.avatar = id;
    this.file = null;
    // 顔を替えたら、その顔に付いてきた髪から始める
    this.parts.hair = '';
    void this.compose(true, () => {
      this.avatar = avatar;
      this.file = file;
      this.parts.hair = hair;
    });
  }
  /** モデルの髪を借りる。空なら、顔に付いてきた髪か主人公の髪型に戻す */
  protected takeHair(id: AvatarId | '') {
    const to = id === this.avatar ? '' : id,
      was = this.parts.hair;
    if (was === to) return;
    this.parts.hair = to;
    void this.compose(true, () => (this.parts.hair = was));
  }
  /** 体を、モデルの服にするか主人公の服にするか */
  protected takeBody(own: boolean) {
    if (this.parts.own === own) return;
    this.parts.own = own;
    if (this.avatar) void this.compose(true);
    else store.flush();
  }
  protected dyeHair(id: DyeId) {
    this.parts.dye = id;
    store.flush();
    this.tint();
    this.ui.vrmChanged();
  }
  /** 髪の色を、いま出ている全ての姿に付ける */
  private tint() {
    AVATAR.dye = DYES[this.parts.dye]?.hex ?? '';
    AVATAR.body?.dye(AVATAR.dye);
    this.player.model.dye(AVATAR.dye);
    this.cinema.dye(AVATAR.dye);
    this.faces = {};
  }
  /** 端末のファイルを選んで着る */
  protected pickVrm() {
    const q = document.createElement('input');
    q.type = 'file';
    // 種類で絞ると、電話では .vrm が選べなくなることがある。中身を見て確かめる
    q.onchange = () => q.files?.[0] && void this.wearVrm(q.files[0].arrayBuffer());
    q.click();
  }
  /** 端末の VRM を丸ごと着る。keep なら次からも使う */
  protected async wearVrm(data: Promise<ArrayBuffer> | ArrayBuffer, keep = true) {
    const { avatar, file } = this;
    this.file = await data;
    this.avatar = '';
    await this.compose(keep, () => {
      this.avatar = avatar;
      this.file = file;
    });
  }
  /** 選んだ顔・髪・体を組み立てて着る。keep なら次からも使う。失敗したら undo で選ぶ前に戻す */
  private async compose(keep: boolean, undo: () => void = () => {}) {
    const turn = ++this.wearing,
      { avatar: face, file } = this,
      { own } = this.parts,
      hair = (this.parts.hair in AVATARS ? this.parts.hair : '') as AvatarId | '',
      layers: Promise<VrmBody>[] = [],
      add = (id: AvatarId, part: Part) => layers.push(this.fetchModel(id).then((b) => parseVrm(b, part, id)));
    if (keep && (face || file || hair)) this.ui.toast('モデルを読み込み中', 20);
    this.ui.vrmChanged();
    if (file) layers.push(parseVrm(file));
    else {
      if (face) add(face, own ? (hair ? 'body' : 'all') : hair ? 'face' : 'head');
      if (hair) add(hair, 'hair');
    }
    try {
      const done = await Promise.allSettled(layers),
        ready = done.flatMap((d) => (d.status === 'fulfilled' ? [d.value] : [])),
        bad = done.find((d) => d.status === 'rejected');
      // 読み込み中に別のものを選んだら、後から選んだ方だけを着る
      if (bad || turn !== this.wearing) {
        for (const l of ready) l.dispose();
        if (turn !== this.wearing) return;
        throw bad!.reason;
      }
      AVATAR.body?.dispose();
      AVATAR.body = ready.length
        ? new Avatar(ready, file || (face && own) ? 'all' : face ? 'head' : 'hair', ready[0].name)
        : null;
      this.tint();
      this.player.suitUp();
      this.player.sync(0);
      this.dressed();
      if (keep) {
        store.flush();
        this.ui.toast(ready.length ? '着替えた' : '元の姿に戻した', 1.4);
        await (file || face ? keepAvatar(file ?? face) : dropAvatar()).catch(() =>
          this.ui.toast('端末に保存できず、次回は選び直しになります', 2.4),
        );
      }
    } catch (e) {
      console.warn(e);
      if (turn === this.wearing) undo();
      if (keep)
        this.ui.toast(
          file
            ? '読み込めませんでした。人型のVRMファイルを選んでください'
            : 'モデルを読み込めませんでした。通信を確かめてください',
          2.6,
        );
    }
    this.ui.vrmChanged();
  }
  /** 主人公の顔に戻す。借りた髪も返す */
  protected dropVrm() {
    if (!this.avatar && !this.file && !this.parts.hair) return;
    this.avatar = '';
    this.file = null;
    this.parts.hair = '';
    void this.compose(true);
  }
  /** 前に選んだモデル、なければ置いてある model.vrm を着る。画面へのドラッグも受け付ける */
  protected async startVrm() {
    addEventListener('dragover', (e) => e.preventDefault());
    addEventListener('drop', (e) => {
      e.preventDefault();
      const f = e.dataTransfer?.files[0];
      if (f) void this.wearVrm(f.arrayBuffer());
    });
    this.tint();
    const kept = await keptAvatar().catch(() => undefined);
    if (typeof kept === 'string') this.avatar = kept in AVATARS ? (kept as AvatarId) : '';
    else if (kept) this.file = kept;
    else {
      const r = __MODEL__ ? await fetch('./model.vrm').catch(() => null) : null;
      if (r?.ok) this.file = await r.arrayBuffer();
    }
    if (this.avatar || this.file || this.parts.hair) await this.compose(false);
  }

  /** 選んだ服装にする。素材がまだ無ければ、届くまで標準の服で待つ */
  private dress() {
    const { hero, outfit, hair } = this.life;
    const look = lookName(hero, outfit, hair);
    const ready = hasLook(look);
    this.cinema.hair = ready ? hair : 'own';
    this.player.become(hero, ready ? outfit : 'suit', this.cinema.hair);
    if (ready) return;
    const wanted = () => this.life.hero === hero && this.life.outfit === outfit && this.life.hair === hair;
    loadLook(look).then(
      () => {
        if (!wanted()) return;
        this.cinema.hair = hair;
        this.player.become(hero, outfit, hair);
        this.dressed();
      },
      () => wanted() && this.ui.toast('服を読み込めませんでした。通信を確かめてください', 2.4),
    );
  }
  /** 着替えた姿を、出す前に準備しておく */
  protected dressed() {
    const gear = this.life.gear;
    this.cinema.prepare(this.player.hero, this.player.outfit, gear, this.player.mine);
    void this.display.prepare(this.world.scene, this.world.cam.cam);
  }

  readonly cinema = new Cinema();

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
    if (m !== 'play') {
      this.player.stopSpecial();
      this.cinema.stop();
    }
    this.mode = m;
    this.modeT = 0;
  }

  protected begin() {
    this.voices();
    this.cinema.prepare(this.player.hero, this.player.outfit, this.life.gear, this.player.mine);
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
    this.ui.boss(null);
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
    if (w.stage) w.stage.dispose();
    this.stageI = stageIndex(id);
    this.jokerTold = false;
    this.crestT = this.crestN = 0;
    this.seated = false;
    this.sagaFight = false;
    const d = this.def,
      out = d.theme === 'akiba';
    w.stage = new Stage(d, this.evening, this.life.room);
    w.scene.add(w.stage.group);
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
    if (out) w.bake(this.display.renderer);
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
    if (id === 'akiba') return this.evening ? [HALL.lift.x, HALL.lift.z + 2.4, Math.PI / 2] : [0, 6.5, 0];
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
    if (this.mode !== 'title') this.voices();
    const l = this.life,
      p = this.player,
      h = HEROES[l.hero];
    p.maxHp = PLAYER.hp + l.skill.tough * SKILL_UP.hp;
    p.power = (1 + l.skill.power * SKILL_UP.power) * h.power;
    p.maxHp += LEVEL.hp * (l.lv - 1);
    p.power *= 1 + LEVEL.power * (l.lv - 1);
    const o = OUTFITS[l.outfit];
    p.maxHp += h.hp + o.hp + easeHp(l.room);
    p.power *= o.power;
    p.speed = h.speed * o.speed;
    p.taken = o.taken;
    p.thrift = l.outfit === 'vest' ? o.value : 1;
    // 足の速さは、番の早さにも効く
    p.nimble = 1 + (p.speed - 1) * 0.6;
    this.dress();
    const arm = armOf(armState(l, l.gear), l.gear);
    if (p.own !== l.gear || p.mine.kind !== arm.kind || p.mine.tier !== arm.tier) {
      p.dropWeapon();
      p.own = l.gear;
    }
    p.mine = arm;
    l.element = elementOf(WEAPONS[l.gear].style);
    p.element = imbued(WEAPONS[l.gear].style);
    // 魔晶石
    const t = traitsOf(l, l.gear);
    p.maxHp += t.life;
    p.hp = Math.min(p.hp, p.maxHp);
    p.power *= 1 + t.power;
    p.taken *= 1 - t.guard;
    p.thrift *= 1 - t.haste;
    p.traits = t;
    arm.burst += t.burst;
    arm.crit += t.keen + (l.outfit === 'coat' ? o.value : 0);
    if (l.outfit === 'double') arm.stagger *= o.value;
    arm.gauge += t.zeal;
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
      p.lives = p.traits.revive;
      p.addGauge(p.traits.start);
    }
    if (on && outfit === 'three') p.addGauge(o.value);
    else if (!on && outfit === 'tweed' && !p.isDown && p.hp < p.maxHp) p.heal(o.value);
    else return;
    this.ui.toast(`${o.name}「${o.skill}」`, 1.3);
  }

  protected save(fresh = false) {
    refill(this.life);
    const p = this.player,
      // 戦いの途中なら、始める前の場所と体の具合を残す
      at = this.battle?.back ?? { x: p.x, z: p.z, yaw: this.world.cam.yaw, hp: p.hp, gauge: p.gauge };
    store.saveRun({
      life: { ...this.life, job: null },
      stage: this.stageI,
      evening: this.evening,
      hp: at.hp,
      gauge: at.gauge,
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
      title: `本筋 ${'一二三四五六'[s.ch - 1]}章`,
      text: s.goal,
      x: a.x,
      z: a.z,
      y: a.model.height + 0.45,
      id: s.who,
    };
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
    if (d.theme === 'home') return at('自宅', 'ベッドで寝ると、次へ進む', 'bed');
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
  protected outcome(k: Outcome) {
    const r = apply(this.life, k),
      good = r.pay > 0 || r.rating > 0;
    this.ui.report(r);
    audio.sfx(good ? 'clear' : r.pay < 0 || r.rating < 0 ? 'guard' : 'ui');
    if (!good && r.pay < 0) vibrate(40);
  }
}
