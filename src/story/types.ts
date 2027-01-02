import type { Mood } from '../config/cutkeys';
import type { BossId } from '../config/bosses';
import type { EnemyId } from '../config/enemies';
import type { StoreId } from '../config/items';
import type { Theme } from '../config/stages';
import type { Life } from '../life/life';
import type { CharModel } from '../render/rig';

export type Step =
  /** voice は、声の鍵。もちゃは voice/mocha、主人公は voice/scene から鳴らす */
  | { k: 'say'; who: string; text: string; voice?: string }
  /** hit は手が出る選択肢の番号。離れた所に置き、2回押して選ぶ */
  | { k: 'ask'; who: string; text: string; options: string[]; hit?: number }
  | { k: 'shout'; who: string; title: string; text: string; mood: Mood };
/** 会話。yield したものが画面に出て、ask なら選んだ番号が返る */
export type Talk = Generator<Step, void, number>;
/** 会話が終わった後に起こること */
export interface After {
  /** 話していた相手を殴る */ hit?: boolean;
  /** 仕事を引き受けた・断った */ take?: boolean;
  /** 受け答えの出来（0〜2） */ score?: number;
  /** 集団が道をあける */ clear?: boolean;
  /** 帰り方 */ home?: boolean;
  /** メインストーリーの結末 */ end?: boolean;
  /** 店の売り場を開く */ store?: StoreId;
  /** 取り立てへの返事 */ debt?: 'pay' | 'wait';
}
/** 会話の中から見えるものと、起こせること */
export interface Ctx {
  life: Life;
  evening: boolean;
  after: After;
  /** 戦える体力がある */ fit: boolean;
  heal(v: number): void;
  spirit(v: number): void;
}
export interface NpcDef {
  id: string;
  stage: Theme;
  name: string;
  x: number;
  z: number;
  dir: number;
  pose?: string;
  model: () => CharModel;
  /** 殴ったときの敵の種類。boss があれば幹部戦になる */
  foe: EnemyId;
  boss?: BossId;
  /** 一緒にいる集団。1人を怒らせると全員が向かってくる */ party?: string;
  when?: (l: Life, evening: boolean) => boolean;
  /** 日によって変わる立ち位置 [x, z, 向き] */ at?: (l: Life, evening: boolean) => [number, number, number];
  talk: (c: Ctx) => Talk;
}
/** 近づくとボタンで使える場所 */
export interface SpotDef {
  id: 'seat' | 'meet';
  stage: Theme;
  x: number;
  z: number;
  label: string;
}
