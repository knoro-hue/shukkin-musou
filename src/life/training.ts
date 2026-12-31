import { myCat } from './cats';
import { relax, tire } from './fatigue';
import { PATH_IDS, TRAITS, type PathId } from '../config/crystal';
import { JOB_GAIN, JOB_GROW, type Outcome } from '../config/life';
import { DRILLS, TRAIN } from '../config/training';
import { isHoliday, type Life } from './life';

export const freshBody = (): Record<PathId, number> => ({ str: 0, dex: 0, vit: 0, int: 0, luck: 0 });
/** 今日、あと何回鍛えられるか。鍛えるのは休日だけ */
export const actsLeft = (l: Life) => Math.max(0, (isHoliday(l.day) ? TRAIN.holiday : 0) - l.acts);
/** 1回の鍛錬で上がる量。運には左右されない。シャワーを浴びた晩は、少し多い */
export const gainOf = (l: Life, k: PathId) =>
  Math.min(
    TRAIN.max - l.body[k],
    TRAIN.gain.find(([top]) => l.body[k] < top)![1] + (l.washed === l.day ? TRAIN.shower.gain : 0),
  );
/** シャワーを浴びる。その晩の鍛錬は、1回ごとに多く上がる。できなければ false */
export function wash(l: Life): boolean {
  if (l.washed === l.day || !restsLeft(l)) return false;
  l.washed = l.day;
  relax(l, 'shower');
  l.log.push({ label: 'シャワーを浴びた', pay: 0, rating: 0 });
  return true;
}
/** 料理して食べる。できたら空文字 */
export function cook(l: Life): string {
  if (l.ate === l.day) return '今日はもう食べた';
  if (!restsLeft(l)) return FULL;
  if (l.money < TRAIN.meal.yen) return 'お金が足りない';
  l.money -= TRAIN.meal.yen;
  l.ate = l.day;
  relax(l, 'meal');
  l.log.push({ label: '手料理を食べた', pay: 0, rating: 0 });
  return '';
}
/** テレビを見る。1日1回。できなければ false */
export function watch(l: Life): boolean {
  if (l.watched === l.day || !restsLeft(l)) return false;
  l.watched = l.day;
  relax(l, 'tv');
  l.log.push({ label: 'テレビを見た', pay: 0, rating: 0 });
  return true;
}
/** 猫とゴロゴロする。1日1回。疲れが取れて、なつき度も上がる */
export function cuddle(l: Life): boolean {
  if (l.lazed === l.day || !restsLeft(l)) return false;
  l.lazed = l.day;
  relax(l, 'cuddle');
  const s = myCat(l);
  s.bond = Math.min(100, s.bond + TRAIN.cuddle.bond);
  l.log.push({ label: '猫とゴロゴロした', pay: 0, rating: 0 });
  return true;
}
/** 今日まだできるリフレッシュの数 */
export const restsLeft = (l: Life) =>
  Math.max(0, TRAIN.rests - [l.washed, l.ate, l.watched, l.lazed].filter((d) => d === l.day).length);
/** 回数を使い切ったときの断り */ export const FULL = '今日はもう、のんびりした。また明日';
/** 鍛える。上がった量を返す。もう鍛えられなければ 0 */
export function drill(l: Life, k: PathId): number {
  if (!actsLeft(l) || l.body[k] >= TRAIN.max) return 0;
  const n = gainOf(l, k);
  l.body[k] += n;
  l.acts++;
  tire(l, 'drill');
  l.log.push({ label: `${DRILLS[k].name}　${TRAITS[k].name}+${n}`, pay: 0, rating: 0 });
  return n;
}
/** 仕事がうまくいった分だけ、その仕事に合う能力が上がる。上がった能力と量。上がらなければ null */
export function learn(l: Life, kind: keyof typeof JOB_GROW, r: Outcome): { k: PathId; n: number } | null {
  const k = JOB_GROW[kind],
    n = Math.min(TRAIN.max - l.body[k], JOB_GAIN[r] ?? 0);
  if (n <= 0) return null;
  l.body[k] += n;
  l.log.push({ label: `仕事で成長　${TRAITS[k].name}+${n}`, pay: 0, rating: 0 });
  return { k, n };
}
/** 眠る。疲れが取れる。休日に、決まった回数を全部こなしていれば、体力も少し上がる。上がった量を返す */
export function sleepWell(l: Life): number {
  relax(l, 'sleep');
  if (!isHoliday(l.day) || actsLeft(l) || l.body.vit >= TRAIN.max) return 0;
  l.body.vit += TRAIN.sleepVit;
  return TRAIN.sleepVit;
}
/** 仕事力・交渉力・腕力・体力だった頃の段階（0〜10）を、いまの能力値へ移す */
export function reviveBody(l: Life, old: { body?: Partial<Record<PathId, number>>; skill?: Record<string, number> }) {
  const { skill } = old,
    was: Partial<Record<PathId, number>> =
      old.body ??
      (skill ? { str: skill.power * 10, vit: skill.tough * 10, int: skill.work * 10, luck: skill.talk * 10 } : {});
  l.body = freshBody();
  for (const k of PATH_IDS) l.body[k] = Math.max(0, Math.min(TRAIN.max, Math.floor(Number(was[k])) || 0));
  l.acts = Math.max(0, Math.floor(Number(l.acts)) || 0);
  l.washed = Math.floor(Number(l.washed)) || 0;
  l.ate = Math.floor(Number(l.ate)) || 0;
  l.watched = Math.floor(Number(l.watched)) || 0;
  l.lazed = Math.floor(Number(l.lazed)) || 0;
  for (const k of ['skill', 'trained', 'rest', 'xp', 'gym']) delete (l as unknown as Record<string, unknown>)[k];
}
