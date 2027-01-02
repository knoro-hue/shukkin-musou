import { reviveTired } from './fatigue';
import { WEAPONS } from '../config/weapons';
import { elementOf, type ElementId } from '../config/elements';
import { BILLS, DEBT, WORK_UP } from '../config/grow';
import { START, type PathId } from '../config/crystal';
import { freshBody, reviveBody } from './training';
import { freshCloset, type Closet } from '../config/wear';
import { reviveCloset } from './closet';
import { HEROES, OUTFITS, type HeroId, type OutfitId } from '../config/heroes';
import type { GearId } from '../config/weapons';
import type { ShardId } from '../config/arms';
import { reviveArms, type ArmState } from './arms';
import { reviveBag, type Bag } from './items';
import { STARTER_BAG } from '../config/items';
import { reviveBoard } from './crystal';
import { CAT_IDS, type CatId } from '../config/cats';
import { freshCat, growCat, myCat, reviveCats, type CatState } from './cats';
import { reviveCoach } from './coach';
import { freshSaga, reviveSaga, type Saga } from '../story/saga';
import { BONUS } from '../config/battle';
import { GEAR_IDS } from '../config/arms';
import { catComfort, freshOwned, freshRoom, reviveRoom, type Owned, type Room } from './room';
import { DELTA, FOCUS, LIFE, TITLES, type Outcome } from '../config/life';

/** その日のどこまで進んだか */
type Phase = 'commute' | 'arrive' | 'desk' | 'job' | 'leave' | 'home';
export interface LogRow {
  label: string;
  pay: number;
  rating: number;
}
export interface Life {
  /** 初戦の手ほどきを済ませた */ taught: boolean;
  /** 初戦で傷を負い、まだ薬局で薬を買っていない。済むまで会社へは行けない */ hurt?: boolean;
  /** 週の始めの案内を、いくつ済ませたか（coach.ts） */ coached: number;
  day: number;
  seed: number;
  phase: Phase;
  pay: number;
  money: number;
  rating: number;
  /** 今日の何件目の仕事か（0〜3） */
  slot: number;
  /** 進行中の仕事 */
  job: string | null;
  /** 残業を頼みに来て、まだ返事を待っている上司 */
  ask: string | null;
  /** 今日殴られて早退した社員 */
  absent: string[];
  log: LogRow[];
  start: { pay: number; rating: number; money: number };
  /** ジョーカーに勝った回数 */ jokers?: number;
  sum: {
    jobs: number;
    great: number;
    fail: number;
    refuse: number;
    punch: number;
    mate: number;
    street: number;
    late: number;
    overtime: number;
    earned: number;
  };
  /** 自宅で鍛えた能力（0〜100）と、この帰宅で鍛えた回数 */
  body: Record<PathId, number>;
  acts: number;
  /** 疲労度（0〜100） */ tired: number;
  /** シャワーを浴びた日、手料理を食べた日 */ washed: number;
  ate: number;
  /** テレビを見た日、猫とゴロゴロした日 */ watched: number;
  lazed: number;
  /** 「はじめから」で決めた名前 */ name?: string;
  /** 選んだ主人公、持っている武器、最後に使った武器 */
  hero: HeroId;
  outfit: OutfitId;
  /** 持っている服と、部位ごとに重ねている服 */ closet: Closet;
  /** 持っている武器の属性 */ element: ElementId;
  owned: GearId[];
  gear: GearId;
  /** 武器の育ち具合、集めたカケラ、強敵を倒した回数 */
  arms: Partial<Record<GearId, ArmState>>;
  shards: Partial<Record<ShardId, number>>;
  felled: Partial<Record<string, number>>;
  /** 結晶盤の、灯した結晶 */ web: string[];
  /** 盤の作り替えで返した分を、まだ知らせていない */ rebuilt?: boolean;
  /** 持っている道具 */ bag: Bag;
  /** 迎えた猫、連れて行く猫、最後に食べた日・なでた日・身代わりになった日 */
  cats: Partial<Record<CatId, CatState>>;
  cat: CatId;
  fed: number;
  patted: number;
  /** 猫にブラッシングをした日 */ brushed: number;
  saved: number;
  /** 置いた家具と、持っている家具 */
  room: Room;
  furniture: Owned;
  /** 武器を1系統1つにまとめる前の、武器とジェムの控え */ relic?: { arms: unknown; gems: number };
  /** まとめたことを、まだ知らせていない */ merged?: boolean;
  /** メインストーリーの進み具合 */ saga: Saga;
  /** まだ払っていない急な出費、借金、次に取り立てが来る日、追い払った回数 */
  bill: { label: string; text: string; cost: number } | null;
  debt: number;
  dueDay: number;
  repelled: number;
  /** テストモードで選んだ、敵のレベル */ foeLv?: number;
  /** 強くてニューゲーム（plus.ts） */ plus?: boolean;
}
export const newLife = (
  seed = Math.floor(Math.random() * 1e9),
  hero: HeroId = 'shino',
  weapon: GearId = HEROES[hero].weapon,
  outfit: OutfitId = 'suit',
  element: ElementId = elementOf(WEAPONS[weapon].style),
): Life => {
  const l: Life = {
    taught: false,
    coached: 0,
    day: 1,
    seed,
    phase: 'commute',
    pay: LIFE.startPay,
    money: LIFE.startMoney,
    rating: LIFE.startRating,
    slot: 0,
    job: null,
    ask: null,
    absent: [],
    log: [],
    start: { pay: LIFE.startPay, rating: LIFE.startRating, money: LIFE.startMoney },
    sum: { jobs: 0, great: 0, fail: 0, refuse: 0, punch: 0, mate: 0, street: 0, late: 0, overtime: 0, earned: 0 },
    body: freshBody(),
    acts: 0,
    tired: 0,
    washed: 0,
    ate: 0,
    watched: 0,
    lazed: 0,
    hero,
    outfit,
    closet: freshCloset(),
    element,
    owned: [...GEAR_IDS],
    gear: weapon,
    arms: {},
    shards: {},
    felled: {},
    web: [...START],
    bag: { ...STARTER_BAG },
    cats: { [CAT_IDS[0]]: freshCat() },
    cat: CAT_IDS[0],
    fed: 0,
    patted: 0,
    brushed: 0,
    saved: 0,
    room: freshRoom(),
    furniture: freshOwned(),
    saga: freshSaga(),
    bill: null,
    debt: 0,
    dueDay: 0,
    repelled: 0,
  };
  return l;
};

