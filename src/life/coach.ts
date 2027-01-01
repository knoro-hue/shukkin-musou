import { NODES, TRAITS } from '../config/crystal';
import { rankPrice, SHARDS, type ShardId } from '../config/arms';
import { CATS } from '../config/cats';
import { WEAPONS } from '../config/weapons';
import { GACHA } from '../config/gacha';
import { armState } from './arms';
import { isNext } from './crystal';
import { weekOf, yen, type Life } from './life';

/**
 * 週の始めに、もちゃが新しい遊びを1つずつ案内する。
 * 2週目：福引 → 武器の強化 → 洋装店で防具を買う。3週目：結晶盤が開く。
 * 案内のたびに、その場で1回試せるだけの元手を渡す
 */
export type LessonId = 'gacha' | 'forge' | 'wear' | 'board';
export const COACH: LessonId[][] = [['gacha', 'forge', 'wear'], ['board']];
/** 服を1着買うための元手 */
const DRESS = 15_000;

/** いま受けられる案内の段。無ければ -1 */
export const coachOf = (l: Life) => (l.coached < COACH.length && weekOf(l.day) >= l.coached + 2 ? l.coached : -1);
/** 結晶盤は、3週目の案内から使える */
export const boardOpen = (l: Life) => l.coached >= COACH.length;
/** 案内ができる前の保存。過ぎた週の分は、済ませたものとする */
export const reviveCoach = (l: Life, old: { coached?: unknown; day?: number; plus?: boolean }) => {
  l.coached =
    typeof old.coached === 'number'
      ? Math.max(0, Math.min(COACH.length, Math.floor(old.coached)))
      : old.plus || weekOf(l.day) > 3
        ? COACH.length
        : weekOf(l.day) > 2
          ? 1
          : 0;
};
/** 元手を渡して、話す言葉を返す */
export function prepare(l: Life, id: LessonId): string[] {
  const give = (n: number) => {
    l.money += n;
    // もらった分は、その日の稼ぎに数えない
    l.start = { ...l.start, money: l.start.money + n };
  };
  if (id === 'gacha') {
    l.gems += GACHA.ten;
    return [
      '2週目だにゃ。そろそろ、手ぶらで喧嘩するのは卒業するにゃ。',
      `オレのへそくり、ジェム${GACHA.ten.toLocaleString('ja-JP')}個をやるにゃ。武器は「福引」でしか手に入らないにゃ。`,
      '「10回まわす」を押すにゃ。★4以上の武器が、必ず1つは出るにゃ！',
    ];
  }
  if (id === 'forge') {
    const s = armState(l, l.gear),
      cost = rankPrice(s.rank).money ?? 0;
    give(cost);
    return [
      `次は、武器を鍛えるにゃ。いま持ってるのは「${WEAPONS[l.gear].name}」だにゃ。`,
      `鍛冶代の${yen(cost)}は、オレが出すにゃ。「ランクを上げる」を押すにゃ。`,
      'ランクが上がると、攻撃力が上がって、新しい技も覚えるにゃ。右の「武器」から、いつでもできるにゃ。',
    ];
  }
  if (id === 'wear') {
    give(DRESS);
    return [
      '着いたにゃ。ここは洋装店。服は、ただの飾りじゃないにゃ。体力も、威力も、会心も上がる防具だにゃ！',
      `${yen(DRESS)}やるから、好きなのを1着買うにゃ。棚を開いて、服を押すと試着できるにゃ。`,
      '上着、パンツ、靴、指輪……別々に着けられて、効き目は全部足し算だにゃ。',
    ];
  }
  const q = NODES.find((o) => isNext(l, o));
  if (q) {
    give(q.price.money ?? 0);
    for (const k of Object.keys(SHARDS) as ShardId[]) l.shards[k] = (l.shards[k] ?? 0) + (q.price[k] ?? 0);
  }
  return [
    '3週目だにゃ。喧嘩で拾ったカケラ、たまってるにゃ？ ……その使い道を、教える時が来たにゃ。',
    `「結晶盤」が目を覚ましたにゃ！ お金とカケラで結晶を灯すと、${TRAITS.str.name}や${TRAITS.vit.name}が、ずっと上がるにゃ。`,
    '最初の1つ分は、渡しておいたにゃ。「灯す」を押すにゃ。内側から順に、外へ伸ばしていくにゃ。',
    '外の輪は、メインストーリーを1章終えるごとに開くにゃ。さあ、覚醒の時だにゃ！',
  ];
}
export const COACH_NAME = CATS.kinako.name;
/** 案内を終えたときの一言 */
export const DONE = [
  'よし、これで見違えたにゃ！ 会社へ行くにゃ。',
  'いい光だにゃ。これからは、右の「結晶盤」で、いつでも灯せるにゃ。',
];
