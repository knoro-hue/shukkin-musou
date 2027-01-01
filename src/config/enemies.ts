import { JOKER } from './rivals';
import type { FoeArmId } from './foearms';
import type { SwingRef } from './swings';

export type EnemyId =
  | 'tout'
  | 'phone'
  | 'ghost'
  | 'ghostPaper'
  | 'walker'
  | 'jerk'
  | 'tourist'
  | 'pack'
  | 'mate'
  | 'maid'
  | 'chief'
  | 'collector'
  | 'thug'
  | 'joker';
/**
 * 敵の技の種類。swing は近づいて斬る、rush は走り抜けざまに斬る、chain は鎖の分銅を飛ばす、
 * quake は足元から広がる衝撃、arte は役職者の最終奥義。shot（書類）と slam（叩きつけ）と final はハンコリオンだけ。
 * count は攻撃ではなく、最終承認の数え上げ。charge は大技の構え、buff は自分を強める技で、どちらも攻撃しない
 */
type ActKind = 'swing' | 'rush' | 'chain' | 'quake' | 'arte' | 'shot' | 'slam' | 'count' | 'final' | 'charge' | 'buff';
/** 技の振り付け（battle/foemoves.ts）：連ね斬り・天落とし・駆け違い・地走り・鎖縛り・旋回・影渡り */
export type FlowId = 'flurry' | 'meteor' | 'cross' | 'fissure' | 'snare' | 'whirl' | 'vanish';
export interface FoeAct {
  name: string;
  kind: ActKind;
  /** 1撃の威力 */ dmg: number;
  /** 1つ目は振りかぶりから当たるまで、2つ目からは前の1撃からの間（秒）。長短を混ぜると読みにくくなる */ beats: number[];
  /** 1撃ごとの動き。足りなければ最後のものを繰り返す */ poses?: SwingRef[];
  /** 振り付け。省くと、種類で決まる */ flow?: FlowId;
  /** 大技。大きく跳び込み、強く押し込む */ heavy?: boolean;
  /** 当たると、次の番が遅れる */ root?: boolean;
  /** 当たると減る、気力 */ drain?: number;
  /** 当たると減る、闘気の割合 */ cut?: number;
  /** 当たると、しばらく使えなくなるもの */ seal?: 'tech' | 'special';
  /** 威力の代わりに、残りの体力をこの割合だけ削る。これでは倒れない */ share?: number;
  /** 敵の体力が、最大のこの割合だけ戻る（当てたとき、または buff） */ heal?: number;
  /** 敵の威力が上がる割合（buff） */ rage?: number;
  /** 「金剛の極み」の上限を破る大技 */ pierce?: boolean;
}
export interface EnemyDef {
  name: string;
  hp: number;
  /** 主人公を1としたときの、番の回る速さ */ pace: number;
  radius: number;
  gauge: number;
  /** 持つ武器と、技の威力の元になる力（foearms.ts） */ arm: FoeArmId;
  might: number;
  lines: string[];
  leave: string;
}
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  tout: {
    name: '強引な客引き',
    hp: 74,
    pace: 0.72,
    radius: 0.42,
    gauge: 8,
    arm: 'sword',
    might: 9,
    lines: ['お兄さん、一杯どう？', '朝割だよ朝割！', '逃がさないよ〜'],
    leave: '早退しま〜す…',
  },
  phone: {
    name: '歩きスマホ軍団',
    hp: 64,
    pace: 0.62,
    radius: 0.42,
    gauge: 8,
    arm: 'sword',
    might: 8.5,
    lines: ['あと1連だけ…', '前？見てません', '充電が…2%…'],
    leave: '充電切れで早退…',
  },
  ghost: {
    name: '残業続きの社員',
    hp: 76,
    pace: 0.72,
    radius: 0.42,
    gauge: 9,
    arm: 'axe',
    might: 10.5,
    lines: ['まだ…帰れない…', 'あと5分だけ…', '終電…逃した…'],
    leave: 'もう限界…早退します',
  },
  ghostPaper: {
    name: '残業続きの社員（書類）',
    hp: 62,
    pace: 0.7,
    radius: 0.42,
    gauge: 9,
    arm: 'kusari',
    might: 9,
    lines: ['至急って書いて…', 'これも…今日中…', '印刷が…終わらない'],
    leave: '定時なので…早退',
  },
  // --- 殴られて怒った人たち。見た目は元の人物のまま ---
  walker: {
    name: '通行人',
    hp: 42,
    pace: 0.66,
    radius: 0.42,
    gauge: 10,
    arm: 'sword',
    might: 6,
    lines: ['な、なんですか！', '痛っ！ 急に何！', 'やめてください！'],
    leave: '今日はもう帰る…',
  },
  jerk: {
    name: '困った人',
    hp: 84,
    pace: 0.74,
    radius: 0.42,
    gauge: 14,
    arm: 'axe',
    might: 10,
    lines: ['やんのか！', 'こっちは急いでんだよ！', '前見て歩け！'],
    leave: 'すみませんでした…',
  },
  // 道をふさぐ集団。1人に手を出すと全員が向かってくるので、1人ずつは弱め
  tourist: {
    name: '旅行者',
    hp: 56,
    pace: 0.68,
    radius: 0.42,
    gauge: 9,
    arm: 'sword',
    might: 8,
    lines: ['写真の邪魔です！', 'ここは撮影スポットだよ！', '急に何をするんだ！'],
    leave: 'ホテルに戻ります……',
  },
  pack: {
    name: '学生',
    hp: 50,
    pace: 0.72,
    radius: 0.42,
    gauge: 9,
    arm: 'kusari',
    might: 7.5,
    lines: ['え、なに!?', 'ノリ悪いって！', '俺らの道なんだけど！'],
    leave: '今日、もう解散で……',
  },
  mate: {
    name: '同僚',
    hp: 70,
    pace: 0.7,
    radius: 0.42,
    gauge: 9,
    arm: 'sword',
    might: 8,
    lines: ['え、私!?', '労務に言いますよ！', '疲れてるんですか!?'],
    leave: '早退します…',
  },
  // 秋葉原のメイドさん。このまちで長く店を守ってきたので、とても強い
  maid: {
    name: 'メイドさん',
    hp: 250,
    pace: 1.05,
    radius: 0.42,
    gauge: 30,
    arm: 'kusari',
    might: 20,
    lines: ['お仕置きの時間です、ご主人さま', 'お行儀が悪いですよ？', 'おいしくなる前に、痛くなりますよ'],
    leave: '……お見それしました。いってらっしゃいませ',
  },
  collector: {
    name: '取り立て屋',
    hp: 200,
    pace: 0.84,
    radius: 0.46,
    gauge: 25,
    arm: 'axe',
    might: 17,
    lines: ['利息は待ってくれねえぞ！', '期限は昨日だ！', 'きっちり払ってもらう！'],
    leave: '……今日のところは帰る',
  },
  joker: {
    name: JOKER.names[0],
    hp: JOKER.hp,
    pace: 1.15,
    radius: JOKER.radius,
    gauge: 100,
    arm: 'kusari',
    might: 30,
    lines: JOKER.lines,
    leave: JOKER.leave,
  },
  thug: {
    name: '取り立て屋の子分',
    hp: 60,
    pace: 0.7,
    radius: 0.42,
    gauge: 9,
    arm: 'sword',
    might: 8.5,
    lines: ['アニキ、任せてください！', '払え払え〜！'],
    leave: 'アニキ〜、すみません〜',
  },
  chief: {
    name: '上司',
    hp: 230,
    pace: 0.9,
    radius: 0.45,
    gauge: 20,
    arm: 'sword',
    might: 17,
    lines: ['上司に手を上げるのか！', '査定に響くぞ！', 'これは指導だ！'],
    leave: '……今日は直帰する……',
  },
};
