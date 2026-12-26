import * as THREE from 'three';
import { audio, setVibrate, vibrate } from './audio/audio';
import { Boss } from './boss/boss';
import { CostCutBoss } from './boss/costcut';
import { GutsBoss } from './boss/guts';
import { HankoBoss } from './boss/hanko';
import { MeetingBoss } from './boss/meeting';
import { World } from './combat/world';
import { BOSSES, FINISHER, type BossId } from './config/bosses';
import { TEXT } from './config/dialogue';
import type { EnemyId } from './config/enemies';
import { DELTA, LIFE, type Outcome } from './config/life';
import type { Style } from './config/moves';
import { carry, floorName, HALL, inHall } from './config/hall';
import { HOME, MEET, MY_SEAT, ROUTE, STAGES, stageIndex, type StageDef, type Theme } from './config/stages';
import { ELEMENTS, GRADES, CINEMA_GRADE, MENACE } from './config/look';
import { Cinema } from './render/cinema';
import { JOKER, RIVALS } from './config/rivals';
import { Joker } from './enemy/joker';
import { PLAYER, QUALITY, RETRY_MIN_HP } from './config/tuning';
import { Post } from './render/post';
import { WORLD } from './config/world';
import { clamp, dirTo } from './core/math';
import type { Foe } from './enemy/foe';
import { Mob } from './enemy/mob';
import { Input } from './input/input';
import { pickJob, type Job } from './life/jobs';
import { RESTS, type RestId } from './config/rest';
import { apply, dateOf, dunning, equip, Focus, isHoliday, newLife, nextDay, payday, reviveLife, repay, roll, settleBill, takeRest, titleOf, train, type Life, yearRank, yen } from './life/life';
import { DEBT, SKILL_MAX, SKILL_UP, SKILLS } from './config/grow';
import { HERO_IDS, HEROES, type HeroId } from './config/heroes';
import { WEAPONS } from './config/weapons';
import { LOOKS } from './story/cast';
import { Player } from './player/player';
import { figure } from './render/figure';
import { cheapShadows } from './render/materials';
import { enemyModel } from './render/models';
import { renderCutin, renderPortraits } from './render/portraits';
import type { CharModel } from './render/rig';
import { newStats, store } from './save/save';
import { Stage } from './stage/stage';
import { COLLECTOR, jokerOut, deliver, leaving, meeting, MONTHLY, nameOf, offer, opening, overtime, reaction, refused } from './story/script';
import { Story, type Actor, type Target } from './story/story';
import type { After, Ctx, Talk } from './story/types';
import { Screen } from './ui/screen';
import { Tutorial } from './tutorial';
import { Ui, type MenuActions } from './ui/ui';

type Mode = 'title' | 'play' | 'talk' | 'focus' | 'intro' | 'reveal' | 'finisher' | 'lift' | 'ending' | 'dead' | 'home' | 'result';
/** 次の時刻まで暗転する演出などで、操作を受けない状態も lift に含める */
const INTRO_SEC = 2.4;
/** 駅舎を背にした登場の構図 */
const STATION_SHOT = { x: 0, y: 2.75, z: 7, dist: 6.4, height: 1.25, yaw: Math.PI };
/** 景色の明るさ。evening は帰り道 */
const LIGHTS: Record<Theme | 'evening', { sky: number; ground: number; key: number; bg: number; near: number; far: number }> = {
  akiba: { sky: 0xdcecff, ground: 0xb8a890, key: 0xfff0d0, bg: 0xb4dcf0, near: 60, far: 330 },
  evening: { sky: 0xe0b8d8, ground: 0xa07880, key: 0xffb070, bg: 0xf0b89c, near: 50, far: 300 },
  office: { sky: 0xfff2e0, ground: 0xa89078, key: 0xffe8cc, bg: 0xe0ceb0, near: 30, far: 80 },
  home: { sky: 0xffffff, ground: 0xe4d8c4, key: 0xffe4b8, bg: 0xf2e6cc, near: 30, far: 80 },
  top: { sky: 0xd8b0a0, ground: 0x4a2830, key: 0xffd8b0, bg: 0x1e0c12, near: 22, far: 60 },
};
export interface GoalInfo { title: string; text: string; x: number; z: number; y: number; id: string }

/** 進行管理：一日の流れ・戦闘・演出・保存・メニュー */
export class Game {
  readonly world = new World();
  readonly renderer: THREE.WebGLRenderer; readonly post: Post;
  readonly screen: Screen; readonly ui: Ui; readonly input: Input; readonly player: Player; readonly story: Story;
  private tutorial: Tutorial;
  mode: Mode = 'title'; paused = false;
  life: Life = newLife(1); private evening = false; private clock = LIFE.startMin; private stageI = 0;
  /** いまの仕事と、今日すでに出た仕事 */
  job: Job | null = null; private used: string[] = []; private seated = false; private focus: Focus | null = null; private focusFor: 'job' | 'overtime' = 'job'; /** 自宅での姿勢 */ private homePose = 'sit';
  /** 会話が終わったときの続き */
  private then: ((a: After) => void) | null = null;
  private modeT = 0; private talkCd = 0; private blockT = 0; private wayT = 0; private wayAt = 0; private fight: BossId | null = null;
  private boss: Boss | null = null; private fin = 0; private finRate = 1; private crestT = 0; private crestN = 0;
  private jokerTold = false; private crowd: CharModel[] = []; private token = 0;
  private last = 0; private ratio = 1; private slowFrames = 0; private frameAvg = 16;
  private actions: MenuActions; private portraits: Record<BossId | HeroId, string> | null = null; private faces: Partial<Record<HeroId, string>> = {};
  /** カットインの顔。その人で遊び始めるときに1度だけ描く */
  private face(id: HeroId) { return (this.faces[id] ??= renderCutin(this.renderer, id)); }
  private fixedRatio: number | null = null; readonly cinema = new Cinema();

