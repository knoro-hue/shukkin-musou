import type { CastKey, CastLine } from '../config/esper';

/**
 * 術の進行役。時間割（config/esper.ts）に沿って、決まった時刻の合図を1度ずつ、順に出す。
 * 1コマが長くても合図は抜けない。何をするかは、合図を受け取る側が決める
 */
export class EsperCastController {
  /** いまの姿勢 */ pose: NonNullable<CastKey['pose']> = 'chant';
  private next = 0;
  constructor(
    readonly line: CastLine,
    private cue: (key: CastKey) => void,
  ) {}
  /** t は詠唱を始めてからの秒数 */
  update(t: number) {
    for (let q; (q = this.line.keys[this.next]) && q.at <= t;) {
      this.next++;
      this.pose = q.pose ?? this.pose;
      this.cue(q);
    }
  }
}
