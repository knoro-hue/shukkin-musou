import { AVATARS, dyeKey, PLAIN_STYLE, type Style } from '../config/avatars';
import { isHair } from '../config/hairs';
import type { Choice } from '../config/heroes';
import type { BossId } from '../config/bosses';
import { CAPS, type Cap } from '../core/cap';
import { FIRST_PARTS, type Parts } from '../render/tier';
import type { Life } from '../life/life';

export interface RunStats {
  kills: number;
  maxCombo: number;
  damageCost: number;
  deaths: number;
  /** プレイした実時間（秒） */
  time: number;
  bossTimes: Partial<Record<BossId, number>>;
}
export interface RunSave {
  life: Life;
  /** STAGES の番号 */ stage: number;
  evening: boolean;
  hp: number;
  gauge: number;
  /** 闘気。やる気と分ける前の保存には無い */ fury?: number;
  clock: number;
  stats: RunStats;
  /** 位置とカメラの向き [x, z, yaw] */
  pos?: [number, number, number];
}
export interface Settings {
  volume: number;
  /** 声 */ voice: boolean;
  shake: boolean;
  vibrate: boolean;
  /** 左利き：画面の並びを左右反転する */ leftHand: boolean;
  /** 行き先の案内を畳んでいる */ fold: boolean;
  /** 人・技・地面・建物それぞれの画質 */ parts: Parts;
  /** 画質の始めの設定の版 */ tuned: number;
  /** 1秒に描く枚数の上限 */ cap: Cap;
  /** 輪郭のギザギザをならす */ fxaa: boolean;
  /** 1秒に描いた枚数を画面に出す */ fps: boolean;
  /** 肌・髪・服のツヤ。0 なし、1 控えめ、2 標準、3 強め */ gloss: [number, number, number];
}
interface SaveData {
  version: 1;
  run: RunSave | null;
  /** もう一方の続き。ふつうの始め方と「強くてニューゲーム」は、互いの保存を消さない */ shelf: RunSave | null;
  settings: Settings;
  /** スタート画面で決めた姿 */ look: Look | null;
  /** 選んだキャラと色 */ style: Style;
  tutorialDone: boolean;
  /** もちゃが自己紹介を済ませた */ met: boolean;
  /** 過去に倒した幹部の最短時間 */
  roster: Partial<Record<BossId, number>>;
}

type Look = Pick<Choice, 'outfit'>;
const KEY = 'shukkin-musou-save';
export const newStats = (): RunStats => ({ kills: 0, maxCombo: 0, damageCost: 0, deaths: 0, time: 0, bossTimes: {} });
const defaults = (): SaveData => ({
  version: 1,
  run: null,
  shelf: null,
  settings: {
    volume: 0.7,
    voice: true,
    shake: true,
    vibrate: true,
    leftHand: false,
    fold: false,
    parts: { ...FIRST_PARTS },
    tuned: 2,
    cap: 60,
    fxaa: true,
    fps: false,
    gloss: [2, 2, 2],
  },
  look: null,
  style: structuredClone(PLAIN_STYLE),
  tutorialDone: false,
  met: false,
  roster: {},
});

/** localStorage が使えない環境（プライベートブラウズ等）でもメモリ上で動く */
class SaveStore {
  data: SaveData = defaults();
  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<SaveData>;
        if (d.version === 1)
          this.data = { ...defaults(), ...d, settings: { ...defaults().settings, ...d.settings } } as SaveData;
        // 始めの画質を決め直した版。前の保存も、1度だけこの設定から始める
        this.data.settings.parts = { ...FIRST_PARTS, ...(d.settings?.tuned && this.data.settings.parts) };
        // 「自動」をなくす前の保存は、始めの設定に置き換える
        const { settings: s } = this.data;
        for (const k of Object.keys(FIRST_PARTS) as (keyof Parts)[]) s.parts[k] ||= FIRST_PARTS[k];
        // 端末を熱くしないよう、枚数の上限も1度だけ60へそろえる
        if (!CAPS.includes(s.cap) || (d.settings?.tuned ?? 0) < 2) s.cap = 60;
        s.tuned = 2;
        if (!(this.data.style?.who in AVATARS)) this.data.style = structuredClone(PLAIN_STYLE);
        if (!isHair(this.data.style.hair)) this.data.style.hair = PLAIN_STYLE.hair;
        const y = this.data.style,
          life = this.data.run?.life;
        y.colors = { ...PLAIN_STYLE.colors, ...y.colors };
        // 服の色をキャラに1つだけ覚えていた頃の保存は、いま着ている服の色として引き継ぐ
        if (!d.style?.dyed) {
          y.dyed = {};
          const on = life?.closet?.on ?? {},
            wear = { outfit: life?.outfit ?? 'suit', own: y.own ? y.who : undefined };
          if (y.colors.coat) y.dyed[dyeKey('coat', { ...wear, item: on.top })] = y.colors.coat;
          if (y.colors.pants) y.dyed[dyeKey('pants', { ...wear, item: on.bottom })] = y.colors.pants;
          y.colors.coat = y.colors.pants = '';
        }
        // 365日勤務になる前の保存は続きから遊べない
        if (this.data.run && !this.data.run.life) this.data.run = null;
      }
    } catch {
      /* 壊れた保存は初期値で始める */
    }
  }
  flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* 保存不可でも続行 */
    }
  }
  saveRun(run: RunSave) {
    this.data.run = structuredCloneSafe(run);
    this.flush();
  }
  clearRun() {
    this.data.run = this.data.shelf;
    this.data.shelf = null;
    this.flush();
  }
  /** 新しく始める前に、始め方の違う続きを取っておく */
  shelve(plus: boolean) {
    const d = this.data;
    if (d.run && !!d.run.life.plus !== plus) d.shelf = d.run;
    d.run = null;
  }
  /** もう一方の続きと入れ替える */
  swap() {
    const d = this.data;
    [d.run, d.shelf] = [d.shelf, d.run];
    this.flush();
  }
  recordBoss(id: BossId, sec: number) {
    const old = this.data.roster[id];
    // 0 は「話し合いで解決」。戦った記録があればそちらを残す
    this.data.roster[id] = !old ? sec : sec > 0 ? Math.min(old, sec) : old;
    this.flush();
  }
}
function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
export const store = new SaveStore();