/** 福引のジェム1つを、いくらで引き取るか */
export const GEM_YEN = 50;
/** 保存した一日を読み込む。古い保存に無い項目は補う */
export function reviveLife(old: Partial<Life>): Life {
  const hero = old.hero && old.hero in HEROES ? old.hero : 'shino',
    l = { ...newLife(1, hero), ...old, hero };
  // 手ほどきができる前の保存は、済ませたものとする
  l.taught = old.taught ?? true;
  reviveCoach(l, old);
  l.owned = [...(old.owned ?? [])];
  l.arms = { ...old.arms };
  l.shards = { ...old.shards };
  // 福引があった頃の保存。元の武器とジェムは控えを残し、ジェムはお金に替える
  const was = old as { gems?: number; craft?: number; pity?: number };
  if (was.gems !== undefined) {
    const gems = Math.max(0, Math.floor(Number(was.gems)) || 0);
    l.relic = { arms: JSON.parse(JSON.stringify(old.arms ?? {})), gems };
    l.merged = true;
    if (!l.plus) l.money += gems * GEM_YEN;
    for (const k of ['gems', 'craft', 'pity']) delete (l as unknown as Record<string, unknown>)[k];
  }
  // 使っていた武器がなくなっていたら、主人公の最初の武器を渡す
  if (!(l.gear in WEAPONS)) l.gear = HEROES[hero].weapon;
  reviveArms(l);
  // 前の服装（夏服・パーカー・黒服）は、能力の近いものに替える
  l.outfit = ({ shirt: 'vest', hoodie: 'tweed', black: 'three' } as Record<string, OutfitId>)[l.outfit] ?? l.outfit;
  if (!(l.outfit in OUTFITS)) l.outfit = 'suit';
  l.closet = old.closet as Closet;
  reviveCloset(l);
  // 属性は、武器で決まる
  l.element = elementOf(WEAPONS[l.gear].style);
  l.bag = old.bag as Bag;
  reviveBody(l, old as never);
  reviveTired(l);
  reviveBoard(l, old as never);
  reviveBag(l);
  reviveCats(l);
  reviveRoom(l);
  reviveSaga(l);
  if (isHoliday(l.day) && l.phase !== 'home') {
    l.phase = 'home';
    l.slot = 0;
  }
  return l;
}

const MONTHS = [30, 31, 30, 31, 31, 30, 31, 30, 31, 31, 28, 31],
  WEEK = '月火水木金土日';
