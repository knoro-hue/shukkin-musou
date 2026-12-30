import { FATIGUE, type Relief, type Toil } from '../config/fatigue';
import type { Life } from './life';

const put = (l: Life, v: number) => (l.tired = Math.max(0, Math.min(FATIGUE.max, Math.round(v))));
/** 疲れをためる */
export const tire = (l: Life, k: Toil) => put(l, l.tired + FATIGUE.add[k]);
/** 疲れを取る。決まった休み方か、減る量で渡す */
export const relax = (l: Life, k: Relief | number) => put(l, l.tired - (typeof k === 'number' ? k : FATIGUE.rest[k]));
/** 能力が落ちる割合（0〜worst）。決まった値を超えた分だけ、少しずつ効く */
export const wearyOf = (l: Life) =>
  (Math.max(0, l.tired - FATIGUE.free) / (FATIGUE.max - FATIGUE.free)) * FATIGUE.worst;
export const tiredName = (l: Life) => FATIGUE.stages.find(([n]) => l.tired >= n)![1];
/** 画面に出す一言。能力が落ちていれば、その割合も */
export function tiredText(l: Life): string {
  const n = Math.round(wearyOf(l) * 100);
  return `疲労 ${l.tired}%（${n ? `${tiredName(l)}・能力-${n}%` : tiredName(l)}）`;
}
/** 古い保存に無ければ0から */
export const reviveTired = (l: Life) => put(l, Number(l.tired) || 0);
