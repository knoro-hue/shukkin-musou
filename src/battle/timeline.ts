import { phaseOf, type Phase5 } from '../config/swings';

/** 技の光・残像・弾・カットインの種類 */
export type Vfx = 'cutin' | 'omen' | 'ghost' | 'trail' | 'slash' | 'shot';
export const ORDER: Phase5[] = ['ANTICIPATION', 'STRIKE', 'IMPACT', 'FOLLOW_THROUGH', 'RECOVERY'];
/**
 * それぞれを出してよい段階。ここに無い段階では、呼ばれても出さない。
 * 溜めの間に斬撃が出る、構え直しの間に弾が出る、といったことは、ここで止まる
 */
export const WINDOWS: Record<Vfx, readonly Phase5[]> = {
  cutin: ['ANTICIPATION'],
  omen: ['ANTICIPATION', 'STRIKE'],
  ghost: ['ANTICIPATION', 'STRIKE', 'IMPACT', 'FOLLOW_THROUGH', 'RECOVERY'],
  trail: ['STRIKE', 'IMPACT'],
  slash: ['IMPACT', 'FOLLOW_THROUGH'],
  shot: ['STRIKE', 'IMPACT', 'FOLLOW_THROUGH'],
};
export type Cues = Partial<Record<Phase5, () => void>>;

/**
 * 技の進み具合を決める、ただ1つの時計。体の動き・軌跡・光・当たりは、全てここの段階を見る。
 *   step：台本が、姿勢を決めるときに進める。段階に入った合図は、ここでは溜めるだけ
 *   emit：骨が動いた後に呼ぶ。溜めた合図を順に出す。光は、必ずその姿勢の刃先や手のひらから出る
 */
export class Timeline {
  phase: Phase5 | null = null;
  /** 当たる瞬間を 0 とした秒 */ t = 0;
  /** 段階の外で呼ばれて、出さなかった光の数。0 のままなら正しい */ stray = 0;
  private cues: Cues = {};
  private due: (() => void)[] = [];
  /** 新しい1撃。前の1撃の合図は残さない */
  begin(cues: Cues = {}) {
    this.phase = null;
    this.cues = cues;
    this.due = [];
  }
  /** 時刻を進める。1コマで段階をまたいでも、合図は1つも抜かさず順に出す */
  step(t: number, whip: number, tail: number): Phase5 {
    const now = phaseOf(t, whip, tail),
      from = this.phase ? ORDER.indexOf(this.phase) : -1,
      to = ORDER.indexOf(now);
    // 時刻が戻ったら、次の1撃が始まったとみなす
    for (let i = to < from ? to : from + 1; i <= to; i++) {
      const run = this.cues[ORDER[i]];
      if (run) this.due.push(run);
    }
    this.t = t;
    return (this.phase = now);
  }
  emit() {
    if (!this.due.length) return;
    const L = this.due;
    this.due = [];
    for (const run of L) run();
  }
  /** いま、その種類を出してよいか */
  open(v: Vfx): boolean {
    if (this.phase && WINDOWS[v].includes(this.phase)) return true;
    this.stray++;
    return false;
  }
  end() {
    this.phase = null;
    this.cues = {};
    this.due = [];
  }
}
