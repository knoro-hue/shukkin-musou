import type { StyleId } from './moves';

/** ターン制の戦いの数値。時間は全て秒 */
/** 主人公の1撃：威力と体勢を崩す力の倍率 */
export const POWER = { dmg: 1.35, crush: 1.25 };
/** 連続技の後に追撃が続く確率。1回目、2回目、3回目。体勢が崩れた相手には必ず続く */
export const CHASE = [0.4, 0.6, 0.6];
/** 1撃ごと、守りの成功ごとなどにたまる、やる気 */
export const ZEAL = { hit: 3.4, dodge: 7, parry: 11, turn: 5, guard: 16, start: 25 };
export const GUARD = {
  /** 防御を選んでから次の番まで：受けるダメージの倍率 */ taken: 0.5,
  /** 回復する割合 */ heal: 0.06,
  /** 敵の威力の倍率 */ might: 1.2,
};
/** 自動でかわす・受け流す確率。base はふだん、guard は防御を選んでいる間に足す分、ward は竜鱗の構えで足す分 */
export const REACT = {
  dodge: { base: 0.2, guard: 0.2, ward: 0 },
  parry: { base: 0.12, guard: 0.38, ward: 0.3 },
  /** 攻撃が当たる何秒前に動き出すか */ lead: 0.14,
};
/** 体勢：満ちると1手番休み、その間のダメージが増える */
export const BREAK = { mob: 8, poise: 2.5, boss: 20, joker: 26, mul: 1.35, wait: 1.15 };
/** 炎は手番の始めに減り、氷は次の番が遅れる。どちらも続く手番の数 */
export const AILMENT = { burn: 2, chill: 2, slow: 1.45, root: 0.45 };
/** 相手が多いほど、1人あたりの番は減る */
export const CROWD = [1, 0.78, 0.66, 0.58, 0.52];
/** 次の番までの待ち。攻撃を1とする */
export const WEIGHT = { attack: 1, tech: 1.1, magic: 0.95, special: 1.25, guard: 0.7 };
/** 切り返しの威力 */
export const COUNTER = { dmg: 26, crush: 3 };
/** 武器ごとの、相手との間合い */
export const GAP: Record<StyleId, number> = {
  fists: 0.72,
  legs: 0.92,
  umbrella: 1.5,
  rulers: 1,
  harisen: 1.3,
  hammer: 1.2,
  stapler: 5.2,
  cards: 5,
  psy: 5.2,
};
/** 走り込み、元の位置へ戻る時間 */
export const STEP = { dash: { base: 0.2, perM: 0.05, max: 0.62 }, back: 0.5, foe: 0.32, think: 0.28 };
/** 主人公の立ち位置 */
export const HOME = { x: 0, z: 3.4 };

/** 大技の見せ方。溜めて止まり、一気に振り抜き、決めの形で残る */
export const GRAND = {
  /** 技の名乗り（秒） */ pose: 0.46,
  /** 振りかぶって止まる長さ。技の締め、攻撃の締め、離れて撃つ技 */ hold: { tech: 0.34, chain: 0.2, far: 0.24 },
  /** 跳び上がる高さ。重い技ほど高い */ jump: { base: 0.7, perCrush: 0.1, max: 1.5 },
  /** 突きの前に身を引く距離 */ recoil: 0.7,
  /** 振り抜いた形で残る長さ */ keep: { tech: 0.36, chain: 0.2 },
};
