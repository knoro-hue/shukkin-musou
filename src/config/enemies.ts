import { JOKER } from './rivals';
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
 * 敵の技の種類。swing は近づいて打つ、rush は走り抜ける、shot は投げる、beam は光線、
 * quake は足元から広がる衝撃、shout は大声、slam はハンコリオンの叩きつけ。
 * breath・call・count は攻撃ではなく、溜め・加勢・最終承認の数え上げ
 */
export type ActKind =
  'swing' | 'rush' | 'shot' | 'beam' | 'quake' | 'shout' | 'slam' | 'breath' | 'call' | 'count' | 'final';
export interface FoeAct {
  name: string;
  kind: ActKind;
  /** 1撃の威力 */ dmg: number;
  /** 1つ目は振りかぶりから当たるまで、2つ目からは前の1撃からの間（秒）。長短を混ぜると読みにくくなる */ beats: number[];
  /** 1撃ごとの動き。足りなければ最後のものを繰り返す */ poses?: SwingRef[];
  /** 受け流せない */ heavy?: boolean;
  /** 当たると、次の番が遅れる */ root?: boolean;
  /** 当たると減る、やる気 */ drain?: number;
}
export interface EnemyDef {
  name: string;
  hp: number;
  /** 主人公を1としたときの、番の回る速さ */ pace: number;
  radius: number;
  gauge: number;
  acts: FoeAct[];
  lines: string[];
  leave: string;
}
const swing = (name: string, dmg: number, beats: number[], ...poses: SwingRef[]): FoeAct => ({
    name,
    kind: 'swing',
    dmg,
    beats,
    poses,
  }),
  rush = (name: string, dmg: number, wind = 0.95): FoeAct => ({ name, kind: 'rush', dmg, beats: [wind], heavy: true }),
  shot = (name: string, dmg: number, beats: number[]): FoeAct => ({ name, kind: 'shot', dmg, beats });

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  tout: {
    name: '強引な客引き',
    hp: 74,
    pace: 0.72,
    radius: 0.42,
    gauge: 8,
    acts: [swing('看板ビンタ', 9, [0.85], 'sweepA'), swing('腕つかみ', 5, [0.75, 0.62], 'chopL', 'lunge')],
    lines: ['お兄さん、一杯どう？', '朝割だよ朝割！', '逃がさないよ〜'],
    leave: '早退しま〜す…',
  },
  phone: {
    name: '歩きスマホ軍団',
    hp: 64,
    pace: 0.62,
    radius: 0.42,
    gauge: 8,
    acts: [rush('前方不注意', 9, 1.05), { name: '通知バイブ', kind: 'quake', dmg: 8, beats: [0.95] }],
    lines: ['あと1連だけ…', '前？見てません', '充電が…2%…'],
    leave: '充電切れで早退…',
  },
  ghost: {
    name: '残業の亡霊憑き社員',
    hp: 76,
    pace: 0.72,
    radius: 0.42,
    gauge: 9,
    acts: [swing('カバン振り', 5.5, [0.8, 0.7], 'sweepA', 'back'), rush('終電ダッシュ', 11)],
    lines: ['まだ…帰れない…', 'あと5分だけ…', '終電…逃した…'],
    leave: '憑き物が…早退します',
  },
  ghostPaper: {
    name: '残業の亡霊憑き社員（書類）',
    hp: 62,
    pace: 0.7,
    radius: 0.42,
    gauge: 9,
    acts: [shot('書類投げ', 4.5, [0.8, 0.55])],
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
    acts: [swing('平手', 6, [0.85], 'chopL')],
    lines: ['な、なんですか！', '痛っ！ 急に何！', 'やめてください！'],
    leave: '今日はもう帰る…',
  },
  jerk: {
    name: '困った人',
    hp: 84,
    pace: 0.74,
    radius: 0.42,
    gauge: 14,
    acts: [swing('振り回し', 5, [0.8, 0.6], 'punch', 'chopL'), rush('体当たり', 9)],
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
    acts: [swing('自撮り棒', 7, [0.9], 'sweepA'), rush('大荷物アタック', 9, 1.1)],
    lines: ['写真の邪魔です！', 'ここは撮影スポットだよ！', '急に何をするんだ！'],
    leave: 'ホテルに戻ります……',
  },
  pack: {
    name: '学生',
    hp: 50,
    pace: 0.72,
    radius: 0.42,
    gauge: 9,
    acts: [swing('リュック回し', 7, [0.85], 'whirl'), rush('横一列タックル', 8)],
    lines: ['え、なに!?', 'ノリ悪いって！', '俺らの道なんだけど！'],
    leave: '今日、もう解散で……',
  },
  mate: {
    name: '同僚',
    hp: 70,
    pace: 0.7,
    radius: 0.42,
    gauge: 9,
    acts: [swing('書類はたき', 4.5, [0.8, 0.65], 'slashA', 'slashB'), shot('書類投げ', 7, [0.9])],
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
    acts: [
      swing('おぼん回転斬り', 8, [0.75, 0.55, 0.85], 'whirl', 'crescent', 'butterfly'),
      rush('お給仕ダッシュ', 15, 0.85),
      shot('おぼん投げ', 6, [0.75, 0.42, 0.42]),
      { name: '萌えビーム', kind: 'beam', dmg: 18, beats: [1.25], heavy: true },
    ],
    lines: ['お仕置きの時間です、ご主人さま', 'お行儀が悪いですよ？', 'おいしくなる前に、痛くなりますよ'],
    leave: '……お見それしました。いってらっしゃいませ',
  },
  collector: {
    name: '取り立て屋',
    hp: 200,
    pace: 0.84,
    radius: 0.46,
    gauge: 25,
    acts: [
      shot('督促状', 6, [0.8, 0.5, 0.5]),
      swing('利息パンチ', 7, [0.75, 0.5, 0.95], 'lead', 'straight', 'dive'),
      rush('差し押さえ', 13),
    ],
    lines: ['利息は待ってくれねえぞ！', '期限は昨日だ！', 'きっちり払ってもらう！'],
    leave: '……今日のところは帰る',
  },
  joker: {
    name: JOKER.names[0],
    hp: JOKER.hp,
    pace: 1.15,
    radius: JOKER.radius,
    gauge: 100,
    acts: [],
    lines: JOKER.lines,
    leave: JOKER.leave,
  },
  thug: {
    name: '取り立て屋の子分',
    hp: 60,
    pace: 0.7,
    radius: 0.42,
    gauge: 9,
    acts: [swing('平手', 8, [0.85], 'chopL'), swing('ワンツー', 5, [0.75, 0.5], 'lead', 'straight')],
    lines: ['アニキ、任せてください！', '払え払え〜！'],
    leave: 'アニキ〜、すみません〜',
  },
  chief: {
    name: '上司',
    hp: 230,
    pace: 0.9,
    radius: 0.45,
    gauge: 20,
    acts: [
      swing('指導', 7, [0.8, 0.6, 0.9], 'sweepA', 'back', 'down'),
      shot('差し戻し', 6, [0.8, 0.5, 0.7]),
      rush('詰め寄り', 13),
    ],
    lines: ['上司に手を上げるのか！', '査定に響くぞ！', 'これは指導だ！'],
    leave: '……今日は直帰する……',
  },
};
