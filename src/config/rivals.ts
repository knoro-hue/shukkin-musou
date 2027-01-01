/** 会社の強敵。役職が上ほど強く、リーダーの5人は本筋で戦う順に強くなる（名前は姓だけを借りた架空の人物）。幹部戦になる3人の体力は bosses.ts */
export interface RivalDef {
  /** 登場人物の id */ id: string;
  name: string;
  post: string;
  hp?: number;
  /** 攻撃の威力（倍率） */ power: number;
  speed: number;
  /** 強敵の格。体勢の崩れにくさに足す（ひるまなくはならない） */ poise: number;
}
/** メインストーリーの敵。どちらも架空の人物 */
export const VILLAINS: RivalDef[] = [
  { id: 'hiruma', name: '蛭間', post: '社長', hp: 530, power: 1, speed: 1.05, poise: 2 },
  { id: 'hiruma2', name: '蛭間', post: '社長', hp: 860, power: 1, speed: 1.15, poise: 3 },
  { id: 'mido', name: '御堂', post: 'バイスプレジデント', hp: 1400, power: 1, speed: 1.2, poise: 5 },
];
export const RIVALS: RivalDef[] = [
  { id: 'president', name: '永井', post: 'プレジデント', hp: 1370, power: 1.1, speed: 1.2, poise: 5 },
  { id: 'M', name: '松浦', post: 'エグゼクティブ・オフィサー', power: 1, speed: 1, poise: 0 },
  { id: 'C', name: '尾崎', post: 'エグゼクティブ・オフィサー', power: 1, speed: 1, poise: 0 },
  { id: 'G', name: '佐久間', post: 'エグゼクティブ・オフィサー', power: 1, speed: 1, poise: 0 },
  { id: 'kawabe', name: '喜田村', post: 'リーダー', hp: 640, power: 1.3, speed: 1.12, poise: 3 },
  { id: 'noguchi', name: '飯打', post: 'リーダー', hp: 720, power: 1.3, speed: 1.2, poise: 3 },
  { id: 'iiboshi', name: '飯星', post: 'リーダー', hp: 750, power: 1.12, speed: 1.12, poise: 3 },
  { id: 'nagashima', name: '長島', post: 'リーダー', hp: 790, power: 1.3, speed: 1.25, poise: 3 },
  { id: 'morishita', name: '前島', post: 'リーダー', hp: 880, power: 1.35, speed: 1.25, poise: 4 },
];
/** ジョーカー。2人いて、夜ごとにどちらか1人が出る。4週に一度は必ず、それ以外の夜もまれに、帰り道で待っている */
export const JOKER = {
  id: 'joker',
  names: ['ジョーカー 西尾', 'ジョーカー 小山'],
  hp: 2100,
  power: 0.45,
  radius: 0.46,
  chance: 0.25,
  lines: ['切り札は、最後まで見せないものだよ', '運がいいね。今日は、まだ立っている', '次の一枚で、終わりにしよう'],
  leave: '……ババを引いたのは、私か',
};
