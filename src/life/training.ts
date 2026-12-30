import { PATH_IDS, TRAITS, type PathId } from '../config/crystal';
import { DRILLS, TRAIN } from '../config/training';
import { traitsOf } from './crystal';
import { isHoliday, type Life } from './life';

export const freshBody = (): Record<PathId, number> => ({ str: 0, dex: 0, vit: 0, int: 0, luck: 0 });
/** この帰宅で、あと何回鍛えられるか */
export const actsLeft = (l: Life) => Math.max(0, (isHoliday(l.day) ? TRAIN.holiday : TRAIN.nights) - l.acts);
/** 大成功でないときに上がる量 */
export const gainOf = (l: Life, k: PathId) =>
  Math.min(TRAIN.max - l.body[k], TRAIN.gain.find(([top]) => l.body[k] < top)![1]);
/** 鍛える。上がった量と、大成功か。もう鍛えられなければ null */
export function drill(l: Life, k: PathId, r: () => number = Math.random): { n: number; great: boolean } | null {
  if (!actsLeft(l) || l.body[k] >= TRAIN.max) return null;
  const great = r() < TRAIN.great + traitsOf(l).luck * TRAIN.luck,
    n = Math.min(TRAIN.max - l.body[k], gainOf(l, k) * (great ? 2 : 1));
  l.body[k] += n;
  l.acts++;
  l.log.push({ label: `${DRILLS[k].name}　${TRAITS[k].name}+${n}`, pay: 0, rating: 0 });
  return { n, great };
}
/** 眠る。決まった回数を全部こなしていれば、体力も少し上がる。上がった量を返す */
export function sleepWell(l: Life): number {
  if (actsLeft(l) || l.body.vit >= TRAIN.max) return 0;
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
  for (const k of ['skill', 'trained', 'rest', 'xp', 'gym']) delete (l as unknown as Record<string, unknown>)[k];
}
