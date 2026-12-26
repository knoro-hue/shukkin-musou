import { JUDGE } from '../config/turns';

export type Grade = 'perfect' | 'good' | 'miss';
export type CueKind = 'hit' | 'guard';
/** ボタンの種類。攻撃の間はどれでも同じ */
export type Press = 'tap' | 'dodge' | 'parry';
/** 押し時の1つ。at は戦いの時計で、輪がぴったり重なる瞬間 */
export interface Cue {
  at: number;
  kind: CueKind;
  /** 判定の幅の倍率 */ wide: number;
  grade: Grade | null;
  press: Press;
  /** 押したずれ（秒）。早ければ負 */ off: number;
  /** もう押しても遅い */ over: boolean;
}

/** 押したずれを判定にする */
export function gradeOf(off: number, kind: CueKind, press: Press, wide = 1): Grade {
  const w = kind === 'hit' ? JUDGE : press === 'parry' ? JUDGE.parry : JUDGE.dodge,
    d = Math.abs(off);
  // コマの長さの分だけ、端数で損をしないようにする
  return d <= w.perfect * (kind === 'hit' ? 1 : wide) + 0.001
    ? 'perfect'
    : d <= w.good * wide + 0.001
      ? 'good'
      : 'miss';
}

/**
 * タイミングの判定。押した時刻は画面のコマではなく、触れた瞬間の時刻で比べるので、
 * コマ落ちしても結果が変わらない
 */
export class Judge {
  cues: Cue[] = [];
  add(at: number, kind: CueKind, wide = 1): Cue {
    const c: Cue = { at, kind, wide, grade: null, press: 'tap', off: 0, over: false };
    this.cues.push(c);
    return c;
  }
  /** 1回の押しは、いちばん近い輪1つだけに効く。どの輪にも遠ければ null（空押しは数えない） */
  press(at: number, press: Press): Cue | null {
    const c = this.cues.filter((q) => !q.grade && !q.over && q.at - at < JUDGE.early).sort((a, b) => a.at - b.at)[0];
    if (!c) return null;
    c.press = press;
    c.off = at - c.at;
    c.grade = gradeOf(c.off, c.kind, press, c.wide);
    return c;
  }
  /** 遅れて押せる時間が過ぎた輪を閉じる */
  update(now: number) {
    for (const c of this.cues) if (!c.over && now > c.at + late(c)) c.over = true;
    this.cues = this.cues.filter((c) => now < c.at + 0.6);
  }
  clear() {
    this.cues = [];
  }
}
/** 重なった後、押しを待つ時間 */
export const late = (c: Cue) => (c.kind === 'hit' ? JUDGE.good * c.wide : 0.06);
