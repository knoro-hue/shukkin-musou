import type { GearId } from './weapons';

/** 給料の使い道。能力は1晩に1つだけ伸ばせる */
export type SkillId = 'work' | 'talk' | 'power' | 'tough';
export const SKILL_MAX = 10;
export const SKILLS: Record<SkillId, { name: string; lesson: string; effect: string; done: string }> = {
  work: { name: '仕事力', lesson: '資格の勉強', effect: '集中ゲージの光る帯が広がる', done: '参考書を1冊、読み切った' },
  talk: {
    name: '交渉力',
    lesson: '話し方講座',
    effect: '減給と評価ダウンが軽くなる',
    done: '謝罪の声が、いい声になった',
  },
  power: { name: '腕力', lesson: '格闘ジム', effect: '攻撃の威力が上がる', done: 'サンドバッグに上司の顔を描いた' },
  tough: { name: '体力', lesson: '走り込み', effect: '最大体力が増える', done: '終電3本分、走った' },
};
/** 1段階ごとの伸び。talk は減少の軽減率と、断っても許される確率 */
export const SKILL_UP = { focus: 0.014, relief: 0.045, luck: 0.03, power: 0.08, hp: 10 };
/** 次の段階の料金 */
export const lessonFee = (lv: number) => Math.round((6_000 * (1 + lv * 0.9)) / 100) * 100;

/** 自分の武器は壊れない。最初の武器は主人公ごとに違い、ほかは給料で買い足す */
export const SHOP: { id: GearId; price: number }[] = [
  { id: 'fists', price: 0 },
  { id: 'rulers', price: 36_000 },
  { id: 'harisen', price: 48_000 },
  { id: 'psy', price: 60_000 },
  { id: 'stapler', price: 72_000 },
];

/** なくした武器と、その買値。古い保存で持っていれば、鍛えた分も合わせて返す */
export const RETIRED_GEAR: Record<string, number> = {
  legs: 18_000,
  cards: 24_000,
  bow: 54_000,
  umbrella: 12_000,
  hammer: 98_000,
};

export const DEBT = {
  /** 急な出費が起こる確率（1週）と、起こらない最初の日数 */
  rate: 0.45,
  from: 8,
  /** 借金の利息（1週）、待ってもらうときの上乗せ、会社へ電話される評価 */
  interest: 0.08,
  delayFee: 0.1,
  /** 次に来るまでの日数：待ってもらった・追い払った */
  waitDays: 7,
  beatDays: 14,
  /** 追い払うたびに連れてくる子分の上限と、体力の伸び */
  helpers: 3,
  tougher: 0.15,
};
export const BILLS: { label: string; text: string; cost: [number, number] }[] = [
  { label: 'エアコンの故障', text: '部屋のエアコンが、最後の冷気を吐いて止まった。', cost: [40_000, 90_000] },
  { label: '友人の結婚式', text: 'ご祝儀と二次会。めでたい。財布以外は。', cost: [30_000, 50_000] },
  { label: '歯の治療', text: '詰め物が取れた。会議で歯を食いしばりすぎた。', cost: [15_000, 60_000] },
  { label: 'スマホの画面割れ', text: '上司からの着信に驚いて、落とした。', cost: [20_000, 45_000] },
  { label: '水漏れの修理', text: '下の階の住人が、濡れた靴下で立っている。', cost: [50_000, 120_000] },
  { label: 'スーツの新調', text: '膝が抜けた。昨日の戦いのせいだと思う。', cost: [25_000, 50_000] },
  { label: '壊した備品の弁償', text: '総務から請求書が届いた。心当たりはある。', cost: [30_000, 100_000] },
  { label: '家賃の更新料', text: '2年に一度の、理由がよく分からない出費。', cost: [60_000, 90_000] },
];
