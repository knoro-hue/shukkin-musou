import { chips } from '../config/debuffs';
import { AVATAR } from '../render/vrm';
import { Atlas } from '../render/textures';
import * as THREE from 'three';
import { Cosmos } from '../render/cosmos';
import { Oracle } from '../render/oracle';
import { weaponIcon } from '../render/showcase';
import { totalOf } from '../life/total';
import { readCode } from '../config/wear';
import { CELFX } from '../config/celfx';
import { elementOf } from '../config/elements';
import { furnish } from '../life/room';
import { hasPerk, myCat } from '../life/cats';
import { perfect } from '../life/plus';
import { fillNew, lockSlot, transmute } from '../life/alchemy';
import { armState, rankUp } from '../life/arms';
import { ITEMS } from '../config/items';
import { held, itemNote } from '../life/items';
import { coachOf } from '../life/coach';
import { buyShard, light, lightAll } from '../life/crystal';
import { audio } from '../audio/audio';
import { MEW } from '../config/voice';
import type { BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { carry, floorName, inHall } from '../config/hall';
import { LIFE } from '../config/life';
import { SHADOW, MENACE } from '../config/look';
import { JOKER } from '../config/rivals';
import type { Theme } from '../config/stages';
import { STARTERS } from '../config/heroes';
import { WEAPONS, type GearId } from '../config/weapons';
import { angDiff, clamp, turnTo } from '../core/math';
import { Mob, type Foe } from '../battle/foe';
import { ARTE_DMG, brief, detail, reach } from '../config/moves';
import type { FightView } from '../ui/command';
import { Input } from '../input/input';
import { equip } from '../life/life';
import { Player } from '../player/player';
import { outlineMaterial, metalMaterial, toonMaterial } from '../render/materials';
import { photoTexture } from '../render/photo';
import { menaceRig, renderPortraits } from '../render/portraits';
import { Springs } from '../render/spring';
import { TIER } from '../render/tier';
import { store } from '../save/save';
import { jokerOut } from '../story/script';
import { Story, type Actor } from '../story/story';
import { CHECK, CHECKS, type Check } from '../config/check';
import { Meter, steady, steps } from '../core/clock';
import { sounding } from '../audio/tidy';
import { early } from '../core/cap';
import { journal } from '../core/journal';
import { CATEGORY } from '../config/posture';
import { clipName } from '../render/motion';
import { Dojo } from './dojo';
import { Tutorial } from '../tutorial';
import { WORDS } from '../config/guide';
import { AutoWalk } from './auto';
import { Guide } from './guide';
import { Screen } from '../ui/screen';
import { dropLooks } from '../render/people';
import { askName } from '../ui/nameui';
import { Ui, type MenuActions } from '../ui/ui';
import { VICTORY } from '../config/stance';
import { INTRO, type GoalInfo, type Mode } from './common';
import { Display } from './display';
import { MenuFlow } from './menu';

/** 時間が流れる場面。ほかの場面では体の動きだけを進める */
/** 命令の一覧の札に出す、武器の短い名前 */
const ARM_SHORT: Record<GearId, string> = {
  psy: '魔導書',
  fists: '革拳',
  rulers: '双刀',
  harisen: '太刀',
  stapler: '魔銃',
};
const LIVE: Mode[] = ['play', 'dead', 'reveal', 'ending', 'lift', 'victory'];
/** 1回に進める時間の上限。低fpsでも速度と当たり判定を変えない */

/** 奥義の前の帯を見せる長さの、下限と上限（秒） */
const STILL = [1.1, 2] as const;
/** 名乗りを言い終わるまで動き出さない技の、下限と上限（秒）。声の読み込みが間に合わなくても、言い終わる分は待つ */
const HOLD = [2.6, 3.6] as const;
/** 最後の一撃の前の帯の長さ（秒） */
const FINALE = [0.95, 2.4] as const;
/** 全体の組み立てと、毎フレームの処理 */
export class Game extends MenuFlow {
  private last = 0;

  constructor(root: HTMLElement) {
    super();
    this.display = new Display(root, [this.world.scene]);
    this.screen = new Screen(root);
    this.screen.fit();
    this.ui = new Ui(root, this.world.cam, this.screen);
    this.ui.cosmos = this.cosmos;
    this.ui.oracle = this.oracle;
    this.ui.total = (l, plus) => totalOf(l, this.kit, plus);
    this.ui.icon = (g, k, t) => weaponIcon(this.renderer, g, k, t);
    this.player = this.world.player = new Player(this.world);
    this.tutorial = new Tutorial(this.world, this.ui, () => {
      store.data.tutorialDone = true;
      store.flush();
      if (this.battle?.practice) this.leave();
    });
    this.guide = new Guide();
    this.dojo = new Dojo(
      {
        world: this.world,
        life: () => this.life,
        grown: () => this.grown(),
        cut: () => this.unstill(),
        leave: () => this.toTitle(),
        vrm: () => this.actions.vrm,
        tuned: () => {
          this.applySettings();
          store.flush();
          journal.note(
            `画質の設定 ${Object.values(store.data.settings.parts).join('')} 上限${store.data.settings.cap} ${this.display.state}`,
          );
        },
      },
      root,
      this.screen,
    );
    this.story = new Story(
      this.world.scene,
      (x, z) => this.world.stage.lift(x, z),
      () => this.world.stage.boxes,
      () => this.ctx(),
      (x, z, dir) => this.world.stage.swivel(x, z, dir),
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
      (window as unknown as { __wear: unknown }).__wear = { readCode };
      (window as unknown as { __audio: typeof audio }).__audio = audio;
      (window as unknown as { __panel: (on: boolean) => void }).__panel = (on) => {
        CHECK.panel = on;
      };
      const r = parseFloat(q.get('ratio') ?? '');
      if (r > 0) this.display.fixedRatio = r;
      const c = q.get('check') as Check | null;
      if (c && c in CHECKS) CHECK.now = c;
      if (q.has('panel')) CHECK.panel = true;
      if (q.has('log')) CHECK.log = true;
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
      press: () => this.onPress(),
      command: (n) => {
        if (this.mode === 'play' && !this.paused) this.ui.commandKey(n);
      },
      act: (k) => {
        if (this.mode !== 'play' || this.paused || this.fighting) return;
        if (k === 'punch') this.ui.swing();
        else this.ui.onGrab();
      },
      look: (px) => {
        if (this.mode === 'play' && !this.paused) this.world.cam.drag(px);
      },
      tap: (at) => {
        const F = this.world.fight;
        if (this.mode !== 'play' || this.paused || !F || F.busyTurn) return;
        if (!at) {
          F.aim(null);
          return;
        }
        let f: Foe | null = null,
          near = 90;
        for (const o of this.world.living) {
          const q = this.world.cam.project(o.x, o.model.height * 0.55, o.z),
            d = q.behind ? 1e9 : Math.hypot(q.x * this.screen.w - at.x, q.y * this.screen.h - at.y);
          if (d < near) [f, near] = [o, d];
        }
        if (f) F.aim(f);
      },
      pause: () => (this.paused ? this.actions.resume() : this.pause()),
    });
  }

  private connectUi() {
    // 戦いでは、自分の番の間だけ持ち替えられる。街では武器を出していないので、見本のときだけ
    this.ui.onSwap = () => {
      if (this.world.fight?.busyTurn !== false) {
        this.ui.toast('戦いの自分の番に切り替えられる', 1.6);
        return;
      }
      this.player.swap();
    };
    this.ui.onCommand = (c) => (this.mode === 'play' && !this.paused && this.world.fight?.choose(c)) || '';
    this.ui.onTell = (step) => audio.say(MEW, `tip-${step}`);
    this.ui.onTold = () => {
      audio.silence(MEW);
      this.world.fight?.heard();
    };
    this.ui.onArm = (id) => {
      const F = this.world.fight;
      if (this.mode === 'play' && !this.paused && F?.phase === 'command' && !F.lesson) this.rearm(id);
    };
    this.ui.onPunch = () => this.punch();
    this.ui.onGrab = () => {
      const t = this.talkTarget;
      if (!t) this.player.examine();
      else if (t.kind === 'npc') this.talkTo(t.a);
      else if (t.s.def.id === 'seat') this.sit();
      else if (t.s.def.id === 'meet') this.startMeeting();
    };
    this.ui.onTip = () => this.guide.hush();
    this.ui.onAsk = () => this.toggleAuto();
    this.ui.onTale = () => {
      if (this.mode !== 'play' || this.fighting || this.paused) return;
      if (this.saga) {
        this.startSaga();
        return;
      }
      this.pause();
      if (!this.paused) return;
      audio.sfx('ui');
      this.ui.tale(() => this.resume());
    };
    this.ui.onFold = (shut) => {
      store.data.settings.fold = shut;
      store.flush();
    };
    this.ui.onTalk = (c) => this.advance(c);
    this.ui.today = () => ({ life: this.life, goal: this.goal?.text ?? '' });
    this.ui.onPause = () => this.pause();
    this.ui.onDock = (k) => {
      if (this.mode !== 'play' || this.fighting || this.paused) return;
      this.pause();
      if (!this.paused || k === 'menu') return;
      audio.sfx('ui');
      const back = () => this.resume();
      if (k === 'bag') this.openBag(back);
      else this.ui.shortcut(k, this.actions, back);
    };
    this.ui.onSkip = () => {
      const F = this.world.fight;
      if (F?.lesson) F.lesson = null;
      else this.tutorial.stop(true);
    };
    this.ui.portraits = () => (this.portraits ??= renderPortraits(this.renderer));
    this.ui.rosterTimes = () => store.data.roster;
  }

  private createActions(): MenuActions {
    return {
      start: (plus) => {
        askName(
          (name) => this.newRun(name, plus),
          () => {},
        );
      },
      cat: {
        care: (k, i) => {
          if (!this.atHome) return '家に帰ってから';
          return this.tend(k, i);
        },
      },
      room: {
        look: (r) => this.look(r),
        view: (s) => this.viewSlot(s),
        leave: () => this.lounge(),
        put: (s, i) => {
          const no = furnish(this.life, s, i);
          if (no) return no;
          this.grown();
          this.save();
          audio.sfx('pickup');
          return '';
        },
      },
      forge: {
        rank: (g) => this.forged(() => rankUp(this.life, g)),
        fill: (g) => this.forged(() => (fillNew(this.life, g) ? '' : '空きが無い')),
        brew: (g) => this.forged(() => transmute(this.life, g)),
        lock: (g, i) => this.forged(() => lockSlot(this.life, g, i)),
        light: (q) =>
          this.forged(() => (q === 'all' ? (lightAll(this.life) ? '' : '灯せる結晶が無い') : light(this.life, q))),
        buyShard: (i) => this.forged(() => buyShard(this.life, i)),
        perfect: (g) => this.forged(() => perfect(this.life, g)),
      },
      bag: (back) => this.openBag(back),
      continueRun: () => this.load(),
      other: () => {
        store.swap();
        this.load();
      },
      resume: () => this.resume(),
      retry: () => this.retry(),
      reload: () => this.load(),
      flee: () => {
        this.resume();
        this.flee();
      },
      title: () => this.toTitle(),
      tests: () => this.openTests(),
      dojo: () => this.openDojo(),
      testing: () => !!this.testing,
      practice: () => {
        this.resume();
        if (this.mode === 'play' && !this.fighting) this.practice();
        else this.ui.toast('いまは練習できない', 1.6);
      },
      nextDay: (near) => this.morning(near),
      carry: (id) => {
        this.rearm(id);
        this.ui.toast(`${WEAPONS[id].name}に持ち替えた`, 1.6);
      },
      wear: this.wardrobe,
      vrm: {
        armed: () => AVATAR.body?.form === 'armed',
        turn: (armed) => this.player.change(armed ? 'armed' : 'suit'),
      },
      settings: (s) => {
        store.data.settings = s;
        store.flush();
        this.applySettings();
      },
      renew: () => {
        this.applySettings();
        this.display.renew();
        this.draw();
      },
    };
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
      cutin: (a, b, _, sec) => {
        audio.cutin();
        this.ui.cutin(a, b, this.face(), sec && sec * 1000);
      },
      verse: (t, hit) => this.ui.verse(t, hit),
      headline: (n, sec) => this.ui.headline(n, sec),
      arte: (a, b, _, grand, hold) => {
        // 声の長さに合わせて、通常技と同じ帯を見せる
        const say = audio.say(this.player.hero, a) + 0.15,
          sec = clamp(say, hold && audio.voice.on ? HOLD[0] : STILL[0], hold ? HOLD[1] : STILL[1]);
        audio.cutin();
        this.ui.cutin(a, b, this.face(), sec * 1000 + 80, grand ? '最終奥義' : undefined);
        this.still = sec;
      },
      menace: (title, line, f) => {
        const face = this.foeFaces.get(f) ?? '',
          sec = title ? 1.15 : 1.25,
          hue = `#${(f.kit?.el.a ?? 0xff3a20).toString(16).padStart(6, '0')}`;
        audio.cutin();
        audio.sfx('shout');
        this.ui.toast('', 0.01);
        if (title) this.ui.cutin(title, line, face, sec * 1000 + 80, '奥の手', hue);
        else this.ui.finale(line, face, sec * 1000 + 90, false, hue);
        this.still = sec;
      },
      finale: (text, key, grand) => {
        // 言い終わりの余韻に、最後の一撃が重なる
        const sec = clamp(audio.say(this.player.hero, key) * 0.85, FINALE[0], FINALE[1]);
        audio.cutin();
        audio.sfx('inhale');
        this.ui.finale(text, this.face(), sec * 1000 + 90, grand);
        this.still = sec;
      },
      combo: (n) => this.ui.combo(n),
      move: (n, first) => {
        this.ui.act(null);
        this.ui.chain(n, first);
      },
      myTurn: () => {
        this.ui.act(null);
        audio.sfx('pickup');
      },
      act: (who, name, heavy) => this.ui.act({ who, name, heavy }),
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
    };
  }

  private listen() {
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    window.setInterval(() => this.screen.stale && this.resize(), 500);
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
    // 描画装置が戻ったら、手放していた下絵と街の影を作り直す
    this.display.canvas.addEventListener('webglcontextrestored', () => {
      Atlas.revive();
      dropLooks();
      this.player.outfit = '';
      this.dress();
      this.world.dropShadow();
      if (this.world.stage && this.def.theme === 'akiba') this.world.bake(this.display.renderer);
      this.display.renew();
    });
  }

  private applySettings() {
    const s = store.data.settings;
    audio.setVolume(s.volume);
    audio.voice.on = s.voice;
    this.world.fx.shakeOn = s.shake;
    this.ui.mirror(s.leftHand, s.fold);
    this.world.cam.hand = s.leftHand ? -1 : 1;
    this.display.setParts(s.parts);
    if (this.post.smooth !== s.fxaa) {
      this.post.smooth = s.fxaa;
      this.post.reset();
    }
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
    for (const m of [
      toonMaterial(),
      toonMaterial(THREE.DoubleSide),
      metalMaterial(),
      metalMaterial(THREE.DoubleSide),
      outlineMaterial(0.012),
    ])
      for (const shadow of [true, false]) {
        const mesh = new THREE.Mesh(box, m);
        mesh.receiveShadow = shadow;
        group.add(mesh);
      }
    return group;
  }

  /** 起動時の先行読み込み。全部の場所と奥義の映像を一度組み立てる */
  async start(progress: (k: number, what: string) => void) {
    const { world, display } = this;
    const pictures = ['asphalt', 'pavers', 'slabs', 'wall', 'sky', 'dusk'];
    if (!TIER.low) pictures.push('asphalt-n', 'pavers-n', 'slabs-n');
    // 幹部や投げ物が初めて出たときに止まらないよう、使う塗りを持つ見本も一緒に組み立てる
    const samples = this.samples();
    const place = (id: Theme) => async () => {
      this.loadStage(id);
      world.scene.add(samples);
      await display.prepare(world.scene, world.cam.cam);
      samples.removeFromParent();
      display.rig(world.scene);
    };
    const steps: [string, () => unknown][] = [
      [
        'GRAPHIC',
        () => {
          for (const n of pictures) display.renderer.initTexture(photoTexture(n));
          display.post.warm();
        },
      ],
      ['MAP', place('office')],
      ['MAP', place('top')],
      ['MAP', place('home')],
      ['MAP', place('akiba')],
    ];
    for (const [i, [name, run]] of steps.entries()) {
      progress(i / steps.length, name);
      await new Promise((done) => setTimeout(done, 0));
      await run();
    }
    display.rig(menaceRig(SHADOW));
    progress(0.8, 'CHARACTER');
    this.toTitle();
    await this.startVrm();
    progress(0.83, 'CHARACTER');
    await this.foresee().catch((e) => console.warn(e));
    // 題名の絵が覆っていて、遊び始めるまで1コマも描かれない。最初の1コマと技の光も、ここで済ませる
    progress(0.87, 'EFFECT');
    await new Promise((done) => setTimeout(done, 0));
    this.draw();
    // 細かく区切って進め、進み具合の数字を止めない
    const step = (from: number, to: number) => (k: number) => {
      progress(from + (to - from) * k, 'EFFECT');
      return true;
    };
    await this.display.meet(step(0.88, 0.94));
    await this.display.rehearse(this.world.scene, this.effects, this.world.cam.cam, step(0.94, 1), 16);
    progress(1, '');
    audio.preload();
    requestAnimationFrame((t) => {
      this.last = t;
      this.frame(t);
    });
  }

  /** 結晶盤の宇宙と、猫錬金の魔法陣 */ private readonly cosmos = new Cosmos();
  private readonly oracle = new Oracle();
  private readonly meter = new Meter();
  // --- 毎フレーム ---
  /** 直近で最も長かった1コマ（秒） */ private dtMax = 0;
  /** 最後に描いた時刻 */ private drawnAt = 0;
  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const ms = now - this.last;
    if (early(ms, store.data.settings.cap)) return;
    this.last = now;
    if (document.hidden) return;
    const m = this.meter.add(ms);
    if (m)
      journal.note(
        `${m.fps}fps 最低${m.low} 計算${m.calc} 描画${m.draw} ${this.display.state} 音${sounding.n} ${this.where()}`,
      );
    if (m) this.ui.fps(`${m.fps}fps`);
    // 声に合わせて、帯の顔と、勝った姿の口を動かす
    const voice = audio.voice.level(this.player.hero);
    this.ui.mouth(voice);
    this.player.loud = voice;
    const t0 = performance.now();
    const real = steady(ms);
    if (!this.veiled) this.display.clock(ms);
    this.dtMax = Math.max(real, this.dtMax * 0.98);
    this.inspect();
    const space = this.cosmos.on ? this.cosmos : this.oracle.on ? this.oracle : null;
    if (space) {
      // 結晶盤と猫錬金を開いている間は、宇宙だけを描く
      space.update(real, this.screen.w, this.screen.h);
      this.ui.update(real);
      if (!this.veiled) space.render(this.display.renderer);
      return;
    }
    if (this.glass) {
      this.reflect(real);
      this.ui.update(real);
      this.ui.update(real);
    } else if (!this.paused) {
      this.world.fx.blaze.spray =
        this.world.fx.petals.spray =
        this.world.fx.ice.spray =
        this.world.fx.fire.spray =
        this.world.fx.magic.spray =
          this.display.spray;
      this.advanceTime(CHECK.now === 'slow' ? real * 0.5 : real);
      this.ui.update(real);
    }
    const t1 = performance.now();
    // 題名の絵の裏は描かない。止めている間は絵が変わらない。設定の反映のために、ときどきだけ描いて端末を休ませる
    const idle = this.ui.covered || (this.paused && !this.glass && now - this.drawnAt < 400);
    if (!this.veiled && !idle) {
      this.drawnAt = now;
      this.draw();
    }
    this.meter.spent(t1 - t0, performance.now() - t1);
  };
  /** 記録に付ける、いまの場面 */
  private where() {
    return this.still > 0 ? '帯' : this.dojo.on ? this.player.model.posed : this.battle ? '戦い' : this.mode;
  }

  /** 時間を進める。木人道場では、止める・1コマずつ・ゆっくりができる */
  private advanceTime(real: number) {
    const D = this.dojo;
    if (!D.on || this.mode !== 'play') {
      this.tick(real);
      return;
    }
    if (D.look.on) D.look.update(real);
    else if (D.frozen) {
      for (; D.steps > 0; D.steps--) this.tick(1 / 60);
    } else this.tick(real * D.rate);
    D.show();
  }

  protected draw() {
    const w = this.world,
      P = this.post,
      f = w.fx,
      s = this.player.special;
    // 帯を見せている間は、前のコマを出したままにする
    if (this.still > 0) return;
    const q = w.cam.focus;
    const near = q && ['talk', 'encounter', 'victory', 'reel'].includes(this.mode);
    P.dof = this.mode === 'reel' || this.mode === 'ride' ? 0.35 : near ? 0.95 : this.fighting ? 0.7 : 0.5;
    P.near = near ? q.dist + 0.9 : this.fighting ? 11 : 26;
    P.far = near ? q.dist + 9 : this.fighting ? 30 : 130;
    P.hands = (this.fighting && this.player.weapon?.held.hands) || [];
    // 顔へ寄る場面では、突進や一撃の流れるぶれを残さない
    P.blur = near ? 0 : Math.min(1, (f.kick * 0.3 + f.out * 0.8) * CELFX.dose.fringe + this.player.rush * 0.16);
    P.split = Math.min(0.05, (f.kick * 0.08 + (f.slowing ? 0.1 : 0)) * CELFX.dose.fringe);
    P.flash = Math.min(f.white ? 1 : CELFX.white, store.data.settings.shake ? f.flash : f.flash * 0.35);
    P.drama = f.drama;
    // 画面の揺れを切っているときは、明暗の反転も出さない
    P.negative = f.inverted && store.data.settings.shake ? 1 : 0;
    P.lines = f.lines;
    P.haze = f.haze;
    // 放った瞬間は、術の出どころから光が差す
    const g = f.drama > 0.01 ? f.source : null,
      c = g ? w.cam.project(g.x, g.y, g.z) : s ? w.cam.project(this.player.x, 1.2 + s.y, this.player.z) : null;
    P.center.set(c && !c.behind ? clamp(c.x, 0.2, 0.8) : 0.5, c && !c.behind ? clamp(1 - c.y, 0.2, 0.8) : 0.5);
    const v = f.wave,
      o = v.t < 1 ? w.cam.project(v.x, v.y, v.z) : null;
    if (o && !o.behind && store.data.settings.shake) P.wave.set(o.x, 1 - o.y, v.t * 0.85, (1 - v.t) ** 2 * 0.045);
    else P.wave.w = 0;
    // 熱のゆらぎは、軽い画質では出さない
    const air = f.fire.heat,
      hot = air.w > 0.01 && P.level === 'full' ? w.cam.project(air.x, air.y + 0.6, air.z) : null;
    if (hot && !hot.behind) {
      P.heat.set(hot.x, 1 - hot.y, 0.42, air.w);
      P.heatT = (P.heatT + 1 / 60) % 1000;
    } else P.heat.w = 0;
    w.cast(this.display.shade);
    P.air = this.display.warp ? f.air : null;
    P.glow = f.glow;
    P.back = {
      group: w.stage.group,
      floor: f.blaze.floor,
      ground: w.stage.land,
      field: this.display.back('field', this.def.theme !== 'akiba'),
      town: this.display.back('town', this.def.theme !== 'akiba'),
    };
    w.stage.shadow?.shoot(this.display.renderer, w.scene, this.player.model.group, w.cam.cam);
    P.render(w.scene, w.cam.cam);
    this.display.shade.off();
    w.shade();
  }

  private tick(real: number) {
    this.modeT += real;
    // 奥義の前の映像と、術を放つ間は、髪が巻き上がる
    const gale = this.still > 0 ? 0 : Math.min(1, this.world.fx.drama * 1.2);
    Springs.gale += (gale - Springs.gale) * Math.min(1, real * (gale > Springs.gale ? 7 : 2.5));
    if (Springs.gale < 0.003) Springs.gale = 0;
    if (this.still > 0) {
      this.rest(real);
      return;
    }
    const w = this.world;
    const p = this.player;
    const playing = this.mode === 'play';
    const mv = this.input.move;
    if (mv.mag > 0) this.auto.stop();
    const walk = playing && !this.fighting ? this.autoStick(real) : null;
    p.stick = walk ?? (playing ? { ...w.cam.toWorld(mv.x, mv.y), mag: mv.mag, dash: mv.dash } : { x: 0, y: 0, mag: 0 });
    this.talkCd = Math.max(0, this.talkCd - real);
    this.blockT = Math.max(0, this.blockT - real);
    const dt = w.fx.tickTime(real);
    w.fx.beginFrame();
    this.input.walking = !this.fighting;
    if (this.mode !== 'dead') audio.duck(false);
    const live = LIVE.includes(this.mode) && !this.seated;
    if (live) this.simulate(dt);
    else this.pose(real);
    // 光の形は、体と同じ時計で進める。止め絵の間は、光も一緒に止まる
    w.fx.updateReal(real, live ? dt : real);

    const goal = this.mode === 'play' && !this.fighting ? this.goal : null;
    this.updateStory(real, goal);
    this.updateMode(real);
    if (this.inRun && this.mode !== 'dead') w.stats.time += real;
    // 奥義で最後の相手を倒したときは、演出が終わってから話を進める
    if (this.mode === 'play' && !p.special) this.progress(real, goal);
    this.outfitTurn();

    const turn = this.mode === 'play' && mv.mag > 0 ? mv.x * mv.mag : 0;
    if (w.fight) w.fight.director.aspect = w.cam.cam.aspect;
    if (w.fight && (!p.special || p.special.staged))
      w.cam.shot = this.mode === 'play' || this.mode === 'dead' ? w.fight.director.update(real) : null;
    w.cam.rush = p.rush;
    w.cam.update(real, p, w.living, turn, -w.fx.out, w.fx.fov);
    w.fight?.clearView(w.cam.cam.position.x, w.cam.cam.position.z);
    w.mood(real);
    this.menace();
    if (w.realm) for (const a of this.story.actors) a.model.group.visible = false;
    this.ui.cinema(!!p.special);
    if (this.mode === 'play') this.updateHud(goal);
    this.updateGuide(real);
    const focused = (w.fx.slowing && !p.special) || this.mode === 'finisher';
    this.ui.screenFx(focused ? 0.5 : this.mode === 'intro' ? 0.25 : 0, w.fx.impact > 0);
  }

  /** 奥義の前の帯。その間、戦いの時間は止まり、画面も描き直さない */
  private rest(real: number) {
    this.ui.cinema(true);
    this.still -= real;
    if (this.still > 0) return;
    this.world.fx.flash = 0.5;
    this.world.fx.white = true;
    this.world.fx.slow(0.4, 0.3);
  }

  private simulate(dt: number) {
    const w = this.world;
    // ヒットストップ中は、位置だけ合わせる
    if (dt <= 1e-5) for (const f of w.foes) f.sync(0);
    const n = steps(dt);
    for (let i = 0; i < n; i++) {
      this.step(dt / n);
      w.fx.beginFrame();
      if (!LIVE.includes(this.mode)) break;
    }
  }

  /** 会話や仕事の間：時間は止め、姿勢と景色だけを動かす */
  private pose(real: number) {
    const w = this.world;
    const p = this.player;
    {
      if (this.mode === 'encounter' && this.battle?.step === 'hit') this.lungePose();
      else if (this.mode === 'encounter' && this.battle?.step === 'morph') this.morphPose();
      else if (this.mode !== 'encounter' || this.battle?.step !== 'shut') p.model.pose(this.restPose(), w.time, 10);
      p.sync(real);
      w.time += real;
    }
    if (this.mode === 'home') this.homeTick(real);
    else audio.flow(null);
    if (this.mode === 'intro') this.walkIn(real);
    for (const f of w.foes)
      if (f instanceof Mob && !(f === this.star && this.mode === 'intro')) {
        f.dir = f.dirToPlayer;
        f.model.pose(f.idlePose, w.time + f.slot, 12);
        f.sync(real);
      }
    if (this.boss && this.mode !== 'intro') {
      if (this.mode === 'finisher') this.boss.model.pose('robotFinal', w.time, 8);
      this.boss.t += real;
      this.boss.sync(real);
    }
    if (this.mode === 'home') w.cat.home(real);
    else if (this.mode !== 'ride') w.cat.rest(real);
    w.stage.update(w.time, real, this.view);
    w.fx.update(real);
  }
  private restPose(): string {
    if (this.mode === 'finisher') return 'grab';
    if (this.mode === 'reel') return this.reelPose;
    if (this.mode === 'ride') return this.ridePose;
    if (this.fighting && this.mode !== 'focus') return this.player.weapon?.held.shown ? this.player.stance : 'stand';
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
    for (const o of [p, ...w.foes])
      if (level(o) && !(this.mode === 'reel' && this.aloft)) w.fx.shadow(o.x, o.z, o.radius);
    if (st.group.visible === false) return;
    st.goalId = goal?.id ?? null;
    st.sagaId = goal ? (this.saga?.id ?? null) : null;
    st.open = goal && (goal.id === 'seat' || goal.id === 'meet') ? goal.id : null;
    w.stage.rise(p.x, p.z);
    st.update(real, w.time, p, w.cam.cam.position, this.seated);
    for (const a of st.actors)
      if (a.shown && Math.hypot(a.x - p.x, a.z - p.z) < 26 && level(a)) w.fx.shadow(a.x, a.z, a.def.boss ? 0.7 : 0.4);
  }

  /** 場面ごとの時間切れと演出 */
  private updateMode(real: number) {
    if (this.mode === 'talk') this.turnToTalk(real);
    if (this.mode === 'encounter') this.updateEncounter();
    if (this.mode === 'reel') this.updateReel(real);
    if (this.mode === 'ride') this.updateRide(real);
    if (this.mode === 'victory') this.updateVictory();
    if (this.mode === 'intro' && this.modeT >= INTRO.end) this.endIntro();
    if (this.mode === 'reveal' && this.modeT >= 3.6) this.endReveal();
    if (this.mode === 'finisher') this.updateFinisher(real);
    if (this.mode === 'focus') this.updateFocus(real);
    if (this.mode === 'dead' && this.modeT > 1.5 && !this.ui.menuOpen) {
      this.ui.hud(false);
      this.ui.gameOver(this.actions, !!this.battle);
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

  /** 戦いの状態を1行で：段階、つなぎの進み、出ている光の数、敵の状態、最長の1コマ */
  trace() {
    const { player: p, world: w } = this,
      F = w.fight;
    return [
      `phase=${p.line.phase ?? F?.phase ?? '-'}`,
      `blend=${p.model.blend.toFixed(2)}`,
      `vfxActive=${w.fx.blaze.active + w.fx.finish.active}${p.line.stray ? `(+${p.line.stray})` : ''}`,
      ...(w.fx.finish.on
        ? [`finish=${w.fx.finish.preset}:${w.fx.finish.phase}@${w.fx.finish.progress.toFixed(2)}`]
        : []),
      `enemyState=${w.foes.map((f) => f.state + (f.reactIn ? `@${f.reactIn.toFixed(2)}` : '')).join(',') || '-'}`,
      `dtMax=${(this.dtMax * 1000).toFixed(1)}ms`,
    ].join(' ');
  }
  private logged = '';
  /** 確認用の表示：武器・動きの素材・補正・上限の状態 */
  private inspect() {
    if (CHECK.log && this.fighting) {
      // 同じ状態が続く間は出さない
      const s = this.trace(),
        key = s.replace(/ (blend|vfxActive|dtMax)=\S+|@[\d.]+/g, '');
      if (key !== this.logged) console.info(`[battle] ${s}`);
      this.logged = key;
    }
    const p = this.player,
      { ui } = this;
    ui.probe(
      CHECK.panel && {
        weapon: `${p.own}（${CATEGORY[p.styleId]}）${p.armed ? '' : '　収納中'}`,
        clip: `${p.model.poseName}：${clipName(p.model.poseName)}`,
        fix: CHECK.now !== 'raw',
        clamp: CHECK.clamp,
        line: this.trace(),
      },
    );
  }
  // --- 進行役のもちゃ ---
  private guide: Guide;

  // --- 自動移動 ---
  private auto = new AutoWalk();
  /** いま案内している行き先。本筋は別の帯で案内する */
  private get errand(): GoalInfo | null {
    return this.mode === 'play' && !this.fighting && !this.tutorial.active ? this.goal : null;
  }
  private autoKey(g: GoalInfo) {
    return `${this.life.day}-${this.def.theme}-${this.evening}-${g.id}`;
  }
  /** 案内の札を押した：行き先まで歩く。もう一度押すか、指で動かすと止まる */
  private toggleAuto() {
    const g = this.errand;
    if (this.auto.on) this.auto.stop();
    else if (g) this.auto.start(this.autoKey(g));
    else return;
    audio.sfx('ui');
  }
  /** 自動移動の間の、進む向き。会話や戦いで途切れても、終われば続きを歩く */
  private autoStick(real: number): { x: number; y: number; mag: number; dash: boolean } | null {
    if (!this.auto.on) return null;
    const p = this.player,
      g = this.errand;
    if (!g || p.state !== 'free' || this.talkCd > 0) {
      this.auto.again();
      return null;
    }
    const door = g.id === 'door',
      to = this.wayPoint(g),
      st = this.world.stage,
      reach = door ? 0.3 : g.id === 'seat' || g.id === 'meet' ? 1.2 : 1.7,
      go = this.auto.update(
        real,
        this.autoKey(g),
        { boxes: st.boxes, area: st.area(), ground: st.ground },
        [p.x, p.z],
        [to.x, to.z],
        reach,
      );
    if (go === 'lost') {
      this.auto.stop();
      this.ui.toast('道がふさがっている。ここからは手で動かす', 2);
      return null;
    }
    if (go === 'there') {
      if (door) return null;
      this.auto.stop();
      const t = this.talkTarget,
        id = t && (t.kind === 'npc' ? t.a.def.id : t.s.def.id);
      if (id === g.id) this.ui.onGrab();
      return null;
    }
    if (!go) return null;
    // カメラは、進む向きの後ろへゆっくり回す
    const cam = this.world.cam,
      want = Math.atan2(go[0], go[1]) + Math.PI;
    cam.yaw = turnTo(cam.yaw, want, 2.4 * real * Math.min(1, angDiff(cam.yaw, want) * 1.6));
    return { x: go[0], y: go[1], mag: 1, dash: to.dist > 9 };
  }
  /** 吹き出しを頭の上に置く。はじめて会ったときだけ、自分から名乗る */
  private updateGuide(real: number) {
    const c = this.world.cat,
      free = this.errand !== null;
    if (free && !store.data.met && this.modeT > 1.1) {
      store.data.met = true;
      store.flush();
      this.guide.speak('hello');
    }
    this.guide.update(real, free);
    const id = this.guide.now;
    c.talking = !!id;
    this.ui.bubble(
      id && {
        text: WORDS[id],
        ...this.world.cam.project(c.x, c.body.y + 0.66, c.z),
        // 親指で動かす所には重ねない
        low: 0.6,
      },
    );
  }

  /** 画面の表示を、いまの状態に合わせる */
  private updateHud(goal: GoalInfo | null) {
    const { ui, world: w, player: p, life: l, talkTarget: target } = this;
    const floor = (this.def.theme === 'akiba' && floorName(p.x, p.z)) || this.def.floor;
    const beforeWork = l.phase === 'commute' || l.phase === 'arrive' || (l.phase === 'desk' && l.slot === 0);
    ui.bars(
      p.hp / p.maxHp,
      Math.floor(p.fury),
      p.furyTop,
      p.furyCost / p.furyTop,
      p.furyCost,
      this.clock,
      floor,
      beforeWork ? LIFE.workMin : 0,
    );
    ui.status(l);
    ui.arena(this.fighting);
    // 敵の体力は頭の上に出す。棒の長さは全員同じ。強敵は名前を大きくし、弱点も添える。こちらが攻める間は、名前を外す
    const top = this.boss?.alive
      ? this.boss
      : w.living.find((f) => f instanceof Mob && (f.shine > 0 || f.maxHp > 700 || f.poise > 0));
    ui.foes(
      p.special || !w.fight
        ? []
        : [
            {
              ...w.cam.project(p.x, p.y + p.model.height + 0.3, p.z),
              key: p,
              name: '',
              grand: false,
              weak: null,
              bare: false,
              hp: p.hp,
              max: Math.round(p.maxHp),
              guard: 0,
              ills: chips(p.buff),
              on: false,
              me: true,
            },
            ...w.living.map((f) => ({
              ...w.cam.project(f.x, f.y + f.model.height + 0.28, f.z),
              key: f,
              // 長い役職は端で切れるので、強敵は名前だけにする
              name: `Lv${f.lv} ${f === top ? f.name.split(' ').pop() : f.name}`,
              grand: f === top,
              weak: f === top ? f.weak : null,
              bare: w.fight?.phase === 'attack',
              hp: f.hp,
              max: Math.round(f.maxHp),
              guard: f.guard / f.maxGuard,
              ills: f.ills,
              on: w.fight?.busyTurn === false && f === w.fight.target,
            })),
          ],
    );
    ui.stick(this.input.stick);
    ui.punch(!!this.victim);
    ui.fight(this.dojo.on ? null : this.fightView());
    ui.action(this.actionLabel());
    ui.quest(goal && { title: goal.title, goal: goal.text, auto: this.auto.on }, goal && this.tale);
    const way = goal && !(target && goal.id !== 'door') ? this.wayPoint(goal) : null;
    ui.way(way ? { ...w.cam.project(way.x, way.y, way.z), dist: way.dist } : null);

    const near = target?.kind === 'npc' ? target.a : null;
    const head = near ? near.model.height * (near.pose === 'sitWork' ? 0.8 : 1) + 0.12 : 0;
    const at = near && w.cam.project(near.x, head, near.z);
    ui.tag(near && at && !at.behind ? { name: near.def.name, ...at } : null);
  }
  /** 武器を持ち替える。戦いの途中なら、その場で構え直す。最後に使った武器として覚える */
  private rearm(id: GearId) {
    const p = this.player;
    if (this.life.gear === id || !equip(this.life, id)) return;
    this.grown();
    if (this.world.fight) {
      p.draw(true);
      this.world.fx.blaze.ready(p.model);
      audio.sfx('pickup');
    }
    this.save();
  }
  /** 戦いの操作に要る情報 */
  private fightView(): FightView | null {
    const { player: p, world: w } = this,
      F = w.fight;
    if (!F || p.special) return null;
    return {
      vital: {
        fury: p.fury,
        furyTop: p.furyTop,
        solo: p.furyCost,
      },
      lesson: F.lesson,
      phase: F.phase,
      style: p.styleId,
      attack: F.attack.name,
      gear: p.own as GearId,
      arms: F.lesson
        ? []
        : STARTERS.map((id) => ({
            id,
            style: WEAPONS[id].style,
            name: ARM_SHORT[id],
            lv: armState(this.life, id).rank,
          })),
      techs: F.techs.map((m) => ({
        m,
        el: m.element ?? elementOf(p.styleId),
        more: detail(p.styleId, m),
        cool: F.cool(m),
        left: F.left(m),
        reach: reach(m),
        note: brief(m),
        ok: !F.blocked({ kind: 'tech', m }),
      })),
      items: held(this.life).map(({ id, n }) => ({ id, n, name: ITEMS[id].name, note: itemNote(id) })),
      arte: {
        name: p.finisher('arte').name,
        dmg: ARTE_DMG,
        ok: !F.blocked({ kind: 'special' }),
      },
      flee: F.canFlee,
      order: F.order(5).map((f) => ({ name: f === 'cat' ? w.cat.name : f ? f.name : '自分', me: !f || f === 'cat' })),
    };
  }
  /** 殴りかかれる相手。話せる人か、18階ですぐそばを歩く社員 */
  private get victim(): { a: Actor } | { q: { look: string; x: number; z: number } } | null {
    const p = this.player;
    if (this.mode !== 'play' || this.fighting || this.talkCd > 0 || p.state !== 'free') return null;
    const t = this.talkTarget,
      a = t?.kind === 'npc' ? t.a : this.story.inReach(p.x, p.z, p.dir, 2.2);
    if (a) return { a };
    // 街を歩いているだけの人には、手を出さない
    if (this.def.theme !== 'office') return null;
    const q = this.world.stage.takeWalker(p.x + Math.sin(p.dir) * 0.8, p.z + Math.cos(p.dir) * 0.8, 1.9, true);
    return q && { q };
  }
  /** 「殴る」。戦いの場へ移る */
  private punch() {
    const v = this.victim,
      p = this.player;
    if (!v) return;
    if ('a' in v) {
      this.enrage(v.a);
      return;
    }
    const q = this.world.stage.takeWalker(p.x + Math.sin(p.dir) * 0.8, p.z + Math.cos(p.dir) * 0.8, 1.9);
    if (q) this.punchWalker(q);
  }
  /** 話す・調べるボタンの絵と文字 */
  private actionLabel(): Parameters<Ui['action']>[0] {
    const target = this.talkTarget;
    if (target)
      return target.kind === 'npc' ? { icon: 'talk', label: '話す' } : { icon: 'look', label: target.s.def.label };
    return this.player.spot() ? { icon: 'look', label: '調べる' } : null;
  }

  private blockT = 0;

  private portraits: Record<BossId, string> | null = null;

  /** 強敵は赤い気配を背負う。主人公の縁の光は、服が光って見えるので、奥義の間だけにする */
  private menace() {
    const w = this.world,
      p = this.player,
      c = w.cam.cam.position;
    p.model.rim(0xe6ecf4, this.mode !== 'victory' && p.special ? 0.5 : 0);
    if (this.mode !== 'play') return;
    for (const f of w.living) {
      const big = f.isBoss || (f instanceof Mob && f.poise > 0);
      if (!big) continue;
      const h = f.model.height,
        d = Math.hypot(f.x - c.x, f.z - c.z) || 1;
      f.model.rim(MENACE.a, 0.75);
      // 打ち合いの近い構図では、背中の光が画面を覆うので出さない
      if (w.fight?.phase === 'attack' || w.fx.blaze.dim > 0.1) break;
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
      wide: this.world.cam.wide,
      hush: this.mode === 'talk',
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
    if (this.mode === 'victory') this.player.celebrate(this.victory[0], this.modeT - VICTORY.wait);
  }

  private progress(real: number, g: GoalInfo | null) {
    const w = this.world,
      p = this.player,
      d = this.def;
    if (this.fighting) {
      this.tutorial.update(real);
      this.dojo.update(real);
      if (this.fighting) this.updateBattle(real);
      return;
    }
    if (this.clock < this.clockCap) this.clock += real * LIFE.minPerSec;
    w.stage.showExit(g?.id === 'door' ? g : null);
    p.guide = g && d.theme === 'akiba' ? this.wayPoint(g) : null;
    if (
      d.theme === 'akiba' &&
      !this.jokerTold &&
      jokerOut(this.life.seed, this.life.day, this.evening) &&
      !this.life.absent.some((id) => id.startsWith(JOKER.id))
    ) {
      this.jokerTold = true;
      this.ui.toast('帰り道に、ただならぬ気配がする……', 2.6);
    }
    if (d.theme === 'home') return;
    if (this.coaching) return;
    if (!this.testing && p.state === 'free' && this.talkCd <= 0) {
      const n = coachOf(this.life);
      // 洋装店へ行く日は、朝の街で。結晶盤は、どこでもよい
      if (n > 0 || (n === 0 && d.theme === 'akiba' && !this.evening && !this.tutorial.active)) {
        this.coach();
        return;
      }
    }
    if (this.life.hurt && d.theme === 'akiba') {
      this.holdBack();
      return;
    }
    this.checkDun();
    if (this.mode !== 'play') return;
    this.checkPest();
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
        }
        if (this.crestT > 2.1) {
          this.ui.toast(TEXT.crest, 2);
          audio.sfx('break');
          w.stage.openDoor();
        }
      }
      if (p.z < -13.5) this.challenge();
      return;
    }
    const dr = this.door;
    if (dr && this.modeT > 0.8 && p.state === 'free' && Math.hypot(p.x - dr.x, p.z - dr.z) < dr.r) {
      // 進められる本筋を残したままでは帰らせない。先に場面を始める
      if (this.saga) this.startSaga();
      else this.onDoor();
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
    if (inn && !this.inside) this.ui.toast(`1階 ショールーム`, 2);
    this.inside = inn;
    if (d.theme === 'office' && !dr && p.z > this.def.zMax - 2 && Math.abs(p.x) < 1.4 && this.blockT <= 0) {
      this.blockT = 5;
      this.ui.toast('まだ帰れない。定時は18時だ', 2);
    }
  }
}