/** 4月1日（月）を1日目とした日付 */
export function dateOf(day: number) {
  let d = day - 1,
    i = 0;
  while (i < 11 && d >= MONTHS[i]) d -= MONTHS[i++];
  const month = ((i + 3) % 12) + 1;
  return {
    month,
    date: d + 1,
    week: WEEK[(day - 1) % 7],
    text: `${month}月${d + 1}日(${WEEK[(day - 1) % 7]})`,
    season: month <= 2 || month === 12 ? '冬' : month <= 5 ? '春' : month <= 8 ? '夏' : '秋',
  };
}
/** 何週目か。1から始まる */
export const weekOf = (day: number) => Math.floor((day - 1) / 7) + 1;
/** 1年の週の数 */
export const WEEKS = weekOf(LIFE.days);
/** 土日は会社が休み */
export const isHoliday = (day: number) => (day - 1) % 7 >= 5;
export const titleOf = (rating: number) => TITLES.find(([n]) => rating >= n)![1];
export const yen = (n: number, sign = false) =>
  `${n < 0 ? '−' : sign ? '+' : ''}${Math.abs(Math.round(n)).toLocaleString('ja-JP')}円`;
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** 日と番号から決まる乱数。読み込み直しても同じ仕事が来る */
export function roll(seed: number, day: number, salt: number): number {
  let h = (seed ^ Math.imul(day, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** 結果を給料と評価へ反映し、増減を返す */
export function apply(l: Life, kind: Outcome, r: () => number = Math.random): LogRow {
  const d = DELTA[kind],
    ease = 1 - (l.body.luck / 10) * WORK_UP.relief,
    soft = (v: number) => (v < 0 ? v * ease : v),
    at = ([a, b]: [number, number], step: number) => Math.round((a + (b - a) * r()) / step) * step,
    fine = l.outfit === 'suit' ? OUTFITS.suit.value : 0,
    raw = soft(at(d.pay, 100)),
    pay = Math.max(-l.pay, Math.round((raw * (raw < 0 ? 1 - fine : 1 + fine)) / 100) * 100),
    was = l.rating;
  l.pay += pay;
  l.rating = Math.max(0, Math.min(100, l.rating + Math.round(soft(at(d.rating, 1)))));
  const row = { label: d.label, pay, rating: l.rating - was };
  l.log.push(row);
  const s = l.sum;
  if (kind === 'great') {
    s.great++;
  }
  if (kind === 'great' || kind === 'ok') s.jobs++;
  if (kind === 'fail') s.fail++;
  if (kind === 'refuse' || kind === 'forgiven') s.refuse++;
  if (kind === 'punch' || kind === 'lucky' || kind === 'freed' || kind === 'payback') s.punch++;
  if (kind === 'mate') s.mate++;
  if (kind === 'late') s.late++;
  if (kind === 'overtime') s.overtime++;
  return row;
}
/** 下げられた評価と月給を取り消させ、さらに上乗せする */
export function overturn(l: Life, lost: LogRow): LogRow {
  const was = [l.pay, l.rating];
  l.pay += Math.max(0, -lost.pay);
  l.rating = Math.min(100, l.rating + Math.max(0, -lost.rating));
  const row = apply(l, 'payback');
  row.pay = l.pay - was[0];
  row.rating = l.rating - was[1];
  return row;
}
/** 残業代。月給から割り出した1時間分に、割り増しを掛ける */
export const overtimeYen = (l: Life) =>
  Math.round(
    ((l.pay / LIFE.payDays / LIFE.dayHours) * LIFE.overtimePay * ((LIFE.overtimeMin - LIFE.endMin) / 60)) / 10,
  ) * 10;
/** 1週間ぶんの給料を受け取る。その夜に急な出費が起こることもある */
export function payday(l: Life): number {
  const n = Math.round((l.pay / LIFE.payDays) * (LIFE.workDays / 100)) * 100;
  l.money += n;
  l.sum.earned += n;
  l.money += BONUS.weekly;
  l.log.push({ label: `週給 ${yen(n)}と手当${yen(BONUS.weekly)}を受け取った`, pay: 0, rating: 0 });
  if (l.debt > 0) l.debt = Math.ceil((l.debt * (1 + DEBT.interest)) / 100) * 100;
  if (l.day >= DEBT.from && l.day < LIFE.days && roll(l.seed, l.day, 60) < DEBT.rate) {
    const b = BILLS[Math.floor(roll(l.seed, l.day, 61) * BILLS.length)];
    l.bill = {
      label: b.label,
      text: b.text,
      cost: Math.round((b.cost[0] + (b.cost[1] - b.cost[0]) * roll(l.seed, l.day, 62)) / 1000) * 1000,
    };
  }
  return n;
}
/** 急な出費を払う。足りない分は借金になる */
export function settleBill(l: Life): number {
  const b = l.bill;
  if (!b) return 0;
  const cash = Math.min(l.money, b.cost),
    rest = b.cost - cash;
  l.money -= cash;
  l.bill = null;
  if (rest) {
    if (!l.debt) l.dueDay = l.day + 1;
    l.debt += rest;
  }
  l.log.push({ label: `${b.label} −${yen(b.cost)}`, pay: 0, rating: 0 });
  return rest;
}
/** 借金を返す。払えた額を返す */
export function repay(l: Life): number {
  const n = Math.min(l.money, l.debt);
  l.money -= n;
  l.debt -= n;
  return n;
}
/** 持っている武器に持ち替える */
export function equip(l: Life, id: GearId): boolean {
  if (!l.owned.includes(id)) return false;
  l.gear = id;
  return true;
}
/** 取り立て屋が来る日か */
export const dunning = (l: Life) => l.debt > 0 && l.day >= l.dueDay;
/** 次に進む日。土日は家で休んで過ぎ、翌週の月曜の朝になる */
export const nextOf = (day: number) => weekOf(day) * 7 + 1;
/** 次の出勤日の朝へ進む。1年が終わったら false */
export function nextDay(l: Life): boolean {
  if (l.day >= LIFE.days) return false;
  const day = nextOf(l.day);
  growCat(myCat(l), catComfort(l.room) * (day - l.day));
  l.day = day;
  l.phase = 'commute';
  l.slot = 0;
  l.job = l.ask = null;
  l.absent = [];
  l.log = [];
  l.acts = 0;
  l.start = { pay: l.pay, rating: l.rating, money: l.money };
  return true;
}
/** 1年の総合評価 */
export function yearRank(l: Life): { rank: string; comment: string } {
  const p =
      l.rating +
      Math.min(40, Math.max(-20, (l.pay - LIFE.startPay) / 10_000)) +
      Math.max(-20, Math.min(20, (l.money - l.debt) / 100_000)),
    rank = p >= 130 ? 'S' : p >= 100 ? 'A' : p >= 70 ? 'B' : p >= 40 ? 'C' : 'D';
  return {
    rank,
    comment: {
      S: '伝説の社員。来年の社内報の表紙です',
      A: '頼れる一年でした。昇給は検討中',
      B: 'よく働き、ほどほどに暴れた一年',
      C: 'クビにならなかったのが不思議です',
      D: '机が廊下に出ています',
    }[rank]!,
  };
}

/** 集中ゲージ。針は 0〜1 を往復する */
export class Focus {
  pos = 0;
  round = 0;
  score = 0;
  zone = 0.5;
  readonly good: number;
  last: 'perfect' | 'good' | 'miss' | null = null;
  private dir = 1;
  constructor(
    spirit: number,
    private r: () => number = Math.random,
    /** 知力（0〜100） */ wit = 0,
  ) {
    this.good = FOCUS.good + FOCUS.spirit * spirit + (WORK_UP.focus * wit) / 10;
    this.place();
  }
  private place() {
    this.zone = this.good / 2 + 0.06 + this.r() * (0.88 - this.good);
  }
  get done() {
    return this.round >= FOCUS.rounds;
  }
  update(dt: number) {
    if (this.done) return;
    this.pos += this.dir * FOCUS.speed[this.round] * dt;
    if (this.pos > 1) {
      this.pos = 2 - this.pos;
      this.dir = -1;
    }
    if (this.pos < 0) {
      this.pos = -this.pos;
      this.dir = 1;
    }
  }
  tap() {
    if (this.done) return this.last!;
    const d = Math.abs(this.pos - this.zone);
    this.last = d <= FOCUS.perfect / 2 ? 'perfect' : d <= this.good / 2 ? 'good' : 'miss';
    this.score += this.last === 'perfect' ? 2 : this.last === 'good' ? 1 : 0;
    this.round++;
    if (!this.done) this.place();
    return this.last;
  }
  get result(): 'great' | 'ok' | 'fail' {
    return this.score >= FOCUS.greatAt ? 'great' : this.score >= FOCUS.okAt ? 'ok' : 'fail';
  }
}
