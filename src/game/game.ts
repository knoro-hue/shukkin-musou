import * as THREE from 'three';
import { elementOf } from '../config/elements';
import { draw } from '../life/gacha';
import { furnish } from '../life/room';
import { CAT_IDS, CATS, PAWS } from '../config/cats';
import { feed, hasPerk, myCat, pat, pickCat, pickPaw } from '../life/cats';
import { rankUp, unlock, useKind } from '../life/arms';
import { audio, setVibrate, vibrate } from '../audio/audio';
import type { BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { carry, floorName, inHall } from '../config/hall';
import { HERO_IDS, HEROES, type HeroId } from '../config/heroes';
import { LIFE } from '../config/life';
import { CINEMA_GRADE, MENACE } from '../config/look';
import { JOKER } from '../config/rivals';
import type { Theme } from '../config/stages';
import { PLAYER } from '../config/tuning';
import { WEAPONS } from '../config/weapons';
import { clamp } from '../core/math';
import { Joker } from '../enemy/joker';
import { Mob } from '../enemy/mob';
import { Input } from '../input/input';
import { dateOf, equip } from '../life/life';
import { Player } from '../player/player';
import { outlineMaterial, toonMaterial } from '../render/materials';
import { photoTexture } from '../render/photo';
import { renderPortraits } from '../render/portraits';
import { TIER } from '../render/tier';
import { store } from '../save/save';
import { jokerOut } from '../story/script';
import { Story } from '../story/story';
import { Tutorial } from '../tutorial';
import { Screen } from '../ui/screen';
import { Ui, type MenuActions } from '../ui/ui';
import { INTRO_SEC, type GoalInfo, type Mode } from './common';
import { Display } from './display';
import { MenuFlow } from './menu';

/** 時間が流れる場面。ほかの場面では体の動きだけを進める */
const LIVE: Mode[] = ['play', 'dead', 'reveal', 'ending', 'lift'];
/** 喧嘩の後、元の曲に戻るまでの秒数 */
const MUSIC_REST = 1.2;
/** 1回に進める時間の上限。低fpsでも速度と当たり判定を変えない */
const STEP = 1 / 60;

/** 全体の組み立てと、毎フレームの処理 */
export class Game extends MenuFlow {
  private last = 0;

  constructor(root: HTMLElement) {
    super();
    this.display = new Display(root, [this.world.scene, this.cinema.scene]);
    this.screen = new Screen(root);
    this.screen.fit();
    this.ui = new Ui(root, this.world.cam, this.screen);
    this.player = this.world.player = new Player(this.world);
    this.tutorial = new Tutorial(this.world, this.ui, () => {
      store.data.tutorialDone = true;
      store.flush();
    });
    this.story = new Story(
      this.world.scene,
      (x, z) => this.world.stage.lift(x, z),
      () => this.world.stage.boxes,
      () => this.ctx(),
    );
    this.input = this.createInput();
    this.actions = this.createActions();
    this.connectUi();
    this.connectWorld();
    this.world.cat.earn = (yen) => {
      this.life.money += yen;
    };
    this.applySettings();
    const q = new URLSearchParams(location.search);
    if (q.has('debug')) {
      (window as unknown as { __game: Game }).__game = this;
      const r = parseFloat(q.get('ratio') ?? '');
      if (r > 0) this.display.fixedRatio = r;
    }
    this.resize();
    this.listen();
  }

  get renderer() {
    return this.display.renderer;
  }
  get post() {
    return this.display.post;
  }

  // --- 組み立て ---
  private createInput() {
    return new Input(this.ui.layer, this.screen, {
      action: (a) => {
        if (this.mode !== 'play' || this.paused) return;
        if (a.type === 'dodge') {
          const d = this.world.cam.toWorld(a.dx, a.dy);
          this.player.act({ ...a, dx: d.x, dy: d.y });
        } else this.player.act(a);
      },
      charge: (on, cancel, held) => {
        if (this.mode === 'play' || !on) this.player.setCharging(on, cancel, held);
      },
      press: () => this.onPress(),
      look: (px) => {
        if (this.mode === 'play' && !this.paused) this.world.cam.drag(px);
      },
      pause: () => (this.paused ? this.actions.resume() : this.pause()),
    });
  }

  private connectUi() {
    this.ui.onPad = (b, id, at) => {
      if (this.mode === 'play' && !this.paused) this.input.pad(b, id, at);
    };
    this.ui.onSpecial = () => this.player.act({ type: 'special' });
    this.ui.onGrab = () => {
      const t = this.talkTarget;
      if (!t) this.player.act({ type: 'grab' });
      else if (t.kind === 'npc') this.talkTo(t.a);
      else if (t.s.def.id === 'seat') this.sit();
      else this.startMeeting();
    };
    this.ui.onTalk = (c) => this.advance(c);
    this.ui.today = () => ({ life: this.life, goal: this.goal?.text ?? '' });
    this.ui.onPause = () => this.pause();
    this.ui.onSkip = () => this.tutorial.stop(true);
    this.ui.portraits = () => (this.portraits ??= renderPortraits(this.renderer));
    this.ui.rosterTimes = () => store.data.roster;
  }

  private createActions(): MenuActions {
    return {
      start: () => {
        const hero = HERO_IDS[0],
          weapon = HEROES[hero].weapon;
        this.choose({ hero, weapon, element: elementOf(WEAPONS[weapon].style), outfit: 'vest', cat: CAT_IDS[0] });
      },
      go: (c) => this.newRun(c),
      cat: {
        pick: (id) => {
          const own = !!this.life.cats[id],
            no = pickCat(this.life, id);
          if (no) return no;
          this.cared();
          return own ? `${CATS[id].name}を連れて行く` : `${CATS[id].name}を迎えた！`;
        },
        paw: (p) => {
          const no = pickPaw(this.life, p);
          if (no) return no;
          this.cared();
          return `${PAWS[p].name}に替えた`;
        },
        feed: (i) => {
          if (this.mode !== 'home') return '家に帰ってから';
          if (this.life.fed === this.life.day) return 'もうおなかいっぱい。また明日';
          const up = feed(this.life, i);
          if (up === null) return 'お金が足りない';
          this.cared();
          return this.grew(up, 'おいしそうに食べている');
        },
        pat: () => {
          if (this.mode !== 'home') return '家に帰ってから';
          const up = pat(this.life);
          if (up === null) return '今日はもう、そっとしておこう';
          this.cared();
          return this.grew(up, 'のどを鳴らしている');
        },
      },
      room: {
        look: (r) => this.look(r),
        put: (s, i) => {
          const no = furnish(this.life, s, i);
          if (no) return no;
          this.grown();
          this.save();
          audio.sfx('pickup');
          return '';
        },
      },
      gacha: {
        draw: (n) => {
          const got = draw(this.life, n);
          if (!got) return null;
          this.grown();
          this.save();
          return got;
        },
        gems: (n) => {
          this.life.gems += n;
          this.save();
        },
      },
      forge: {
        rank: (g) => this.forged(() => rankUp(this.life, g)),
        unlock: (g, n) => this.forged(() => unlock(this.life, g, n)),
        kind: (g, i) => this.forged(() => useKind(this.life, g, i)),
      },
      continueRun: () => this.load(),
      resume: () => this.resume(),
      retry: () => this.retry(),
      title: () => this.toTitle(),
      practice: () => {
        this.resume();
        if (!this.fight) this.tutorial.start();
      },
      nextDay: (near) => this.morning(near),
      carry: (id) => {
        equip(this.life, id, 0);
        this.grown();
        this.save();
        this.ui.toast(`${WEAPONS[id].name}に持ち替えた`, 1.6);
      },
      wear: (id) => {
        this.life.outfit = id;
        this.grown();
        this.save();
      },
      imbue: (id) => {
        this.life.element = id;
        this.grown();
        this.save();
      },
      settings: (s) => {
        store.data.settings = s;
        store.flush();
        this.applySettings();
      },
    };
  }

  private grew(up: number, said: string) {
    const l = this.life;
    return up ? `${CATS[l.cat].name}がLv${myCat(l).lv}に育った！` : `${CATS[l.cat].name}は${said}`;
  }
  private cared() {
    this.grown();
    this.save();
    audio.sfx('meow');
  }
  /** 武器を鍛えた結果を体に反映して残す */
  private forged(run: () => string): string {
    if (this.fighting) return '喧嘩の最中は鍛えられない';
    const no = run();
    if (no) return no;
    this.grown();
    this.save();
    audio.sfx('stamp');
    return '';
  }

  private connectWorld() {
    this.world.events = {
      popup: (t, x, y, z, c) => this.ui.popup(t, x, y, z, c),
      toast: (t, s) => this.ui.toast(t, s),
      cutin: (a, b, el) => this.ui.cutin(a, b, el, this.face()),
      arte: (a, b, el) => {
        this.cinema.play(
          this.player.hero,
          this.player.outfit,
          this.player.armed,
          el,
          this.player.arm,
          this.player.special?.d.cat ? this.world.cat.model : null,
        );
        this.ui.cutin(a, b, el, null);
      },
      combo: (n) => this.ui.combo(n),
      move: (n, k, first) => this.ui.chain(n, k, first),
      foeDown: (f) => this.onFoeDown(f),
      playerDown: () => this.onPlayerDown(),
      rescue: () => {
        const l = this.life;
        if (l.saved === l.day || !hasPerk(myCat(l), 'save')) return false;
        l.saved = l.day;
        audio.sfx('meow');
        this.ui.toast(`${this.world.cat.name}が身代わりになった！`, 2);
        return true;
      },
      finisher: () => this.startFinisher(),
      tutorial: (k) => this.tutorial.notify(k),
      provoke: (x, z, d, r) => this.provoke(x, z, d, r),
      bystander: (x, z, d) =>
        this.world.practice || this.fight
          ? null
          : (this.story.inReach(x, z, d, 2.4) ?? this.world.stage.takeWalker(x, z, 2.4, true)),
    };
  }

  private listen() {
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    const away = () => {
      this.input.release();
      audio.suspend();
      if (this.inRun) this.pause();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) away();
      else if (!this.paused) audio.resume();
    });
    window.addEventListener('pagehide', away);
    this.display.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.inRun) this.pause();
    });
  }

  private applySettings() {
    const s = store.data.settings;
    audio.setVolume(s.volume);
    this.world.fx.shakeOn = s.shake;
    setVibrate(s.vibrate);
    this.ui.mirror(s.leftHand);
    this.input.mirrored = s.leftHand;
    this.display.setQuality(s.quality);
  }

  private sized = '';
  private resize() {
    this.screen.fit();
    const { w, h } = this.screen;
    const key = `${w}x${h}`;
    if (key !== this.sized) this.input.release();
    this.sized = key;
    this.display.resize(w, h);
    this.world.cam.resize(w, h);
  }

  /** 途中から出てくる物の塗りの見本 */
  private samples() {
    const box = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    const color = new THREE.Float32BufferAttribute(new Float32Array(box.attributes.position.count * 3), 3);
    box.setAttribute('color', color);
    const group = new THREE.Group();
    const many = new THREE.InstancedMesh(box, toonMaterial(), 1);
    many.setColorAt(0, new THREE.Color(1, 1, 1));
    many.receiveShadow = true;
    group.add(many);
    for (const m of [toonMaterial(), toonMaterial(THREE.DoubleSide), outlineMaterial(0.012)])
      for (const shadow of [true, false]) {
        const mesh = new THREE.Mesh(box, m);
        mesh.receiveShadow = shadow;
        group.add(mesh);
      }
    return group;
  }

  /** 起動時の先行読み込み。全部の場所と必殺の映像を一度組み立てる */
  async start(progress: (k: number, what: string) => void) {
    const { world, cinema, display } = this;
    const pictures = ['asphalt', 'pavers', 'slabs', 'wall', 'sky', 'dusk'];
    if (!TIER.low) pictures.push('asphalt-n', 'pavers-n', 'slabs-n');
    // 幹部や投げ物が初めて出たときに止まらないよう、使う塗りを持つ見本も一緒に組み立てる
    const samples = this.samples();
    const place = (id: Theme) => async () => {
      this.loadStage(id);
      world.scene.add(samples);
      await display.prepare(world.scene, world.cam.cam);
      samples.removeFromParent();
    };
    const steps: [string, () => unknown][] = [
      [
        '街の絵',
        () => {
          for (const n of pictures) display.renderer.initTexture(photoTexture(n));
          display.post.warm();
        },
      ],
      ['18階', place('office')],
      ['最上階', place('top')],
      ['自宅', place('home')],
      ['秋葉原', place('akiba')],
      [
        '必殺技',
        () => {
          cinema.prepare(store.data.run?.life.hero ?? HERO_IDS[0], 'vest', null);
          return display.prepare(cinema.scene, cinema.cam);
        },
      ],
    ];
    for (const [i, [name, run]] of steps.entries()) {
      progress(i / steps.length, name);
      await new Promise((done) => setTimeout(done, 0));
      await run();
    }
    progress(1, '');
    this.toTitle();
    audio.preload();
    requestAnimationFrame((t) => {
      this.last = t;
      this.frame(t);
    });
  }

  // --- 毎フレーム ---
  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const ms = now - this.last;
    this.last = now;
    if (document.hidden) return;
    const real = clamp(ms / 1000, 0, 0.1);
    if (!this.paused) {
      if (this.world.time > 1.5) this.display.watch(ms);
      this.tick(real);
      this.ui.update(real);
    }
    this.draw();
  };

  private draw() {
    const w = this.world,
      P = this.post,
      f = w.fx,
      s = this.player.special,
      C = this.cinema;
    if (C.on) {
      const g = P.grade;
      P.grade = CINEMA_GRADE;
      P.blur = C.flash * 0.6;
      P.split = 0.12 + C.flash * 0.6;
      P.flash = C.flash * (store.data.settings.shake ? 0.8 : 0.3);
      P.center.set(0.5, 0.5);
      P.dof = 1;
      P.near = C.focus + 0.25;
      P.far = C.focus + 2.6;
      P.render(C.scene, C.cam);
      P.grade = g;
      return;
    }
    const q = w.cam.focus,
      talk = this.mode === 'talk' && q;
    P.dof = talk ? 0.95 : w.tense > 0.1 || s ? 0.75 : 0.5;
    P.near = talk ? q.dist + 0.9 : w.tense > 0.1 || s ? 11 : 26;
    P.far = talk ? q.dist + 9 : w.tense > 0.1 || s ? 40 : 130;
    P.blur = Math.min(1, f.kick * 0.9 + (this.player.state === 'dodge' ? 0.25 : 0));
    P.split = Math.min(1, f.kick * 0.45 + (f.slowing ? 0.2 : 0));
    P.flash = store.data.settings.shake ? f.flash : f.flash * 0.35;
    const c = s ? w.cam.project(this.player.x, 1.2 + s.y, this.player.z) : null;
    P.center.set(c && !c.behind ? clamp(c.x, 0.2, 0.8) : 0.5, c && !c.behind ? clamp(1 - c.y, 0.2, 0.8) : 0.5);
    P.render(w.scene, w.cam.cam);
    w.shade();
  }

  private tick(real: number) {
    this.modeT += real;
    if (this.cinema.on) {
      this.playCinema(real);
      return;
    }
    const w = this.world;
    const p = this.player;
    const playing = this.mode === 'play';
    const mv = this.input.move;
    p.stick = playing ? { ...w.cam.toWorld(mv.x, mv.y), mag: mv.mag } : { x: 0, y: 0, mag: 0 };
    this.talkCd = Math.max(0, this.talkCd - real);
    this.blockT = Math.max(0, this.blockT - real);
    const dt = w.fx.tickTime(real);
    w.fx.beginFrame();
    if (this.mode !== 'dead') audio.duck(false);
    if (LIVE.includes(this.mode) && !this.seated) this.simulate(dt);
    else this.pose(real);
    w.fx.updateReal(real);

    const goal = this.mode === 'play' && !this.fighting && !this.tutorial.active ? this.goal : null;
    this.updateStory(real, goal);
    this.updateMode(real);
    if (this.inRun && this.mode !== 'dead') w.stats.time += real;
    // 必殺技で最後の相手を倒したときは、演出が終わってから話を進める
    if (this.mode === 'play' && !p.special) this.progress(real, goal);
    this.outfitTurn();
    if (this.mode === 'play' && !this.fight) this.updateMusic(real);

    const turn = this.mode === 'play' && mv.mag > 0 ? mv.x * mv.mag : 0;
    w.cam.update(real, p, this.mode === 'play' ? w.living : [], w.fx.shake, turn, w.fx.kick);
    w.mood(real);
    this.menace();
    if (w.realm) for (const a of this.story.actors) a.model.group.visible = false;
    this.ui.cinema(!!p.special);
    if (this.mode === 'play') this.updateHud(goal);
    const focused = (w.fx.slowing && !p.special) || p.state === 'charge' || this.mode === 'finisher';
    this.ui.screenFx(focused ? 0.5 : this.mode === 'intro' ? 0.25 : 0, w.fx.impact > 0);
  }

  /** 必殺技の前の映像。その間、戦いの時間は止まる */
  private playCinema(real: number) {
    this.ui.cinema(true);
    if (!this.cinema.update(real, this.world.cam.cam.aspect)) return;
    this.world.fx.flash = 0.9;
    this.world.fx.slow(0.4, 0.3);
  }

  private simulate(dt: number) {
    const w = this.world;
    // ヒットストップ中は、位置だけ合わせる
    if (dt <= 1e-5) for (const f of w.foes) f.sync(0);
    for (let left = dt; left > 1e-5;) {
      const s = Math.min(left, STEP);
      this.step(s);
      left -= s;
      w.fx.beginFrame();
      if (!LIVE.includes(this.mode)) break;
    }
  }

  /** 会話や仕事の間：時間は止め、姿勢と景色だけを動かす */
  private pose(real: number) {
    const w = this.world;
    const p = this.player;
    if (this.demo) this.playDemo(real);
    else {
      p.sync(real);
      p.model.pose(this.restPose(), w.time, 10);
      w.time += real;
    }
    if (this.boss) {
      if (this.mode === 'finisher') this.boss.model.pose('robotFinal', w.time, 8);
      this.boss.t += real;
      this.boss.sync(real);
    }
    w.cat.rest(real, this.mode === 'home' ? 'sleep' : 'sit', this.mode === 'home' ? this.bedY : 0);
    w.stage.update(w.time, real, this.view);
    w.fx.update(real);
  }
  private restPose(): string {
    if (this.mode === 'finisher') return 'grab';
    if (this.seated) return this.mode === 'talk' ? 'sitTalk' : 'sitWork';
    if (this.mode === 'home') return this.homePose;
    return this.player.model.talking ? 'talk' : 'stand';
  }

  /** 人の動きと、足元の影 */
  private updateStory(real: number, goal: GoalInfo | null) {
    const w = this.world;
    const p = this.player;
    const st = this.story;
    const level = (o: { x: number; z: number }) => Math.abs(w.stage.lift(o.x, o.z)) < 0.2;
    const cat = w.cat;
    if (level(cat)) w.fx.shadow(cat.x, cat.z, 0.17);
    for (const o of [p, ...w.foes]) if (level(o)) w.fx.shadow(o.x, o.z, o.radius);
    st.goalId = goal?.id ?? null;
    st.sagaId = goal ? (this.saga?.id ?? null) : null;
    st.open = goal && (goal.id === 'seat' || goal.id === 'meet') ? goal.id : null;
    w.stage.rise(p.x, p.z);
    st.update(real, w.time, p, w.cam.cam.position, this.seated);
    for (const a of st.actors)
      if (a.shown && Math.hypot(a.x - p.x, a.z - p.z) < 26 && level(a)) w.fx.shadow(a.x, a.z, a.def.boss ? 0.7 : 0.4);
  }

  private calm = 0;
  /** 喧嘩が始まったら速い曲へ、片づいて少したったら元の曲へ。幹部戦の曲は fight.ts で変える */
  private updateMusic(real: number) {
    const foes = this.world.living;
    this.calm = foes.length ? 0 : this.calm + real;
    if (foes.length) audio.play(foes.some((f) => f instanceof Joker) ? 'joker' : 'fight');
    else if (this.calm > MUSIC_REST) audio.play(this.def.track);
  }

  /** 場面ごとの時間切れと演出 */
  private updateMode(real: number) {
    if (this.mode === 'intro' && this.modeT >= INTRO_SEC) this.endIntro();
    if (this.mode === 'reveal' && this.modeT >= 3.6) this.endReveal();
    if (this.mode === 'finisher') this.updateFinisher(real);
    if (this.mode === 'focus') this.updateFocus(real);
    if (this.mode === 'dead' && this.modeT > 1.5 && !this.ui.menuOpen) {
      this.ui.hud(false);
      this.ui.gameOver(this.actions, `${dateOf(this.life.day).text} ${this.def.name}`);
    }
    if (this.mode === 'ending') this.updateEnding(real);
  }
  private updateEnding(real: number) {
    const w = this.world;
    for (let i = 0; i < 2; i++) w.fx.confetti(0, this.player.z - 2);
    this.crowd.forEach((m, i) => {
      m.pose('leave', w.time * 9 + i, 12);
      m.group.position.z += real * 1.9;
      m.update(real);
      w.fx.shadow(m.group.position.x, m.group.position.z, 0.4);
    });
    if (this.modeT > 6) this.yearEnd();
  }

  /** 画面の表示を、いまの状態に合わせる */
  private updateHud(goal: GoalInfo | null) {
    const { ui, world: w, player: p, life: l, talkTarget: target } = this;
    const floor = (this.def.theme === 'akiba' && floorName(p.x, p.z)) || this.def.floor;
    const beforeWork = l.phase === 'commute' || l.phase === 'arrive' || (l.phase === 'desk' && l.slot === 0);
    ui.bars(
      p.hp / p.maxHp,
      Math.min(1, p.gauge / p.gaugeTop),
      p.gaugeTop > PLAYER.gaugeMax,
      this.clock,
      floor,
      beforeWork ? LIFE.workMin : 0,
    );
    ui.status(l);
    const top = this.boss?.alive ? this.boss : w.living.find((f) => f instanceof Mob && f.civil?.who);
    ui.boss(top ? top.name : null, top ? top.hp / top.maxHp : 0, top?.weak ?? null);
    const ammo = p.style.mag ? p.ammo : null;
    const thing = p.weapon?.id ?? '';
    ui.pads(p.styleId, thing, p.style.skill.name, p.skillWait, ammo, p.state === 'reload', this.input.stick);
    const ready = p.gauge >= PLAYER.gaugeMax && w.living.length > 0 && !w.practice;
    ui.action(!ready ? 0 : p.arteReady ? 2 : 1, this.actionLabel());
    // 本筋が進められるときは、そちらを先に案内する
    const saga = goal && this.saga,
      show = saga || goal;
    ui.quest(show ? { title: show.title, goal: show.text, main: !saga } : null);
    const way = show && !(target && show.id !== 'door') ? this.wayPoint(show) : null;
    ui.way(way ? { ...w.cam.project(way.x, way.y, way.z), dist: way.dist } : null);

    const near = target?.kind === 'npc' ? target.a : null;
    const head = near ? near.model.height * (near.pose === 'sitWork' ? 0.8 : 1) + 0.12 : 0;
    const at = near && w.cam.project(near.x, head, near.z);
    ui.tag(near && at && !at.behind ? { name: near.def.name, ...at } : null);
    ui.arrow(
      w.threats
        .filter((t) => t.owner)
        .map((t) => w.cam.project(t.owner!.x, 1, t.owner!.z))
        .filter((q) => q.behind || q.x < 0 || q.x > 1 || q.y < 0.05 || q.y > 0.95)
        .slice(0, 5),
    );
  }
  /** 話す・つかむボタンの絵と文字 */
  private actionLabel(): Parameters<Ui['action']>[1] {
    const target = this.talkTarget;
    if (target)
      return target.kind === 'npc' ? { icon: 'talk', label: '話す' } : { icon: 'look', label: target.s.def.label };
    const c = this.player.context();
    if (!c) return null;
    if (c.kind === 'grab') return { icon: 'grab', label: 'つかむ' };
    return c.kind === 'pickup' ? { icon: 'pickup', label: '拾う' } : { icon: 'look', label: '調べる' };
  }

  private blockT = 0;

  private portraits: Record<BossId | HeroId, string> | null = null;

  /** 強敵は赤い気配を、主人公は武器の色の光を背負う */
  private menace() {
    const w = this.world,
      p = this.player,
      c = w.cam.cam.position;
    p.model.rim(p.element.b, w.tense * 0.5 + (p.special ? 0.6 : 0));
    if (this.mode !== 'play') return;
    for (const f of w.living) {
      const big = f.isBoss || (f instanceof Mob && !!f.civil?.who);
      if (!big) continue;
      const h = f.model.height,
        d = Math.hypot(f.x - c.x, f.z - c.z) || 1;
      f.model.rim(MENACE.a, 0.75);
      w.fx.blaze.halo(f.x + ((f.x - c.x) / d) * 0.6, h * 0.66, f.z + ((f.z - c.z) / d) * 0.6, h * 0.78, MENACE);
      break;
    }
  }

  private get view() {
    const c = this.world.cam.cam.position,
      e = this.world.cam.cam.matrixWorld.elements,
      k = Math.hypot(e[8], e[10]) || 1,
      p = this.player;
    return {
      fx: -e[8] / k,
      fz: -e[10] / k,
      x: c.x,
      z: c.z,
      px: p.x,
      pz: p.z,
      calm: this.fighting || !!this.demo,
      lock: this.fight !== null,
      wide: this.world.cam.wide,
    };
  }

  private step(dt: number) {
    const p = this.player,
      c = this.def.theme === 'akiba' && this.mode === 'play' && p.state === 'free' ? carry(p.x, p.z) : null;
    if (c) {
      p.x += c.x * dt;
      p.z += c.z * dt;
    } // エスカレーター
    this.world.update(dt);
    this.world.stage.rise(p.x, p.z);
    this.world.stage.update(this.world.time, dt, this.view);
    if (this.mode === 'ending') this.player.cheer();
  }

  private progress(real: number, g: GoalInfo | null) {
    const w = this.world,
      p = this.player,
      d = this.def;
    this.tutorial.update(real);
    if (!this.tutorial.active) {
      const l = this.life,
        cap =
          l.phase === 'leave'
            ? 23 * 60
            : l.phase === 'desk' && l.slot > 0
              ? LIFE.slots[l.slot] - 5
              : l.phase === 'job'
                ? LIFE.endMin - 10
                : LIFE.slots[0] - 5;
      if (this.clock < cap) this.clock += real * LIFE.minPerSec;
    }
    w.stage.showExit(g?.id === 'door' ? g : null);
    p.guide = g && d.theme === 'akiba' ? this.wayPoint(g) : null;
    // 遠くへ離れた喧嘩相手は追ってこない
    if (d.theme === 'akiba')
      for (const f of w.foes)
        if (f.alive && f.distToPlayer > 24) {
          f.gone = true;
        }
    if (
      d.theme === 'akiba' &&
      !this.jokerTold &&
      jokerOut(this.life.seed, this.life.day, this.evening) &&
      !this.life.absent.includes(JOKER.id)
    ) {
      this.jokerTold = true;
      this.ui.toast('帰り道に、ただならぬ気配がする……', 2.6);
    }
    if (this.fighting) return;
    p.stow();
    if (this.mode === 'play') this.checkDun();
    if (this.mode !== 'play') return;
    if (d.theme === 'top') {
      // 最上階の扉：近づくと印が順に灯って開く
      if (w.stage.doorState === 'closed' && p.z < -4) {
        this.crestT += real;
        const n = Math.min(3, Math.floor(this.crestT / 0.55)),
          before = this.crestN;
        this.crestN = w.stage.lightCrests(n);
        if (this.crestN > before) {
          audio.sfx('crest');
          w.fx.addShake(0.15);
          vibrate(20);
        }
        if (this.crestT > 2.1) {
          this.ui.toast(TEXT.crest, 2);
          audio.sfx('break');
          w.stage.openDoor();
        }
      }
      if (p.z < -13.5) this.startBoss('H');
      return;
    }
    const dr = this.door;
    if (dr && this.modeT > 0.8 && p.state === 'free' && Math.hypot(p.x - dr.x, p.z - dr.z) < dr.r) {
      this.onDoor();
      return;
    }
    // 歩ける範囲の端と、会社や駅に用がないとき
    const b = w.stage.bounds,
      inn = d.theme === 'akiba' && inHall(p.x, p.z),
      edge =
        (d.theme === 'akiba' ? p.x < -163.5 && !inn : p.x < b.minX + 1) ||
        p.x > b.maxX - 1 ||
        p.z < b.minZ + 1 ||
        (d.theme === 'akiba' && p.z > b.maxZ - 1.4 && !this.evening);
    if (d.theme === 'akiba' && edge && this.blockT <= 0) {
      this.blockT = 5;
      this.ui.toast(
        this.evening ? '家は反対方向だ' : p.z > 8 ? 'このまま電車に乗ったら無断欠勤だ' : '会社は反対方向だ',
        2,
      );
    }
    if (inn && !this.inside) this.ui.toast(`1階 イベントフロア`, 2);
    this.inside = inn;
    if (d.theme === 'office' && !dr && p.z > this.def.zMax - 2 && Math.abs(p.x) < 1.4 && this.blockT <= 0) {
      this.blockT = 5;
      this.ui.toast('まだ帰れない。定時は18時だ', 2);
    }
  }
}