  constructor(root: HTMLElement) {
    const canvas = document.createElement('canvas'); canvas.className = 'view'; root.append(canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
    cheapShadows(); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.post = new Post(this.renderer); this.post.grade = GRADES.akiba; this.screen = new Screen(root); this.screen.fit(); this.ui = new Ui(root, this.world.cam, this.screen);
    this.player = this.world.player = new Player(this.world);
    this.tutorial = new Tutorial(this.world, this.ui, () => { store.data.tutorialDone = true; store.flush(); });
    this.story = new Story(this.world.scene, (x, z) => this.world.stage.lift(x, z), () => this.world.stage.boxes, () => this.ctx());
    this.input = new Input(this.ui.layer, this.screen, {
      action: (a) => {
        if (this.mode !== 'play' || this.paused) return;
        if (a.type === 'dodge') { const d = this.world.cam.toWorld(a.dx, a.dy); this.player.act({ ...a, dx: d.x, dy: d.y }); } else this.player.act(a);
      },
      charge: (on, cancel, held) => { if (this.mode === 'play' || !on) this.player.setCharging(on, cancel, held); },
      press: () => this.onPress(),
      look: (px) => { if (this.mode === 'play' && !this.paused) this.world.cam.drag(px); },
      pause: () => (this.paused ? this.actions.resume() : this.pause()),
    });
    this.ui.onPad = (b, id, at) => { if (this.mode === 'play' && !this.paused) this.input.pad(b, id, at); };
    this.ui.onSpecial = () => this.player.act({ type: 'special' }); this.ui.onGrab = () => { const t = this.talkTarget; if (!t) this.player.act({ type: 'grab' }); else if (t.kind === 'npc') this.talkTo(t.a); else if (t.s.def.id === 'seat') this.sit(); else this.startMeeting(); }; this.ui.onTalk = (c) => this.advance(c);
    this.ui.today = () => ({ life: this.life, goal: this.goal?.text ?? '' });
    this.ui.onPause = () => this.pause(); this.ui.onSkip = () => this.tutorial.stop(true);
    this.ui.portraits = () => (this.portraits ??= renderPortraits(this.renderer)); this.ui.rosterTimes = () => store.data.roster;
    this.actions = {
      start: () => this.choose(HERO_IDS[0]), go: (h) => this.newRun(h), continueRun: () => this.load(), resume: () => this.resume(), retry: () => this.retry(), title: () => this.toTitle(),
      practice: () => { this.resume(); if (!this.fight) this.tutorial.start(); }, nextDay: (near) => this.morning(near),
      carry: (id) => { equip(this.life, id, 0); this.grown(); this.save(); this.ui.toast(`${WEAPONS[id].name}に持ち替えた`, 1.6); },
      settings: (s) => { store.data.settings = s; store.flush(); this.applySettings(); },
    };
    this.world.events = {
      popup: (t, x, y, z, c) => this.ui.popup(t, x, y, z, c), toast: (t, s) => this.ui.toast(t, s), cutin: (a, b, el) => this.ui.cutin(a, b, el, this.face(this.life.hero)), arte: (a, b, el) => { this.cinema.play(this.life.hero, this.player.armed, el); this.ui.cutin(a, b, el, null); }, combo: (n) => this.ui.combo(n), move: (n, k, first) => this.ui.chain(n, k, first),
      foeDown: (f) => this.onFoeDown(f), playerDown: () => this.onPlayerDown(), rescue: () => false, finisher: () => this.startFinisher(), tutorial: (k) => this.tutorial.notify(k),
      provoke: (x, z, d, r) => this.provoke(x, z, d, r), bystander: (x, z, d) => (this.world.practice || this.fight ? null : this.story.inReach(x, z, d, 2.4) ?? this.world.stage.takeWalker(x, z, 2.4, true)),
    };
    this.applySettings();
    const q = new URLSearchParams(location.search);
    if (q.has('debug')) { (window as unknown as { __game: Game }).__game = this; const r = parseFloat(q.get('ratio') ?? ''); if (r > 0) this.fixedRatio = r; }
    this.resize();
    window.addEventListener('resize', () => this.resize()); window.visualViewport?.addEventListener('resize', () => this.resize());
    const away = () => { this.input.release(); audio.suspend(); if (this.inRun) this.pause(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else if (!this.paused) audio.resume(); });
    window.addEventListener('pagehide', away);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (this.inRun) this.pause(); });
    this.toTitle();
    requestAnimationFrame((t) => { this.last = t; this.frame(t); });
  }

  private get def(): StageDef { return STAGES[this.stageI]; }
  private ctx(): Omit<Ctx, 'after'> { return { life: this.life, evening: this.evening, heal: (v) => { this.player.heal(v); audio.sfx('heal'); }, spirit: (v) => this.player.addGauge(v) }; }
  /** 戦っている最中か */
  get fighting() { return this.fight !== null || this.world.living.length > 0; }
  /** いま話しかけたり座ったりできる相手 */
  private get talkTarget(): Target | null { return this.mode === 'play' && !this.fighting && !this.tutorial.active && this.talkCd <= 0 && this.player.state === 'free' ? this.story.near(this.player.x, this.player.z) : null; }
  private get inRun() { return !['title', 'result', 'home'].includes(this.mode); }
  private setMode(m: Mode) { if (m !== 'play') { this.player.stopSpecial(); this.cinema.stop(); } this.mode = m; this.modeT = 0; }
  private applySettings() { const s = store.data.settings; audio.setVolume(s.volume); this.world.fx.shakeOn = s.shake; setVibrate(s.vibrate); this.ui.mirror(s.leftHand); this.input.mirrored = s.leftHand; }

  // --- 画面の向き・解像度 ---
  private sized = '';
  private resize() {
    const q = this.screen; q.fit(); const { w, h } = q, key = `${w}x${h}`; if (key !== this.sized && this.input) this.input.release(); this.sized = key;
    if (this.slowFrames === 0) this.ratio = this.fixedRatio ?? Math.min(QUALITY.maxPixelRatio, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.world.cam.resize(w, h); this.post.reset();
  }
  /** 重い状態が続いたら描画解像度だけを下げる */
  private watchLoad(ms: number) {
    if (this.fixedRatio !== null || ms > 250) return;
    this.frameAvg += (ms - this.frameAvg) * 0.04;
    if (this.frameAvg <= QUALITY.downMs || this.world.time < 1.5) { return; }
    // まず光のにじみを軽くし、次に解像度、それでも重ければ後処理をやめる
    if (this.post.level === 'full') { this.post.level = 'lite'; this.post.reset(); } else if (this.ratio <= QUALITY.minPixelRatio && this.post.level === 'lite') { this.post.level = 'off'; this.post.reset(); } else if (this.ratio > QUALITY.minPixelRatio) { this.slowFrames++; this.ratio = Math.max(QUALITY.minPixelRatio, this.ratio * QUALITY.step); this.resize(); }
    this.frameAvg = 16;
  }

  // --- メニュー操作 ---
  private toTitle() {
    this.demo = null; this.token++; this.paused = false; audio.resume(); this.endCinematic(); this.setMode('title');
    this.life = store.data.run ? reviveLife(clone(store.data.run.life)) : newLife(1); this.grown(); this.evening = false; this.loadStage('akiba'); this.ui.hud(false); this.input.setEnabled(false); audio.play('title');
    this.player.reset(0, 6.5, this.player.maxHp, 0); this.world.cam.focus = STATION_SHOT; this.world.cam.snap();
    const r = store.data.run; this.ui.title(this.actions, r ? `${dateOf(r.life.day).text}・${r.life.day}日目　月給${yen(r.life.pay)}` : null, store.data.settings);
  }
  // --- 主人公選び ---
  private demo: { t: number; i: number } | null = null;
  /** 選んでいる主人公を駅前に立たせ、その武器の連続技を見せる */
  private choose(id: HeroId) {
    this.token++; this.setMode('title'); this.life = newLife(1, id); this.grown(); const p = this.player; p.reset(0, 6.5, p.maxHp, 0); p.dir = 0.35; p.draw(); this.demo = { t: 0.5, i: 0 };
    this.world.cam.focus = { x: 0, y: 1.05, z: 6.5, dist: 4.1, height: 1.45, side: 0, yaw: 0, shift: 0.27 }; this.world.cam.snap(); this.ui.heroes(this.actions, id, () => this.toTitle(), (q) => this.choose(q));
  }
  private playDemo(real: number) {
    const d = this.demo!, p = this.player, S = p.style, seq: (string | null)[] = [...comboKeys(S), null, S.start.h, S.moves[S.start.h].h ?? null, null, S.start.c, null]; let left = Math.min(real, 0.05); this.world.time += left; p.dir = 0.35;
    while (left > 0) { const dt = Math.min(left, 1 / 60); left -= dt; d.t += dt; p.preview(seq[d.i % seq.length], d.t, dt); const m = seq[d.i % seq.length], M = m ? S.moves[m] : null; if (d.t > (M ? (S.moves[m!].l === seq[(d.i + 1) % seq.length] || M.h === seq[(d.i + 1) % seq.length] ? M.cancelAt : M.total) + ((M.hits ?? 1) - 1) * 0.02 : 0.7)) { d.t = 0; d.i++; } }
  }
  private newRun(hero: HeroId = this.life.hero) { this.demo = null; this.world.stats = newStats(); this.life = newLife(undefined, hero); this.grown(); this.player.reset(0, 6.5, this.player.maxHp, 0); this.clock = LIFE.startMin; this.stageI = 0; this.evening = false; this.save(true); this.load(); }
  /** 保存した所から始める */
  private load() {
    const run = store.data.run; if (!run) { this.newRun(); return; }
    this.token++; this.paused = false; audio.resume(); this.endCinematic();
    this.world.stats = clone(run.stats); this.life = reviveLife(clone(run.life)); this.grown(); this.clock = run.clock; this.evening = run.evening; this.job = null; this.used = [];
    const l = this.life; if (l.phase === 'job') l.phase = 'desk'; l.job = null;
    if (l.phase === 'home') { this.goHome(); return; }
    const old = run.stage === 1; this.loadStage(STAGES[run.stage]?.id ?? 'akiba'); this.enter((!old && run.pos) || this.spawn(this.def.id), Math.max(run.hp, 1), run.gauge); if (l.ask) { this.begin(); this.askOvertime(l.ask); return; }
    this.begin(); if (l.day === 1 && l.phase === 'commute' && !run.pos && !old) { this.world.cam.focus = { ...STATION_SHOT, y: 1.25, dist: 3.9, height: 1.7, z: this.player.z }; this.world.cam.snap(); this.say(opening, null, (a) => { this.save(); if (a.practice) this.tutorial.start(); }); } else this.ui.toast(`${dateOf(l.day).text}　${this.def.name}`, 2);
  }
  private begin() { this.cinema.prepare(this.life.hero, this.life.gear === 'fists' ? null : this.life.gear); this.setMode('play'); this.ui.closeSheet(); this.ui.hud(true); this.input.setEnabled(true); this.talkCd = 0.4; }
  private retry() {
    const run = store.data.run; if (!run) { this.newRun(); return; }
    run.hp = Math.max(run.hp, RETRY_MIN_HP); run.stats.deaths = this.world.stats.deaths; run.stats.time = this.world.stats.time; store.flush(); this.load();
  }
  pause() {
    if (this.paused || !this.inRun || this.mode === 'dead') return;
    this.paused = true; this.input.setEnabled(false); this.player.setCharging(false, true); audio.suspend(); this.ui.pauseMenu(this.actions, store.data.settings);
  }
  private resume() {
    if (!this.paused) return;
    this.paused = false; this.ui.closeSheet(); this.input.setEnabled(this.mode !== 'lift' && this.mode !== 'talk'); audio.resume();
  }
  private endCinematic() {
    this.demo = null;
    this.tutorial.stop(false); this.ui.introOff(); this.ui.revealOff(); this.ui.finisher(null); this.ui.elevator(false); this.ui.fade(false); this.ui.boss(null); this.ui.combo(0); this.ui.toast('', 0.01); this.ui.focus(null);
    this.world.cam.focus = null; for (const m of this.crowd) m.dispose(); this.crowd = []; this.boss = null; this.fight = null; this.focus = null; this.seated = false; this.then = null; this.ui.talk(null); this.ui.quest(null); this.ui.way(null);
  }

  // --- 場所の移動 ---
  private loadStage(id: Theme) {
    const w = this.world; w.clearCombat(); w.fx.clear(); this.story.clear(); if (w.stage) w.stage.dispose();
    this.stageI = stageIndex(id); this.fight = null; this.jokerTold = false; this.crestT = this.crestN = 0; this.seated = false;
    const d = this.def, out = d.theme === 'akiba'; w.stage = new Stage(d, this.evening); w.scene.add(w.stage.group); w.outdoor(out); this.inside = out && inHall(this.player.x, this.player.z); w.practice = null; w.maxAttackers = 1; w.stats ??= newStats();
    w.cam.half = d.half; w.cam.boxes = w.stage.boxes; w.cam.ground = w.stage.ground ?? null; w.cam.lift = (x, z) => w.stage.lift(x, z); w.cam.room = out ? null : { minX: -d.half + 0.35, maxX: d.half - 0.35, minZ: d.zMin + 0.4, maxZ: d.zMax + 1 };
    this.story.load(d.id); this.stageLight(); if (out) w.bake(this.renderer); audio.play(d.track);
  }
  private stageLight() { this.post.grade = GRADES[this.def.theme === 'akiba' && this.evening ? 'evening' : this.def.theme]; const l = LIGHTS[this.def.theme === 'akiba' && this.evening ? 'evening' : this.def.theme]; this.world.setLight(l.sky, l.ground, l.key, l.bg, l.near, l.far); }
  /** その場所に入ったときの立ち位置 [x, z, カメラの向き]。向き 0 は奥(-z)を見る */
  private spawn(id: Theme): [number, number, number] {
    if (id === 'akiba') return this.evening ? [HALL.lift.x, HALL.lift.z + 2.4, Math.PI / 2] : [0, 6.5, 0];
    return id === 'office' ? [0, 10.4, 0] : [0, 2.5, 0];
  }
  private enter(at: [number, number, number], hp: number, gauge: number) { this.player.reset(at[0], at[1], hp, gauge); this.player.dir = at[2] + Math.PI; this.world.cam.snap(at[2]); }
  /** 扉を閉めて場所を変える */
  private travel(to: Theme, title: string, sub: string, after?: () => void) {
    this.setMode('lift'); this.input.setEnabled(false); this.world.clearHazards(); this.ui.quest(null); this.ui.way(null); this.ui.tag(null); audio.sfx('elevator'); vibrate(20); this.ui.elevator(true, title, sub);
    const tk = ++this.token, { hp, gauge } = this.player; window.setTimeout(() => { if (tk !== this.token) return; this.loadStage(to); this.enter(this.spawn(to), Math.min(this.player.maxHp, hp + 15), gauge); after?.(); this.save(); }, 700);
    window.setTimeout(() => { if (tk !== this.token) return; this.ui.elevator(false); this.begin(); this.input.setEnabled(!this.paused); this.ui.toast(this.def.name, 1.8); }, 1700);
  }
  /** 能力と装備を体に反映する */
  private grown() { const l = this.life, p = this.player, h = HEROES[l.hero]; p.maxHp = PLAYER.hp + l.skill.tough * SKILL_UP.hp; p.power = (1 + l.skill.power * SKILL_UP.power) * h.power; p.maxHp += h.hp; p.speed = h.speed; p.become(l.hero); if (p.own !== l.gear) { p.dropWeapon(); p.own = l.gear; } this.ui.hero = h.name; }
  private save(fresh = false) {
    const p = this.player; store.saveRun({ life: { ...this.life, job: null }, stage: this.stageI, evening: this.evening, hp: p.hp, gauge: p.gauge, clock: this.clock, stats: this.world.stats, pos: fresh ? undefined : [p.x, p.z, this.world.cam.yaw] }); if (!fresh) this.ui.saved();
  }

  // --- 今やること ---
  /** 使える出入口。行き先が無いときは null */
  private get door(): { x: number; z: number; r: number } | null {
    const d = this.def, l = this.life; if (d.theme === 'akiba') return d.doors[this.evening ? 1 : 0]; return d.theme === 'office' && l.phase === 'leave' ? d.doors[0] : null;
  }
  get goal(): GoalInfo | null {
    const l = this.life, d = this.def, at = (title: string, text: string, id: string): GoalInfo => { const q = this.story.point(id)!; return { title, text, ...q, id }; }, dr = this.door, go = (title: string, text: string): GoalInfo => ({ title, text, x: dr!.x, z: dr!.z, y: 1.8, id: 'door' });
    if (d.theme === 'akiba') return this.evening ? go('退勤', `${WORLD.station}へ帰る`) : go('出勤', inHall(this.player.x, this.player.z) ? '3階のエレベーターで18階へ' : `${WORLD.building}へ向かう`);
    if (d.theme !== 'office') return null;
    const t = this.job; if (l.phase === 'leave') return go('退勤', 'エレベーターへ');
    if (t?.kind === 'errand') return at(t.title, `${nameOf(t.to!)}に渡す`, t.to!); if (t?.kind === 'meeting') return at(t.title, '会議室で着席する', 'meet');
    return at('勤務', l.slot === 0 ? '自分の席に着く' : `席で次の仕事を待つ（${hm(LIFE.slots[l.slot])}）`, 'seat');
  }

  // --- 会話 ---
  private say(t: (c: Ctx) => Talk, a: Actor | null, then: (a: After) => void) {
    const p = this.player, w = this.world; this.then = then; this.setMode('talk'); this.input.setEnabled(false); p.stick = { x: 0, y: 0, mag: 0 }; p.setCharging(false, true); p.buffer.clear(); this.ui.hud(false); this.ui.toast('', 0.01); audio.sfx('ui');
    if (a) { // 肩越しに相手の顔を写す
      const y = dirTo(a.x, a.z, p.x, p.z), low = a.pose === 'sitWork', h = a.model.height * (low ? 0.78 : 1), d = Math.max(1.75, h * 0.95); if (!this.seated) p.dir = y + Math.PI;
      w.cam.focus = { x: a.x, z: a.z, y: h * 0.93 - d * 0.27, dist: d, height: h * 0.86 + (low ? 0.2 : 0), yaw: y + 0.34 };
    }
    this.story.begin(t, a); this.showTalk();
  }
  /** 取り立て屋は向こうから来る。1回の通勤・退勤につき一度 */
  private dunned = -1;
  private checkDun() {
    const l = this.life, key = l.day * 2 + (this.evening ? 1 : 0), p = this.player; if (this.dunned === key || this.def.theme !== 'akiba' || !dunning(l) || this.tutorial.active || p.state !== 'free' || this.talkCd > 0) return;
    const a = this.story.actor(COLLECTOR); if (!a?.shown || Math.hypot(a.x - p.x, a.z - p.z) > 6.5) return;
    this.dunned = key; const d = Math.hypot(a.x - p.x, a.z - p.z) || 1, k = Math.min(1, 1.7 / d); this.story.place(a, p.x + (a.x - p.x) * k, p.z + (a.z - p.z) * k, dirTo(a.x, a.z, p.x, p.z), a.def.pose); this.input.release(); audio.sfx('warn'); this.talkTo(a);
  }
  private talkTo(a: Actor) {
    const j = this.job; if (j?.kind === 'errand' && a.def.id === j.to) { this.say(deliver(j), a, (r) => { if (r.hit) this.enrage(a); else this.finishJob((['fail', 'ok', 'great'] as const)[r.score ?? 0], true); }); return; }
    this.say((c) => a.def.talk(c), a, (r) => {
      const l = this.life; if (r.debt === 'pay') { repay(l); l.dueDay = l.day + DEBT.waitDays; } else if (r.debt === 'wait') { l.debt = Math.ceil((l.debt * (1 + DEBT.delayFee)) / 100) * 100; l.dueDay = l.day + DEBT.waitDays; this.outcome('dunned'); }
      if (r.hit) this.enrage(a); else this.save();
    });
  }
  private showTalk() { const s = this.story.step; if (s) { this.player.model.talking = s.k === 'say' && s.who === WORLD.hero; this.ui.talk(s, s.who === WORLD.hero); } else this.endTalk(); }
  private advance(choice: number) { if (this.mode !== 'talk' || this.paused) return; audio.sfx('ui'); this.story.next(choice); this.showTalk(); }
  private endTalk() { const a = this.story.end(), f = this.then; this.then = null; this.player.model.talking = false; this.ui.talk(null); this.world.cam.focus = null; this.begin(); f?.(a); }

  // --- 仕事 ---
  /** 暗転して時刻を進める */
  private skip(text: string, then: () => void) {
    this.setMode('lift'); this.input.setEnabled(false); this.ui.hud(false); this.ui.fade(true, text); const tk = ++this.token;
    window.setTimeout(() => { if (tk !== this.token) return; then(); }, 650); window.setTimeout(() => { if (tk === this.token) this.ui.fade(false); }, 1000);
  }
  /** 自分の席に座る。次の仕事が来る */
  private sit() {
    const l = this.life; if (l.phase !== 'desk') return;
    if (l.slot === 0 && this.clock > LIFE.workMin && !l.log.some((r) => r.label === DELTA.late.label)) this.outcome('late');
    this.seated = true; this.player.dropWeapon(); this.player.seat(MY_SEAT.x, MY_SEAT.z, MY_SEAT.dir); this.world.cam.focus = { x: MY_SEAT.x, y: 0.95, z: MY_SEAT.z, dist: 2.9, height: 1.75, yaw: 1.1 };
    this.skip(hm(LIFE.slots[l.slot]), () => {
      this.clock = Math.max(this.clock, LIFE.slots[l.slot]); this.player.heal(20); this.job = pickJob(l, l.slot, this.used);
      if (!this.job) { this.ui.toast('上司が全員早退した。静かな時間だ', 2.4); this.nextSlot(); return; }
      const j = this.job, a = this.story.actor(j.by)!; this.used.push(j.id); l.phase = 'job'; l.job = j.id; this.come(a);
      this.say(offer(j), a, (r) => { if (r.hit) this.enrage(a); else if (r.take) this.accept(j, a); else { const ok = Math.random() < LIFE.refuseLuck + l.skill.talk * SKILL_UP.luck; this.say(refused(j, ok), a, () => { this.outcome(ok ? 'forgiven' : 'refuse'); this.closeJob(); }); } });
    });
  }
  /** 上司が席の横まで来る */
  private come(a: Actor) { const x = MY_SEAT.x + 1.9, z = MY_SEAT.z - 0.9; this.story.place(a, x, z, dirTo(x, z, MY_SEAT.x, MY_SEAT.z), a.def.pose === 'sitWork' ? undefined : a.def.pose); }
  private accept(j: Job, a: Actor) {
    if (j.kind === 'desk') { this.story.home(a); this.startFocus('job'); return; }
    this.stand(); if (j.kind === 'errand') this.story.home(a); else { this.story.place(a, MEET.chair.x, MEET.chair.z, 0, a.def.pose === 'sitWork' ? undefined : a.def.pose); const mates = ['sakura', 'tamura'].filter((id) => id !== j.by); mates.forEach((id, i) => { const m = this.story.actor(id), [x, z] = MEET.mates[i]; if (m?.shown) this.story.place(m, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, 'sit'); }); }
  }
  private stand() { this.seated = false; this.world.cam.focus = null; const p = this.player; p.seat(MY_SEAT.x + 1.15, MY_SEAT.z, Math.PI / 2); }
  private startFocus(kind: 'job' | 'overtime') {
    this.focusFor = kind; this.focus = new Focus(this.player.gauge / PLAYER.gaugeMax, Math.random, this.life.skill.work); this.seated = true; this.player.seat(MY_SEAT.x, MY_SEAT.z, MY_SEAT.dir); this.setMode('focus'); this.ui.hud(false); this.input.setEnabled(true);
    this.world.cam.focus = { x: MY_SEAT.x, y: 0.55, z: MY_SEAT.z, dist: 2.6, height: 1.6, yaw: 0.9 }; this.ui.focus(this.focus, kind === 'job' ? this.job!.title : '残業');
  }
  private updateFocus(real: number) {
    const f = this.focus!; if (!f.done) { if (this.modeT > 0.6) f.update(real); this.ui.focus(f, null); this.finT = 0; return; }
    if ((this.finT += real) < 0.9) return; const r = f.result; this.focus = null; this.ui.focus(null);
    this.player.gauge *= 0.5; if (this.focusFor === 'overtime') { this.clock = LIFE.overtimeMin; this.outcome(r === 'fail' ? 'fail' : 'overtime'); this.stand(); this.begin(); this.save(); return; }
    const j = this.job!, a = this.story.actor(j.by)!; this.come(a); this.say(reaction(j, r), a, () => { this.outcome(r); this.closeJob(); });
  }
  private finT = 0;
  private startMeeting() {
    const j = this.job, a = j && this.story.actor(j.by); if (!j || !a || j.kind !== 'meeting') return; this.player.seat(MEET.me.x, MEET.me.z, Math.PI); this.seated = true;
    this.say(meeting(j), a, (r) => { if (r.hit) { this.seated = false; this.enrage(a); } else this.finishJob((['fail', 'ok', 'great'] as const)[r.score ?? 0], false); });
  }
  /** 使い走り・会議の結果 */
  private finishJob(r: 'great' | 'ok' | 'fail', call: boolean) { const j = this.job!, a = call ? null : this.story.actor(j.by)!; this.say(reaction(j, r, call), a, () => { if (this.seated) { this.seated = false; this.player.seat(MEET.me.x, MEET.me.z + 1.2, 0); } this.outcome(r); this.closeJob(); }); }
  /** 仕事を片づけて次の時間へ */
  private closeJob() { if (this.seated) this.stand(); this.job = null; for (const a of this.story.actors) if (!a.out) this.story.home(a); this.nextSlot(); }
  private nextSlot() {
    const l = this.life; if (this.seated) this.stand(); l.job = null; l.slot++; l.phase = 'desk'; if (this.mode !== 'play') this.begin();
    if (l.slot >= LIFE.slots.length) this.quitting(); else this.save();
  }
  /** 定時。残業を頼まれることがある */
  private quitting() {
    const l = this.life; l.phase = 'leave'; l.ask = null; this.evening = true;
    const boss = ['kawabe', 'morishita', 'noguchi', 'M', 'C', 'G'].filter((id) => this.story.actor(id)?.shown), late = roll(l.seed, l.day, 40) < LIFE.overtimeRate && l.day < LIFE.days;
    this.skip(hm(LIFE.endMin), () => {
      this.clock = Math.max(this.clock, LIFE.endMin); if (!late || !boss.length) { this.begin(); this.ui.toast(l.day === LIFE.days ? '最後の定時だ。……エレベーターが勝手に最上階へ向かっている' : '18:00　定時だ！ 帰ろう', 2.6); this.save(); return; }
      l.ask = boss[Math.floor(roll(l.seed, l.day, 41) * boss.length)]; this.save(); this.askOvertime(l.ask);
    });
  }
  /** 残業の頼みに答える。殴り倒せば残業なしで帰れる */
  private askOvertime(id: string) {
    const l = this.life, a = this.story.actor(id), p = this.player; if (!a?.shown) { l.ask = null; this.begin(); return; } const x = clamp(p.x + 1.7, -3, 3.4), z = clamp(p.z - 0.8, -18, 0); this.story.place(a, x, z, dirTo(x, z, p.x, p.z), a.def.pose === 'sitWork' ? undefined : a.def.pose);
    this.say(overtime(id), a, (r) => { if (r.hit) { this.enrage(a); return; } l.ask = null; this.story.home(a); if (r.take) this.startFocus('overtime'); else { this.outcome('overtimeNo'); this.save(); } });
  }
  /** 給料と評価に反映して知らせる */
  private outcome(k: Outcome) { const r = apply(this.life, k), good = r.pay > 0 || r.rating > 0; this.ui.report(r); audio.sfx(good ? 'clear' : r.pay < 0 || r.rating < 0 ? 'guard' : 'ui'); if (!good && r.pay < 0) vibrate(40); }

  // --- 一日の終わりと始まり ---
  private goHome() {
    this.token++; const l = this.life; if (l.phase !== 'home') { l.phase = 'home'; payday(l); }
    this.room(isHoliday(l.day) ? l.rest : null); this.save(); this.night();
  }
  /** 自宅の部屋。休日の過ごし方に合わせて居場所と姿勢を変える */
  private room(r: RestId | null) {
    const p = this.player, { hp, gauge } = p; this.evening = !isHoliday(this.life.day) || !!this.life.rest; this.endCinematic(); this.setMode('home'); this.ui.hud(false); this.input.setEnabled(false); this.loadStage('home');
    const [x, z, dir] = HOME[r === 'sport' || r === 'outing' ? 'floor' : 'sofa']; p.reset(x, z, hp, gauge); p.dropWeapon(); p.dir = dir; p.stick = { x: 0, y: 0, mag: 0 }; this.homePose = r === 'game' ? 'sitWork' : r === 'outing' ? 'cheer' : r === 'sport' ? 'idle' : 'sit';
    if (r === 'sport') { p.draw(); this.demo = { t: 0.5, i: 0 }; }
    this.world.cam.focus = isHoliday(this.life.day) && !this.life.rest ? { x: x - 0.4, y: 0.8, z, dist: 3.5, height: 1.45, yaw: -0.42, shift: 0.31 } : { x: x - (r === 'sport' || r === 'outing' ? 0.35 : 0.65), y: 0.95, z, dist: 3.5, height: 1.5, yaw: -0.42, shift: 0.22 }; this.world.cam.snap();
  }
  /** 休日の過ごし方を選んだ */
  private spend(id: RestId) {
    const l = this.life, d = RESTS[id], k = d.skill, res = takeRest(l, id); if (!res) return; this.player.heal(999); this.player.addGauge(d.spirit); this.grown(); this.clock = LIFE.endMin; this.save();
    const text = d.after[Math.floor(roll(l.seed, l.day, 80) * d.after.length)], tk = ++this.token; this.ui.closeSheet(); this.ui.fade(true, `${d.name}……`); audio.sfx('heal');
    window.setTimeout(() => { if (tk !== this.token) return; this.room(id); this.ui.fade(true, `${d.name}……`); this.save(); }, 500);
    window.setTimeout(() => { if (tk !== this.token) return; this.ui.fade(false); this.night(text); audio.sfx(res.up ? 'clear' : 'ui'); this.ui.toast(res.up ? `${SKILLS[k].name}が上がった！ Lv${l.skill[k]}` : l.skill[k] >= SKILL_MAX ? `${SKILLS[k].name}はもう極めている` : `${SKILLS[k].name}の経験がたまった（あと${res.left}回）`, 2.6); }, 1300);
  }
  /** 帰宅後。急な出費の知らせが先に来る */
  private night(said = '') {
    const l = this.life, keep = () => { this.grown(); this.save(); };
    if (l.bill) { audio.sfx('warn'); this.ui.bill(l, () => { const rest = settleBill(l); keep(); audio.sfx(rest ? 'guard' : 'ui'); this.night(); if (rest) this.ui.toast(`${yen(rest)}の借金ができた。次の出勤日から取り立てが来る`, 3); }); return; }
    if (isHoliday(l.day) && !l.rest) { this.ui.holiday(this.actions, l, (id) => this.spend(id)); return; }
    this.ui.day(this.actions, l, this.world.stats, said, {
      train: (k) => { if (!train(l, k)) return false; keep(); audio.sfx('clear'); this.ui.toast(`${SKILLS[k].name}が上がった！ ${SKILLS[k].done}`, 2.4); return true; },
      buy: (id, price) => { if (!equip(l, id, price)) return false; keep(); audio.sfx('pickup'); this.ui.toast(id === 'fists' ? '武器は家に置いた' : `${WEAPONS[id].name}を鞄に入れた`, 2); return true; },
      repay: () => { const n = repay(l); if (!n) return false; keep(); audio.sfx('clear'); this.ui.toast(l.debt ? `${yen(n)}返した。残り${yen(l.debt)}` : '借金を完済した！', 2.4); return true; },
    });
  }
  /** 翌朝。near なら会社の前から */
  private morning(near: boolean) {
    const l = this.life; if (l.phase !== 'home') return; if (!nextDay(l)) { this.yearEnd(); return; }
    if (isHoliday(l.day)) { this.clock = LIFE.holidayMin; this.job = null; this.used = []; this.grown(); this.ui.closeSheet(); this.goHome(); this.ui.toast(`${dateOf(l.day).text}　会社は休み`, 2.2); return; }
    this.token++; this.grown(); this.evening = false; this.clock = LIFE.startMin + (near ? 18 : 0); this.job = null; this.used = []; this.ui.closeSheet(); this.endCinematic(); this.loadStage('akiba'); this.enter(near ? [-132.5, -108, 0.75] : this.spawn('akiba'), this.player.maxHp, this.player.gauge); this.begin(); { const a = this.story.actor(COLLECTOR), p = this.player; if (a && near) this.story.place(a, p.x + Math.sin(p.dir) * 5, p.z + Math.cos(p.dir) * 5, p.dir + Math.PI, a.def.pose); } this.save();
    const d = dateOf(l.day); this.ui.toast(`${d.text}　${l.day}日目${d.date === 1 || (d.week === '月' && d.date <= 3) ? `　${MONTHLY[d.month]}` : dunning(l) ? '　取り立てが来ている……' : ''}`, 2.8);
  }
  private onDoor() {
    const l = this.life, t = this.def.theme;
    if (t === 'akiba') { if (this.evening) this.goHome(); else this.travel('office', '▲ 18F', `${WORLD.company}　${hm(this.clock)}`, () => { l.phase = 'desk'; }); }
    else if (t === 'office') { if (l.day >= LIFE.days) { this.travel('top', '▲ 最上階', '……ボタンは押していない'); return; } this.say(leaving, null, (a) => { if (a.home) this.goHome(); else this.travel('akiba', '▼ 3F', '退 勤'); }); }
  }

  // --- 殴る ---
  /** 技を出した先に人がいれば、敵に変える */
  private provoke(x: number, z: number, dir: number, reach: number) {
    const w = this.world; if (w.practice || this.fight || this.mode !== 'play' || w.slotsLeft <= 0) return;
    const a = this.story.inReach(x, z, dir, reach); if (a) { this.enrage(a); return; }
    if (w.living.length) return; const q = w.stage.takeWalker(x + Math.sin(dir) * 0.9, z + Math.cos(dir) * 0.9, reach * 0.8); if (!q) return;
    this.addFoe('walker', q.x, q.z, { model: figure({ key: q.look, scale: 1.1 }), name: this.def.id === 'office' ? '社員' : '通行人', flee: Math.random() < 0.4 }); this.player.draw();
  }
  private addFoe(id: EnemyId, x: number, z: number, c: { model: CharModel; name: string; who?: string; flee?: boolean }) { const w = this.world, m = id === 'joker' ? new Joker(w, x, z, c) : new Mob(w, id, x, z, w.living.length, c), rv = RIVALS.find((q) => q.id === c.who); if (rv) { m.maxHp = m.hp = rv.hp ?? m.hp; m.power = rv.power; m.quick = rv.speed; m.poise = rv.poise; } m.dir = m.dirToPlayer; w.stage.move(m, m.radius); m.sync(0); w.foes.push(m); w.fx.ring(x, z, 1.4, 0xffffff, 0.4); audio.sfx('warn'); }
  private enrage(a: Actor) {
    const d = a.def, w0 = this.world; a.out = true; this.story.refresh(null); if (this.seated) this.stand();
    if (d.boss) { this.startBoss(d.boss); return; }
    this.addFoe(d.foe, a.x, a.z, { model: d.model(), name: d.name, who: d.id }); this.player.draw();
    if (d.id === JOKER.id) { audio.play('bossG'); w0.fx.blaze.boom(a.x, a.z, 2, ELEMENTS.rulers); }
    if (d.id === COLLECTOR) { const w = this.world, n = this.life.repelled, m = w.foes[w.foes.length - 1]; m.maxHp = m.hp = Math.round(m.maxHp * (1 + Math.min(10, n) * DEBT.tougher)); for (let i = 0; i < Math.min(n, DEBT.helpers); i++) this.addFoe('thug', a.x + (i - 1) * 1.6, a.z - 1.6, { model: [LOOKS.oda, LOOKS.student, LOOKS.guard][i](), name: '取り立て屋の子分' }); } this.ui.toast(`${d.name}が怒った！`, 1.6);
  }
  /** 倒した相手に応じた後始末 */
  private beaten(who: string | undefined, foe: EnemyId) {
    const l = this.life, w = this.world, office = this.def.theme === 'office' || who === 'reception' || who === 'guard'; if (who) l.absent.push(who); if (foe === 'thug') return;
    if (foe === 'joker') { l.jokers = (l.jokers ?? 0) + 1; l.money += JOKER.prize; this.player.addGauge(100); this.ui.report({ label: `${JOKER.name}に勝った！ 賞金${yen(JOKER.prize)}`, pay: 0, rating: 0 }); audio.play(this.def.track); audio.sfx('clear'); w.fx.slow(0.2, 0.8); this.save(); return; }
    if (foe === 'collector') { l.repelled++; l.dueDay = l.day + DEBT.beatDays; this.ui.report({ label: `取り立てを追い払った！ ${DEBT.beatDays}日は来ない`, pay: 0, rating: 0 }); this.save(); return; }
    if (!office) { l.sum.street++; this.player.addGauge(foe === 'jerk' ? 25 : 8); this.ui.report({ label: foe === 'jerk' ? 'スッキリした！ やる気アップ' : '通行人を殴った', pay: 0, rating: 0 }); this.save(); return; }
    const j = this.job, by = j?.by === who, to = j?.to === who, chief = foe === 'chief' && who !== 'guard';
    if (l.ask && l.ask === who) { l.ask = null; this.outcome('freed'); this.player.addGauge(40); this.ui.toast('残業は消滅した。胸を張って帰ろう', 2.6); }
    else if (chief) this.outcome(Math.random() < LIFE.punchLuck ? 'lucky' : 'punch'); else this.outcome('mate');
    if (l.phase === 'job' && (by || to)) { if (to) this.outcome('fail'); this.closeJob(); }
    if (l.phase !== 'job') this.save(); w.fx.slow(0.3, 0.4);
  }

  // --- 幹部戦 ---
  private startBoss(id: BossId) {
    const w = this.world, d = this.def, p = this.player; if (this.seated) this.stand(); this.fight = id; this.ui.quest(null); this.ui.way(null); w.stage.lock(d.arena!, d.arenaX ?? null); if (d.arenaX) w.cam.half = d.arenaX[1]; w.maxAttackers = 1; w.stage.move(p, p.radius); this.story.refresh(w.stage.area());
    const z = d.arena![0] + (id === 'H' ? 6.5 : 5), b: Boss = id === 'M' ? new MeetingBoss(w, 0, z) : id === 'C' ? new CostCutBoss(w, 0, z) : id === 'G' ? new GutsBoss(w, 0, z) : new HankoBoss(w, 0, z);
    this.boss = b; w.foes.push(b); b.sync(1); b.model.silhouette(true, id === 'C' ? 0xff60a0 : id === 'G' ? 0xffa040 : 0xff3030); if (p.z < z + 3) p.z = z + 5;
    this.setMode('intro'); p.stick = { x: 0, y: 0, mag: 0 }; p.setCharging(false, true); p.buffer.clear(); w.clearHazards();
    w.setLight(0x000000, 0x000000, 0x000000, new THREE.Color(BOSSES[id].light.bg).multiplyScalar(4).getHex(), 8, 40);
    w.cam.focus = { x: 0, y: b.model.height * 0.62, z, dist: b.model.height * 2.3, height: b.model.height * 0.35 };
    this.ui.hud(false); this.ui.toast('', 0.01); audio.play(''); audio.sfx('warn'); this.ui.bossIntro(id);
    const tk = ++this.token; window.setTimeout(() => { if (tk === this.token && this.mode === 'intro') { audio.sfx('stamp'); vibrate(60); } }, 860);
  }
  private endIntro() {
    const b = this.boss!, l = b.def.light; this.token++; b.model.silhouette(false); this.world.cam.focus = null; this.world.cam.yaw = 0; this.ui.introOff(); this.ui.hud(true);
    this.world.setLight(l.sky, l.ground, l.key, l.bg, 22, 60); audio.play(b.def.track); this.setMode('play'); this.input.setEnabled(true); this.player.draw(); this.player.buffer.clear(); this.ui.toast(b.def.hint, 2.4);
  }
  private onFoeDown(f: Foe) {
    this.ui.popup('早退！', f.x, 2.5, f.z, 'leave'); if (f instanceof Mob) { if (!this.world.living.length && !this.player.special) { this.world.fx.slow(0.25, 0.4); this.world.fx.punch(0.6); } this.beaten(f.civil?.who, f.id); return; } if (!(f instanceof Boss)) return;
    const w = this.world; w.stats.bossTimes[f.id] = f.fightTime; store.recordBoss(f.id, f.fightTime);
    // 残った部下も一緒に早退する
    for (const o of w.living) if (o !== f) o.takeHit({ dmg: 9999, sx: f.x, sz: f.z, knock: 4, stagger: 1 });
    w.fx.slow(0.2, 0.7); w.fx.addShake(0.7); w.fx.impact = 0.15; w.fx.papers(f.x, 2, f.z, 24, 0xffffff, 9); vibrate([60, 40, 120]);
    this.setMode('reveal'); this.player.setCharging(false, true); this.ui.hud(false); audio.play(''); this.ui.reveal(f.id);
    w.cam.focus = { x: f.x, y: f.model.height * 0.55, z: f.z, dist: f.model.height * 2.6, height: f.model.height * 0.9 };
  }
  private endReveal() {
    const b = this.boss!, w = this.world; this.ui.revealOff(); w.cam.focus = null; w.fx.papers(b.x, 1.5, b.z, 30, 0xffffff, 8); w.fx.ring(b.x, b.z, 4, 0xffffff, 0.5); audio.sfx('leave'); b.gone = true; this.player.buffer.clear(); this.boss = null; this.ui.boss(null);
    if (b.id === 'H') { this.startEnding(); return; }
    w.stage.lock(null); w.cam.half = this.def.half; this.fight = null; this.begin(); this.player.dropWeapon(); this.stageLight(); audio.play(this.def.track); audio.sfx('clear'); this.story.refresh(null); this.beaten(b.id, 'chief');
  }
  private startFinisher() {
    if (this.mode === 'finisher') return;
    const b = this.boss!; this.setMode('finisher'); this.fin = FINISHER.start; this.finRate = 1; this.player.setCharging(false, true); this.player.buffer.clear(); this.player.stick = { x: 0, y: 0, mag: 0 };
    this.ui.hud(false); this.ui.toast('', 0.01); this.ui.finisher(this.fin); audio.sfx('stamp'); this.world.fx.slow(0.4, 0.3);
    this.world.cam.focus = { x: (b.x + this.player.x) / 2, y: 2.2, z: b.z, dist: 9.5, height: 4.4 };
  }
  private updateFinisher(real: number) {
    if (this.modeT < 0.5) return;
    this.fin -= FINISHER.decayPerSec * this.finRate * real;
    if (this.fin <= 0) {
      this.finRate *= FINISHER.easierPerFail; this.fin = FINISHER.start; audio.sfx('heavy'); this.world.fx.addShake(0.6); vibrate(80);
      this.player.hp = Math.max(1, this.player.hp - FINISHER.failDmg); this.ui.toast(TEXT.finisherFail, 1.4); this.modeT = 0;
    }
    this.ui.finisher(this.fin);
  }
  private pushStamp() {
    if (this.modeT < 0.5) return;
    this.fin += FINISHER.perTap; audio.sfx('push'); vibrate(10); this.world.fx.addShake(0.12); this.ui.finisher(Math.min(1, this.fin), true);
    if (this.fin >= 1) { this.ui.finisher(null); const b = this.boss!; audio.sfx('stamp'); this.world.fx.burst(b.x, 2.4, b.z + 1, 6); this.world.fx.ring(b.x, b.z, 8, 0xff3020, 0.6); this.ui.cutin('承認！！', '返却いたします', ELEMENTS.hammer, this.face(this.life.hero)); b.defeat(); }
  }

  private startEnding() {
    const w = this.world; this.outcome('hanko'); this.setMode('ending'); audio.play('result'); audio.sfx('clear'); w.setLight(0xffe8d0, 0xa07060, 0xffe0a0, 0xf0a070, 24, 70); this.ui.hud(false);
    this.ui.toast(TEXT.shiage, 5); w.stage.lock(null); w.cam.half = this.def.half; this.fight = null;
    const ids: EnemyId[] = ['ghost', 'phone', 'ghostPaper', 'tout', 'ghost', 'phone', 'ghostPaper'];
    this.crowd = ids.map((id, i) => { const m = enemyModel(id); m.group.position.set((i - 3) * 1.5, 0, this.player.z - 9 - (i % 3) * 1.6); w.scene.add(m.group); return m; });
    w.cam.focus = { x: 0, y: 1.6, z: this.player.z - 1, dist: 8, height: 4 };
  }
  /** 365日の総決算 */
  private yearEnd() { const l = this.life; this.setMode('result'); this.input.setEnabled(false); store.clearRun(); this.ui.toast('', 0.01); this.ui.result(this.actions, this.world.stats, l, yearRank(l), titleOf(l.rating)); }

  private onPlayerDown() {
    this.world.stats.deaths++; this.tutorial.stop(false); this.setMode('dead'); this.input.setEnabled(false); this.world.fx.slow(0.3, 0.8); audio.sfx('leave'); audio.duck(true);
    if (store.data.run) { store.data.run.stats.deaths = this.world.stats.deaths; store.flush(); }
  }
  private onPress() {
    audio.unlock();
    if (this.paused) return;
    if (this.mode === 'intro' && this.modeT > 0.5) this.endIntro();
    else if (this.mode === 'reveal' && this.modeT > 0.9) this.endReveal();
    else if (this.mode === 'finisher') this.pushStamp();
    else if (this.mode === 'focus' && this.modeT > 0.6 && this.focus && !this.focus.done) { const r = this.focus.tap(); audio.sfx(r === 'perfect' ? 'perfect' : r === 'good' ? 'push' : 'guard'); vibrate(r === 'miss' ? 30 : 12); this.ui.focus(this.focus, null, r); }
    else if (this.mode === 'ending' && this.modeT > 1.5) this.yearEnd();
  }

  // --- 毎フレーム ---
  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const ms = now - this.last; this.last = now;
    if (document.hidden) return;
    const real = clamp(ms / 1000, 0, 0.1);
    if (!this.paused) { this.watchLoad(ms); this.tick(real); this.ui.update(real); }
    this.draw();
  };
  private draw() {
    const w = this.world, P = this.post, f = w.fx, s = this.player.special, C = this.cinema;
    if (C.on) { const g = P.grade; P.grade = CINEMA_GRADE; P.blur = C.flash * 0.6; P.split = 0.12 + C.flash * 0.6; P.flash = C.flash * (store.data.settings.shake ? 0.8 : 0.3); P.center.set(0.5, 0.5); P.dof = 1; P.near = C.focus + 0.25; P.far = C.focus + 2.6; P.render(C.scene, C.cam); P.grade = g; return; }
    const q = w.cam.focus, talk = this.mode === 'talk' && q; P.dof = talk ? 0.95 : w.tense > 0.1 || s ? 0.75 : 0.5; P.near = talk ? q.dist + 0.9 : w.tense > 0.1 || s ? 11 : 26; P.far = talk ? q.dist + 9 : w.tense > 0.1 || s ? 40 : 130; P.blur = Math.min(1, f.kick * 0.9 + (this.player.state === 'dodge' ? 0.25 : 0)); P.split = Math.min(1, f.kick * 0.45 + (f.slowing ? 0.2 : 0)); P.flash = store.data.settings.shake ? f.flash : f.flash * 0.35;
    const c = s ? w.cam.project(this.player.x, 1.2 + s.y, this.player.z) : null; P.center.set(c && !c.behind ? clamp(c.x, 0.2, 0.8) : 0.5, c && !c.behind ? clamp(1 - c.y, 0.2, 0.8) : 0.5); P.render(w.scene, w.cam.cam); w.shade();
  }

  private tick(real: number) {
    const w = this.world, p = this.player, live = ['play', 'dead', 'reveal', 'ending', 'lift']; this.modeT += real;
    if (this.cinema.on) { this.ui.cinema(true); if (this.cinema.update(real, w.cam.cam.aspect)) { w.fx.flash = 0.9; w.fx.slow(0.4, 0.3); } return; }
    let dt = w.fx.tickTime(real); const spent = dt;
    const mv = this.input.move, mw = w.cam.toWorld(mv.x, mv.y); p.stick = this.mode === 'play' ? { ...mw, mag: mv.mag } : { x: 0, y: 0, mag: 0 }; this.talkCd = Math.max(0, this.talkCd - real); this.blockT = Math.max(0, this.blockT - real);
    w.fx.beginFrame(); if (this.mode !== 'dead') audio.duck(false);
    if (live.includes(this.mode) && !this.seated) {
      // 1/60秒ずつ進め、低fpsでも速度と当たり判定を変えない
      while (dt > 1e-5) { const s = Math.min(dt, 1 / 60); this.step(s); dt -= s; w.fx.beginFrame(); if (!live.includes(this.mode)) break; }
      if (spent <= 1e-5) for (const f of w.foes) f.sync(0);
    } else {
      if (this.demo) this.playDemo(real); else { p.sync(real); p.model.pose(this.mode === 'finisher' ? 'grab' : this.seated ? (this.mode === 'talk' ? 'sitTalk' : 'sitWork') : this.mode === 'home' ? this.homePose : p.model.talking ? 'talk' : 'stand', w.time, 10); w.time += real; }
      if (this.boss) { if (this.mode === 'finisher') this.boss.model.pose('robotFinal', w.time, 8); this.boss.t += real; this.boss.sync(real); }
      w.stage.update(w.time, real, this.view); w.fx.update(real);
    }
    w.fx.updateReal(real);
    for (const o of [p, ...w.foes]) if (Math.abs(w.stage.lift(o.x, o.z)) < 0.2) w.fx.shadow(o.x, o.z, o.radius);
    const st = this.story, g = this.mode === 'play' && !this.fighting && !this.tutorial.active ? this.goal : null; st.goalId = g?.id ?? null; st.open = g && (g.id === 'seat' || g.id === 'meet') ? g.id : null;
    w.stage.rise(p.x, p.z); st.update(real, w.time, p, w.cam.cam.position, this.seated); for (const a of st.actors) if (a.shown && Math.hypot(a.x - p.x, a.z - p.z) < 26 && Math.abs(w.stage.lift(a.x, a.z)) < 0.2) w.fx.shadow(a.x, a.z, a.def.boss ? 0.7 : 0.4);

    if (this.mode === 'intro' && this.modeT >= INTRO_SEC) this.endIntro();
    if (this.mode === 'reveal' && this.modeT >= 3.6) this.endReveal();
    if (this.mode === 'finisher') this.updateFinisher(real);
    if (this.mode === 'focus') this.updateFocus(real);
    if (this.mode === 'dead' && this.modeT > 1.5 && !this.ui.menuOpen) { this.ui.hud(false); this.ui.gameOver(this.actions, `${dateOf(this.life.day).text} ${this.def.name}`); }
    if (this.mode === 'ending') { for (let i = 0; i < 2; i++) w.fx.confetti(0, p.z - 2); this.crowd.forEach((m, i) => { m.pose('leave', w.time * 9 + i, 12); m.group.position.z += real * 1.9; m.update(real); w.fx.shadow(m.group.position.x, m.group.position.z, 0.4); }); if (this.modeT > 6) this.yearEnd(); }
    if (this.inRun && this.mode !== 'dead') w.stats.time += real;
    // 必殺技で最後の相手を倒したときは、演出が終わってから話を進める
    if (this.mode === 'play' && !p.special) this.progress(real, g);

    w.cam.update(real, p, this.mode === 'play' ? w.living : [], w.fx.shake, this.mode === 'play' && mv.mag > 0 ? mv.x * mv.mag : 0, w.fx.kick); w.mood(real); this.menace(); if (w.realm) for (const a of st.actors) a.model.group.visible = false; this.ui.cinema(!!p.special);
    if (this.mode === 'play') {
      const d0 = this.def.theme === 'akiba', special = p.gauge >= PLAYER.gaugeMax && w.living.length > 0 && !w.practice, tt = this.talkTarget, c = tt ? null : p.context(), l = this.life;
      this.ui.bars(p.hp / p.maxHp, p.gauge / PLAYER.gaugeMax, this.clock, (d0 && floorName(p.x, p.z)) || this.def.floor, l.phase === 'commute' || l.phase === 'arrive' || (l.phase === 'desk' && l.slot === 0) ? LIFE.workMin : 0); this.ui.status(l);
      const top = this.boss?.alive ? this.boss : w.living.find((f) => f instanceof Mob && f.civil?.who); this.ui.boss(top ? top.name : null, top ? top.hp / top.maxHp : 0);
      this.ui.pads(p.styleId, p.weapon?.id ?? '', p.style.skill.name, p.skillWait, p.style.mag ? p.ammo : null, p.state === 'reload', this.input.stick); this.ui.action(special, tt ? { icon: tt.kind === 'npc' ? 'talk' : 'look', label: tt.kind === 'npc' ? '話す' : tt.s.def.label } : c && { icon: c.kind === 'grab' ? 'grab' : c.kind === 'pickup' ? 'pickup' : 'look', label: c.kind === 'grab' ? 'つかむ' : c.kind === 'pickup' ? '拾う' : '調べる' });
      this.ui.quest(g ? { title: g.title, goal: g.text, main: true } : null);
      const v = g && this.wayPoint(g); this.ui.way(v && !(tt && g.id !== 'door') ? { ...w.cam.project(v.x, v.y, v.z), dist: v.dist } : null);
      const near = tt?.kind === 'npc' ? tt.a : null, np = near && w.cam.project(near.x, near.model.height * (near.pose === 'sitWork' ? 0.8 : 1) + 0.12, near.z); this.ui.tag(near && np && !np.behind ? { name: near.def.name, ...np } : null);
      this.ui.arrow(w.threats.filter((t) => t.owner).map((t) => w.cam.project(t.owner!.x, 1, t.owner!.z)).filter((q) => q.behind || q.x < 0 || q.x > 1 || q.y < 0.05 || q.y > 0.95).slice(0, 5));
    }
    this.ui.screenFx((w.fx.slowing && !p.special) || p.state === 'charge' || this.mode === 'finisher' ? 0.5 : this.mode === 'intro' ? 0.25 : 0, w.fx.impact > 0);
  }
  /** 強敵は赤い気配を、主人公は武器の色の光を背負う */
  private menace() {
    const w = this.world, p = this.player, c = w.cam.cam.position; p.model.rim(p.element.b, w.tense * 0.5 + (p.special ? 0.6 : 0)); if (this.mode !== 'play') return;
    for (const f of w.living) { const big = f.isBoss || (f instanceof Mob && !!f.civil?.who); if (!big) continue; const h = f.model.height, d = Math.hypot(f.x - c.x, f.z - c.z) || 1; f.model.rim(MENACE.a, 0.75); w.fx.blaze.halo(f.x + ((f.x - c.x) / d) * 0.6, h * 0.66, f.z + ((f.z - c.z) / d) * 0.6, h * 0.78, MENACE); break; }
  }
  /** ビルの中にいる */ private inside = false;
  private get view() { const c = this.world.cam.cam.position, e = this.world.cam.cam.matrixWorld.elements, k = Math.hypot(e[8], e[10]) || 1, p = this.player; return { fx: -e[8] / k, fz: -e[10] / k, x: c.x, z: c.z, px: p.x, pz: p.z, calm: this.fighting || !!this.demo, lock: this.fight !== null, wide: this.world.cam.wide }; }
  private step(dt: number) {
    const p = this.player, c = this.def.theme === 'akiba' && this.mode === 'play' && p.state === 'free' ? carry(p.x, p.z) : null; if (c) { p.x += c.x * dt; p.z += c.z * dt; } // エスカレーター
    this.world.update(dt); this.world.stage.rise(p.x, p.z); this.world.stage.update(this.world.time, dt, this.view); if (this.mode === 'ending') this.player.cheer(); }

  /** 街では、見通せる一番先の曲がり角を指す。距離は道のり */
  wayPoint(g: GoalInfo): { x: number; y: number; z: number; dist: number } {
    const p = this.player, gr = this.world.stage.ground, direct = { x: g.x, y: g.y + this.world.stage.lift(g.x, g.z), z: g.z, dist: Math.hypot(g.x - p.x, g.z - p.z) }; if (!gr || g.id !== 'door') return direct;
    const R = this.evening ? [...ROUTE.out].reverse() : ROUTE.in, st = this.world.stage, up = (y: number, x: number, z: number) => y + st.lift(x, z), clear = ([x, z]: [number, number]) => { const d = Math.hypot(x - p.x, z - p.z), n = Math.ceil(d); for (let i = 1; i < n; i++) if (gr.clear(p.x + ((x - p.x) * i) / n, p.z + ((z - p.z) * i) / n) < 0.6) return false; return d < 60; };
    if ((this.wayT -= 1) <= 0) { this.wayT = 12; let k = -1; for (let i = R.length - 1; i >= 0; i--) if (clear(R[i])) { k = i; break; } if (k < 0) { let bd = Infinity; R.forEach(([x, z], i) => { const d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; k = i; } }); } this.wayAt = k; }
    const k = Math.min(this.wayAt, R.length - 1), [x, z] = R[k]; let dist = Math.hypot(x - p.x, z - p.z); for (let i = k; i < R.length - 1; i++) dist += Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]); return { x, y: up(1.8, x, z), z, dist };
  }

  private progress(real: number, g: GoalInfo | null) {
    const w = this.world, p = this.player, d = this.def; this.tutorial.update(real);
    if (!this.tutorial.active) { const l = this.life, cap = l.phase === 'leave' ? 23 * 60 : l.phase === 'desk' && l.slot > 0 ? LIFE.slots[l.slot] - 5 : l.phase === 'job' ? LIFE.endMin - 10 : LIFE.slots[0] - 5; if (this.clock < cap) this.clock += real * LIFE.minPerSec; }
    w.stage.showExit(g?.id === 'door' ? g : null); p.guide = g && d.theme === 'akiba' ? this.wayPoint(g) : null;
    // 遠くへ離れた喧嘩相手は追ってこない
    if (d.theme === 'akiba') for (const f of w.foes) if (f.alive && f.distToPlayer > 24) { f.gone = true; if (f instanceof Joker) audio.play(d.track); }
    if (d.theme === 'akiba' && !this.jokerTold && jokerOut(this.life.seed, this.life.day, this.evening) && !this.life.absent.includes(JOKER.id)) { this.jokerTold = true; this.ui.toast('帰り道に、ただならぬ気配がする……', 2.6); }
    if (this.fighting) return; p.stow(); if (this.mode === 'play') this.checkDun(); if (this.mode !== 'play') return;
    if (d.theme === 'top') { // 最上階の扉：近づくと印が順に灯って開く
      if (w.stage.doorState === 'closed' && p.z < -4) {
        this.crestT += real; const n = Math.min(3, Math.floor(this.crestT / 0.55)), before = this.crestN; this.crestN = w.stage.lightCrests(n); if (this.crestN > before) { audio.sfx('crest'); w.fx.addShake(0.15); vibrate(20); }
        if (this.crestT > 2.1) { this.ui.toast(TEXT.crest, 2); audio.sfx('break'); w.stage.openDoor(); }
      }
      if (p.z < -13.5) this.startBoss('H'); return;
    }
    const dr = this.door; if (dr && this.modeT > 0.8 && p.state === 'free' && Math.hypot(p.x - dr.x, p.z - dr.z) < dr.r) { this.onDoor(); return; }
    // 歩ける範囲の端と、会社や駅に用がないとき
    const b = w.stage.bounds, inn = d.theme === 'akiba' && inHall(p.x, p.z), edge = (d.theme === 'akiba' ? p.x < -163.5 && !inn : p.x < b.minX + 1) || p.x > b.maxX - 1 || p.z < b.minZ + 1 || (d.theme === 'akiba' && p.z > b.maxZ - 1.4 && !this.evening);
    if (d.theme === 'akiba' && edge && this.blockT <= 0) { this.blockT = 5; this.ui.toast(this.evening ? '家は反対方向だ' : p.z > 8 ? 'このまま電車に乗ったら無断欠勤だ' : '会社は反対方向だ', 2); }
    if (inn && !this.inside) this.ui.toast(`1階 イベントフロア`, 2); this.inside = inn;
    if (d.theme === 'office' && !dr && p.z > this.def.zMax - 2 && Math.abs(p.x) < 1.4 && this.blockT <= 0) { this.blockT = 5; this.ui.toast('まだ帰れない。定時は18時だ', 2); }
  }
}
const hm = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
/** 弱だけを押し続けたときの技の並び */
const comboKeys = (s: Style) => { const out: string[] = []; for (let k: string | undefined = s.start.l; k && !out.includes(k); k = s.moves[k].l) out.push(k); return out; };
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
