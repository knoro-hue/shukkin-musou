/** 会社の強敵。上にいるほど強い（名前は姓だけを借りた架空の人物）。幹部戦になる3人の体力は bosses.ts */
export interface RivalDef {
  /** 登場人物の id */ id: string;
  name: string;
  post: string;
  hp?: number;
  /** 攻撃の威力（倍率） */ power: number;
  speed: number;
  /** よろけずに耐える回数 */ poise: number;
}
/** メインストーリーの敵。どちらも架空の人物 */
export const VILLAINS: RivalDef[] = [
  { id: 'hiruma', name: '蛭間', post: '社長', hp: 380, power: 1, speed: 1.05, poise: 2 },
  { id: 'hiruma2', name: '蛭間', post: '社長', hp: 720, power: 1.25, speed: 1.15, poise: 3 },
  { id: 'mido', name: '御堂', post: '専務', hp: 1300, power: 1.45, speed: 1.2, poise: 5 },
];
export const RIVALS: RivalDef[] = [
  { id: 'president', name: '永井', post: '社長', hp: 980, power: 1.6, speed: 1.2, poise: 5 },
  { id: 'M', name: '長田', post: '幹部', power: 1, speed: 1, poise: 0 },
  { id: 'C', name: '尾崎', post: '幹部', power: 1, speed: 1, poise: 0 },
  { id: 'G', name: '西村', post: '幹部', power: 1, speed: 1, poise: 0 },
  { id: 'kawabe', name: '木村', post: '課長', hp: 460, power: 1.3, speed: 1.12, poise: 3 },
  { id: 'noguchi', name: '飯干', post: '係長', hp: 370, power: 1.2, speed: 1.08, poise: 2 },
  { id: 'morishita', name: '松浦', post: '主任', hp: 300, power: 1.1, speed: 1.05, poise: 1 },
];
/** ジョーカー。金曜の夜は必ず、それ以外の夜もまれに、帰り道で待っている */
export const JOKER = {
  id: 'joker',
  name: 'ジョーカー 西尾',
  hp: 2600,
  radius: 0.46,
  prize: 100_000,
  chance: 0.25,
  /** この回数までは攻撃を受けてもよろけない。強い一撃は3回分 */ poise: 14,
  /** 体力がこの割合を切ると切り札を使う */ phase2At: 0.5,
  /** 予備動作は全て0.6秒以上 */
  ace: { windup: 0.65, dmg: 22, len: 9, w: 1.2, speed: 24, again: 2 },
  jack: { windup: 0.6, dmg: 18, r: 3.3, half: 1.1, hits: 2 },
  queen: { windup: 0.75, dmg: 13, n: 5, spread: 0.26, speed: 10 },
  king: { windup: 0.95, dmg: 30, r: 4.3 },
  royal: { windup: 0.95, dmg: 22, r: 1.9, n: 6, gap: 0.3 },
  recover: 0.7,
  wait: [0.35, 0.8] as [number, number],
  lines: ['切り札は、最後まで見せないものだよ', '運がいいね。今日は、まだ立っている', '次の一枚で、終わりにしよう'],
  phase2: 'ショウダウンだ',
  leave: '……ババを引いたのは、私か',
};
